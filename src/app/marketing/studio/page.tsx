'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { PenTool, Plus, Loader2, X, History } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type {
  AccountScope,
  ContentApprovalHistoryRecord,
  ContentItemRecord,
  ContentStatus,
  ContentType,
  ContentVersionRecord,
  PublishingAttemptRecord,
  SocialPlatform,
} from '@/types/phase06';

export default function ContentStudioPage() {
  const { isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<ContentItemRecord[]>([]);
  const [clients, setClients] = useState<{ id: string; companyName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [accountScope, setAccountScope] = useState<AccountScope>('Aura Built');
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState<ContentType>('Reel');
  const [platform, setPlatform] = useState<SocialPlatform>('Instagram');
  const [caption, setCaption] = useState('');
  const [scheduledDate, setScheduledDate] = useState('2026-12-22');
  const [historyModal, setHistoryModal] = useState<{
    item: ContentItemRecord;
    versions: ContentVersionRecord[];
    approvalHistory: ContentApprovalHistoryRecord[];
    publishingAttempts: PublishingAttemptRecord[];
  } | null>(null);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, cliRes] = await Promise.all([fetch('/api/marketing/content'), fetch('/api/clients')]);
      if (!cRes.ok) throw new Error('Failed to load content studio.');
      const d = (await cRes.json()) as { contentItems: ContentItemRecord[] };
      setItems(d.contentItems);
      if (cliRes.ok) {
        const cliData = (await cliRes.json()) as { clients: { id: string; companyName: string }[] };
        setClients(cliData.clients);
        if (cliData.clients.length > 0 && !clientId) setClientId(cliData.clients[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load content studio.');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadStudio();
  }, [isAuthenticatedSession, loadStudio]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/marketing/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountScope,
          clientId: accountScope === 'Client' ? clientId : null,
          title,
          contentType,
          platform,
          caption,
          scheduledDate,
          status: 'In Production',
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to create content.');
      setShowModal(false);
      setTitle('');
      setCaption('');
      await loadStudio();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create content.');
    }
  }

  async function moveStatus(id: string, status: ContentStatus) {
    setError(null);
    try {
      const res = await fetch('/api/marketing/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to update status.');
      await loadStudio();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Status update failed.');
    }
  }

  async function openHistory(item: ContentItemRecord) {
    setError(null);
    try {
      const res = await fetch(`/api/marketing/content/${item.id}/history`);
      if (!res.ok) throw new Error('Failed to load content history.');
      const d = (await res.json()) as {
        versions: ContentVersionRecord[];
        approvalHistory: ContentApprovalHistoryRecord[];
        publishingAttempts: PublishingAttemptRecord[];
      };
      setHistoryModal({ item, ...d });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load history.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <PenTool className="w-6 h-6 text-[#F5822A]" />
            Content Creation Studio
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Draft reels, carousels, and posts, manage captions, and submit for internal or client approval.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          New Content Piece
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
          Loading content studio...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-[#F5822A]">
                    {item.contentCode} · {item.accountScope === 'Client' ? item.clientName : 'Aura Built'}
                  </span>
                  <h3 className="text-base font-semibold text-[#F4F6F8] mt-0.5">{item.title}</h3>
                  <p className="text-xs text-[#9AA6B2]">
                    {item.platform} · {item.contentType} · Target: {item.scheduledDate || 'TBD'}
                  </p>
                </div>
                <StatusBadge status={toSemanticStatus(item.status)} label={item.status} />
              </div>
              {item.caption && (
                <p className="text-xs text-[#9AA6B2] bg-[#141B24] rounded-lg p-3">{item.caption}</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => void openHistory(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#293442] text-xs text-[#9AA6B2] hover:text-[#F4F6F8] hover:bg-[#253140]"
                >
                  <History className="w-3.5 h-3.5" />
                  History
                </button>
                {item.status === 'In Production' && (
                  <button
                    onClick={() => void moveStatus(item.id, 'Internal Review')}
                    className="px-2.5 py-1 rounded border border-[#293442] text-xs text-[#F4F6F8] hover:bg-[#253140]"
                  >
                    Send to Internal Review
                  </button>
                )}
                {item.status === 'Internal Review' && (
                  <button
                    onClick={() => void moveStatus(item.id, 'Client Approval')}
                    className="px-2.5 py-1 rounded bg-[#F5822A] text-xs text-white font-medium"
                  >
                    Submit for Client Approval
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">
                {historyModal.item.contentCode} · Version &amp; Approval History
              </h3>
              <button onClick={() => setHistoryModal(null)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase text-[#F5822A]">Content Versions</h4>
              {historyModal.versions.map((v) => (
                <div key={v.id} className="rounded-lg bg-[#141B24] p-3 text-xs space-y-1">
                  <div className="flex justify-between text-[#F4F6F8] font-medium">
                    <span>v{v.versionNumber} · {v.changeSummary}</span>
                    <span className="text-[#9AA6B2]">{v.createdByName}</span>
                  </div>
                  <p className="text-[#9AA6B2]">{v.caption || 'No caption'}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase text-[#F5822A]">Approval &amp; Publishing Log</h4>
              {historyModal.approvalHistory.map((a) => (
                <div key={a.id} className="rounded-lg bg-[#141B24] p-2.5 text-xs flex justify-between">
                  <span className="text-[#F4F6F8]">{a.decision} ({a.actorName})</span>
                  <span className="text-[#9AA6B2]">{a.notes || ''}</span>
                </div>
              ))}
              {historyModal.publishingAttempts.map((p) => (
                <div key={p.id} className="rounded-lg bg-[#141B24] p-2.5 text-xs flex justify-between">
                  <span className="text-emerald-400">{p.publishingMethod} · {p.attemptStatus}</span>
                  <span className="text-[#9AA6B2]">{p.attemptedByName}</span>
                </div>
              ))}
            </div>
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
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Create Content Piece</h3>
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
              <label className="block text-xs text-[#9AA6B2] mb-1">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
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
                <label className="block text-xs text-[#9AA6B2] mb-1">Format</label>
                <select
                  value={contentType}
                  onChange={(e) => setContentType(e.target.value as ContentType)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Reel">Reel</option>
                  <option value="Carousel">Carousel</option>
                  <option value="Static Post">Static Post</option>
                  <option value="Story">Story</option>
                  <option value="YouTube Video">YouTube Video</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Target Date</label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Caption / Script</label>
              <textarea
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Create Draft
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
