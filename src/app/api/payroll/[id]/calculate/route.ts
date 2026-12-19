import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { calculatePayrollRunRepo } from '@/lib/server/payroll-repo';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can calculate payroll.' }, { status: 403 });
  }
  const { id } = await context.params;
  try {
    const payrollRun = await calculatePayrollRunRepo(id);
    return NextResponse.json({ payrollRun });
  } catch (err) {
    return mapApiError(err, 'Failed to calculate payroll.');
  }
}
