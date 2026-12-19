import { UserRole } from '@/types/aura';
import { hasPermission } from '@/lib/auth/rbac';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: string;
  implemented: boolean;
  badge?: string;
  plannedPhase?: string;
}

export interface NavGroup {
  id: string;
  label: string;
  defaultOpen?: boolean;
  items: NavItem[];
}

export const SIDEBAR_NAV_GROUPS: NavGroup[] = [
  {
    id: 'workspace',
    label: 'WORKSPACE',
    defaultOpen: true,
    items: [
      { id: 'dashboard', label: 'Dashboard', href: '/', icon: 'LayoutDashboard', implemented: true },
      { id: 'my-workspace', label: 'My Workspace', href: '/my-workspace', icon: 'Briefcase', implemented: true },
    ],
  },
  {
    id: 'operations',
    label: 'OPERATIONS',
    defaultOpen: true,
    items: [
      { id: 'tasks', label: 'Tasks', href: '/operations/tasks', icon: 'CheckSquare', implemented: true },
      { id: 'projects-list', label: 'Projects', href: '/projects', icon: 'FolderKanban', implemented: true },
      { id: 'ops-calendar', label: 'Calendar', href: '/operations/calendar', icon: 'CalendarDays', implemented: true },
      { id: 'workforce', label: 'Workforce', href: '/people/attendance', icon: 'Clock', implemented: true },
    ],
  },
  {
    id: 'growth',
    label: 'GROWTH',
    defaultOpen: false,
    items: [
      { id: 'crm', label: 'CRM', href: '/clients/crm', icon: 'Building2', implemented: true },
      { id: 'content-studio', label: 'Marketing Studio', href: '/marketing/studio', icon: 'PenTool', implemented: true },
      { id: 'marketing-analytics', label: 'Analytics', href: '/marketing/analytics', icon: 'TrendingUp', implemented: true },
    ],
  },
  {
    id: 'finance',
    label: 'FINANCE',
    defaultOpen: false,
    items: [
      { id: 'finance-dashboard', label: 'Financial Overview', href: '/finance', icon: 'Landmark', implemented: true },
      { id: 'invoices', label: 'Invoices & Payments', href: '/finance/invoices', icon: 'FileText', implemented: true },
    ],
  },
  {
    id: 'communications',
    label: 'COMMUNICATIONS',
    defaultOpen: false,
    items: [
      { id: 'unified-inbox', label: 'Inbox', href: '/inbox', icon: 'Inbox', implemented: true },
      { id: 'inbox-notifications', label: 'Notifications', href: '/notifications', icon: 'Bell', implemented: true },
      { id: 'automations', label: 'Automations', href: '/automation/notifications', icon: 'Workflow', implemented: true },
    ],
  },
  {
    id: 'administration',
    label: 'ADMINISTRATION',
    defaultOpen: false,
    items: [
      { id: 'employees', label: 'Employees', href: '/people/employees', icon: 'Users', implemented: true },
      { id: 'roles', label: 'Roles & Permissions', href: '/admin/roles', icon: 'ShieldCheck', implemented: false, plannedPhase: 'Phase 02' },
      { id: 'settings', label: 'Settings', href: '/admin/settings', icon: 'Settings', implemented: true },
      { id: 'audit-logs', label: 'Audit Logs', href: '/admin/audit-logs', icon: 'ScrollText', implemented: false, plannedPhase: 'Phase 02' },
    ],
  },
];

export function findNavItemByHref(pathname: string): NavItem | undefined {
  for (const group of SIDEBAR_NAV_GROUPS) {
    const match = group.items.find((item) => item.href === pathname);
    if (match) return match;
  }
  return undefined;
}

const ADMIN_ONLY_ITEM_IDS = new Set([
  'finance-dashboard',
  'invoices',
  'employees',
  'roles',
  'settings',
  'audit-logs',
]);

