import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { convertLeadToClientRepo } from '@/lib/server/crm-repo';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const client = await convertLeadToClientRepo(actor, id);
    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Lead conversion failed.');
  }
}
