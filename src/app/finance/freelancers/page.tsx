'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Users2, Banknote, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { FreelancerContractRecord } from '@/types/phase05';

export default function FreelancerPaymentsPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [contracts, setContracts] = useState<FreelancerContractRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<FreelancerContractRecord | null>(null);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isAdmin = user ? isAdminOrSuper(user.role) : false;

  const loadContracts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/freelancer-payments');
      if (!res.ok) throw new Error('Failed to load freelancer contracts.');
      const d = (await res.json()) as { contracts: FreelancerContractRecord[] };
      setContracts(d.contracts);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load freelancer contracts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadContracts();
  }, [user, loadContracts]);

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/freelancer-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractId: payTarget.id, amount: Number(amount) }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to record freelancer payment.');
      setPayTarget(null);
      await loadContracts();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const totalAgreed = contracts.reduce((s, c) => s + c.agreedAmount, 0);
  const totalPaid = contracts.reduce((s, c) => s + c.amountPaid, 0);
  const totalDue = Math.max(0, totalAgreed - totalPaid);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Users2 className="w-6 h-6 text-[#F5822A]" />
          Freelancer Payments
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Track project-based, milestone-based, and contract freelancer payouts.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <p className="text-xs text-[#9AA6B2]">Total Contracted</p>
          <p className="text-2xl font-bold text-[#F4F6F8] mt-1">{formatINR(totalAgreed)}</p>
        </div>
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <p className="text-xs text-[#9AA6B2]">Paid to Date</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{formatINR(totalPaid)}</p>
        </div>
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <p className="text-xs text-[#9AA6B2]">Outstanding Balance</p>
          <p className="text-2xl font-bold text-[#F5822A] mt-1">{formatINR(totalDue)}</p>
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
          Loading freelancer contracts...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Contract</th>
                  <th className="px-4 py-3">Freelancer</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3 text-right">Agreed</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {contracts.map((c) => {
                  const due = Math.max(0, c.agreedAmount - c.amountPaid);
                  return (
                    <tr key={c.id} className="hover:bg-[#253140]/50">
                      <td className="px-4 py-3 font-mono text-xs text-[#F5822A]">{c.contractCode}</td>
                      <td className="px-4 py-3 font-medium text-[#F4F6F8]">{c.freelancerName}</td>
                      <td className="px-4 py-3 text-[#9AA6B2]">{c.projectName || '—'}</td>
                      <td className="px-4 py-3 text-[#9AA6B2]">{c.paymentModel}</td>
                      <td className="px-4 py-3 text-right text-[#F4F6F8]">{formatINR(c.agreedAmount)}</td>
                      <td className="px-4 py-3 text-right text-emerald-400">{formatINR(c.amountPaid)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#F5822A]">{formatINR(due)}</td>
                      <td className="px-4 py-3 text-[#9AA6B2]">{c.dueDate}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={toSemanticStatus(c.status)} label={c.status} />
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          {due > 0 && (
                            <button
                              onClick={() => {
                                setPayTarget(c);
                                setAmount(String(due));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F5822A] hover:bg-[#E8731B] text-xs font-medium text-white"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              Record Pay
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {contracts.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 10 : 9} className="px-4 py-8 text-center text-[#9AA6B2]">
                      No freelancer contracts available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Record Freelancer Payment</h3>
              <button type="button" onClick={() => setPayTarget(null)} className="text-[#9AA6B2] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#9AA6B2]">
              {payTarget.freelancerName} ({payTarget.contractCode}) · Remaining:{' '}
              <span className="text-[#F5822A] font-medium">
                {formatINR(payTarget.agreedAmount - payTarget.amountPaid)}
              </span>
            </p>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Amount (INR)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-sm font-medium text-white disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
