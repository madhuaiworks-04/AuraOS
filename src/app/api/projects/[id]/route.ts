import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  listApprovalsBundleRepo,
  listMeetingsRepo,
  listProjectsBundleRepo,
  updateProjectRepo,
} from '@/lib/server/crm-repo';
import { CrmProjectRecord } from '@/types/phase03';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const [bundle, meetings, appBundle] = await Promise.all([
      listProjectsBundleRepo(),
      listMeetingsRepo(),
      listApprovalsBundleRepo(),
    ]);

    const project = bundle.projects.find((p) => p.id === id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const members = bundle.members.filter((m) => m.projectId === id);
    const isAdmin = isAdminOrSuper(actor.role);
    const isMember =
      project.projectManagerId === actor.id ||
      members.some((m) => m.employeeId === actor.id);

    if (!isAdmin && !isMember) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    const deliverables = bundle.deliverables.filter((d) => d.projectId === id);
    const delIds = new Set(deliverables.map((d) => d.id));

    return NextResponse.json({
      project,
      members,
      milestones: bundle.milestones.filter((m) => m.projectId === id),
      deliverables,
      versions: bundle.versions.filter((v) => delIds.has(v.deliverableId)),
      meetings: meetings.filter((m) => m.projectId === id),
      approvals: appBundle.approvals.filter((a) => a.projectId === id),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to load project.');
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const body = (await req.json()) as Partial<CrmProjectRecord> & {
      addMemberId?: string;
      removeMemberId?: string;
      responsibility?: string;
    };
    const project = await updateProjectRepo(id, body);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    return NextResponse.json({ project });
  } catch (err) {
    return mapApiError(err, 'Failed to update project.');
  }
}
