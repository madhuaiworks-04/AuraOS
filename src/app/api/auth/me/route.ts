import { NextResponse } from 'next/server';
import { getAuthenticatedEmployee } from '@/lib/server/session';
import { ROLE_DEFINITIONS } from '@/lib/auth/rbac';

export async function GET() {
  const employee = await getAuthenticatedEmployee();
  if (!employee) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  const roleDef = ROLE_DEFINITIONS[employee.role];
  return NextResponse.json({
    authenticated: true,
    user: {
      id: employee.id,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      name: employee.fullName,
      email: employee.email,
      role: employee.role,
      roleTitle: roleDef?.label ?? employee.designation,
      permissions: roleDef?.permissions ?? [],
    },
  });
}
