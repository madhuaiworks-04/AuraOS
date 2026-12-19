'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { BusinessExpenseRecord, ExpenseCategory } from '@/types/phase05';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { formatINR } from '@/lib/format/currency';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';

const CATEGORIES: ExpenseCategory[] = [
  'Salaries',
  'Freelancer Payments',
  'Software Subscriptions',
  'Hosting and Domains',
  'API Usage',
  'Marketing',
  'Advertising',
  'Equipment',
  'Travel',
  'Office Expenses',
  'Client Project Expenses',
  'Miscellaneous',
];

export default function ExpensesPage() {
  const { user } = useUser();
  const isAdmin = isAdminOrSuper(user.role);

  const [expenses, setExpenses] = useState<BusinessExpenseRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);

  const [description, setDescription] = useState('');
  const [vendor, setVendor] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Software Subscriptions');
  const [amount, setAmount] = useState(5000);

  const loadExpenses = useCallback(async () => {
    const res = await fetch('/api/expenses', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthRequired(true);
      return;
    }
    if (res.ok) setExpenses(((await res.json()) as { expenses: BusinessExpenseRecord[] }).expenses);
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, vendor, category, amount }),
    });
    if (res.ok) {
      setDescription('');
      setVendor('');
      loadExpenses();
    }
  };

  const handleStatus = async (id: string, status: 'Approved' | 'Paid' | 'Rejected') => {
    await fetch('/api/expenses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    loadExpenses();
  };

  if (authRequired) return <AuthRequiredState />;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-brand text-3xl text-[var(--text-primary)]">Business Expenses</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Submit, approve, and settle business &amp; client project expenses in INR (₹).
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Expense description *" className="flex-1 min-w-[180px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]" />
        <input required value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Vendor *" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]" />
        <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]">
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="number" min={1} required value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]" />
        <button type="submit" className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-medium text-white" style={{ backgroundColor: 'var(--accent-primary)' }}>
          <Plus className="h-3.5 w-3.5" /> Add Expense
        </button>
      </form>

      <div className="space-y-3">
        {expenses.map((exp) => (
          <div key={exp.id} className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--accent-highlight)]">{exp.expenseCode}</span>
                <span className="text-sm font-semibold text-[var(--text-primary)]">{exp.description}</span>
                <StatusBadge status={exp.status === 'Paid' || exp.status === 'Approved' ? 'success' : exp.status === 'Rejected' ? 'overdue' : 'pending'} label={exp.status} />
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {exp.category} · {exp.vendor} · {exp.expenseDate} · <strong className="text-[var(--text-primary)]">{formatINR(exp.amount)}</strong>
              </p>
            </div>

            {isAdmin && exp.status === 'Submitted' && (
              <div className="flex gap-2">
                <button type="button" onClick={() => handleStatus(exp.id, 'Approved')} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs text-white" style={{ backgroundColor: 'var(--status-success)' }}>
                  <Check className="h-3.5 w-3.5" /> Approve
                </button>
              </div>
            )}
            {isAdmin && exp.status === 'Approved' && (
              <button type="button" onClick={() => handleStatus(exp.id, 'Paid')} className="rounded-lg px-3 py-1.5 text-xs text-white" style={{ backgroundColor: 'var(--accent-primary)' }}>
                Mark Paid
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
