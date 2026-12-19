import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  exchangeGoogleCodeForTokens,
  fetchGoogleUserEmail,
  GMAIL_OAUTH_SCOPES,
  isGoogleOAuthConfigured,
  verifySignedGmailState,
} from '@/lib/server/gmail-oauth';
import { saveGmailConnectionRepo } from '@/lib/server/communication-repo';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      { error: 'Google OAuth credentials are not configured.' },
      { status: 503 }
    );
  }

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  if (!code || !state) {
    return NextResponse.json(
      { error: 'Missing OAuth code or state parameter.' },
      { status: 400 }
    );
  }

  const verified = verifySignedGmailState(state);
  if (!verified || verified.employeeId !== actor.id) {
    return NextResponse.json(
      { error: 'Invalid or expired OAuth state parameter.' },
      { status: 403 }
    );
  }

  try {
    const tokens = await exchangeGoogleCodeForTokens(code);
    const emailAddress = await fetchGoogleUserEmail(tokens.access_token);
    const account = await saveGmailConnectionRepo({
      employeeId: actor.id,
      emailAddress,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresInSeconds: tokens.expires_in,
      scopes: tokens.scope ? tokens.scope.split(' ') : GMAIL_OAUTH_SCOPES,
    });
    return NextResponse.json({ connected: true, account });
  } catch (err) {
    return mapApiError(err, 'Failed to complete Gmail OAuth callback.');
  }
}
