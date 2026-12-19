'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { TrendingUp, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import type { ContentItemRecord, SocialAccountRecord } from '@/types/phase06';

export default function MarketingAnalyticsPage() {
  const { isAuthenticatedSession } = useUser();
  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [published, setPublished] = useState<ContentItemRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, cRes] = await Promise.all([
        fetch('/api/marketing/accounts'),
        fetch('/api/marketing/content'),
      ]);
      if (aRes.ok) {
        const aData = (await aRes.json()) as { accounts: SocialAccountRecord[] };
        setAccounts(aData.accounts);
      }
      if (cRes.ok) {
        const cData = (await cRes.json()) as { contentItems: ContentItemRecord[] };
        setPublished(cData.contentItems.filter((c) => c.status === 'Published'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadAnalytics();
  }, [isAuthenticatedSession, loadAnalytics]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <TrendingUp className="w-6 h-6 text-[#F5822A]" />
          Marketing Analytics
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Channel reach, impressions, engagement rate, and published post performance.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading analytics...
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
            <div className="p-4 border-b border-[#293442]">
              <h2 className="text-sm font-semibold text-[#F4F6F8]">Account Performance (30 Days)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                  <tr>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3 text-right">Followers</th>
                    <th className="px-4 py-3 text-right">Growth</th>
                    <th className="px-4 py-3 text-right">Reach</th>
                    <th className="px-4 py-3 text-right">Impressions</th>
                    <th className="px-4 py-3 text-right">Engagement</th>
                    <th className="px-4 py-3">Data Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#293442]">
                  {accounts.map((a) => (
                    <tr key={a.id} className="hover:bg-[#253140]/50">
                      <td className="px-4 py-3 text-xs text-[#F5822A]">
                        {a.accountScope === 'Client' ? a.clientName : 'Aura Built'}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#F4F6F8]">
                        {a.displayName} ({a.platform})
                      </td>
                      <td className="px-4 py-3 text-right text-[#F4F6F8]">{a.followersCount.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-right text-emerald-400">+{a.followerGrowth30d}</td>
                      <td className="px-4 py-3 text-right text-[#F4F6F8]">{a.reach30d.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-right text-[#9AA6B2]">{a.impressions30d.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#F4F6F8]">{a.engagementRate}%</td>
                      <td className="px-4 py-3 text-xs">
                        <span className="px-2 py-0.5 rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-300">
                          {a.syncSource === 'SEEDED'
                            ? 'DEMO / UNSYNCED'
                            : a.syncSource === 'NOT_SYNCED'
                              ? 'Not Synced'
                              : a.syncSource}
                        </span>
                        <div className="text-[10px] text-[#9AA6B2] mt-0.5">
                          {a.lastSyncedAt ? new Date(a.lastSyncedAt).toLocaleString() : 'Not Available'}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
            <div className="p-4 border-b border-[#293442]">
              <h2 className="text-sm font-semibold text-[#F4F6F8]">Published Content Performance</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                  <tr>
                    <th className="px-4 py-3">Post</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3 text-right">Reach</th>
                    <th className="px-4 py-3 text-right">Impressions</th>
                    <th className="px-4 py-3 text-right">Engagements</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#293442]">
                  {published.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-medium text-[#F4F6F8]">{p.title}</td>
                      <td className="px-4 py-3 text-[#9AA6B2]">
                        {p.accountScope === 'Client' ? p.clientName : 'Aura Built'} · {p.platform}
                      </td>
                      <td className="px-4 py-3 text-right text-[#F4F6F8]">{p.reach.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-right text-[#9AA6B2]">{p.impressions.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-right text-emerald-400">{p.engagements.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
