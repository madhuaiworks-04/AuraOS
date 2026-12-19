import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { getContentHistoryRepo, listContentItemsRepo } from '@/lib/server/marketing-repo';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const { id } = await context.params;
    const visible = await listContentItemsRepo(actor);
    if (!visible.some((c) => c.id === id)) {
      return NextResponse.json(
        { error: 'Content item not found or access denied.' },
        { status: 404 }
      );
    }
    const history = await getContentHistoryRepo(id);
    return NextResponse.json(history);
  } catch (err) {
    return mapApiError(err, 'Failed to load content history.');
  }
}
