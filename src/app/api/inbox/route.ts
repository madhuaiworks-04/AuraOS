import { NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { getUnifiedInboxSummaryRepo } from '@/lib/server/communication-repo';
import { isGoogleOAuthConfigured } from '@/lib/server/gmail-oauth';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json(
      { error: 'Unified Inbox is restricted to authorized managers and administrators.' },
      { status: 403 }
    );
  }
  try {
    const summary = await getUnifiedInboxSummaryRepo(actor);
    return NextResponse.json({
      ...summary,
      googleOAuthConfigured: isGoogleOAuthConfigured(),
    });
  } catch (err) {
    return mapApiError(err, 'Failed to load unified inbox.');
  }
}
