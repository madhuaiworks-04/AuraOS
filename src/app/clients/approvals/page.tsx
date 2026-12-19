'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { ApprovalStatus, ClientApprovalRecord } from '@/types/phase03';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';

export default function ClientApprovalsPage() {
  const { user } = useUser();
  const canReview = isManagerOrAbove(user.role);

  const [approvals, setApprovals] = useState<ClientApprovalRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const loadApprovals = useCallback(async () => {
    const res = await fetch('/api/approvals', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (res.ok) {
      setApprovals(((await res.json()) as { approvals: ClientApprovalRecord[] }).approvals);
    }
  }, []);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const handleReview = async (
    id: string,
    decision: Extract<ApprovalStatus, 'Approved' | 'Revision Requested' | 'Rejected'>
  ) => {
    await fetch(`/api/approvals/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        comments: `${decision} via Client Approval Center`,
      }),
    });
    loadApprovals();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">
          Client Approval Center
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Review deliverables, designs, content, and milestones. Decisions automatically update linked deliverables.
        </p>
      </div>

      <div className="space-y-3">
        {approvals.map((app) => (
          <div
            key={app.id}
            className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{app.title}</span>
                <StatusBadge
                  status={
                    app.status === 'Approved'
                      ? 'success'
                      : app.status === 'Rejected'
                      ? 'overdue'
                      : 'pending'
                  }
                  label={app.status}
                />
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {app.approvalType} · v{app.submittedVersion} · {app.clientName} · {app.projectName}
              </p>
            </div>

            {canReview && app.status === 'Pending' && (
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleReview(app.id, 'Approved')}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--status-success)' }}
                >
                  <Check className="h-3.5 w-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleReview(app.id, 'Revision Requested')}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--status-pending)' }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Revision
                </button>
                <button
                  type="button"
                  onClick={() => handleReview(app.id, 'Rejected')}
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
    </div>
  );
}
