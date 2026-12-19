'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Sparkles, Plus, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import type { SocialAccountRecord, SocialPlatform } from '@/types/phase06';

export default function AuraAccountsPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [platform, setPlatform] = useState<SocialPlatform>('Instagram');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [accountType, setAccountType] = useState('Business');

  const canManage = isManagerOrAbove(user.role);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/marketing/accounts?scope=Aura%20Built');
      if (!res.ok) throw new Error('Failed to load Aura Built accounts.');
      const d = (await res.json()) as { accounts: SocialAccountRecord[] };
      setAccounts(d.accounts);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadAccounts();
  }, [isAuthenticatedSession, loadAccounts]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/marketing/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountScope: 'Aura Built',
          platform,
          accountType,
          handle,
          displayName,
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to add account.');
      setShowModal(false);
      setHandle('');
      setDisplayName('');
      await loadAccounts();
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
            <Sparkles className="w-6 h-6 text-[#F5822A]" />
            Aura Built Accounts
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Internal agency social channels strictly isolated from client social media accounts.
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Aura Built Account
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
          Loading Aura Built accounts...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => (
            <div key={acc.id} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-medium text-[#F5822A]">{acc.platform} · {acc.accountType}</span>
                  <h3 className="text-base font-semibold text-[#F4F6F8] mt-0.5">{acc.displayName}</h3>
                  <p className="text-xs text-[#9AA6B2] font-mono">{acc.handle}</p>
                </div>
                <StatusBadge status={toSemanticStatus(acc.status)} label={acc.status} />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#293442] text-xs">
                <div>
                  <p className="text-[#9AA6B2]">Followers</p>
                  <p className="font-semibold text-[#F4F6F8]">{acc.followersCount.toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <p className="text-[#9AA6B2]">30d Reach</p>
                  <p className="font-semibold text-emerald-400">{acc.reach30d.toLocaleString('en-IN')}</p>
                </div>
                <div>
                  <p className="text-[#9AA6B2]">Eng. Rate</p>
                  <p className="font-semibold text-[#F4F6F8]">{acc.engagementRate}%</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Add Aura Built Account</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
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
                  <option value="X">X</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Account Type</label>
                <input
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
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
              <label className="block text-xs text-[#9AA6B2] mb-1">Handle / Slug</label>
              <input
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@aurabuilt.studio"
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Add Account
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
