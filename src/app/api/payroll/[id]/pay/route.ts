import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { recordSalaryPaymentRepo } from '@/lib/server/payroll-repo';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can record salary payments.' }, { status: 403 });
  }
  const { id } = await context.params;
  try {
    const body = (await req.json()) as { payrollItemId?: string; amount?: number };
    if (!body.payrollItemId || !body.amount) {
      return NextResponse.json(
        { error: 'payrollItemId and amount are required.' },
        { status: 400 }
      );
    }
    const payrollRun = await recordSalaryPaymentRepo(
      id,
      body.payrollItemId,
      Number(body.amount)
    );
    return NextResponse.json({ payrollRun });
  } catch (err) {
    return mapApiError(err, 'Failed to record salary payment.');
  }
}
