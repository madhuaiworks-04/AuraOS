import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { listWorkSchedulesRepo } from '@/lib/server/workforce-repo';
import { upsertWorkScheduleRepo } from '@/lib/server/workforce-mutations';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const isAdmin = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'employees:read');
    const schedules = await listWorkSchedulesRepo(isAdmin ? undefined : actor.id);
    return NextResponse.json({ schedules });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role) && !hasPermission(actor.role, 'employees:write')) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      employeeId?: string;
      dayOfWeek?: number;
      startTime?: string;
      endTime?: string;
      isRemote?: boolean;
      isWorkingDay?: boolean;
    };
    if (!body.employeeId || body.dayOfWeek === undefined) {
      return NextResponse.json(
        { error: 'employeeId and dayOfWeek are required.' },
        { status: 400 }
      );
    }
    const schedule = await upsertWorkScheduleRepo({
      employeeId: body.employeeId,
      dayOfWeek: body.dayOfWeek,
      startTime: body.startTime || '09:00',
      endTime: body.endTime || '18:00',
      isRemote: Boolean(body.isRemote),
      isWorkingDay: body.isWorkingDay !== false,
    });
    return NextResponse.json({ schedule });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
