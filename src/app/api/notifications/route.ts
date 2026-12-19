import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import {
  createNotificationRepo,
  getNotificationPreferencesRepo,
  listNotificationsRepo,
  markNotificationsReadRepo,
  updateNotificationPreferencesRepo,
} from '@/lib/server/communication-repo';
import type { AuraNotificationRecord, ConversationPriority } from '@/types/phase07';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const [notifications, preferences] = await Promise.all([
      listNotificationsRepo(actor),
      getNotificationPreferencesRepo(actor),
    ]);
    return NextResponse.json({ notifications, preferences });
  } catch (err) {
    return mapApiError(err, 'Failed to load notifications.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      recipientId?: string;
      sourcePhase?: AuraNotificationRecord['sourcePhase'];
      category?: string;
      priority?: ConversationPriority;
      title?: string;
      message?: string;
      sourceEntityType?: string;
      sourceEntityId?: string;
      eventDedupeKey?: string;
      deepLink?: string;
    };
    if (!body.title || !body.message || !body.eventDedupeKey) {
      return NextResponse.json(
        { error: 'title, message, and eventDedupeKey are required.' },
        { status: 400 }
      );
    }
    const notification = await createNotificationRepo({
      recipientId: body.recipientId || actor.id,
      sourcePhase: body.sourcePhase || 'Phase 07',
      category: body.category || 'System',
      priority: body.priority,
      title: body.title,
      message: body.message,
      sourceEntityType: body.sourceEntityType,
      sourceEntityId: body.sourceEntityId,
      eventDedupeKey: body.eventDedupeKey,
      deepLink: body.deepLink,
    });
    return NextResponse.json({ notification }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to create notification.');
  }
}

export async function PATCH(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const body = (await req.json()) as {
      action?: 'mark_read' | 'mark_all_read' | 'update_preferences';
      notificationId?: string;
      inAppEnabled?: boolean;
      emailDigestEnabled?: boolean;
      mutedCategories?: string[];
    };

    if (body.action === 'update_preferences') {
      const preferences = await updateNotificationPreferencesRepo(actor, {
        inAppEnabled: body.inAppEnabled,
        emailDigestEnabled: body.emailDigestEnabled,
        mutedCategories: body.mutedCategories,
      });
      return NextResponse.json({ preferences });
    }

    const notifications = await markNotificationsReadRepo(
      actor,
      body.action === 'mark_all_read' ? undefined : body.notificationId
    );
    return NextResponse.json({ notifications });
  } catch (err) {
    return mapApiError(err, 'Failed to update notifications.');
  }
}
