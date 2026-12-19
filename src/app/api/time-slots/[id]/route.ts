import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { readOpsDb, writeOpsDb } from '@/lib/server/ops-store';
import { assertPersistenceReady } from '@/lib/server/workforce-repo';
import { getSupabaseAdminClient } from '@/lib/supabase/client';
import { TimeSlotStatus } from '@/types/phase04';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    assertPersistenceReady();
    const body = (await req.json()) as { status?: TimeSlotStatus; activityDescription?: string };
    const admin = getSupabaseAdminClient();
    const now = new Date().toISOString();

    if (admin) {
      const { data: existing } = await admin.from('time_slots').select('*').eq('id', id).maybeSingle();
      if (!existing) return NextResponse.json({ error: 'Time slot not found.' }, { status: 404 });
      if (existing.employee_id !== actor.id && !isManagerOrAbove(actor.role)) {
        return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
      }
      const { data, error } = await admin
        .from('time_slots')
        .update({
          status: body.status ?? existing.status,
          activity_description: body.activityDescription ?? existing.activity_description,
          updated_at: now,
        })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error('Failed to update time slot.');
      return NextResponse.json({ timeSlot: data });
    }

    const db = readOpsDb();
    const slot = db.timeSlots.find((s) => s.id === id);
    if (!slot) return NextResponse.json({ error: 'Time slot not found.' }, { status: 404 });
    if (slot.employeeId !== actor.id && !isManagerOrAbove(actor.role)) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }
    if (body.status) slot.status = body.status;
    if (body.activityDescription) slot.activityDescription = body.activityDescription;
    slot.updatedAt = now;
    writeOpsDb(db);
    return NextResponse.json({ timeSlot: slot });
  } catch (err) {
    return mapApiError(err, 'Failed to update time slot.');
  }
}
