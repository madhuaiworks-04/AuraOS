import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createTimeSlotRepo, listTimeSlotsRepo } from '@/lib/server/ops-repo';
import { TimeSlotRecord } from '@/types/phase04';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const all = await listTimeSlotsRepo();
    const visible =
      isAdminOrSuper(actor.role) || isManagerOrAbove(actor.role)
        ? all
        : all.filter((s) => s.employeeId === actor.id);
    return NextResponse.json({ timeSlots: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch time slots.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as Partial<TimeSlotRecord>;
    if (!body.slotDate || !body.startTime || !body.endTime || !body.activityDescription?.trim()) {
      return NextResponse.json(
        { error: 'Date, start time, end time, and activity description are required.' },
        { status: 400 }
      );
    }
    if (body.employeeId && body.employeeId !== actor.id && !isManagerOrAbove(actor.role)) {
      return NextResponse.json(
        { error: 'Only managers or admins can assign time slots to other employees.' },
        { status: 403 }
      );
    }
    const timeSlot = await createTimeSlotRepo(actor, body);
    return NextResponse.json({ timeSlot }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create time slot.');
  }
}
