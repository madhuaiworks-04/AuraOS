import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { listPaymentsRepo, recordClientPaymentRepo } from '@/lib/server/finance-repo';
import { ClientPaymentRecord } from '@/types/phase05';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const payments = await listPaymentsRepo();
    return NextResponse.json({ payments });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch payments.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can record payments.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      invoiceId?: string;
      amountReceived?: number;
      paymentDate?: string;
      paymentMethod?: ClientPaymentRecord['paymentMethod'];
      transactionReference?: string;
      notes?: string;
    };
    if (!body.invoiceId || !body.amountReceived || !body.transactionReference?.trim()) {
      return NextResponse.json(
        { error: 'Invoice, amount, and unique transaction reference are required.' },
        { status: 400 }
      );
    }
    const result = await recordClientPaymentRepo(actor, {
      invoiceId: body.invoiceId,
      amountReceived: Number(body.amountReceived),
      paymentDate: body.paymentDate,
      paymentMethod: body.paymentMethod || 'Bank Transfer (NEFT/RTGS)',
      transactionReference: body.transactionReference,
      notes: body.notes,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to record payment.');
  }
}
