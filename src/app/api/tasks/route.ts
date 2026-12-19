import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createTaskRepo, listTasksBundleRepo } from '@/lib/server/ops-repo';
import { OpsTaskRecord } from '@/types/phase04';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const bundle = await listTasksBundleRepo();
    const isAdmin = isAdminOrSuper(actor.role);
    const visibleTasks = isAdmin
      ? bundle.tasks
      : bundle.tasks.filter(
          (t) => t.createdById === actor.id || t.assigneeIds.includes(actor.id)
        );
    const visibleIds = new Set(visibleTasks.map((t) => t.id));

    return NextResponse.json({
      tasks: visibleTasks,
      dependencies: bundle.dependencies.filter((d) => visibleIds.has(d.taskId)),
      comments: bundle.comments.filter((c) => visibleIds.has(c.taskId)),
      activityLogs: bundle.activityLogs.filter((l) => visibleIds.has(l.taskId)),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch tasks.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as Partial<OpsTaskRecord> & {
      dependsOnTaskId?: string;
    };
    if (!body.title?.trim()) {
      return NextResponse.json({ error: 'Task title is required.' }, { status: 400 });
    }

    // Only managers/admins can assign tasks to other employees
    if (
      body.assigneeIds &&
      body.assigneeIds.some((id) => id !== actor.id) &&
      !isManagerOrAbove(actor.role)
    ) {
      return NextResponse.json(
        { error: 'Only managers or admins can assign tasks to other employees.' },
        { status: 403 }
      );
    }

    const task = await createTaskRepo(actor, body);
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create task.');
  }
}
