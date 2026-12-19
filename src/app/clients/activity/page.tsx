'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ClientApprovalHistoryRecord, LeadActivityRecord } from '@/types/phase03';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

export default function ClientActivityPage() {
  const [leadActivities, setLeadActivities] = useState<LeadActivityRecord[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ClientApprovalHistoryRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const loadActivity = useCallback(async () => {
    const [lRes, aRes] = await Promise.all([
      fetch('/api/leads', { cache: 'no-store' }),
      fetch('/api/approvals', { cache: 'no-store' }),
    ]);
    if (lRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (lRes.ok) {
      setLeadActivities(((await lRes.json()) as { activities: LeadActivityRecord[] }).activities);
    }
    if (aRes.ok) {
      setApprovalHistory(((await aRes.json()) as { history: ClientApprovalHistoryRecord[] }).history);
    }
  }, []);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Client Activity</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Unified timeline of CRM lead interactions, conversions, and client approval events.
        </p>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        {leadActivities.map((act) => (
          <div key={act.id} className="px-5 py-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status="info" label={act.activityType} />
              <span className="text-[var(--text-muted)]">
                {new Date(act.createdAt).toLocaleString()}
              </span>
            </div>
            <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">{act.summary}</p>
            <p className="text-[var(--text-muted)]">By {act.actorName}</p>
          </div>
        ))}
        {approvalHistory.map((h) => (
          <div key={h.id} className="px-5 py-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status="marketing" label={`Approval: ${h.action}`} />
              <span className="text-[var(--text-muted)]">
                {new Date(h.createdAt).toLocaleString()}
              </span>
            </div>
            <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
              {h.comments || h.action}
            </p>
            <p className="text-[var(--text-muted)]">By {h.actorName}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
