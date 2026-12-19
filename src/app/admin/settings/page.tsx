'use client';

import React from 'react';
import { useTheme } from '@/lib/theme/ThemeProvider';
import { useUser } from '@/lib/auth/UserContext';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { user, updateWorkspace } = useUser();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Configure AuraOS appearance, active workspace, and session preferences.
        </p>
      </div>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Interface Theme
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Sidebar remains Vampire Black (#171717) in both themes per AuraOS brand guidelines.
          </p>
          <div className="mt-3 flex gap-3">
            {(['light', 'dark'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`rounded-xl border px-4 py-2 text-xs font-medium capitalize transition-colors ${
                  theme === mode
                    ? 'border-[var(--accent-highlight)] bg-[var(--bg-card-subtle)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {mode} Mode
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Active Workspace &amp; Role
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[var(--text-muted)]">Workspace</label>
              <select
                value={user.workspaceName}
                onChange={(e) => updateWorkspace(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="Aura Built — HQ">Aura Built — HQ</option>
                <option value="Aura Built — Production">Aura Built — Production</option>
                <option value="Aura Built — AI Lab">Aura Built — AI Lab</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">
                Assigned Access Role
              </label>
              <div className="mt-1.5 flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
                <span>{user.roleTitle}</span>
                <span className="text-[11px] text-[var(--text-muted)]">Managed by Admin</span>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Typography Configuration
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            Interface font <strong className="text-[var(--text-primary)]">Inter</strong> is
            active. Brand font <strong className="text-[var(--text-primary)]">Belinda</strong>{' '}
            is preconfigured via <code>@font-face</code> in <code>src/styles/tokens.css</code>{' '}
            and falls back to editorial serif until licensed font files are placed in{' '}
            <code>public/fonts/</code>.
          </p>
        </div>
      </section>
    </div>
  );
}
