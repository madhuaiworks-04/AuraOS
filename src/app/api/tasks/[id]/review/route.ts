import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { addTaskCommentRepo, completeTaskRepo, updateTaskRepo } from '@/lib/server/ops-repo';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Only managers or admins can review tasks.' }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      decision?: 'Approved' | 'Changes Requested';
      feedback?: string;
    };
    if (body.feedback?.trim()) {
      await addTaskCommentRepo(actor, id, `Review (${body.decision}): ${body.feedback}`, true);
    }
    if (body.decision === 'Approved') {
      const task = await completeTaskRepo(actor, id, 'Approved in review', true);
      return NextResponse.json({ task });
    }
    const task = await updateTaskRepo(actor, id, { status: 'In Progress' }, true);
    return NextResponse.json({ task });
  } catch (err) {
    return mapApiError(err, 'Task review failed.');
  }
}
