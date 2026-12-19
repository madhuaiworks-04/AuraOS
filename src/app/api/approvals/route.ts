import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createApprovalRepo,
  listApprovalsBundleRepo,
  listProjectsBundleRepo,
} from '@/lib/server/crm-repo';
import { ApprovalType } from '@/types/phase03';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const [appBundle, projBundle] = await Promise.all([
      listApprovalsBundleRepo(),
      listProjectsBundleRepo(),
    ]);

    const isAdmin = isAdminOrSuper(actor.role);
    const memberProjectIds = new Set(
      projBundle.projects
        .filter(
          (p) =>
            p.projectManagerId === actor.id ||
            projBundle.members.some(
              (m) => m.projectId === p.id && m.employeeId === actor.id
            )
        )
        .map((p) => p.id)
    );

    const visibleApprovals = isAdmin
      ? appBundle.approvals
      : appBundle.approvals.filter(
          (a) => a.submittedBy === actor.id || memberProjectIds.has(a.projectId)
        );
    const visibleIds = new Set(visibleApprovals.map((a) => a.id));

    return NextResponse.json({
      approvals: visibleApprovals,
      history: appBundle.history.filter((h) => visibleIds.has(h.approvalId)),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch approvals.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      clientId?: string;
      projectId?: string;
      deliverableId?: string | null;
      milestoneId?: string | null;
      approvalType?: ApprovalType;
      title?: string;
      submittedVersion?: number;
    };
    if (!body.clientId || !body.projectId || !body.title?.trim() || !body.approvalType) {
      return NextResponse.json(
        { error: 'Client, project, approval type, and title are required.' },
        { status: 400 }
      );
    }
    const approval = await createApprovalRepo(actor, {
      clientId: body.clientId,
      projectId: body.projectId,
      deliverableId: body.deliverableId,
      milestoneId: body.milestoneId,
      approvalType: body.approvalType,
      title: body.title,
      submittedVersion: body.submittedVersion,
    });
    return NextResponse.json({ approval }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to submit approval request.');
  }
}
