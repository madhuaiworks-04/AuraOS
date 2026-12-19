import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { listLeadsRepo, updateLeadRepo } from '@/lib/server/crm-repo';
import { LeadRecord } from '@/types/phase03';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const { leads } = await listLeadsRepo();
    const existing = leads.find((l) => l.id === id);
    if (!existing) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }
    if (!isAdminOrSuper(actor.role) && existing.assignedEmployeeId !== actor.id) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    const body = (await req.json()) as Partial<LeadRecord> & {
      activityNote?: string;
    };
    const lead = await updateLeadRepo(actor, id, body);
    return NextResponse.json({ lead });
  } catch (err) {
    return mapApiError(err, 'Failed to update lead.');
  }
}
