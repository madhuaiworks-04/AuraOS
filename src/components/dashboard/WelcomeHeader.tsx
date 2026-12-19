'use client';

import React, { useMemo } from 'react';
import {
  Calendar,
  CreditCard,
  FolderPlus,
  MapPin,
  Plus,
  Receipt,
  Share2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useUser } from '@/lib/auth/UserContext';

export type QuickActionType =
  | 'task'
  | 'client'
  | 'project'
  | 'employee'
  | 'site-visit'
  | 'content'
  | 'payment'
  | 'expense';

interface WelcomeHeaderProps {
  onQuickAction: (action: QuickActionType) => void;
}

const QUICK_ACTIONS: {
  id: QuickActionType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  primary?: boolean;
}[] = [
  { id: 'task', label: 'Create Task', icon: Plus, primary: true },
  { id: 'project', label: 'Create Project', icon: FolderPlus },
  { id: 'client', label: 'Add Client', icon: Users },
  { id: 'employee', label: 'Add Employee', icon: UserPlus },
  { id: 'site-visit', label: 'Schedule Site Visit', icon: MapPin },
  { id: 'content', label: 'Create Content', icon: Share2 },
  { id: 'payment', label: 'Record Payment', icon: CreditCard },
  { id: 'expense', label: 'Add Expense', icon: Receipt },
];

export function WelcomeHeader({ onQuickAction }: WelcomeHeaderProps) {
  const { user } = useUser();

  const formattedDate = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date());
  }, []);

  return (
    <section
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-highlight)]" aria-hidden="true" />
              {formattedDate}
            </span>
            <span>·</span>
            <span>{user.workspaceName}</span>
          </div>

          <h1 className="font-brand mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Welcome back, {user.name}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Executive operations overview for Aura Built — Your Business. Your People. Your Operations.
          </p>
        </div>
      </div>

      {/* Section K: Quick Actions */}
      <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Quick Actions
        </p>
        <div className="flex flex-wrap gap-2">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => onQuickAction(action.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-all ${
                  action.primary
                    ? 'text-white shadow-sm hover:opacity-95'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-highlight)]'
                }`}
                style={
                  action.primary
                    ? { backgroundColor: 'var(--accent-primary)' }
                    : undefined
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
