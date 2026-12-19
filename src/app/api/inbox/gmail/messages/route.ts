import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  listEmailThreadsRepo,
  sendGmailMessageRepo,
} from '@/lib/server/communication-repo';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const folder = req.nextUrl.searchParams.get('folder') || undefined;
    const threads = await listEmailThreadsRepo(actor, folder);
    return NextResponse.json({ threads });
  } catch (err) {
    return mapApiError(err, 'Failed to load email threads.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      to?: string;
      subject?: string;
      body?: string;
      threadId?: string;
    };
    if (!body.to || !body.subject || !body.body) {
      return NextResponse.json(
        { error: 'to, subject, and body are required.' },
        { status: 400 }
      );
    }
    const result = await sendGmailMessageRepo(actor, {
      to: body.to,
      subject: body.subject,
      body: body.body,
      threadId: body.threadId,
    });
    return NextResponse.json({ sent: true, messageId: result.id, threadId: result.threadId });
  } catch (err) {
    return mapApiError(err, 'Failed to send Gmail message.');
  }
}
