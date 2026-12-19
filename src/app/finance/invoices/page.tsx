'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Plus, Printer, X } from 'lucide-react';
import { ClientRecord, CrmProjectRecord } from '@/types/phase03';
import { InvoiceRecord, InvoiceStatus } from '@/types/phase05';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { formatINR } from '@/lib/format/currency';
import { SemanticStatus } from '@/lib/theme/tokens';

function invSemantic(status: InvoiceStatus): SemanticStatus {
  if (status === 'Paid') return 'success';
  if (status === 'Overdue' || status === 'Disputed' || status === 'Cancelled') return 'overdue';
  if (status === 'Partially Paid' || status === 'Due Soon') return 'pending';
  return 'info';
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Create Invoice Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [dueDate, setDueDate] = useState('2027-01-15');
  const [desc, setDesc] = useState('Agency Retainer Services');
  const [qty, setQty] = useState(1);
  const [unitPrice, setUnitPrice] = useState(100000);
  const [gstRate, setGstRate] = useState(18);

  // Record Payment Modal
  const [payInvoice, setPayInvoice] = useState<InvoiceRecord | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payRef, setPayRef] = useState('');

  const loadData = useCallback(async () => {
    const [iRes, cRes, pRes] = await Promise.all([
      fetch('/api/invoices', { cache: 'no-store' }),
      fetch('/api/clients', { cache: 'no-store' }),
      fetch('/api/projects', { cache: 'no-store' }),
    ]);
    if (iRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (iRes.ok) setInvoices(((await iRes.json()) as { invoices: InvoiceRecord[] }).invoices);
    if (cRes.ok) {
      const cls = ((await cRes.json()) as { clients: ClientRecord[] }).clients;
      setClients(cls);
      if (cls.length > 0 && !clientId) setClientId(cls[0].id);
    }
    if (pRes.ok) setProjects(((await pRes.json()) as { projects: CrmProjectRecord[] }).projects);
  }, [clientId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId,
        projectId: projectId || null,
        dueDate,
        items: [{ description: desc, quantity: qty, unitPrice, gstRate }],
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Failed to create invoice.');
      return;
    }
    setCreateOpen(false);
    loadData();
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;
    setErrorMsg('');
    const res = await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoiceId: payInvoice.id,
        amountReceived: payAmount,
        transactionReference: payRef,
        paymentMethod: 'Bank Transfer (NEFT/RTGS)',
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Payment recording failed.');
      return;
    }
    setPayInvoice(null);
    setPayRef('');
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  const columns: ColumnDef<InvoiceRecord>[] = [
    {
      key: 'number',
      header: 'Invoice #',
      render: (r) => <span className="font-semibold text-[var(--accent-highlight)]">{r.invoiceNumber}</span>,
    },
    {
      key: 'client',
      header: 'Client / Project',
      render: (r) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">{r.clientName}</p>
          <p className="text-xs text-[var(--text-muted)]">{r.projectName || 'General'}</p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total (INR)',
      render: (r) => <span className="text-xs font-semibold">{formatINR(r.totalAmount)}</span>,
    },
    {
      key: 'balance',
      header: 'Balance Due',
      render: (r) => <span className="text-xs font-bold">{formatINR(r.balanceDue)}</span>,
    },
    {
      key: 'due',
      header: 'Due Date',
      render: (r) => <span className="text-xs text-[var(--text-muted)]">{r.dueDate}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={invSemantic(r.status)} label={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) =>
        r.balanceDue > 0 && r.status !== 'Cancelled' ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPayInvoice(r);
              setPayAmount(r.balanceDue);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-highlight)] hover:bg-[var(--bg-hover)]"
          >
            <CreditCard className="h-3 w-3" />
            Record Payment
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Client Invoices</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            INR (₹) GST invoicing, partial payments, and live balance reconciliation.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print View
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Create Invoice
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          className="rounded-xl border px-4 py-3 text-xs"
          style={{
            borderColor: 'var(--status-overdue-border)',
            backgroundColor: 'var(--status-overdue-bg)',
            color: 'var(--status-overdue)',
          }}
        >
          {errorMsg}
        </div>
      )}

      <DataTable data={invoices} columns={columns} keyExtractor={(r) => r.id} />

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4" onClick={() => setCreateOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-brand text-2xl text-[var(--text-primary)]">Create GST Invoice (₹)</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 text-[var(--text-muted)]"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
                {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
                <option value="">No Linked Project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]" />
              <input required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Line Item Description" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]" />
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} placeholder="Qty" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
                <input type="number" min={0} value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} placeholder="Unit Price ₹" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
                <input type="number" min={0} max={28} value={gstRate} onChange={(e) => setGstRate(Number(e.target.value))} placeholder="GST %" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs">Cancel</button>
                <button type="submit" className="rounded-lg px-4 py-2 text-xs font-medium text-white" style={{ backgroundColor: 'var(--accent-primary)' }}>Issue Invoice</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {payInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4" onClick={() => setPayInvoice(null)}>
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-brand text-2xl text-[var(--text-primary)]">Record Payment ({payInvoice.invoiceNumber})</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Balance Due: {formatINR(payInvoice.balanceDue)}</p>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3">
              <input type="number" min={1} max={payInvoice.balanceDue} step="0.01" required value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]" />
              <input required value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Unique Transaction Reference (UTR / UPI Ref) *" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayInvoice(null)} className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs">Cancel</button>
                <button type="submit" className="rounded-lg px-4 py-2 text-xs font-medium text-white" style={{ backgroundColor: 'var(--accent-primary)' }}>Record Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
