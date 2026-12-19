'use client';

import React, { useEffect, useState } from 'react';
import { Clock, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';
import type { RecurringExpenseRecord } from '@/types/phase05';
import type { PotentialDuplicateSubscription } from '@/types/phase08';

export default function RecurringOptimizerPage() {
  const { isAuthenticatedSession } = useUser();
  const [items, setItems] = useState<RecurringExpenseRecord[]>([]);
  const [monthly, setMonthly] = useState(0);
  const [annual, setAnnual] = useState(0);
  const [duplicates, setDuplicates] = useState<PotentialDuplicateSubscription[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    Promise.all([
      fetch('/api/recurring-expenses').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/finance/intelligence/expenses').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([recData, expIntel]) => {
        if (recData?.recurringExpenses) setItems(recData.recurringExpenses);
        if (expIntel) {
          setMonthly(expIntel.recurringMonthly || 0);
          setAnnual(expIntel.recurringAnnual || 0);
          setDuplicates(expIntel.potentialDuplicates || []);
        }
      })
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Clock className="w-6 h-6 text-[#F5822A]" />
          Recurring Expense Optimizer
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Tracks recurring commitments &amp; duplicate vendors. Never auto-cancels subscriptions.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <p className="text-xs text-[#9AA6B2]">Monthly Recurring Commitment</p>
          <p className="tabular-nums text-2xl font-bold text-[#F5822A] mt-1">{formatINR(monthly)}</p>
        </div>
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
          <p className="text-xs text-[#9AA6B2]">Annualized Commitment</p>
          <p className="tabular-nums text-2xl font-bold text-[#F4F6F8] mt-1">{formatINR(annual)}</p>
        </div>
      </div>

      {duplicates.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-[#1D2733] p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Suspected Duplicate Subscriptions (Evidence-Based)
          </p>
          {duplicates.map((d, idx) => (
            <div key={idx} className="text-xs text-[#F4F6F8] border-t border-[#293442] pt-2">
              <span className="font-semibold">{d.vendor}</span> · {d.billingCycle} ·{' '}
              <span className="text-amber-400">Confidence: {d.confidenceLevel}</span> — {d.evidence}
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Analyzing recurring subscriptions...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
              <tr>
                <th className="px-4 py-3">Subscription</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Cycle</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Next Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#293442]">
              {items.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-[#F4F6F8]">{r.expenseName}</td>
                  <td className="px-4 py-3 text-[#9AA6B2]">{r.vendor}</td>
                  <td className="px-4 py-3 text-[#9AA6B2]">{r.billingCycle}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#F4F6F8]">{formatINR(r.amount)}</td>
                  <td className="px-4 py-3 text-[#9AA6B2]">{r.nextDueDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
