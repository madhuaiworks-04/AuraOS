import { NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { getProjectProfitabilityRepo } from '@/lib/server/financial-intelligence-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const data = await getProjectProfitabilityRepo(actor);
    return NextResponse.json(data);
  } catch (err) {
    return mapApiError(err, 'Failed to load project profitability.');
  }
}
