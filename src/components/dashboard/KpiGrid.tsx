'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { KpiMetric, WidgetStatus } from '@/types/aura';
import { STATUS_STYLES } from '@/lib/theme/tokens';
import { NavIcon } from '@/components/layout/IconMapper';
import { DevFixtureBadge } from '@/components/ui/StatusBadge';
import { WidgetStateWrapper } from '@/components/ui/WidgetStateWrapper';

interface KpiGridProps {
  metrics: KpiMetric[];
  status: WidgetStatus;
  onRetry?: () => void;
}

export function KpiGrid({ metrics, status, onRetry }: KpiGridProps) {
  return (
    <section aria-label="Business Key Performance Indicators">
      <WidgetStateWrapper
        status={status}
        emptyTitle="No KPI metrics available"
        emptyDescription="Connect your AuraOS workspace data sources to populate live business KPIs."
        onRetry={onRetry}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((kpi) => {
            const semantic = STATUS_STYLES[kpi.status];
            return (
              <Link
                key={kpi.id}
                href={kpi.href}
                className="group relative flex h-full flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 transition-colors hover:border-[var(--accent-highlight)] focus-visible:border-[var(--accent-highlight)]"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-xl border"
                      style={{
                        backgroundColor: semantic.bgVar,
                        borderColor: semantic.borderVar,
                        color: semantic.colorVar,
                      }}
                    >
                      <NavIcon name={kpi.iconName} className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-muted)]">
                        {kpi.title}
                      </p>
                      {kpi.isFixture && (
                        <div className="mt-0.5">
                          <DevFixtureBadge />
                        </div>
                      )}
                    </div>
                  </div>
                  <ArrowUpRight
                    className="h-4 w-4 text-[var(--text-muted)] opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-highlight)]"
                    aria-hidden="true"
                  />
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <div className="tabular-nums text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {kpi.value !== null && kpi.value !== undefined ? kpi.value : '—'}
                  </div>

                  {kpi.trend && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        color: semantic.colorVar,
                        backgroundColor: semantic.bgVar,
                      }}
                    >
                      {kpi.trend.direction === 'up' && <TrendingUp className="h-3 w-3" />}
                      {kpi.trend.direction === 'down' && <TrendingDown className="h-3 w-3" />}
                      {kpi.trend.direction === 'neutral' && <Minus className="h-3 w-3" />}
                      {kpi.trend.percentage}
                    </span>
                  )}
                </div>

                {kpi.subtitle && (
                  <p className="mt-2 truncate text-xs text-[var(--text-muted)]">
                    {kpi.subtitle}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </WidgetStateWrapper>
    </section>
  );
}
