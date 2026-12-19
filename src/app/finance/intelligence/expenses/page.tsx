'use client';

import React, { useEffect, useState } from 'react';
import { Receipt, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';

interface ExpenseIntelData {
  byCategory: { category: string; paid: number; approvedUnpaid: number; pending: number }[];
  recurringMonthly: number;
  recurringAnnual: number;
}

export default function ExpenseIntelligencePage() {
  const { isAuthenticatedSession } = useUser();
  const [data, setData] = useState<ExpenseIntelData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    fetch('/api/finance/intelligence/expenses')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Receipt className="w-6 h-6 text-[#F5822A]" />
          Expense Intelligence
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Strictly separates Paid cash outflows from Approved Unpaid and Pending expenses.
        </p>
      </div>

      {loading || !data ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Analyzing expenses...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
              <tr>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Paid (Cash Outflow)</th>
                <th className="px-4 py-3 text-right">Approved (Unpaid)</th>
                <th className="px-4 py-3 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#293442]">
              {data.byCategory.map((c) => (
                <tr key={c.category}>
                  <td className="px-4 py-3 font-medium text-[#F4F6F8]">{c.category}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-400">{formatINR(c.paid)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-amber-400">{formatINR(c.approvedUnpaid)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#9AA6B2]">{formatINR(c.pending)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
