'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { FileBarChart2, Download, Printer, Loader2, ShieldAlert } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';

interface FinancialSummary {
  invoicedRevenue: number;
  collectedRevenue: number;
  outstandingReceivables: number;
  totalExpenses: number;
  payrollPaid: number;
  freelancerPaid: number;
  netCashProfit: number;
  projectProfitability: {
    projectId: string;
    projectCode: string;
    projectName: string;
    clientName: string;
    agreedRevenue: number;
    invoicedAmount: number;
    collectedRevenue: number;
    totalProjectCost: number;
    grossProfitCashBasis: number;
    outstandingClientBalance: number;
  }[];
}

export default function FinancialReportsPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await fetch('/api/finance/reports');
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      if (!res.ok) throw new Error('Failed to generate financial report.');
      const data = (await res.json()) as FinancialSummary;
      setSummary(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadReport();
  }, [user, loadReport]);

  function exportCsv() {
    if (!summary) return;
    const header = [
      'Project Code',
      'Project Name',
      'Client',
      'Agreed Revenue (INR)',
      'Invoiced (INR)',
      'Collected Cash (INR)',
      'Total Cost (INR)',
      'Gross Profit Cash Basis (INR)',
      'Outstanding Balance (INR)',
    ].join(',');
    const lines = summary.projectProfitability.map((r) =>
      [
        r.projectCode,
        `"${r.projectName.replace(/"/g, '""')}"`,
        `"${r.clientName.replace(/"/g, '""')}"`,
        r.agreedRevenue,
        r.invoicedAmount,
        r.collectedRevenue,
        r.totalProjectCost,
        r.grossProfitCashBasis,
        r.outstandingClientBalance,
      ].join(',')
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auraos-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <FileBarChart2 className="w-6 h-6 text-[#F5822A]" />
            Financial Reports &amp; P&amp;L Summary
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Cash-basis Profit &amp; Loss, receivables, payroll disbursements, and CSV export.
          </p>
        </div>
        {summary && (
          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#293442] bg-[#1D2733] hover:bg-[#253140] text-sm text-[#F4F6F8]"
            >
              <Download className="w-4 h-4 text-[#F5822A]" />
              Export CSV
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-sm font-medium text-white"
            >
              <Printer className="w-4 h-4" />
              Print Report
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {forbidden ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-[#F4F6F8]">Administrator Access Required</h2>
          <p className="text-sm text-[#9AA6B2] mt-2">
            Financial P&amp;L reports are restricted to authorized Finance &amp; Super Admin roles.
          </p>
        </div>
      ) : loading || !summary ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Generating financial reports...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
              <p className="text-xs text-[#9AA6B2]">Invoiced Revenue</p>
              <p className="text-xl font-bold text-[#F4F6F8] mt-1">{formatINR(summary.invoicedRevenue)}</p>
            </div>
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
              <p className="text-xs text-[#9AA6B2]">Cash Collected</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">{formatINR(summary.collectedRevenue)}</p>
            </div>
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
              <p className="text-xs text-[#9AA6B2]">Outstanding Receivables</p>
              <p className="text-xl font-bold text-[#F5822A] mt-1">{formatINR(summary.outstandingReceivables)}</p>
            </div>
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
              <p className="text-xs text-[#9AA6B2]">Net Cash Profit</p>
              <p
                className={`text-xl font-bold mt-1 ${
                  summary.netCashProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatINR(summary.netCashProfit)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#F4F6F8]">Cash Flow &amp; P&amp;L Breakdown</h2>
            <div className="divide-y divide-[#293442] text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-[#9AA6B2]">Cash Collected from Clients</span>
                <span className="font-medium text-emerald-400">+{formatINR(summary.collectedRevenue)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#9AA6B2]">Approved &amp; Paid Business Expenses</span>
                <span className="font-medium text-red-400">-{formatINR(summary.totalExpenses)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#9AA6B2]">Employee Payroll Paid</span>
                <span className="font-medium text-red-400">-{formatINR(summary.payrollPaid)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[#9AA6B2]">Freelancer Payouts</span>
                <span className="font-medium text-red-400">-{formatINR(summary.freelancerPaid)}</span>
              </div>
              <div className="pt-3 flex justify-between text-base font-bold">
                <span className="text-[#F4F6F8]">Net Cash Position</span>
                <span className={summary.netCashProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                  {formatINR(summary.netCashProfit)}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
