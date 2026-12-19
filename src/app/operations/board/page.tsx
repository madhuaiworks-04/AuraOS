'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { OpsTaskRecord, OpsTaskStatus } from '@/types/phase04';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

const BOARD_COLUMNS: OpsTaskStatus[] = [
  'Backlog',
  'To Do',
  'In Progress',
  'Blocked',
  'In Review',
  'Completed',
];

export default function TaskBoardPage() {
  const [tasks, setTasks] = useState<OpsTaskRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadTasks = useCallback(async () => {
    const res = await fetch('/api/tasks', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (res.ok) setTasks(((await res.json()) as { tasks: OpsTaskRecord[] }).tasks);
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const moveTask = async (taskId: string, nextStatus: OpsTaskStatus) => {
    setErrorMsg('');
    const res =
      nextStatus === 'Completed'
        ? await fetch(`/api/tasks/${taskId}/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          })
        : await fetch(`/api/tasks/${taskId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: nextStatus }),
          });

    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Status update rejected.');
      return;
    }
    loadTasks();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Team Task Board</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Drag and drop tasks across stages. Server validates permitted transitions and dependencies.
        </p>
      </div>

      {errorMsg && (
        <div
          className="rounded-xl border px-4 py-3 text-xs"
          style={{
            borderColor: 'var(--status-overdue-border)',
            backgroundColor: 'var(--status-overdue-bg)',
            color: 'var(--status-overdue)',
          }}
        >
          {errorMsg}
        </div>
      )}

      <div className="flex gap-4 overflow-x-auto pb-4">
        {BOARD_COLUMNS.map((col) => {
          const cards = tasks.filter((t) => t.status === col);
          return (
            <div
              key={col}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedId) {
                  moveTask(draggedId, col);
                  setDraggedId(null);
                }
              }}
              className="flex w-72 shrink-0 flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  {col}
                </span>
                <span className="rounded-full bg-[var(--bg-card-subtle)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-highlight)]">
                  {cards.length}
                </span>
              </div>

              <div className="mt-3 space-y-3 min-h-[140px]">
                {cards.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDraggedId(t.id)}
                    className="cursor-grab rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5 hover:border-[var(--accent-highlight)] active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[var(--accent-highlight)]">
                        {t.taskCode}
                      </span>
                      <StatusBadge
                        status={t.priority === 'Urgent' ? 'overdue' : t.priority === 'High' ? 'pending' : 'info'}
                        label={t.priority}
                      />
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">{t.title}</p>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {t.assigneeNames.join(', ') || 'Unassigned'} · Due {t.dueDate || '—'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
