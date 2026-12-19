'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { LeaveRequestRecord } from '@/types/aura';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useUser } from '@/lib/auth/UserContext';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';

export default function LeaveManagementPage() {
  const { user } = useUser();
  const [requests, setRequests] = useState<LeaveRequestRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [leaveType, setLeaveType] = useState<'Annual' | 'Sick' | 'Personal' | 'Unpaid'>('Annual');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const canApprove =
    isAdminOrSuper(user.role) ||
    hasPermission(user.role, 'leave:approve') ||
    hasPermission(user.role, 'leave:approve_team');

  const loadLeave = useCallback(async () => {
    const res = await fetch('/api/leave', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { leaveRequests: LeaveRequestRecord[] };
      setRequests(data.leaveRequests);
    }
  }, []);

  useEffect(() => {
    loadLeave();
  }, [loadLeave]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await fetch('/api/leave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'apply',
        leaveType,
        startDate,
        endDate,
        days,
        reason,
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Unable to submit leave request.');
      return;
    }
    setReason('');
    setModalOpen(false);
    loadLeave();
  };

  const handleReview = async (leaveId: string, decision: 'Approved' | 'Rejected') => {
    setErrorMsg('');
    const res = await fetch('/api/leave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'review',
        leaveId,
        decision,
        reviewComment: `${decision} by ${user.name}`,
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Unable to review leave request.');
      return;
    }
    loadLeave();
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">
            Leave Management
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Apply for leave, track balances, and review team leave requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          Apply Leave
        </button>
      </div>

      <div className="space-y-3">
        {requests.map((lv) => (
          <div
            key={lv.id}
            className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {lv.employeeName}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {lv.leaveType} · {lv.startDate} to {lv.endDate} ({lv.days}d)
                </span>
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
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{lv.reason}</p>
            </div>

            {canApprove && lv.status === 'Pending' && (
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleReview(lv.id, 'Approved')}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--status-success)' }}
                >
                  <Check className="h-3.5 w-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleReview(lv.id, 'Rejected')}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--status-overdue)' }}
                >
                  <X className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-brand text-2xl text-[var(--text-primary)]">Apply for Leave</h2>
            {errorMsg && (
              <div
                className="mt-3 rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--status-overdue-border)',
                  backgroundColor: 'var(--status-overdue-bg)',
                  color: 'var(--status-overdue)',
                }}
              >
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleApply} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Leave Type
                </label>
                <select
                  value={leaveType}
                  onChange={(e) =>
                    setLeaveType(e.target.value as 'Annual' | 'Sick' | 'Personal' | 'Unpaid')
                  }
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="Annual">Annual</option>
                  <option value="Sick">Sick</option>
                  <option value="Personal">Personal</option>
                  <option value="Unpaid">Unpaid</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Days
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Reason *
                </label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Submit Leave
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
