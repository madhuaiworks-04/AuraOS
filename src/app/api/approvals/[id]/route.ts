import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { reviewApprovalRepo } from '@/lib/server/crm-repo';
import { ApprovalStatus } from '@/types/phase03';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      decision?: Extract<ApprovalStatus, 'Approved' | 'Revision Requested' | 'Rejected'>;
      comments?: string;
    };
    if (!body.decision) {
      return NextResponse.json({ error: 'Decision is required.' }, { status: 400 });
    }
    const approval = await reviewApprovalRepo(
      actor,
      id,
      body.decision,
      body.comments || ''
    );
    return NextResponse.json({ approval });
  } catch (err) {
    return mapApiError(err, 'Failed to review approval.');
  }
}
