'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { AtSign, Plus, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import type { SocialAccountRecord, SocialPlatform } from '@/types/phase06';

export default function ClientAccountsPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [clients, setClients] = useState<{ id: string; companyName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [clientId, setClientId] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('Instagram');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');

  const canManage = isManagerOrAbove(user.role);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [accRes, cliRes] = await Promise.all([
        fetch('/api/marketing/accounts?scope=Client'),
        fetch('/api/clients'),
      ]);
      if (!accRes.ok) throw new Error('Failed to load client accounts.');
      const accData = (await accRes.json()) as { accounts: SocialAccountRecord[] };
      setAccounts(accData.accounts);
      if (cliRes.ok) {
        const cliData = (await cliRes.json()) as { clients: { id: string; companyName: string }[] };
        setClients(cliData.clients);
        if (cliData.clients.length > 0 && !clientId) setClientId(cliData.clients[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load client accounts.');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadData();
  }, [isAuthenticatedSession, loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/marketing/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountScope: 'Client',
          clientId,
          platform,
          accountType: 'Business',
          handle,
          displayName,
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to add client account.');
      setShowModal(false);
      setHandle('');
      setDisplayName('');
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create account.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <AtSign className="w-6 h-6 text-[#F5822A]" />
            Client Social Accounts
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Managed client Instagram, Facebook, LinkedIn, and YouTube channels linked to CRM clients.
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Connect Client Account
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
          Loading client social accounts...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Display Name</th>
                  <th className="px-4 py-3">Handle</th>
                  <th className="px-4 py-3 text-right">Followers</th>
                  <th className="px-4 py-3 text-right">30d Reach</th>
                  <th className="px-4 py-3 text-right">Eng. Rate</th>
                  <th className="px-4 py-3">Manager</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {accounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-[#253140]/50">
                    <td className="px-4 py-3 font-medium text-[#F4F6F8]">{acc.clientName}</td>
                    <td className="px-4 py-3 text-[#F5822A]">{acc.platform}</td>
                    <td className="px-4 py-3 text-[#F4F6F8]">{acc.displayName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#9AA6B2]">{acc.handle}</td>
                    <td className="px-4 py-3 text-right text-[#F4F6F8]">{acc.followersCount.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3 text-right text-emerald-400">{acc.reach30d.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3 text-right text-[#F4F6F8]">{acc.engagementRate}%</td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{acc.assignedManagerName || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={toSemanticStatus(acc.status)} label={acc.status} />
                    </td>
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
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Connect Client Account</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Client</label>
              <select
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              >
                <option value="Instagram">Instagram</option>
                <option value="Facebook">Facebook</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="YouTube">YouTube</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Display Name</label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Handle</label>
              <input
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@clienthandle"
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Save Account
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
