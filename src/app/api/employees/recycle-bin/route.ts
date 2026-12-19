import { NextResponse } from 'next/server';
import { isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { listEmployeesRepo } from '@/lib/server/workforce-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();

  if (!isAdminOrSuper(actor.role)) {
    return NextResponse.json(
      { error: 'Recycle Bin access is restricted to authorized administrators.' },
      { status: 403 }
    );
  }

  try {
    const all = await listEmployeesRepo();
    const archivedEmployees = all
      .filter((e) => e.employmentStatus === 'Archived')
      .sort((a, b) =>
        (b.archivedAt || b.updatedAt).localeCompare(a.archivedAt || a.updatedAt)
      );
    return NextResponse.json({ archivedEmployees });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || 'Failed to load Recycle Bin.' },
      { status: 503 }
    );
  }
}
