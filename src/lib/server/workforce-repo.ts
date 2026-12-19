import crypto from 'crypto';
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import {
  AdminAuditLogEntry,
  AttendanceAuditEntry,
  AttendanceCorrectionRequest,
  AttendanceRecord,
  AttendanceStatus,
  DailyWorkReport,
  DepartmentRecord,
  EmployeeProfile,
  LeaveBalanceRecord,
  LeaveRequestRecord,
  TimesheetRecord,
  WorkScheduleRecord,
} from '@/types/aura';
import { hashToken, isProductionEnv } from './auth-crypto';
import {
  createInvitationToken,
  readWorkforceDb,
  writeWorkforceDb,
} from './workforce-store';

export function assertPersistenceReady(): void {
  if (isProductionEnv() && (!isSupabaseConfigured() || !isSupabaseAdminConfigured())) {
    throw new Error(
      'Production persistence requires full Supabase configuration (URL, Anon Key, and Service Role Key).'
    );
  }
}

let devCheckInLock: Promise<unknown> = Promise.resolve();
function withCheckInLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = devCheckInLock.then(() => fn());
  devCheckInLock = next.catch(() => undefined);
  return next;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapEmployeeRow(data: any, managerName?: string | null): EmployeeProfile {
  return {
    id: data.id,
    authUserId: data.auth_user_id ?? null,
    employeeCode: data.employee_code,
    fullName: data.full_name,
    avatarUrl: data.avatar_url ?? undefined,
    email: data.email,
    phone: data.phone ?? '',
    address: data.address ?? undefined,
    emergencyContactName: data.emergency_contact_name ?? undefined,
    emergencyContactPhone: data.emergency_contact_phone ?? undefined,
    designation: data.designation,
    department: data.department,
    employmentType: data.employment_type,
    joiningDate: data.joining_date,
    managerId: data.manager_id,
    managerName: managerName ?? null,
    role: data.role_id,
    skills: data.skills ?? [],
    responsibilities: data.responsibilities ?? [],
    employmentStatus: data.employment_status,
    availability: data.availability,
    accountStatus: data.account_status,
    leaveBalanceDays: Number(data.leave_balance_days ?? 0),
    archivedAt: data.archived_at,
    archivedBy: data.archived_by ?? null,
    archivedByName: data.archived_by_name ?? null,
    previousEmploymentStatus: data.previous_employment_status ?? null,
    previousAccountStatus: data.previous_account_status ?? null,
    previousRole: data.previous_role ?? null,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ==========================================================================
   EMPLOYEES & INVITATIONS
   ========================================================================== */

export async function listEmployeesRepo(): Promise<EmployeeProfile[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('employees')
      .select('*')
      .order('full_name', { ascending: true });
    if (error || !data) throw new Error(error?.message || 'Failed to fetch employees');
    const nameById = new Map<string, string>(
      data.map((r: { id: string; full_name: string }) => [r.id, r.full_name])
    );
    return data.map((row) =>
      mapEmployeeRow(row, row.manager_id ? nameById.get(row.manager_id) ?? null : null)
    );
  }
  return readWorkforceDb().employees;
}

export async function getAuthActorByIdRepo(id: string): Promise<EmployeeProfile | null> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('employees')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return null;
    return mapEmployeeRow(data, null);
  }
  return readWorkforceDb().employees.find((e) => e.id === id) ?? null;
}

export async function getEmployeeSummaryMetricsRepo(today: string): Promise<{
  todayAttendance: Pick<AttendanceRecord, 'employeeId' | 'status' | 'date'>[];
  pendingLeaves: Pick<LeaveRequestRecord, 'employeeId' | 'status'>[];
}> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [attRes, leaveRes] = await Promise.all([
      admin
        .from('attendance_records')
        .select('employee_id, status, attendance_date')
        .eq('attendance_date', today),
      admin
        .from('leave_requests')
        .select('employee_id, status')
        .eq('status', 'Pending'),
    ]);

    return {
      todayAttendance: (attRes.data ?? []).map((r) => ({
        employeeId: r.employee_id,
        status: r.status,
        date: r.attendance_date,
      })),
      pendingLeaves: (leaveRes.data ?? []).map((l) => ({
        employeeId: l.employee_id,
        status: l.status,
      })),
    };
  }

  const db = readWorkforceDb();
  return {
    todayAttendance: db.attendance
      .filter((a) => a.date === today)
      .map((a) => ({ employeeId: a.employeeId, status: a.status, date: a.date })),
    pendingLeaves: db.leaveRequests
      .filter((l) => l.status === 'Pending')
      .map((l) => ({ employeeId: l.employeeId, status: l.status })),
  };
}

export async function getEmployeeByIdRepo(id: string): Promise<EmployeeProfile | null> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('employees')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return null;
    let managerName: string | null = null;
    if (data.manager_id) {
      const { data: mgr } = await admin
        .from('employees')
        .select('full_name')
        .eq('id', data.manager_id)
        .maybeSingle();
      managerName = mgr?.full_name ?? null;
    }
    return mapEmployeeRow(data, managerName);
  }
  return readWorkforceDb().employees.find((e) => e.id === id) ?? null;
}

