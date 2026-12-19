'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Check, Clock } from 'lucide-react';
import { InvoiceRecord, PaymentReminderItem } from '@/types/phase05';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { formatINR } from '@/lib/format/currency';

export default function PaymentRemindersPage() {
  const [reminders, setReminders] = useState<PaymentReminderItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const [invoiceId, setInvoiceId] = useState('');
  const [scheduleStage, setScheduleStage] = useState('3 days overdue');
  const [channel, setChannel] = useState<'In-App' | 'Email' | 'WhatsApp'>('In-App');

  const loadData = useCallback(async () => {
    const [rRes, iRes] = await Promise.all([
      fetch('/api/reminders', { cache: 'no-store' }),
      fetch('/api/invoices', { cache: 'no-store' }),
    ]);
    if (rRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (rRes.ok) setReminders(((await rRes.json()) as { reminders: PaymentReminderItem[] }).reminders);
    if (iRes.ok) {
      const invs = ((await iRes.json()) as { invoices: InvoiceRecord[] }).invoices.filter((i) => i.balanceDue > 0);
      setInvoices(invs);
      if (invs.length > 0 && !invoiceId) setInvoiceId(invs[0].id);
    }
  }, [invoiceId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceId) return;
    await fetch('/api/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoiceId,
        scheduleStage,
        scheduledDate: new Date().toISOString().slice(0, 10),
        channel,
      }),
    });
    loadData();
  };

  const handleStatus = async (id: string, deliveryStatus: 'Snoozed' | 'Resolved') => {
    await fetch('/api/reminders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, deliveryStatus }),
    });
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Payment Reminder Center</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Follow-up schedules, snooze/resolve controls, and honest channel delivery status.
        </p>
      </div>

      {invoices.length > 0 && (
        <form onSubmit={handleSchedule} className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
            {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} — {i.clientName} ({formatINR(i.balanceDue)})</option>)}
          </select>
          <select value={scheduleStage} onChange={(e) => setScheduleStage(e.target.value)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
            <option>7 days before due date</option>
            <option>3 days before due date</option>
            <option>On due date</option>
            <option>1 day overdue</option>
            <option>3 days overdue</option>
            <option>7 days overdue</option>
          </select>
          <select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
            <option value="In-App">In-App</option>
            <option value="Email">Email</option>
            <option value="WhatsApp">WhatsApp</option>
          </select>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white" style={{ backgroundColor: 'var(--accent-primary)' }}>
            <BellRing className="h-3.5 w-3.5" />
            Schedule Reminder
          </button>
        </form>
      )}

      <div className="space-y-3">
        {reminders.map((r) => (
          <div key={r.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{r.invoiceNumber} — {r.clientName}</span>
                <StatusBadge status={r.deliveryStatus === 'Resolved' ? 'success' : r.deliveryStatus === 'Provider Not Configured' ? 'overdue' : 'pending'} label={r.deliveryStatus} />
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {r.scheduleStage} · Channel: {r.channel} · Scheduled: {r.scheduledDate} · Balance: {formatINR(r.balanceDue)}
              </p>
            </div>
            {r.deliveryStatus !== 'Resolved' && (
              <div className="flex gap-2">
                <button type="button" onClick={() => handleStatus(r.id, 'Snoozed')} className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5" /> Snooze
                </button>
                <button type="button" onClick={() => handleStatus(r.id, 'Resolved')} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs text-white" style={{ backgroundColor: 'var(--status-success)' }}>
                  <Check className="h-3.5 w-3.5" /> Resolve
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
