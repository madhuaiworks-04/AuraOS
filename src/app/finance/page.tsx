'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { formatINR } from '@/lib/format/currency';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import {
  BusinessExpenseRecord,
  FreelancerContractRecord,
  InvoiceRecord,
  PayrollRunRecord,
  RecurringExpenseRecord,
} from '@/types/phase05';

interface ReportsSummary {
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
    invoicedAmount: number;
    collectedRevenue: number;
    totalProjectCost: number;
    grossProfitCashBasis: number;
  }[];
}

export default function FinanceDashboardPage() {
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [expenses, setExpenses] = useState<BusinessExpenseRecord[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<PayrollRunRecord[]>([]);
  const [freelancers, setFreelancers] = useState<FreelancerContractRecord[]>([]);
  const [recurring, setRecurring] = useState<RecurringExpenseRecord[]>([]);
  const [dateRange, setDateRange] = useState<'this_month' | 'last_month' | 'this_quarter' | 'this_year'>('this_month');
  const [authRequired, setAuthRequired] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const loadFinance = useCallback(async () => {
    const [rRes, iRes, eRes, pRes, fRes, recRes] = await Promise.all([
      fetch('/api/finance/reports', { cache: 'no-store' }),
      fetch('/api/invoices', { cache: 'no-store' }),
      fetch('/api/expenses', { cache: 'no-store' }),
      fetch('/api/payroll', { cache: 'no-store' }),
      fetch('/api/freelancer-payments', { cache: 'no-store' }),
      fetch('/api/recurring-expenses', { cache: 'no-store' }),
    ]);

    if (rRes.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (rRes.status === 403) {
      setForbidden(true);
      return;
    }
    if (rRes.ok) setSummary(await rRes.json());
    if (iRes.ok) setInvoices(((await iRes.json()) as { invoices: InvoiceRecord[] }).invoices);
    if (eRes.ok) setExpenses(((await eRes.json()) as { expenses: BusinessExpenseRecord[] }).expenses);
    if (pRes.ok) setPayrollRuns(((await pRes.json()) as { payrollRuns: PayrollRunRecord[] }).payrollRuns);
    if (fRes.ok) setFreelancers(((await fRes.json()) as { contracts: FreelancerContractRecord[] }).contracts);
    if (recRes.ok) setRecurring(((await recRes.json()) as { recurringExpenses: RecurringExpenseRecord[] }).recurringExpenses);
  }, []);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  if (authRequired) return <AuthRequiredState />;
  if (forbidden) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center text-sm text-[var(--text-muted)]">
        Executive Finance Dashboard access is restricted to authorized administrators.
      </div>
    );
  }
  if (!summary) return <div className="h-64 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />;

  const overdueCount = invoices.filter((i) => i.status === 'Overdue').length;
  const payrollDue = payrollRuns.reduce((s, r) => s + Math.max(0, r.totalNetPayable - r.totalPaid), 0);
  const freelancerDue = freelancers.reduce((s, f) => s + Math.max(0, f.agreedAmount - f.amountPaid), 0);
  const recurringMonthly = recurring.reduce((s, r) => s + r.amount, 0);

  const kpis = [
    { label: 'Collected Revenue (Cash)', value: formatINR(summary.collectedRevenue), href: '/clients/payments' },
    { label: 'Invoiced Revenue', value: formatINR(summary.invoicedRevenue), href: '/finance/invoices' },
    { label: 'Total Expenses', value: formatINR(summary.totalExpenses), href: '/finance/expenses' },
    { label: 'Net Cash Profit', value: formatINR(summary.netCashProfit), href: '/finance/reports' },
    { label: 'Outstanding Client Payments', value: formatINR(summary.outstandingReceivables), href: '/finance/invoices' },
    { label: 'Overdue Invoices', value: String(overdueCount), href: '/finance/reminders' },
    { label: 'Employee Payroll Due', value: formatINR(payrollDue), href: '/people/payroll' },
    { label: 'Freelancer Payments Due', value: formatINR(freelancerDue), href: '/finance/freelancers' },
    { label: 'Recurring Commitments', value: formatINR(recurringMonthly), href: '/finance/recurring' },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Finance Dashboard</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Live INR (₹) ledger overview: collected cash, receivables, expenses, payroll, and profitability.
          </p>
        </div>

        <select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value as typeof dateRange)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="this_month">This Month</option>
          <option value="last_month">Last Month</option>
          <option value="this_quarter">This Quarter</option>
          <option value="this_year">This Year</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 transition-colors hover:border-[var(--accent-highlight)]"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs text-[var(--text-muted)]">{k.label}</p>
              <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-highlight)]" />
            </div>
            <p className="mt-3 text-2xl font-bold text-[var(--text-primary)]">{k.value}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">Project Profitability (Cash Basis)</h2>
            <Link href="/finance/cost-comparison" className="text-xs text-[var(--accent-highlight)] hover:underline">
              Full Breakdown
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {summary.projectProfitability.map((p) => (
              <div key={p.projectId} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5 text-xs">
                <div className="flex justify-between font-semibold text-[var(--text-primary)]">
                  <span>{p.projectCode} — {p.projectName}</span>
                  <span>{formatINR(p.grossProfitCashBasis)}</span>
                </div>
                <p className="mt-1 text-[var(--text-muted)]">
                  Collected: {formatINR(p.collectedRevenue)} · Invoiced: {formatINR(p.invoicedAmount)} · Cost: {formatINR(p.totalProjectCost)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-brand text-xl text-[var(--text-primary)]">Recent Expenses ({expenses.length})</h2>
            <Link href="/finance/expenses" className="text-xs text-[var(--accent-highlight)] hover:underline">
              View All
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {expenses.slice(0, 4).map((e) => (
              <div key={e.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{e.description}</p>
                  <p className="text-[var(--text-muted)]">{e.category} · {e.vendor}</p>
                </div>
                <span className="font-bold text-[var(--text-primary)]">{formatINR(e.amount)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
