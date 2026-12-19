import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { listTasksBundleRepo, updateTaskRepo } from '@/lib/server/ops-repo';
import { OpsTaskRecord } from '@/types/phase04';

export async function GET(
  _req: NextRequest,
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

    return NextResponse.json({
      task,
      comments: bundle.comments.filter((c) => c.taskId === id),
      dependencies: bundle.dependencies.filter((d) => d.taskId === id),
      activityLogs: bundle.activityLogs.filter((l) => l.taskId === id),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch task.');
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const bundle = await listTasksBundleRepo();
    const existing = bundle.tasks.find((t) => t.id === id);
    if (!existing) return NextResponse.json({ error: 'Task not found.' }, { status: 404 });

    const canManage = isManagerOrAbove(actor.role);
    if (
      !canManage &&
      existing.createdById !== actor.id &&
      !existing.assigneeIds.includes(actor.id)
    ) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    const body = (await req.json()) as Partial<OpsTaskRecord> & {
      addDependencyTaskId?: string;
    };

    // Employees cannot reassign tasks or change deadlines without manager permission
    if (!canManage && (body.assigneeIds !== undefined || body.dueDate !== undefined)) {
      return NextResponse.json(
        { error: 'Only managers or admins can reassign tasks or modify deadlines.' },
        { status: 403 }
      );
    }

    const task = await updateTaskRepo(actor, id, body, canManage);
    return NextResponse.json({ task });
  } catch (err) {
    return mapApiError(err, 'Failed to update task.');
  }
}
