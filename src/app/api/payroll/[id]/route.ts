import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { listPayrollRunsRepo } from '@/lib/server/payroll-repo';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (actor.role === 'manager' || actor.role === 'team_lead') {
    return NextResponse.json({ error: 'Confidential payroll access restricted.' }, { status: 403 });
  }
  const { id } = await context.params;
  try {
    const runs = await listPayrollRunsRepo();
    const run = runs.find((r) => r.id === id);
    if (!run) return NextResponse.json({ error: 'Payroll run not found.' }, { status: 404 });

    if (!isAdminOrSuper(actor.role)) {
      return NextResponse.json({
        payrollRun: {
          ...run,
          totalNetPayable: 0,
          totalPaid: 0,
          items: run.items.filter((i) => i.employeeId === actor.id),
        },
      });
    }
    return NextResponse.json({ payrollRun: run });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch payroll run.');
  }
}
