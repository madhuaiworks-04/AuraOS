import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createDeliverableRepo, listProjectsBundleRepo } from '@/lib/server/crm-repo';
import { ProjectDeliverableRecord } from '@/types/phase03';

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

    const deliverables = bundle.deliverables.filter((d) => d.projectId === id);
    const delIds = new Set(deliverables.map((d) => d.id));
    return NextResponse.json({
      deliverables,
      versions: bundle.versions.filter((v) => delIds.has(v.deliverableId)),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch deliverables.');
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const body = (await req.json()) as Partial<ProjectDeliverableRecord>;
    if (!body.name?.trim() || !body.dueDate) {
      return NextResponse.json(
        { error: 'Deliverable name and due date are required.' },
        { status: 400 }
      );
    }
    const deliverable = await createDeliverableRepo(actor, id, body);
    return NextResponse.json({ deliverable }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create deliverable.');
  }
}
