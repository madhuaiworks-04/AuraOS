'use client';

import React, { useEffect, useState } from 'react';
import { Wallet, ShieldAlert, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { formatINR } from '@/lib/format/currency';

interface WorkforceData {
  totalCommitted: number;
  totalPaid: number;
  freelancerCommitted: number;
  freelancerPaid: number;
}

export default function WorkforceCostsPage() {
  const { isAuthenticatedSession } = useUser();
  const [data, setData] = useState<WorkforceData | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticatedSession) return;
    fetch('/api/finance/intelligence/workforce-costs')
      .then(async (r) => {
        if (r.status === 403) {
          setForbidden(true);
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [isAuthenticatedSession]);

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Wallet className="w-6 h-6 text-[#F5822A]" />
          Employee &amp; Freelancer Cost Analysis
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Confidential payroll commitments, actual disbursements, and freelancer contract spend.
        </p>
      </div>

      {forbidden ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-[#F4F6F8]">Confidential Payroll Analytics Restricted</h2>
          <p className="text-sm text-[#9AA6B2] mt-1">
            Only authorized Admin and Super Admin roles can access organization-wide payroll analytics.
          </p>
        </div>
      ) : loading || !data ? (
        <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-8 text-center text-[#9AA6B2]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#F5822A]" />
          Loading workforce cost analytics...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
            <p className="text-xs text-[#9AA6B2]">Payroll Committed</p>
            <p className="tabular-nums text-xl font-bold text-[#F4F6F8] mt-1">{formatINR(data.totalCommitted)}</p>
          </div>
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
            <p className="text-xs text-[#9AA6B2]">Actual Payroll Paid</p>
            <p className="tabular-nums text-xl font-bold text-emerald-400 mt-1">{formatINR(data.totalPaid)}</p>
          </div>
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
            <p className="text-xs text-[#9AA6B2]">Freelancer Committed</p>
            <p className="tabular-nums text-xl font-bold text-[#F4F6F8] mt-1">{formatINR(data.freelancerCommitted)}</p>
          </div>
          <div className="rounded-xl border border-[#293442] bg-[#1D2733] p-4">
            <p className="text-xs text-[#9AA6B2]">Freelancer Paid</p>
            <p className="tabular-nums text-xl font-bold text-[#F5822A] mt-1">{formatINR(data.freelancerPaid)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
