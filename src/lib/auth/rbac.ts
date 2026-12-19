import { UserRole } from '@/types/aura';

export type Permission =
  | '*'
  | 'employees:read'
  | 'employees:write'
  | 'employees:archive'
  | 'employees:sensitive'
  | 'employees:read_team'
  | 'attendance:read'
  | 'attendance:read_team'
  | 'attendance:approve'
  | 'attendance:approve_team'
  | 'leave:approve'
  | 'leave:approve_team'
  | 'payroll:view'
  | 'accounts:manage'
  | 'reports:feedback'
  | 'reports:read_team'
  | 'self:read'
  | 'self:attendance'
  | 'self:leave'
  | 'self:reports';

export const ROLE_DEFINITIONS: Record<
  UserRole,
  { label: string; description: string; permissions: Permission[] }
> = {
  super_admin: {
    label: 'Super Admin',
    description: 'Unrestricted organization-wide access and RBAC administration',
    permissions: ['*'],
  },
  admin: {
    label: 'Admin',
    description: 'Organization-wide employee, attendance, leave, and account management',
    permissions: [
      'employees:read',
      'employees:write',
      'employees:archive',
      'employees:sensitive',
      'attendance:read',
      'attendance:approve',
      'leave:approve',
      'payroll:view',
      'accounts:manage',
      'reports:feedback',
      'self:read',
      'self:attendance',
      'self:leave',
      'self:reports',
    ],
  },
  manager: {
    label: 'Manager',
    description: 'Team-scoped employee oversight, attendance & leave approvals, and report feedback',
    permissions: [
      'employees:read_team',
      'attendance:read_team',
      'attendance:approve_team',
      'leave:approve_team',
      'reports:feedback',
      'reports:read_team',
      'self:read',
      'self:attendance',
      'self:leave',
      'self:reports',
    ],
  },
  team_lead: {
    label: 'Team Lead',
    description: 'Team coordination, task oversight, and daily work report visibility',
    permissions: [
      'employees:read_team',
      'attendance:read_team',
      'reports:read_team',
      'self:read',
      'self:attendance',
      'self:leave',
      'self:reports',
    ],
  },
  employee: {
    label: 'Employee',
    description: 'Personal workspace, self check-in/out, leave requests, and daily reports',
    permissions: ['self:read', 'self:attendance', 'self:leave', 'self:reports'],
  },
  freelancer: {
    label: 'Freelancer',
    description: 'Scoped contractor workspace, check-in/out, and daily work reports',
    permissions: ['self:read', 'self:attendance', 'self:reports'],
  },
  member: {
    label: 'Team Member',
    description: 'Standard member workspace access',
    permissions: ['self:read', 'self:attendance', 'self:leave', 'self:reports'],
  },
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const def = ROLE_DEFINITIONS[role];
  if (!def) return false;
  if (def.permissions.includes('*')) return true;
  return def.permissions.includes(permission);
}

export function isAdminOrSuper(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function isManagerOrAbove(role: UserRole): boolean {
  return (
    role === 'super_admin' ||
    role === 'admin' ||
    role === 'manager' ||
    role === 'team_lead'
  );
}