export async function getEmployeeByEmailRepo(email: string): Promise<EmployeeProfile | null> {
  assertPersistenceReady();
  const emailLower = email.trim().toLowerCase();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('employees')
      .select('*')
      .eq('email', emailLower)
      .maybeSingle();
    if (error || !data) return null;
    return mapEmployeeRow(data);
  }
  return readWorkforceDb().employees.find((e) => e.email.toLowerCase() === emailLower) ?? null;
}

export async function createEmployeeRepo(
  input: Partial<EmployeeProfile> & { sendInvite?: boolean; createdBy?: string }
): Promise<{ employee: EmployeeProfile; inviteUrl: string | null }> {
  assertPersistenceReady();
  const emailLower = input.email!.trim().toLowerCase();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: existing } = await admin
      .from('employees')
      .select('id')
      .eq('email', emailLower)
      .maybeSingle();
    if (existing) throw new Error('CONFLICT:An employee with this email already exists.');

    const { count } = await admin
      .from('employees')
      .select('*', { count: 'exact', head: true });
    const employeeCode =
      input.employeeCode?.trim() || `AURA-${String((count ?? 0) + 1).padStart(3, '0')}`;

    const { data: inserted, error } = await admin
      .from('employees')
      .insert({
        employee_code: employeeCode,
        full_name: input.fullName!.trim(),
        email: emailLower,
        phone: input.phone?.trim() || '',
        address: input.address?.trim() || '',
        emergency_contact_name: input.emergencyContactName?.trim() || '',
        emergency_contact_phone: input.emergencyContactPhone?.trim() || '',
        designation: input.designation!.trim(),
        department: input.department!.trim(),
        employment_type: input.employmentType || 'Full-Time',
        joining_date: input.joiningDate || now.slice(0, 10),
        manager_id: input.managerId || null,
        role_id: input.role || 'employee',
        skills: input.skills ?? [],
        responsibilities: input.responsibilities ?? [],
        employment_status: input.employmentStatus || 'Active',
        availability: input.availability || 'Available',
        account_status: 'Invited',
        leave_balance_days: input.leaveBalanceDays ?? 18,
      })
      .select('*')
      .single();

    if (error || !inserted) throw new Error(error?.message || 'Failed to create employee');

    let inviteUrl: string | null = null;
    if (input.sendInvite !== false) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 48).toISOString();
      await admin.from('employee_invitations').insert({
        employee_id: inserted.id,
        token_hash: hashToken(rawToken),
        expires_at: expiresAt,
        created_by: input.createdBy || null,
      });
      inviteUrl = `/activate?token=${rawToken}`;
    }

    return { employee: mapEmployeeRow(inserted), inviteUrl };
  }

  const db = readWorkforceDb();
  if (db.employees.some((e) => e.email.toLowerCase() === emailLower)) {
    throw new Error('CONFLICT:An employee with this email already exists.');
  }
  const employeeCode =
    input.employeeCode?.trim() || `AURA-${String(db.employees.length + 1).padStart(3, '0')}`;
  const manager = input.managerId
    ? db.employees.find((m) => m.id === input.managerId)
    : undefined;

  const newEmp: EmployeeProfile = {
    id: `emp-${crypto.randomUUID().slice(0, 8)}`,
    employeeCode,
    fullName: input.fullName!.trim(),
    email: emailLower,
    phone: input.phone?.trim() || '',
    address: input.address?.trim() || '',
    emergencyContactName: input.emergencyContactName?.trim() || '',
    emergencyContactPhone: input.emergencyContactPhone?.trim() || '',
    designation: input.designation!.trim(),
    department: input.department!.trim(),
    employmentType: input.employmentType || 'Full-Time',
    joiningDate: input.joiningDate || now.slice(0, 10),
    managerId: manager?.id ?? null,
    managerName: manager?.fullName ?? null,
    role: input.role || 'employee',
    skills: Array.isArray(input.skills) ? input.skills : [],
    responsibilities: Array.isArray(input.responsibilities) ? input.responsibilities : [],
    employmentStatus: input.employmentStatus || 'Active',
    availability: input.availability || 'Available',
    accountStatus: 'Invited',
    leaveBalanceDays: input.leaveBalanceDays ?? 18,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  db.employees.push(newEmp);
  writeWorkforceDb(db);

  let inviteUrl: string | null = null;
  if (input.sendInvite !== false) {
    const { rawToken } = createInvitationToken(newEmp.id, newEmp.email);
    inviteUrl = `/activate?token=${rawToken}`;
  }
  return { employee: newEmp, inviteUrl };
}

