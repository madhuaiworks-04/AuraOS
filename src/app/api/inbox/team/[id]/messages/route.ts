import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  listTeamMessagesRepo,
  sendTeamMessageRepo,
} from '@/lib/server/communication-repo';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const { id } = await context.params;
    const messages = await listTeamMessagesRepo(actor, id);
    return NextResponse.json({ messages });
  } catch (err) {
    return mapApiError(err, 'Failed to load team messages.');
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      body?: string;
      parentMessageId?: string | null;
      mentions?: string[];
    };
    if (!body.body) {
      return NextResponse.json({ error: 'Message body is required.' }, { status: 400 });
    }
    const message = await sendTeamMessageRepo(actor, {
      conversationId: id,
      body: body.body,
      parentMessageId: body.parentMessageId ?? null,
      mentions: body.mentions,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to send team message.');
  }
}
