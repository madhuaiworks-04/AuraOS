import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createCampaignRepo,
  listCampaignsRepo,
  updateCampaignStatusRepo,
} from '@/lib/server/marketing-repo';
import type { AccountScope, CampaignStatus, SocialPlatform } from '@/types/phase06';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const clientId = req.nextUrl.searchParams.get('clientId') || undefined;
    const campaigns = await listCampaignsRepo(actor, clientId);
    return NextResponse.json({ campaigns });
  } catch (err) {
    return mapApiError(err, 'Failed to load campaigns.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json(
      { error: 'Only managers or administrators can create campaigns.' },
      { status: 403 }
    );
  }
  try {
    const body = (await req.json()) as {
      accountScope?: AccountScope;
      clientId?: string | null;
      projectId?: string | null;
      campaignName?: string;
      objective?: string;
      platforms?: SocialPlatform[];
      startDate?: string;
      endDate?: string;
      budgetInr?: number;
    };
    if (!body.accountScope || !body.campaignName || !body.objective || !body.startDate || !body.endDate) {
      return NextResponse.json(
        { error: 'accountScope, campaignName, objective, startDate, and endDate are required.' },
        { status: 400 }
      );
    }
    const campaign = await createCampaignRepo(actor, {
      accountScope: body.accountScope,
      clientId: body.clientId ?? null,
      projectId: body.projectId ?? null,
      campaignName: body.campaignName,
      objective: body.objective,
      platforms: body.platforms || ['Instagram'],
      startDate: body.startDate,
      endDate: body.endDate,
      budgetInr: Number(body.budgetInr || 0),
    });
    return NextResponse.json({ campaign }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create campaign.');
  }
}

export async function PATCH(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as { id?: string; status?: CampaignStatus };
    if (!body.id || !body.status) {
      return NextResponse.json({ error: 'id and status are required.' }, { status: 400 });
    }
    const campaign = await updateCampaignStatusRepo(body.id, body.status);
    if (!campaign) return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });
    return NextResponse.json({ campaign });
  } catch (err) {
    return mapApiError(err, 'Failed to update campaign.');
  }
}
