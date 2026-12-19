'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { useUser } from '@/lib/auth/UserContext';

function ActivateForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { refreshSession } = useUser();

  const [token, setToken] = useState(searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Activation failed.');
        setLoading(false);
        return;
      }
      await refreshSession();
      router.push('/my-workspace');
    } catch {
      setError('Network error during activation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-10">
      <div
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">
          Activate Account
        </h1>
        <p className="mt-1.5 text-xs text-[var(--text-muted)]">
          Enter your invitation token and choose a secure password (minimum 8 characters).
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: 'var(--status-overdue-border)',
                backgroundColor: 'var(--status-overdue-bg)',
                color: 'var(--status-overdue)',
              }}
            >
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Invitation Token
            </label>
            <input
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-xs font-mono text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Set Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium text-white disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <CheckCircle2 className="h-4 w-4" />
            {loading ? 'Activating...' : 'Activate & Open Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-[var(--text-muted)]">Loading...</div>}>
      <ActivateForm />
    </Suspense>
  );
}
