import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import {
  checkEmployeePermanentDeleteDependenciesRepo,
  countActiveSuperAdminsRepo,
  getEmployeeByIdRepo,
  permanentlyDeleteEmployeeRepo,
  recordAdminAuditLogRepo,
} from '@/lib/server/workforce-repo';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (actor.role !== 'super_admin') {
    return NextResponse.json(
      { error: 'Only Super Admins can inspect permanent deletion eligibility.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const target = await getEmployeeByIdRepo(id);
    if (!target) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }
    const check = await checkEmployeePermanentDeleteDependenciesRepo(id);
    return NextResponse.json(check);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || 'Failed to check dependencies.' },
      { status: 503 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  let body: { confirmPermanentDelete?: boolean; reason?: string } = {};
  try {
    body = (await req.json()) as { confirmPermanentDelete?: boolean; reason?: string };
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
        reason: 'Only Super Admin can permanently delete archived employee accounts.',
      });
      return NextResponse.json(
        { error: 'Only Super Admin can permanently delete archived employee accounts.' },
        { status: 403 }
      );
    }

    if (id === actor.id) {
      return NextResponse.json(
        { error: 'You cannot permanently delete your own account.' },
        { status: 400 }
      );
    }

    if (!body.confirmPermanentDelete) {
      return NextResponse.json(
        { error: 'Explicit confirmation (confirmPermanentDelete: true) is required.' },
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
          reason: 'Blocked deletion of the last active Super Admin.',
        });
        return NextResponse.json(
          { error: 'Cannot permanently delete the last active Super Admin.' },
          { status: 409 }
        );
      }
    }

    const { deletedEmployee } = await permanentlyDeleteEmployeeRepo(id);

    await recordAdminAuditLogRepo({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      targetEmployeeId: null,
      targetEmail: deletedEmployee.email,
      action: 'EMPLOYEE_PERMANENTLY_DELETED',
      previousRole: deletedEmployee.previousRole || deletedEmployee.role,
      newRole: null,
      result: 'SUCCESS',
      reason: body.reason?.trim() || 'Permanently deleted unused archived employee from Recycle Bin.',
    });

    return NextResponse.json({
      deleted: true,
      employeeId: deletedEmployee.id,
      email: deletedEmployee.email,
    });
  } catch (err) {
    const msg = (err as Error).message || 'Failed to permanently delete employee.';
    if (msg.startsWith('CONFLICT:')) {
      const reason = msg.slice(9);
      const target = await getEmployeeByIdRepo(id).catch(() => null);
      if (target) {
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
          reason,
        });
      }
      return NextResponse.json({ error: reason }, { status: 409 });
    }
    if (msg.startsWith('NOT_FOUND:')) {
      return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
