'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Plus, Send, Trash2 } from 'lucide-react';
import { EmployeeProfile } from '@/types/aura';
import {
  ClientApprovalRecord,
  CrmProjectRecord,
  DeliverableVersionRecord,
  MeetingRecord,
  ProjectDeliverableRecord,
  ProjectMemberRecord,
  ProjectMilestoneRecord,
} from '@/types/phase03';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';

const PROJECT_TABS = [
  'Overview',
  'Tasks',
  'Team',
  'Milestones',
  'Deliverables',
  'Files',
  'Meetings',
  'Client Approvals',
  'Budget',
  'Activity Timeline',
] as const;

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useUser();
  const canManage = isManagerOrAbove(user.role);

  const [tab, setTab] = useState<(typeof PROJECT_TABS)[number]>('Overview');
  const [project, setProject] = useState<CrmProjectRecord | null>(null);
  const [members, setMembers] = useState<ProjectMemberRecord[]>([]);
  const [milestones, setMilestones] = useState<ProjectMilestoneRecord[]>([]);
  const [deliverables, setDeliverables] = useState<ProjectDeliverableRecord[]>([]);
  const [versions, setVersions] = useState<DeliverableVersionRecord[]>([]);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [approvals, setApprovals] = useState<ClientApprovalRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [tasks, setTasks] = useState<Array<{ id: string; title: string; status: string; projectId?: string | null }>>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);

  // Forms
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [responsibility, setResponsibility] = useState('Contributor');
  const [msName, setMsName] = useState('');
  const [msDueDate, setMsDueDate] = useState('2027-01-15');
  const [delName, setDelName] = useState('');
  const [delDueDate, setDelDueDate] = useState('2027-01-20');

  const loadProject = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, eRes, tRes] = await Promise.all([
        fetch(`/api/projects/${id}`, { cache: 'no-store' }),
        fetch('/api/employees', { cache: 'no-store' }),
        fetch('/api/tasks', { cache: 'no-store' }),
      ]);
      if (pRes.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (pRes.ok) {
        const data = (await pRes.json()) as {
          project: CrmProjectRecord;
          members: ProjectMemberRecord[];
          milestones: ProjectMilestoneRecord[];
          deliverables: ProjectDeliverableRecord[];
          versions: DeliverableVersionRecord[];
          meetings: MeetingRecord[];
          approvals: ClientApprovalRecord[];
        };
        setProject(data.project);
        setMembers(data.members);
        setMilestones(data.milestones);
        setDeliverables(data.deliverables);
        setVersions(data.versions);
        setMeetings(data.meetings);
        setApprovals(data.approvals);
      }
      if (eRes.ok) {
        const emps = ((await eRes.json()) as { employees: EmployeeProfile[] }).employees;
        setEmployees(emps);
        if (emps.length > 0 && !selectedMemberId) setSelectedMemberId(emps[0].id);
      }
      if (tRes.ok) {
        const taskData = (await tRes.json()) as {
          tasks: Array<{ id: string; title: string; status: string; projectId?: string | null }>;
        };
        setTasks((taskData.tasks ?? []).filter((t) => t.projectId === id));
      }
    } finally {
      setLoading(false);
    }
  }, [id, selectedMemberId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleAssignMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) return;
    await fetch(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addMemberId: selectedMemberId, responsibility }),
    });
    loadProject();
  };

  const handleRemoveMember = async (empId: string) => {
    await fetch(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removeMemberId: empId }),
    });
    loadProject();
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msName.trim()) return;
    await fetch(`/api/projects/${id}/milestones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: msName, dueDate: msDueDate }),
    });
    setMsName('');
    loadProject();
  };

  const handleAddDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delName.trim()) return;
    await fetch(`/api/projects/${id}/deliverables`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: delName, dueDate: delDueDate }),
    });
    setDelName('');
    loadProject();
  };

  const handleSubmitForApproval = async (del: ProjectDeliverableRecord) => {
    await fetch('/api/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: del.clientId,
        projectId: del.projectId,
        deliverableId: del.id,
        approvalType: 'Deliverable Approval',
        title: `${del.name} (v${del.currentVersion})`,
        submittedVersion: del.currentVersion,
      }),
    });
    loadProject();
  };

  if (authRequired) return <AuthRequiredState />;
  if (loading) return <div className="h-64 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />;
  if (!project) {
    return (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        Project not found or access denied.
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-[var(--accent-highlight)]">
              {project.projectCode}
            </span>
            <h1 className="font-brand text-3xl text-[var(--text-primary)]">{project.name}</h1>
            <StatusBadge
              status={project.status === 'Completed' ? 'success' : 'info'}
              label={`${project.status} · ${project.computedProgress}%`}
            />
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Client:{' '}
            <Link href={`/clients/${project.clientId}`} className="underline">
              {project.clientName}
            </Link>{' '}
            · Manager: {project.projectManagerName || '—'} · Deadline: {project.deadline}
          </p>
        </div>
      </div>

      {/* 10 Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {PROJECT_TABS.map((t) => (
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
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">
              {project.description || 'No project description provided.'}
            </p>
            <div className="grid gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5">
                <p className="text-[var(--text-muted)]">Computed Completion</p>
                <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                  {project.computedProgress}%
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5">
                <p className="text-[var(--text-muted)]">Milestones</p>
                <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                  {milestones.filter((m) => m.status === 'Completed').length} / {milestones.length}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5">
                <p className="text-[var(--text-muted)]">Deliverables</p>
                <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                  {deliverables.length}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5">
                <p className="text-[var(--text-muted)]">Team Members</p>
                <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                  {members.length}
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === 'Tasks' && (
          <div className="space-y-2.5">
            <p className="text-xs text-[var(--text-muted)]">
              Linked operational tasks from the AuraOS Task Queue:
            </p>
            {tasks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No tasks linked to this project yet.</p>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-4 py-3 text-xs">
                  <span>{t.title}</span>
                  <StatusBadge status="info" label={t.status} />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Team' && (
          <div className="space-y-4">
            {canManage && (
              <form onSubmit={handleAssignMember} className="flex flex-wrap gap-2">
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </select>
                <input
                  value={responsibility}
                  onChange={(e) => setResponsibility(e.target.value)}
                  placeholder="Responsibility"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Assign Member
                </button>
              </form>
            )}

            <div className="space-y-2">
              {members.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{m.employeeName}</p>
                    <p className="text-[var(--text-muted)]">
                      {m.designation} · {m.responsibility}
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m.employeeId)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--status-overdue)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'Milestones' && (
          <div className="space-y-4">
            {canManage && (
              <form onSubmit={handleAddMilestone} className="flex flex-wrap gap-2">
                <input
                  required
                  value={msName}
                  onChange={(e) => setMsName(e.target.value)}
                  placeholder="Milestone name..."
                  className="flex-1 min-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="date"
                  value={msDueDate}
                  onChange={(e) => setMsDueDate(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="rounded-xl px-4 py-2 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Add Milestone
                </button>
              </form>
            )}

            <div className="space-y-2.5">
              {milestones.map((ms) => (
                <div key={ms.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{ms.name}</p>
                    <p className="text-[var(--text-muted)]">Due: {ms.dueDate}</p>
                  </div>
                  <StatusBadge status={ms.status === 'Completed' ? 'success' : 'info'} label={ms.status} />
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'Deliverables' && (
          <div className="space-y-4">
            <form onSubmit={handleAddDeliverable} className="flex flex-wrap gap-2">
              <input
                required
                value={delName}
                onChange={(e) => setDelName(e.target.value)}
                placeholder="Deliverable name..."
                className="flex-1 min-w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <input
                type="date"
                value={delDueDate}
                onChange={(e) => setDelDueDate(e.target.value)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="rounded-xl px-4 py-2 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                Add Deliverable
              </button>
            </form>

            <div className="space-y-3">
              {deliverables.map((d) => (
                <div key={d.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">
                        {d.name} (v{d.currentVersion})
                      </p>
                      <p className="text-[var(--text-muted)]">
                        Due: {d.dueDate} · Approval: {d.approvalStatus}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={d.reviewStatus === 'Approved' ? 'success' : 'pending'} label={d.reviewStatus} />
                      {d.approvalStatus === 'Draft' && (
                        <button
                          type="button"
                          onClick={() => handleSubmitForApproval(d)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-highlight)]"
                        >
                          <Send className="h-3 w-3" />
                          Submit Approval
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 text-[11px] text-[var(--text-muted)]">
                    Versions:{' '}
                    {versions
                      .filter((v) => v.deliverableId === d.id)
                      .map((v) => `v${v.versionNumber}${v.isApprovedSnapshot ? ' (Approved)' : ''}`)
                      .join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'Files' && (
          <div className="space-y-2 text-xs text-[var(--text-muted)]">
            {deliverables.filter((d) => d.attachmentRef).map((d) => (
              <div key={d.id} className="rounded-xl border border-[var(--border-subtle)] px-4 py-3 text-[var(--text-primary)]">
                {d.attachmentRef}
              </div>
            ))}
            {deliverables.every((d) => !d.attachmentRef) && <p>No files attached.</p>}
          </div>
        )}

        {tab === 'Meetings' && (
          <div className="space-y-2 text-xs">
            {meetings.length === 0 ? (
              <p className="text-[var(--text-muted)]">No meetings linked to this project.</p>
            ) : (
              meetings.map((m) => (
                <div key={m.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-3.5">
                  <p className="font-semibold text-[var(--text-primary)]">{m.title}</p>
                  <p className="text-[var(--text-muted)]">{m.meetingDate} · {m.startTime}–{m.endTime}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Client Approvals' && (
          <div className="space-y-2 text-xs">
            {approvals.length === 0 ? (
              <p className="text-[var(--text-muted)]">No client approvals submitted yet.</p>
            ) : (
              approvals.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] px-4 py-3">
                  <span>{a.title}</span>
                  <StatusBadge status={a.status === 'Approved' ? 'success' : 'pending'} label={a.status} />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'Budget' && (
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4">
              <p className="text-[var(--text-muted)]">Estimated Budget</p>
              <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                ${project.estimatedBudget.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-4">
              <p className="text-[var(--text-muted)]">Agreed Project Value</p>
              <p className="mt-1 text-xl font-bold text-[var(--accent-highlight)]">
                ${project.agreedValue.toLocaleString()}
              </p>
            </div>
          </div>
        )}

        {tab === 'Activity Timeline' && (
          <div className="space-y-2 text-xs text-[var(--text-muted)]">
            <p>Project created: {new Date(project.createdAt).toLocaleString()}</p>
            <p>Last updated: {new Date(project.updatedAt).toLocaleString()}</p>
          </div>
        )}
      </div>
    </div>
  );
}
