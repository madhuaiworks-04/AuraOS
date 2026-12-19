import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { searchCommunicationsRepo } from '@/lib/server/communication-repo';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const q = req.nextUrl.searchParams.get('q') || '';
    const results = await searchCommunicationsRepo(actor, q);
    return NextResponse.json(results);
  } catch (err) {
    return mapApiError(err, 'Failed to search communications.');
  }
}
