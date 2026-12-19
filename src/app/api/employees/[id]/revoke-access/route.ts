import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import {
  countActiveSuperAdminsRepo,
  getEmployeeByIdRepo,
  recordAdminAuditLogRepo,
  revokeEmployeeAuthAccessRepo,
} from '@/lib/server/workforce-repo';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  let body: { confirmRevokeAuth?: boolean; reason?: string } = {};
  try {
    body = (await req.json()) as { confirmRevokeAuth?: boolean; reason?: string };
  } catch {
    body = {};
  }

  try {
    const target = await getEmployeeByIdRepo(id);
    if (!target) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    if (actor.role !== 'super_admin') {
      await recordAdminAuditLogRepo({
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        targetEmployeeId: target.id,
        targetEmail: target.email,
        action: 'EMPLOYEE_DELETION_DENIED',
        previousRole: target.role,
        newRole: null,
        result: 'DENIED',
        reason: 'Only Super Admin can permanently revoke an archived employee Auth identity.',
      });
      return NextResponse.json(
        { error: 'Only Super Admin can permanently revoke an archived employee Auth identity.' },
        { status: 403 }
      );
    }

    if (id === actor.id) {
      return NextResponse.json(
        { error: 'You cannot revoke your own active Auth identity.' },
        { status: 400 }
      );
    }

    if (!body.confirmRevokeAuth) {
      return NextResponse.json(
        { error: 'Explicit confirmation (confirmRevokeAuth: true) is required.' },
        { status: 400 }
      );
    }

    if (
      target.role === 'super_admin' &&
      target.accountStatus === 'Active' &&
      target.employmentStatus !== 'Archived'
    ) {
      const activeCount = await countActiveSuperAdminsRepo();
      if (activeCount <= 1) {
        return NextResponse.json(
          { error: 'Cannot revoke Auth identity of the last active Super Admin.' },
          { status: 409 }
        );
      }
    }

    const { employee, authDeleted } = await revokeEmployeeAuthAccessRepo(id);

    await recordAdminAuditLogRepo({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      targetEmployeeId: employee.id,
      targetEmail: employee.email,
      action: 'EMPLOYEE_AUTH_ACCESS_REVOKED',
      previousRole: target.role,
      newRole: employee.role,
      result: 'SUCCESS',
      reason:
        body.reason?.trim() ||
        'Revoked Supabase Auth login identity while preserving archived employee and historical records.',
    });

    return NextResponse.json({ employee, authDeleted });
  } catch (err) {
    const msg = (err as Error).message || 'Failed to revoke Auth access.';
    if (msg.startsWith('CONFLICT:')) {
      return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
    }
    if (msg.startsWith('NOT_FOUND:')) {
      return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
