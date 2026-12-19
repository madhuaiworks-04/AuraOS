'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive, Download, Plus, Search, X } from 'lucide-react';
import { ClientRecord, ClientStatus } from '@/types/phase03';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';

function ClientsDirectoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStatus = (searchParams.get('status') as ClientStatus | null) || 'All';

  const { user } = useUser();
  const canManage = isManagerOrAbove(user.role);

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ClientStatus>(initialStatus);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessCategory, setBusinessCategory] = useState('Digital & Brand');
  const [status, setStatus] = useState<ClientStatus>('Active');
  const [errorMsg, setErrorMsg] = useState('');

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/clients', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { clients: ClientRecord[] };
        setClients(data.clients);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(clients.map((c) => c.businessCategory)))],
    [clients]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && c.businessCategory !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.clientCode.toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await fetch('/api/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName,
        contactPerson,
        email,
        phone,
        businessCategory,
        status,
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Failed to create client.');
      return;
    }
    setCompanyName('');
    setContactPerson('');
    setEmail('');
    setPhone('');
    setModalOpen(false);
    loadClients();
  };

  const handleArchive = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await fetch(`/api/clients/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Archived' }),
    });
    loadClients();
  };

  const handleExportCsv = () => {
    const headers = ['Client ID', 'Company', 'Contact', 'Email', 'Phone', 'Category', 'Manager', 'Status'];
    const rows = filtered.map((c) => [
      c.clientCode,
      c.companyName,
      c.contactPerson,
      c.email,
      c.phone,
      c.businessCategory,
      c.assignedAccountManagerName || '',
      c.status,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auraos-clients-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authRequired) return <AuthRequiredState />;

  const columns: ColumnDef<ClientRecord>[] = [
    {
      key: 'company',
      header: 'Client',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{r.companyName}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {r.clientCode} · {r.contactPerson}
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (r) => (
        <div className="text-xs">
          <p>{r.email}</p>
          <p className="text-[var(--text-muted)]">{r.phone || '—'}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (r) => <span className="text-xs">{r.businessCategory}</span>,
    },
    {
      key: 'manager',
      header: 'Account Manager',
      render: (r) => (
        <span className="text-xs text-[var(--text-muted)]">
          {r.assignedAccountManagerName || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge
          status={
            r.status === 'Active'
              ? 'success'
              : r.status === 'Potential'
              ? 'info'
              : r.status === 'Archived'
              ? 'overdue'
              : 'pending'
          }
          label={r.status}
        />
      ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Archive',
            align: 'right' as const,
            render: (r: ClientRecord) =>
              r.status !== 'Archived' ? (
                <button
                  type="button"
                  title="Archive client"
                  onClick={(e) => handleArchive(r.id, e)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--status-overdue)]"
                >
                  <Archive className="h-3.5 w-3.5" />
                </button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Client Directory</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Manage business accounts, contacts, and assigned account managers.
          </p>
        </div>
        <div className="flex gap-2">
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
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Client
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search company, contact, email, code..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'All' | ClientStatus);
            setPage(1);
          }}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          {['All', 'Active', 'Potential', 'Onboarding', 'Inactive', 'Archived'].map((s) => (
            <option key={s} value={s}>
              Status: {s}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              Category: {cat}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />
      ) : (
        <DataTable
          data={paginated}
          columns={columns}
          keyExtractor={(r) => r.id}
          onRowClick={(cl) => router.push(`/clients/${cl.id}`)}
          emptyMessage="No clients match the selected filters."
        />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            Page {page} of {totalPages}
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-brand text-2xl text-[var(--text-primary)]">Add Client</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[var(--text-muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            {errorMsg && (
              <div
                className="mt-3 rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--status-overdue-border)',
                  backgroundColor: 'var(--status-overdue-bg)',
                  color: 'var(--status-overdue)',
                }}
              >
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <input
                required
                placeholder="Company / Business Name *"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                placeholder="Contact Person *"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                type="email"
                placeholder="Email *"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                placeholder="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <input
                required
                placeholder="Business Category *"
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ClientStatus)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="Active">Active</option>
                <option value="Potential">Potential</option>
                <option value="Onboarding">Onboarding</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Save Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CrmPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[var(--text-muted)]">Loading clients...</div>}>
      <ClientsDirectoryContent />
    </Suspense>
  );
}
