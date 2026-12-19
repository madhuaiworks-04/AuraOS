import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/client';
import {
  AttendanceCorrectionRequest,
  AttendanceStatus,
  DailyWorkReport,
  EmployeeProfile,
  LeaveRequestRecord,
  TimesheetRecord,
  WorkScheduleRecord,
} from '@/types/aura';
import { assertPersistenceReady } from './workforce-repo';
import { readWorkforceDb, writeWorkforceDb } from './workforce-store';

function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && aEnd >= bStart;
}

// Serialize dev-store mutations to prevent concurrent race conditions in local dev mode
let devMutationQueue: Promise<unknown> = Promise.resolve();
function withDevLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = devMutationQueue.then(() => fn());
  devMutationQueue = next.catch(() => undefined);
  return next;
}

function mapRpcErrorMessage(rawMessage: string, fallback: string): Error {
  for (const prefix of ['CONFLICT:', 'BAD_REQUEST:', 'FORBIDDEN:', 'NOT_FOUND:']) {
    if (rawMessage.includes(prefix)) {
      const idx = rawMessage.indexOf(prefix);
      return new Error(rawMessage.slice(idx));
    }
  }
  return new Error(fallback);
}

export async function createCorrectionRepo(
  actor: EmployeeProfile,
  date: string,
  requestedStatus: AttendanceStatus,
  reason: string,
  requestedCheckIn?: string | null,
  requestedCheckOut?: string | null
): Promise<AttendanceCorrectionRequest> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: rec } = await admin
      .from('attendance_records')
      .select('id, status')
      .eq('employee_id', actor.id)
      .eq('attendance_date', date)
      .maybeSingle();

    const { data: inserted, error } = await admin
      .from('attendance_corrections')
      .insert({
        attendance_id: rec?.id ?? null,
        employee_id: actor.id,
        attendance_date: date,
        requested_check_in: requestedCheckIn ?? null,
        requested_check_out: requestedCheckOut ?? null,
        requested_status: requestedStatus,
        reason: reason.trim(),
        status: 'Pending',
      })
      .select('*')
      .single();

    if (error || !inserted) throw new Error(error?.message || 'Failed to request correction');

    await admin.from('attendance_audit_logs').insert({
      attendance_id: rec?.id ?? null,
      employee_id: actor.id,
      actor_id: actor.id,
      action: 'Correction Requested',
      previous_state: rec ? { status: rec.status } : null,
      new_state: { requestedStatus },
      comment: reason.trim(),
    });

    return {
      id: inserted.id,
      attendanceId: inserted.attendance_id ?? undefined,
      employeeId: actor.id,
      employeeName: actor.fullName,
      department: actor.department,
      date,
      requestedCheckIn: inserted.requested_check_in,
      requestedCheckOut: inserted.requested_check_out,
      requestedStatus: inserted.requested_status,
      reason: inserted.reason,
      status: inserted.status,
      createdAt: inserted.created_at,
    };
  }

  const db = readWorkforceDb();
  const existingRec = db.attendance.find(
    (a) => a.employeeId === actor.id && a.date === date
  );
  const correction: AttendanceCorrectionRequest = {
    id: `corr-${crypto.randomUUID().slice(0, 8)}`,
    attendanceId: existingRec?.id,
    employeeId: actor.id,
    employeeName: actor.fullName,
    department: actor.department,
    date,
    requestedCheckIn: requestedCheckIn || null,
    requestedCheckOut: requestedCheckOut || null,
    requestedStatus,
    reason: reason.trim(),
    status: 'Pending',
    createdAt: now,
  };

  db.corrections.unshift(correction);
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    attendanceId: existingRec?.id,
    employeeId: actor.id,
    employeeName: actor.fullName,
    actorId: actor.id,
    actorName: actor.fullName,
    action: 'Correction Requested',
    previousState: existingRec ? `${existingRec.status}` : 'No Record',
    newState: `Requested ${correction.requestedStatus}`,
    comment: correction.reason,
    createdAt: now,
  });

  writeWorkforceDb(db);
  return correction;
}

