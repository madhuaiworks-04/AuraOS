import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createClientRepo,
  listClientsRepo,
  listProjectsBundleRepo,
} from '@/lib/server/crm-repo';
import { ClientRecord } from '@/types/phase03';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const [allClients, projBundle] = await Promise.all([
      listClientsRepo(),
      listProjectsBundleRepo(),
    ]);

    const isAdmin = isAdminOrSuper(actor.role);
    const assignedProjectClientIds = new Set(
      projBundle.projects
        .filter((p) =>
          projBundle.members.some(
            (m) => m.projectId === p.id && m.employeeId === actor.id
          )
        )
        .map((p) => p.clientId)
    );

    const visible = isAdmin
      ? allClients
      : allClients.filter(
          (c) =>
            c.assignedAccountManagerId === actor.id ||
            assignedProjectClientIds.has(c.id)
        );

    return NextResponse.json({ clients: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch clients.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as Partial<ClientRecord>;
    if (!body.companyName?.trim() || !body.contactPerson?.trim() || !body.email?.trim() || !body.businessCategory?.trim()) {
      return NextResponse.json(
        { error: 'Company name, contact person, email, and category are required.' },
        { status: 400 }
      );
    }
    const client = await createClientRepo({
      ...body,
      assignedAccountManagerId: body.assignedAccountManagerId || actor.id,
    });
    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create client.');
  }
}
