import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  listFreelancerContractsRepo,
  recordFreelancerPaymentRepo,
} from '@/lib/server/finance-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const all = await listFreelancerContractsRepo();
    const visible = isAdminOrSuper(actor.role)
      ? all
      : all.filter((f) => f.freelancerId === actor.id);
    return NextResponse.json({ contracts: visible });
  } catch (err) {
    return mapApiError(err, 'Failed to fetch freelancer contracts.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Only authorized administrators can record freelancer payments.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as { contractId?: string; amount?: number };
    if (!body.contractId || !body.amount) {
      return NextResponse.json(
        { error: 'contractId and amount are required.' },
        { status: 400 }
      );
    }
    const contract = await recordFreelancerPaymentRepo(
      body.contractId,
      Number(body.amount)
    );
    return NextResponse.json({ contract });
  } catch (err) {
    return mapApiError(err, 'Failed to record freelancer payment.');
  }
}
