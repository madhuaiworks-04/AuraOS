'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ClientPaymentRecord } from '@/types/phase05';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { formatINR } from '@/lib/format/currency';

export default function ClientPaymentsPage() {
  const [payments, setPayments] = useState<ClientPaymentRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const loadPayments = useCallback(async () => {
    const res = await fetch('/api/payments', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (res.ok) setPayments(((await res.json()) as { payments: ClientPaymentRecord[] }).payments);
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  if (authRequired) return <AuthRequiredState />;

  const columns: ColumnDef<ClientPaymentRecord>[] = [
    { key: 'ref', header: 'Transaction Ref', render: (r) => <span className="font-mono text-xs font-semibold text-[var(--accent-highlight)]">{r.transactionReference}</span> },
    { key: 'invoice', header: 'Invoice #', render: (r) => <span className="text-xs font-medium">{r.invoiceNumber}</span> },
    { key: 'client', header: 'Client', render: (r) => <span className="text-xs">{r.clientName}</span> },
    { key: 'amount', header: 'Amount Received', render: (r) => <span className="text-xs font-bold">{formatINR(r.amountReceived)}</span> },
    { key: 'date', header: 'Date', render: (r) => <span className="text-xs text-[var(--text-muted)]">{r.paymentDate}</span> },
    { key: 'method', header: 'Method', render: (r) => <span className="text-xs">{r.paymentMethod}</span> },
    { key: 'reconciled', header: 'Status', render: (r) => <StatusBadge status={r.isReconciled ? 'success' : 'pending'} label={r.isReconciled ? 'Reconciled' : 'Recorded'} /> },
  ];

  return (
    <div className="space-y-5 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Client Payments</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Full and partial payment ledger with duplicate transaction reference protection.
        </p>
      </div>
      <DataTable data={payments} columns={columns} keyExtractor={(r) => r.id} emptyMessage="No payments recorded yet." />
    </div>
  );
}
