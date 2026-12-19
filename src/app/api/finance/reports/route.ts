import { NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { getFinancialReportsSummaryRepo } from '@/lib/server/finance-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can access financial reports.' }, { status: 403 });
  }
  try {
    const summary = await getFinancialReportsSummaryRepo();
    return NextResponse.json(summary);
  } catch (err) {
    return mapApiError(err, 'Failed to generate financial reports.');
  }
}
