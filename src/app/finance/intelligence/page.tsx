'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { TrendingUp, Loader2, ShieldAlert, ArrowUpRight } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';
import type { FinancialDashboardKpis, PeriodPreset } from '@/types/phase08';

export default function FinancialIntelligenceDashboardPage() {
  const { isAuthenticatedSession } = useUser();
  const [preset, setPreset] = useState<PeriodPreset>('this_month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [kpis, setKpis] = useState<FinancialDashboardKpis | null>(null);
  const [canViewPayroll, setCanViewPayroll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    try {
      const qs = new URLSearchParams({ preset });
      if (preset === 'custom' && customStart && customEnd) {
        qs.set('start', customStart);
        qs.set('end', customEnd);
      }
      const res = await fetch(`/api/finance/intelligence?${qs.toString()}`);
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      if (res.ok) {
        const d = (await res.json()) as { kpis: FinancialDashboardKpis; canViewPayroll: boolean };
        setKpis(d.kpis);
        setCanViewPayroll(d.canViewPayroll);
      }
    } finally {
      setLoading(false);
    }
  }, [preset, customStart, customEnd]);

  useEffect(() => {
    if (isAuthenticatedSession) void loadData();
  }, [isAuthenticatedSession, loadData]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-[#F5822A]" />
            Financial Intelligence
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Know where every rupee comes from, where every rupee goes, and how much Aura Built actually earns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['today', 'Today'],
              ['this_week', 'This Week'],
              ['this_month', 'This Month'],
              ['last_month', 'Last Month'],
              ['this_quarter', 'This Quarter'],
              ['this_year', 'This Year'],
              ['custom', 'Custom'],
            ] as [PeriodPreset, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPreset(id)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                preset === id
                  ? 'border-[#F5822A] bg-[#F5822A]/15 text-[#F4F6F8]'
                  : 'border-[#293442] bg-[#1D2733] text-[#9AA6B2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-1.5 text-xs text-[#F4F6F8]"
          />
          <span className="text-xs text-[#9AA6B2]">to</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-1.5 text-xs text-[#F4F6F8]"
          />
        </div>
      )}

      {forbidden ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-[#F4F6F8]">Access Restricted</h2>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Organization-wide financial intelligence is restricted to authorized managers and administrators.
          </p>
        </div>
      ) : loading || !kpis ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Computing financial intelligence...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Collected Revenue (Gross Cash)',
                value: formatINR(kpis.collectedRevenue),
                sub:
                  kpis.netCollectedRevenueExclGst !== null
                    ? `Excl. GST: ${formatINR(kpis.netCollectedRevenueExclGst)} · GST: ${formatINR(kpis.gstComponentOfCollected ?? 0)}`
                    : 'Excl. GST: Not Available (incomplete invoice link)',
                href: '/finance/intelligence/revenue',
              },
              {
                label: 'Invoiced Revenue (Excl. GST)',
                value: formatINR(kpis.netInvoicedRevenueExclGst),
                sub: `Gross: ${formatINR(kpis.grossInvoicedAmount)} · GST: ${formatINR(kpis.gstChargedInvoiced)}`,
                href: '/finance/intelligence/revenue',
              },
              { label: 'Paid Operating Expenses', value: formatINR(kpis.totalExpensesPaid), sub: `Approved Unpaid: ${formatINR(kpis.totalExpensesApprovedUnpaid)}`, href: '/finance/intelligence/expenses' },
              { label: 'Gross Profit (Cash Basis)', value: formatINR(kpis.grossProfitCashBasis), sub: 'Collected - Paid Direct Costs', href: '/finance/intelligence/projects' },
              { label: 'Net Operating Cash Surplus', value: formatINR(kpis.netOperatingCashSurplus), sub: kpis.profitMarginPct !== null ? `Cash Surplus Margin: ${kpis.profitMarginPct}%` : 'Margin: Not Available', href: '/finance/intelligence/reports' },
              { label: 'Outstanding Receivables', value: formatINR(kpis.outstandingReceivables), sub: 'Valid unpaid invoice balances', href: '/finance/invoices' },
              { label: 'Total Payroll Paid', value: canViewPayroll ? formatINR(kpis.payrollPaid) : 'Restricted', sub: canViewPayroll ? `Committed: ${formatINR(kpis.payrollCommitted)}` : 'Admin/Super Admin only', href: '/finance/intelligence/workforce-costs' },
              { label: 'Freelancer Costs Paid', value: formatINR(kpis.freelancerPaid), sub: `Committed: ${formatINR(kpis.freelancerCommitted)}`, href: '/finance/freelancers' },
              { label: 'Available Cash Position', value: kpis.availableCashPosition !== null ? formatINR(kpis.availableCashPosition) : 'Not Available', sub: kpis.availableCashNote, href: '/finance/intelligence/forecast' },
            ].map((card) => (
              <Link
                key={card.label}
                href={card.href}
                className="group rounded-xl border border-[#293442] bg-[#1D2733] hover:bg-[#253140] p-4 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#9AA6B2]">{card.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#9AA6B2] group-hover:text-[#F5822A]" />
                </div>
                <p className="tabular-nums text-xl font-bold text-[#F4F6F8] mt-1.5">{card.value}</p>
                <p className="text-[11px] text-[#9AA6B2] mt-1">{card.sub}</p>
              </Link>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link href="/finance/intelligence/cost-optimizer" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:border-[#F5822A] p-5">
              <p className="text-xs font-semibold uppercase text-[#F5822A]">AI Cost-Cutting Engine</p>
              <p className="text-sm text-[#F4F6F8] mt-1">Review evidence-backed savings &amp; budget overruns →</p>
            </Link>
            <Link href="/finance/intelligence/ai-cfo" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:border-[#F5822A] p-5">
              <p className="text-xs font-semibold uppercase text-[#F5822A]">AI Business CFO</p>
              <p className="text-sm text-[#F4F6F8] mt-1">Ask grounded questions about profit, collections &amp; burn →</p>
            </Link>
            <Link href="/finance/intelligence/clients" className="rounded-xl border border-[#293442] bg-[#1D2733] hover:border-[#F5822A] p-5">
              <p className="text-xs font-semibold uppercase text-[#F5822A]">Client Profitability</p>
              <p className="text-sm text-[#F4F6F8] mt-1">Analyze contribution margins &amp; servicing costs →</p>
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
