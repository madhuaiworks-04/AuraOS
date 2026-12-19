'use client';

import React from 'react';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import { WidgetStatus } from '@/types/aura';

interface WidgetStateWrapperProps {
  status: WidgetStatus;
  emptyTitle?: string;
  emptyDescription?: string;
  errorMessage?: string;
  onRetry?: () => void;
  emptyAction?: React.ReactNode;
  children: React.ReactNode;
}

export function WidgetStateWrapper({
  status,
  emptyTitle = 'No records available',
  emptyDescription = 'Connect a backend data source or create a new record to populate this view.',
  errorMessage = 'Unable to load widget data. Please try again.',
  onRetry,
  emptyAction,
  children,
}: WidgetStateWrapperProps) {
  if (status === 'loading') {
    return (
      <div className="space-y-3 py-2" aria-busy="true" aria-label="Loading content">
        <div className="h-4 w-2/3 rounded bg-[var(--border-subtle)] animate-pulse" />
        <div className="h-10 w-full rounded bg-[var(--border-subtle)] animate-pulse" />
        <div className="h-10 w-full rounded bg-[var(--border-subtle)] animate-pulse" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-xl border p-6 text-center"
        style={{
          borderColor: 'var(--status-overdue-border)',
          backgroundColor: 'var(--status-overdue-bg)',
        }}
      >
        <AlertTriangle
          className="h-6 w-6 mb-2"
          style={{ color: 'var(--status-overdue)' }}
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-[var(--text-primary)]">{errorMessage}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-colors"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (status === 'empty') {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card-subtle)] p-6 text-center">
        <Inbox className="h-6 w-6 mb-2 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="text-sm font-semibold text-[var(--text-primary)]">{emptyTitle}</p>
        <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">{emptyDescription}</p>
        {emptyAction && <div className="mt-3">{emptyAction}</div>}
      </div>
    );
  }

  return <>{children}</>;
}
