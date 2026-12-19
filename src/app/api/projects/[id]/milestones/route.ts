import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createMilestoneRepo, listProjectsBundleRepo } from '@/lib/server/crm-repo';
import { ProjectMilestoneRecord } from '@/types/phase03';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const bundle = await listProjectsBundleRepo();
    const proj = bundle.projects.find((p) => p.id === id);
    if (!proj) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const isAdmin = isAdminOrSuper(actor.role);
    const isMember =
      proj.projectManagerId === actor.id ||
      bundle.members.some((m) => m.projectId === id && m.employeeId === actor.id);
    if (!isAdmin && !isMember) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    return NextResponse.json({
      milestones: bundle.milestones.filter((m) => m.projectId === id),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch milestones.');
  }
}

export async function POST(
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
    const body = (await req.json()) as Partial<ProjectMilestoneRecord>;
    if (!body.name?.trim() || !body.dueDate) {
      return NextResponse.json(
        { error: 'Milestone name and due date are required.' },
        { status: 400 }
      );
    }
    const milestone = await createMilestoneRepo(id, body);
    return NextResponse.json({ milestone }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create milestone.');
  }
}
