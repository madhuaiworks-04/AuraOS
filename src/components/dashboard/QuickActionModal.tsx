'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { X, CheckCircle2, ArrowRight, Lock } from 'lucide-react';
import { QuickActionType } from './WelcomeHeader';
import { useUser } from '@/lib/auth/UserContext';

interface QuickActionModalProps {
  action: QuickActionType | null;
  onClose: () => void;
  onTaskCreated?: (title: string, projectCode: string) => void;
}

const ACTION_META: Record<
  QuickActionType,
  { title: string; subtitle: string; href: string; cta: string }
> = {
  task: {
    title: 'Create Task',
    subtitle: 'Create and persist a task directly into AuraOS Operations.',
    href: '/operations/tasks',
    cta: 'Open Task Manager',
  },
  client: {
    title: 'Add Client',
    subtitle: 'Register a new client account in the AuraOS CRM Directory.',
    href: '/clients/crm',
    cta: 'Open Client Directory',
  },
  project: {
    title: 'Create Project',
    subtitle: 'Initialize a new Aura Built project workspace.',
    href: '/projects',
    cta: 'Open Projects',
  },
  employee: {
    title: 'Add Employee',
    subtitle: 'Add a team member profile to the People directory.',
    href: '/people/employees',
    cta: 'Open Employee Directory',
  },
  'site-visit': {
    title: 'Schedule Site Visit',
    subtitle: 'Book a field operations or production site visit.',
    href: '/operations/site-visits',
    cta: 'Open Site Visits',
  },
  content: {
    title: 'Create Content',
    subtitle: 'Queue a content item in the Social Media Content Studio.',
    href: '/marketing/studio',
    cta: 'Open Content Studio',
  },
  payment: {
    title: 'Record Payment',
    subtitle: 'Record full or partial client invoice payments in INR.',
    href: '/finance/invoices',
    cta: 'Open Client Invoices',
  },
  expense: {
    title: 'Add Expense',
    subtitle: 'Submit and approve business expenses in Finance.',
    href: '/finance/expenses',
    cta: 'Open Expense Ledger',
  },
};

export function QuickActionModal({
  action,
  onClose,
  onTaskCreated,
}: QuickActionModalProps) {
  const router = useRouter();
  const { isAuthenticatedSession } = useUser();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setTitle('');
    setError('');
    setSubmitting(false);
    setSubmitted(false);
  }, [action]);

  useEffect(() => {
    if (!action) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [action, onClose]);

  if (!action) return null;
  const meta = ACTION_META[action];

  const handleTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          priority: 'Medium',
          dueDate,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to create task.');
        return;
      }
      if (onTaskCreated) {
        onTaskCreated(title.trim(), 'OPS');
      }
      setSubmitted(true);
    } catch {
      setError('Network error while saving task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-brand text-2xl text-[var(--text-primary)]">{meta.title}</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isAuthenticatedSession ? (
          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-5 text-center">
            <Lock className="mx-auto h-6 w-6 text-[var(--accent-highlight)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
              Sign In Required
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Sign in with your AuraOS employee account to perform live workspace actions.
            </p>
            <Link
              href="/login"
              onClick={onClose}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Sign In <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : action !== 'task' ? (
          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-5">
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Continue in the dedicated {meta.title.toLowerCase()} workspace to enter complete validated fields and save directly to the database.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push(meta.href);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                {meta.cta} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : submitted ? (
          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-5 text-center">
            <CheckCircle2
              className="mx-auto h-7 w-7"
              style={{ color: 'var(--status-success)' }}
            />
            <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
              Task Saved
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Your task has been persisted to AuraOS Operations.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-lg px-4 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleTaskSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Task Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter task title..."
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Due Date
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                {submitting ? 'Saving...' : 'Create Task'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
