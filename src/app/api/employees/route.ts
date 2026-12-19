import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import {
  createEmployeeRepo,
  getEmployeeSummaryMetricsRepo,
  listEmployeesRepo,
  recordAdminAuditLogRepo,
} from '@/lib/server/workforce-repo';
import { EmployeeProfile } from '@/types/aura';

function stripSensitiveFields(emp: EmployeeProfile): EmployeeProfile {
  return {
    ...emp,
    address: undefined,
    emergencyContactName: undefined,
    emergencyContactPhone: undefined,
  };
}

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const today = new Date().toISOString().slice(0, 10);
    const [allEmployees, summary] = await Promise.all([
      listEmployeesRepo(),
      getEmployeeSummaryMetricsRepo(today),
    ]);

    const canReadAll = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'employees:read');
    const canReadTeam = hasPermission(actor.role, 'employees:read_team');
    const canSeeSensitive =
      isAdminOrSuper(actor.role) || hasPermission(actor.role, 'employees:sensitive');

    let visible = allEmployees;
    if (!canReadAll) {
      if (canReadTeam) {
        visible = allEmployees.filter(
          (e) => e.id === actor.id || e.managerId === actor.id
        );
      } else {
        visible = allEmployees.filter((e) => e.id === actor.id);
      }
    }

    const sanitized = visible.map((e) =>
      canSeeSensitive || e.id === actor.id ? e : stripSensitiveFields(e)
    );

    const visibleIds = new Set(sanitized.map((e) => e.id));

    return NextResponse.json({
      employees: sanitized,
      todayAttendance: summary.todayAttendance.filter((a) => visibleIds.has(a.employeeId)),
      pendingLeaveCount: summary.pendingLeaves.filter((l) => visibleIds.has(l.employeeId)).length,
    });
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
    const body = (await req.json()) as Partial<EmployeeProfile> & {
      sendInvite?: boolean;
    };

    if (!body.fullName || !body.email || !body.designation || !body.department) {
      return NextResponse.json(
        { error: 'Full name, email, designation, and department are required.' },
        { status: 400 }
      );
    }

    if (body.role === 'super_admin' && actor.role !== 'super_admin') {
      await recordAdminAuditLogRepo({
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        targetEmployeeId: null,
        targetEmail: body.email.trim().toLowerCase(),
        action: 'CREATE_SUPER_ADMIN',
        previousRole: null,
        newRole: 'super_admin',
        result: 'DENIED',
        reason: 'Only an active Super Admin can create or invite a Super Admin.',
      });
      return NextResponse.json(
        { error: 'Only Super Admin can create or invite a Super Admin.' },
        { status: 403 }
      );
    }

    const result = await createEmployeeRepo({
      ...body,
      createdBy: actor.id,
    });

    if (result.employee.role === 'super_admin' || result.employee.role === 'admin') {
      await recordAdminAuditLogRepo({
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        targetEmployeeId: result.employee.id,
        targetEmail: result.employee.email,
        action:
          result.employee.role === 'super_admin'
            ? 'INVITE_SUPER_ADMIN'
            : 'INVITE_ADMIN',
        previousRole: null,
        newRole: result.employee.role,
        result: 'SUCCESS',
      });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const msg = (err as Error).message || 'Failed to create employee.';
    if (msg.startsWith('CONFLICT:')) {
      return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
