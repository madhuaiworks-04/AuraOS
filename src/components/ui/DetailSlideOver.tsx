'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Pencil, X } from 'lucide-react';
import Link from 'next/link';

export interface SlideOverDetailData {
  title: string;
  subtitle?: string;
  summary: string;
  metadata: { label: string; value: string }[];
  recentActivity?: string[];
  fullDetailsHref?: string;
  onEdit?: () => void;
  badge?: React.ReactNode;
}

interface DetailSlideOverProps {
  open: boolean;
  onClose: () => void;
  data: SlideOverDetailData | null;
}

export function DetailSlideOver({ open, onClose, data }: DetailSlideOverProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && data && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={data.title}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-5">
              <div className="min-w-0">
                {data.subtitle && (
                  <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    {data.subtitle}
                  </p>
                )}
                <h2 className="mt-1 text-lg font-semibold text-[var(--text-primary)] leading-snug">
                  {data.title}
                </h2>
                {data.badge && <div className="mt-2">{data.badge}</div>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close detail panel"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Record Summary
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {data.summary}
                </p>
              </section>

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Important Information
                </h3>
                <dl className="mt-2.5 divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)]">
                  {data.metadata.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
                    >
                      <dt className="text-[var(--text-muted)]">{item.label}</dt>
                      <dd className="font-medium text-[var(--text-primary)] text-right">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              {data.recentActivity && data.recentActivity.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Recent Activity
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {data.recentActivity.map((act, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]"
                      >
                        <span
                          className="mt-1 h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--accent-highlight)' }}
                        />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-6 py-4 bg-[var(--bg-card-subtle)]">
              {data.onEdit ? (
                <button
                  type="button"
                  onClick={data.onEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Record
                </button>
              ) : (
                <span />
              )}

              {data.fullDetailsHref && (
                <Link
                  href={data.fullDetailsHref}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  View Full Details
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
