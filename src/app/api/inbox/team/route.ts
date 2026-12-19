import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createTeamConversationRepo,
  listTeamConversationsRepo,
} from '@/lib/server/communication-repo';
import type { TeamConversationType } from '@/types/phase07';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const conversations = await listTeamConversationsRepo(actor);
    return NextResponse.json({ conversations });
  } catch (err) {
    return mapApiError(err, 'Failed to load team conversations.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      conversationType?: TeamConversationType;
      title?: string;
      departmentId?: string | null;
      participantIds?: string[];
    };
    if (!body.conversationType || !body.title) {
      return NextResponse.json(
        { error: 'conversationType and title are required.' },
        { status: 400 }
      );
    }
    const conversation = await createTeamConversationRepo(actor, {
      conversationType: body.conversationType,
      title: body.title,
      departmentId: body.departmentId ?? null,
      participantIds: body.participantIds || [],
    });
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create team conversation.');
  }
}
