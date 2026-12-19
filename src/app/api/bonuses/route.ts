import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createBonusRepo, listBonusesRepo } from '@/lib/server/finance-repo';
import { BonusRecord } from '@/types/phase05';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const all = await listBonusesRepo();
    const visible = isAdminOrSuper(actor.role)
      ? all
      : all.filter((b) => b.employeeId === actor.id);
    return NextResponse.json({ bonuses: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch bonuses.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can award bonuses.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as Partial<BonusRecord>;
    if (!body.employeeId || !body.amount || !body.reason?.trim()) {
      return NextResponse.json(
        { error: 'Employee, amount, and reason are required.' },
        { status: 400 }
      );
    }
    const bonus = await createBonusRepo(body);
    return NextResponse.json({ bonus }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create bonus.');
  }
}
