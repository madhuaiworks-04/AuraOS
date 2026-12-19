import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createCostAllocationRepo,
  listFinancialAuditEventsRepo,
} from '@/lib/server/financial-intelligence-repo';
import type { CostAllocationEntry } from '@/lib/server/financial-intelligence-store';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const auditEvents = await listFinancialAuditEventsRepo(actor);
    return NextResponse.json({ auditEvents });
  } catch (err) {
    return mapApiError(err, 'Failed to load financial audit events.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as Partial<CostAllocationEntry>;
    if (
      !body.allocationDedupeKey ||
      !body.sourceType ||
      !body.sourceRecordId ||
      !body.targetType ||
      !body.targetId ||
      body.amountInr === undefined
    ) {
      return NextResponse.json(
        {
          error:
            'allocationDedupeKey, sourceType, sourceRecordId, targetType, targetId, and amountInr are required.',
        },
        { status: 400 }
      );
    }
    const allocation = await createCostAllocationRepo(actor, {
      allocationDedupeKey: body.allocationDedupeKey,
      sourceType: body.sourceType,
      sourceRecordId: body.sourceRecordId,
      targetType: body.targetType,
      targetId: body.targetId,
      amountInr: Number(body.amountInr),
      isEstimated: Boolean(body.isEstimated),
      methodology: body.methodology || 'Manual Allocation',
      periodLabel: body.periodLabel || new Date().toISOString().slice(0, 7),
    });
    return NextResponse.json({ allocation }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to record cost allocation.');
  }
}
