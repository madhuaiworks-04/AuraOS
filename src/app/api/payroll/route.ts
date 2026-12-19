import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createPayrollRunRepo, listPayrollRunsRepo, listSalaryAgreementsRepo } from '@/lib/server/payroll-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  // Managers cannot automatically access confidential salary data
  if (actor.role === 'manager' || actor.role === 'team_lead') {
    return NextResponse.json(
      { error: 'Confidential payroll data is restricted to authorized administrators.' },
      { status: 403 }
    );
  }

  try {
    const runs = await listPayrollRunsRepo();
    const agreements = await listSalaryAgreementsRepo();
    const isAdmin = isAdminOrSuper(actor.role) || hasPermission(actor.role, 'payroll:view');
    if (isAdmin) {
      return NextResponse.json({
        payrollRuns: runs,
        salaryAgreements: agreements,
      });
    }

    // Employees can only view their own payslip items
    const selfRuns = runs.map((r) => ({
      ...r,
      totalNetPayable: 0,
      totalPaid: 0,
      items: r.items.filter((i) => i.employeeId === actor.id),
    }));
    return NextResponse.json({
      payrollRuns: selfRuns,
      salaryAgreements: agreements.filter(
        (a) => a.employeeId === actor.id
      ),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch payroll.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can create payroll runs.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      monthLabel?: string;
      periodStart?: string;
      periodEnd?: string;
    };
    if (!body.monthLabel?.trim() || !body.periodStart || !body.periodEnd) {
      return NextResponse.json(
        { error: 'Month label, period start, and period end are required.' },
        { status: 400 }
      );
    }
    const payrollRun = await createPayrollRunRepo(
      body.monthLabel,
      body.periodStart,
      body.periodEnd
    );
    return NextResponse.json({ payrollRun }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create payroll run.');
  }
}
