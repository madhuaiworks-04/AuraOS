'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import type { ContentItemRecord, ContentStatus } from '@/types/phase06';

export default function MarketingApprovalsPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<ContentItemRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canManage = isManagerOrAbove(user.role);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/marketing/content');
      if (!res.ok) throw new Error('Failed to load approvals.');
      const d = (await res.json()) as { contentItems: ContentItemRecord[] };
      setItems(
        d.contentItems.filter(
          (i) =>
            i.status === 'Internal Review' ||
            i.status === 'Client Approval' ||
            i.status === 'Revision Requested'
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load approvals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadApprovals();
  }, [isAuthenticatedSession, loadApprovals]);

  async function decide(id: string, status: ContentStatus) {
    setError(null);
    try {
      const res = await fetch('/api/marketing/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, approvalNotes: notes[id] || '' }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to update approval.');
      await loadApprovals();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval update failed.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <CheckCircle2 className="w-6 h-6 text-[#F5822A]" />
          Content &amp; Client Approvals
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Review internal drafts and client-facing deliverables before scheduling.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading approval queue...
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-mono text-[#F5822A]">
                    {item.contentCode} · {item.accountScope === 'Client' ? item.clientName : 'Aura Built'}
                  </span>
                  <h3 className="text-base font-semibold text-[#F4F6F8] mt-0.5">{item.title}</h3>
                  <p className="text-xs text-[#9AA6B2] mt-1">{item.caption}</p>
                </div>
                <StatusBadge status={toSemanticStatus(item.status)} label={item.status} />
              </div>

              {canManage && (
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#293442]">
                  <input
                    value={notes[item.id] ?? ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [item.id]: e.target.value }))}
                    placeholder="Approval feedback or revision notes..."
                    className="flex-1 rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-1.5 text-xs text-[#F4F6F8]"
                  />
                  <button
                    onClick={() => void decide(item.id, 'Approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    onClick={() => void decide(item.id, 'Revision Requested')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs font-medium text-red-400"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Request Revision
                  </button>
                </div>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
              All content items have been reviewed.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
