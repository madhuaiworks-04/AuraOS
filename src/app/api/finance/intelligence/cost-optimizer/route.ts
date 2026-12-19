import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  listOrGenerateRecommendationsRepo,
  updateRecommendationStatusRepo,
} from '@/lib/server/financial-intelligence-repo';
import type { RecommendationStatus } from '@/types/phase08';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const recommendations = await listOrGenerateRecommendationsRepo(actor);
    return NextResponse.json({ recommendations });
  } catch (err) {
    return mapApiError(err, 'Failed to load cost optimization recommendations.');
  }
}

export async function PATCH(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      id?: string;
      status?: RecommendationStatus;
      reviewNotes?: string;
    };
    if (!body.id || !body.status) {
      return NextResponse.json({ error: 'id and status are required.' }, { status: 400 });
    }
    const recommendation = await updateRecommendationStatusRepo(
      actor,
      body.id,
      body.status,
      body.reviewNotes
    );
    return NextResponse.json({ recommendation });
  } catch (err) {
    return mapApiError(err, 'Failed to update recommendation status.');
  }
}
