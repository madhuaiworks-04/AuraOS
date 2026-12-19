'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';
import type { ClientProfitabilityItem } from '@/types/phase08';

export default function ClientProfitabilityPage() {
  const { isAuthenticatedSession } = useUser();
  const [clients, setClients] = useState<ClientProfitabilityItem[]>([]);
  const [basis, setBasis] = useState<'cash' | 'accrual'>('cash');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    fetch('/api/finance/intelligence/clients')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.clients) setClients(d.clients);
      })
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
            <Building2 className="w-6 h-6 text-[#F5822A]" />
            Client Profitability Analysis
          </h1>
          <p className="text-sm text-[#9AA6B2] mt-1">
            {basis === 'cash'
              ? 'Cash Basis: Collected Revenue minus Paid Direct Expenses, Paid Freelancer Costs, and Allocated Labour.'
              : 'Accrual Basis: Net Invoiced Revenue (Excl. GST) minus Accrued Direct Expenses, Accrued Freelancer Costs, and Allocated Labour.'}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#293442] bg-[#141B24] p-1 text-xs">
          <button
            type="button"
            onClick={() => setBasis('cash')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              basis === 'cash' ? 'bg-[#F5822A] text-white' : 'text-[#9AA6B2] hover:text-[#F4F6F8]'
            }`}
          >
            Cash Basis
          </button>
          <button
            type="button"
            onClick={() => setBasis('accrual')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              basis === 'accrual' ? 'bg-[#F5822A] text-white' : 'text-[#9AA6B2] hover:text-[#F4F6F8]'
            }`}
          >
            Accrual Basis (Excl. GST)
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Calculating client profitability...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
              <tr>
                <th className="px-4 py-3">Client &amp; Cost Provenance</th>
                <th className="px-4 py-3 text-right">
                  {basis === 'cash' ? 'Collected (Cash)' : 'Net Invoiced (Excl. GST)'}
                </th>
                <th className="px-4 py-3 text-right">Emp. Alloc</th>
                <th className="px-4 py-3 text-right">
                  {basis === 'cash' ? 'Freelancer (Paid)' : 'Freelancer (Accrued)'}
                </th>
                <th className="px-4 py-3 text-right">
                  {basis === 'cash' ? 'Direct + Mktg (Paid)' : 'Direct + Mktg (Accrued)'}
                </th>
                <th className="px-4 py-3 text-right">Campaign Budget (Est.)</th>
                <th className="px-4 py-3 text-right">
                  {basis === 'cash' ? 'Cash Contribution' : 'Accrual Contribution'}
                </th>
                <th className="px-4 py-3 text-right">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#293442]">
              {clients.map((c) => {
                const rev = basis === 'cash' ? c.collectedRevenue : c.netInvoicedRevenueExclGst;
                const fl = basis === 'cash' ? c.freelancerCost : c.accruedFreelancerCost;
                const dir =
                  basis === 'cash'
                    ? c.paidOtherDirectCost + c.paidMarketingProductionCost
                    : c.otherDirectCost + c.marketingProductionCost;
                const verifiedContrib = basis === 'cash' ? c.cashContribution : c.accrualContribution;
                const partialDirectContrib =
                  basis === 'cash' ? c.directCashContribution : c.directAccrualContribution;
                const margin = basis === 'cash' ? c.cashMarginPct : c.accrualMarginPct;

                return (
                  <tr key={c.clientId}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#F4F6F8]">{c.clientName}</div>
                      <div className="text-[11px] text-[#9AA6B2]">
                        {c.overallCostTag} · {c.allocationMethod}
                      </div>
                      {c.missingDataWarnings.length > 0 && (
                        <div className="mt-1 text-[11px] text-amber-400">
                          {c.missingDataWarnings[0]}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-400">
                      <div>{formatINR(rev)}</div>
                      {basis === 'cash' && c.netInvoicedRevenueExclGst > 0 && (
                        <div className="text-[10px] text-[#9AA6B2]">
                          Net Inv: {formatINR(c.netInvoicedRevenueExclGst)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#9AA6B2]">
                      {c.employeeAllocatedCost === null ? 'Not Available' : formatINR(c.employeeAllocatedCost)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#9AA6B2]">{formatINR(fl)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#9AA6B2]">{formatINR(dir)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-400/80">
                      {c.campaignBudgetEstimate > 0 ? formatINR(c.campaignBudgetEstimate) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#F4F6F8]">
                      {verifiedContrib !== null ? (
                        formatINR(verifiedContrib)
                      ) : (
                        <div>
                          <span className="text-xs text-amber-400">Incomplete (Labour N/A)</span>
                          <div className="text-[11px] font-normal text-[#9AA6B2]">
                            Direct Net: {formatINR(partialDirectContrib)}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#F5822A]">
                      {margin !== null ? `${margin}%` : 'Incomplete'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
