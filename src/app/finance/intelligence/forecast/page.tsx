'use client';

import React, { useEffect, useState } from 'react';
import { Target, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';
import type { ForecastScenarioResult } from '@/types/phase08';

export default function FinancialForecastPage() {
  const { isAuthenticatedSession } = useUser();
  const [scenarios, setScenarios] = useState<ForecastScenarioResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    fetch('/api/finance/intelligence/forecast')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.scenarios) setScenarios(d.scenarios);
      })
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Target className="w-6 h-6 text-[#F5822A]" />
          Financial Forecasting (Estimates)
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Conservative, Expected, and Optimistic 3-month projections. All figures below are estimates, not actual results.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Computing forecast scenarios...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {scenarios.map((s) => (
            <div key={s.scenarioType} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F4F6F8]">{s.scenarioType}</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] border border-amber-500/40 bg-amber-500/10 text-amber-300">
                  ESTIMATE
                </span>
              </div>
              <p className="text-xs text-[#9AA6B2]">{s.assumptions}</p>
              <div className="divide-y divide-[#293442] text-xs">
                {s.entries.map((e) => (
                  <div key={e.monthLabel} className="py-2 flex justify-between">
                    <span className="font-medium text-[#F4F6F8]">{e.monthLabel}</span>
                    <div className="text-right tabular-nums">
                      <div className="text-emerald-400">+{formatINR(e.projectedInflowInr)}</div>
                      <div className="text-red-400">-{formatINR(e.projectedOutflowInr)}</div>
                      <div className="font-semibold text-[#F5822A]">Net: {formatINR(e.projectedOperatingProfitInr)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
