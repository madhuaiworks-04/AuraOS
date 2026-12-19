import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { listInvoicesRepo, withFinanceDevLock } from '@/lib/server/finance-repo';
import { readFinanceDb, writeFinanceDb } from '@/lib/server/finance-store';
import { InvoiceStatus } from '@/types/phase05';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  const { id } = await context.params;
  try {
    const invoices = await listInvoicesRepo();
    const invoice = invoices.find((i) => i.id === id);
    if (!invoice) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 });
    return NextResponse.json({ invoice });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch invoice.');
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can modify invoices.' }, { status: 403 });
  }
  const { id } = await context.params;
  try {
    const body = (await req.json()) as { status?: InvoiceStatus; notes?: string };
    const updated = await withFinanceDevLock(() => {
      const db = readFinanceDb();
      const inv = db.invoices.find((i) => i.id === id);
      if (!inv) return null;
      if (body.status) inv.status = body.status;
      if (body.notes !== undefined) inv.notes = body.notes;
      inv.updatedAt = new Date().toISOString();
      writeFinanceDb(db);
      return inv;
    });
    if (!updated) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 });
    return NextResponse.json({ invoice: updated });
  } catch (err) {
    return mapApiError(err, 'Failed to update invoice.');
  }
}
