'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Building2, Sparkles } from 'lucide-react';
import { SocialMediaChannelMetrics, WidgetStatus } from '@/types/aura';
import { DevFixtureBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { WidgetStateWrapper } from '@/components/ui/WidgetStateWrapper';

interface SocialMediaOverviewCardProps {
  channels: SocialMediaChannelMetrics[];
  status: WidgetStatus;
  isLive?: boolean;
  onRetry?: () => void;
}

export function SocialMediaOverviewCard({
  channels,
  status,
  isLive = false,
  onRetry,
}: SocialMediaOverviewCardProps) {
  return (
    <section
      aria-label="Social Media Overview"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Social Media Overview
          </h2>
          {!isLive && <DevFixtureBadge />}
          <StatusBadge status="marketing" label="Separated Channels" />
        </div>
        <Link
          href="/marketing/social-overview"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
        >
          Marketing Workspace
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-4">
        <WidgetStateWrapper
          status={status}
          emptyTitle="No social channels connected"
          emptyDescription="Client social accounts and Aura Built brand accounts will appear separately here."
          onRetry={onRetry}
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {channels.map((ch) => {
              const isAura = ch.category === 'Aura Built Social Media';
              return (
                <Link
                  key={ch.category}
                  href={ch.href}
                  className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-5 transition-all hover:border-[var(--accent-highlight)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: 'var(--status-marketing-bg)',
                          color: 'var(--status-marketing)',
                        }}
                      >
                        {isAura ? (
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {ch.category}
                        </h3>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {ch.accountsCount ?? 0} active account
                          {ch.accountsCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-highlight)]" />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {[
                      { label: 'In Production', val: ch.inProduction },
                      { label: 'Internal Review', val: ch.awaitingInternalReview },
                      { label: 'Client Approval', val: ch.awaitingClientApproval },
                      { label: 'Scheduled', val: ch.scheduledPosts },
                      { label: 'Published', val: ch.publishedContent },
                    ].map((m) => (
                      <div
                        key={m.label}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-2"
                      >
                        <p className="text-[10px] text-[var(--text-muted)] truncate">
                          {m.label}
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                          {m.val ?? '—'}
                        </p>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-xs text-[var(--text-muted)]">
                    {ch.recentEngagementNote}
                  </p>
                </Link>
              );
            })}
          </div>
        </WidgetStateWrapper>
      </div>
    </section>
  );
}
