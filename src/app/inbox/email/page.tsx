'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Mail, Link2Off, ExternalLink, Send, Loader2, X, ShieldAlert } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import type { EmailThreadRecord, GmailAccountRecord } from '@/types/phase07';

export default function GmailInboxPage() {
  const { isAuthenticatedSession } = useUser();
  const [configured, setConfigured] = useState(false);
  const [accounts, setAccounts] = useState<GmailAccountRecord[]>([]);
  const [threads, setThreads] = useState<EmailThreadRecord[]>([]);
  const [folder, setFolder] = useState<'inbox' | 'sent' | 'archive'>('inbox');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCompose, setShowCompose] = useState(false);

  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const loadGmail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, mRes] = await Promise.all([
        fetch('/api/inbox/gmail/connect'),
        fetch(`/api/inbox/gmail/messages?folder=${folder}`),
      ]);
      if (cRes.ok) {
        const cData = (await cRes.json()) as { configured: boolean; accounts: GmailAccountRecord[] };
        setConfigured(cData.configured);
        setAccounts(cData.accounts);
      }
      if (mRes.ok) {
        const mData = (await mRes.json()) as { threads: EmailThreadRecord[] };
        setThreads(mData.threads);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load Gmail status.');
    } finally {
      setLoading(false);
    }
  }, [folder]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadGmail();
  }, [isAuthenticatedSession, loadGmail]);

  async function handleConnect() {
    setError(null);
    const res = await fetch('/api/inbox/gmail/connect', { method: 'POST' });
    const d = (await res.json()) as { authUrl?: string; error?: string };
    if (!res.ok) {
      setError(d.error || 'Google OAuth is not configured.');
      return;
    }
    if (d.authUrl) window.location.href = d.authUrl;
  }

  async function handleDisconnect(accountId: string) {
    setError(null);
    const res = await fetch(`/api/inbox/gmail/connect?accountId=${encodeURIComponent(accountId)}`, {
      method: 'DELETE',
    });
    if (res.ok) await loadGmail();
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/inbox/gmail/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, body }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(d.error || 'Failed to send email.');
      return;
    }
    setShowCompose(false);
    setTo('');
    setSubject('');
    setBody('');
    await loadGmail();
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const connectedAcc = accounts.find((a) => a.status === 'Connected');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Mail className="w-6 h-6 text-[#F5822A]" />
            Gmail Integration
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Official Google OAuth 2.0 connection with encrypted server-side token storage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {connectedAcc ? (
            <>
              <button
                onClick={() => setShowCompose(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
              >
                <Send className="w-4 h-4" />
                Compose
              </button>
              <button
                onClick={() => void handleDisconnect(connectedAcc.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#293442] text-xs text-red-400 hover:bg-[#253140]"
              >
                <Link2Off className="w-4 h-4" />
                Disconnect
              </button>
            </>
          ) : (
            <button
              onClick={() => void handleConnect()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
            >
              <ExternalLink className="w-4 h-4" />
              Connect Gmail via Google OAuth
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Checking Gmail connection...
        </div>
      ) : !connectedAcc ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center space-y-2">
          <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="text-lg font-semibold text-[#F4F6F8]">Gmail Not Connected</h2>
          <p className="text-sm text-[#9AA6B2] max-w-lg mx-auto">
            {configured
              ? 'Click "Connect Gmail via Google OAuth" above to authorize your Google account.'
              : 'Google OAuth credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET) are not configured on the server. AuraOS never simulates Gmail delivery.'}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between rounded-xl border border-[#293442] bg-[#1D2733] p-4">
            <div className="text-sm text-[#F4F6F8]">
              Connected as <span className="font-semibold text-[#F5822A]">{connectedAcc.emailAddress}</span>
            </div>
            <StatusBadge status={toSemanticStatus('Approved')} label={connectedAcc.status} />
          </div>

          <div className="flex gap-2">
            {(['inbox', 'sent', 'archive'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFolder(f)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium capitalize ${
                  folder === f
                    ? 'border-[#F5822A] bg-[#F5822A]/15 text-[#F4F6F8]'
                    : 'border-[#293442] bg-[#1D2733] text-[#9AA6B2]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-[#293442] bg-[#1D2733] divide-y divide-[#293442]">
            {threads.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#F4F6F8]">{t.subject}</p>
                  <p className="text-xs text-[#9AA6B2]">{t.senderName || t.senderEmail} · {t.snippet}</p>
                </div>
                <span className="text-xs text-[#9AA6B2]">{t.lastMessageAt.slice(0, 10)}</span>
              </div>
            ))}
            {threads.length === 0 && (
              <div className="p-8 text-center text-sm text-[#9AA6B2]">No synced email threads in {folder}.</div>
            )}
          </div>
        </>
      )}

      {showCompose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleSend} className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Compose Email</h3>
              <button type="button" onClick={() => setShowCompose(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="email"
              required
              placeholder="Recipient email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            />
            <input
              required
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            />
            <textarea
              required
              rows={4}
              placeholder="Message body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCompose(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">Send</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
