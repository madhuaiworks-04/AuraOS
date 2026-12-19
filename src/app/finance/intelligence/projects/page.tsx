'use client';

import React, { useEffect, useState } from 'react';
import { FolderKanban, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';
import type { ProjectProfitabilityDetail } from '@/types/phase08';

export default function ProjectProfitabilityPage() {
  const { isAuthenticatedSession } = useUser();
  const [projects, setProjects] = useState<ProjectProfitabilityDetail[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    fetch('/api/finance/intelligence/projects')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.projects) setProjects(d.projects);
      })
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <FolderKanban className="w-6 h-6 text-[#F5822A]" />
          Project Profitability
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Budget utilization, direct costs, estimated labour, and margin alerts per project.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Calculating project margins...
        </div>
      ) : (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#141B24] text-xs uppercase text-[#9AA6B2]">
              <tr>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3 text-right">Budget</th>
                <th className="px-4 py-3 text-right">Collected</th>
                <th className="px-4 py-3 text-right">Labour Cost</th>
                <th className="px-4 py-3 text-right">Total Cost</th>
                <th className="px-4 py-3 text-right">Contribution</th>
                <th className="px-4 py-3 text-right">Margin</th>
                <th className="px-4 py-3">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#293442]">
              {projects.map((p) => (
                <tr key={p.projectId}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#F4F6F8]">{p.projectName}</div>
                    <div className="text-xs text-[#9AA6B2]">{p.projectCode} · {p.clientName} · {p.costProvenance}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#9AA6B2]">{formatINR(p.estimatedBudget)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-400">{formatINR(p.collectedAmount)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#9AA6B2]">
                    {p.employeeLabourCost !== null ? `${formatINR(p.employeeLabourCost)} (Est.)` : 'Not Available'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-amber-400">{formatINR(p.totalCost)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#F4F6F8]">
                    {formatINR(p.projectContribution)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#F5822A]">
                    {p.projectMarginPct !== null ? `${p.projectMarginPct}%` : 'N/A'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {p.flags.length > 0 ? p.flags.join(', ') : 'Healthy'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
