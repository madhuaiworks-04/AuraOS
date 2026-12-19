'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Megaphone, Plus, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { AccountScope, MarketingCampaignRecord } from '@/types/phase06';

export default function CampaignManagerPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [campaigns, setCampaigns] = useState<MarketingCampaignRecord[]>([]);
  const [clients, setClients] = useState<{ id: string; companyName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [accountScope, setAccountScope] = useState<AccountScope>('Client');
  const [clientId, setClientId] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [objective, setObjective] = useState('');
  const [startDate, setStartDate] = useState('2026-12-20');
  const [endDate, setEndDate] = useState('2027-01-20');
  const [budgetInr, setBudgetInr] = useState('50000');

  const canManage = isManagerOrAbove(user.role);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cmpRes, cliRes] = await Promise.all([fetch('/api/marketing/campaigns'), fetch('/api/clients')]);
      if (!cmpRes.ok) throw new Error('Failed to load campaigns.');
      const d = (await cmpRes.json()) as { campaigns: MarketingCampaignRecord[] };
      setCampaigns(d.campaigns);
      if (cliRes.ok) {
        const cliData = (await cliRes.json()) as { clients: { id: string; companyName: string }[] };
        setClients(cliData.clients);
        if (cliData.clients.length > 0 && !clientId) setClientId(cliData.clients[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load campaigns.');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadCampaigns();
  }, [isAuthenticatedSession, loadCampaigns]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/marketing/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountScope,
          clientId: accountScope === 'Client' ? clientId : null,
          campaignName,
          objective,
          platforms: ['Instagram', 'Facebook'],
          startDate,
          endDate,
          budgetInr: Number(budgetInr),
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to create campaign.');
      setShowModal(false);
      setCampaignName('');
      setObjective('');
      await loadCampaigns();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create campaign.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-[#F5822A]" />
            Campaign Manager
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Plan and track Aura Built and client social media campaigns with INR budgets.
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New Campaign
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading campaigns...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Scope / Client</th>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Objective</th>
                  <th className="px-4 py-3">Timeline</th>
                  <th className="px-4 py-3 text-right">Budget</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-[#253140]/50">
                    <td className="px-4 py-3 font-mono text-xs text-[#F5822A]">{c.campaignCode}</td>
                    <td className="px-4 py-3 text-[#F4F6F8]">
                      {c.accountScope === 'Client' ? c.clientName : 'Aura Built'}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#F4F6F8]">{c.campaignName}</td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{c.objective}</td>
                    <td className="px-4 py-3 text-xs text-[#9AA6B2]">{c.startDate} → {c.endDate}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#F4F6F8]">{formatINR(c.budgetInr)}</td>
                    <td className="px-4 py-3"><StatusBadge status={toSemanticStatus(c.status)} label={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Create Campaign</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Scope</label>
                <select
                  value={accountScope}
                  onChange={(e) => setAccountScope(e.target.value as AccountScope)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Client">Client</option>
                  <option value="Aura Built">Aura Built</option>
                </select>
              </div>
              {accountScope === 'Client' && (
                <div>
                  <label className="block text-xs text-[#9AA6B2] mb-1">Client</label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.companyName}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Campaign Name</label>
              <input
                required
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Objective</label>
              <input
                required
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Start</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">End</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Budget (INR)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={budgetInr}
                  onChange={(e) => setBudgetInr(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Launch Campaign
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
