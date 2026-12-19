import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  addInternalNoteRepo,
  listClientConversationDetailsRepo,
  updateClientConversationRepo,
} from '@/lib/server/communication-repo';
import type { ClientConversationStatus, ConversationPriority } from '@/types/phase07';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const { id } = await context.params;
    const details = await listClientConversationDetailsRepo(actor, id);
    return NextResponse.json(details);
  } catch (err) {
    return mapApiError(err, 'Failed to load client conversation details.');
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      status?: ClientConversationStatus;
      priority?: ConversationPriority;
      assignedToId?: string | null;
      followUpDate?: string | null;
      isStarred?: boolean;
    };
    const conversation = await updateClientConversationRepo(actor, id, body);
    return NextResponse.json({ conversation });
  } catch (err) {
    return mapApiError(err, 'Failed to update client conversation.');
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
    const body = (await req.json()) as { noteBody?: string };
    if (!body.noteBody) {
      return NextResponse.json({ error: 'noteBody is required.' }, { status: 400 });
    }
    const note = await addInternalNoteRepo(actor, {
      entityType: 'client_conversation',
      entityId: id,
      noteBody: body.noteBody,
    });
    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to add internal note.');
  }
}
