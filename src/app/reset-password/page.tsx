'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase/client';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [verifying, setVerifying] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const [legacyResetToken, setLegacyResetToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function initRecoverySession() {
      setVerifying(true);
      setError('');

      try {
        const tokenParam = searchParams.get('token') || searchParams.get('resetToken');
        const codeParam = searchParams.get('code');
        const tokenHashParam = searchParams.get('token_hash');
        const typeParam = searchParams.get('type');
        const queryError = searchParams.get('error_description') || searchParams.get('error');

        const hashRaw = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : '';
        const hashParams = new URLSearchParams(hashRaw);
        const hashError = hashParams.get('error_description') || hashParams.get('error');
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        const hashType = hashParams.get('type');

        if (queryError || hashError) {
          if (active) {
            setError(
              'This password recovery link is invalid or has expired. Please request a new reset link.'
            );
            setSessionReady(false);
          }
          return;
        }

        const supabase = getSupabaseClient();

        if (!supabase) {
          if (tokenParam) {
            if (active) {
              setLegacyResetToken(tokenParam);
              setSessionReady(true);
            }
          } else if (active) {
            setError('Recovery token is missing or invalid.');
          }
          return;
        }

        if (accessToken && refreshToken && (!hashType || hashType === 'recovery')) {
          const { data, error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessErr || !data.session) {
            if (active) {
              setError('Recovery session is invalid or expired. Please request a new password reset.');
            }
            return;
          }
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/reset-password');
          }
          if (active) setSessionReady(true);
          return;
        }

        if (tokenHashParam && typeParam === 'recovery') {
          const { data, error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHashParam,
            type: 'recovery',
          });
          if (otpErr || !data.session) {
            if (active) {
              setError('Recovery link is invalid or expired. Please request a new password reset.');
            }
            return;
          }
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/reset-password');
          }
          if (active) setSessionReady(true);
          return;
        }

        if (codeParam) {
          const { data, error: codeErr } = await supabase.auth.exchangeCodeForSession(codeParam);
          if (codeErr || !data.session) {
            if (active) {
              setError('Recovery code is invalid or expired. Please request a new password reset.');
            }
            return;
          }
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/reset-password');
          }
          if (active) setSessionReady(true);
          return;
        }

        // Check if Supabase Auth already initialized a recovery session on mount
        const { data: existing } = await supabase.auth.getSession();
        if (existing.session) {
          if (active) setSessionReady(true);
          return;
        }

        if (active) {
          setError('No active password recovery link found. Please request a new reset email.');
        }
      } catch {
        if (active) {
          setError('Unable to verify recovery link. Please request a new password reset.');
        }
      } finally {
        if (active) setVerifying(false);
      }
    }

    void initRecoverySession();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!sessionReady) {
      setError('A valid recovery session is required to update your password.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      if (supabase && !legacyResetToken) {
        const { error: updateErr } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (updateErr) {
          setError(updateErr.message || 'Unable to update password. Recovery link may have expired.');
          setSubmitting(false);
          return;
        }
        await supabase.auth.signOut().catch(() => undefined);
      } else if (legacyResetToken) {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resetToken: legacyResetToken,
            newPassword,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(data.error || 'Unable to update password.');
          setSubmitting(false);
          return;
        }
      }

      setSuccessMessage('Password updated successfully. Redirecting to Sign In...');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        router.push('/login');
      }, 1500);
    } catch {
      setError('Network error while updating password.');
      setSubmitting(false);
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
            Set New Password
          </h1>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">
            Choose a strong new password for your AuraOS account.
          </p>
        </div>

        {verifying ? (
          <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            Verifying password recovery link...
          </div>
        ) : (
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

            {successMessage && (
              <div
                className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                style={{
                  borderColor: 'var(--status-success-border)',
                  backgroundColor: 'var(--status-success-bg)',
                  color: 'var(--status-success)',
                }}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            {sessionReady && !successMessage && (
              <>
                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    New Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reset-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2.5 pl-3.5 pr-10 text-sm text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showNewPassword}
                      title={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-md bg-transparent p-1 text-[#9AA6B2] transition-colors duration-150 hover:text-[#F5822A] focus:outline-none focus-visible:text-[#F5822A] focus-visible:ring-2 focus-visible:ring-[#F5822A]/50"
                    >
                      {showNewPassword ? (
                        <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />
                      ) : (
                        <Eye size={18} strokeWidth={1.8} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Confirm Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2.5 pl-3.5 pr-10 text-sm text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showConfirmPassword}
                      title={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-md bg-transparent p-1 text-[#9AA6B2] transition-colors duration-150 hover:text-[#F5822A] focus:outline-none focus-visible:text-[#F5822A] focus-visible:ring-2 focus-visible:ring-[#F5822A]/50"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={18} strokeWidth={1.8} aria-hidden="true" />
                      ) : (
                        <Eye size={18} strokeWidth={1.8} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {confirmPassword && newPassword !== confirmPassword && (
                    <p className="mt-1.5 text-[11px] text-[var(--status-overdue)]">
                      Passwords do not match.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium text-white disabled:opacity-50"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <KeyRound className="h-4 w-4" />
                  {submitting ? 'Updating Password...' : 'Update Password'}
                </button>
              </>
            )}
          </form>
        )}

        <div className="mt-5 flex items-center justify-between text-xs text-[var(--text-muted)]">
          <Link href="/login" className="hover:text-[var(--text-primary)] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md py-10 text-center text-xs text-[var(--text-muted)]">
          Loading password recovery...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
