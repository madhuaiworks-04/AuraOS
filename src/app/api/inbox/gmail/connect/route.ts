import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  disconnectGmailAccountRepo,
  listGmailAccountsRepo,
} from '@/lib/server/communication-repo';
import {
  buildGoogleOAuthUrl,
  isGoogleOAuthConfigured,
} from '@/lib/server/gmail-oauth';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const accounts = await listGmailAccountsRepo(actor);
    return NextResponse.json({
      configured: isGoogleOAuthConfigured(),
      accounts,
    });
  } catch (err) {
    return mapApiError(err, 'Failed to check Gmail connection status.');
  }
}

export async function POST() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    if (!isGoogleOAuthConfigured()) {
      return NextResponse.json(
        {
          configured: false,
          error:
            'Google OAuth credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET) are not configured.',
        },
        { status: 503 }
      );
    }
    const authUrl = buildGoogleOAuthUrl(actor.id);
    return NextResponse.json({ configured: true, authUrl });
  } catch (err) {
    return mapApiError(err, 'Failed to initiate Gmail OAuth.');
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const accountId = req.nextUrl.searchParams.get('accountId');
    if (!accountId) {
      return NextResponse.json({ error: 'accountId is required.' }, { status: 400 });
    }
    const account = await disconnectGmailAccountRepo(actor, accountId);
    return NextResponse.json({ account });
  } catch (err) {
    return mapApiError(err, 'Failed to disconnect Gmail account.');
  }
}
