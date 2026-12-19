import { NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { getMarketingOverviewRepo } from '@/lib/server/marketing-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const overview = await getMarketingOverviewRepo(actor);
    return NextResponse.json(overview);
  } catch (err) {
    return mapApiError(err, 'Failed to load marketing overview.');
  }
}
