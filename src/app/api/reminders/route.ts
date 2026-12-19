import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createReminderRepo, listRemindersRepo, withFinanceDevLock } from '@/lib/server/finance-repo';
import { readFinanceDb, writeFinanceDb } from '@/lib/server/finance-store';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const reminders = await listRemindersRepo();
    return NextResponse.json({ reminders });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch reminders.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      invoiceId?: string;
      scheduleStage?: string;
      scheduledDate?: string;
      channel?: 'In-App' | 'Email' | 'WhatsApp';
      conversationNotes?: string;
    };
    if (!body.invoiceId || !body.scheduleStage || !body.scheduledDate) {
      return NextResponse.json(
        { error: 'Invoice, stage, and scheduled date are required.' },
        { status: 400 }
      );
    }
    const reminder = await createReminderRepo(actor, {
      invoiceId: body.invoiceId,
      scheduleStage: body.scheduleStage,
      scheduledDate: body.scheduledDate,
      channel: body.channel || 'In-App',
      conversationNotes: body.conversationNotes,
    });
    return NextResponse.json({ reminder }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to schedule reminder.');
  }
}

export async function PATCH(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      id?: string;
      deliveryStatus?: 'Snoozed' | 'Resolved' | 'Scheduled';
      conversationNotes?: string;
    };
    const updated = await withFinanceDevLock(() => {
      const db = readFinanceDb();
      const rem = db.reminders.find((r) => r.id === body.id);
      if (!rem) return null;
      if (body.deliveryStatus) rem.deliveryStatus = body.deliveryStatus;
      if (body.conversationNotes !== undefined) rem.conversationNotes = body.conversationNotes;
      rem.updatedAt = new Date().toISOString();
      writeFinanceDb(db);
      return rem;
    });
    if (!updated) return NextResponse.json({ error: 'Reminder not found.' }, { status: 404 });
    return NextResponse.json({ reminder: updated });
  } catch (err) {
    return mapApiError(err, 'Failed to update reminder.');
  }
}
