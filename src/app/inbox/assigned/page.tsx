'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { UserCheck, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type { ClientConversationRecord } from '@/types/phase07';

export default function AssignedInboxPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<ClientConversationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAssigned = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/inbox/clients');
      if (res.ok) {
        const d = (await res.json()) as { conversations: ClientConversationRecord[] };
        setItems(d.conversations.filter((c) => c.assignedToId === user.id));
      }
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadAssigned();
  }, [isAuthenticatedSession, loadAssigned]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <UserCheck className="w-6 h-6 text-[#F5822A]" />
          Assigned to Me
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Client conversations and follow-ups currently assigned to {user.name}.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading assigned conversations...
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <Link
              key={c.id}
              href="/inbox/clients"
              className="block rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-[#F5822A]">{c.conversationCode} · {c.clientName}</span>
                <StatusBadge status={toSemanticStatus(c.status)} label={c.status} />
              </div>
              <p className="text-base font-semibold text-[#F4F6F8] mt-1">{c.subject}</p>
              <p className="text-xs text-[#9AA6B2] mt-0.5">
                Priority: {c.priority} · Follow-up: {c.followUpDate || 'Not scheduled'}
              </p>
            </Link>
          ))}
          {items.length === 0 && (
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
              No conversations are currently assigned to you.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
