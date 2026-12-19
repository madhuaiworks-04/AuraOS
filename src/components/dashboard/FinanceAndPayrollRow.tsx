'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Lock, ShieldCheck } from 'lucide-react';
import { PaymentReminderRecord, PayrollSummary, WidgetStatus } from '@/types/aura';
import { useUser } from '@/lib/auth/UserContext';
import { WidgetStateWrapper } from '@/components/ui/WidgetStateWrapper';

export interface DashboardFinanceSummary {
  outstandingPaymentsFormatted: string | null;
  receivedThisMonthFormatted: string | null;
  overdueInvoicesCount: number | null;
  dueThisWeekFormatted: string | null;
  upcomingExpensesFormatted: string | null;
  isLive: boolean;
}

interface FinanceAndPayrollRowProps {
  reminders: PaymentReminderRecord[];
  payroll: PayrollSummary;
  financeSummary?: DashboardFinanceSummary;
  status: WidgetStatus;
  onRetry?: () => void;
}

export function FinanceAndPayrollRow({
  reminders,
  payroll,
  financeSummary,
  status,
  onRetry,
}: FinanceAndPayrollRowProps) {
  const { user } = useUser();

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Section F: Financial Overview */}
      <section
        aria-label="Financial Overview"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Financial Overview
          </h2>
          <Link
            href="/finance"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
          >
            Finance Hub
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4">
          <WidgetStateWrapper status={status} onRetry={onRetry}>
            <dl className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)]">
              {[
                {
                  label: 'Client Outstanding Payments',
                  value: financeSummary?.outstandingPaymentsFormatted ?? '—',
                },
                {
                  label: 'Payments Received This Month',
                  value: financeSummary?.receivedThisMonthFormatted ?? '—',
                },
                {
                  label: 'Overdue Invoices',
                  value:
                    financeSummary?.overdueInvoicesCount !== null &&
                    financeSummary?.overdueInvoicesCount !== undefined
                      ? String(financeSummary.overdueInvoicesCount)
                      : '—',
                },
                {
                  label: 'Payments Due This Week',
                  value: financeSummary?.dueThisWeekFormatted ?? '—',
                },
                {
                  label: 'Approved Unpaid Expenses',
                  value: financeSummary?.upcomingExpensesFormatted ?? '—',
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                >
                  <dt className="text-[var(--text-muted)]">{row.label}</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
              {financeSummary?.isLive
                ? 'Live INR figures computed from Supabase invoices, payments, and expenses.'
                : 'Awaiting live accounting API connection. No simulated financial transactions are displayed.'}
            </p>
          </WidgetStateWrapper>
        </div>
      </section>

      {/* Section G: Payment Reminders */}
      <section
        aria-label="Payment Reminders"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Payment Reminders
          </h2>
          <Link
            href="/finance/reminders"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
          >
            View All
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4">
          <WidgetStateWrapper
            status={status === 'success' && reminders.length === 0 ? 'empty' : status}
            emptyTitle="No active payment reminders"
            emptyDescription="Client balances, upcoming due dates, overdue invoices, and follow-up schedules will appear once invoicing APIs are connected."
            emptyAction={
              <Link
                href="/finance/invoices"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                Open Invoices
              </Link>
            }
            onRetry={onRetry}
          >
            <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)]">
              {reminders.slice(0, 5).map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--text-primary)]">
                      {r.clientName}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Due {r.dueDate}
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums font-semibold text-[var(--accent-highlight)]">
                    {r.amountFormatted}
                  </span>
                </li>
              ))}
            </ul>
          </WidgetStateWrapper>
        </div>
      </section>

      {/* Section H: Employee Payroll Overview */}
      <section
        aria-label="Employee Payroll Overview"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-brand text-xl text-[var(--text-primary)]">
            Employee Payroll
          </h2>
          {user.canViewConfidentialPayroll && (
            <Link
              href="/people/payroll"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-highlight)] hover:underline"
            >
              Payroll View
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        <div className="mt-4">
          {!user.canViewConfidentialPayroll ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card-subtle)] p-6 text-center">
              <Lock className="h-6 w-6 text-[var(--accent-highlight)]" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                Confidential Payroll Restricted
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Only authorized Executive Administrators can view payroll summaries.
              </p>
            </div>
          ) : (
            <WidgetStateWrapper status={status} onRetry={onRetry}>
              <dl className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)]">
                {[
                  {
                    label: 'Monthly Payroll Total',
                    value: payroll.monthlyTotalFormatted ?? '—',
                  },
                  {
                    label: 'Employees Awaiting Payment',
                    value:
                      payroll.employeesAwaitingPayment !== null
                        ? String(payroll.employeesAwaitingPayment)
                        : '—',
                  },
                  {
                    label: 'Payments Completed',
                    value:
                      payroll.paymentsCompleted !== null
                        ? String(payroll.paymentsCompleted)
                        : '—',
                  },
                  {
                    label: 'Pending Payroll Approvals',
                    value:
                      payroll.pendingApprovals !== null
                        ? String(payroll.pendingApprovals)
                        : '—',
                  },
                  {
                    label: 'Upcoming Salary Date',
                    value: payroll.upcomingSalaryDate ?? '—',
                  },
                  {
                    label: 'Outstanding Reimbursements',
                    value: payroll.outstandingReimbursementsFormatted ?? '—',
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <dt className="text-[var(--text-muted)]">{row.label}</dt>
                    <dd className="font-semibold text-[var(--text-primary)]">{row.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 flex items-start gap-2 text-[11px] text-[var(--text-muted)]">
                <ShieldCheck
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--status-finance)' }}
                  aria-hidden="true"
                />
                <span>{payroll.note}</span>
              </div>
            </WidgetStateWrapper>
          )}
        </div>
      </section>
    </div>
  );
}
