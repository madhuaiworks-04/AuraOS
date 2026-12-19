import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import {
  getEmployeeByIdRepo,
  recordAdminAuditLogRepo,
  restoreEmployeeRepo,
} from '@/lib/server/workforce-repo';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json(
      { error: 'Only authorized administrators can restore archived employees.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const target = await getEmployeeByIdRepo(id);
    if (!target) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    const restoredRole = target.previousRole || target.role;
    if (
      (target.role === 'super_admin' || restoredRole === 'super_admin') &&
      actor.role !== 'super_admin'
    ) {
      await recordAdminAuditLogRepo({
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        targetEmployeeId: target.id,
        targetEmail: target.email,
        action: 'EMPLOYEE_RESTORED',
        previousRole: target.role,
        newRole: restoredRole,
        result: 'DENIED',
        reason: 'Only Super Admin can restore a Super Admin account.',
      });
      return NextResponse.json(
        { error: 'Only Super Admin can restore a Super Admin account.' },
        { status: 403 }
      );
    }

    const restored = await restoreEmployeeRepo(id);
    if (!restored) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    await recordAdminAuditLogRepo({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      targetEmployeeId: restored.id,
      targetEmail: restored.email,
      action: 'EMPLOYEE_RESTORED',
      previousRole: target.role,
      newRole: restored.role,
      result: 'SUCCESS',
      reason: 'Restored from Recycle Bin; login remains Deactivated pending explicit reactivation.',
    });

    return NextResponse.json({ employee: restored });
  } catch (err) {
    const msg = (err as Error).message || 'Failed to restore employee.';
    if (msg.startsWith('CONFLICT:')) {
      return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
