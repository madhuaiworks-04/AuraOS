'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Wallet,
  Plus,
  Calculator,
  CheckCircle2,
  Banknote,
  Printer,
  ShieldAlert,
  Loader2,
  X,
} from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { PayrollItemRecord, PayrollRunRecord, SalaryAgreementRecord } from '@/types/phase05';

export default function PayrollPage() {
  const { user, isAuthenticatedSession, sessionLoading } = useUser();
  const [runs, setRuns] = useState<PayrollRunRecord[]>([]);
  const [agreements, setAgreements] = useState<SalaryAgreementRecord[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [monthLabel, setMonthLabel] = useState('January 2027');
  const [periodStart, setPeriodStart] = useState('2027-01-01');
  const [periodEnd, setPeriodEnd] = useState('2027-01-31');

  const [payslipItem, setPayslipItem] = useState<{ run: PayrollRunRecord; item: PayrollItemRecord } | null>(null);
  const [payModal, setPayModal] = useState<{ runId: string; item: PayrollItemRecord } | null>(null);
  const [payAmount, setPayAmount] = useState('');

  const isAdmin = user ? isAdminOrSuper(user.role) : false;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await fetch('/api/payroll');
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error || 'Failed to load payroll.');
      }
      const data = (await res.json()) as {
        payrollRuns: PayrollRunRecord[];
        salaryAgreements: SalaryAgreementRecord[];
      };
      setRuns(data.payrollRuns);
      setAgreements(data.salaryAgreements);
      if (data.payrollRuns.length > 0) {
        setSelectedRunId((prev) => prev || data.payrollRuns[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load payroll.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionLoading) return;
    if (!isAuthenticatedSession) {
      setLoading(false);
      return;
    }
    void loadData();
  }, [sessionLoading, isAuthenticatedSession, loadData]);

  const selectedRun = runs.find((r) => r.id === selectedRunId) || runs[0] || null;

  async function handleCreateRun(e: React.FormEvent) {
    e.preventDefault();
    setActionBusy('create');
    setError(null);
    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthLabel, periodStart, periodEnd }),
      });
      const d = (await res.json()) as { error?: string; payrollRun?: PayrollRunRecord };
      if (!res.ok) throw new Error(d.error || 'Failed to create payroll run.');
      setShowCreateModal(false);
      if (d.payrollRun) setSelectedRunId(d.payrollRun.id);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create payroll run.');
    } finally {
      setActionBusy(null);
    }
  }

  async function handleRunAction(runId: string, action: 'calculate' | 'approve') {
    setActionBusy(`${action}-${runId}`);
    setError(null);
    try {
      const res = await fetch(`/api/payroll/${runId}/${action}`, { method: 'POST' });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || `Failed to ${action} payroll.`);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : `Failed to ${action} payroll.`);
    } finally {
      setActionBusy(null);
    }
  }

  async function handleRecordSalaryPay(e: React.FormEvent) {
    e.preventDefault();
    if (!payModal) return;
    setActionBusy('pay');
    setError(null);
    try {
      const res = await fetch(`/api/payroll/${payModal.runId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payrollItemId: payModal.item.id,
          amount: Number(payAmount),
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to record salary payment.');
      setPayModal(null);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record salary payment.');
    } finally {
      setActionBusy(null);
    }
  }

  if (sessionLoading) {
    return (
      <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
        Loading payroll records...
      </div>
    );
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Wallet className="w-6 h-6 text-[#F5822A]" />
            Employee Payroll
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            {isAdmin
              ? 'Calculate monthly payroll from salary agreements, approved advances, reimbursements & bonuses.'
              : 'View your personal payslips and authorized compensation details.'}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Payroll Run
          </button>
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
          <h2 className="text-lg font-semibold text-[#F4F6F8]">Confidential Payroll Access Restricted</h2>
          <p className="text-sm text-[#9AA6B2] mt-2 max-w-md mx-auto">
            Organization-wide salary and payroll records are restricted to authorized Finance &amp; Super Admin roles.
          </p>
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading payroll records...
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {runs.map((run) => (
              <button
                key={run.id}
                onClick={() => setSelectedRunId(run.id)}
                className={`px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors ${
                  selectedRun?.id === run.id
                    ? 'border-[#F5822A] bg-[#F5822A]/15 text-[#F4F6F8]'
                    : 'border-[#293442] bg-[#1D2733] text-[#9AA6B2] hover:bg-[#253140]'
                }`}
              >
                {run.runCode} · {run.monthLabel}
              </button>
            ))}
          </div>

          {selectedRun ? (
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
              <div className="p-5 border-b border-[#293442] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-lg font-semibold text-[#F4F6F8]">
                      {selectedRun.monthLabel} ({selectedRun.runCode})
                    </h2>
                    <StatusBadge status={toSemanticStatus(selectedRun.status)} label={selectedRun.status} />
                  </div>
                  <p className="text-xs text-[#9AA6B2] mt-1">
                    Period: {selectedRun.periodStart} to {selectedRun.periodEnd} · Total Net Payable:{' '}
                    <span className="text-[#F4F6F8] font-medium">{formatINR(selectedRun.totalNetPayable)}</span> · Paid:{' '}
                    <span className="text-emerald-400 font-medium">{formatINR(selectedRun.totalPaid)}</span>
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    {(selectedRun.status === 'Draft' || selectedRun.status === 'Calculated') && (
                      <button
                        onClick={() => void handleRunAction(selectedRun.id, 'calculate')}
                        disabled={actionBusy !== null}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#293442] bg-[#253140] hover:bg-[#2F3D4F] text-[#F4F6F8] text-xs font-medium disabled:opacity-50"
                      >
                        <Calculator className="w-3.5 h-3.5 text-[#F5822A]" />
                        {actionBusy === `calculate-${selectedRun.id}` ? 'Calculating...' : 'Calculate Payroll'}
                      </button>
                    )}
                    {selectedRun.status === 'Calculated' && (
                      <button
                        onClick={() => void handleRunAction(selectedRun.id, 'approve')}
                        disabled={actionBusy !== null}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {actionBusy === `approve-${selectedRun.id}` ? 'Approving...' : 'Approve Payroll'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3 text-right">Base + Allowances</th>
                      <th className="px-4 py-3 text-right">Bonus</th>
                      <th className="px-4 py-3 text-right">Reimb.</th>
                      <th className="px-4 py-3 text-right">Deductions + Adv.</th>
                      <th className="px-4 py-3 text-right">Net Payable</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#293442]">
                    {selectedRun.items.map((item) => {
                      const remaining = Math.max(0, item.netPayable - item.amountPaid);
                      return (
                        <tr key={item.id} className="hover:bg-[#253140]/50">
                          <td className="px-4 py-3 font-medium text-[#F4F6F8]">{item.employeeName}</td>
                          <td className="px-4 py-3 text-right text-[#9AA6B2]">
                            {formatINR(item.baseSalary + item.allowancesAmount)}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-400">
                            {item.bonusAmount > 0 ? `+${formatINR(item.bonusAmount)}` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right text-sky-400">
                            {item.reimbursementsAmount > 0 ? `+${formatINR(item.reimbursementsAmount)}` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right text-amber-400">
                            -{formatINR(item.authorizedDeductions + item.advanceRecovery)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-[#F4F6F8]">
                            {formatINR(item.netPayable)}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-400">{formatINR(item.amountPaid)}</td>
                          <td className="px-4 py-3">
                            <StatusBadge status={toSemanticStatus(item.paymentStatus)} label={item.paymentStatus} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => setPayslipItem({ run: selectedRun, item })}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#293442] text-xs text-[#9AA6B2] hover:text-[#F4F6F8] hover:bg-[#253140]"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Payslip
                              </button>
                              {isAdmin &&
                                (selectedRun.status === 'Approved' || selectedRun.status === 'Partially Paid') &&
                                remaining > 0 && (
                                  <button
                                    onClick={() => {
                                      setPayModal({ runId: selectedRun.id, item });
                                      setPayAmount(String(remaining));
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F5822A] hover:bg-[#E8731B] text-xs text-white font-medium"
                                  >
                                    <Banknote className="w-3.5 h-3.5" />
                                    Record Pay
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {selectedRun.items.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 py-8 text-center text-[#9AA6B2]">
                          No payroll items yet. Click &ldquo;Calculate Payroll&rdquo; to generate items from active salary agreements.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
              No payroll runs found.
            </div>
          )}

          {isAdmin && agreements.length > 0 && (
            <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
              <div className="p-4 border-b border-[#293442]">
                <h3 className="text-sm font-semibold text-[#F4F6F8]">Active Salary Agreements</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                    <tr>
                      <th className="px-4 py-2.5">Employee</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5 text-right">Base Salary</th>
                      <th className="px-4 py-2.5 text-right">Allowances</th>
                      <th className="px-4 py-2.5 text-right">Auth. Deductions</th>
                      <th className="px-4 py-2.5">Effective</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#293442]">
                    {agreements.map((ag) => (
                      <tr key={ag.id}>
                        <td className="px-4 py-2.5 font-medium text-[#F4F6F8]">{ag.employeeName}</td>
                        <td className="px-4 py-2.5 text-[#9AA6B2]">{ag.salaryType}</td>
                        <td className="px-4 py-2.5 text-right text-[#F4F6F8]">{formatINR(ag.baseSalary)}</td>
                        <td className="px-4 py-2.5 text-right text-emerald-400">{formatINR(ag.approvedAllowances)}</td>
                        <td className="px-4 py-2.5 text-right text-amber-400">{formatINR(ag.authorizedDeductions)}</td>
                        <td className="px-4 py-2.5 text-[#9AA6B2]">{ag.effectiveDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateRun}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Create Payroll Run</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-[#9AA6B2] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Month Label</label>
              <input
                required
                value={monthLabel}
                onChange={(e) => setMonthLabel(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Period Start</label>
                <input
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Period End</label>
                <input
                  type="date"
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy === 'create'}
                className="px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-sm font-medium text-white disabled:opacity-50"
              >
                {actionBusy === 'create' ? 'Creating...' : 'Create Run'}
              </button>
            </div>
          </form>
        </div>
      )}

      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleRecordSalaryPay}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Record Salary Payment</h3>
              <button type="button" onClick={() => setPayModal(null)} className="text-[#9AA6B2] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#9AA6B2]">
              Employee: <span className="text-[#F4F6F8] font-medium">{payModal.item.employeeName}</span> · Remaining:{' '}
              <span className="text-[#F5822A] font-medium">
                {formatINR(payModal.item.netPayable - payModal.item.amountPaid)}
              </span>
            </p>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Amount (INR)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <p className="text-[11px] text-[#9AA6B2]">
              Note: AuraOS records disbursements for accounting only and never initiates automated bank transfers.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy === 'pay'}
                className="px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-sm font-medium text-white disabled:opacity-50"
              >
                {actionBusy === 'pay' ? 'Saving...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {payslipItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#293442] bg-white text-[#171717] p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-gray-200 pb-3">
              <div>
                <h3 className="text-xl font-bold">Aura Built · Payslip</h3>
                <p className="text-xs text-gray-500">
                  {payslipItem.run.monthLabel} ({payslipItem.run.runCode})
                </p>
              </div>
              <button onClick={() => setPayslipItem(null)} className="text-gray-500 hover:text-black print:hidden">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="text-gray-500">Employee:</span>{' '}
                <span className="font-semibold">{payslipItem.item.employeeName}</span>
              </div>
              <div>
                <span className="text-gray-500">Paid Days:</span>{' '}
                <span className="font-semibold">{payslipItem.item.eligiblePaidDays}</span>
              </div>
            </div>
            <div className="border-t border-b border-gray-200 py-3 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span>Base Salary</span>
                <span>{formatINR(payslipItem.item.baseSalary)}</span>
              </div>
              <div className="flex justify-between">
                <span>Approved Allowances</span>
                <span>{formatINR(payslipItem.item.allowancesAmount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Approved Bonuses</span>
                <span>+{formatINR(payslipItem.item.bonusAmount)}</span>
              </div>
              <div className="flex justify-between text-sky-700">
                <span>Approved Reimbursements</span>
                <span>+{formatINR(payslipItem.item.reimbursementsAmount)}</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Authorized Deductions</span>
                <span>-{formatINR(payslipItem.item.authorizedDeductions)}</span>
              </div>
              <div className="flex justify-between text-amber-700">
                <span>Advance Recovery</span>
                <span>-{formatINR(payslipItem.item.advanceRecovery)}</span>
              </div>
            </div>
            <div className="flex justify-between text-base font-bold">
              <span>Net Payable</span>
              <span>{formatINR(payslipItem.item.netPayable)}</span>
            </div>
            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#171717] text-white text-sm font-medium"
              >
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
