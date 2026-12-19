'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Inbox, Mail, MessageSquare, Users, Bell, Search, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type {
  AuraNotificationRecord,
  ClientConversationRecord,
  EmailThreadRecord,
  TeamConversationRecord,
} from '@/types/phase07';

interface UnifiedInboxData {
  totalUnread: number;
  gmailUnread: number;
  teamUnread: number;
  clientAwaiting: number;
  assignedToMe: number;
  priorityCount: number;
  unreadNotifications: number;
  gmailConnected: boolean;
  googleOAuthConfigured: boolean;
  emailThreads: EmailThreadRecord[];
  teamConversations: TeamConversationRecord[];
  clientConversations: ClientConversationRecord[];
  notifications: AuraNotificationRecord[];
}

export default function UnifiedInboxPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [data, setData] = useState<UnifiedInboxData | null>(null);
  const [filter, setFilter] = useState<'all' | 'gmail' | 'team' | 'clients' | 'assigned' | 'unread' | 'starred' | 'archived'>('all');
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    emails: EmailThreadRecord[];
    teamMessages: { id: string; senderName: string; body: string }[];
    clientConversations: ClientConversationRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/inbox');
      if (res.ok) {
        const d = (await res.json()) as UnifiedInboxData;
        setData(d);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadInbox();
  }, [isAuthenticatedSession, loadInbox]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    const res = await fetch(`/api/inbox/search?q=${encodeURIComponent(query)}`);
    if (res.ok) setSearchResults(await res.json());
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Inbox className="w-6 h-6 text-[#F5822A]" />
            Unified Inbox
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Team channels, client conversations, Gmail, and cross-phase notifications.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#9AA6B2] absolute left-3 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search messages & clients..."
              className="pl-9 pr-3 py-2 rounded-lg border border-[#293442] bg-[#1D2733] text-xs text-[#F4F6F8]"
            />
          </div>
          <button type="submit" className="px-3 py-2 rounded-lg bg-[#F5822A] text-xs font-medium text-white">
            Search
          </button>
        </form>
      </div>

      {loading || !data ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading unified inbox...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
              <p className="text-xs text-[#9AA6B2]">Total Unread</p>
              <p className="text-2xl font-bold text-[#F4F6F8] mt-1">{data.totalUnread}</p>
            </div>
            <Link href="/inbox/email" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4">
              <p className="text-xs text-[#9AA6B2] flex items-center gap-1"><Mail className="w-3.5 h-3.5 text-[#F5822A]" /> Gmail Unread</p>
              <p className="text-2xl font-bold text-[#F4F6F8] mt-1">{data.gmailUnread}</p>
              <p className="text-[10px] text-[#9AA6B2] mt-0.5">{data.gmailConnected ? 'Connected' : 'Not Connected'}</p>
            </Link>
            <Link href="/inbox/team" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4">
              <p className="text-xs text-[#9AA6B2] flex items-center gap-1"><MessageSquare className="w-3.5 h-3.5 text-[#F5822A]" /> Team Unread</p>
              <p className="text-2xl font-bold text-[#F4F6F8] mt-1">{data.teamUnread}</p>
            </Link>
            <Link href="/inbox/clients" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4">
              <p className="text-xs text-[#9AA6B2] flex items-center gap-1"><Users className="w-3.5 h-3.5 text-[#F5822A]" /> Client Awaiting</p>
              <p className="text-2xl font-bold text-[#F5822A] mt-1">{data.clientAwaiting}</p>
            </Link>
            <Link href="/inbox/assigned" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4">
              <p className="text-xs text-[#9AA6B2]">Assigned to Me</p>
              <p className="text-2xl font-bold text-[#F4F6F8] mt-1">{data.assignedToMe}</p>
            </Link>
            <Link href="/notifications" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4">
              <p className="text-xs text-[#9AA6B2] flex items-center gap-1"><Bell className="w-3.5 h-3.5 text-[#F5822A]" /> Alerts</p>
              <p className="text-2xl font-bold text-[#F4F6F8] mt-1">{data.unreadNotifications}</p>
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['all', 'gmail', 'team', 'clients', 'assigned', 'unread', 'starred', 'archived'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium capitalize ${
                  filter === f
                    ? 'border-[#F5822A] bg-[#F5822A]/15 text-[#F4F6F8]'
                    : 'border-[#293442] bg-[#1D2733] text-[#9AA6B2]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {searchResults ? (
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F4F6F8]">Search Results for &ldquo;{query}&rdquo;</h2>
                <button onClick={() => setSearchResults(null)} className="text-xs text-[#F5822A]">Clear</button>
              </div>
              <p className="text-xs text-[#9AA6B2]">
                {searchResults.emails.length} emails · {searchResults.teamMessages.length} team messages ·{' '}
                {searchResults.clientConversations.length} client conversations
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {(filter === 'all' || filter === 'clients' || filter === 'assigned' || filter === 'starred' || filter === 'archived') && (
                <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#F4F6F8]">Client Conversations</h2>
                    <Link href="/inbox/clients" className="text-xs text-[#F5822A] hover:underline">Open Hub</Link>
                  </div>
                  <div className="space-y-2">
                    {data.clientConversations
                      .filter((c) => {
                        if (filter === 'assigned') return c.assignedToId === user.id;
                        if (filter === 'starred') return c.isStarred;
                        if (filter === 'archived') return c.status === 'Archived';
                        return c.status !== 'Archived';
                      })
                      .map((c) => (
                        <div key={c.id} className="rounded-lg bg-[#141B24] p-3 flex items-center justify-between">
                          <div>
                            <p className="text-xs font-mono text-[#F5822A]">{c.conversationCode} · {c.clientName}</p>
                            <p className="text-sm font-medium text-[#F4F6F8]">{c.subject}</p>
                          </div>
                          <StatusBadge status={toSemanticStatus(c.status)} label={c.status} />
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {(filter === 'all' || filter === 'team' || filter === 'unread') && (
                <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#F4F6F8]">Team Channels &amp; DMs</h2>
                    <Link href="/inbox/team" className="text-xs text-[#F5822A] hover:underline">Open Team Inbox</Link>
                  </div>
                  <div className="space-y-2">
                    {data.teamConversations
                      .filter((t) => filter !== 'unread' || t.unreadCount > 0)
                      .map((t) => (
                        <div key={t.id} className="rounded-lg bg-[#141B24] p-3 flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-[#F4F6F8]">{t.title}</p>
                            <p className="text-xs text-[#9AA6B2]">{t.lastMessagePreview || 'No messages yet'}</p>
                          </div>
                          {t.unreadCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#F5822A] text-[11px] font-semibold text-white">
                              {t.unreadCount}
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
