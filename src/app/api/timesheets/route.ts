import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { listTimesheetsRepo } from '@/lib/server/workforce-repo';
import { upsertTimesheetRepo } from '@/lib/server/workforce-mutations';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const isAdmin = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'attendance:read');
    const timesheets = await listTimesheetsRepo(isAdmin ? undefined : actor.id);
    return NextResponse.json({ timesheets });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      weekStartDate?: string;
      totalMinutes?: number;
      status?: 'Draft' | 'Submitted';
    };
    if (!body.weekStartDate || body.totalMinutes === undefined) {
      return NextResponse.json(
        { error: 'weekStartDate and totalMinutes are required.' },
        { status: 400 }
      );
    }
    const timesheet = await upsertTimesheetRepo(
      actor,
      body.weekStartDate,
      Number(body.totalMinutes),
      body.status || 'Submitted'
    );
    return NextResponse.json({ timesheet });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
