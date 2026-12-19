import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { addTaskCommentRepo, listTasksBundleRepo } from '@/lib/server/ops-repo';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const bundle = await listTasksBundleRepo();
    const task = bundle.tasks.find((t) => t.id === id);
    if (!task) return NextResponse.json({ error: 'Task not found.' }, { status: 404 });

    if (
      !isAdminOrSuper(actor.role) &&
      task.createdById !== actor.id &&
      !task.assigneeIds.includes(actor.id)
    ) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    const body = (await req.json()) as { body?: string; isInternal?: boolean };
    if (!body.body?.trim()) {
      return NextResponse.json({ error: 'Comment body is required.' }, { status: 400 });
    }
    const comment = await addTaskCommentRepo(actor, id, body.body, Boolean(body.isInternal));
    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to add comment.');
  }
}
