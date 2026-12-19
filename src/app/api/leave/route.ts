import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import {
  listEmployeesRepo,
  listLeaveBalancesRepo,
  listLeaveRequestsRepo,
} from '@/lib/server/workforce-repo';
import {
  createLeaveRequestRepo,
  reviewLeaveRequestRepo,
} from '@/lib/server/workforce-mutations';

function mapRepoError(err: unknown) {
  const msg = (err as Error).message || 'Operation failed.';
  if (msg.startsWith('CONFLICT:')) return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
  if (msg.startsWith('BAD_REQUEST:')) return NextResponse.json({ error: msg.slice(12) }, { status: 400 });
  if (msg.startsWith('FORBIDDEN:')) return NextResponse.json({ error: msg.slice(10) }, { status: 403 });
  if (msg.startsWith('NOT_FOUND:')) return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
  return NextResponse.json({ error: msg }, { status: 500 });
}

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const canReadAll = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'employees:read');
  const canReadTeam = hasPermission(actor.role, 'employees:read_team');
  if (!canReadAll && !canReadTeam && !hasPermission(actor.role, 'self:leave')) {
    return NextResponse.json(
      { error: 'Leave access is not enabled for your role.' },
      { status: 403 }
    );
  }

  try {
    const [allLeaves, employees, balances] = await Promise.all([
      listLeaveRequestsRepo(),
      listEmployeesRepo(),
      listLeaveBalancesRepo(actor.id),
    ]);

    const teamIds = new Set(
      employees
        .filter((e) => e.id === actor.id || e.managerId === actor.id)
        .map((e) => e.id)
    );

    const visible = canReadAll
      ? allLeaves
      : canReadTeam
      ? allLeaves.filter((l) => teamIds.has(l.employeeId))
      : allLeaves.filter((l) => l.employeeId === actor.id);

    return NextResponse.json({ leaveRequests: visible, balances });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      action: 'apply' | 'review';
      leaveType?: 'Annual' | 'Sick' | 'Personal' | 'Unpaid';
      startDate?: string;
      endDate?: string;
      days?: number;
      reason?: string;
      leaveId?: string;
      decision?: 'Approved' | 'Rejected';
      reviewComment?: string;
    };

    if (body.action === 'apply') {
      if (!isAdminOrSuper(actor.role) && !hasPermission(actor.role, 'self:leave')) {
        return NextResponse.json(
          { error: 'Leave requests are not enabled for your role.' },
          { status: 403 }
        );
      }
      if (!body.startDate || !body.endDate || !body.reason?.trim()) {
        return NextResponse.json(
          { error: 'Start date, end date, and reason are required.' },
          { status: 400 }
        );
      }
      if (body.endDate < body.startDate) {
        return NextResponse.json(
          { error: 'End date must be greater than or equal to start date.' },
          { status: 400 }
        );
      }
      const requestedDays = Number(body.days ?? 1);
      if (!Number.isFinite(requestedDays) || requestedDays <= 0) {
        return NextResponse.json(
          { error: 'Leave duration must be greater than 0.' },
          { status: 400 }
        );
      }

      const leave = await createLeaveRequestRepo(
        actor,
        body.leaveType || 'Annual',
        body.startDate,
        body.endDate,
        requestedDays,
        body.reason
      );
      return NextResponse.json({ leave }, { status: 201 });
    }

    if (body.action === 'review') {
      const canApproveAll =
        isAdminOrSuper(actor.role) || hasPermission(actor.role, 'leave:approve');
      const canApproveTeam = hasPermission(actor.role, 'leave:approve_team');

      if (!canApproveAll && !canApproveTeam) {
        return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
      }
      if (!body.leaveId) {
        return NextResponse.json({ error: 'leaveId is required.' }, { status: 400 });
      }

      const leave = await reviewLeaveRequestRepo(
        actor,
        body.leaveId,
        body.decision || 'Approved',
        body.reviewComment || '',
        canApproveAll
      );
      return NextResponse.json({ leave });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err) {
    return mapRepoError(err);
  }
}
