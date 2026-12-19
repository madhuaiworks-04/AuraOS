'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Share2, Loader2, ArrowUpRight, Sparkles, Building2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import type { MarketingAnalyticsSlice } from '@/types/phase06';

interface OverviewResponse {
  overall: MarketingAnalyticsSlice;
  auraBuilt: MarketingAnalyticsSlice;
  clients: MarketingAnalyticsSlice;
  byClient: {
    clientId: string;
    clientName: string;
    metrics: MarketingAnalyticsSlice;
  }[];
}

export default function SocialOverviewPage() {
  const { isAuthenticatedSession } = useUser();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<'all' | 'aura' | 'client'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/marketing/overview');
      if (!res.ok) throw new Error('Failed to load social media overview.');
      const json = (await res.json()) as OverviewResponse;
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadOverview();
  }, [isAuthenticatedSession, loadOverview]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const activeSlice =
    !data ? null : tab === 'aura' ? data.auraBuilt : tab === 'client' ? data.clients : data.overall;

  const kpis = activeSlice
    ? [
        { label: 'Managed Accounts', value: activeSlice.totalAccounts, href: tab === 'aura' ? '/marketing/aura-accounts' : '/marketing/client-accounts' },
        { label: 'Active Campaigns', value: activeSlice.activeCampaigns, href: '/marketing/campaigns' },
        { label: 'Content This Month', value: activeSlice.contentThisMonth, href: '/marketing/studio' },
        { label: 'Awaiting Approval', value: activeSlice.awaitingApproval, href: '/marketing/approvals' },
        { label: 'Scheduled Posts', value: activeSlice.scheduledPosts, href: '/marketing/queue' },
        { label: 'Published Posts', value: activeSlice.publishedPosts, href: '/marketing/analytics' },
        { label: 'Pending Shoots', value: activeSlice.pendingShoots, href: '/marketing/shoots' },
        { label: 'Total Reach (30d)', value: activeSlice.totalReach.toLocaleString('en-IN'), href: '/marketing/analytics' },
        { label: 'Impressions (30d)', value: activeSlice.totalImpressions.toLocaleString('en-IN'), href: '/marketing/analytics' },
        { label: 'Avg Engagement Rate', value: `${activeSlice.avgEngagementRate}%`, href: '/marketing/analytics' },
        { label: 'Follower Growth (30d)', value: `+${activeSlice.followerGrowth.toLocaleString('en-IN')}`, href: '/marketing/analytics' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Share2 className="w-6 h-6 text-[#F5822A]" />
            Social Media Overview
            {activeSlice && (
              <span className="ml-2 px-2.5 py-0.5 rounded-full text-[11px] font-medium border border-amber-500/40 bg-amber-500/10 text-amber-300">
                {activeSlice.syncSource === 'OAUTH_API'
                  ? `Synced ${activeSlice.lastSyncedAt || ''}`
                  : activeSlice.syncSource === 'SEEDED'
                    ? 'DEMO / UNSYNCED'
                    : 'Not Synced'}
              </span>
            )}
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Unified command center separating Aura Built agency channels from client marketing operations.
          </p>
        </div>

        <div className="flex gap-2">
          {[
            { id: 'all', label: 'All Operations' },
            { id: 'aura', label: 'Aura Built' },
            { id: 'client', label: 'Client Accounts' },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => setTab(opt.id as 'all' | 'aura' | 'client')}
              className={`px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                tab === opt.id
                  ? 'border-[#F5822A] bg-[#F5822A]/15 text-[#F4F6F8]'
                  : 'border-[#293442] bg-[#1D2733] text-[#9AA6B2] hover:bg-[#253140]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading social media metrics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {kpis.map((kpi) => (
              <Link
                key={kpi.label}
                href={kpi.href}
                className="group rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#9AA6B2]">{kpi.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#9AA6B2] group-hover:text-[#F5822A]" />
                </div>
                <p className="text-2xl font-bold text-[#F4F6F8] mt-1.5">{kpi.value}</p>
              </Link>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F4F6F8] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F5822A]" />
                  Aura Built Channels Summary
                </h2>
                <Link href="/marketing/aura-accounts" className="text-xs text-[#F5822A] hover:underline">
                  Manage Accounts
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-[#141B24] p-3">
                  <p className="text-xs text-[#9AA6B2]">Accounts</p>
                  <p className="text-lg font-bold text-[#F4F6F8]">{data.auraBuilt.totalAccounts}</p>
                </div>
                <div className="rounded-lg bg-[#141B24] p-3">
                  <p className="text-xs text-[#9AA6B2]">30d Reach</p>
                  <p className="text-lg font-bold text-emerald-400">
                    {data.auraBuilt.totalReach.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-lg bg-[#141B24] p-3">
                  <p className="text-xs text-[#9AA6B2]">Engagement Rate</p>
                  <p className="text-lg font-bold text-[#F4F6F8]">{data.auraBuilt.avgEngagementRate}%</p>
                </div>
                <div className="rounded-lg bg-[#141B24] p-3">
                  <p className="text-xs text-[#9AA6B2]">Follower Growth</p>
                  <p className="text-lg font-bold text-[#F5822A]">+{data.auraBuilt.followerGrowth}</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F4F6F8] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#F5822A]" />
                  Individual Client Performance
                </h2>
                <Link href="/marketing/client-accounts" className="text-xs text-[#F5822A] hover:underline">
                  View Client Accounts
                </Link>
              </div>
              <div className="divide-y divide-[#293442]">
                {data.byClient.map((c) => (
                  <div key={c.clientId} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-[#F4F6F8]">{c.clientName}</p>
                      <p className="text-xs text-[#9AA6B2]">
                        {c.metrics.totalAccounts} accounts · {c.metrics.awaitingApproval} awaiting approval
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-emerald-400">
                        {c.metrics.totalReach.toLocaleString('en-IN')} reach
                      </p>
                      <p className="text-xs text-[#9AA6B2]">{c.metrics.avgEngagementRate}% eng.</p>
                    </div>
                  </div>
                ))}
                {data.byClient.length === 0 && (
                  <p className="py-4 text-sm text-[#9AA6B2]">No client social accounts connected yet.</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
