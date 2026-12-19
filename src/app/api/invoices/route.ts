import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createInvoiceRepo, listInvoicesRepo } from '@/lib/server/finance-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const invoices = await listInvoicesRepo();
    return NextResponse.json({ invoices });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch invoices.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can create invoices.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      clientId?: string;
      projectId?: string | null;
      invoiceDate?: string;
      dueDate?: string;
      clientGstin?: string;
      placeOfSupply?: string;
      paymentTerms?: string;
      discountAmount?: number;
      notes?: string;
      items?: { description: string; hsnSacCode?: string; quantity: number; unitPrice: number; gstRate: number }[];
    };
    if (!body.clientId || !body.dueDate || !body.items?.length) {
      return NextResponse.json(
        { error: 'Client, due date, and at least one line item are required.' },
        { status: 400 }
      );
    }
    const invoice = await createInvoiceRepo(actor, {
      clientId: body.clientId,
      projectId: body.projectId,
      invoiceDate: body.invoiceDate,
      dueDate: body.dueDate,
      clientGstin: body.clientGstin,
      placeOfSupply: body.placeOfSupply,
      paymentTerms: body.paymentTerms,
      discountAmount: body.discountAmount,
      notes: body.notes,
      items: body.items,
    });
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create invoice.');
  }
}
