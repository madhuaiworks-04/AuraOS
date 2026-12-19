'use client';

import React, { useEffect, useState } from 'react';
import { FileBarChart, Download, Printer, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { ClientProfitabilityItem, FinancialDashboardKpis } from '@/types/phase08';

export default function IntelligenceReportsPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [kpis, setKpis] = useState<FinancialDashboardKpis | null>(null);
  const [clients, setClients] = useState<ClientProfitabilityItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isAdmin = isAdminOrSuper(user.role);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    Promise.all([
      fetch('/api/finance/intelligence').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/finance/intelligence/clients').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([dash, cli]) => {
        if (dash?.kpis) setKpis(dash.kpis);
        if (cli?.clients) setClients(cli.clients);
      })
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  function exportCsv() {
    if (!isAdmin || clients.length === 0) return;
    const header = 'Client,Net Invoiced Excl GST (INR),Collected (INR),Direct Cash Cost (INR),Allocated Cost (INR),Cash Contribution (INR),Cash Margin %\n';
    const rows = clients
      .map(
        (c) =>
          `"${c.clientName.replace(/"/g, '""')}",${c.netInvoicedRevenueExclGst},${c.collectedRevenue},${c.totalDirectCashCost},${c.totalAllocatedCost ?? ''},${c.cashContribution ?? ''},${c.cashMarginPct ?? ''}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auraos-intelligence-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <FileBarChart className="w-6 h-6 text-[#F5822A]" />
            Financial Intelligence Reports
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            INR-formatted executive P&amp;L, client contribution, and cash-flow summaries.
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2 print:hidden">
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#293442] bg-[#1D2733] text-xs font-medium text-[#F4F6F8]"
            >
              <Download className="w-4 h-4 text-[#F5822A]" /> Export CSV
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5822A] text-xs font-medium text-white"
            >
              <Printer className="w-4 h-4" /> Print / PDF
            </button>
          </div>
        )}
      </div>

      {loading || !kpis ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Generating reports...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-2 text-sm">
          <div className="flex justify-between py-2 border-b border-[#293442]">
            <span className="text-[#9AA6B2]">Gross Invoiced ({kpis.periodLabel})</span>
            <span className="tabular-nums font-semibold text-[#F4F6F8]">{formatINR(kpis.grossInvoicedAmount)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#293442]">
            <span className="text-[#9AA6B2]">Net Invoiced Revenue (excl. GST)</span>
            <span className="tabular-nums font-semibold text-[#F4F6F8]">{formatINR(kpis.netInvoicedRevenueExclGst)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#293442]">
            <span className="text-[#9AA6B2]">GST Charged (Invoiced)</span>
            <span className="tabular-nums font-semibold text-[#9AA6B2]">{formatINR(kpis.gstChargedInvoiced)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#293442]">
            <span className="text-[#9AA6B2]">Gross Collected Payments ({kpis.periodLabel})</span>
            <span className="tabular-nums font-semibold text-emerald-400">{formatINR(kpis.collectedRevenue)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#293442]">
            <span className="text-[#9AA6B2]">Net Collected Revenue (excl. GST)</span>
            <span className="tabular-nums font-semibold text-emerald-400">
              {kpis.netCollectedRevenueExclGst !== null ? formatINR(kpis.netCollectedRevenueExclGst) : 'Not Available'}
            </span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#293442]">
            <span className="text-[#9AA6B2]">GST Component of Collected Payments</span>
            <span className="tabular-nums font-semibold text-[#9AA6B2]">
              {kpis.gstComponentOfCollected !== null ? formatINR(kpis.gstComponentOfCollected) : 'Not Available'}
            </span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#293442]">
            <span className="text-[#9AA6B2]">Paid Cash Outflows</span>
            <span className="tabular-nums font-semibold text-red-400">{formatINR(kpis.monthlyCashOutflow)}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="font-semibold text-[#F4F6F8]">Net Operating Cash Surplus (Cash Basis)</span>
            <span className="tabular-nums font-bold text-[#F5822A]">{formatINR(kpis.netOperatingCashSurplus)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
