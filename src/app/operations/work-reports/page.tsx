'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, FileText } from 'lucide-react';
import { ExtendedWorkReport } from '@/types/phase04';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';

export default function WorkReportsPage() {
  const { user } = useUser();
  const canReview = isManagerOrAbove(user.role);

  const [reports, setReports] = useState<ExtendedWorkReport[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const [summary, setSummary] = useState('');
  const [workInProgress, setWorkInProgress] = useState('');
  const [blockers, setBlockers] = useState('');
  const [timeSpentMinutes, setTimeSpentMinutes] = useState(420);
  const [nextDayPlan, setNextDayPlan] = useState('');

  const loadReports = useCallback(async () => {
    const res = await fetch('/api/work-reports', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (res.ok) setReports(((await res.json()) as { workReports: ExtendedWorkReport[] }).workReports);
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/work-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary,
        workInProgress,
        blockers,
        timeSpentMinutes,
        nextDayPlan,
      }),
    });
    if (res.ok) {
      setSummary('');
      setWorkInProgress('');
      setBlockers('');
      setNextDayPlan('');
      loadReports();
    }
  };

  const handleReview = async (id: string) => {
    await fetch(`/api/work-reports/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reviewStatus: 'Reviewed',
        managerFeedback: `Reviewed by ${user.name}`,
      }),
    });
    loadReports();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Daily Work Reports</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Submit daily progress, blockers, time spent, and next-day plans. Manager feedback is protected.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <FileText className="h-4 w-4 text-[var(--accent-highlight)]" />
          Submit Today&apos;s Report
        </div>
        <textarea
          required
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Work completed today *"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={workInProgress}
            onChange={(e) => setWorkInProgress(e.target.value)}
            placeholder="Work in progress"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <input
            value={blockers}
            onChange={(e) => setBlockers(e.target.value)}
            placeholder="Blockers"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <input
            type="number"
            min={0}
            value={timeSpentMinutes}
            onChange={(e) => setTimeSpentMinutes(Number(e.target.value))}
            placeholder="Minutes spent"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={nextDayPlan}
            onChange={(e) => setNextDayPlan(e.target.value)}
            placeholder="Next-day plan"
            className="flex-1 min-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            Submit Daily Report
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {reports.map((rep) => (
          <div key={rep.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{rep.employeeName}</span>
                <span className="text-[var(--text-muted)]">{rep.reportDate} · {Math.round(rep.timeSpentMinutes / 60)}h</span>
                <StatusBadge status={rep.reviewStatus === 'Reviewed' ? 'success' : 'pending'} label={rep.reviewStatus} />
              </div>
              {canReview && rep.reviewStatus === 'Submitted' && (
                <button
                  type="button"
                  onClick={() => handleReview(rep.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--status-success)' }}
                >
                  <Check className="h-3.5 w-3.5" />
                  Mark Reviewed
                </button>
              )}
            </div>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{rep.summary}</p>
            {rep.managerFeedback && (
              <p className="mt-2 text-[var(--accent-highlight)]">
                Manager feedback ({rep.feedbackBy}): {rep.managerFeedback}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
