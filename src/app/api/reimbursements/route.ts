import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createReimbursementRepo,
  listReimbursementsRepo,
  withFinanceDevLock,
} from '@/lib/server/finance-repo';
import { readFinanceDb, writeFinanceDb } from '@/lib/server/finance-store';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const all = await listReimbursementsRepo();
    const visible = isAdminOrSuper(actor.role)
      ? all
      : all.filter((r) => r.employeeId === actor.id);
    return NextResponse.json({ reimbursements: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch reimbursements.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      action?: 'submit' | 'review';
      description?: string;
      category?: string;
      amount?: number;
      reimbursementId?: string;
      decision?: 'Approved' | 'Rejected';
    };

    if (body.action === 'review') {
      if (!isAdminOrSuper(actor.role)) {
        return NextResponse.json({ error: 'Only authorized administrators can review reimbursements.' }, { status: 403 });
      }
      const updated = await withFinanceDevLock(() => {
        const db = readFinanceDb();
        const r = db.reimbursements.find((x) => x.id === body.reimbursementId);
        if (!r) return null;
        r.approvalStatus = body.decision || 'Approved';
        writeFinanceDb(db);
        return r;
      });
      if (!updated) return NextResponse.json({ error: 'Reimbursement not found.' }, { status: 404 });
      return NextResponse.json({ reimbursement: updated });
    }

    if (!body.description?.trim() || !body.amount) {
      return NextResponse.json(
        { error: 'Description and amount are required.' },
        { status: 400 }
      );
    }
    const reimbursement = await createReimbursementRepo(
      actor,
      body.description,
      body.category || 'Client Project Expenses',
      Number(body.amount)
    );
    return NextResponse.json({ reimbursement }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to process reimbursement.');
  }
}
