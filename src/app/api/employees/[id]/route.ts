import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import {
  archiveEmployeeRepo,
  countActiveSuperAdminsRepo,
  getEmployeeByIdRepo,
  listAttendanceBundleRepo,
  listLeaveRequestsRepo,
  listWorkReportsRepo,
  recordAdminAuditLogRepo,
  updateEmployeeRepo,
} from '@/lib/server/workforce-repo';
import { EmployeeProfile } from '@/types/aura';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const emp = await getEmployeeByIdRepo(id);
    if (!emp) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    const isSelf = actor.id === emp.id;
    const isManagerOf = emp.managerId === actor.id;
    const canReadAll = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'employees:read');

    if (
      !canReadAll &&
      !isSelf &&
      !(hasPermission(actor.role, 'employees:read_team') && isManagerOf)
    ) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    const canSeeSensitive =
      isSelf ||
      isAdminOrSuper(actor.role) ||
      hasPermission(actor.role, 'employees:sensitive');

    const safeProfile: EmployeeProfile = canSeeSensitive
      ? emp
      : {
          ...emp,
          address: undefined,
          emergencyContactName: undefined,
          emergencyContactPhone: undefined,
        };

    const [attBundle, leaves, reports] = await Promise.all([
      listAttendanceBundleRepo(),
      listLeaveRequestsRepo(),
      listWorkReportsRepo(),
    ]);

    return NextResponse.json({
      employee: safeProfile,
      attendance: attBundle.records.filter((a) => a.employeeId === emp.id),
      leaveRequests: leaves.filter((l) => l.employeeId === emp.id),
      workReports: reports.filter((r) => r.employeeId === emp.id),
      auditLogs: attBundle.auditLogs.filter((a) => a.employeeId === emp.id),
      canEdit: isAdminOrSuper(actor.role) || hasPermission(actor.role, 'employees:write'),
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isAdminOrSuper(actor.role) && !hasPermission(actor.role, 'employees:write')) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as Partial<EmployeeProfile> & {
    resendInvite?: boolean;
  };

  try {
    const target = await getEmployeeByIdRepo(id);
    if (!target) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    if (
      (body.role === 'super_admin' || target.role === 'super_admin') &&
      actor.role !== 'super_admin'
    ) {
      await recordAdminAuditLogRepo({
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        targetEmployeeId: target.id,
        targetEmail: target.email,
        action: body.role === 'super_admin' ? 'PROMOTE_TO_SUPER_ADMIN' : 'MODIFY_SUPER_ADMIN',
        previousRole: target.role,
        newRole: body.role ?? target.role,
        result: 'DENIED',
        reason: 'Only Super Admin can grant, revoke, or modify a Super Admin account.',
      });
      return NextResponse.json(
        { error: 'Only Super Admin can grant, revoke, or modify a Super Admin account.' },
        { status: 403 }
      );
    }

    const isTargetActiveSuperAdmin =
      target.role === 'super_admin' &&
      target.accountStatus === 'Active' &&
      target.employmentStatus !== 'Archived';

    const removesActiveSuperAdmin =
      isTargetActiveSuperAdmin &&
      ((body.role !== undefined && body.role !== 'super_admin') ||
        body.accountStatus === 'Deactivated' ||
        body.employmentStatus === 'Archived');

    if (removesActiveSuperAdmin) {
      const activeCount = await countActiveSuperAdminsRepo();
      if (activeCount <= 1) {
        await recordAdminAuditLogRepo({
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          targetEmployeeId: target.id,
          targetEmail: target.email,
          action: 'LAST_SUPER_ADMIN_PROTECTION',
          previousRole: target.role,
          newRole: body.role ?? target.role,
          result: 'DENIED',
          reason: 'Blocked removal or deactivation of the last active Super Admin.',
        });
        return NextResponse.json(
          { error: 'Cannot downgrade, deactivate, or archive the last active Super Admin.' },
          { status: 409 }
        );
      }
    }

    const res = await updateEmployeeRepo(id, body);
    if (!res) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    const roleChanged = body.role !== undefined && body.role !== target.role;
    const statusChanged =
      body.accountStatus !== undefined && body.accountStatus !== target.accountStatus;
    const isAdminTarget =
      target.role === 'super_admin' ||
      target.role === 'admin' ||
      res.employee.role === 'super_admin' ||
      res.employee.role === 'admin';

    if (roleChanged || statusChanged || isAdminTarget) {
      let action = 'ADMIN_PROFILE_UPDATED';
      if (roleChanged) {
        if (res.employee.role === 'super_admin') action = 'PROMOTE_TO_SUPER_ADMIN';
        else if (target.role === 'super_admin') action = 'REVOKE_SUPER_ADMIN';
        else action = 'ROLE_CHANGED';
      } else if (statusChanged) {
        action =
          res.employee.accountStatus === 'Deactivated'
            ? 'ACCOUNT_DEACTIVATED'
            : 'ACCOUNT_REACTIVATED';
      }

      await recordAdminAuditLogRepo({
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        targetEmployeeId: res.employee.id,
        targetEmail: res.employee.email,
        action,
        previousRole: target.role,
        newRole: res.employee.role,
        result: 'SUCCESS',
      });
    }

    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isAdminOrSuper(actor.role) && !hasPermission(actor.role, 'employees:archive')) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === actor.id) {
    return NextResponse.json(
      { error: 'You cannot archive your own active account.' },
      { status: 400 }
    );
  }

  try {
    const target = await getEmployeeByIdRepo(id);
    if (!target) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    if (target.role === 'super_admin' && actor.role !== 'super_admin') {
      await recordAdminAuditLogRepo({
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        targetEmployeeId: target.id,
        targetEmail: target.email,
        action: 'ARCHIVE_SUPER_ADMIN',
        previousRole: target.role,
        newRole: target.role,
        result: 'DENIED',
        reason: 'Only Super Admin can archive a Super Admin account.',
      });
      return NextResponse.json(
        { error: 'Only Super Admin can archive a Super Admin account.' },
        { status: 403 }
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
          action: 'LAST_SUPER_ADMIN_PROTECTION',
          previousRole: target.role,
          newRole: target.role,
          result: 'DENIED',
          reason: 'Blocked archiving of the last active Super Admin.',
        });
        return NextResponse.json(
          { error: 'Cannot archive the last active Super Admin.' },
          { status: 409 }
        );
      }
    }

    const employee = await archiveEmployeeRepo(id, {
      id: actor.id,
      fullName: actor.fullName,
    });
    if (!employee) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    await recordAdminAuditLogRepo({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      targetEmployeeId: employee.id,
      targetEmail: employee.email,
      action: 'EMPLOYEE_ARCHIVED',
      previousRole: target.role,
      newRole: employee.role,
      result: 'SUCCESS',
      reason: 'Moved employee account to Recycle Bin and deactivated login.',
    });

    return NextResponse.json({ employee });
  } catch (err) {
    const msg = (err as Error).message || 'Failed to archive employee.';
    if (msg.startsWith('CONFLICT:')) {
      return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
