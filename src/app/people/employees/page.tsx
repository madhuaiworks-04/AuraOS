'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  Download,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { AdminAuditLogEntry, AttendanceRecord, EmployeeProfile, WidgetStatus } from '@/types/aura';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { WidgetStateWrapper } from '@/components/ui/WidgetStateWrapper';
import { EmployeeFormModal } from '@/components/employees/EmployeeFormModal';
import { useUser } from '@/lib/auth/UserContext';
import { hasPermission, isAdminOrSuper } from '@/lib/auth/rbac';
import { AGENCY_DEPARTMENTS } from '@/lib/data/org-structure';
import { SemanticStatus } from '@/lib/theme/tokens';

type SummaryFilter = 'all' | 'active' | 'on_leave' | 'present_today' | 'absent_today';

export default function EmployeesPage() {
  const router = useRouter();
  const { user } = useUser();

  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord[]>([]);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);
  const [status, setStatus] = useState<WidgetStatus>('loading');
  const [authRequired, setAuthRequired] = useState(false);

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [summaryFilter, setSummaryFilter] = useState<SummaryFilter>('all');
  const [sortBy, setSortBy] = useState<'name' | 'joiningDate' | 'department'>('name');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeProfile | null>(null);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLogEntry[]>([]);

  const canManage = isAdminOrSuper(user.role) || hasPermission(user.role, 'employees:write');
  const canViewAdminAudit = isAdminOrSuper(user.role);

  const fetchEmployees = useCallback(async () => {
    setStatus('loading');
    setAuthRequired(false);
    try {
      const [res, auditRes] = await Promise.all([
        fetch('/api/employees', { cache: 'no-store' }),
        canViewAdminAudit ? fetch('/api/admin/audit-logs', { cache: 'no-store' }) : Promise.resolve(null),
      ]);
      if (res.status === 401) {
        setAuthRequired(true);
        setStatus('error');
        return;
      }
      if (!res.ok) throw new Error('Failed to load employees');
      const data = (await res.json()) as {
        employees: EmployeeProfile[];
        todayAttendance: AttendanceRecord[];
        pendingLeaveCount: number;
      };
      const activeDirectory = data.employees.filter((e) => e.employmentStatus !== 'Archived');
      setEmployees(activeDirectory);
      setTodayAttendance(data.todayAttendance);
      setPendingLeaveCount(data.pendingLeaveCount);
      setStatus(activeDirectory.length === 0 ? 'empty' : 'success');
      if (auditRes && auditRes.ok) {
        const auditData = (await auditRes.json()) as { logs?: AdminAuditLogEntry[] };
        setAdminAuditLogs(auditData.logs ?? []);
      }
    } catch {
      setStatus('error');
    }
  }, [canViewAdminAudit]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const presentIds = useMemo(
    () =>
      new Set(
        todayAttendance
          .filter((a) => a.status === 'Present' || a.status === 'Late' || a.status === 'Work From Home')
          .map((a) => a.employeeId)
      ),
    [todayAttendance]
  );

  const absentIds = useMemo(
    () =>
      new Set(
        todayAttendance.filter((a) => a.status === 'Absent').map((a) => a.employeeId)
      ),
    [todayAttendance]
  );

  const departments = useMemo(() => {
    const set = new Set<string>([
      ...AGENCY_DEPARTMENTS,
      ...employees.map((e) => e.department),
    ]);
    return ['All', ...Array.from(set)];
  }, [employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter((e) => {
        if (summaryFilter === 'active' && e.employmentStatus !== 'Active') return false;
        if (summaryFilter === 'on_leave' && e.employmentStatus !== 'On Leave') return false;
        if (summaryFilter === 'present_today' && !presentIds.has(e.id)) return false;
        if (summaryFilter === 'absent_today' && !absentIds.has(e.id)) return false;
        if (departmentFilter !== 'All' && e.department !== departmentFilter) return false;
        if (!q) return true;
        return (
          e.fullName.toLowerCase().includes(q) ||
          e.employeeCode.toLowerCase().includes(q) ||
          e.designation.toLowerCase().includes(q) ||
          e.department.toLowerCase().includes(q) ||
          e.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'joiningDate') return b.joiningDate.localeCompare(a.joiningDate);
        if (sortBy === 'department') return a.department.localeCompare(b.department);
        return a.fullName.localeCompare(b.fullName);
      });
  }, [employees, search, departmentFilter, summaryFilter, sortBy, presentIds, absentIds]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleArchive = async (emp: EmployeeProfile, e: React.MouseEvent) => {
    e.stopPropagation();
    if (
      !window.confirm(
        `Move ${emp.fullName} to the Recycle Bin? Their login access will be deactivated immediately while historical records remain preserved.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/employees/${emp.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      window.alert(errData.error || 'Unable to move employee to Recycle Bin.');
      return;
    }
    fetchEmployees();
  };

  const handleExportCsv = () => {
    const headers = [
      'Employee ID',
      'Full Name',
      'Designation',
      'Department',
      'Email',
      'Phone',
      'Joining Date',
      'Status',
      'Manager',
      'Availability',
    ];
    const rows = filtered.map((e) => [
      e.employeeCode,
      e.fullName,
      e.designation,
      e.department,
      e.email,
      e.phone,
      e.joiningDate,
      e.employmentStatus,
      e.managerName || '',
      e.availability,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `auraos-employees-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const summaryCards = [
    {
      label: 'Total Employees',
      value: employees.filter((e) => e.employmentStatus !== 'Archived').length,
      filter: 'all' as SummaryFilter,
      icon: Users,
      semantic: 'info' as SemanticStatus,
    },
    {
      label: 'Active Employees',
      value: employees.filter((e) => e.employmentStatus === 'Active').length,
      filter: 'active' as SummaryFilter,
      icon: UserCheck,
      semantic: 'success' as SemanticStatus,
    },
    {
      label: 'Employees on Leave',
      value: employees.filter((e) => e.employmentStatus === 'On Leave').length,
      filter: 'on_leave' as SummaryFilter,
      icon: UserMinus,
      semantic: 'pending' as SemanticStatus,
    },
    {
      label: 'Present Today',
      value: presentIds.size,
      filter: 'present_today' as SummaryFilter,
      icon: UserCheck,
      semantic: 'success' as SemanticStatus,
    },
    {
      label: 'Absent Today',
      value: absentIds.size,
      filter: 'absent_today' as SummaryFilter,
      icon: UserMinus,
      semantic: 'overdue' as SemanticStatus,
    },
    {
      label: 'Pending Leave Requests',
      value: pendingLeaveCount,
      href: '/people/leave',
      icon: Users,
      semantic: 'marketing' as SemanticStatus,
    },
  ];

  const columns: ColumnDef<EmployeeProfile>[] = [
    {
      key: 'name',
      header: 'Employee',
      render: (r) => (
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
            style={{
              backgroundColor: 'var(--aura-vampire-black)',
              color: 'var(--aura-champagne-gold)',
            }}
          >
            {r.fullName
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
              .toUpperCase()}
          </div>
          <div>
            <p className="font-semibold text-[var(--text-primary)]">{r.fullName}</p>
            <p className="text-xs text-[var(--text-muted)]">
              {r.employeeCode} · {r.designation}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      render: (r) => <span className="text-xs text-[var(--text-secondary)]">{r.department}</span>,
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (r) => (
        <div className="text-xs">
          <p className="text-[var(--text-primary)]">{r.email}</p>
          <p className="text-[var(--text-muted)]">{r.phone || '—'}</p>
        </div>
      ),
    },
    {
      key: 'manager',
      header: 'Manager',
      render: (r) => (
        <span className="text-xs text-[var(--text-muted)]">{r.managerName || '—'}</span>
      ),
    },
    {
      key: 'joiningDate',
      header: 'Joined',
      render: (r) => <span className="text-xs text-[var(--text-muted)]">{r.joiningDate}</span>,
    },
    {
      key: 'status',
      header: 'Status & Availability',
      render: (r) => (
        <div className="flex flex-col gap-1">
          <StatusBadge
            status={
              r.employmentStatus === 'Active'
                ? 'success'
                : r.employmentStatus === 'On Leave'
                ? 'pending'
                : 'overdue'
            }
            label={r.employmentStatus}
          />
          <span className="text-[11px] text-[var(--text-muted)]">{r.availability}</span>
        </div>
      ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            render: (r: EmployeeProfile) => (
              <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  title="Edit employee"
                  onClick={() => {
                    setEditingEmployee(r);
                    setModalOpen(true);
                  }}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {r.employmentStatus !== 'Archived' && (
                  <button
                    type="button"
                    title="Move to Recycle Bin"
                    onClick={(e) => handleArchive(r, e)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--status-overdue)]"
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">
            Employee Management
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Workforce directory, role-based access, attendance presence, and employee profiles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewAdminAudit && (
            <Link
              href="/people/recycle-bin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Recycle Bin
            </Link>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingEmployee(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white shadow-sm"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Employee
            </button>
          )}
        </div>
      </div>

      {/* 6 Clickable Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {summaryCards.map((card) => {
          const active = 'filter' in card && summaryFilter === card.filter;
          const content = (
            <div
              className={`rounded-2xl border p-4 text-left transition-all ${
                active
                  ? 'border-[var(--accent-highlight)] bg-[var(--bg-card-subtle)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--accent-highlight)]'
              }`}
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <p className="text-[11px] font-medium text-[var(--text-muted)]">{card.label}</p>
              <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{card.value}</p>
            </div>
          );

          if ('href' in card && card.href) {
            return (
              <Link key={card.label} href={card.href}>
                {content}
              </Link>
            );
          }

          return (
            <button
              key={card.label}
              type="button"
              onClick={() => {
                setSummaryFilter(card.filter!);
                setPage(1);
              }}
            >
              {content}
            </button>
          );
        })}
      </div>

      {/* Search, Filters, Sort & View Mode */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, role, email..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by department"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'All Departments' : d}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'joiningDate' | 'department')}
            aria-label="Sort employees"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="name">Sort: Name</option>
            <option value="department">Sort: Department</option>
            <option value="joiningDate">Sort: Joining Date</option>
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] p-1">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label="Table view"
            className={`rounded-lg p-1.5 ${
              viewMode === 'table'
                ? 'bg-[var(--bg-card-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={`rounded-lg p-1.5 ${
              viewMode === 'grid'
                ? 'bg-[var(--bg-card-subtle)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Directory Content */}
      {authRequired ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Authentication Required
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Sign in with your AuraOS employee account to view the workforce directory.
          </p>
          <Link
            href="/login"
            className="mt-4 inline-flex rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            Sign In to AuraOS
          </Link>
        </div>
      ) : (
      <WidgetStateWrapper status={status} onRetry={fetchEmployees}>
        {viewMode === 'table' ? (
          <DataTable
            data={paginated}
            columns={columns}
            keyExtractor={(r) => r.id}
            onRowClick={(emp) => router.push(`/people/employees/${emp.id}`)}
            emptyMessage="No employees match the current filters."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {paginated.map((emp) => (
              <Link
                key={emp.id}
                href={`/people/employees/${emp.id}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 transition-all hover:border-[var(--accent-highlight)]"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold"
                    style={{
                      backgroundColor: 'var(--aura-vampire-black)',
                      color: 'var(--aura-champagne-gold)',
                    }}
                  >
                    {emp.fullName
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </div>
                  <StatusBadge
                    status={emp.employmentStatus === 'Active' ? 'success' : 'pending'}
                    label={emp.employmentStatus}
                  />
                </div>
                <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
                  {emp.fullName}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {emp.employeeCode} · {emp.designation}
                </p>
                <div className="mt-4 space-y-1.5 text-xs text-[var(--text-secondary)]">
                  <p className="flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {emp.email}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    {emp.phone || '—'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
            <span>
              Page {page} of {totalPages} ({filtered.length} records)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </WidgetStateWrapper>
      )}

      {canViewAdminAudit && adminAuditLogs.length > 0 && (
        <section className="aura-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Administrative &amp; Role Audit Activity
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Recent Super Admin and administrator role, invitation, and account lifecycle actions.
              </p>
            </div>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {adminAuditLogs.slice(0, 8).map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-medium text-[var(--text-primary)]">{log.actorName}</span>
                  <span className="text-[var(--text-muted)]"> ({log.actorRole}) · </span>
                  <span className="font-medium text-[var(--accent-primary)]">{log.action}</span>
                  <span className="text-[var(--text-muted)]"> on {log.targetEmail}</span>
                  {(log.previousRole || log.newRole) && (
                    <span className="text-[var(--text-secondary)]">
                      {' '}({log.previousRole ?? 'none'} → {log.newRole ?? 'none'})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={log.result === 'SUCCESS' ? 'success' : 'overdue'}
                    label={log.result}
                  />
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <EmployeeFormModal
        open={modalOpen}
        initialEmployee={editingEmployee}
        managers={employees}
        onClose={() => setModalOpen(false)}
        onSaved={fetchEmployees}
      />
    </div>
  );
}
