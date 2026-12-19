import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  approveAdvanceRepo,
  createAdvanceRepo,
  listAdvancesRepo,
} from '@/lib/server/finance-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const all = await listAdvancesRepo();
    const visible = isAdminOrSuper(actor.role)
      ? all
      : all.filter((a) => a.employeeId === actor.id);
    return NextResponse.json({ advances: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch advances.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      action?: 'request' | 'review';
      requestedAmount?: number;
      purpose?: string;
      recoveryPerMonth?: number;
      advanceId?: string;
      approve?: boolean;
    };

    if (body.action === 'review') {
      if (!isAdminOrSuper(actor.role)) {
        return NextResponse.json({ error: 'Only authorized administrators can approve advances.' }, { status: 403 });
      }
      if (!body.advanceId) {
        return NextResponse.json({ error: 'advanceId is required.' }, { status: 400 });
      }
      const advance = await approveAdvanceRepo(body.advanceId, body.approve !== false);
      if (!advance) return NextResponse.json({ error: 'Advance not found.' }, { status: 404 });
      return NextResponse.json({ advance });
    }

    if (!body.requestedAmount || !body.purpose?.trim()) {
      return NextResponse.json(
        { error: 'Requested amount and purpose are required.' },
        { status: 400 }
      );
    }
    const advance = await createAdvanceRepo(
      actor,
      Number(body.requestedAmount),
      body.purpose,
      Number(body.recoveryPerMonth ?? 5000)
    );
    return NextResponse.json({ advance }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to process advance.');
  }
}