export async function reviewCorrectionRepo(
  actor: EmployeeProfile,
  correctionId: string,
  decision: 'Approved' | 'Rejected',
  reviewComment: string,
  canApproveAll: boolean
): Promise<AttendanceCorrectionRequest> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: updated, error } = await admin.rpc('review_attendance_correction', {
      p_correction_id: correctionId,
      p_actor_id: actor.id,
      p_decision: decision,
      p_review_comment: reviewComment,
    });
    if (error || !updated) {
      throw mapRpcErrorMessage(error?.message || '', 'Attendance correction review failed.');
    }

    return {
      id: updated.id,
      attendanceId: updated.attendance_id ?? undefined,
      employeeId: updated.employee_id,
      employeeName: '',
      department: '',
      date: updated.attendance_date,
      requestedCheckIn: updated.requested_check_in,
      requestedCheckOut: updated.requested_check_out,
      requestedStatus: updated.requested_status,
      reason: updated.reason,
      status: updated.status,
      reviewedBy: actor.fullName,
      reviewComment: updated.review_comment ?? undefined,
      reviewedAt: updated.reviewed_at ?? undefined,
      createdAt: updated.created_at,
    };
  }

  return withDevLock(() => {
    const db = readWorkforceDb();
    const corr = db.corrections.find((c) => c.id === correctionId);
    if (!corr) throw new Error('NOT_FOUND:Correction request not found.');
    if (corr.employeeId === actor.id) {
      throw new Error('FORBIDDEN:Self-approval of attendance corrections is not permitted.');
    }
    if (!canApproveAll) {
      const targetEmp = db.employees.find((e) => e.id === corr.employeeId);
      if (!targetEmp || targetEmp.managerId !== actor.id) {
        throw new Error('FORBIDDEN:Managers can only review corrections for their assigned team.');
      }
    }
    if (corr.status !== 'Pending') {
      throw new Error('CONFLICT:Correction request has already been reviewed.');
    }

    corr.status = decision;
    corr.reviewedBy = actor.fullName;
    corr.reviewComment = reviewComment;
    corr.reviewedAt = now;

    if (decision === 'Approved') {
      let rec = db.attendance.find(
        (a) => a.employeeId === corr.employeeId && a.date === corr.date
      );
      const emp = db.employees.find((e) => e.id === corr.employeeId);
      if (!rec && emp) {
        rec = {
          id: `att-${crypto.randomUUID().slice(0, 8)}`,
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          employeeName: emp.fullName,
          department: emp.department,
          date: corr.date,
          checkInAt: corr.requestedCheckIn,
          checkOutAt: corr.requestedCheckOut,
          totalMinutes: 0,
          status: corr.requestedStatus,
          updatedAt: now,
        };
        db.attendance.unshift(rec);
      } else if (rec) {
        if (corr.requestedCheckIn) rec.checkInAt = corr.requestedCheckIn;
        if (corr.requestedCheckOut) rec.checkOutAt = corr.requestedCheckOut;
        rec.status = corr.requestedStatus;
        rec.updatedAt = now;
      }
    }

    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      attendanceId: corr.attendanceId,
      employeeId: corr.employeeId,
      employeeName: corr.employeeName,
      actorId: actor.id,
      actorName: actor.fullName,
      action: `Correction ${decision}`,
      newState: decision === 'Approved' ? corr.requestedStatus : 'Unchanged',
      comment: reviewComment || corr.reason,
      createdAt: now,
    });

    writeWorkforceDb(db);
    return corr;
  });
}

export async function createLeaveRequestRepo(
  actor: EmployeeProfile,
  leaveType: 'Annual' | 'Sick' | 'Personal' | 'Unpaid',
  startDate: string,
  endDate: string,
  days: number,
  reason: string
): Promise<LeaveRequestRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: existingLeaves } = await admin
      .from('leave_requests')
      .select('start_date, end_date, status')
      .eq('employee_id', actor.id)
      .neq('status', 'Rejected');

    const hasOverlap = (existingLeaves ?? []).some((l) =>
      datesOverlap(startDate, endDate, l.start_date, l.end_date)
    );
    if (hasOverlap) {
      throw new Error(
        'CONFLICT:Overlapping or duplicate leave request already exists for these dates.'
      );
    }

    if (leaveType !== 'Unpaid' && days > actor.leaveBalanceDays) {
      throw new Error(
        `BAD_REQUEST:Insufficient leave balance (${actor.leaveBalanceDays} days available, ${days} requested).`
      );
    }

    const { data: inserted, error } = await admin
      .from('leave_requests')
      .insert({
        employee_id: actor.id,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        days,
        reason: reason.trim(),
        status: 'Pending',
      })
      .select('*')
      .single();

    if (error || !inserted) throw new Error(error?.message || 'Leave application failed');
    return {
      id: inserted.id,
      employeeId: actor.id,
      employeeName: actor.fullName,
      department: actor.department,
      leaveType: inserted.leave_type,
      startDate: inserted.start_date,
      endDate: inserted.end_date,
      days: Number(inserted.days),
      reason: inserted.reason,
      status: inserted.status,
      createdAt: inserted.created_at,
    };
  }

  const db = readWorkforceDb();
  const hasOverlap = db.leaveRequests.some(
    (l) =>
      l.employeeId === actor.id &&
      l.status !== 'Rejected' &&
      datesOverlap(startDate, endDate, l.startDate, l.endDate)
  );
  if (hasOverlap) {
    throw new Error(
      'CONFLICT:Overlapping or duplicate leave request already exists for these dates.'
    );
  }

  const emp = db.employees.find((e) => e.id === actor.id);
  if (leaveType !== 'Unpaid' && emp && days > emp.leaveBalanceDays) {
    throw new Error(
      `BAD_REQUEST:Insufficient leave balance (${emp.leaveBalanceDays} days available, ${days} requested).`
    );
  }

  const leave: LeaveRequestRecord = {
    id: `lv-${crypto.randomUUID().slice(0, 8)}`,
    employeeId: actor.id,
    employeeName: actor.fullName,
    department: actor.department,
    leaveType,
    startDate,
    endDate,
    days,
    reason: reason.trim(),
    status: 'Pending',
    createdAt: now,
  };
  db.leaveRequests.unshift(leave);
  writeWorkforceDb(db);
  return leave;
}

