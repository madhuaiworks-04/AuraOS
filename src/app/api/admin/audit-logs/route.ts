import { NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { listAdminAuditLogsRepo } from '@/lib/server/workforce-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json(
      { error: 'Administrative audit logs are restricted to administrators.' },
      { status: 403 }
    );
  }

  try {
    const result = await listAdminAuditLogsRepo(100);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || 'Failed to load admin audit logs.' },
      { status: 503 }
    );
  }
}
