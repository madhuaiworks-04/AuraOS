import { NextRequest, NextResponse } from 'next/server';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { createShootRepo, listShootsRepo, updateShootStatusRepo } from '@/lib/server/marketing-repo';
import type { AccountScope, ShootStatus } from '@/types/phase06';

export async function GET(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const clientId = req.nextUrl.searchParams.get('clientId') || undefined;
    const shoots = await listShootsRepo(actor, clientId);
    return NextResponse.json({ shoots });
  } catch (err) {
    return mapApiError(err, 'Failed to load shoots.');
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json(
      { error: 'Only managers or administrators can schedule shoots.' },
      { status: 403 }
    );
  }
  try {
    const body = (await req.json()) as {
      accountScope?: AccountScope;
      clientId?: string | null;
      title?: string;
      shootDate?: string;
      startTime?: string;
      endTime?: string;
      location?: string;
      equipmentNotes?: string;
      shotList?: string[];
    };
    if (!body.accountScope || !body.title || !body.shootDate || !body.location) {
      return NextResponse.json(
        { error: 'accountScope, title, shootDate, and location are required.' },
        { status: 400 }
      );
    }
    const shoot = await createShootRepo(actor, {
      accountScope: body.accountScope,
      clientId: body.clientId ?? null,
      title: body.title,
      shootDate: body.shootDate,
      startTime: body.startTime || '10:00',
      endTime: body.endTime || '14:00',
      location: body.location,
      equipmentNotes: body.equipmentNotes,
      shotList: body.shotList,
    });
    return NextResponse.json({ shoot }, { status: 201 });
  } catch (err) {
    return mapApiError(err, 'Failed to schedule shoot.');
  }
}

export async function PATCH(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isManagerOrAbove(actor.role)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as { id?: string; status?: ShootStatus };
    if (!body.id || !body.status) {
      return NextResponse.json({ error: 'id and status are required.' }, { status: 400 });
    }
    const shoot = await updateShootStatusRepo(body.id, body.status);
    if (!shoot) return NextResponse.json({ error: 'Shoot not found.' }, { status: 404 });
    return NextResponse.json({ shoot });
  } catch (err) {
    return mapApiError(err, 'Failed to update shoot.');
  }
}