export async function reviewLeaveRequestRepo(
  actor: EmployeeProfile,
  leaveId: string,
  decision: 'Approved' | 'Rejected',
  reviewComment: string,
  canApproveAll: boolean
): Promise<LeaveRequestRecord> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: updated, error } = await admin.rpc('review_leave_request', {
      p_leave_id: leaveId,
      p_actor_id: actor.id,
      p_decision: decision,
      p_review_comment: reviewComment,
    });
    if (error || !updated) {
      throw mapRpcErrorMessage(error?.message || '', 'Leave review failed.');
    }

    return {
      id: updated.id,
      employeeId: updated.employee_id,
      employeeName: '',
      department: '',
      leaveType: updated.leave_type,
      startDate: updated.start_date,
      endDate: updated.end_date,
      days: Number(updated.days),
      reason: updated.reason,
      status: updated.status,
      reviewedBy: actor.fullName,
      reviewComment: updated.review_comment ?? undefined,
      createdAt: updated.created_at,
    };
  }

  return withDevLock(() => {
    const db = readWorkforceDb();
    const leave = db.leaveRequests.find((l) => l.id === leaveId);
    if (!leave) throw new Error('NOT_FOUND:Leave request not found.');
    if (leave.employeeId === actor.id) {
      throw new Error('FORBIDDEN:Self-approval of leave requests is not permitted.');
    }
    if (!canApproveAll) {
      const targetEmp = db.employees.find((e) => e.id === leave.employeeId);
      if (!targetEmp || targetEmp.managerId !== actor.id) {
        throw new Error('FORBIDDEN:Managers can only review leave requests for their assigned team.');
      }
    }
    if (leave.status !== 'Pending') {
      throw new Error('CONFLICT:Leave request has already been reviewed.');
    }

    if (decision === 'Approved' && leave.leaveType !== 'Unpaid') {
      const emp = db.employees.find((e) => e.id === leave.employeeId);
      if (emp && leave.days > emp.leaveBalanceDays) {
        throw new Error('BAD_REQUEST:Insufficient leave balance to approve this request.');
      }
      if (emp) {
        emp.leaveBalanceDays = Math.max(0, emp.leaveBalanceDays - leave.days);
        const lb = db.leaveBalances.find(
          (b) => b.employeeId === emp.id && b.leaveType === leave.leaveType
        );
        if (lb) lb.usedDays += leave.days;
      }
    }

    leave.status = decision;
    leave.reviewedBy = actor.fullName;
    leave.reviewComment = reviewComment;
    writeWorkforceDb(db);
    return leave;
  });
}

export async function createWorkReportRepo(
  actor: EmployeeProfile,
  summary: string,
  completedItems: string[],
  blockers?: string
): Promise<DailyWorkReport> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: inserted, error } = await admin
      .from('daily_work_reports')
      .insert({
        employee_id: actor.id,
        report_date: now.slice(0, 10),
        summary: summary.trim(),
        completed_items: completedItems,
        blockers: blockers?.trim() || 'None',
      })
      .select('*')
      .single();
    if (error || !inserted) throw new Error(error?.message || 'Report submission failed');
    return {
      id: inserted.id,
      employeeId: actor.id,
      employeeName: actor.fullName,
      reportDate: inserted.report_date,
      summary: inserted.summary,
      completedItems: inserted.completed_items ?? [],
      blockers: inserted.blockers ?? undefined,
      createdAt: inserted.created_at,
    };
  }

  const db = readWorkforceDb();
  const report: DailyWorkReport = {
    id: `rep-${crypto.randomUUID().slice(0, 8)}`,
    employeeId: actor.id,
    employeeName: actor.fullName,
    reportDate: now.slice(0, 10),
    summary: summary.trim(),
    completedItems,
    blockers: blockers?.trim() || 'None',
    createdAt: now,
  };
  db.workReports.unshift(report);
  writeWorkforceDb(db);
  return report;
}

