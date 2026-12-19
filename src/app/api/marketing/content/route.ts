import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createContentItemRepo,
  listContentItemsRepo,
  updateContentItemRepo,
} from '@/lib/server/marketing-repo';
import type { AccountScope, ContentStatus, ContentType, SocialPlatform } from '@/types/phase06';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const clientId = req.nextUrl.searchParams.get('clientId') || undefined;
    const contentItems = await listContentItemsRepo(actor, clientId);
    return NextResponse.json({ contentItems });
  } catch (err) {
    return mapApiError(err, 'Failed to load content items.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      accountScope?: AccountScope;
      clientId?: string | null;
      campaignId?: string | null;
      accountId?: string | null;
      title?: string;
      contentType?: ContentType;
      platform?: SocialPlatform;
      caption?: string;
      hashtags?: string;
      scheduledDate?: string | null;
      scheduledTime?: string | null;
      deadlineDate?: string | null;
      status?: ContentStatus;
    };
    if (!body.accountScope || !body.title || !body.contentType || !body.platform) {
      return NextResponse.json(
        { error: 'accountScope, title, contentType, and platform are required.' },
        { status: 400 }
      );
    }
    if ((body.status === 'Approved' || body.status === 'Published') && !isManagerOrAbove(actor.role)) {
      return NextResponse.json(
        { error: 'Only managers or administrators can create pre-approved or published posts.' },
        { status: 403 }
      );
    }
    const contentItem = await createContentItemRepo(actor, {
      accountScope: body.accountScope,
      clientId: body.clientId ?? null,
      campaignId: body.campaignId ?? null,
      accountId: body.accountId ?? null,
      title: body.title,
      contentType: body.contentType,
      platform: body.platform,
      caption: body.caption,
      hashtags: body.hashtags,
      scheduledDate: body.scheduledDate ?? null,
      scheduledTime: body.scheduledTime ?? null,
      deadlineDate: body.deadlineDate ?? null,
      status: body.status,
    });
    return NextResponse.json({ contentItem }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create content item.');
  }
}

export async function PATCH(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      id?: string;
      status?: ContentStatus;
      approvalNotes?: string;
      scheduledDate?: string | null;
      scheduledTime?: string | null;
      caption?: string;
      hashtags?: string;
      mediaRef?: string;
      changeSummary?: string;
      publishedUrl?: string;
      publishingMethod?: 'MANUAL' | 'PLATFORM_API';
      idempotencyKey?: string;
    };
    if (!body.id) {
      return NextResponse.json({ error: 'id is required.' }, { status: 400 });
    }
    if (
      (body.status === 'Approved' ||
        body.status === 'Published' ||
        body.status === 'Scheduled') &&
      !isManagerOrAbove(actor.role)
    ) {
      return NextResponse.json(
        { error: 'Only managers or administrators can approve, schedule, or publish content.' },
        { status: 403 }
      );
    }
    const contentItem = await updateContentItemRepo(actor, body.id, {
      status: body.status,
      approvalNotes: body.approvalNotes,
      scheduledDate: body.scheduledDate,
      scheduledTime: body.scheduledTime,
      caption: body.caption,
      hashtags: body.hashtags,
      mediaRef: body.mediaRef,
      changeSummary: body.changeSummary,
      publishedUrl: body.publishedUrl,
      publishingMethod: body.publishingMethod,
      idempotencyKey: body.idempotencyKey,
    });
    if (!contentItem) {
      return NextResponse.json({ error: 'Content item not found.' }, { status: 404 });
    }
    return NextResponse.json({ contentItem });
  } catch (err) {
    return mapApiError(err, 'Failed to update content item.');
  }
}
