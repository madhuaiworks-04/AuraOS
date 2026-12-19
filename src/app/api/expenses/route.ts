import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createExpenseRepo,
  listExpensesRepo,
  updateExpenseStatusRepo,
} from '@/lib/server/finance-repo';
import { BusinessExpenseRecord, ExpenseStatus } from '@/types/phase05';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const all = await listExpensesRepo();
    const visible = isAdminOrSuper(actor.role)
      ? all
      : all.filter((e) => e.submittedById === actor.id);
    return NextResponse.json({ expenses: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch expenses.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as Partial<BusinessExpenseRecord>;
    if (!body.description?.trim() || !body.vendor?.trim() || !body.amount) {
      return NextResponse.json(
        { error: 'Description, vendor, and amount are required.' },
        { status: 400 }
      );
    }
    const expense = await createExpenseRepo(actor, body);
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create expense.');
  }
}

export async function PATCH(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can approve or pay expenses.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as { id?: string; status?: ExpenseStatus };
    if (!body.id || !body.status) {
      return NextResponse.json({ error: 'Expense ID and status are required.' }, { status: 400 });
    }
    const expense = await updateExpenseStatusRepo(actor, body.id, body.status);
    if (!expense) return NextResponse.json({ error: 'Expense not found.' }, { status: 404 });
    return NextResponse.json({ expense });
  } catch (err) {
    return mapApiError(err, 'Failed to update expense.');
  }
}
