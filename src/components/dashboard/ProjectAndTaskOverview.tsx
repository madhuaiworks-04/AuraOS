'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, CalendarClock } from 'lucide-react';
import { ProjectRecord, TaskRecord, TaskStatus, WidgetStatus } from '@/types/aura';
import { DevFixtureBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { WidgetStateWrapper } from '@/components/ui/WidgetStateWrapper';
import { SemanticStatus } from '@/lib/theme/tokens';

interface ProjectAndTaskOverviewProps {
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  status: WidgetStatus;
  isLive?: boolean;
  onSelectProject: (project: ProjectRecord) => void;
  onRetry?: () => void;
}

const TASK_STATUS_ORDER: {
  status: TaskStatus;
  semantic: SemanticStatus;
}[] = [
  { status: 'Not Started', semantic: 'info' },
  { status: 'In Progress', semantic: 'pending' },
  { status: 'On Hold', semantic: 'marketing' },
  { status: 'Completed', semantic: 'success' },
  { status: 'Overdue', semantic: 'overdue' },
];

export function ProjectAndTaskOverview({
  projects,
  tasks,
  status,
  isLive = false,
  onSelectProject,
  onRetry,
}: ProjectAndTaskOverviewProps) {
  const total = projects.length;
  const completed = projects.filter((p) => p.status === 'Completed').length;
  const inProgress = projects.filter((p) => p.status === 'In Progress').length;
  const onHold = projects.filter((p) => p.status === 'On Hold').length;

  const avgProgress = total
    ? Math.round(projects.reduce((acc, p) => acc + p.progress, 0) / total)
    : 0;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Section C: Project Overview */}
      <section
        aria-label="Project Overview"
        className="xl:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">
              Project Overview
            </h2>
            {!isLive && <DevFixtureBadge />}
          </div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
          >
            All Projects
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4">
          <WidgetStateWrapper
            status={status}
            emptyTitle="No active projects"
            emptyDescription="Create a project to track milestones, deliverables, and deadlines."
            onRetry={onRetry}
          >
            {/* Summary Counts */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Total Projects', value: total },
                { label: 'Completed', value: completed },
                { label: 'In Progress', value: inProgress },
                { label: 'On Hold', value: onHold },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-3.5 py-2.5"
                >
                  <p className="text-[11px] text-[var(--text-muted)]">{stat.label}</p>
                  <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Progress Chart Bar */}
            <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Portfolio Progress
                </span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {avgProgress}% average completion
                </span>
              </div>
              <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                {total > 0 && (
                  <>
                    <div
                      style={{
                        width: `${(completed / total) * 100}%`,
                        backgroundColor: 'var(--status-success)',
                      }}
                      title={`Completed: ${completed}`}
                    />
                    <div
                      style={{
                        width: `${(inProgress / total) * 100}%`,
                        backgroundColor: 'var(--accent-highlight)',
                      }}
                      title={`In Progress: ${inProgress}`}
                    />
                    <div
                      style={{
                        width: `${(onHold / total) * 100}%`,
                        backgroundColor: 'var(--status-pending)',
                      }}
                      title={`On Hold: ${onHold}`}
                    />
                  </>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--status-success)' }}
                  />
                  Completed ({completed})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--accent-highlight)' }}
                  />
                  In Progress ({inProgress})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--status-pending)' }}
                  />
                  On Hold ({onHold})
                </span>
              </div>
            </div>

            {/* Upcoming Deadlines & Interactive Project Cards */}
            <div className="mt-5 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Active Workspaces & Upcoming Deadlines
              </p>
              {projects.map((proj) => {
                const badgeStatus: SemanticStatus =
                  proj.status === 'Completed'
                    ? 'success'
                    : proj.status === 'On Hold'
                    ? 'pending'
                    : 'info';
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => onSelectProject(proj)}
                    className="flex w-full flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-left transition-all hover:border-[var(--accent-highlight)] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--accent-highlight)]">
                          {proj.code}
                        </span>
                        <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {proj.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                        {proj.clientName} · Lead: {proj.lead}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        {proj.deadline}
                      </span>
                      <StatusBadge status={badgeStatus} label={proj.status} />
                    </div>
                  </button>
                );
              })}
            </div>
          </WidgetStateWrapper>
        </div>
      </section>

      {/* Section D: Task Overview */}
      <section
        aria-label="Task Overview"
        className="xl:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">
              Task Overview
            </h2>
            {!isLive && <DevFixtureBadge />}
          </div>
          <Link
            href="/operations/tasks"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
          >
            Task Board
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Select any status below to open the filtered task queue.
        </p>

        <div className="mt-4">
          <WidgetStateWrapper
            status={status}
            emptyTitle="No tasks queued"
            emptyDescription="Tasks created across operations and projects will appear here."
            onRetry={onRetry}
          >
            <div className="space-y-2.5">
              {TASK_STATUS_ORDER.map(({ status: taskStatus, semantic }) => {
                const count = tasks.filter((t) => t.status === taskStatus).length;
                const pct = tasks.length ? Math.round((count / tasks.length) * 100) : 0;

                return (
                  <Link
                    key={taskStatus}
                    href={`/operations/tasks?status=${encodeURIComponent(taskStatus)}`}
                    className="group flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3 transition-all hover:border-[var(--accent-highlight)]"
                  >
                    <div className="flex items-center gap-3">
                      <StatusBadge status={semantic} label={taskStatus} />
                      <span className="text-xs text-[var(--text-muted)]">
                        {pct}% of queue
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-[var(--text-primary)]">
                        {count}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent-highlight)]" />
                    </div>
                  </Link>
                );
              })}
            </div>

            <div className="mt-5 rounded-xl border border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-muted)]">
              Total tracked tasks in current fixture set:{' '}
              <span className="font-semibold text-[var(--text-primary)]">
                {tasks.length}
              </span>
            </div>
          </WidgetStateWrapper>
        </div>
      </section>
    </div>
  );
}
