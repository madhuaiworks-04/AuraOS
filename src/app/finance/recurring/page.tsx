'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Repeat, Plus, Loader2, X, BellRing } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { ExpenseCategory, RecurringExpenseRecord } from '@/types/phase05';

export default function RecurringExpensesPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<RecurringExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [expenseName, setExpenseName] = useState('');
  const [vendor, setVendor] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Software Subscriptions');
  const [amount, setAmount] = useState('');
  const [billingCycle, setBillingCycle] = useState<RecurringExpenseRecord['billingCycle']>('Monthly');
  const [nextDueDate, setNextDueDate] = useState('2027-01-01');
  const [autoRenew, setAutoRenew] = useState(true);

  const isAdmin = user ? isAdminOrSuper(user.role) : false;

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/recurring-expenses');
      if (!res.ok) throw new Error('Failed to load recurring expenses.');
      const d = (await res.json()) as { recurringExpenses: RecurringExpenseRecord[] };
      setItems(d.recurringExpenses);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load recurring expenses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadItems();
  }, [user, loadItems]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/recurring-expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expenseName,
          vendor,
          category,
          amount: Number(amount),
          billingCycle,
          nextDueDate,
          autoRenew,
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to add recurring expense.');
      setShowModal(false);
      setExpenseName('');
      setVendor('');
      setAmount('');
      await loadItems();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create recurring expense.');
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const monthlyEquivalent = items.reduce((sum, item) => {
    if (item.billingCycle === 'Monthly') return sum + item.amount;
    if (item.billingCycle === 'Quarterly') return sum + item.amount / 3;
    return sum + item.amount / 12;
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Repeat className="w-6 h-6 text-[#F5822A]" />
            Recurring Expenses
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Hosting, domains, SaaS subscriptions, and API renewals. Alerts only — no automated payments.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5822A] hover:bg-[#E8731B] text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Recurring Expense
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <p className="text-xs text-[#9AA6B2]">Active Subscriptions</p>
          <p className="text-2xl font-bold text-[#F4F6F8] mt-1">{items.length}</p>
        </div>
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <p className="text-xs text-[#9AA6B2]">Estimated Monthly Burn</p>
          <p className="text-2xl font-bold text-[#F5822A] mt-1">{formatINR(Math.round(monthlyEquivalent))}</p>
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
          Loading recurring expenses...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Service / Expense</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Cycle</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Next Due</th>
                  <th className="px-4 py-3">Auto-Renew</th>
                  <th className="px-4 py-3">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#253140]/50">
                    <td className="px-4 py-3 font-medium text-[#F4F6F8] flex items-center gap-2">
                      <BellRing className="w-3.5 h-3.5 text-[#F5822A]" />
                      {item.expenseName}
                    </td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{item.vendor}</td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{item.category}</td>
                    <td className="px-4 py-3 text-[#F4F6F8]">{item.billingCycle}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#F4F6F8]">{formatINR(item.amount)}</td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{item.nextDueDate}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs ${
                          item.autoRenew ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {item.autoRenew ? 'Auto-Renew' : 'Manual'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{item.ownerName}</td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[#9AA6B2]">
                      No recurring expenses configured.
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
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-xl border border-[#293442] bg-[#1D2733] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#F4F6F8]">Add Recurring Expense</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#9AA6B2]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#9AA6B2] mb-1">Expense Name</label>
              <input
                required
                value={expenseName}
                onChange={(e) => setExpenseName(e.target.value)}
                placeholder="Supabase Pro Plan"
                className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Vendor</label>
                <input
                  required
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Software Subscriptions">Software Subscriptions</option>
                  <option value="Hosting and Domains">Hosting and Domains</option>
                  <option value="API Usage">API Usage</option>
                  <option value="Office Expenses">Office Expenses</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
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
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Cycle</label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as RecurringExpenseRecord['billingCycle'])}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Annual">Annual</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9AA6B2] mb-1">Next Due</label>
                <input
                  type="date"
                  required
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  className="w-full rounded-lg border border-[#293442] bg-[#0B0F14] px-3 py-2 text-sm text-[#F4F6F8]"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#9AA6B2]">
              <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} />
              Auto-renew enabled on vendor portal
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-[#293442] text-sm text-[#9AA6B2]">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#F5822A] text-sm font-medium text-white">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
