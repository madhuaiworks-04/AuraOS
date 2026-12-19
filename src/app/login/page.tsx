'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, KeyRound, LogIn } from 'lucide-react';
import { useUser } from '@/lib/auth/UserContext';

export default function LoginPage() {
  const router = useRouter();
  const { refreshSession } = useUser();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      if (mode === 'login') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = (await res.json()) as {
          error?: string;
          user?: { role: string };
        };
        if (!res.ok) {
          setError(data.error || 'Sign in failed.');
          setLoading(false);
          return;
        }
        await refreshSession();
        if (data.user?.role === 'employee' || data.user?.role === 'freelancer') {
          router.push('/my-workspace');
        } else {
          router.push('/');
        }
      } else {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (!res.ok) {
          setError(data.error || 'Reset failed.');
        } else {
          setMessage(data.message || 'Password reset processed.');
        }
      }
    } catch {
      setError('Network error.');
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
        <div className="text-center">
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">
            {mode === 'login' ? 'Sign in to AuraOS' : 'Reset Password'}
          </h1>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            Your Business. Your People. Your Operations.
          </p>
        </div>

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
          {message && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: 'var(--status-success-border)',
                backgroundColor: 'var(--status-success-bg)',
                color: 'var(--status-success)',
              }}
            >
              {message}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>

          {mode === 'login' && (
            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2.5 pl-3.5 pr-10 text-sm text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-md bg-transparent p-1 text-[#9AA6B2] transition-colors duration-150 hover:text-[#F5822A] focus:outline-none focus-visible:text-[#F5822A] focus-visible:ring-2 focus-visible:ring-[#F5822A]/50"
                >
                  {showPassword ? (
                    <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <Eye size={18} strokeWidth={1.8} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium text-white disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            {mode === 'login' ? (
              <>
                <LogIn className="h-4 w-4" />
                {loading ? 'Signing in...' : 'Sign In'}
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                {loading ? 'Sending...' : 'Send Reset Instructions'}
              </>
            )}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-[var(--text-muted)]">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'reset' : 'login');
              setError('');
              setMessage('');
            }}
            className="hover:text-[var(--text-primary)] hover:underline"
          >
            {mode === 'login' ? 'Forgot password?' : 'Back to Sign In'}
          </button>
          <Link href="/activate" className="hover:text-[var(--text-primary)] hover:underline">
            Activate Invitation
          </Link>
        </div>
      </div>
    </div>
  );
}
