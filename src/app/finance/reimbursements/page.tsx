'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Receipt, HandCoins, Plus, Check, X, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { EmployeeAdvanceRecord, ReimbursementRecord } from '@/types/phase05';

export default function AdvancesAndReimbursementsPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [tab, setTab] = useState<'reimbursements' | 'advances'>('reimbursements');
  const [reimbursements, setReimbursements] = useState<ReimbursementRecord[]>([]);
  const [advances, setAdvances] = useState<EmployeeAdvanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showReimbModal, setShowReimbModal] = useState(false);
  const [rDesc, setRDesc] = useState('');
  const [rCat, setRCat] = useState('Travel');
  const [rAmount, setRAmount] = useState('');

  const [showAdvModal, setShowAdvModal] = useState(false);
  const [aPurpose, setAPurpose] = useState('');
  const [aAmount, setAAmount] = useState('');
  const [aRecovery, setARecovery] = useState('');

  const isAdmin = user ? isAdminOrSuper(user.role) : false;

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rRes, aRes] = await Promise.all([fetch('/api/reimbursements'), fetch('/api/advances')]);
      if (!rRes.ok || !aRes.ok) throw new Error('Failed to load advances and reimbursements.');
      const rData = (await rRes.json()) as { reimbursements: ReimbursementRecord[] };
      const aData = (await aRes.json()) as { advances: EmployeeAdvanceRecord[] };
      setReimbursements(rData.reimbursements);
      setAdvances(aData.advances);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadAll();
  }, [user, loadAll]);

  async function submitReimbursement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/reimbursements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', description: rDesc, category: rCat, amount: Number(rAmount) }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to submit reimbursement.');
      setShowReimbModal(false);
      setRDesc('');
      setRAmount('');
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submission failed.');
    }
  }

  async function reviewReimbursement(reimbursementId: string, decision: 'Approved' | 'Rejected') {
    setError(null);
    try {
      const res = await fetch('/api/reimbursements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'review', reimbursementId, decision }),
      });
      if (!res.ok) throw new Error('Failed to update reimbursement.');
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review failed.');
    }
  }

  async function requestAdvance(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request',
          purpose: aPurpose,
          requestedAmount: Number(aAmount),
          recoveryPerMonth: Number(aRecovery),
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to request advance.');
      setShowAdvModal(false);
      setAPurpose('');
      setAAmount('');
      setARecovery('');
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.');
    }
  }

  async function reviewAdvance(advanceId: string, approve: boolean) {
    setError(null);
    try {
      const res = await fetch('/api/advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'review', advanceId, approve }),
      });
      if (!res.ok) throw new Error('Failed to review advance.');
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review failed.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <HandCoins className="w-6 h-6 text-[#F5822A]" />
            Advances &amp; Reimbursements
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Employee expense reimbursements and salary advance requests integrated with monthly payroll.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowReimbModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Submit Reimbursement
          </button>
          <button
            onClick={() => setShowAdvModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#293442] bg-[#1D2733] hover:bg-[#253140] text-[#F4F6F8] text-sm font-medium"
          >
            <Plus className="w-4 h-4 text-[#F5822A]" />
            Request Advance
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-[#293442] pb-2">
        <button
          onClick={() => setTab('reimbursements')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tab === 'reimbursements' ? 'bg-[#F5822A]/15 text-[#F5822A]' : 'text-[#9AA6B2] hover:text-[#F4F6F8]'
          }`}
        >
          <Receipt className="w-4 h-4 inline mr-1.5" />
          Reimbursements ({reimbursements.length})
        </button>
        <button
          onClick={() => setTab('advances')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${
            tab === 'advances' ? 'bg-[#F5822A]/15 text-[#F5822A]' : 'text-[#9AA6B2] hover:text-[#F4F6F8]'
          }`}
        >
          <HandCoins className="w-4 h-4 inline mr-1.5" />
          Salary Advances ({advances.length})
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading records...
        </div>
      ) : tab === 'reimbursements' ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Approval</th>
                  <th className="px-4 py-3">Payout</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Review</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {reimbursements.map((r) => (
                  <tr key={r.id} className="hover:bg-[#253140]/50">
                    <td className="px-4 py-3 font-medium text-[#F4F6F8]">{r.employeeName}</td>
                    <td className="px-4 py-3 text-[#F4F6F8]">{r.description}</td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{r.category}</td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{r.submissionDate}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#F4F6F8]">{formatINR(r.amount)}</td>
                    <td className="px-4 py-3"><StatusBadge status={toSemanticStatus(r.approvalStatus)} label={r.approvalStatus} /></td>
                    <td className="px-4 py-3"><StatusBadge status={toSemanticStatus(r.paymentStatus)} label={r.paymentStatus} /></td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {r.approvalStatus === 'Pending' && (
                          <div className="inline-flex gap-1.5">
                            <button
                              onClick={() => void reviewReimbursement(r.id, 'Approved')}
                              className="p-1.5 rounded bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30"
                              title="Approve"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => void reviewReimbursement(r.id, 'Rejected')}
                              className="p-1.5 rounded bg-red-600/20 text-red-400 hover:bg-red-600/30"
                              title="Reject"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {reimbursements.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-[#9AA6B2]">
                      No reimbursement requests found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3 text-right">Requested</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3 text-right">Recovery / Mo</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Review</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {advances.map((a) => (
                  <tr key={a.id} className="hover:bg-[#253140]/50">
                    <td className="px-4 py-3 font-medium text-[#F4F6F8]">{a.employeeName}</td>
                    <td className="px-4 py-3 text-[#F4F6F8]">{a.purpose}</td>
                    <td className="px-4 py-3 text-right text-[#9AA6B2]">{formatINR(a.requestedAmount)}</td>
                    <td className="px-4 py-3 text-right text-[#F4F6F8]">{formatINR(a.approvedAmount)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#F5822A]">
                      {formatINR(a.outstandingBalance)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#9AA6B2]">{formatINR(a.recoveryPerMonth)}</td>
                    <td className="px-4 py-3"><StatusBadge status={toSemanticStatus(a.status)} label={a.status} /></td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {a.status === 'Pending' && (
                          <div className="inline-flex gap-1.5">
                            <button
                              onClick={() => void reviewAdvance(a.id, true)}
                              className="p-1.5 rounded bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30"
                              title="Approve"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => void reviewAdvance(a.id, false)}
                              className="p-1.5 rounded bg-red-600/20 text-red-400 hover:bg-red-600/30"
                              title="Reject"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {advances.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-[#9AA6B2]">
                      No advance requests found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showReimbModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitReimbursement}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Submit Reimbursement</h3>
              <button type="button" onClick={() => setShowReimbModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Description</label>
              <input
                required
                value={rDesc}
                onChange={(e) => setRDesc(e.target.value)}
                placeholder="Client site visit travel"
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Category</label>
                <input
                  required
                  value={rCat}
                  onChange={(e) => setRCat(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Amount (INR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={rAmount}
                  onChange={(e) => setRAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowReimbModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Submit
              </button>
            </div>
          </form>
        </div>
      )}

      {showAdvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={requestAdvance}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Request Salary Advance</h3>
              <button type="button" onClick={() => setShowAdvModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Purpose</label>
              <input
                required
                value={aPurpose}
                onChange={(e) => setAPurpose(e.target.value)}
                placeholder="Medical or emergency expense"
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Amount (INR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={aAmount}
                  onChange={(e) => setAAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Monthly Recovery (INR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={aRecovery}
                  onChange={(e) => setARecovery(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdvModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Request Advance
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
