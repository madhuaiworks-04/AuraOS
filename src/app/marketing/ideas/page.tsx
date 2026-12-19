'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Lightbulb, Plus, ArrowRightCircle, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type { AccountScope, ContentIdeaRecord, ContentType, SocialPlatform } from '@/types/phase06';

export default function ContentIdeaBankPage() {
  const { isAuthenticatedSession } = useUser();
  const [ideas, setIdeas] = useState<ContentIdeaRecord[]>([]);
  const [clients, setClients] = useState<{ id: string; companyName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [accountScope, setAccountScope] = useState<AccountScope>('Aura Built');
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [hook, setHook] = useState('');
  const [format, setFormat] = useState<ContentType>('Reel');
  const [platform, setPlatform] = useState<SocialPlatform>('Instagram');

  const loadIdeas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [iRes, cRes] = await Promise.all([fetch('/api/marketing/ideas'), fetch('/api/clients')]);
      if (!iRes.ok) throw new Error('Failed to load ideas.');
      const d = (await iRes.json()) as { ideas: ContentIdeaRecord[] };
      setIdeas(d.ideas);
      if (cRes.ok) {
        const cData = (await cRes.json()) as { clients: { id: string; companyName: string }[] };
        setClients(cData.clients);
        if (cData.clients.length > 0 && !clientId) setClientId(cData.clients[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load ideas.');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadIdeas();
  }, [isAuthenticatedSession, loadIdeas]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/marketing/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountScope,
          clientId: accountScope === 'Client' ? clientId : null,
          title,
          hook,
          format,
          platform,
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to save idea.');
      setShowModal(false);
      setTitle('');
      setHook('');
      await loadIdeas();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create idea.');
    }
  }

  async function convertToContent(ideaId: string) {
    setError(null);
    try {
      const res = await fetch('/api/marketing/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'convert', ideaId }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to convert idea.');
      await loadIdeas();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Lightbulb className="w-6 h-6 text-[#F5822A]" />
            Content Idea Bank
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Capture hooks and creative concepts, then convert shortlisted ideas straight into Content Studio.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Add Idea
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
          Loading ideas...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ideas.map((idea) => (
            <div key={idea.id} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs text-[#F5822A]">
                    {idea.accountScope === 'Client' ? idea.clientName : 'Aura Built'} · {idea.platform} ({idea.format})
                  </span>
                  <h3 className="text-base font-semibold text-[#F4F6F8] mt-0.5">{idea.title}</h3>
                </div>
                <StatusBadge status={toSemanticStatus(idea.status)} label={idea.status} />
              </div>
              {idea.hook && <p className="text-xs text-[#9AA6B2] italic">&ldquo;{idea.hook}&rdquo;</p>}
              {idea.status !== 'Converted' && (
                <button
                  onClick={() => void convertToContent(idea.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#253140] hover:bg-[#2F3D4F] text-xs font-medium text-[#F4F6F8]"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5 text-[#F5822A]" />
                  Convert to Content Studio
                </button>
              )}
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
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Add Content Idea</h3>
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
              <label className="block text-xs text-[#9AA6B2] mb-1">Idea Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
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
                  <option value="LinkedIn">LinkedIn</option>
                  <option value="YouTube">YouTube</option>
                  <option value="Facebook">Facebook</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as ContentType)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Reel">Reel</option>
                  <option value="Carousel">Carousel</option>
                  <option value="Static Post">Static Post</option>
                  <option value="YouTube Video">YouTube Video</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Opening Hook</label>
              <textarea
                rows={2}
                value={hook}
                onChange={(e) => setHook(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Save Idea
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