export async function updateEmployeeRepo(
  id: string,
  patch: Partial<EmployeeProfile> & { resendInvite?: boolean }
): Promise<{ employee: EmployeeProfile; inviteUrl: string | null } | null> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const updates: Record<string, unknown> = { updated_at: now };
    if (patch.fullName !== undefined) updates.full_name = patch.fullName;
    if (patch.phone !== undefined) updates.phone = patch.phone;
    if (patch.address !== undefined) updates.address = patch.address;
    if (patch.emergencyContactName !== undefined)
      updates.emergency_contact_name = patch.emergencyContactName;
    if (patch.emergencyContactPhone !== undefined)
      updates.emergency_contact_phone = patch.emergencyContactPhone;
    if (patch.designation !== undefined) updates.designation = patch.designation;
    if (patch.department !== undefined) updates.department = patch.department;
    if (patch.employmentType !== undefined) updates.employment_type = patch.employmentType;
    if (patch.managerId !== undefined) updates.manager_id = patch.managerId || null;
    if (patch.role !== undefined) updates.role_id = patch.role;
    if (patch.skills !== undefined) updates.skills = patch.skills;
    if (patch.responsibilities !== undefined)
      updates.responsibilities = patch.responsibilities;
    if (patch.employmentStatus !== undefined)
      updates.employment_status = patch.employmentStatus;
    if (patch.availability !== undefined) updates.availability = patch.availability;
    if (patch.accountStatus !== undefined) updates.account_status = patch.accountStatus;

    const { data: updated, error } = await admin
      .from('employees')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error || !updated) return null;

    let inviteUrl: string | null = null;
    if (patch.resendInvite) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 48).toISOString();
      await admin.from('employee_invitations').insert({
        employee_id: updated.id,
        token_hash: hashToken(rawToken),
        expires_at: expiresAt,
      });
      inviteUrl = `/activate?token=${rawToken}`;
    }

    return { employee: mapEmployeeRow(updated), inviteUrl };
  }

  const db = readWorkforceDb();
  const idx = db.employees.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  const existing = db.employees[idx];
  const manager =
    patch.managerId !== undefined
      ? db.employees.find((m) => m.id === patch.managerId)
      : undefined;

  const updated: EmployeeProfile = {
    ...existing,
    ...patch,
    id: existing.id,
    managerId:
      patch.managerId !== undefined ? patch.managerId || null : existing.managerId,
    managerName:
      patch.managerId !== undefined
        ? manager?.fullName ?? null
        : existing.managerName,
    updatedAt: now,
  };
  db.employees[idx] = updated;
  writeWorkforceDb(db);

  let inviteUrl: string | null = null;
  if (patch.resendInvite) {
    const { rawToken } = createInvitationToken(updated.id, updated.email);
    inviteUrl = `/activate?token=${rawToken}`;
  }
  return { employee: updated, inviteUrl };
}

export async function archiveEmployeeRepo(
  id: string,
  actor?: { id: string; fullName: string } | null
): Promise<EmployeeProfile | null> {
  assertPersistenceReady();
  const existing = await getEmployeeByIdRepo(id);
  if (!existing) return null;
  if (existing.employmentStatus === 'Archived') {
    throw new Error('CONFLICT:Employee is already archived in the Recycle Bin.');
  }

  const now = new Date().toISOString();
  const prevEmpStatus = existing.employmentStatus;
  const prevAccStatus = existing.accountStatus;
  const prevRole = existing.role;
  const admin = getSupabaseAdminClient();

  if (admin) {
    const fullUpdate = {
      employment_status: 'Archived',
      account_status: 'Deactivated',
      availability: 'Offline',
      archived_at: now,
      archived_by: actor?.id ?? null,
      archived_by_name: actor?.fullName ?? null,
      previous_employment_status: prevEmpStatus,
      previous_account_status: prevAccStatus,
      previous_role: prevRole,
      updated_at: now,
    };
    let { data: updated, error } = await admin
      .from('employees')
      .update(fullUpdate)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
      const fallbackRes = await admin
        .from('employees')
        .update({
          employment_status: 'Archived',
          account_status: 'Deactivated',
          availability: 'Offline',
          archived_at: now,
          updated_at: now,
        })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      updated = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error || !updated) {
      throw new Error(error?.message || 'Failed to archive employee.');
    }
    return mapEmployeeRow(updated);
  }

  const res = await updateEmployeeRepo(id, {
    employmentStatus: 'Archived',
    accountStatus: 'Deactivated',
    availability: 'Offline',
    archivedAt: now,
    archivedBy: actor?.id ?? null,
    archivedByName: actor?.fullName ?? null,
    previousEmploymentStatus: prevEmpStatus,
    previousAccountStatus: prevAccStatus,
    previousRole: prevRole,
  });
  return res?.employee ?? null;
}

