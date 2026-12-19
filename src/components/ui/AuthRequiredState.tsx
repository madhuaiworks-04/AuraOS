import React from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';

export function AuthRequiredState({ message }: { message?: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-10 text-center">
      <Lock className="mx-auto h-8 w-8 text-[var(--accent-highlight)]" aria-hidden="true" />
      <h2 className="font-brand mt-3 text-2xl text-[var(--text-primary)]">
        Authentication Required
      </h2>
      <p className="mx-auto mt-1.5 max-w-md text-xs text-[var(--text-muted)]">
        {message || 'Sign in with your AuraOS employee account to access this module.'}
      </p>
      <Link
        href="/login"
        className="mt-5 inline-flex rounded-xl px-4 py-2 text-xs font-medium text-white"
        style={{ backgroundColor: 'var(--accent-primary)' }}
      >
        Sign In to AuraOS
      </Link>
    </div>
  );
}
