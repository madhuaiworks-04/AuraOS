import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  convertIdeaToContentRepo,
  createIdeaRepo,
  listIdeasRepo,
} from '@/lib/server/marketing-repo';
import type { AccountScope, ContentType, SocialPlatform } from '@/types/phase06';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const ideas = await listIdeasRepo(actor);
    return NextResponse.json({ ideas });
  } catch (err) {
    return mapApiError(err, 'Failed to load ideas.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      action?: 'create' | 'convert';
      ideaId?: string;
      accountScope?: AccountScope;
      clientId?: string | null;
      title?: string;
      hook?: string;
      format?: ContentType;
      platform?: SocialPlatform;
      tags?: string[];
    };

    if (body.action === 'convert') {
      if (!body.ideaId) {
        return NextResponse.json({ error: 'ideaId is required.' }, { status: 400 });
      }
      const result = await convertIdeaToContentRepo(actor, body.ideaId);
      return NextResponse.json(result);
    }

    if (!body.accountScope || !body.title || !body.format || !body.platform) {
      return NextResponse.json(
        { error: 'accountScope, title, format, and platform are required.' },
        { status: 400 }
      );
    }
    const idea = await createIdeaRepo(actor, {
      accountScope: body.accountScope,
      clientId: body.clientId ?? null,
      title: body.title,
      hook: body.hook,
      format: body.format,
      platform: body.platform,
      tags: body.tags,
    });
    return NextResponse.json({ idea }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to process content idea.');
  }
}