export async function restoreEmployeeRepo(id: string): Promise<EmployeeProfile | null> {
  assertPersistenceReady();
  const existing = await getEmployeeByIdRepo(id);
  if (!existing) return null;
  if (existing.employmentStatus !== 'Archived') {
    throw new Error('CONFLICT:Employee is not in the Recycle Bin.');
  }

  const allEmployees = await listEmployeesRepo();
  const duplicate = allEmployees.find(
    (e) =>
      e.id !== id &&
      e.employmentStatus !== 'Archived' &&
      e.email.toLowerCase() === existing.email.toLowerCase()
  );
  if (duplicate) {
    throw new Error('CONFLICT:An active employee with this email already exists.');
  }

  const restoredEmploymentStatus =
    existing.previousEmploymentStatus && existing.previousEmploymentStatus !== 'Archived'
      ? existing.previousEmploymentStatus
      : 'Active';
  const restoredRole = existing.previousRole || existing.role;
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    let { data: updated, error } = await admin
      .from('employees')
      .update({
        employment_status: restoredEmploymentStatus,
        role_id: restoredRole,
        account_status: 'Deactivated',
        availability: 'Offline',
        archived_at: null,
        archived_by: null,
        archived_by_name: null,
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
      const fallbackRes = await admin
        .from('employees')
        .update({
          employment_status: restoredEmploymentStatus,
          role_id: restoredRole,
          account_status: 'Deactivated',
          availability: 'Offline',
          archived_at: null,
          updated_at: now,
        })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      updated = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error || !updated) {
      throw new Error(error?.message || 'Failed to restore employee.');
    }
    return mapEmployeeRow(updated);
  }

  const res = await updateEmployeeRepo(id, {
    employmentStatus: restoredEmploymentStatus,
    role: restoredRole,
    accountStatus: 'Deactivated',
    availability: 'Offline',
    archivedAt: null,
    archivedBy: null,
    archivedByName: null,
  });
  return res?.employee ?? null;
}

export interface EmployeeDependencyCount {
  label: string;
  count: number;
}

export async function checkEmployeePermanentDeleteDependenciesRepo(
  id: string
): Promise<{ canDelete: boolean; dependencies: EmployeeDependencyCount[] }> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  const dependencies: EmployeeDependencyCount[] = [];

  if (admin) {
    const checks: Array<{ table: string; column: string; label: string }> = [
      { table: 'attendance_records', column: 'employee_id', label: 'Attendance records' },
      { table: 'leave_requests', column: 'employee_id', label: 'Leave requests' },
      { table: 'daily_work_reports', column: 'employee_id', label: 'Daily work reports' },
      { table: 'timesheets', column: 'employee_id', label: 'Timesheets' },
      { table: 'payroll_items', column: 'employee_id', label: 'Payroll items' },
      { table: 'salary_payments', column: 'employee_id', label: 'Salary payments' },
      { table: 'freelancer_contracts', column: 'freelancer_id', label: 'Freelancer contracts' },
      { table: 'employee_advances', column: 'employee_id', label: 'Employee advances' },
      { table: 'reimbursements', column: 'employee_id', label: 'Reimbursements' },
      { table: 'employee_bonuses', column: 'employee_id', label: 'Employee bonuses' },
      { table: 'project_members', column: 'employee_id', label: 'Project memberships' },
      { table: 'task_assignees', column: 'employee_id', label: 'Task assignments' },
      { table: 'invoices', column: 'created_by', label: 'Invoices created' },
      { table: 'admin_audit_logs', column: 'target_employee_id', label: 'Administrative audit records' },
    ];

    const results = await Promise.all(
      checks.map(async (c) => {
        const { count, error } = await admin
          .from(c.table)
          .select('*', { count: 'exact', head: true })
          .eq(c.column, id);
        if (error) {
          if (error.code === '42P01' || error.code === 'PGRST205') return null;
          throw new Error(`Dependency check failed on ${c.table}: ${error.message}`);
        }
        return count && count > 0 ? { label: c.label, count } : null;
      })
    );

    for (const item of results) {
      if (item) dependencies.push(item);
    }

    return { canDelete: dependencies.length === 0, dependencies };
  }

  const db = readWorkforceDb();
  const attCount = db.attendance.filter((a) => a.employeeId === id).length;
  const leaveCount = db.leaveRequests.filter((l) => l.employeeId === id).length;
  const reportCount = db.workReports.filter((r) => r.employeeId === id).length;
  const tsCount = db.timesheets.filter((t) => t.employeeId === id).length;
  const audCount = (db.adminAuditLogs ?? []).filter((a) => a.targetEmployeeId === id).length;

  if (attCount > 0) dependencies.push({ label: 'Attendance records', count: attCount });
  if (leaveCount > 0) dependencies.push({ label: 'Leave requests', count: leaveCount });
  if (reportCount > 0) dependencies.push({ label: 'Daily work reports', count: reportCount });
  if (tsCount > 0) dependencies.push({ label: 'Timesheets', count: tsCount });
  if (audCount > 0) dependencies.push({ label: 'Administrative audit records', count: audCount });

  return { canDelete: dependencies.length === 0, dependencies };
}

