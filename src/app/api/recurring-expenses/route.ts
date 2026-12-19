import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createRecurringExpenseRepo,
  listRecurringExpensesRepo,
} from '@/lib/server/finance-repo';
import { RecurringExpenseRecord } from '@/types/phase05';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const recurringExpenses = await listRecurringExpensesRepo();
    return NextResponse.json({ recurringExpenses });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch recurring expenses.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can add recurring expenses.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as Partial<RecurringExpenseRecord>;
    if (!body.expenseName?.trim() || !body.vendor?.trim() || !body.amount || !body.nextDueDate) {
      return NextResponse.json(
        { error: 'Expense name, vendor, amount, and next due date are required.' },
        { status: 400 }
      );
    }
    const recurringExpense = await createRecurringExpenseRepo(actor, body);
    return NextResponse.json({ recurringExpense }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create recurring expense.');
  }
}
