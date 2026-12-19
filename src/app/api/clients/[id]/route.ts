import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  listApprovalsBundleRepo,
  listClientsRepo,
  listMeetingsRepo,
  listProjectsBundleRepo,
  updateClientRepo,
} from '@/lib/server/crm-repo';
import { ClientRecord } from '@/types/phase03';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const [clients, projBundle, meetings, appBundle] = await Promise.all([
      listClientsRepo(),
      listProjectsBundleRepo(),
      listMeetingsRepo(),
      listApprovalsBundleRepo(),
    ]);

    const client = clients.find((c) => c.id === id);
    if (!client) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    const isAdmin = isAdminOrSuper(actor.role);
    const hasProjectAccess = projBundle.projects.some(
      (p) =>
        p.clientId === id &&
        (p.projectManagerId === actor.id ||
          projBundle.members.some(
            (m) => m.projectId === p.id && m.employeeId === actor.id
          ))
    );

    if (
      !isAdmin &&
      client.assignedAccountManagerId !== actor.id &&
      !hasProjectAccess
    ) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    return NextResponse.json({
      client,
      projects: projBundle.projects.filter((p) => p.clientId === id),
      deliverables: projBundle.deliverables.filter((d) => d.clientId === id),
      meetings: meetings.filter((m) => m.clientId === id),
      approvals: appBundle.approvals.filter((a) => a.clientId === id),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to load client profile.');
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
    const body = (await req.json()) as Partial<ClientRecord>;
    const client = await updateClientRepo(id, body);
    if (!client) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }
    return NextResponse.json({ client });
  } catch (err) {
    return mapApiError(err, 'Failed to update client.');
  }
}
