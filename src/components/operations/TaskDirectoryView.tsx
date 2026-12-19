'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MessageSquare, Plus, Search, X } from 'lucide-react';
import { EmployeeProfile } from '@/types/aura';
import { ClientRecord, CrmProjectRecord } from '@/types/phase03';
import {
  OpsPriority,
  OpsTaskRecord,
  OpsTaskStatus,
  TaskCommentRecord,
  TaskDependencyRecord,
} from '@/types/phase04';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import { isManagerOrAbove } from '@/lib/auth/rbac';
import { SemanticStatus } from '@/lib/theme/tokens';

function taskSemantic(status: OpsTaskStatus): SemanticStatus {
  if (status === 'Completed') return 'success';
  if (status === 'Blocked' || status === 'Cancelled') return 'overdue';
  if (status === 'In Review' || status === 'In Progress') return 'pending';
  return 'info';
}

interface TaskDirectoryViewProps {
  mode: 'all' | 'my' | 'team';
  title: string;
  subtitle: string;
  initialStatus?: string | null;
}

export function TaskDirectoryView({
  mode,
  title,
  subtitle,
  initialStatus,
}: TaskDirectoryViewProps) {
  const { user } = useUser();
  const canManage = isManagerOrAbove(user.role);
  const myId = user.employeeId || user.id;

  const [tasks, setTasks] = useState<OpsTaskRecord[]>([]);
  const [dependencies, setDependencies] = useState<TaskDependencyRecord[]>([]);
  const [comments, setComments] = useState<TaskCommentRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus || 'All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [selectedTask, setSelectedTask] = useState<OpsTaskRecord | null>(null);
  const [commentText, setCommentText] = useState('');
  const [actionError, setActionError] = useState('');

  // Create Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newClientId, setNewClientId] = useState('');
  const [newProjectId, setNewProjectId] = useState('');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [newPriority, setNewPriority] = useState<OpsPriority>('Medium');
  const [newDueDate, setNewDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [newEstHours, setNewEstHours] = useState(4);
  const [newDepId, setNewDepId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, cRes, pRes, eRes] = await Promise.all([
        fetch('/api/tasks', { cache: 'no-store' }),
        fetch('/api/clients', { cache: 'no-store' }),
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/employees', { cache: 'no-store' }),
      ]);
      if (tRes.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (tRes.ok) {
        const d = (await tRes.json()) as {
          tasks: OpsTaskRecord[];
          dependencies: TaskDependencyRecord[];
          comments: TaskCommentRecord[];
        };
        setTasks(d.tasks);
        setDependencies(d.dependencies);
        setComments(d.comments);
      }
      if (cRes.ok) setClients(((await cRes.json()) as { clients: ClientRecord[] }).clients);
      if (pRes.ok) setProjects(((await pRes.json()) as { projects: CrmProjectRecord[] }).projects);
      if (eRes.ok) setEmployees(((await eRes.json()) as { employees: EmployeeProfile[] }).employees);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (mode === 'my' && !t.assigneeIds.includes(myId)) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.taskCode.toLowerCase().includes(q) ||
        (t.projectName || '').toLowerCase().includes(q) ||
        (t.clientName || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, mode, myId, statusFilter, priorityFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTitle,
        description: newDesc,
        clientId: newClientId || null,
        projectId: newProjectId || null,
        assigneeIds: newAssigneeId ? [newAssigneeId] : [myId],
        priority: newPriority,
        dueDate: newDueDate,
        estimatedHours: newEstHours,
        dependsOnTaskId: newDepId || undefined,
      }),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setActionError(d.error || 'Failed to create task.');
      return;
    }
    setNewTitle('');
    setNewDesc('');
    setModalOpen(false);
    loadData();
  };

  const handleComplete = async (taskId: string) => {
    setActionError('');
    const res = await fetch(`/api/tasks/${taskId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const d = (await res.json()) as { error?: string };
      setActionError(d.error || 'Cannot complete task.');
      return;
    }
    setSelectedTask(null);
    loadData();
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !commentText.trim()) return;
    await fetch(`/api/tasks/${selectedTask.id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: commentText }),
    });
    setCommentText('');
    loadData();
  };

  if (authRequired) return <AuthRequiredState />;

  const columns: ColumnDef<OpsTaskRecord>[] = [
    {
      key: 'title',
      header: 'Task',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">
            <span className="mr-1.5 text-xs text-[var(--accent-highlight)]">{r.taskCode}</span>
            {r.title}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {r.clientName || 'Internal'} {r.projectName ? `· ${r.projectName}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'assignees',
      header: 'Assigned',
      render: (r) => (
        <span className="text-xs text-[var(--text-secondary)]">
          {r.assigneeNames.join(', ') || 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (r) => <span className="text-xs font-medium">{r.priority}</span>,
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      render: (r) => <span className="text-xs text-[var(--text-muted)]">{r.dueDate || '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={taskSemantic(r.status)} label={r.status} />,
    },
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-3xl text-[var(--text-primary)]">{title}</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          Create Task
        </button>
      </div>

      {actionError && (
        <div
          className="rounded-xl border px-4 py-3 text-xs"
          style={{
            borderColor: 'var(--status-overdue-border)',
            backgroundColor: 'var(--status-overdue-bg)',
            color: 'var(--status-overdue)',
          }}
        >
          {actionError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks, codes, projects..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          {['All', 'Backlog', 'To Do', 'In Progress', 'Blocked', 'In Review', 'Completed', 'Cancelled'].map((s) => (
            <option key={s} value={s}>Status: {s}</option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          {['All', 'Low', 'Medium', 'High', 'Urgent'].map((p) => (
            <option key={p} value={p}>Priority: {p}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 rounded-2xl bg-[var(--border-subtle)] animate-pulse" />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          keyExtractor={(r) => r.id}
          onRowClick={(t) => {
            setActionError('');
            setSelectedTask(t);
          }}
          emptyMessage="No tasks match the current view."
        />
      )}

      {/* Task Slide-Over */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45"
          onClick={() => setSelectedTask(null)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold text-[var(--accent-highlight)]">{selectedTask.taskCode}</p>
                <h2 className="mt-1 text-lg font-semibold text-[var(--text-primary)]">{selectedTask.title}</h2>
              </div>
              <button type="button" onClick={() => setSelectedTask(null)} className="p-1 text-[var(--text-muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <StatusBadge status={taskSemantic(selectedTask.status)} label={selectedTask.status} />
              <span className="text-xs text-[var(--text-muted)]">Priority: {selectedTask.priority}</span>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
              {selectedTask.description || 'No description.'}
            </p>

            {/* Dependencies */}
            <div className="mt-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Dependencies
              </p>
              <div className="mt-2 space-y-1.5">
                {dependencies.filter((d) => d.taskId === selectedTask.id).map((d) => (
                  <div key={d.id} className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs">
                    <span>{d.dependsOnTaskTitle}</span>
                    <StatusBadge status={d.dependsOnStatus === 'Completed' ? 'success' : 'pending'} label={d.dependsOnStatus || 'Pending'} />
                  </div>
                ))}
                {dependencies.filter((d) => d.taskId === selectedTask.id).length === 0 && (
                  <p className="text-xs text-[var(--text-muted)]">No dependencies.</p>
                )}
              </div>
            </div>

            {selectedTask.status !== 'Completed' && (
              <button
                type="button"
                onClick={() => handleComplete(selectedTask.id)}
                className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--status-success)' }}
              >
                <CheckCircle2 className="h-4 w-4" />
                Mark Completed
              </button>
            )}

            {/* Comments */}
            <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <MessageSquare className="h-3.5 w-3.5" />
                Comments
              </p>
              <form onSubmit={handlePostComment} className="mt-2 flex gap-2">
                <input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add a comment..."
                  className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="rounded-xl px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Post
                </button>
              </form>
              <div className="mt-3 space-y-2">
                {comments.filter((c) => c.taskId === selectedTask.id).map((c) => (
                  <div key={c.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] p-2.5 text-xs">
                    <p className="font-semibold text-[var(--text-primary)]">{c.authorName}</p>
                    <p className="mt-0.5 text-[var(--text-secondary)]">{c.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Create Task Modal */}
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
            <h2 className="font-brand text-2xl text-[var(--text-primary)]">Create Task</h2>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <input
                required
                placeholder="Task Title *"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newClientId}
                  onChange={(e) => setNewClientId(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="">Internal / No Client</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
                </select>
                <select
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="">No Project</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              {canManage && (
                <select
                  value={newAssigneeId}
                  onChange={(e) => setNewAssigneeId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="">Assign to Self</option>
                  {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
                </select>
              )}
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as OpsPriority)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="number"
                  min={0}
                  value={newEstHours}
                  onChange={(e) => setNewEstHours(Number(e.target.value))}
                  placeholder="Est. hrs"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <select
                value={newDepId}
                onChange={(e) => setNewDepId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">No Prerequisite Dependency</option>
                {tasks.map((t) => <option key={t.id} value={t.id}>Depends on: {t.taskCode} — {t.title}</option>)}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg px-4 py-2 text-xs font-medium text-white" style={{ backgroundColor: 'var(--accent-primary)' }}>
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
