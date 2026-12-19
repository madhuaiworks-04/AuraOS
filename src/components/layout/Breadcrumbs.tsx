'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronRight, Home } from 'lucide-react';
import { findNavItemByHref } from '@/lib/navigation/sidebar-config';

export function Breadcrumbs() {
  const pathname = usePathname();
  const router = useRouter();
  const navItem = findNavItemByHref(pathname);

  if (pathname === '/') {
    return (
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="font-medium text-[var(--text-primary)]">Admin Dashboard</span>
      </div>
    );
  }

  const segments = pathname.split('/').filter(Boolean);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Dashboard</span>
        </Link>
        {segments.map((seg, idx) => {
          const isLast = idx === segments.length - 1;
          const label =
            isLast && navItem
              ? navItem.label
              : seg
                  .split('-')
                  .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                  .join(' ');
          return (
            <React.Fragment key={seg + idx}>
              <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              <span
                className={
                  isLast ? 'font-medium text-[var(--text-primary)]' : 'capitalize'
                }
              >
                {label}
              </span>
            </React.Fragment>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back
      </button>
    </div>
  );
}
