import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createLeadRepo, listLeadsRepo } from '@/lib/server/crm-repo';
import { LeadRecord } from '@/types/phase03';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const bundle = await listLeadsRepo();
    const isAdmin = isAdminOrSuper(actor.role);
    const visibleLeads = isAdmin
      ? bundle.leads
      : bundle.leads.filter((l) => l.assignedEmployeeId === actor.id);
    const visibleIds = new Set(visibleLeads.map((l) => l.id));

    return NextResponse.json({
      leads: visibleLeads,
      activities: bundle.activities.filter((a) => visibleIds.has(a.leadId)),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch leads.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as Partial<LeadRecord>;
    if (
      !body.contactName?.trim() ||
      !body.businessName?.trim() ||
      !body.email?.trim() ||
      !body.serviceInterested?.trim()
    ) {
      return NextResponse.json(
        { error: 'Contact name, business name, email, and service are required.' },
        { status: 400 }
      );
    }
    const lead = await createLeadRepo(actor, body);
    return NextResponse.json({ lead }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create lead.');
  }
}
