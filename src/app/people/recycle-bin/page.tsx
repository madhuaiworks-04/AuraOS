'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { EmployeeProfile, WidgetStatus } from '@/types/aura';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { WidgetStateWrapper } from '@/components/ui/WidgetStateWrapper';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';

interface DependencyItem {
  label: string;
  count: number;
}

export default function EmployeeRecycleBinPage() {
  const { user } = useUser();
  const canAccess = isAdminOrSuper(user.role);
  const isSuperAdmin = user.role === 'super_admin';

  const [archivedEmployees, setArchivedEmployees] = useState<EmployeeProfile[]>([]);
  const [status, setStatus] = useState<WidgetStatus>('loading');
  const [authRequired, setAuthRequired] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Permanent delete modal state (Super Admin only)
  const [deleteTarget, setDeleteTarget] = useState<EmployeeProfile | null>(null);
  const [depLoading, setDepLoading] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  const [dependencies, setDependencies] = useState<DependencyItem[]>([]);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [revokingAuth, setRevokingAuth] = useState(false);

  const fetchRecycleBin = useCallback(async () => {
    setStatus('loading');
    setAuthRequired(false);
    setForbidden(false);
    try {
      const res = await fetch('/api/employees/recycle-bin', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthRequired(true);
        setStatus('error');
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        setStatus('error');
        return;
      }
      if (!res.ok) throw new Error('Failed to load Recycle Bin');
      const data = (await res.json()) as { archivedEmployees: EmployeeProfile[] };
      setArchivedEmployees(data.archivedEmployees ?? []);
      setStatus((data.archivedEmployees ?? []).length === 0 ? 'empty' : 'success');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    fetchRecycleBin();
  }, [fetchRecycleBin]);

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(archivedEmployees.map((e) => e.department)))],
    [archivedEmployees]
  );

  const roles = useMemo(
    () =>
      [
        'All',
        ...Array.from(new Set(archivedEmployees.map((e) => e.previousRole || e.role))),
      ],
    [archivedEmployees]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return archivedEmployees.filter((e) => {
      const prevRole = e.previousRole || e.role;
      if (departmentFilter !== 'All' && e.department !== departmentFilter) return false;
      if (roleFilter !== 'All' && prevRole !== roleFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
      );
    });
  }, [archivedEmployees, search, departmentFilter, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleRestore = async (emp: EmployeeProfile) => {
    setFeedback(null);
    if (
      !window.confirm(
        `Restore ${emp.fullName} from the Recycle Bin? Their profile and historical records will be restored, while login access remains Deactivated until explicitly reactivated.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/employees/${emp.id}/restore`, {
      method: 'POST',
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Failed to restore employee.' });
      return;
    }
    setFeedback({
      type: 'success',
      text: `${emp.fullName} restored to Employee Directory. Login remains Deactivated until reactivated.`,
    });
    fetchRecycleBin();
  };

  const openPermanentDeleteModal = async (emp: EmployeeProfile) => {
    setDeleteTarget(emp);
    setConfirmChecked(false);
    setConfirmWord('');
    setDependencies([]);
    setCanDelete(false);
    setDepLoading(true);
    try {
      const res = await fetch(`/api/employees/${emp.id}/permanent`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          canDelete: boolean;
          dependencies: DependencyItem[];
        };
        setCanDelete(data.canDelete);
        setDependencies(data.dependencies ?? []);
      }
    } finally {
      setDepLoading(false);
    }
  };

  const handlePermanentDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/employees/${deleteTarget.id}/permanent`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmPermanentDelete: true,
          reason: 'Confirmed permanent deletion by Super Admin from Recycle Bin.',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'Permanent deletion was blocked.',
        });
        setDeleteTarget(null);
        return;
      }
      setFeedback({
        type: 'success',
        text: `${deleteTarget.fullName} was permanently deleted.`,
      });
      setDeleteTarget(null);
      fetchRecycleBin();
    } finally {
      setDeleting(false);
    }
  };

  const handleRevokeAuthAccess = async () => {
    if (!deleteTarget) return;
    setRevokingAuth(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/employees/${deleteTarget.id}/revoke-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmRevokeAuth: true,
          reason: 'Revoked Supabase Auth identity while preserving historical records.',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'Unable to revoke Auth identity.',
        });
        setDeleteTarget(null);
        return;
      }
      setFeedback({
        type: 'success',
        text: `Login identity revoked for ${deleteTarget.fullName}. Archived profile and all historical records remain preserved.`,
      });
      setDeleteTarget(null);
      fetchRecycleBin();
    } finally {
      setRevokingAuth(false);
    }
  };

  const columns: ColumnDef<EmployeeProfile>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{r.fullName}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {r.employeeCode} · {r.email}
          </p>
        </div>
      ),
    },
    {
      key: 'roleDept',
      header: 'Designation & Dept',
      render: (r) => (
        <div className="text-xs">
          <p className="text-[var(--text-primary)]">{r.designation}</p>
          <p className="text-[var(--text-muted)]">{r.department}</p>
        </div>
      ),
    },
    {
      key: 'previousRole',
      header: 'Previous Role',
      render: (r) => (
        <StatusBadge status="info" label={(r.previousRole || r.role).replace('_', ' ')} />
      ),
    },
    {
      key: 'archivedMeta',
      header: 'Archived',
      render: (r) => (
        <div className="text-xs">
          <p className="text-[var(--text-secondary)]">
            {r.archivedAt ? new Date(r.archivedAt).toLocaleString() : '—'}
          </p>
          <p className="text-[var(--text-muted)]">
            By: {r.archivedByName || 'Administrator'}
          </p>
        </div>
      ),
    },
    {
      key: 'accountStatus',
      header: 'Account Status',
      render: (r) => <StatusBadge status="overdue" label={r.accountStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right' as const,
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleRestore(r)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => openPermanentDeleteModal(r)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--status-overdue)] hover:opacity-90"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">
            Employee Recycle Bin
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Archived employee accounts with deactivated login and preserved historical records.
          </p>
        </div>
        <Link
          href="/people/employees"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Employees
        </Link>
      </div>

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

      {authRequired ? (
        <AuthRequiredState message="Sign in as an authorized administrator to view the Employee Recycle Bin." />
      ) : forbidden || !canAccess ? (
        <div className="aura-card p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[var(--status-overdue)]" />
          <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            Administrator Access Required
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Only authorized administrators and Super Admins can view or restore archived employee accounts.
          </p>
        </div>
      ) : (
        <>
          <div className="aura-card p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search archived employees by name, email, or ID..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
              />
            </div>

            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All Departments' : d}
                </option>
              ))}
            </select>

            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r === 'All' ? 'All Previous Roles' : r.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>

          <WidgetStateWrapper
            status={filtered.length === 0 && status === 'success' ? 'empty' : status}
            emptyTitle="Recycle Bin is empty"
            emptyDescription="No archived employee accounts match your current filters."
          >
            <DataTable
              columns={columns}
              data={paginated}
              keyExtractor={(r) => r.id}
            />

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
                <span>
                  Page {page} of {totalPages} ({filtered.length} archived)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </WidgetStateWrapper>
        </>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--status-overdue)] mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Permanently Delete Employee
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  This action cannot be undone. Target: <strong>{deleteTarget.fullName}</strong> ({deleteTarget.email}).
                </p>
              </div>
            </div>

            {depLoading ? (
              <p className="text-xs text-[var(--text-muted)]">
                Checking historical attendance, payroll, finance, and audit dependencies...
              </p>
            ) : !canDelete ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3.5 text-xs text-[var(--status-overdue)] space-y-1.5">
                  <p className="font-semibold">Permanent Deletion Blocked</p>
                  <p>
                    Deleting this employee database record would compromise business, payroll, or audit integrity. The following historical records are preserved:
                  </p>
                  <ul className="list-disc pl-4">
                    {dependencies.map((d) => (
                      <li key={d.label}>
                        {d.count} {d.label}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5 text-xs text-[var(--text-secondary)] space-y-2">
                  {deleteTarget.authUserId ? (
                    <>
                      <p className="font-medium text-[var(--text-primary)]">
                        Optional Safe Cleanup: Revoke Login Identity
                      </p>
                      <p className="text-[var(--text-muted)]">
                        You can permanently delete their Supabase Auth login identity while keeping the archived employee record and all historical data intact.
                      </p>
                      <button
                        type="button"
                        disabled={revokingAuth}
                        onClick={handleRevokeAuthAccess}
                        className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                      >
                        {revokingAuth ? 'Revoking Login Identity...' : 'Revoke Login Identity (Keep History)'}
                      </button>
                    </>
                  ) : (
                    <p className="text-[var(--text-muted)]">
                      This archived employee already has no active login identity (Deactivated). Keep it in the Recycle Bin to preserve historical records.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[var(--status-success)]">
                  No historical dependencies found. Account is eligible for permanent deletion.
                </p>
                <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={confirmChecked}
                    onChange={(e) => setConfirmChecked(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I understand permanent deletion cannot be undone and removes this unused profile.
                  </span>
                </label>
                <div>
                  <label className="block text-xs text-[var(--text-muted)]">
                    Type DELETE to confirm
                  </label>
                  <input
                    value={confirmWord}
                    onChange={(e) => setConfirmWord(e.target.value)}
                    placeholder="DELETE"
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                {canDelete ? 'Cancel' : 'Cancel & Return to Recycle Bin'}
              </button>
              {canDelete && (
                <button
                  type="button"
                  disabled={!confirmChecked || confirmWord !== 'DELETE' || deleting}
                  onClick={handlePermanentDelete}
                  className="rounded-lg px-3.5 py-2 text-xs font-medium text-white disabled:opacity-40"
                  style={{ backgroundColor: 'var(--status-overdue)' }}
                >
                  {deleting ? 'Deleting...' : 'Permanently Delete'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
