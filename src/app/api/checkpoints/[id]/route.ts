import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { updateCheckpointRepo } from '@/lib/server/ops-repo';
import { TaskCheckpointRecord } from '@/types/phase04';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const body = (await req.json()) as Partial<TaskCheckpointRecord>;
    if (
      (body.status === 'Approved' || body.status === 'Correction Requested' || body.managerFeedback !== undefined) &&
      !isManagerOrAbove(actor.role)
    ) {
      return NextResponse.json(
        { error: 'Only managers or admins can approve or request checkpoint corrections.' },
        { status: 403 }
      );
    }
    const checkpoint = await updateCheckpointRepo(id, body);
    if (!checkpoint) return NextResponse.json({ error: 'Checkpoint not found.' }, { status: 404 });
    return NextResponse.json({ checkpoint });
  } catch (err) {
    return mapApiError(err, 'Failed to update checkpoint.');
  }
}
