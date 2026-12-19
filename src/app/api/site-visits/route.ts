import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createSiteVisitRepo, listSiteVisitsRepo } from '@/lib/server/ops-repo';
import { SiteVisitRecord } from '@/types/phase04';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const all = await listSiteVisitsRepo();
    const visible =
      isAdminOrSuper(actor.role) || isManagerOrAbove(actor.role)
        ? all
        : all.filter((s) => s.assignedEmployeeId === actor.id);
    return NextResponse.json({ siteVisits: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch site visits.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Only managers or admins can schedule site visits.' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as Partial<SiteVisitRecord>;
    if (!body.title?.trim() || !body.location?.trim() || !body.visitDate || !body.startTime || !body.endTime || !body.purpose?.trim()) {
      return NextResponse.json(
        { error: 'Title, location, date, start/end times, and purpose are required.' },
        { status: 400 }
      );
    }
    const siteVisit = await createSiteVisitRepo(actor, body);
    return NextResponse.json({ siteVisit }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to schedule site visit.');
  }
}
