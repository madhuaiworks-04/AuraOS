'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CalendarDays, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type { ContentItemRecord } from '@/types/phase06';

export default function ContentCalendarPage() {
  const { isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<ContentItemRecord[]>([]);
  const [scopeFilter, setScopeFilter] = useState<'All' | 'Aura Built' | 'Client'>('All');
  const [loading, setLoading] = useState(true);

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/marketing/content');
      if (res.ok) {
        const d = (await res.json()) as { contentItems: ContentItemRecord[] };
        setItems(d.contentItems);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadContent();
  }, [isAuthenticatedSession, loadContent]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const filtered = items
    .filter((i) => scopeFilter === 'All' || i.accountScope === scopeFilter)
    .sort((a, b) => (a.scheduledDate || a.deadlineDate || '9999').localeCompare(b.scheduledDate || b.deadlineDate || '9999'));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-[#F5822A]" />
            Content Calendar
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Scheduled posts and production deadlines across Aura Built and client channels.
          </p>
        </div>
        <div className="flex gap-2">
          {(['All', 'Aura Built', 'Client'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setScopeFilter(s)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                scopeFilter === s
                  ? 'border-[#F5822A] bg-[#F5822A]/15 text-[#F4F6F8]'
                  : 'border-[#293442] bg-[#1D2733] text-[#9AA6B2]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading calendar...
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#293442] bg-[#1D2733] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-[#9AA6B2]">
                  <span className="font-mono text-[#F5822A]">{item.contentCode}</span>
                  <span>·</span>
                  <span>{item.accountScope === 'Client' ? item.clientName : 'Aura Built'}</span>
                  <span>·</span>
                  <span>{item.platform} ({item.contentType})</span>
                </div>
                <h3 className="text-base font-semibold text-[#F4F6F8] mt-1">{item.title}</h3>
                <p className="text-xs text-[#9AA6B2] mt-0.5">
                  Scheduled: {item.scheduledDate || 'Unscheduled'} {item.scheduledTime || ''} · Creator:{' '}
                  {item.assignedCreatorName || 'Unassigned'}
                </p>
              </div>
              <StatusBadge status={toSemanticStatus(item.status)} label={item.status} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
