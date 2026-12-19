'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type { AuraNotificationRecord } from '@/types/phase07';

const SOURCE_DOMAIN_MAP: Record<string, string> = {
  'Phase 02': 'Workforce',
  'Phase 03': 'CRM & Projects',
  'Phase 04': 'Operations',
  'Phase 05': 'Finance',
  'Phase 06': 'Marketing',
  'Phase 07': 'Communications',
  'Phase 08': 'Financial Intelligence',
};

export default function NotificationsCenterPage() {
  const { isAuthenticatedSession } = useUser();
  const [notifications, setNotifications] = useState<AuraNotificationRecord[]>([]);
  const [domainFilter, setDomainFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const d = (await res.json()) as { notifications: AuraNotificationRecord[] };
        setNotifications(d.notifications);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadNotifications();
  }, [isAuthenticatedSession, loadNotifications]);

  async function markAllRead() {
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_all_read' }),
    });
    if (res.ok) await loadNotifications();
  }

  async function markOneRead(notificationId: string) {
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_read', notificationId }),
    });
    if (res.ok) await loadNotifications();
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const visible = notifications.filter(
    (n) => domainFilter === 'All' || (SOURCE_DOMAIN_MAP[n.sourcePhase] ?? n.category) === domainFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Bell className="w-6 h-6 text-[#F5822A]" />
            Notification Center
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Deduplicated cross-module alerts across Workforce, CRM, Operations, Finance &amp; Marketing.
          </p>
        </div>
        <button
          onClick={() => void markAllRead()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#293442] bg-[#1D2733] hover:bg-[#253140] text-xs font-medium text-[#F4F6F8]"
        >
          <CheckCheck className="w-4 h-4 text-[#F5822A]" />
          Mark all as read
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {['All', 'Workforce', 'CRM & Projects', 'Operations', 'Finance', 'Marketing', 'Communications'].map((p) => (
          <button
            key={p}
            onClick={() => setDomainFilter(p)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
              domainFilter === p
                ? 'border-[#F5822A] bg-[#F5822A]/15 text-[#F4F6F8]'
                : 'border-[#293442] bg-[#1D2733] text-[#9AA6B2]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading notifications...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] divide-y divide-[#293442]">
          {visible.map((n) => (
            <div key={n.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#F5822A] font-medium">
                    {SOURCE_DOMAIN_MAP[n.sourcePhase] ?? 'Workspace'} · {n.category}
                  </span>
                  <StatusBadge status={toSemanticStatus(n.isRead ? 'Completed' : 'Pending')} label={n.isRead ? 'Read' : 'Unread'} />
                </div>
                <Link href={n.deepLink} className="text-sm font-semibold text-[#F4F6F8] hover:text-[#F5822A] mt-1 block">
                  {n.title}
                </Link>
                <p className="text-xs text-[#9AA6B2]">{n.message}</p>
              </div>
              {!n.isRead && (
                <button
                  onClick={() => void markOneRead(n.id)}
                  className="px-3 py-1 rounded border border-[#293442] text-xs text-[#9AA6B2] hover:text-[#F4F6F8]"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
          {visible.length === 0 && (
            <div className="p-8 text-center text-sm text-[#9AA6B2]">No notifications in this category.</div>
          )}
        </div>
      )}
    </div>
  );
}
