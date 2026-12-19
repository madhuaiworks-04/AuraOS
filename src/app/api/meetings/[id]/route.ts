import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { updateMeetingRepo } from '@/lib/server/crm-repo';
import { MeetingRecord } from '@/types/phase03';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  const { id } = await context.params;
  try {
    const body = (await req.json()) as Partial<MeetingRecord>;
    const meeting = await updateMeetingRepo(id, body);
    if (!meeting) {
      return NextResponse.json({ error: 'Meeting not found.' }, { status: 404 });
    }
    return NextResponse.json({ meeting });
  } catch (err) {
    return mapApiError(err, 'Failed to update meeting.');
  }
}
