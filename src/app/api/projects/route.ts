import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createProjectRepo, listProjectsBundleRepo } from '@/lib/server/crm-repo';
import { CrmProjectRecord } from '@/types/phase03';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const bundle = await listProjectsBundleRepo();
    const isAdmin = isAdminOrSuper(actor.role);

    const visibleProjects = isAdmin
      ? bundle.projects
      : bundle.projects.filter(
          (p) =>
            p.projectManagerId === actor.id ||
            bundle.members.some(
              (m) => m.projectId === p.id && m.employeeId === actor.id
            )
        );
    const visibleIds = new Set(visibleProjects.map((p) => p.id));

    return NextResponse.json({
      projects: visibleProjects,
      members: bundle.members.filter((m) => visibleIds.has(m.projectId)),
      milestones: bundle.milestones.filter((ms) => visibleIds.has(ms.projectId)),
      deliverables: bundle.deliverables.filter((d) => visibleIds.has(d.projectId)),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch projects.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as Partial<CrmProjectRecord> & {
      memberIds?: string[];
    };
    if (
      !body.name?.trim() ||
      !body.clientId ||
      !body.category?.trim() ||
      !body.startDate ||
      !body.deadline
    ) {
      return NextResponse.json(
        { error: 'Project name, client, category, start date, and deadline are required.' },
        { status: 400 }
      );
    }
    const project = await createProjectRepo(actor, body);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create project.');
  }
}