export async function addReportFeedbackRepo(
  actor: EmployeeProfile,
  reportId: string,
  managerFeedback: string,
  isAdmin: boolean
): Promise<DailyWorkReport> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: report } = await admin
      .from('daily_work_reports')
      .select('*')
      .eq('id', reportId)
      .maybeSingle();
    if (!report) throw new Error('NOT_FOUND:Report not found.');

    if (!isAdmin) {
      const { data: targetEmp } = await admin
        .from('employees')
        .select('manager_id')
        .eq('id', report.employee_id)
        .maybeSingle();
      if (!targetEmp || targetEmp.manager_id !== actor.id) {
        throw new Error('FORBIDDEN:Managers can only leave feedback for their assigned team.');
      }
    }

    const { data: updated, error } = await admin
      .from('daily_work_reports')
      .update({ manager_feedback: managerFeedback, feedback_by: actor.id })
      .eq('id', reportId)
      .select('*')
      .single();
    if (error || !updated) throw new Error(error?.message || 'Feedback failed');
    return {
      id: updated.id,
      employeeId: updated.employee_id,
      employeeName: '',
      reportDate: updated.report_date,
      summary: updated.summary,
      completedItems: updated.completed_items ?? [],
      blockers: updated.blockers ?? undefined,
      managerFeedback: updated.manager_feedback ?? undefined,
      feedbackBy: actor.fullName,
      createdAt: updated.created_at,
    };
  }

  const db = readWorkforceDb();
  const report = db.workReports.find((r) => r.id === reportId);
  if (!report) throw new Error('NOT_FOUND:Report not found.');
  if (!isAdmin) {
    const targetEmp = db.employees.find((e) => e.id === report.employeeId);
    if (!targetEmp || targetEmp.managerId !== actor.id) {
      throw new Error('FORBIDDEN:Managers can only leave feedback for their assigned team.');
    }
  }
  report.managerFeedback = managerFeedback;
  report.feedbackBy = actor.fullName;
  writeWorkforceDb(db);
  return report;
}

export async function upsertWorkScheduleRepo(
  schedule: Omit<WorkScheduleRecord, 'id'>
): Promise<WorkScheduleRecord> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('work_schedules')
      .upsert(
        {
          employee_id: schedule.employeeId,
          day_of_week: schedule.dayOfWeek,
          start_time: schedule.startTime,
          end_time: schedule.endTime,
          is_remote: schedule.isRemote,
          is_working_day: schedule.isWorkingDay,
        },
        { onConflict: 'employee_id,day_of_week' }
      )
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Schedule update failed');
    return {
      id: data.id,
      employeeId: data.employee_id,
      dayOfWeek: data.day_of_week,
      startTime: data.start_time,
      endTime: data.end_time,
      isRemote: data.is_remote,
      isWorkingDay: data.is_working_day,
    };
  }

  const db = readWorkforceDb();
  const idx = db.workSchedules.findIndex(
    (s) => s.employeeId === schedule.employeeId && s.dayOfWeek === schedule.dayOfWeek
  );
  const record: WorkScheduleRecord = {
    id: idx >= 0 ? db.workSchedules[idx].id : `ws-${crypto.randomUUID().slice(0, 6)}`,
    ...schedule,
  };
  if (idx >= 0) db.workSchedules[idx] = record;
  else db.workSchedules.push(record);
  writeWorkforceDb(db);
  return record;
}

export async function upsertTimesheetRepo(
  actor: EmployeeProfile,
  weekStartDate: string,
  totalMinutes: number,
  status: TimesheetRecord['status'] = 'Submitted'
): Promise<TimesheetRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('timesheets')
      .upsert(
        {
          employee_id: actor.id,
          week_start_date: weekStartDate,
          total_minutes: totalMinutes,
          status,
          submitted_at: status === 'Submitted' ? now : null,
        },
        { onConflict: 'employee_id,week_start_date' }
      )
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Timesheet update failed');
    return {
      id: data.id,
      employeeId: data.employee_id,
      employeeName: actor.fullName,
      weekStartDate: data.week_start_date,
      totalMinutes: data.total_minutes,
      status: data.status,
      submittedAt: data.submitted_at,
    };
  }

  const db = readWorkforceDb();
  const idx = db.timesheets.findIndex(
    (t) => t.employeeId === actor.id && t.weekStartDate === weekStartDate
  );
  const record: TimesheetRecord = {
    id: idx >= 0 ? db.timesheets[idx].id : `ts-${crypto.randomUUID().slice(0, 6)}`,
    employeeId: actor.id,
    employeeName: actor.fullName,
    weekStartDate,
    totalMinutes,
    status,
    submittedAt: status === 'Submitted' ? now : null,
  };
  if (idx >= 0) db.timesheets[idx] = record;
  else db.timesheets.push(record);
  writeWorkforceDb(db);
  return record;
}
