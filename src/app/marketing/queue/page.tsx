'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Send, Loader2, CheckCircle2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import type { ContentItemRecord } from '@/types/phase06';

export default function PublishingQueuePage() {
  const { user, isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<ContentItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canManage = isManagerOrAbove(user.role);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/marketing/content');
      if (!res.ok) throw new Error('Failed to load publishing queue.');
      const d = (await res.json()) as { contentItems: ContentItemRecord[] };
      setItems(
        d.contentItems.filter(
          (i) => i.status === 'Approved' || i.status === 'Scheduled' || i.status === 'Published'
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadQueue();
  }, [isAuthenticatedSession, loadQueue]);

  async function markPublished(id: string) {
    setError(null);
    try {
      const res = await fetch('/api/marketing/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: 'Published', publishingMethod: 'MANUAL' }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to mark published.');
      await loadQueue();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update queue item.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Send className="w-6 h-6 text-[#F5822A]" />
          Publishing Queue
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Approved and scheduled posts ready for publishing across Aura Built and client channels.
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
          Loading publishing queue...
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#293442] bg-[#1D2733] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <div>
                <div className="text-xs text-[#9AA6B2]">
                  <span className="font-mono text-[#F5822A]">{item.contentCode}</span> ·{' '}
                  {item.accountScope === 'Client' ? item.clientName : 'Aura Built'} · {item.platform}
                </div>
                <h3 className="text-base font-semibold text-[#F4F6F8] mt-0.5">{item.title}</h3>
                <p className="text-xs text-[#9AA6B2]">
                  Schedule: {item.scheduledDate || 'Immediate'} {item.scheduledTime || ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={toSemanticStatus(item.status)} label={item.status} />
                {canManage && (item.status === 'Approved' || item.status === 'Scheduled') && (
                  <button
                    onClick={() => void markPublished(item.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark as Manually Published
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
