'use client';

import React, { useEffect, useState } from 'react';
import { BarChart3, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';

interface RevenueData {
  totals?: {
    grossInvoicedAmount: number;
    netInvoicedRevenueExclGst: number;
    gstChargedInvoiced: number;
    grossCollectedPayments: number;
    netCollectedRevenueExclGst: number | null;
    gstComponentOfCollected: number | null;
    gstAllocationIncomplete: boolean;
    outstandingReceivables: number;
  };
  monthlySeries: {
    month: string;
    invoiced: number;
    invoicedExclGst?: number;
    gstCharged?: number;
    collected: number;
  }[];
  byServiceCategory: { category: string; invoicedTotal: number }[];
  byClient: { clientId: string; clientName: string; invoiced: number; collected: number; outstanding: number }[];
  methodologyNote: string;
}

export default function RevenueAnalyticsPage() {
  const { isAuthenticatedSession } = useUser();
  const [data, setData] = useState<RevenueData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    fetch('/api/finance/intelligence/revenue')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-[#F5822A]" />
          Income &amp; Revenue Analytics
        </h1>
        {data && <p className="text-xs text-[#9AA6B2] mt-1">{data.methodologyNote}</p>}
      </div>

      {loading || !data ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading revenue analytics...
        </div>
      ) : (
        <div className="space-y-6">
          {data.totals && (
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-3.5">
                <p className="text-[11px] text-[#9AA6B2]">Gross Invoiced</p>
                <p className="tabular-nums text-base font-bold text-[#F4F6F8] mt-0.5">{formatINR(data.totals.grossInvoicedAmount)}</p>
              </div>
              <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-3.5">
                <p className="text-[11px] text-[#9AA6B2]">Net Invoiced (Excl. GST)</p>
                <p className="tabular-nums text-base font-bold text-[#F5822A] mt-0.5">{formatINR(data.totals.netInvoicedRevenueExclGst)}</p>
              </div>
              <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-3.5">
                <p className="text-[11px] text-[#9AA6B2]">GST Charged</p>
                <p className="tabular-nums text-base font-bold text-[#9AA6B2] mt-0.5">{formatINR(data.totals.gstChargedInvoiced)}</p>
              </div>
              <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-3.5">
                <p className="text-[11px] text-[#9AA6B2]">Gross Collected</p>
                <p className="tabular-nums text-base font-bold text-emerald-400 mt-0.5">{formatINR(data.totals.grossCollectedPayments)}</p>
              </div>
              <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-3.5">
                <p className="text-[11px] text-[#9AA6B2]">Net Collected (Excl. GST)</p>
                <p className="tabular-nums text-base font-bold text-emerald-400 mt-0.5">
                  {data.totals.netCollectedRevenueExclGst !== null ? formatINR(data.totals.netCollectedRevenueExclGst) : 'Not Available'}
                </p>
              </div>
              <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-3.5">
                <p className="text-[11px] text-[#9AA6B2]">GST in Collected</p>
                <p className="tabular-nums text-base font-bold text-[#9AA6B2] mt-0.5">
                  {data.totals.gstComponentOfCollected !== null ? formatINR(data.totals.gstComponentOfCollected) : 'Not Available'}
                </p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#F4F6F8]">Monthly Invoiced vs Collected</h2>
            <div className="divide-y divide-[#293442] text-sm">
              {data.monthlySeries.map((m) => (
                <div key={m.month} className="py-2.5 flex justify-between">
                  <span className="font-mono text-[#F4F6F8]">{m.month}</span>
                  <div className="flex gap-4 tabular-nums">
                    <span className="text-[#9AA6B2]">Invoiced: {formatINR(m.invoiced)}</span>
                    <span className="text-emerald-400 font-semibold">Collected: {formatINR(m.collected)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#F4F6F8]">Revenue by Service Category (Invoiced)</h2>
            <div className="divide-y divide-[#293442] text-sm">
              {data.byServiceCategory.map((s) => (
                <div key={s.category} className="py-2.5 flex justify-between">
                  <span className="text-[#F4F6F8]">{s.category}</span>
                  <span className="tabular-nums font-semibold text-[#F5822A]">{formatINR(s.invoicedTotal)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
