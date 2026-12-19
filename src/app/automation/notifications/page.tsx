'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCheck } from 'lucide-react';
import { DEV_FIXTURE_NOTIFICATIONS } from '@/lib/data/dev-fixtures';
import { NotificationItem } from '@/types/aura';
import { DevFixtureBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { useUser } from '@/lib/auth/UserContext';

export default function NotificationsPage() {
  const { isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<NotificationItem[]>(DEV_FIXTURE_NOTIFICATIONS);
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!isAuthenticatedSession) {
      setItems(DEV_FIXTURE_NOTIFICATIONS);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications: Array<{
            id: string;
            title: string;
            message: string;
            category?: string;
            isRead: boolean;
            createdAt: string;
            linkUrl?: string | null;
          }>;
        };
        setItems(
          (data.notifications ?? []).map((n) => ({
            id: n.id,
            title: n.title,
            description: n.message,
            status: n.category === 'alert' ? 'overdue' : n.category === 'reminder' ? 'pending' : 'info',
            read: Boolean(n.isRead),
            timestamp: new Date(n.createdAt).toLocaleString(),
            href: n.linkUrl || '/communications/notifications',
          }))
        );
      } else {
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticatedSession]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markAllRead = async () => {
    if (!isAuthenticatedSession) {
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      return;
    }
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_all_read' }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-brand text-3xl text-[var(--text-primary)]">
              Notifications
            </h1>
            {!isAuthenticatedSession && <DevFixtureBadge />}
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            System alerts, task reminders, and client approval notifications.
          </p>
        </div>

        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <CheckCheck className="h-4 w-4" />
          Mark all as read
        </button>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        {loading ? (
          <div className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
            Loading notifications...
          </div>
        ) : items.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
            No notifications recorded yet.
          </div>
        ) : (
          items.map((n) => (
            <Link
              key={n.id}
              href={n.href}
              className={`block px-5 py-4 transition-colors hover:bg-[var(--bg-hover)] ${
                !n.read ? 'bg-[var(--bg-card-subtle)]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <StatusBadge status={n.status} />
                <span className="text-xs text-[var(--text-muted)]">{n.timestamp}</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{n.title}</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{n.description}</p>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
