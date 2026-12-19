import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createSocialAccountRepo, listSocialAccountsRepo } from '@/lib/server/marketing-repo';
import type { AccountScope, SocialPlatform } from '@/types/phase06';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const scopeParam = req.nextUrl.searchParams.get('scope');
    const scope =
      scopeParam === 'Aura Built' || scopeParam === 'Client'
        ? (scopeParam as AccountScope)
        : undefined;
    const clientId = req.nextUrl.searchParams.get('clientId') || undefined;
    const accounts = await listSocialAccountsRepo(scope, actor, clientId);
    return NextResponse.json({ accounts });
  } catch (err) {
    return mapApiError(err, 'Failed to load social accounts.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json(
      { error: 'Only managers or administrators can connect social accounts.' },
      { status: 403 }
    );
  }
  try {
    const body = (await req.json()) as {
      accountScope?: AccountScope;
      clientId?: string | null;
      platform?: SocialPlatform;
      accountType?: string;
      handle?: string;
      displayName?: string;
      profileUrl?: string;
    };
    if (!body.accountScope || !body.platform || !body.handle || !body.displayName) {
      return NextResponse.json(
        { error: 'accountScope, platform, handle, and displayName are required.' },
        { status: 400 }
      );
    }
    const account = await createSocialAccountRepo(actor, {
      accountScope: body.accountScope,
      clientId: body.clientId ?? null,
      platform: body.platform,
      accountType: body.accountType,
      handle: body.handle,
      displayName: body.displayName,
      profileUrl: body.profileUrl,
    });
    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create social account.');
  }
}
