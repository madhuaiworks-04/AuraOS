import { NextRequest, NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { mapApiError } from '@/lib/server/http-errors';
import { askAiCfoRepo } from '@/lib/server/financial-intelligence-repo';

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json(
      { error: 'AI Business CFO is restricted to authorized managers and administrators.' },
      { status: 403 }
    );
  }
  try {
    const body = (await req.json()) as { question?: string };
    if (!body.question || !body.question.trim()) {
      return NextResponse.json({ error: 'question is required.' }, { status: 400 });
    }
    const answer = await askAiCfoRepo(actor, body.question.trim());
    return NextResponse.json(answer);
  } catch (err) {
    return mapApiError(err, 'Failed to answer financial query.');
  }
}
