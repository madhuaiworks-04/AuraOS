'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Sparkles, Check, X, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { toSemanticStatus } from '@/lib/theme/tokens';
import { useUser } from '@/lib/auth/UserContext';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { formatINR } from '@/lib/format/currency';
import type { CostOptimizationRecommendation, RecommendationStatus } from '@/types/phase08';

export default function CostOptimizerPage() {
  const { user, isAuthenticatedSession } = useUser();
  const [recs, setRecs] = useState<CostOptimizationRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = isAdminOrSuper(user.role);

  const loadRecs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/finance/intelligence/cost-optimizer');
      if (!res.ok) throw new Error('Failed to load cost optimization recommendations.');
      const d = (await res.json()) as { recommendations: CostOptimizationRecommendation[] };
      setRecs(d.recommendations);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load recommendations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticatedSession) void loadRecs();
  }, [isAuthenticatedSession, loadRecs]);

  async function updateStatus(id: string, status: RecommendationStatus) {
    setError(null);
    const res = await fetch('/api/finance/intelligence/cost-optimizer', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(d.error || 'Failed to update recommendation.');
      return;
    }
    await loadRecs();
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  const potentialTotal = recs
    .filter((r) => r.status !== 'Rejected')
    .reduce((s, r) => s + r.estimatedSavingsInr, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-[#F5822A]" />
          AI Cost-Cutting Engine
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Evidence-backed cost optimization opportunities. Potential savings are estimates and require human approval.
        </p>
      </div>

      <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4 flex items-center justify-between">
        <div>
          <p className="text-xs text-[#9AA6B2]">Estimated Potential Savings (Not Realized)</p>
          <p className="tabular-nums text-2xl font-bold text-[#F5822A] mt-0.5">{formatINR(potentialTotal)}</p>
        </div>
        <span className="text-xs text-[#9AA6B2]">{recs.length} recommendation(s)</span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Running cost optimization analysis...
        </div>
      ) : (
        <div className="space-y-4">
          {recs.map((r) => (
            <div key={r.id} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-[#F5822A]">
                    {r.recommendationCode} · Priority: {r.priority} · Confidence: {r.confidenceLevel}
                  </span>
                  <h3 className="text-base font-semibold text-[#F4F6F8] mt-0.5">{r.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-sm font-bold text-emerald-400">
                    Est. {formatINR(r.estimatedSavingsInr)}
                  </span>
                  <StatusBadge status={toSemanticStatus(r.status)} label={r.status} />
                </div>
              </div>
              <p className="text-xs text-[#9AA6B2]">{r.explanation}</p>
              <p className="text-[11px] text-[#9AA6B2] bg-[#141B24] rounded-lg p-2.5">
                Methodology: {r.calculationMethodology}
              </p>
              {isAdmin && r.status === 'New' && (
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => void updateStatus(r.id, 'Accepted')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white"
                  >
                    <Check className="w-3.5 h-3.5" /> Accept
                  </button>
                  <button
                    onClick={() => void updateStatus(r.id, 'Rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs font-medium text-red-400"
                  >
                    <X className="w-3.5 h-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
