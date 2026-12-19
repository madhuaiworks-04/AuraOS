import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { reviewExtendedWorkReportRepo } from '@/lib/server/ops-repo';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json(
      { error: 'Only managers or admins can review daily work reports or edit feedback.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      reviewStatus?: 'Reviewed' | 'Correction Requested';
      managerFeedback?: string;
    };
    const workReport = await reviewExtendedWorkReportRepo(
      actor,
      id,
      body.reviewStatus || 'Reviewed',
      body.managerFeedback || ''
    );
    if (!workReport) {
      return NextResponse.json({ error: 'Work report not found.' }, { status: 404 });
    }
    return NextResponse.json({ workReport });
  } catch (err) {
    return mapApiError(err, 'Failed to review work report.');
  }
}
