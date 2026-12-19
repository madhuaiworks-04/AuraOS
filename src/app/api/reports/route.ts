import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { listEmployeesRepo, listWorkReportsRepo } from '@/lib/server/workforce-repo';
import {
  addReportFeedbackRepo,
  createWorkReportRepo,
} from '@/lib/server/workforce-mutations';

function mapRepoError(err: unknown) {
  const msg = (err as Error).message || 'Operation failed.';
  if (msg.startsWith('FORBIDDEN:')) return NextResponse.json({ error: msg.slice(10) }, { status: 403 });
  if (msg.startsWith('NOT_FOUND:')) return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
  return NextResponse.json({ error: msg }, { status: 500 });
}

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const [allReports, employees] = await Promise.all([
      listWorkReportsRepo(),
      listEmployeesRepo(),
    ]);

    const canReadAll = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'employees:read');
    const canReadTeam = hasPermission(actor.role, 'reports:read_team');
    const teamIds = new Set(
      employees
        .filter((e) => e.id === actor.id || e.managerId === actor.id)
        .map((e) => e.id)
    );

    const visible = canReadAll
      ? allReports
      : canReadTeam
      ? allReports.filter((r) => teamIds.has(r.employeeId))
      : allReports.filter((r) => r.employeeId === actor.id);

    return NextResponse.json({ reports: visible });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      action: 'submit' | 'feedback';
      summary?: string;
      completedItems?: string[];
      blockers?: string;
      reportId?: string;
      managerFeedback?: string;
    };

    if (body.action === 'submit') {
      if (!body.summary?.trim()) {
        return NextResponse.json(
          { error: 'Work report summary is required.' },
          { status: 400 }
        );
      }
      const report = await createWorkReportRepo(
        actor,
        body.summary,
        body.completedItems || [],
        body.blockers
      );
      return NextResponse.json({ report }, { status: 201 });
    }

    if (body.action === 'feedback') {
      const isAdmin = isAdminOrSuper(actor.role);
      if (!isAdmin && !hasPermission(actor.role, 'reports:feedback')) {
        return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
      }
      if (!body.reportId) {
        return NextResponse.json({ error: 'reportId is required.' }, { status: 400 });
      }
      const report = await addReportFeedbackRepo(
        actor,
        body.reportId,
        body.managerFeedback || '',
        isAdmin
      );
      return NextResponse.json({ report });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err) {
    return mapRepoError(err);
  }
}