export async function permanentlyDeleteEmployeeRepo(
  id: string
): Promise<{ deletedEmployee: EmployeeProfile }> {
  assertPersistenceReady();
  const existing = await getEmployeeByIdRepo(id);
  if (!existing) {
    throw new Error('NOT_FOUND:Employee not found.');
  }
  if (existing.employmentStatus !== 'Archived') {
    throw new Error('CONFLICT:Employee must be archived in the Recycle Bin before permanent deletion.');
  }

  const depCheck = await checkEmployeePermanentDeleteDependenciesRepo(id);
  if (!depCheck.canDelete) {
    const summary = depCheck.dependencies.map((d) => `${d.count} ${d.label}`).join(', ');
    throw new Error(
      `CONFLICT:Cannot permanently delete ${existing.fullName}: historical records exist (${summary}). Keep archived in Recycle Bin to preserve database integrity.`
    );
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    await admin.from('employee_invitations').delete().eq('employee_id', id);
    const { error } = await admin.from('employees').delete().eq('id', id);
    if (error) {
      if (error.code === '23503') {
        throw new Error(
          'CONFLICT:Cannot permanently delete employee because dependent historical records reference this account.'
        );
      }
      throw new Error(error.message);
    }
    if (existing.authUserId) {
      await admin.auth.admin.deleteUser(existing.authUserId).catch(() => undefined);
    }
    return { deletedEmployee: existing };
  }

  const db = readWorkforceDb();
  db.invitations = db.invitations.filter((i) => i.employeeId !== id);
  db.accounts = db.accounts.filter((a) => a.employeeId !== id);
  db.employees = db.employees.filter((e) => e.id !== id);
  writeWorkforceDb(db);
  return { deletedEmployee: existing };
}

export async function revokeEmployeeAuthAccessRepo(
  id: string
): Promise<{ employee: EmployeeProfile; authDeleted: boolean }> {
  assertPersistenceReady();
  const existing = await getEmployeeByIdRepo(id);
  if (!existing) {
    throw new Error('NOT_FOUND:Employee not found.');
  }
  if (existing.employmentStatus !== 'Archived') {
    throw new Error('CONFLICT:Employee must be archived in the Recycle Bin before revoking Auth identity.');
  }

  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    let authDeleted = false;
    if (existing.authUserId) {
      const { error: authErr } = await admin.auth.admin.deleteUser(existing.authUserId);
      if (authErr && !authErr.message?.toLowerCase().includes('not found')) {
        throw new Error(`Failed to revoke Auth identity: ${authErr.message}`);
      }
      authDeleted = true;
    }

    await admin.from('employee_invitations').delete().eq('employee_id', id);
    const { data: updated, error } = await admin
      .from('employees')
      .update({
        auth_user_id: null,
        account_status: 'Deactivated',
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) {
      throw new Error(error?.message || 'Failed to update employee record.');
    }
    return { employee: mapEmployeeRow(updated), authDeleted };
  }

  const db = readWorkforceDb();
  const idx = db.employees.findIndex((e) => e.id === id);
  if (idx === -1) throw new Error('NOT_FOUND:Employee not found.');
  const hadAccount = db.accounts.some((a) => a.employeeId === id) || Boolean(existing.authUserId);
  db.accounts = db.accounts.filter((a) => a.employeeId !== id);
  db.invitations = db.invitations.filter((i) => i.employeeId !== id);
  db.employees[idx] = {
    ...db.employees[idx],
    authUserId: null,
    accountStatus: 'Deactivated',
    updatedAt: now,
  };
  writeWorkforceDb(db);
  return { employee: db.employees[idx], authDeleted: hadAccount };
}

export async function countActiveSuperAdminsRepo(): Promise<number> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { count, error } = await admin
      .from('employees')
      .select('*', { count: 'exact', head: true })
      .eq('role_id', 'super_admin')
      .eq('account_status', 'Active')
      .neq('employment_status', 'Archived');
    if (error) throw new Error(error.message);
    return count ?? 0;
  }
  const db = readWorkforceDb();
  return db.employees.filter(
    (e) =>
      e.role === 'super_admin' &&
      e.accountStatus === 'Active' &&
      e.employmentStatus !== 'Archived'
  ).length;
}

export async function recordAdminAuditLogRepo(
  entry: Omit<AdminAuditLogEntry, 'id' | 'createdAt'>
): Promise<void> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { error } = await admin.from('admin_audit_logs').insert({
      actor_id: entry.actorId,
      actor_name: entry.actorName,
      actor_role: entry.actorRole,
      target_employee_id: entry.targetEmployeeId,
      target_email: entry.targetEmail,
      action: entry.action,
      previous_role: entry.previousRole,
      new_role: entry.newRole,
      result: entry.result,
      reason: entry.reason ?? null,
    });
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        console.warn('[AuraOS] admin_audit_logs table not yet migrated (run 012_super_admin_audit_logs.sql).');
        return;
      }
      console.warn('[AuraOS] Failed to record admin audit log:', error.message);
    }
    return;
  }
  const db = readWorkforceDb();
  db.adminAuditLogs = db.adminAuditLogs ?? [];
  db.adminAuditLogs.unshift({
    id: `adm-aud-${crypto.randomUUID().slice(0, 8)}`,
    ...entry,
    createdAt: now,
  });
  writeWorkforceDb(db);
}

export async function listAdminAuditLogsRepo(
  limit = 50
): Promise<{ logs: AdminAuditLogEntry[]; migrationRequired: boolean }> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return { logs: [], migrationRequired: true };
      }
      throw new Error(error.message);
    }
    const logs: AdminAuditLogEntry[] = (data ?? []).map((row) => ({
      id: row.id,
      actorId: row.actor_id ?? null,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      targetEmployeeId: row.target_employee_id ?? null,
      targetEmail: row.target_email,
      action: row.action,
      previousRole: row.previous_role ?? null,
      newRole: row.new_role ?? null,
      result: row.result,
      reason: row.reason ?? null,
      createdAt: row.created_at,
    }));
    return { logs, migrationRequired: false };
  }
  const db = readWorkforceDb();
  return {
    logs: (db.adminAuditLogs ?? []).slice(0, limit),
    migrationRequired: false,
  };
}

