'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Plus } from 'lucide-react';
import { OpsTaskRecord, TimeSlotRecord } from '@/types/phase04';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

export default function TimeSlotsPage() {
  const [slots, setSlots] = useState<TimeSlotRecord[]>([]);
  const [tasks, setTasks] = useState<OpsTaskRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [slotDate, setSlotDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('16:00');
  const [taskId, setTaskId] = useState('');
  const [activityDescription, setActivityDescription] = useState('');

  const loadData = useCallback(async () => {
    const [sRes, tRes] = await Promise.all([
      fetch('/api/time-slots', { cache: 'no-store' }),
      fetch('/api/tasks', { cache: 'no-store' }),
    ]);
    if (sRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (sRes.ok) setSlots(((await sRes.json()) as { timeSlots: TimeSlotRecord[] }).timeSlots);
    if (tRes.ok) setTasks(((await tRes.json()) as { tasks: OpsTaskRecord[] }).tasks);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await fetch('/api/time-slots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slotDate,
        startTime,
        endTime,
        taskId: taskId || null,
        activityDescription,
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Unable to create time slot.');
      return;
    }
    setActivityDescription('');
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Time Slot Management</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Planned work allocation blocks (kept separate from actual attendance hours). Overlapping slots are rejected.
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

      <form onSubmit={handleCreate} className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <input
          type="date"
          required
          value={slotDate}
          onChange={(e) => setSlotDate(e.target.value)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        />
        <input
          type="time"
          required
          value={startTime}
          onChange={(e) => setStartTime(e.target.value)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        />
        <input
          type="time"
          required
          value={endTime}
          onChange={(e) => setEndTime(e.target.value)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        />
        <select
          value={taskId}
          onChange={(e) => setTaskId(e.target.value)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="">General Activity</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>{t.taskCode} — {t.title}</option>
          ))}
        </select>
        <input
          required
          value={activityDescription}
          onChange={(e) => setActivityDescription(e.target.value)}
          placeholder="Planned activity..."
          className="flex-1 min-w-[180px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          Allocate Slot
        </button>
      </form>

      <div className="space-y-3">
        {slots.map((s) => (
          <div key={s.id} className="flex flex-col gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {s.activityDescription}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                <Clock className="mr-1 inline h-3.5 w-3.5" />
                {s.slotDate} · {s.startTime}–{s.endTime} · {s.employeeName} {s.taskTitle ? `· ${s.taskTitle}` : ''}
              </p>
            </div>
            <StatusBadge status={s.status === 'Completed' ? 'success' : 'info'} label={s.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
