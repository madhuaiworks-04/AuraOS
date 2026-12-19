import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { readOpsDb, writeOpsDb } from '@/lib/server/ops-store';
import { assertPersistenceReady } from '@/lib/server/workforce-repo';
import { getSupabaseAdminClient } from '@/lib/supabase/client';
import { SiteVisitStatus } from '@/types/phase04';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    assertPersistenceReady();
    const body = (await req.json()) as {
      status?: SiteVisitStatus;
      visitNotes?: string;
      followUpActions?: string;
    };
    const admin = getSupabaseAdminClient();
    const now = new Date().toISOString();

    if (admin) {
      const { data: existing } = await admin.from('site_visits').select('*').eq('id', id).maybeSingle();
      if (!existing) return NextResponse.json({ error: 'Site visit not found.' }, { status: 404 });
      if (existing.assigned_employee_id !== actor.id && !isManagerOrAbove(actor.role)) {
        return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
      }
      const { data, error } = await admin
        .from('site_visits')
        .update({
          status: body.status ?? existing.status,
          visit_notes: body.visitNotes ?? existing.visit_notes,
          follow_up_actions: body.followUpActions ?? existing.follow_up_actions,
          updated_at: now,
        })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error('Failed to update site visit.');
      return NextResponse.json({ siteVisit: data });
    }

    const db = readOpsDb();
    const sv = db.siteVisits.find((s) => s.id === id);
    if (!sv) return NextResponse.json({ error: 'Site visit not found.' }, { status: 404 });
    if (sv.assignedEmployeeId !== actor.id && !isManagerOrAbove(actor.role)) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }
    if (body.status) sv.status = body.status;
    if (body.visitNotes !== undefined) sv.visitNotes = body.visitNotes;
    if (body.followUpActions !== undefined) sv.followUpActions = body.followUpActions;
    sv.updatedAt = now;
    writeOpsDb(db);
    return NextResponse.json({ siteVisit: sv });
  } catch (err) {
    return mapApiError(err, 'Failed to update site visit.');
  }
}
