'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  Clock,
  FileEdit,
  History,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import {
  AttendanceAuditEntry,
  AttendanceCorrectionRequest,
  AttendanceRecord,
  AttendanceStatus,
  EmployeeProfile,
} from '@/types/aura';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useUser } from '@/lib/auth/UserContext';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { SemanticStatus } from '@/lib/theme/tokens';

function attendanceSemantic(status: AttendanceStatus): SemanticStatus {
  switch (status) {
    case 'Present':
    case 'Work From Home':
      return 'success';
    case 'Late':
    case 'Half Day':
    case 'Pending Verification':
      return 'pending';
    case 'Absent':
      return 'overdue';
    case 'On Leave':
    case 'Holiday':
      return 'info';
    default:
      return 'info';
  }
}

export default function AttendancePage() {
  const { user } = useUser();

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditEntry[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState('');

  const [calendarMode, setCalendarMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [employeeFilter, setEmployeeFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [activeTab, setActiveTab] = useState<'records' | 'corrections' | 'audit'>('records');

  // Self Check-In / Correction State
  const [checkInLocation, setCheckInLocation] = useState('Aura Built HQ');
  const [checkInStatus, setCheckInStatus] = useState<AttendanceStatus>('Present');
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [correctionDate, setCorrectionDate] = useState(new Date().toISOString().slice(0, 10));
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionStatus, setCorrectionStatus] = useState<AttendanceStatus>('Present');

  const canReview =
    isAdminOrSuper(user.role) ||
    hasPermission(user.role, 'attendance:approve') ||
    hasPermission(user.role, 'attendance:approve_team');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [attRes, empRes] = await Promise.all([
        fetch('/api/attendance', { cache: 'no-store' }),
        fetch('/api/employees', { cache: 'no-store' }),
      ]);
      if (attRes.ok) {
        const data = (await attRes.json()) as {
          records: AttendanceRecord[];
          corrections: AttendanceCorrectionRequest[];
          auditLogs: AttendanceAuditEntry[];
        };
        setRecords(data.records);
        setCorrections(data.corrections);
        setAuditLogs(data.auditLogs);
      }
      if (empRes.ok) {
        const empData = (await empRes.json()) as { employees: EmployeeProfile[] };
        setEmployees(empData.employees);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const today = new Date().toISOString().slice(0, 10);
  const myTodayRecord = records.find(
    (r) => r.employeeId === (user.employeeId || user.id) && r.date === today
  );

  const handleCheckIn = async () => {
    setActionError('');
    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'check_in',
        location: checkInLocation,
        status: checkInStatus,
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setActionError(d.error || 'Check-in failed.');
      return;
    }
    loadData();
  };

  const handleCheckOut = async () => {
    setActionError('');
    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'check_out' }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setActionError(d.error || 'Check-out failed.');
      return;
    }
    loadData();
  };

  const handleRequestCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'request_correction',
        date: correctionDate,
        requestedStatus: correctionStatus,
        reason: correctionReason,
      }),
    });
    setCorrectionReason('');
    setCorrectionModalOpen(false);
    loadData();
  };

  const handleReviewCorrection = async (
    correctionId: string,
    decision: 'Approved' | 'Rejected'
  ) => {
    await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'review_correction',
        correctionId,
        decision,
        reviewComment: `${decision} by ${user.name}`,
      }),
    });
    loadData();
  };

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(records.map((r) => r.department)))],
    [records]
  );

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (employeeFilter !== 'All' && r.employeeId !== employeeFilter) return false;
      if (departmentFilter !== 'All' && r.department !== departmentFilter) return false;
      if (calendarMode === 'daily') return r.date === today;
      return true;
    });
  }, [records, employeeFilter, departmentFilter, calendarMode, today]);

  const todayRecords = records.filter((r) => r.date === today);
  const presentToday = todayRecords.filter(
    (r) => r.status === 'Present' || r.status === 'Work From Home'
  ).length;
  const absentToday = todayRecords.filter((r) => r.status === 'Absent').length;
  const lateToday = todayRecords.filter((r) => r.status === 'Late').length;
  const onLeaveToday = todayRecords.filter((r) => r.status === 'On Leave').length;
  const missingCheckOut = todayRecords.filter((r) => r.checkInAt && !r.checkOutAt).length;
  const pendingCorrections = corrections.filter((c) => c.status === 'Pending').length;

  const columns: ColumnDef<AttendanceRecord>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{r.employeeName}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {r.employeeCode} · {r.department}
          </p>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      render: (r) => <span className="text-xs text-[var(--text-secondary)]">{r.date}</span>,
    },
    {
      key: 'checkIn',
      header: 'Check In',
      render: (r) => (
        <span className="text-xs font-mono">
          {r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
        </span>
      ),
    },
    {
      key: 'checkOut',
      header: 'Check Out',
      render: (r) => (
        <span className="text-xs font-mono">
          {r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'Duration',
      render: (r) => (
        <span className="text-xs font-medium">
          {r.totalMinutes > 0
            ? `${Math.floor(r.totalMinutes / 60)}h ${r.totalMinutes % 60}m`
            : '—'}
        </span>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      render: (r) => <span className="text-xs text-[var(--text-muted)]">{r.location || '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={attendanceSemantic(r.status)} label={r.status} />,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Self Check-In Bar */}
      {actionError && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-xs font-medium"
          style={{
            borderColor: 'var(--status-overdue-border)',
            backgroundColor: 'var(--status-overdue-bg)',
            color: 'var(--status-overdue)',
          }}
        >
          {actionError}
        </div>
      )}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">
            Attendance Management
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Daily check-ins, team attendance calendar, correction approvals, and audit trail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={checkInStatus}
            onChange={(e) => setCheckInStatus(e.target.value as AttendanceStatus)}
            aria-label="Attendance mode"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="Present">Present (HQ)</option>
            <option value="Work From Home">Work From Home</option>
            <option value="Half Day">Half Day</option>
          </select>
          <input
            type="text"
            value={checkInLocation}
            onChange={(e) => setCheckInLocation(e.target.value)}
            placeholder="Location (optional)"
            className="w-36 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          {!myTodayRecord?.checkInAt ? (
            <button
              type="button"
              onClick={handleCheckIn}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <LogIn className="h-3.5 w-3.5" />
              Check In
            </button>
          ) : !myTodayRecord?.checkOutAt ? (
            <button
              type="button"
              onClick={handleCheckOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-highlight)] bg-[var(--bg-card-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Check Out
            </button>
          ) : (
            <StatusBadge status="success" label="Checked Out Today" />
          )}

          <button
            type="button"
            onClick={() => setCorrectionModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <FileEdit className="h-3.5 w-3.5" />
            Request Correction
          </button>
        </div>
      </div>

      {/* Admin Attendance Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Present Today', value: presentToday },
          { label: 'Absent Today', value: absentToday },
          { label: 'Late Arrivals', value: lateToday },
          { label: 'On Leave', value: onLeaveToday },
          { label: 'Missing Check-outs', value: missingCheckOut },
          { label: 'Pending Corrections', value: pendingCorrections },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <p className="text-[11px] text-[var(--text-muted)]">{stat.label}</p>
            <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs & Calendar Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'records', label: 'Attendance Records', icon: Clock },
            { id: 'corrections', label: `Corrections (${pendingCorrections})`, icon: FileEdit },
            { id: 'audit', label: 'Audit Trail', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as 'records' | 'corrections' | 'audit')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  activeTab === t.id
                    ? 'border-[var(--accent-highlight)] bg-[var(--bg-card-subtle)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] p-0.5 text-xs">
            {(['daily', 'weekly', 'monthly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setCalendarMode(m)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 capitalize ${
                  calendarMode === m
                    ? 'bg-[var(--bg-card-subtle)] font-medium text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <CalendarIcon className="h-3 w-3" />
                {m}
              </button>
            ))}
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter attendance by department"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'All Departments' : d}
              </option>
            ))}
          </select>

          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            aria-label="Filter attendance by employee"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <option value="All">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tab Content */}
      {loading ? (
        <div className="h-48 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />
      ) : activeTab === 'records' ? (
        <DataTable
          data={filteredRecords}
          columns={columns}
          keyExtractor={(r) => r.id}
          emptyMessage="No attendance records found for the selected view."
        />
      ) : activeTab === 'corrections' ? (
        <div className="space-y-3">
          {corrections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] p-8 text-center text-sm text-[var(--text-muted)]">
              No attendance correction requests.
            </div>
          ) : (
            corrections.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {c.employeeName}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {c.date} · Requested: {c.requestedStatus}
                    </span>
                    <StatusBadge
                      status={
                        c.status === 'Approved'
                          ? 'success'
                          : c.status === 'Rejected'
                          ? 'overdue'
                          : 'pending'
                      }
                      label={c.status}
                    />
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{c.reason}</p>
                  {c.reviewComment && (
                    <p className="mt-1 text-[11px] text-[var(--accent-highlight)]">
                      Review note: {c.reviewComment}
                    </p>
                  )}
                </div>

                {canReview && c.status === 'Pending' && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReviewCorrection(c.id, 'Approved')}
                      className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                      style={{ backgroundColor: 'var(--status-success)' }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewCorrection(c.id, 'Rejected')}
                      className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                      style={{ backgroundColor: 'var(--status-overdue)' }}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
          {auditLogs.map((log) => (
            <div key={log.id} className="px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  {log.action} — {log.employeeName}
                </span>
                <span className="text-[var(--text-muted)]">
                  {new Date(log.createdAt).toLocaleString()} · By {log.actorName}
                </span>
              </div>
              {(log.previousState || log.newState) && (
                <p className="mt-1 text-[var(--text-muted)]">
                  {log.previousState ? `From: ${log.previousState} → ` : ''}
                  {log.newState}
                </p>
              )}
              {log.comment && (
                <p className="mt-0.5 text-[var(--text-secondary)]">Note: {log.comment}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Request Correction Modal */}
      {correctionModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4"
          onClick={() => setCorrectionModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-brand text-2xl text-[var(--text-primary)]">
              Request Attendance Correction
            </h2>
            <form onSubmit={handleRequestCorrection} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={correctionDate}
                  onChange={(e) => setCorrectionDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Requested Status
                </label>
                <select
                  value={correctionStatus}
                  onChange={(e) => setCorrectionStatus(e.target.value as AttendanceStatus)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="Present">Present</option>
                  <option value="Work From Home">Work From Home</option>
                  <option value="Half Day">Half Day</option>
                  <option value="Late">Late</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Reason *
                </label>
                <textarea
                  required
                  rows={3}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Explain the missed check-in/out or status adjustment..."
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCorrectionModalOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
