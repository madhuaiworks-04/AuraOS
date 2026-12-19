import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Layers, ShieldAlert } from 'lucide-react';

interface PlannedModuleStateProps {
  title: string;
  group: string;
  plannedPhase?: string;
  description: string;
  dependencies?: string[];
}

export function PlannedModuleState({
  title,
  group,
  description,
  dependencies = [],
}: PlannedModuleStateProps) {
  return (
    <div className="mx-auto max-w-3xl py-8">
      <div
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider"
            style={{
              backgroundColor: 'rgba(198, 166, 107, 0.14)',
              color: 'var(--accent-highlight)',
              border: '1px solid rgba(198, 166, 107, 0.35)',
            }}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Planned Capability
          </span>
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {group}
          </span>
        </div>

        <h1 className="font-brand mt-4 text-3xl text-[var(--text-primary)]">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          {description}
        </p>

        <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: 'var(--accent-highlight)' }}
              aria-hidden="true"
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Enterprise Roadmap Module
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                This capability is reserved in the AuraOS enterprise workspace and displays a
                structured availability notice rather than simulated or non-functional mock screens.
              </p>
            </div>
          </div>
        </div>

        {dependencies.length > 0 && (
          <div className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Planned Capabilities & Backend Integrations
            </h2>
            <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {dependencies.map((dep) => (
                <li
                  key={dep}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: 'var(--accent-highlight)' }}
                  />
                  <span>{dep}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Admin Dashboard
          </Link>
          <Link
            href="/projects"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            View Active Projects
          </Link>
        </div>
      </div>
    </div>
  );
}
