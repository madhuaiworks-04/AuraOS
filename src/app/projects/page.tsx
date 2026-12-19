'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Archive, Plus, X } from 'lucide-react';
import { ClientRecord, CrmProjectRecord, CrmProjectStatus } from '@/types/phase03';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { SemanticStatus } from '@/lib/theme/tokens';

const STATUS_FILTER_OPTIONS: ('All' | CrmProjectStatus)[] = [
  'All',
  'Planning',
  'Not Started',
  'In Progress',
  'On Hold',
  'Review',
  'Completed',
  'Cancelled',
];

function ProjectsDirectoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status') as CrmProjectStatus | null;

  const { user } = useUser();
  const canManage = isManagerOrAbove(user.role);

  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'All' | CrmProjectStatus>(
    statusParam && STATUS_FILTER_OPTIONS.includes(statusParam) ? statusParam : 'All'
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [clientId, setClientId] = useState('');
  const [category, setCategory] = useState('Digital & Brand');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadline, setDeadline] = useState('2027-02-01');
  const [agreedValue, setAgreedValue] = useState(25000);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (statusParam && STATUS_FILTER_OPTIONS.includes(statusParam)) {
      setFilter(statusParam);
    } else if (!statusParam) {
      setFilter('All');
    }
  }, [statusParam]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/clients', { cache: 'no-store' }),
      ]);
      if (pRes.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (pRes.ok) {
        setProjects(((await pRes.json()) as { projects: CrmProjectRecord[] }).projects);
      }
      if (cRes.ok) {
        const cls = ((await cRes.json()) as { clients: ClientRecord[] }).clients;
        setClients(cls);
        if (cls.length > 0 && !clientId) setClientId(cls[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        clientId,
        category,
        startDate,
        deadline,
        agreedValue,
        status: 'In Progress',
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setErrorMsg(d.error || 'Failed to create project.');
      return;
    }
    setName('');
    setModalOpen(false);
    loadData();
  };

  const handleArchive = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await fetch(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Archived' }),
    });
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  const filtered =
    filter === 'All'
      ? projects.filter((p) => p.status !== 'Archived')
      : projects.filter((p) => p.status === filter);

  const columns: ColumnDef<CrmProjectRecord>[] = [
    {
      key: 'code',
      header: 'Code',
      render: (r) => (
        <span className="font-semibold text-[var(--accent-highlight)]">{r.projectCode}</span>
      ),
    },
    {
      key: 'name',
      header: 'Project',
      render: (r) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">{r.name}</p>
          <p className="text-xs text-[var(--text-muted)]">{r.clientName}</p>
        </div>
      ),
    },
    {
      key: 'pm',
      header: 'Manager',
      render: (r) => (
        <span className="text-xs text-[var(--text-secondary)]">
          {r.projectManagerName || '—'}
        </span>
      ),
    },
    {
      key: 'progress',
      header: 'Progress',
      render: (r) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--border-subtle)]">
            <div
              className="h-full rounded-full"
              style={{
                width: `${r.computedProgress}%`,
                backgroundColor: 'var(--accent-highlight)',
              }}
            />
          </div>
          <span className="text-xs font-medium">{r.computedProgress}%</span>
        </div>
      ),
    },
    {
      key: 'deadline',
      header: 'Deadline',
      render: (r) => <span className="text-xs text-[var(--text-muted)]">{r.deadline}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => {
        const s: SemanticStatus =
          r.status === 'Completed'
            ? 'success'
            : r.status === 'On Hold' || r.status === 'Review'
            ? 'pending'
            : r.status === 'Cancelled'
            ? 'overdue'
            : 'info';
        return <StatusBadge status={s} label={r.status} />;
      },
    },
    ...(canManage
      ? [
          {
            key: 'archive',
            header: 'Archive',
            align: 'right' as const,
            render: (r: CrmProjectRecord) => (
              <button
                type="button"
                title="Archive project"
                onClick={(e) => handleArchive(r.id, e)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--status-overdue)]"
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">Projects</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Client engagements, computed milestone/deliverable progress, and team workspaces.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Create Project
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {STATUS_FILTER_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => setFilter(opt)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === opt
                ? 'border-[var(--accent-highlight)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          keyExtractor={(r) => r.id}
          onRowClick={(proj) => router.push(`/projects/${proj.id}`)}
          emptyMessage="No projects match the selected filter."
        />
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
              <h2 className="font-brand text-2xl text-[var(--text-primary)]">Create Project</h2>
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
                placeholder="Project Name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <select
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Category *"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)]">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)]">Deadline</label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <input
                type="number"
                min={0}
                placeholder="Agreed Value"
                value={agreedValue}
                onChange={(e) => setAgreedValue(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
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
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[var(--text-muted)]">Loading projects...</div>}>
      <ProjectsDirectoryContent />
    </Suspense>
  );
}
