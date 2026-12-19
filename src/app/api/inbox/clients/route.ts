import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createClientConversationRepo,
  listClientConversationsRepo,
} from '@/lib/server/communication-repo';
import type { ConversationPriority } from '@/types/phase07';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json(
      { error: 'Client communication hub is restricted to authorized managers and administrators.' },
      { status: 403 }
    );
  }
  try {
    const clientId = req.nextUrl.searchParams.get('clientId') || undefined;
    const conversations = await listClientConversationsRepo(actor, clientId);
    return NextResponse.json({ conversations });
  } catch (err) {
    return mapApiError(err, 'Failed to load client conversations.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json(
      { error: 'Client communication hub is restricted to authorized managers and administrators.' },
      { status: 403 }
    );
  }
  try {
    const body = (await req.json()) as {
      clientId?: string;
      projectId?: string | null;
      meetingId?: string | null;
      subject?: string;
      priority?: ConversationPriority;
      assignedToId?: string | null;
      followUpDate?: string | null;
    };
    if (!body.clientId || !body.subject) {
      return NextResponse.json(
        { error: 'clientId and subject are required.' },
        { status: 400 }
      );
    }
    const conversation = await createClientConversationRepo(actor, {
      clientId: body.clientId,
      projectId: body.projectId ?? null,
      meetingId: body.meetingId ?? null,
      subject: body.subject,
      priority: body.priority,
      assignedToId: body.assignedToId ?? null,
      followUpDate: body.followUpDate ?? null,
    });
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create client conversation.');
  }
}
