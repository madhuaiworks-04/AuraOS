import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createAssetRepo, listAssetsRepo } from '@/lib/server/marketing-repo';
import type { AccountScope, MarketingAssetRecord } from '@/types/phase06';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const clientId = req.nextUrl.searchParams.get('clientId') || undefined;
    const assets = await listAssetsRepo(actor, clientId);
    return NextResponse.json({ assets });
  } catch (err) {
    return mapApiError(err, 'Failed to load assets.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      accountScope?: AccountScope;
      clientId?: string | null;
      assetName?: string;
      assetType?: MarketingAssetRecord['assetType'];
      fileRef?: string;
      versionLabel?: string;
    };
    if (!body.accountScope || !body.assetName || !body.assetType || !body.fileRef) {
      return NextResponse.json(
        { error: 'accountScope, assetName, assetType, and fileRef are required.' },
        { status: 400 }
      );
    }
    const asset = await createAssetRepo(actor, {
      accountScope: body.accountScope,
      clientId: body.clientId ?? null,
      assetName: body.assetName,
      assetType: body.assetType,
      fileRef: body.fileRef,
      versionLabel: body.versionLabel,
    });
    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create marketing asset.');
  }
}
