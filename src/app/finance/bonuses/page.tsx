'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Award, Plus, Loader2, X } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { BonusRecord } from '@/types/phase05';

export default function BonusesPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [bonuses, setBonuses] = useState<BonusRecord[]>([]);
  const [employees, setEmployees] = useState<{ id: string; fullName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [employeeId, setEmployeeId] = useState('');
  const [bonusType, setBonusType] = useState<BonusRecord['bonusType']>('Performance');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const isAdmin = user ? isAdminOrSuper(user.role) : false;

  const loadBonuses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/bonuses');
      if (!res.ok) throw new Error('Failed to load bonuses.');
      const d = (await res.json()) as { bonuses: BonusRecord[] };
      setBonuses(d.bonuses);
      if (isAdmin) {
        const empRes = await fetch('/api/employees');
        if (empRes.ok) {
          const empData = (await empRes.json()) as { employees: { id: string; fullName: string }[] };
          setEmployees(empData.employees);
          if (empData.employees.length > 0 && !employeeId) {
            setEmployeeId(empData.employees[0].id);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load bonuses.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, employeeId]);

  useEffect(() => {
    if (user) void loadBonuses();
  }, [user, loadBonuses]);

  async function handleCreateBonus(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/bonuses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId, bonusType, amount: Number(amount), reason }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to award bonus.');
      setShowModal(false);
      setAmount('');
      setReason('');
      await loadBonuses();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create bonus.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Award className="w-6 h-6 text-[#F5822A]" />
            Bonuses &amp; Incentives
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Performance, project completion, referral, and approved discretionary incentives.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Approve Bonus
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading bonuses...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Bonus Type</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Approval</th>
                  <th className="px-4 py-3">Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {bonuses.map((b) => (
                  <tr key={b.id} className="hover:bg-[#253140]/50">
                    <td className="px-4 py-3 font-medium text-[#F4F6F8]">{b.employeeName}</td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{b.bonusType}</td>
                    <td className="px-4 py-3 text-[#F4F6F8]">{b.reason}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-400">{formatINR(b.amount)}</td>
                    <td className="px-4 py-3"><StatusBadge status={toSemanticStatus(b.approvalStatus)} label={b.approvalStatus} /></td>
                    <td className="px-4 py-3"><StatusBadge status={toSemanticStatus(b.paymentStatus)} label={b.paymentStatus} /></td>
                  </tr>
                ))}
                {bonuses.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#9AA6B2]">
                      No bonus records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateBonus}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Approve Employee Bonus</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Employee</label>
              <select
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Type</label>
                <select
                  value={bonusType}
                  onChange={(e) => setBonusType(e.target.value as BonusRecord['bonusType'])}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Performance">Performance</option>
                  <option value="Project Completion">Project Completion</option>
                  <option value="Special Incentive">Special Incentive</option>
                  <option value="Referral">Referral</option>
                  <option value="Discretionary">Discretionary</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Amount (INR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Reason</label>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Q4 campaign milestone delivery"
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Save Bonus
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
