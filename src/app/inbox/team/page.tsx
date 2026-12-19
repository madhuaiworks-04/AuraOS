'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { MessageSquare, Plus, Send, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import type { TeamConversationRecord, TeamConversationType, TeamMessageRecord } from '@/types/phase07';

export default function TeamInboxPage() {
  const { isAuthenticatedSession } = useUser();
  const [conversations, setConversations] = useState<TeamConversationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [messages, setMessages] = useState<TeamMessageRecord[]>([]);
  const [replyBody, setReplyBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [title, setTitle] = useState('');
  const [convType, setConvType] = useState<TeamConversationType>('channel');

  const loadConversations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/inbox/team');
      if (!res.ok) throw new Error('Failed to load team conversations.');
      const d = (await res.json()) as { conversations: TeamConversationRecord[] };
      setConversations(d.conversations);
      if (d.conversations.length > 0) {
        setSelectedId((prev) => prev || d.conversations[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load conversations.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (cid: string) => {
    if (!cid) return;
    const res = await fetch(`/api/inbox/team/${cid}/messages`);
    if (res.ok) {
      const d = (await res.json()) as { messages: TeamMessageRecord[] };
      setMessages(d.messages);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadConversations();
  }, [isAuthenticatedSession, loadConversations]);

  useEffect(() => {
    if (selectedId) void loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyBody.trim()) return;
    const res = await fetch(`/api/inbox/team/${selectedId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: replyBody }),
    });
    if (res.ok) {
      setReplyBody('');
      await loadMessages(selectedId);
      await loadConversations();
    }
  }

  async function handleCreateConv(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/inbox/team', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationType: convType, title, participantIds: [] }),
    });
    if (res.ok) {
      const d = (await res.json()) as { conversation: TeamConversationRecord };
      setShowModal(false);
      setTitle('');
      setSelectedId(d.conversation.id);
      await loadConversations();
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-[#F5822A]" />
            Team Inbox
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Internal channels, group threads, and direct team messaging.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          New Channel / Chat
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
          Loading team inbox...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[420px]">
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] divide-y divide-[#293442]">
            {conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left p-4 transition-colors ${
                  selectedId === c.id ? 'bg-[#253140]' : 'hover:bg-[#253140]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#F4F6F8]">{c.title}</span>
                  <span className="text-[10px] uppercase text-[#F5822A]">{c.conversationType}</span>
                </div>
                <p className="text-xs text-[#9AA6B2] truncate mt-1">
                  {c.lastMessagePreview || 'No messages yet'}
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 rounded-xl border border-[#293442] bg-[#1D2733] flex flex-col justify-between p-4">
            <div className="space-y-3 overflow-y-auto max-h-[340px] pr-1">
              {messages.map((m) => (
                <div key={m.id} className="rounded-lg bg-[#141B24] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#F5822A]">{m.senderName}</span>
                    <span className="text-[#9AA6B2]">{new Date(m.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-sm text-[#F4F6F8] mt-1">{m.body}</p>
                </div>
              ))}
              {messages.length === 0 && (
                <p className="text-sm text-[#9AA6B2] text-center py-8">No messages in this conversation.</p>
              )}
            </div>

            <form onSubmit={handleSendReply} className="flex gap-2 pt-3 border-t border-[#293442] mt-3">
              <input
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleCreateConv} className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">New Team Conversation</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <select
              value={convType}
              onChange={(e) => setConvType(e.target.value as TeamConversationType)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            >
              <option value="channel">Channel</option>
              <option value="group">Group</option>
              <option value="direct">Direct Message</option>
            </select>
            <input
              required
              placeholder="Channel or conversation title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">Create</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