/* ==========================================================================
   ATTENDANCE, CORRECTIONS & AUDIT LOGS
   ========================================================================== */

export async function listAttendanceBundleRepo(): Promise<{
  records: AttendanceRecord[];
  corrections: AttendanceCorrectionRequest[];
  auditLogs: AttendanceAuditEntry[];
}> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [attRes, corrRes, audRes, empRes] = await Promise.all([
      admin.from('attendance_records').select('*').order('attendance_date', { ascending: false }),
      admin.from('attendance_corrections').select('*').order('created_at', { ascending: false }),
      admin.from('attendance_audit_logs').select('*').order('created_at', { ascending: false }),
      admin.from('employees').select('id, employee_code, full_name, department'),
    ]);

    const empMap = new Map<string, { code: string; name: string; dept: string }>(
      (empRes.data ?? []).map((e: { id: string; employee_code: string; full_name: string; department: string }) => [
        e.id,
        { code: e.employee_code, name: e.full_name, dept: e.department },
      ])
    );

    const records: AttendanceRecord[] = (attRes.data ?? []).map((r) => {
      const e = empMap.get(r.employee_id);
      return {
        id: r.id,
        employeeId: r.employee_id,
        employeeCode: e?.code ?? '',
        employeeName: e?.name ?? '',
        department: e?.dept ?? '',
        date: r.attendance_date,
        checkInAt: r.check_in_at,
        checkOutAt: r.check_out_at,
        totalMinutes: r.total_minutes ?? 0,
        status: r.status,
        location: r.location ?? undefined,
        notes: r.notes ?? undefined,
        updatedAt: r.updated_at,
      };
    });

    const corrections: AttendanceCorrectionRequest[] = (corrRes.data ?? []).map((c) => {
      const e = empMap.get(c.employee_id);
      return {
        id: c.id,
        attendanceId: c.attendance_id ?? undefined,
        employeeId: c.employee_id,
        employeeName: e?.name ?? '',
        department: e?.dept ?? '',
        date: c.attendance_date,
        requestedCheckIn: c.requested_check_in,
        requestedCheckOut: c.requested_check_out,
        requestedStatus: c.requested_status,
        reason: c.reason,
        status: c.status,
        reviewedBy: c.reviewed_by ? empMap.get(c.reviewed_by)?.name : undefined,
        reviewComment: c.review_comment ?? undefined,
        reviewedAt: c.reviewed_at ?? undefined,
        createdAt: c.created_at,
      };
    });

    const auditLogs: AttendanceAuditEntry[] = (audRes.data ?? []).map((a) => ({
      id: a.id,
      attendanceId: a.attendance_id ?? undefined,
      employeeId: a.employee_id,
      employeeName: empMap.get(a.employee_id)?.name ?? '',
      actorId: a.actor_id ?? '',
      actorName: a.actor_id ? empMap.get(a.actor_id)?.name ?? '' : 'System',
      action: a.action,
      previousState: a.previous_state ? JSON.stringify(a.previous_state) : undefined,
      newState: a.new_state ? JSON.stringify(a.new_state) : undefined,
      comment: a.comment ?? undefined,
      createdAt: a.created_at,
    }));

    return { records, corrections, auditLogs };
  }

  const db = readWorkforceDb();
  return {
    records: db.attendance,
    corrections: db.corrections,
    auditLogs: db.auditLogs,
  };
}

