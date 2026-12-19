'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { OpsTaskRecord, SiteVisitRecord, TaskCheckpointRecord } from '@/types/phase04';
import { useUser } from '@/lib/auth/UserContext';
import { fetchJsonDedup } from '@/lib/client/fetch-dedup';

export function OperationsMetricsStrip() {
  const { user, isAuthenticatedSession } = useUser();
  const [tasks, setTasks] = useState<OpsTaskRecord[] | null>(null);
  const [checkpoints, setCheckpoints] = useState<TaskCheckpointRecord[] | null>(null);
  const [visits, setVisits] = useState<SiteVisitRecord[] | null>(null);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    let active = true;
    Promise.all([
      fetchJsonDedup<{ tasks?: OpsTaskRecord[] }>('/api/tasks'),
      fetchJsonDedup<{ checkpoints?: TaskCheckpointRecord[] }>('/api/checkpoints'),
      fetchJsonDedup<{ siteVisits?: SiteVisitRecord[] }>('/api/site-visits'),
    ])
      .then(([tRes, cRes, vRes]) => {
        if (!active) return;
        if (tRes.data?.tasks) setTasks(tRes.data.tasks);
        if (cRes.data?.checkpoints) setCheckpoints(cRes.data.checkpoints);
        if (vRes.data?.siteVisits) setVisits(vRes.data.siteVisits);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession || !tasks) return null;

  const today = new Date().toISOString().slice(0, 10);
  const myId = user.employeeId || user.id;
  const active = tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled');
  const myActive = active.filter((t) => t.assigneeIds.includes(myId)).length;
  const overdue = active.filter((t) => t.dueDate && t.dueDate < today).length;
  const dueToday = active.filter((t) => t.dueDate === today).length;
  const pendingReviews = tasks.filter((t) => t.status === 'In Review').length;
  const upcomingVisits = (visits ?? []).filter((v) => v.status !== 'Completed' && v.status !== 'Cancelled').length;
  const checkpointsDue = (checkpoints ?? []).filter((c) => c.status !== 'Approved').length;
  const totalEstHours = active.reduce((s, t) => s + t.estimatedHours, 0);

  const cards = [
    { label: 'My Active Tasks', value: myActive, href: '/operations/my-tasks' },
    { label: 'Team Active Tasks', value: active.length, href: '/operations/team-tasks' },
    { label: 'Overdue Tasks', value: overdue, href: '/operations/tasks' },
    { label: 'Tasks Due Today', value: dueToday, href: '/operations/calendar' },
    { label: 'Pending Reviews', value: pendingReviews, href: '/operations/board' },
    { label: 'Upcoming Site Visits', value: upcomingVisits, href: '/operations/site-visits' },
    { label: 'Checkpoints Due', value: checkpointsDue, href: '/operations/checkpoints' },
    { label: 'Team Workload', value: `${totalEstHours}h`, href: '/operations/workload' },
  ];

  return (
    <section
      aria-label="Live Operations Snapshot"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex items-center justify-between">
        <h2 className="font-brand text-xl text-[var(--text-primary)]">
          Live Operations Snapshot
        </h2>
        <Link
          href="/operations/board"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
        >
          Open Task Board
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3 transition-colors hover:border-[var(--accent-highlight)]"
          >
            <p className="text-[11px] text-[var(--text-muted)] truncate">{c.label}</p>
            <p className="mt-1.5 text-lg font-bold text-[var(--text-primary)]">{c.value}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
