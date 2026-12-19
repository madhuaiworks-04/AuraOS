import { NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { getForecastScenariosRepo } from '@/lib/server/financial-intelligence-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const scenarios = await getForecastScenariosRepo(actor);
    return NextResponse.json({ scenarios });
  } catch (err) {
    return mapApiError(err, 'Failed to generate financial forecasts.');
  }
}
