import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import {
  checkInRepo,
  checkOutRepo,
  listAttendanceBundleRepo,
  listEmployeesRepo,
} from '@/lib/server/workforce-repo';
import {
  createCorrectionRepo,
  reviewCorrectionRepo,
} from '@/lib/server/workforce-mutations';
import { AttendanceStatus } from '@/types/aura';

function mapRepoError(err: unknown) {
  const msg = (err as Error).message || 'Operation failed.';
  if (msg.startsWith('CONFLICT:')) return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
  if (msg.startsWith('BAD_REQUEST:')) return NextResponse.json({ error: msg.slice(12) }, { status: 400 });
  if (msg.startsWith('FORBIDDEN:')) return NextResponse.json({ error: msg.slice(10) }, { status: 403 });
  if (msg.startsWith('NOT_FOUND:')) return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
  return NextResponse.json({ error: msg }, { status: 500 });
}

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const [bundle, employees] = await Promise.all([
      listAttendanceBundleRepo(),
      listEmployeesRepo(),
    ]);
    const employeeIdParam = req.nextUrl.searchParams.get('employeeId');

    const canReadAll = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'attendance:read');
    const canReadTeam = hasPermission(actor.role, 'attendance:read_team');

    const teamIds = new Set(
      employees
        .filter((e) => e.id === actor.id || e.managerId === actor.id)
        .map((e) => e.id)
    );

    const filterVisible = <T extends { employeeId: string }>(rows: T[]) => {
      let scoped = rows;
      if (!canReadAll) {
        scoped = canReadTeam
          ? rows.filter((r) => teamIds.has(r.employeeId))
          : rows.filter((r) => r.employeeId === actor.id);
      }
      if (employeeIdParam) {
        scoped = scoped.filter((r) => r.employeeId === employeeIdParam);
      }
      return scoped;
    };

    return NextResponse.json({
      records: filterVisible(bundle.records),
      corrections: filterVisible(bundle.corrections),
      auditLogs: filterVisible(bundle.auditLogs),
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      action: 'check_in' | 'check_out' | 'request_correction' | 'review_correction';
      location?: string;
      notes?: string;
      status?: AttendanceStatus;
      date?: string;
      requestedCheckIn?: string | null;
      requestedCheckOut?: string | null;
      requestedStatus?: AttendanceStatus;
      reason?: string;
      correctionId?: string;
      decision?: 'Approved' | 'Rejected';
      reviewComment?: string;
    };

    const today = body.date || new Date().toISOString().slice(0, 10);

    if (body.action === 'check_in') {
      const record = await checkInRepo(
        actor,
        today,
        body.status || 'Present',
        body.location,
        body.notes
      );
      return NextResponse.json({ record });
    }

    if (body.action === 'check_out') {
      const record = await checkOutRepo(actor, today, body.notes);
      return NextResponse.json({ record });
    }

    if (body.action === 'request_correction') {
      if (!body.reason?.trim()) {
        return NextResponse.json(
          { error: 'Correction reason is required.' },
          { status: 400 }
        );
      }
      const correction = await createCorrectionRepo(
        actor,
        today,
        body.requestedStatus || 'Present',
        body.reason,
        body.requestedCheckIn,
        body.requestedCheckOut
      );
      return NextResponse.json({ correction }, { status: 201 });
    }

    if (body.action === 'review_correction') {
      const canApproveAll =
        isAdminOrSuper(actor.role) || hasPermission(actor.role, 'attendance:approve');
      const canApproveTeam = hasPermission(actor.role, 'attendance:approve_team');

      if (!canApproveAll && !canApproveTeam) {
        return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
      }
      if (!body.correctionId) {
        return NextResponse.json({ error: 'correctionId is required.' }, { status: 400 });
      }

      const correction = await reviewCorrectionRepo(
        actor,
        body.correctionId,
        body.decision || 'Approved',
        body.reviewComment || '',
        canApproveAll
      );
      return NextResponse.json({ correction });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err) {
    return mapRepoError(err);
  }
}
