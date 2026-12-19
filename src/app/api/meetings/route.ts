import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createMeetingRepo, listMeetingsRepo } from '@/lib/server/crm-repo';
import { MeetingRecord } from '@/types/phase03';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const all = await listMeetingsRepo();
    const isAdmin = isAdminOrSuper(actor.role);
    const visible = isAdmin
      ? all
      : all.filter(
          (m) =>
            m.organizerId === actor.id || m.participantIds.includes(actor.id)
        );
    return NextResponse.json({ meetings: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch meetings.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  try {
    const body = (await req.json()) as Partial<MeetingRecord>;
    if (!body.title?.trim() || !body.meetingDate || !body.startTime || !body.endTime) {
      return NextResponse.json(
        { error: 'Meeting title, date, start time, and end time are required.' },
        { status: 400 }
      );
    }
    const meeting = await createMeetingRepo(actor, body);
    return NextResponse.json({ meeting }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to schedule meeting.');
  }
}
