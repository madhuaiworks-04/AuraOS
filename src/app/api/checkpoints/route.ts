import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createCheckpointRepo, listCheckpointsRepo } from '@/lib/server/ops-repo';
import { TaskCheckpointRecord } from '@/types/phase04';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const all = await listCheckpointsRepo();
    const visible = isAdminOrSuper(actor.role) || isManagerOrAbove(actor.role)
      ? all
      : all.filter((c) => c.employeeId === actor.id);
    return NextResponse.json({ checkpoints: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch checkpoints.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Only managers or admins can create checkpoints.' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as Partial<TaskCheckpointRecord>;
    if (!body.taskId || !body.title?.trim() || !body.targetDate) {
      return NextResponse.json(
        { error: 'Task, checkpoint title, and target date are required.' },
        { status: 400 }
      );
    }
    const checkpoint = await createCheckpointRepo(body);
    return NextResponse.json({ checkpoint }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create checkpoint.');
  }
}
