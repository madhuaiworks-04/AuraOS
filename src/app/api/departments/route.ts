import { NextRequest, NextResponse } from 'next/server';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { getAuthenticatedEmployee, unauthorizedResponse } from '@/lib/server/session';
import { createDepartmentRepo, listDepartmentsRepo } from '@/lib/server/workforce-repo';

export async function GET() {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  try {
    const departments = await listDepartmentsRepo();
    return NextResponse.json({ departments });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const actor = await getAuthenticatedEmployee();
  if (!actor) return unauthorizedResponse();
  if (!isAdminOrSuper(actor.role) && !hasPermission(actor.role, 'employees:write')) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }
  try {
    const body = (await req.json()) as { name?: string; description?: string };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: 'Department name is required.' }, { status: 400 });
    }
    const department = await createDepartmentRepo(body.name, body.description);
    return NextResponse.json({ department }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
