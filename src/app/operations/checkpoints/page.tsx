'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, RotateCcw } from 'lucide-react';
import { OpsTaskRecord, TaskCheckpointRecord } from '@/types/phase04';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';

export default function CheckpointsPage() {
  const { user } = useUser();
  const canManage = isManagerOrAbove(user.role);

  const [checkpoints, setCheckpoints] = useState<TaskCheckpointRecord[]>([]);
  const [tasks, setTasks] = useState<OpsTaskRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const [title, setTitle] = useState('');
  const [taskId, setTaskId] = useState('');
  const [targetDate, setTargetDate] = useState(new Date().toISOString().slice(0, 10));

  const loadData = useCallback(async () => {
    const [cRes, tRes] = await Promise.all([
      fetch('/api/checkpoints', { cache: 'no-store' }),
      fetch('/api/tasks', { cache: 'no-store' }),
    ]);
    if (cRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (cRes.ok) setCheckpoints(((await cRes.json()) as { checkpoints: TaskCheckpointRecord[] }).checkpoints);
    if (tRes.ok) {
      const ts = ((await tRes.json()) as { tasks: OpsTaskRecord[] }).tasks;
      setTasks(ts);
      if (ts.length > 0 && !taskId) setTaskId(ts[0].id);
    }
  }, [taskId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !taskId) return;
    await fetch('/api/checkpoints', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, title, targetDate }),
    });
    setTitle('');
    loadData();
  };

  const handleAction = async (id: string, status: 'Approved' | 'Correction Requested' | 'Submitted') => {
    await fetch(`/api/checkpoints/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Task Checkpoints</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Track intermediate task milestones, employee progress updates, and manager approvals.
        </p>
      </div>

      {canManage && (
        <form onSubmit={handleCreate} className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <select
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>{t.taskCode} — {t.title}</option>
            ))}
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Checkpoint title..."
            className="flex-1 min-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Checkpoint
          </button>
        </form>
      )}

      <div className="space-y-3">
        {checkpoints.map((chk) => (
          <div key={chk.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{chk.title}</span>
                <StatusBadge
                  status={
                    chk.status === 'Approved'
                      ? 'success'
                      : chk.status === 'Correction Requested'
                      ? 'overdue'
                      : 'pending'
                  }
                  label={chk.status}
                />
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Task: {chk.taskTitle || chk.taskId} · Target: {chk.targetDate} · Owner: {chk.employeeName || '—'}
              </p>
              {chk.progressUpdate && (
                <p className="mt-1 text-xs text-[var(--text-secondary)]">Update: {chk.progressUpdate}</p>
              )}
            </div>

            <div className="flex gap-2 shrink-0">
              {canManage && chk.status !== 'Approved' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleAction(chk.id, 'Approved')}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                    style={{ backgroundColor: 'var(--status-success)' }}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(chk.id, 'Correction Requested')}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                    style={{ backgroundColor: 'var(--status-pending)' }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Request Correction
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