export function getSidebarGroupsForRole(
  role: UserRole,
  employeeId?: string
): NavGroup[] {
  if (role === 'super_admin' || role === 'admin') {
    return SIDEBAR_NAV_GROUPS;
  }

  if (role === 'manager' || role === 'team_lead') {
    return SIDEBAR_NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => !ADMIN_ONLY_ITEM_IDS.has(item.id)),
    })).filter((group) => group.items.length > 0);
  }

  // Employee / Freelancer / Member: strictly personal & assigned work
  const profileHref = employeeId ? `/people/employees/${employeeId}` : '/my-workspace';
  return [
    {
      id: 'emp-workspace',
      label: 'WORKSPACE',
      defaultOpen: true,
      items: [
        { id: 'emp-my-workspace', label: 'My Workspace', href: '/my-workspace', icon: 'Briefcase', implemented: true },
        { id: 'emp-my-tasks', label: 'My Tasks', href: '/operations/my-tasks', icon: 'UserCheck', implemented: true },
        { id: 'emp-my-projects', label: 'My Projects', href: '/projects', icon: 'FolderKanban', implemented: true },
        { id: 'emp-my-schedule', label: 'My Schedule', href: '/operations/time-slots', icon: 'CalendarClock', implemented: true },
      ],
    },
    {
      id: 'emp-my-work',
      label: 'MY WORK',
      defaultOpen: true,
      items: [
        { id: 'emp-my-attendance', label: 'My Attendance', href: '/people/attendance', icon: 'Clock', implemented: true },
        ...(hasPermission(role, 'self:leave')
          ? [{ id: 'emp-my-leave', label: 'My Leave', href: '/people/leave', icon: 'CalendarOff', implemented: true }]
          : []),
        { id: 'emp-my-reports', label: 'My Reports', href: '/operations/work-reports', icon: 'FileText', implemented: true },
      ],
    },
    {
      id: 'emp-communication',
      label: 'COMMUNICATION',
      defaultOpen: true,
      items: [
        { id: 'emp-notifications', label: 'Notifications', href: '/notifications', icon: 'Bell', implemented: true },
        { id: 'emp-messages', label: 'Messages', href: '/inbox/team', icon: 'MessageSquare', implemented: true },
      ],
    },
    {
      id: 'emp-personal',
      label: 'PERSONAL',
      defaultOpen: true,
      items: [
        { id: 'emp-profile', label: 'My Profile', href: profileHref, icon: 'User', implemented: true },
        { id: 'emp-settings', label: 'Settings', href: '/admin/settings', icon: 'Settings', implemented: true },
      ],
    },
    {
      id: 'emp-support',
      label: 'SUPPORT',
      defaultOpen: false,
      items: [
        { id: 'emp-help', label: 'Help & Support', href: '/support/help', icon: 'HelpCircle', implemented: false },
      ],
    },
  ];
}

const ALWAYS_PUBLIC_ROUTES = ['/login', '/activate', '/reset-password'];

export function isRouteAllowedForRole(
  pathname: string,
  role: UserRole,
  employeeId?: string
): boolean {
  if (ALWAYS_PUBLIC_ROUTES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }

  if (role === 'super_admin' || role === 'admin') {
    return true;
  }

  if (role === 'manager' || role === 'team_lead') {
    if (employeeId && pathname === `/people/employees/${employeeId}`) {
      return true;
    }
    const adminOnlyPrefixes = [
      '/people/employees',
      '/people/payroll',
      '/people/recycle-bin',
      '/finance',
      '/admin/roles',
      '/admin/audit-logs',
      '/admin/settings',
      '/inbox/settings',
    ];
    return !adminOnlyPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }

  // Employee / Freelancer / Member route allowlist
  const allowedExact = new Set([
    '/my-workspace',
    '/operations/my-tasks',
    '/operations/time-slots',
    '/operations/checkpoints',
    '/operations/site-visits',
    '/projects',
    '/people/attendance',
    ...(hasPermission(role, 'self:leave') ? ['/people/leave'] : []),
    '/operations/work-reports',
    '/notifications',
    '/inbox/team',
    '/inbox/assigned',
    '/admin/settings',
    '/support/help',
  ]);
  if (allowedExact.has(pathname)) return true;

  if (pathname.startsWith('/projects/')) return true;
  if (employeeId && pathname === `/people/employees/${employeeId}`) return true;

  return false;
}
