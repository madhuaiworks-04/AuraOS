'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Images, Plus, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import type { AccountScope, MarketingAssetRecord } from '@/types/phase06';

export default function AssetLibraryPage() {
  const { isAuthenticatedSession } = useUser();
  const [assets, setAssets] = useState<MarketingAssetRecord[]>([]);
  const [clients, setClients] = useState<{ id: string; companyName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [accountScope, setAccountScope] = useState<AccountScope>('Aura Built');
  const [clientId, setClientId] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<MarketingAssetRecord['assetType']>('Video');
  const [fileRef, setFileRef] = useState('');
  const [versionLabel, setVersionLabel] = useState('v1.0');

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, cRes] = await Promise.all([fetch('/api/marketing/assets'), fetch('/api/clients')]);
      if (!aRes.ok) throw new Error('Failed to load assets.');
      const d = (await aRes.json()) as { assets: MarketingAssetRecord[] };
      setAssets(d.assets);
      if (cRes.ok) {
        const cData = (await cRes.json()) as { clients: { id: string; companyName: string }[] };
        setClients(cData.clients);
        if (cData.clients.length > 0 && !clientId) setClientId(cData.clients[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load asset library.');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadAssets();
  }, [isAuthenticatedSession, loadAssets]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/marketing/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountScope,
          clientId: accountScope === 'Client' ? clientId : null,
          assetName,
          assetType,
          fileRef,
          versionLabel,
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to add asset.');
      setShowModal(false);
      setAssetName('');
      setFileRef('');
      await loadAssets();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save asset.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Images className="w-6 h-6 text-[#F5822A]" />
            Asset Library
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Brand kits, master video exports, design files, and copy decks separated by workspace.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Register Asset
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading assets...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {assets.map((ast) => (
            <div key={ast.id} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#F5822A] font-medium">
                  {ast.accountScope === 'Client' ? ast.clientName : 'Aura Built'} · {ast.assetType}
                </span>
                <span className="font-mono text-[#9AA6B2]">{ast.versionLabel}</span>
              </div>
              <h3 className="text-base font-semibold text-[#F4F6F8]">{ast.assetName}</h3>
              <p className="text-xs font-mono text-[#9AA6B2] truncate">{ast.fileRef}</p>
              <p className="text-[11px] text-[#9AA6B2]">Uploaded by {ast.uploadedByName || 'Team'}</p>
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
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Register Marketing Asset</h3>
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
                  <option value="Aura Built">Aura Built</option>
                  <option value="Client">Client</option>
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
              <label className="block text-xs text-[#9AA6B2] mb-1">Asset Name</label>
              <input
                required
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Type</label>
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value as MarketingAssetRecord['assetType'])}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Video">Video</option>
                  <option value="Image">Image</option>
                  <option value="Design File">Design File</option>
                  <option value="Brand Kit">Brand Kit</option>
                  <option value="Copy Deck">Copy Deck</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Version</label>
                <input
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">File Reference / Path</label>
              <input
                required
                value={fileRef}
                onChange={(e) => setFileRef(e.target.value)}
                placeholder="assets/client/reel-v1.mp4"
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Save Asset
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
