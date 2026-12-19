'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Users, Plus, Lock, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type {
  ClientConversationRecord,
  ClientConversationStatus,
  ConversationAssignmentRecord,
  ConversationPriority,
  InternalNoteRecord,
} from '@/types/phase07';

export default function ClientCommunicationHubPage() {
  const { isAuthenticatedSession } = useUser();
  const [conversations, setConversations] = useState<ClientConversationRecord[]>([]);
  const [clients, setClients] = useState<{ id: string; companyName: string }[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [notes, setNotes] = useState<InternalNoteRecord[]>([]);
  const [assignments, setAssignments] = useState<ConversationAssignmentRecord[]>([]);
  const [noteBody, setNoteBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [clientId, setClientId] = useState('');
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<ConversationPriority>('Medium');

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, cliRes] = await Promise.all([fetch('/api/inbox/clients'), fetch('/api/clients')]);
      if (cRes.ok) {
        const d = (await cRes.json()) as { conversations: ClientConversationRecord[] };
        setConversations(d.conversations);
        if (d.conversations.length > 0) setSelectedId((p) => p || d.conversations[0].id);
      }
      if (cliRes.ok) {
        const cliData = (await cliRes.json()) as { clients: { id: string; companyName: string }[] };
        setClients(cliData.clients);
        if (cliData.clients.length > 0 && !clientId) setClientId(cliData.clients[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  const loadDetails = useCallback(async (id: string) => {
    if (!id) return;
    const res = await fetch(`/api/inbox/clients/${id}`);
    if (res.ok) {
      const d = (await res.json()) as {
        internalNotes: InternalNoteRecord[];
        assignments: ConversationAssignmentRecord[];
      };
      setNotes(d.internalNotes);
      setAssignments(d.assignments);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadList();
  }, [isAuthenticatedSession, loadList]);

  useEffect(() => {
    if (selectedId) void loadDetails(selectedId);
  }, [selectedId, loadDetails]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/inbox/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, subject, priority }),
    });
    if (res.ok) {
      const d = (await res.json()) as { conversation: ClientConversationRecord };
      setShowModal(false);
      setSubject('');
      setSelectedId(d.conversation.id);
      await loadList();
    }
  }

  async function updateStatus(status: ClientConversationStatus) {
    if (!selectedId) return;
    const res = await fetch(`/api/inbox/clients/${selectedId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadList();
      await loadDetails(selectedId);
    }
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !noteBody.trim()) return;
    const res = await fetch(`/api/inbox/clients/${selectedId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noteBody }),
    });
    if (res.ok) {
      setNoteBody('');
      await loadDetails(selectedId);
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const selected = conversations.find((c) => c.id === selectedId);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Users className="w-6 h-6 text-[#F5822A]" />
            Client Communication Hub
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Client threads linked to CRM records, status tracking, and staff-only internal notes.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          New Client Thread
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading client conversations...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] divide-y divide-[#293442]">
            {conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left p-4 ${
                  selectedId === c.id ? 'bg-[#253140]' : 'hover:bg-[#253140]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#F5822A]">{c.conversationCode}</span>
                  <StatusBadge status={toSemanticStatus(c.status)} label={c.status} />
                </div>
                <p className="text-sm font-semibold text-[#F4F6F8] mt-1">{c.subject}</p>
                <p className="text-xs text-[#9AA6B2] mt-0.5">{c.clientName} · Owner: {c.assignedToName || 'Unassigned'}</p>
              </button>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-2 rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#293442] pb-4">
                <div>
                  <span className="text-xs font-mono text-[#F5822A]">{selected.conversationCode} · {selected.clientName}</span>
                  <h2 className="text-lg font-semibold text-[#F4F6F8] mt-0.5">{selected.subject}</h2>
                </div>
                <select
                  value={selected.status}
                  onChange={(e) => void updateStatus(e.target.value as ClientConversationStatus)}
                  className="rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-1.5 text-xs text-[#F4F6F8]"
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Waiting for Client">Waiting for Client</option>
                  <option value="Waiting for Team">Waiting for Team</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase text-amber-400 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Internal-Only Staff Notes (Never Exposed to Clients)
                </h3>
                <form onSubmit={addNote} className="flex gap-2">
                  <input
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Add internal team note..."
                    className="flex-1 rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-xs text-[#F4F6F8]"
                  />
                  <button type="submit" className="px-3 py-2 rounded-lg bg-[#F5822A] text-xs font-medium text-white">
                    Add Note
                  </button>
                </form>
                <div className="space-y-2">
                  {notes.map((n) => (
                    <div key={n.id} className="rounded-lg bg-[#141B24] p-3 text-xs">
                      <span className="font-semibold text-[#F5822A]">{n.authorName}:</span>{' '}
                      <span className="text-[#F4F6F8]">{n.noteBody}</span>
                    </div>
                  ))}
                </div>
              </div>

              {assignments.length > 0 && (
                <div className="space-y-2 border-t border-[#293442] pt-4">
                  <h3 className="text-xs font-semibold uppercase text-[#9AA6B2]">Assignment &amp; Status History</h3>
                  {assignments.map((a) => (
                    <div key={a.id} className="text-xs text-[#9AA6B2]">
                      {a.assignedByName} → {a.previousStatus} to <span className="text-[#F4F6F8]">{a.newStatus}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">New Client Conversation</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]"><X className="w-5 h-5" /></button>
            </div>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            >
              {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
            </select>
            <input
              required
              placeholder="Conversation subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as ConversationPriority)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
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
