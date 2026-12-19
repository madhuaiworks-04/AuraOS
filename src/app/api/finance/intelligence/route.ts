import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { getIntelligenceDashboardRepo } from '@/lib/server/financial-intelligence-repo';
import type { PeriodPreset } from '@/types/phase08';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json(
      { error: 'Financial intelligence dashboard is restricted to authorized administrators.' },
      { status: 403 }
    );
  }
  try {
    const preset = (req.nextUrl.searchParams.get('preset') || 'this_month') as PeriodPreset;
    const start = req.nextUrl.searchParams.get('start') || undefined;
    const end = req.nextUrl.searchParams.get('end') || undefined;
    const data = await getIntelligenceDashboardRepo(actor, preset, start, end);
    return NextResponse.json(data);
  } catch (err) {
    return mapApiError(err, 'Failed to load financial intelligence dashboard.');
  }
}