export async function checkInRepo(
  actor: EmployeeProfile,
  date: string,
  status: AttendanceStatus,
  location?: string,
  notes?: string
): Promise<AttendanceRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: existing } = await admin
      .from('attendance_records')
      .select('*')
      .eq('employee_id', actor.id)
      .eq('attendance_date', date)
      .maybeSingle();

    if (existing?.check_in_at) {
      throw new Error('CONFLICT:Duplicate check-in: already checked in for this date.');
    }

    const { data: saved, error } = existing
      ? await admin
          .from('attendance_records')
          .update({
            check_in_at: now,
            status,
            location: location || existing.location,
            notes: notes || existing.notes,
            updated_at: now,
          })
          .eq('id', existing.id)
          .select('*')
          .single()
      : await admin
          .from('attendance_records')
          .insert({
            employee_id: actor.id,
            attendance_date: date,
            check_in_at: now,
            status,
            location: location || 'Aura Built HQ',
            notes: notes || '',
          })
          .select('*')
          .single();

    if (error || !saved) {
      if (error?.code === '23505') {
        throw new Error('CONFLICT:Duplicate check-in: already checked in for this date.');
      }
      throw new Error('Attendance check-in could not be completed.');
    }

    await admin.from('attendance_audit_logs').insert({
      attendance_id: saved.id,
      employee_id: actor.id,
      actor_id: actor.id,
      action: 'Employee Check-In',
      new_state: { status, checkInAt: now },
      comment: notes || null,
    });

    return {
      id: saved.id,
      employeeId: actor.id,
      employeeCode: actor.employeeCode,
      employeeName: actor.fullName,
      department: actor.department,
      date,
      checkInAt: saved.check_in_at,
      checkOutAt: saved.check_out_at,
      totalMinutes: saved.total_minutes ?? 0,
      status: saved.status,
      location: saved.location ?? undefined,
      notes: saved.notes ?? undefined,
      updatedAt: saved.updated_at,
    };
  }

  return withCheckInLock(() => {
    const db = readWorkforceDb();
    const existing = db.attendance.find(
      (a) => a.employeeId === actor.id && a.date === date
    );
    if (existing && existing.checkInAt) {
      throw new Error('CONFLICT:Duplicate check-in: already checked in for this date.');
    }

    let rec: AttendanceRecord;
    if (!existing) {
      rec = {
        id: `att-${crypto.randomUUID().slice(0, 8)}`,
        employeeId: actor.id,
        employeeCode: actor.employeeCode,
        employeeName: actor.fullName,
        department: actor.department,
        date,
        checkInAt: now,
        checkOutAt: null,
        totalMinutes: 0,
        status,
        location: location || 'Aura Built HQ',
        notes: notes || '',
        updatedAt: now,
      };
      db.attendance.unshift(rec);
    } else {
      existing.checkInAt = now;
      existing.status = status;
      existing.location = location || existing.location;
      existing.notes = notes || existing.notes;
      existing.updatedAt = now;
      rec = existing;
    }

    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      attendanceId: rec.id,
      employeeId: actor.id,
      employeeName: actor.fullName,
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'Employee Check-In',
      newState: `${rec.status} at ${rec.checkInAt}`,
      comment: notes,
      createdAt: now,
    });

    writeWorkforceDb(db);
    return rec;
  });
}

export async function checkOutRepo(
  actor: EmployeeProfile,
  date: string,
  notes?: string
): Promise<AttendanceRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: rec } = await admin
      .from('attendance_records')
      .select('*')
      .eq('employee_id', actor.id)
      .eq('attendance_date', date)
      .maybeSingle();

    if (!rec || !rec.check_in_at) {
      throw new Error('BAD_REQUEST:Invalid check-out: no active check-in found for today.');
    }
    if (rec.check_out_at) {
      throw new Error('CONFLICT:Duplicate check-out: already checked out for today.');
    }

    const minutes = Math.max(
      0,
      Math.round((new Date(now).getTime() - new Date(rec.check_in_at).getTime()) / 60000)
    );

    const { data: updated, error } = await admin
      .from('attendance_records')
      .update({
        check_out_at: now,
        total_minutes: minutes,
        notes: notes ? `${rec.notes ? rec.notes + ' · ' : ''}${notes}` : rec.notes,
        updated_at: now,
      })
      .eq('id', rec.id)
      .select('*')
      .single();

    if (error || !updated) throw new Error(error?.message || 'Check-out failed.');

    await admin.from('attendance_audit_logs').insert({
      attendance_id: updated.id,
      employee_id: actor.id,
      actor_id: actor.id,
      action: 'Employee Check-Out',
      new_state: { checkOutAt: now, totalMinutes: minutes },
      comment: notes || null,
    });

    return {
      id: updated.id,
      employeeId: actor.id,
      employeeCode: actor.employeeCode,
      employeeName: actor.fullName,
      department: actor.department,
      date,
      checkInAt: updated.check_in_at,
      checkOutAt: updated.check_out_at,
      totalMinutes: updated.total_minutes ?? 0,
      status: updated.status,
      location: updated.location ?? undefined,
      notes: updated.notes ?? undefined,
      updatedAt: updated.updated_at,
    };
  }

  const db = readWorkforceDb();
  const rec = db.attendance.find(
    (a) => a.employeeId === actor.id && a.date === date
  );
  if (!rec || !rec.checkInAt) {
    throw new Error('BAD_REQUEST:Invalid check-out: no active check-in found for today.');
  }
  if (rec.checkOutAt) {
    throw new Error('CONFLICT:Duplicate check-out: already checked out for today.');
  }

  const minutes = Math.max(
    0,
    Math.round((new Date(now).getTime() - new Date(rec.checkInAt).getTime()) / 60000)
  );
  rec.checkOutAt = now;
  rec.totalMinutes = minutes;
  rec.notes = notes ? `${rec.notes ? rec.notes + ' · ' : ''}${notes}` : rec.notes;
  rec.updatedAt = now;

  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    attendanceId: rec.id,
    employeeId: actor.id,
    employeeName: actor.fullName,
    actorId: actor.id,
    actorName: actor.fullName,
    action: 'Employee Check-Out',
    newState: `Checked out (${minutes} mins total)`,
    comment: notes,
    createdAt: now,
  });

  writeWorkforceDb(db);
  return rec;
}

/* ==========================================================================
   LEAVE REQUESTS, BALANCES, WORK REPORTS, DEPARTMENTS, SCHEDULES, TIMESHEETS
   ========================================================================== */

