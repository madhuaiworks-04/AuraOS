'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Archive,
  ArrowLeft,
  Lock,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  AttendanceAuditEntry,
  AttendanceRecord,
  DailyWorkReport,
  EmployeeProfile,
  LeaveRequestRecord,
} from '@/types/aura';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmployeeFormModal } from '@/components/employees/EmployeeFormModal';

export default function EmployeeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestRecord[]>([]);
  const [workReports, setWorkReports] = useState<DailyWorkReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditEntry[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [allManagers, setAllManagers] = useState<EmployeeProfile[]>([]);
  const [projectCount, setProjectCount] = useState(0);
  const [taskCount, setTaskCount] = useState(0);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [profRes, listRes, projRes, taskRes] = await Promise.all([
        fetch(`/api/employees/${id}`, { cache: 'no-store' }),
        fetch('/api/employees', { cache: 'no-store' }),
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/tasks', { cache: 'no-store' }),
      ]);
      if (!profRes.ok) {
        const errData = (await profRes.json()) as { error?: string };
        setError(errData.error || 'Unable to load employee profile.');
        setLoading(false);
        return;
      }
      const data = (await profRes.json()) as {
        employee: EmployeeProfile;
        attendance: AttendanceRecord[];
        leaveRequests: LeaveRequestRecord[];
        workReports: DailyWorkReport[];
        auditLogs: AttendanceAuditEntry[];
        canEdit: boolean;
      };
      setEmployee(data.employee);
      setAttendance(data.attendance);
      setLeaveRequests(data.leaveRequests);
      setWorkReports(data.workReports);
      setAuditLogs(data.auditLogs);
      setCanEdit(data.canEdit);

      if (listRes.ok) {
        const listData = (await listRes.json()) as { employees: EmployeeProfile[] };
        setAllManagers(listData.employees);
      }
      if (projRes.ok) {
        const projData = (await projRes.json()) as {
          projects: Array<{ id: string; projectManagerId?: string | null }>;
        };
        setProjectCount((projData.projects ?? []).filter((p) => p.projectManagerId === id).length);
      }
      if (taskRes.ok) {
        const taskData = (await taskRes.json()) as {
          tasks: Array<{ id: string; assignedToId?: string | null; assignedToIds?: string[] }>;
        };
        setTaskCount(
          (taskData.tasks ?? []).filter(
            (t) => t.assignedToId === id || (Array.isArray(t.assignedToIds) && t.assignedToIds.includes(id))
          ).length
        );
      }
    } catch {
      setError('Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const toggleAccountStatus = async () => {
    if (!employee) return;
    const nextStatus =
      employee.accountStatus === 'Deactivated' ? 'Active' : 'Deactivated';
    const actionWord = nextStatus === 'Deactivated' ? 'deactivate' : 'reactivate';
    if (!window.confirm(`Confirm you want to ${actionWord} ${employee.fullName}'s account?`)) {
      return;
    }
    const res = await fetch(`/api/employees/${employee.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountStatus: nextStatus }),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      setError(errData.error || `Failed to ${actionWord} account.`);
      return;
    }
    loadProfile();
  };

  const handleArchiveEmployee = async () => {
    if (!employee || archiving) return;
    if (
      !window.confirm(
        'This employee will be moved to the Recycle Bin. Their login access will be disabled, but historical records will be preserved.'
      )
    ) {
      return;
    }
    setArchiving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/employees/${employee.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'Unable to archive employee.',
        });
        setArchiving(false);
        return;
      }
      setFeedback({
        type: 'success',
        text: `${employee.fullName} moved to the Recycle Bin. Redirecting to Employees...`,
      });
      setTimeout(() => {
        router.push('/people/employees');
      }, 600);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Network error while archiving employee.',
      });
      setArchiving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-28 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />
        <div className="h-64 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />
      </div>
    );
  }

  if (error || !employee) {
    return (
      <div className="mx-auto max-w-xl py-12 text-center">
        <p className="text-sm font-semibold text-[var(--status-overdue)]">
          {error || 'Employee not found.'}
        </p>
        <Link
          href="/people/employees"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Employees
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {feedback && (
        <div
          className="rounded-xl border px-4 py-3 text-xs"
          style={{
            borderColor:
              feedback.type === 'success'
                ? 'var(--status-success-border)'
                : 'var(--status-overdue-border)',
            backgroundColor:
              feedback.type === 'success'
                ? 'var(--status-success-bg)'
                : 'var(--status-overdue-bg)',
            color:
              feedback.type === 'success'
                ? 'var(--status-success)'
                : 'var(--status-overdue)',
          }}
        >
          {feedback.text}
        </div>
      )}

      {/* Header Banner */}
      <div
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 sm:flex-row sm:items-center sm:justify-between"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex items-center gap-4">
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold"
            style={{
              backgroundColor: 'var(--aura-vampire-black)',
              color: 'var(--aura-champagne-gold)',
            }}
          >
            {employee.fullName
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
              .toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-brand text-2xl sm:text-3xl text-[var(--text-primary)]">
                {employee.fullName}
              </h1>
              <StatusBadge
                status={employee.employmentStatus === 'Active' ? 'success' : 'pending'}
                label={employee.employmentStatus}
              />
              <StatusBadge
                status={
                  employee.accountStatus === 'Active'
                    ? 'info'
                    : employee.accountStatus === 'Invited'
                    ? 'pending'
                    : 'overdue'
                }
                label={`Account: ${employee.accountStatus}`}
              />
            </div>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {employee.employeeCode} · {employee.designation} · {employee.department}
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleAccountStatus}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              {employee.accountStatus === 'Deactivated' ? (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  Activate Account
                </>
              ) : (
                <>
                  <UserX className="h-3.5 w-3.5" />
                  Deactivate Account
                </>
              )}
            </button>
            {employee.employmentStatus !== 'Archived' && (
              <button
                type="button"
                disabled={archiving}
                onClick={handleArchiveEmployee}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2 text-xs font-medium text-[var(--status-overdue)] hover:opacity-90 disabled:opacity-50"
              >
                <Archive className="h-3.5 w-3.5" />
                {archiving ? 'Archiving...' : 'Archive Employee'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </button>
          </div>
        )}
      </div>

      {/* 4-Quadrant Profile Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Personal Information */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Personal Information
          </h2>
          <dl className="mt-4 divide-y divide-[var(--border-subtle)] text-xs">
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">Email</dt>
              <dd className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {employee.email}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">Phone</dt>
              <dd className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {employee.phone || '—'}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">Address</dt>
              <dd className="font-medium text-[var(--text-primary)]">
                {employee.address ?? (
                  <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                    <Lock className="h-3 w-3" /> Restricted
                  </span>
                )}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">Emergency Contact</dt>
              <dd className="font-medium text-[var(--text-primary)]">
                {employee.emergencyContactName ? (
                  `${employee.emergencyContactName} (${employee.emergencyContactPhone || '—'})`
                ) : (
                  <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                    <Lock className="h-3 w-3" /> Restricted
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </section>

        {/* 2. Professional Information */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Professional Information
          </h2>
          <dl className="mt-4 divide-y divide-[var(--border-subtle)] text-xs">
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">Employment Type</dt>
              <dd className="font-medium text-[var(--text-primary)]">{employee.employmentType}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">Joining Date</dt>
              <dd className="font-medium text-[var(--text-primary)]">{employee.joiningDate}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">Reporting Manager</dt>
              <dd className="font-medium text-[var(--text-primary)]">
                {employee.managerName || 'None (Top Level)'}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-[var(--text-muted)]">RBAC Role</dt>
              <dd className="inline-flex items-center gap-1 font-medium text-[var(--accent-highlight)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {employee.role}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Skills
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {employee.skills.length > 0 ? (
                employee.skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {s}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[var(--text-muted)]">No skills listed.</span>
              )}
            </div>
          </div>

          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Responsibilities
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {employee.responsibilities.length > 0 ? (
                employee.responsibilities.map((resp) => (
                  <span
                    key={resp}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {resp}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[var(--text-muted)]">
                  No responsibilities listed.
                </span>
              )}
            </div>
          </div>
        </section>

        {/* 3. Work Information */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Work &amp; Attendance Summary
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Projects</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                {projectCount}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Tasks</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                {taskCount}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Attendance Logs</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                {attendance.length}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3">
              <p className="text-[11px] text-[var(--text-muted)]">Leave Balance</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                {employee.leaveBalanceDays}d
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Daily Work Reports ({workReports.length})
            </p>
            <div className="mt-2 space-y-2">
              {workReports.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No daily reports submitted yet.</p>
              ) : (
                workReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3 text-xs"
                  >
                    <p className="font-semibold text-[var(--text-primary)]">
                      {rep.reportDate} — {rep.summary}
                    </p>
                    {rep.managerFeedback && (
                      <p className="mt-1 text-[var(--accent-highlight)]">
                        Manager feedback ({rep.feedbackBy}): {rep.managerFeedback}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* 4. Profile Activity & Audit */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Profile Activity &amp; Leave History
          </h2>
          <div className="mt-4 space-y-2.5">
            {leaveRequests.map((lv) => (
              <div
                key={lv.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    {lv.leaveType} Leave ({lv.startDate} to {lv.endDate})
                  </p>
                  <p className="text-[var(--text-muted)]">{lv.reason}</p>
                </div>
                <StatusBadge
                  status={
                    lv.status === 'Approved'
                      ? 'success'
                      : lv.status === 'Rejected'
                      ? 'overdue'
                      : 'pending'
                  }
                  label={lv.status}
                />
              </div>
            ))}
            {auditLogs.slice(0, 5).map((aud) => (
              <div
                key={aud.id}
                className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs"
              >
                <p className="font-medium text-[var(--text-primary)]">
                  {aud.action} · <span className="text-[var(--text-muted)]">{aud.actorName}</span>
                </p>
                {aud.comment && (
                  <p className="mt-0.5 text-[var(--text-muted)]">{aud.comment}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      <EmployeeFormModal
        open={editOpen}
        initialEmployee={employee}
        managers={allManagers}
        onClose={() => setEditOpen(false)}
        onSaved={loadProfile}
      />
    </div>
  );
}
