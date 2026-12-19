'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ClientApprovalRecord,
  ClientRecord,
  CrmProjectRecord,
  MeetingRecord,
  ProjectDeliverableRecord,
} from '@/types/phase03';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';

const CLIENT_TABS = [
  'Overview',
  'Projects',
  'Meetings',
  'Tasks',
  'Deliverables',
  'Files',
  'Approvals',
  'Communication History',
  'Financial Summary',
  'Activity Timeline',
] as const;

export default function ClientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<(typeof CLIENT_TABS)[number]>('Overview');
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [deliverables, setDeliverables] = useState<ProjectDeliverableRecord[]>([]);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [approvals, setApprovals] = useState<ClientApprovalRecord[]>([]);
  const [tasks, setTasks] = useState<Array<{ id: string; title: string; status: string; clientId?: string | null }>>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadClient = useCallback(async () => {
    setLoading(true);
    try {
      const [res, tasksRes] = await Promise.all([
        fetch(`/api/clients/${id}`, { cache: 'no-store' }),
        fetch('/api/tasks', { cache: 'no-store' }),
      ]);
      if (res.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          client: ClientRecord;
          projects: CrmProjectRecord[];
          deliverables: ProjectDeliverableRecord[];
          meetings: MeetingRecord[];
          approvals: ClientApprovalRecord[];
        };
        setClient(data.client);
        setProjects(data.projects);
        setDeliverables(data.deliverables);
        setMeetings(data.meetings);
        setApprovals(data.approvals);
      }
      if (tasksRes.ok) {
        const taskData = (await tasksRes.json()) as {
          tasks: Array<{ id: string; title: string; status: string; clientId?: string | null }>;
        };
        setTasks((taskData.tasks ?? []).filter((t) => t.clientId === id));
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadClient();
  }, [loadClient]);

  if (authRequired) return <AuthRequiredState />;
  if (loading) return <div className="h-64 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />;
  if (!client) {
    return (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        Client record not found or access denied.
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-brand text-3xl text-[var(--text-primary)]">{client.companyName}</h1>
            <StatusBadge status={client.status === 'Active' ? 'success' : 'info'} label={client.status} />
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {client.clientCode} · {client.contactPerson} · {client.businessCategory}
          </p>
        </div>
        <Link
          href="/projects"
          className="rounded-xl px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          View Client Projects ({projects.length})
        </Link>
      </div>

      {/* 10 Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {CLIENT_TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === t
                ? 'border-[var(--accent-highlight)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
        {tab === 'Overview' && (
          <dl className="grid gap-4 sm:grid-cols-2 text-xs">
            {[
              { label: 'Contact Person', value: client.contactPerson },
              { label: 'Email', value: client.email },
              { label: 'Phone / WhatsApp', value: `${client.phone || '—'} / ${client.whatsapp || '—'}` },
              { label: 'Account Manager', value: client.assignedAccountManagerName || 'Unassigned' },
              { label: 'Location', value: [client.city, client.state].filter(Boolean).join(', ') || '—' },
              { label: 'Client Source', value: client.clientSource || '—' },
              { label: 'Notes', value: client.notes || '—' },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5">
                <dt className="text-[var(--text-muted)]">{item.label}</dt>
                <dd className="mt-1 font-medium text-[var(--text-primary)]">{item.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {tab === 'Projects' && (
          <div className="space-y-2.5">
            {projects.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No projects linked to this client.</p>
            ) : (
              projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3 text-xs hover:border-[var(--accent-highlight)]"
                >
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      {p.projectCode} — {p.name}
                    </p>
                    <p className="text-[var(--text-muted)]">Deadline: {p.deadline}</p>
                  </div>
                  <StatusBadge status={p.status === 'Completed' ? 'success' : 'info'} label={`${p.status} · ${p.computedProgress}%`} />
                </Link>
              ))
            )}
          </div>
        )}

        {tab === 'Meetings' && (
          <div className="space-y-2.5">
            {meetings.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No meetings scheduled for this client.</p>
            ) : (
              meetings.map((m) => (
                <div key={m.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">{m.title}</p>
                  <p className="mt-0.5 text-[var(--text-muted)]">
                    {m.meetingDate} · {m.startTime}–{m.endTime} · {m.locationOrLink || m.meetingType}
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Tasks' && (
          <div className="space-y-2.5">
            <p className="text-xs text-[var(--text-muted)]">
              Linked operational tasks:
            </p>
            {tasks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No linked tasks recorded yet.</p>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-xs">
                  <span>{t.title}</span>
                  <StatusBadge status="info" label={t.status} />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Deliverables' && (
          <div className="space-y-2.5">
            {deliverables.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No deliverables recorded yet.</p>
            ) : (
              deliverables.map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      {d.name} (v{d.currentVersion})
                    </p>
                    <p className="text-[var(--text-muted)]">Due: {d.dueDate}</p>
                  </div>
                  <StatusBadge status={d.reviewStatus === 'Approved' ? 'success' : 'pending'} label={d.reviewStatus} />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Files' && (
          <div className="space-y-2 text-xs text-[var(--text-muted)]">
            {deliverables.filter((d) => d.attachmentRef).map((d) => (
              <div key={d.id} className="rounded-xl border border-[var(--border-subtle)] px-4 py-3 text-[var(--text-primary)]">
                {d.attachmentRef} (Deliverable v{d.currentVersion})
              </div>
            ))}
            {deliverables.every((d) => !d.attachmentRef) && <p>No file references attached.</p>}
          </div>
        )}

        {tab === 'Approvals' && (
          <div className="space-y-2.5">
            {approvals.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No client approvals submitted.</p>
            ) : (
              approvals.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{a.title}</p>
                    <p className="text-[var(--text-muted)]">{a.approvalType} · v{a.submittedVersion}</p>
                  </div>
                  <StatusBadge status={a.status === 'Approved' ? 'success' : 'pending'} label={a.status} />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Communication History' && (
          <div className="space-y-2 text-xs text-[var(--text-muted)]">
            {meetings.map((m) => (
              <div key={m.id} className="rounded-xl border border-[var(--border-subtle)] p-3">
                <p className="font-semibold text-[var(--text-primary)]">{m.meetingDate}: {m.title}</p>
                <p className="mt-1">{m.notes || 'No meeting notes recorded.'}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'Financial Summary' && (
          <div className="text-xs text-[var(--text-muted)]">
            <p className="font-semibold text-[var(--text-primary)]">
              Referenced Client ID: {client.clientCode}
            </p>
            <p className="mt-1">
              Live invoicing and payment ledger records populate from the Finance module without duplicating financial records.
            </p>
          </div>
        )}

        {tab === 'Activity Timeline' && (
          <div className="space-y-2 text-xs text-[var(--text-muted)]">
            <p>Account created: {new Date(client.createdAt).toLocaleString()}</p>
            <p>Last updated: {new Date(client.updatedAt).toLocaleString()}</p>
          </div>
        )}
      </div>
    </div>
  );
}