export async function listLeaveRequestsRepo(): Promise<LeaveRequestRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [lvRes, empRes] = await Promise.all([
      admin.from('leave_requests').select('*').order('created_at', { ascending: false }),
      admin.from('employees').select('id, full_name, department'),
    ]);
    const empMap = new Map<string, { name: string; dept: string }>(
      (empRes.data ?? []).map((e: { id: string; full_name: string; department: string }) => [
        e.id,
        { name: e.full_name, dept: e.department },
      ])
    );
    return (lvRes.data ?? []).map((l) => ({
      id: l.id,
      employeeId: l.employee_id,
      employeeName: empMap.get(l.employee_id)?.name ?? '',
      department: empMap.get(l.employee_id)?.dept ?? '',
      leaveType: l.leave_type,
      startDate: l.start_date,
      endDate: l.end_date,
      days: Number(l.days),
      reason: l.reason,
      status: l.status,
      reviewedBy: l.reviewed_by ? empMap.get(l.reviewed_by)?.name : undefined,
      reviewComment: l.review_comment ?? undefined,
      createdAt: l.created_at,
    }));
  }
  return readWorkforceDb().leaveRequests;
}

export async function listLeaveBalancesRepo(
  employeeId?: string
): Promise<LeaveBalanceRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    let query = admin.from('leave_balances').select('*');
    if (employeeId) query = query.eq('employee_id', employeeId);
    const { data } = await query;
    return (data ?? []).map((b) => ({
      id: b.id,
      employeeId: b.employee_id,
      leaveType: b.leave_type_id,
      year: b.year,
      allocatedDays: Number(b.allocated_days),
      usedDays: Number(b.used_days),
    }));
  }
  const all = readWorkforceDb().leaveBalances;
  return employeeId ? all.filter((b) => b.employeeId === employeeId) : all;
}

export async function listWorkReportsRepo(): Promise<DailyWorkReport[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [repRes, empRes] = await Promise.all([
      admin.from('daily_work_reports').select('*').order('report_date', { ascending: false }),
      admin.from('employees').select('id, full_name'),
    ]);
    const nameMap = new Map<string, string>(
      (empRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );
    return (repRes.data ?? []).map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      employeeName: nameMap.get(r.employee_id) ?? '',
      reportDate: r.report_date,
      summary: r.summary,
      completedItems: r.completed_items ?? [],
      blockers: r.blockers ?? undefined,
      managerFeedback: r.manager_feedback ?? undefined,
      feedbackBy: r.feedback_by ? nameMap.get(r.feedback_by) : undefined,
      createdAt: r.created_at,
    }));
  }
  return readWorkforceDb().workReports;
}

export async function listDepartmentsRepo(): Promise<DepartmentRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data } = await admin.from('departments').select('*').order('name');
    return (data ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description ?? undefined,
      headEmployeeId: d.head_employee_id ?? null,
    }));
  }
  return readWorkforceDb().departments;
}

export async function createDepartmentRepo(
  name: string,
  description?: string
): Promise<DepartmentRecord> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('departments')
      .insert({ name: name.trim(), description: description?.trim() || null })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to create department');
    return {
      id: data.id,
      name: data.name,
      description: data.description ?? undefined,
      headEmployeeId: data.head_employee_id ?? null,
    };
  }
  const db = readWorkforceDb();
  const dept: DepartmentRecord = {
    id: `dept-${crypto.randomUUID().slice(0, 6)}`,
    name: name.trim(),
    description: description?.trim(),
    headEmployeeId: null,
  };
  db.departments.push(dept);
  writeWorkforceDb(db);
  return dept;
}

export async function listWorkSchedulesRepo(
  employeeId?: string
): Promise<WorkScheduleRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    let query = admin.from('work_schedules').select('*');
    if (employeeId) query = query.eq('employee_id', employeeId);
    const { data } = await query;
    return (data ?? []).map((s) => ({
      id: s.id,
      employeeId: s.employee_id,
      dayOfWeek: s.day_of_week,
      startTime: s.start_time,
      endTime: s.end_time,
      isRemote: s.is_remote,
      isWorkingDay: s.is_working_day,
    }));
  }
  const all = readWorkforceDb().workSchedules;
  return employeeId ? all.filter((s) => s.employeeId === employeeId) : all;
}

export async function listTimesheetsRepo(
  employeeId?: string
): Promise<TimesheetRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    let query = admin.from('timesheets').select('*').order('week_start_date', { ascending: false });
    if (employeeId) query = query.eq('employee_id', employeeId);
    const [tsRes, empRes] = await Promise.all([
      query,
      admin.from('employees').select('id, full_name'),
    ]);
    const nameMap = new Map<string, string>(
      (empRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );
    return (tsRes.data ?? []).map((t) => ({
      id: t.id,
      employeeId: t.employee_id,
      employeeName: nameMap.get(t.employee_id) ?? '',
      weekStartDate: t.week_start_date,
      totalMinutes: t.total_minutes,
      status: t.status,
      approvedBy: t.approved_by,
      submittedAt: t.submitted_at,
    }));
  }
  const all = readWorkforceDb().timesheets;
  return employeeId ? all.filter((t) => t.employeeId === employeeId) : all;
}
