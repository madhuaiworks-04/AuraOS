'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Clock, MapPin } from 'lucide-react';
import { ActivityItem, ScheduleEvent, WidgetStatus } from '@/types/aura';
import { DevFixtureBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { WidgetStateWrapper } from '@/components/ui/WidgetStateWrapper';

interface ScheduleAndActivityProps {
  schedule: ScheduleEvent[];
  activity: ActivityItem[];
  status: WidgetStatus;
  isLive?: boolean;
  onSelectEvent: (event: ScheduleEvent) => void;
  onSelectActivity: (item: ActivityItem) => void;
  onRetry?: () => void;
}

export function ScheduleAndActivity({
  schedule,
  activity,
  status,
  isLive = false,
  onSelectEvent,
  onSelectActivity,
  onRetry,
}: ScheduleAndActivityProps) {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Section E: Today's Schedule */}
      <section
        aria-label="Today's Schedule"
        className="xl:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">
              Today&apos;s Schedule
            </h2>
            {!isLive && <DevFixtureBadge />}
          </div>
          <Link
            href="/operations/site-visits"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
          >
            Site Visits &amp; Slots
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4">
          <WidgetStateWrapper
            status={status === 'success' && schedule.length === 0 ? 'empty' : status}
            emptyTitle="No events scheduled today"
            emptyDescription="Employee schedules, client meetings, site visits, and deadlines for today will appear here."
            onRetry={onRetry}
          >
            <div className="space-y-2.5">
              {schedule.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="flex w-full items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5 text-left transition-all hover:border-[var(--accent-highlight)]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.status} label={ev.category} />
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {ev.timeRange}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                      {ev.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-muted)]">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ev.locationOrLink}</span>
                    </p>
                  </div>
                  <ArrowUpRight
                    className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </WidgetStateWrapper>
        </div>
      </section>

      {/* Section J: Recent Activity */}
      <section
        aria-label="Recent Activity"
        className="xl:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">
              Recent Activity
            </h2>
            {!isLive && <DevFixtureBadge />}
          </div>
          <Link
            href="/automation/notifications"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
          >
            Activity Feed
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4">
          <WidgetStateWrapper
            status={status === 'success' && activity.length === 0 ? 'empty' : status}
            emptyTitle="No recent activity"
            emptyDescription="Operational updates, approvals, payments, and publishing events will stream here."
            onRetry={onRetry}
          >
            <ul className="space-y-2.5">
              {activity.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectActivity(item)}
                    className="flex w-full items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5 text-left transition-all hover:border-[var(--accent-highlight)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={item.status} label={item.category} />
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {item.actor}
                      </p>
                    </div>
                    <ArrowUpRight
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </WidgetStateWrapper>
        </div>
      </section>
    </div>
  );
}
