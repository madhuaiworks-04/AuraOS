'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Scale, Loader2, ShieldAlert } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';

interface ProjectProfitabilityRow {
  projectId: string;
  projectCode: string;
  projectName: string;
  clientName: string;
  agreedRevenue: number;
  invoicedAmount: number;
  collectedRevenue: number;
  actualExpenses: number;
  freelancerCost: number;
  totalProjectCost: number;
  grossProfitCashBasis: number;
  outstandingClientBalance: number;
}

export default function CostComparisonPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [rows, setRows] = useState<ProjectProfitabilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadComparison = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await fetch('/api/finance/reports');
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      if (!res.ok) throw new Error('Failed to load project profitability.');
      const d = (await res.json()) as { projectProfitability: ProjectProfitabilityRow[] };
      setRows(d.projectProfitability);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load cost comparison.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadComparison();
  }, [user, loadComparison]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Scale className="w-6 h-6 text-[#F5822A]" />
          Project Cost Comparison &amp; Profitability
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Compares agreed value, invoiced revenue, cash collected, and actual project expenses + freelancer costs. Unpaid invoices are never counted as cash collected.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {forbidden ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-[#F4F6F8]">Administrator Access Required</h2>
          <p className="text-sm text-[#9AA6B2] mt-2">
            Project profitability and cost comparisons are restricted to authorized Finance administrators.
          </p>
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Calculating project profitability...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
                <tr>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 text-right">Agreed Value</th>
                  <th className="px-4 py-3 text-right">Invoiced</th>
                  <th className="px-4 py-3 text-right">Cash Collected</th>
                  <th className="px-4 py-3 text-right">Expenses</th>
                  <th className="px-4 py-3 text-right">Freelancer Cost</th>
                  <th className="px-4 py-3 text-right">Gross Profit (Cash)</th>
                  <th className="px-4 py-3 text-right">Client Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#293442]">
                {rows.map((r) => (
                  <tr key={r.projectId} className="hover:bg-[#253140]/50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#F4F6F8]">{r.projectName}</div>
                      <div className="text-xs font-mono text-[#9AA6B2]">{r.projectCode}</div>
                    </td>
                    <td className="px-4 py-3 text-[#9AA6B2]">{r.clientName}</td>
                    <td className="px-4 py-3 text-right text-[#F4F6F8]">{formatINR(r.agreedRevenue)}</td>
                    <td className="px-4 py-3 text-right text-[#9AA6B2]">{formatINR(r.invoicedAmount)}</td>
                    <td className="px-4 py-3 text-right text-emerald-400 font-medium">
                      {formatINR(r.collectedRevenue)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-400">{formatINR(r.actualExpenses)}</td>
                    <td className="px-4 py-3 text-right text-amber-400">{formatINR(r.freelancerCost)}</td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${
                        r.grossProfitCashBasis >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {formatINR(r.grossProfitCashBasis)}
                    </td>
                    <td className="px-4 py-3 text-right text-[#F5822A] font-medium">
                      {formatINR(r.outstandingClientBalance)}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-[#9AA6B2]">
                      No projects found for profitability analysis.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
