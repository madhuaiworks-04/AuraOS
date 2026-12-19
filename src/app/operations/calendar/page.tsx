'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Calendar as CalendarIcon } from 'lucide-react';
import { MeetingRecord } from '@/types/phase03';
import { OpsTaskRecord, SiteVisitRecord, TaskCheckpointRecord, TimeSlotRecord } from '@/types/phase04';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { SemanticStatus } from '@/lib/theme/tokens';

interface CalendarEventItem {
  id: string;
  date: string;
  title: string;
  type: 'Task' | 'Checkpoint' | 'Meeting' | 'Site Visit' | 'Time Slot';
  href: string;
  status: SemanticStatus;
}

export default function OperationsCalendarPage() {
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [typeFilter, setTypeFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'monthly'>('monthly');

  const loadEvents = useCallback(async () => {
    const [tRes, cRes, mRes, svRes, tsRes] = await Promise.all([
      fetch('/api/tasks', { cache: 'no-store' }),
      fetch('/api/checkpoints', { cache: 'no-store' }),
      fetch('/api/meetings', { cache: 'no-store' }),
      fetch('/api/site-visits', { cache: 'no-store' }),
      fetch('/api/time-slots', { cache: 'no-store' }),
    ]);

    if (tRes.status === 401) {
      setAuthRequired(true);
      return;
    }

    const items: CalendarEventItem[] = [];
    if (tRes.ok) {
      const d = (await tRes.json()) as { tasks: OpsTaskRecord[] };
      for (const t of d.tasks) {
        if (t.dueDate) {
          items.push({
            id: `t-${t.id}`,
            date: t.dueDate,
            title: `${t.taskCode}: ${t.title}`,
            type: 'Task',
            href: '/operations/tasks',
            status: t.status === 'Completed' ? 'success' : 'info',
          });
        }
      }
    }
    if (cRes.ok) {
      const d = (await cRes.json()) as { checkpoints: TaskCheckpointRecord[] };
      for (const c of d.checkpoints) {
        items.push({
          id: `c-${c.id}`,
          date: c.targetDate,
          title: `Checkpoint: ${c.title}`,
          type: 'Checkpoint',
          href: '/operations/checkpoints',
          status: 'pending',
        });
      }
    }
    if (mRes.ok) {
      const d = (await mRes.json()) as { meetings: MeetingRecord[] };
      for (const m of d.meetings) {
        items.push({
          id: `m-${m.id}`,
          date: m.meetingDate,
          title: `${m.startTime} ${m.title}`,
          type: 'Meeting',
          href: '/clients/meetings',
          status: 'marketing',
        });
      }
    }
    if (svRes.ok) {
      const d = (await svRes.json()) as { siteVisits: SiteVisitRecord[] };
      for (const sv of d.siteVisits) {
        items.push({
          id: `sv-${sv.id}`,
          date: sv.visitDate,
          title: `${sv.visitCode}: ${sv.title}`,
          type: 'Site Visit',
          href: '/operations/site-visits',
          status: 'pending',
        });
      }
    }
    if (tsRes.ok) {
      const d = (await tsRes.json()) as { timeSlots: TimeSlotRecord[] };
      for (const s of d.timeSlots) {
        items.push({
          id: `ts-${s.id}`,
          date: s.slotDate,
          title: `${s.startTime}–${s.endTime} ${s.activityDescription}`,
          type: 'Time Slot',
          href: '/operations/time-slots',
          status: 'info',
        });
      }
    }

    items.sort((a, b) => a.date.localeCompare(b.date));
    setEvents(items);
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const today = new Date().toISOString().slice(0, 10);
  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (typeFilter !== 'All' && e.type !== typeFilter) return false;
      if (viewMode === 'daily') return e.date === today;
      return true;
    });
  }, [events, typeFilter, viewMode, today]);

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">
            Operations Calendar
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Unified schedule across tasks, checkpoints, meetings, site visits, and time slots.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] p-1 text-xs">
            {(['daily', 'weekly', 'monthly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-lg px-2.5 py-1 capitalize ${
                  viewMode === m ? 'bg-[var(--bg-card)] font-medium text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          >
            {['All', 'Task', 'Checkpoint', 'Meeting', 'Site Visit', 'Time Slot'].map((t) => (
              <option key={t} value={t}>Type: {t}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No scheduled events for the selected view.
          </div>
        ) : (
          filtered.map((ev) => (
            <Link
              key={ev.id}
              href={ev.href}
              className="flex items-center justify-between px-5 py-3.5 hover:bg-[var(--bg-hover)] transition-colors text-xs"
            >
              <div className="flex items-center gap-3">
                <CalendarIcon className="h-4 w-4 text-[var(--accent-highlight)]" />
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">{ev.title}</p>
                  <p className="text-[var(--text-muted)]">{ev.date}</p>
                </div>
              </div>
              <StatusBadge status={ev.status} label={ev.type} />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
