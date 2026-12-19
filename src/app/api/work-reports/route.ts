import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createExtendedWorkReportRepo,
  listExtendedWorkReportsRepo,
} from '@/lib/server/ops-repo';
import { listEmployeesRepo } from '@/lib/server/workforce-repo';
import { ExtendedWorkReport } from '@/types/phase04';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const [all, employees] = await Promise.all([
      listExtendedWorkReportsRepo(),
      listEmployeesRepo(),
    ]);
    const isAdmin = isAdminOrSuper(actor.role);
    const isMgr = isManagerOrAbove(actor.role);
    const teamIds = new Set(
      employees.filter((e) => e.id === actor.id || e.managerId === actor.id).map((e) => e.id)
    );
    const visible = isAdmin
      ? all
      : isMgr
      ? all.filter((r) => teamIds.has(r.employeeId))
      : all.filter((r) => r.employeeId === actor.id);
    return NextResponse.json({ workReports: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch work reports.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as Partial<ExtendedWorkReport>;
    if (!body.summary?.trim()) {
      return NextResponse.json({ error: 'Work report summary is required.' }, { status: 400 });
    }
    const workReport = await createExtendedWorkReportRepo(actor, body);
    return NextResponse.json({ workReport }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to submit daily work report.');
  }
}
