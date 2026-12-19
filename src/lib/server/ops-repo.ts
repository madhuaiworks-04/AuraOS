import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/client';
import { EmployeeProfile } from '@/types/aura';
import {
  CheckpointStatus,
  ExtendedWorkReport,
  OpsTaskRecord,
  OpsTaskStatus,
  SiteVisitRecord,
  TaskActivityLogRecord,
  TaskCheckpointRecord,
  TaskCommentRecord,
  TaskDependencyRecord,
  TimeSlotRecord,
} from '@/types/phase04';
import { assertPersistenceReady, listEmployeesRepo } from './workforce-repo';
import { listClientsRepo, listProjectsBundleRepo } from './crm-repo';
import { readOpsDb, writeOpsDb } from './ops-store';

let opsDevQueue: Promise<unknown> = Promise.resolve();
function withOpsDevLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = opsDevQueue.then(() => fn());
  opsDevQueue = next.catch(() => undefined);
  return next;
}

export const ALLOWED_TASK_TRANSITIONS: Record<OpsTaskStatus, OpsTaskStatus[]> = {
  Backlog: ['To Do', 'In Progress', 'Cancelled'],
  'To Do': ['In Progress', 'Blocked', 'Backlog', 'Cancelled'],
  'In Progress': ['Blocked', 'In Review', 'Completed', 'To Do', 'Cancelled'],
  Blocked: ['To Do', 'In Progress', 'Cancelled'],
  'In Review': ['Completed', 'In Progress', 'Blocked'],
  Completed: ['In Progress', 'To Do'],
  Cancelled: ['Backlog', 'To Do'],
};

function hasDependencyCycle(
  taskId: string,
  dependsOnTaskId: string,
  allDeps: { taskId: string; dependsOnTaskId: string }[]
): boolean {
  if (taskId === dependsOnTaskId) return true;
  const visited = new Set<string>();
  const stack = [dependsOnTaskId];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === taskId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const d of allDeps) {
      if (d.taskId === curr) stack.push(d.dependsOnTaskId);
    }
  }
  return false;
}

function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/* ==========================================================================
   TASKS, COMMENTS, DEPENDENCIES & COMPLETION
   ========================================================================== */

export async function listTasksBundleRepo(): Promise<{
  tasks: OpsTaskRecord[];
  comments: TaskCommentRecord[];
  dependencies: TaskDependencyRecord[];
  activityLogs: TaskActivityLogRecord[];
}> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [tRes, taRes, cRes, dRes, lRes, clRes, pRes, eRes] = await Promise.all([
      admin.from('tasks').select('*').order('created_at', { ascending: false }),
      admin.from('task_assignees').select('*'),
      admin.from('task_comments').select('*').order('created_at', { ascending: false }),
      admin.from('task_dependencies').select('*'),
      admin.from('task_activity_logs').select('*').order('created_at', { ascending: false }),
      admin.from('clients').select('id, company_name'),
      admin.from('projects').select('id, name'),
      admin.from('employees').select('id, full_name'),
    ]);

    const cMap = new Map<string, string>(
      (clRes.data ?? []).map((c: { id: string; company_name: string }) => [c.id, c.company_name])
    );
    const pMap = new Map<string, string>(
      (pRes.data ?? []).map((p: { id: string; name: string }) => [p.id, p.name])
    );
    const eMap = new Map<string, string>(
      (eRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );
    const tMap = new Map<string, { title: string; status: OpsTaskStatus }>(
      (tRes.data ?? []).map((t: { id: string; title: string; status: OpsTaskStatus }) => [
        t.id,
        { title: t.title, status: t.status },
      ])
    );

    const tasks: OpsTaskRecord[] = (tRes.data ?? []).map((t) => {
      const assignees = (taRes.data ?? []).filter((a) => a.task_id === t.id);
      return {
        id: t.id,
        taskCode: t.task_code,
        title: t.title,
        description: t.description ?? undefined,
        clientId: t.client_id,
        clientName: t.client_id ? cMap.get(t.client_id) ?? null : null,
        projectId: t.project_id,
        projectName: t.project_id ? pMap.get(t.project_id) ?? null : null,
        milestoneId: t.milestone_id,
        deliverableId: t.deliverable_id,
        assigneeIds: assignees.map((a) => a.employee_id),
        assigneeNames: assignees.map((a) => eMap.get(a.employee_id) ?? ''),
        createdById: t.created_by,
        createdByName: t.created_by ? eMap.get(t.created_by) ?? null : null,
        priority: t.priority,
        status: t.status,
        startDate: t.start_date,
        dueDate: t.due_date,
        estimatedHours: Number(t.estimated_hours ?? 0),
        actualHours: Number(t.actual_hours ?? 0),
        category: t.category,
        internalNotes: t.internal_notes ?? undefined,
        completionDate: t.completion_date,
        archivedAt: t.archived_at,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      };
    });

    return {
      tasks,
      comments: (cRes.data ?? []).map((c) => ({
        id: c.id,
        taskId: c.task_id,
        authorId: c.author_id,
        authorName: c.author_id ? eMap.get(c.author_id) ?? 'User' : 'System',
        body: c.body,
        isInternal: c.is_internal,
        createdAt: c.created_at,
      })),
      dependencies: (dRes.data ?? []).map((d) => ({
        id: d.id,
        taskId: d.task_id,
        dependsOnTaskId: d.depends_on_task_id,
        dependsOnTaskTitle: tMap.get(d.depends_on_task_id)?.title,
        dependsOnStatus: tMap.get(d.depends_on_task_id)?.status,
        isMandatory: d.is_mandatory,
      })),
      activityLogs: (lRes.data ?? []).map((l) => ({
        id: l.id,
        taskId: l.task_id,
        actorId: l.actor_id,
        actorName: l.actor_id ? eMap.get(l.actor_id) ?? 'User' : 'System',
        action: l.action,
        details: l.details ?? undefined,
        createdAt: l.created_at,
      })),
    };
  }

  const db = readOpsDb();
  const taskMap = new Map(db.tasks.map((t) => [t.id, t]));
  return {
    tasks: db.tasks,
    comments: db.comments,
    dependencies: db.dependencies.map((d) => ({
      ...d,
      dependsOnTaskTitle: taskMap.get(d.dependsOnTaskId)?.title ?? d.dependsOnTaskTitle,
      dependsOnStatus: taskMap.get(d.dependsOnTaskId)?.status ?? d.dependsOnStatus,
    })),
    activityLogs: db.activityLogs,
  };
}

export async function createTaskRepo(
  actor: EmployeeProfile,
  input: Partial<OpsTaskRecord> & { dependsOnTaskId?: string }
): Promise<OpsTaskRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { count } = await admin.from('tasks').select('*', { count: 'exact', head: true });
    const taskCode = `TSK-${101 + (count ?? 0)}`;
    const { data, error } = await admin
      .from('tasks')
      .insert({
        task_code: taskCode,
        title: input.title!.trim(),
        description: input.description?.trim() || null,
        client_id: input.clientId || null,
        project_id: input.projectId || null,
        milestone_id: input.milestoneId || null,
        deliverable_id: input.deliverableId || null,
        created_by: actor.id,
        priority: input.priority || 'Medium',
        status: input.status || 'To Do',
        start_date: input.startDate || null,
        due_date: input.dueDate || null,
        estimated_hours: Number(input.estimatedHours ?? 0),
        category: input.category || 'General',
        internal_notes: input.internalNotes?.trim() || null,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create task.');

    const assignees = input.assigneeIds?.length ? input.assigneeIds : [actor.id];
    for (const empId of assignees) {
      await admin
        .from('task_assignees')
        .upsert({ task_id: data.id, employee_id: empId }, { onConflict: 'task_id,employee_id' });
    }
    if (input.dependsOnTaskId) {
      await admin.from('task_dependencies').insert({
        task_id: data.id,
        depends_on_task_id: input.dependsOnTaskId,
        is_mandatory: true,
      });
    }
    await admin.from('task_activity_logs').insert({
      task_id: data.id,
      actor_id: actor.id,
      action: 'Created',
      details: `Task ${taskCode} created`,
    });

    return {
      id: data.id,
      taskCode: data.task_code,
      title: data.title,
      assigneeIds: assignees,
      assigneeNames: [],
      priority: data.priority,
      status: data.status,
      estimatedHours: Number(data.estimated_hours ?? 0),
      actualHours: Number(data.actual_hours ?? 0),
      category: data.category,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withOpsDevLock(async () => {
    const db = readOpsDb();
    const [emps, clients, projBundle] = await Promise.all([
      listEmployeesRepo(),
      listClientsRepo(),
      listProjectsBundleRepo(),
    ]);

    const assigneeIds = input.assigneeIds?.length ? input.assigneeIds : [actor.id];
    const assigneeNames = assigneeIds.map(
      (id) => emps.find((e) => e.id === id)?.fullName ?? 'Unknown'
    );
    const client = input.clientId ? clients.find((c) => c.id === input.clientId) : undefined;
    const project = input.projectId
      ? projBundle.projects.find((p) => p.id === input.projectId)
      : undefined;

    const task: OpsTaskRecord = {
      id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
      taskCode: `TSK-${101 + db.tasks.length}`,
      title: input.title!.trim(),
      description: input.description?.trim(),
      clientId: client?.id ?? null,
      clientName: client?.companyName ?? null,
      projectId: project?.id ?? null,
      projectName: project?.name ?? null,
      milestoneId: input.milestoneId ?? null,
      deliverableId: input.deliverableId ?? null,
      assigneeIds,
      assigneeNames,
      createdById: actor.id,
      createdByName: actor.fullName,
      priority: input.priority || 'Medium',
      status: input.status || 'To Do',
      startDate: input.startDate ?? null,
      dueDate: input.dueDate ?? null,
      estimatedHours: Number(input.estimatedHours ?? 0),
      actualHours: 0,
      category: input.category || 'General',
      internalNotes: input.internalNotes?.trim(),
      completionDate: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    db.tasks.unshift(task);
    if (input.dependsOnTaskId) {
      const depTask = db.tasks.find((t) => t.id === input.dependsOnTaskId);
      if (depTask) {
        db.dependencies.push({
          id: `dep-${crypto.randomUUID().slice(0, 8)}`,
          taskId: task.id,
          dependsOnTaskId: depTask.id,
          dependsOnTaskTitle: depTask.title,
          dependsOnStatus: depTask.status,
          isMandatory: true,
        });
      }
    }
    db.activityLogs.unshift({
      id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
      taskId: task.id,
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'Created',
      details: `Task ${task.taskCode} created`,
      createdAt: now,
    });
    writeOpsDb(db);
    return task;
  });
}

export async function updateTaskRepo(
  actor: EmployeeProfile,
  id: string,
  patch: Partial<OpsTaskRecord> & { addDependencyTaskId?: string },
  canManageAll: boolean
): Promise<OpsTaskRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: existing } = await admin.from('tasks').select('*').eq('id', id).maybeSingle();
    if (!existing) throw new Error('NOT_FOUND:Task not found.');

    if (patch.status && patch.status !== existing.status) {
      const allowed = ALLOWED_TASK_TRANSITIONS[existing.status as OpsTaskStatus] ?? [];
      if (!allowed.includes(patch.status)) {
        throw new Error(`BAD_REQUEST:Invalid status transition from ${existing.status} to ${patch.status}.`);
      }
    }

    if (patch.addDependencyTaskId) {
      const { data: allDeps } = await admin.from('task_dependencies').select('task_id, depends_on_task_id');
      const mapped = (allDeps ?? []).map((d) => ({
        taskId: d.task_id,
        dependsOnTaskId: d.depends_on_task_id,
      }));
      if (hasDependencyCycle(id, patch.addDependencyTaskId, mapped)) {
        throw new Error('BAD_REQUEST:Circular dependency detected.');
      }
      await admin.from('task_dependencies').upsert(
        { task_id: id, depends_on_task_id: patch.addDependencyTaskId, is_mandatory: true },
        { onConflict: 'task_id,depends_on_task_id' }
      );
    }

    if (patch.assigneeIds && canManageAll) {
      await admin.from('task_assignees').delete().eq('task_id', id);
      for (const empId of patch.assigneeIds) {
        await admin.from('task_assignees').insert({ task_id: id, employee_id: empId });
      }
    }

    const updates: Record<string, unknown> = { updated_at: now };
    if (patch.title !== undefined) updates.title = patch.title;
    if (patch.description !== undefined) updates.description = patch.description;
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.priority !== undefined) updates.priority = patch.priority;
    if (patch.dueDate !== undefined && canManageAll) updates.due_date = patch.dueDate;
    if (patch.actualHours !== undefined) updates.actual_hours = Number(patch.actualHours);

    const { data: updated, error } = await admin
      .from('tasks')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (error || !updated) throw new Error('Failed to update task.');

    await admin.from('task_activity_logs').insert({
      task_id: id,
      actor_id: actor.id,
      action: patch.status ? `Status -> ${patch.status}` : 'Updated',
      details: `Updated by ${actor.fullName}`,
    });

    return {
      id: updated.id,
      taskCode: updated.task_code,
      title: updated.title,
      assigneeIds: patch.assigneeIds ?? [],
      assigneeNames: [],
      priority: updated.priority,
      status: updated.status,
      estimatedHours: Number(updated.estimated_hours ?? 0),
      actualHours: Number(updated.actual_hours ?? 0),
      category: updated.category,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    };
  }

  return withOpsDevLock(async () => {
    const db = readOpsDb();
    const idx = db.tasks.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('NOT_FOUND:Task not found.');
    const existing = db.tasks[idx];

    if (patch.status && patch.status !== existing.status) {
      const allowed = ALLOWED_TASK_TRANSITIONS[existing.status] ?? [];
      if (!allowed.includes(patch.status)) {
        throw new Error(`BAD_REQUEST:Invalid status transition from ${existing.status} to ${patch.status}.`);
      }
    }

    if (patch.addDependencyTaskId) {
      if (hasDependencyCycle(id, patch.addDependencyTaskId, db.dependencies)) {
        throw new Error('BAD_REQUEST:Circular dependency detected.');
      }
      const depTask = db.tasks.find((t) => t.id === patch.addDependencyTaskId);
      if (!depTask) throw new Error('NOT_FOUND:Dependency task not found.');
      if (!db.dependencies.some((d) => d.taskId === id && d.dependsOnTaskId === depTask.id)) {
        db.dependencies.push({
          id: `dep-${crypto.randomUUID().slice(0, 8)}`,
          taskId: id,
          dependsOnTaskId: depTask.id,
          dependsOnTaskTitle: depTask.title,
          dependsOnStatus: depTask.status,
          isMandatory: true,
        });
      }
    }

    let assigneeNames = existing.assigneeNames;
    let assigneeIds = existing.assigneeIds;
    if (patch.assigneeIds && canManageAll) {
      const emps = await listEmployeesRepo();
      assigneeIds = patch.assigneeIds;
      assigneeNames = assigneeIds.map((eid) => emps.find((e) => e.id === eid)?.fullName ?? 'Unknown');
    }

    db.tasks[idx] = {
      ...existing,
      ...patch,
      id,
      assigneeIds,
      assigneeNames,
      dueDate: canManageAll && patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
      updatedAt: now,
    };
    db.activityLogs.unshift({
      id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
      taskId: id,
      actorId: actor.id,
      actorName: actor.fullName,
      action: patch.status ? `Status -> ${patch.status}` : 'Updated',
      details: `Updated by ${actor.fullName}`,
      createdAt: now,
    });
    writeOpsDb(db);
    return db.tasks[idx];
  });
}

export async function completeTaskRepo(
  actor: EmployeeProfile,
  taskId: string,
  overrideReason: string | undefined,
  canOverride: boolean
): Promise<OpsTaskRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data, error } = await admin.rpc('complete_task_atomic', {
      p_task_id: taskId,
      p_actor_id: actor.id,
      p_override_reason: overrideReason || null,
    });
    if (error || !data) {
      const msg = error?.message || '';
      for (const prefix of ['CONFLICT:', 'FORBIDDEN:', 'NOT_FOUND:']) {
        if (msg.includes(prefix)) throw new Error(msg.slice(msg.indexOf(prefix)));
      }
      throw new Error('Task completion failed.');
    }
    return {
      id: data.id,
      taskCode: data.task_code,
      title: data.title,
      assigneeIds: [],
      assigneeNames: [],
      priority: data.priority,
      status: data.status,
      estimatedHours: Number(data.estimated_hours ?? 0),
      actualHours: Number(data.actual_hours ?? 0),
      category: data.category,
      completionDate: data.completion_date,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withOpsDevLock(() => {
    const db = readOpsDb();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error('NOT_FOUND:Task not found.');
    if (task.status === 'Completed') {
      throw new Error('CONFLICT:Task is already completed.');
    }

    const blocking = db.dependencies.filter((d) => {
      if (d.taskId !== taskId || !d.isMandatory) return false;
      const dep = db.tasks.find((t) => t.id === d.dependsOnTaskId);
      return dep && dep.status !== 'Completed';
    });

    if (blocking.length > 0) {
      if (!canOverride || !overrideReason?.trim()) {
        throw new Error('CONFLICT:Mandatory task dependencies remain incomplete.');
      }
    }

    task.status = 'Completed';
    task.completionDate = now;
    task.updatedAt = now;

    db.activityLogs.unshift({
      id: `tlog-${crypto.randomUUID().slice(0, 8)}`,
      taskId,
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'Completed',
      details:
        blocking.length > 0
          ? `Manager override: ${overrideReason}`
          : 'Task marked completed',
      createdAt: now,
    });
    writeOpsDb(db);
    return task;
  });
}

export async function addTaskCommentRepo(
  actor: EmployeeProfile,
  taskId: string,
  body: string,
  isInternal = false
): Promise<TaskCommentRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data, error } = await admin
      .from('task_comments')
      .insert({ task_id: taskId, author_id: actor.id, body: body.trim(), is_internal: isInternal })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to post comment.');
    return {
      id: data.id,
      taskId: data.task_id,
      authorId: data.author_id,
      authorName: actor.fullName,
      body: data.body,
      isInternal: data.is_internal,
      createdAt: data.created_at,
    };
  }

  return withOpsDevLock(() => {
    const db = readOpsDb();
    const comment: TaskCommentRecord = {
      id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
      taskId,
      authorId: actor.id,
      authorName: actor.fullName,
      body: body.trim(),
      isInternal,
      createdAt: now,
    };
    db.comments.unshift(comment);
    writeOpsDb(db);
    return comment;
  });
}

/* ==========================================================================
   CHECKPOINTS, TIME SLOTS, SITE VISITS & WORK REPORTS
   ========================================================================== */

export async function listCheckpointsRepo(): Promise<TaskCheckpointRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data } = await admin.from('task_checkpoints').select('*').order('target_date');
    return (data ?? []).map((c) => ({
      id: c.id,
      taskId: c.task_id,
      projectId: c.project_id,
      employeeId: c.employee_id,
      title: c.title,
      description: c.description ?? undefined,
      targetDate: c.target_date,
      completionDate: c.completion_date,
      status: c.status,
      progressUpdate: c.progress_update ?? undefined,
      blockerInfo: c.blocker_info ?? undefined,
      managerFeedback: c.manager_feedback ?? undefined,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    }));
  }
  return readOpsDb().checkpoints;
}

export async function createCheckpointRepo(
  input: Partial<TaskCheckpointRecord>
): Promise<TaskCheckpointRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('task_checkpoints')
      .insert({
        task_id: input.taskId!,
        project_id: input.projectId || null,
        employee_id: input.employeeId || null,
        title: input.title!.trim(),
        description: input.description?.trim() || null,
        target_date: input.targetDate!,
        status: 'Pending',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create checkpoint.');
    return {
      id: data.id,
      taskId: data.task_id,
      title: data.title,
      targetDate: data.target_date,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }
  return withOpsDevLock(async () => {
    const db = readOpsDb();
    const emps = await listEmployeesRepo();
    const emp = input.employeeId ? emps.find((e) => e.id === input.employeeId) : undefined;
    const task = db.tasks.find((t) => t.id === input.taskId);
    const chk: TaskCheckpointRecord = {
      id: `chk-${crypto.randomUUID().slice(0, 8)}`,
      taskId: input.taskId!,
      taskTitle: task?.title,
      projectId: task?.projectId ?? input.projectId ?? null,
      projectName: task?.projectName ?? null,
      employeeId: emp?.id ?? null,
      employeeName: emp?.fullName ?? null,
      title: input.title!.trim(),
      description: input.description?.trim(),
      targetDate: input.targetDate!,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    };
    db.checkpoints.unshift(chk);
    writeOpsDb(db);
    return chk;
  });
}

export async function updateCheckpointRepo(
  id: string,
  patch: Partial<TaskCheckpointRecord>
): Promise<TaskCheckpointRecord | null> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const updates: Record<string, unknown> = { updated_at: now };
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.progressUpdate !== undefined) updates.progress_update = patch.progressUpdate;
    if (patch.blockerInfo !== undefined) updates.blocker_info = patch.blockerInfo;
    if (patch.managerFeedback !== undefined) updates.manager_feedback = patch.managerFeedback;
    if (patch.status === 'Approved') updates.completion_date = now.slice(0, 10);

    const { data, error } = await admin
      .from('task_checkpoints')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      taskId: data.task_id,
      title: data.title,
      targetDate: data.target_date,
      status: data.status as CheckpointStatus,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }
  return withOpsDevLock(() => {
    const db = readOpsDb();
    const idx = db.checkpoints.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    db.checkpoints[idx] = {
      ...db.checkpoints[idx],
      ...patch,
      id,
      completionDate: patch.status === 'Approved' ? now.slice(0, 10) : db.checkpoints[idx].completionDate,
      updatedAt: now,
    };
    writeOpsDb(db);
    return db.checkpoints[idx];
  });
}

export async function listTimeSlotsRepo(): Promise<TimeSlotRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data } = await admin.from('time_slots').select('*').order('slot_date', { ascending: false });
    return (data ?? []).map((s) => ({
      id: s.id,
      employeeId: s.employee_id,
      employeeName: '',
      slotDate: s.slot_date,
      startTime: s.start_time,
      endTime: s.end_time,
      taskId: s.task_id,
      projectId: s.project_id,
      activityDescription: s.activity_description,
      status: s.status,
      createdAt: s.created_at,
      updatedAt: s.updated_at,
    }));
  }
  return readOpsDb().timeSlots;
}

export async function createTimeSlotRepo(
  actor: EmployeeProfile,
  input: Partial<TimeSlotRecord>
): Promise<TimeSlotRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const empId = input.employeeId || actor.id;
  if (input.endTime! <= input.startTime!) {
    throw new Error('BAD_REQUEST:End time must be after start time.');
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: existing } = await admin
      .from('time_slots')
      .select('start_time, end_time, status')
      .eq('employee_id', empId)
      .eq('slot_date', input.slotDate!)
      .neq('status', 'Cancelled');

    const overlap = (existing ?? []).some((s) =>
      timesOverlap(input.startTime!, input.endTime!, s.start_time, s.end_time)
    );
    if (overlap) {
      throw new Error('CONFLICT:Overlapping time slot exists for this employee and date.');
    }

    const { data, error } = await admin
      .from('time_slots')
      .insert({
        employee_id: empId,
        slot_date: input.slotDate!,
        start_time: input.startTime!,
        end_time: input.endTime!,
        task_id: input.taskId || null,
        project_id: input.projectId || null,
        activity_description: input.activityDescription!.trim(),
        status: 'Planned',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create time slot.');
    return {
      id: data.id,
      employeeId: data.employee_id,
      employeeName: actor.fullName,
      slotDate: data.slot_date,
      startTime: data.start_time,
      endTime: data.end_time,
      activityDescription: data.activity_description,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withOpsDevLock(async () => {
    const db = readOpsDb();
    const overlap = db.timeSlots.some(
      (s) =>
        s.employeeId === empId &&
        s.slotDate === input.slotDate &&
        s.status !== 'Cancelled' &&
        timesOverlap(input.startTime!, input.endTime!, s.startTime, s.endTime)
    );
    if (overlap) {
      throw new Error('CONFLICT:Overlapping time slot exists for this employee and date.');
    }

    const emps = await listEmployeesRepo();
    const emp = emps.find((e) => e.id === empId);
    const task = input.taskId ? db.tasks.find((t) => t.id === input.taskId) : undefined;
    const slot: TimeSlotRecord = {
      id: `tslot-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: empId,
      employeeName: emp?.fullName ?? actor.fullName,
      slotDate: input.slotDate!,
      startTime: input.startTime!,
      endTime: input.endTime!,
      taskId: task?.id ?? null,
      taskTitle: task?.title ?? null,
      projectId: task?.projectId ?? input.projectId ?? null,
      projectName: task?.projectName ?? null,
      activityDescription: input.activityDescription!.trim(),
      status: 'Planned',
      createdAt: now,
      updatedAt: now,
    };
    db.timeSlots.unshift(slot);
    writeOpsDb(db);
    return slot;
  });
}

export async function listSiteVisitsRepo(): Promise<SiteVisitRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data } = await admin.from('site_visits').select('*').order('visit_date', { ascending: false });
    return (data ?? []).map((s) => ({
      id: s.id,
      visitCode: s.visit_code,
      title: s.title,
      clientId: s.client_id,
      projectId: s.project_id,
      assignedEmployeeId: s.assigned_employee_id,
      location: s.location,
      visitDate: s.visit_date,
      startTime: s.start_time,
      endTime: s.end_time,
      purpose: s.purpose,
      contactPerson: s.contact_person ?? undefined,
      contactNumber: s.contact_number ?? undefined,
      status: s.status,
      visitNotes: s.visit_notes ?? undefined,
      followUpActions: s.follow_up_actions ?? undefined,
      createdAt: s.created_at,
      updatedAt: s.updated_at,
    }));
  }
  return readOpsDb().siteVisits;
}

export async function createSiteVisitRepo(
  actor: EmployeeProfile,
  input: Partial<SiteVisitRecord>
): Promise<SiteVisitRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { count } = await admin.from('site_visits').select('*', { count: 'exact', head: true });
    const visitCode = `SV-${101 + (count ?? 0)}`;
    const { data, error } = await admin
      .from('site_visits')
      .insert({
        visit_code: visitCode,
        title: input.title!.trim(),
        client_id: input.clientId || null,
        project_id: input.projectId || null,
        assigned_employee_id: input.assignedEmployeeId || actor.id,
        location: input.location!.trim(),
        visit_date: input.visitDate!,
        start_time: input.startTime!,
        end_time: input.endTime!,
        purpose: input.purpose!.trim(),
        contact_person: input.contactPerson?.trim() || null,
        contact_number: input.contactNumber?.trim() || null,
        status: 'Scheduled',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to schedule site visit.');
    return {
      id: data.id,
      visitCode: data.visit_code,
      title: data.title,
      location: data.location,
      visitDate: data.visit_date,
      startTime: data.start_time,
      endTime: data.end_time,
      purpose: data.purpose,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }
  return withOpsDevLock(async () => {
    const db = readOpsDb();
    const [emps, clients, projBundle] = await Promise.all([
      listEmployeesRepo(),
      listClientsRepo(),
      listProjectsBundleRepo(),
    ]);
    const emp = emps.find((e) => e.id === (input.assignedEmployeeId || actor.id));
    const client = input.clientId ? clients.find((c) => c.id === input.clientId) : undefined;
    const proj = input.projectId ? projBundle.projects.find((p) => p.id === input.projectId) : undefined;
    const sv: SiteVisitRecord = {
      id: `sv-${crypto.randomUUID().slice(0, 8)}`,
      visitCode: `SV-${101 + db.siteVisits.length}`,
      title: input.title!.trim(),
      clientId: client?.id ?? null,
      clientName: client?.companyName ?? null,
      projectId: proj?.id ?? null,
      projectName: proj?.name ?? null,
      assignedEmployeeId: emp?.id ?? actor.id,
      assignedEmployeeName: emp?.fullName ?? actor.fullName,
      location: input.location!.trim(),
      visitDate: input.visitDate!,
      startTime: input.startTime!,
      endTime: input.endTime!,
      purpose: input.purpose!.trim(),
      contactPerson: input.contactPerson?.trim(),
      contactNumber: input.contactNumber?.trim(),
      status: 'Scheduled',
      createdAt: now,
      updatedAt: now,
    };
    db.siteVisits.unshift(sv);
    writeOpsDb(db);
    return sv;
  });
}

export async function listExtendedWorkReportsRepo(): Promise<ExtendedWorkReport[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [rRes, eRes] = await Promise.all([
      admin.from('daily_work_reports').select('*').order('report_date', { ascending: false }),
      admin.from('employees').select('id, full_name'),
    ]);
    const eMap = new Map<string, string>(
      (eRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );
    return (rRes.data ?? []).map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      employeeName: eMap.get(r.employee_id) ?? '',
      reportDate: r.report_date,
      tasksWorkedOn: r.tasks_worked_on ?? [],
      summary: r.summary,
      workInProgress: r.work_in_progress ?? undefined,
      blockers: r.blockers ?? undefined,
      timeSpentMinutes: r.time_spent_minutes ?? 0,
      nextDayPlan: r.next_day_plan ?? undefined,
      attachments: r.attachments ?? [],
      reviewStatus: r.review_status ?? 'Submitted',
      managerFeedback: r.manager_feedback ?? undefined,
      feedbackBy: r.feedback_by ? eMap.get(r.feedback_by) : undefined,
      createdAt: r.created_at,
    }));
  }
  return readOpsDb().workReports;
}

export async function createExtendedWorkReportRepo(
  actor: EmployeeProfile,
  input: Partial<ExtendedWorkReport>
): Promise<ExtendedWorkReport> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('daily_work_reports')
      .insert({
        employee_id: actor.id,
        report_date: input.reportDate || now.slice(0, 10),
        tasks_worked_on: input.tasksWorkedOn ?? [],
        summary: input.summary!.trim(),
        work_in_progress: input.workInProgress?.trim() || null,
        blockers: input.blockers?.trim() || 'None',
        time_spent_minutes: Number(input.timeSpentMinutes ?? 0),
        next_day_plan: input.nextDayPlan?.trim() || null,
        attachments: input.attachments ?? [],
        review_status: 'Submitted',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to submit daily work report.');
    return {
      id: data.id,
      employeeId: data.employee_id,
      employeeName: actor.fullName,
      reportDate: data.report_date,
      tasksWorkedOn: data.tasks_worked_on ?? [],
      summary: data.summary,
      timeSpentMinutes: data.time_spent_minutes ?? 0,
      attachments: data.attachments ?? [],
      reviewStatus: data.review_status,
      createdAt: data.created_at,
    };
  }
  return withOpsDevLock(() => {
    const db = readOpsDb();
    const rep: ExtendedWorkReport = {
      id: `wrep-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: actor.id,
      employeeName: actor.fullName,
      reportDate: input.reportDate || now.slice(0, 10),
      tasksWorkedOn: input.tasksWorkedOn ?? [],
      summary: input.summary!.trim(),
      workInProgress: input.workInProgress?.trim(),
      blockers: input.blockers?.trim() || 'None',
      timeSpentMinutes: Number(input.timeSpentMinutes ?? 0),
      nextDayPlan: input.nextDayPlan?.trim(),
      attachments: input.attachments ?? [],
      reviewStatus: 'Submitted',
      createdAt: now,
    };
    db.workReports.unshift(rep);
    writeOpsDb(db);
    return rep;
  });
}

export async function reviewExtendedWorkReportRepo(
  actor: EmployeeProfile,
  id: string,
  reviewStatus: 'Reviewed' | 'Correction Requested',
  managerFeedback: string
): Promise<ExtendedWorkReport | null> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('daily_work_reports')
      .update({
        review_status: reviewStatus,
        manager_feedback: managerFeedback,
        feedback_by: actor.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      employeeId: data.employee_id,
      employeeName: '',
      reportDate: data.report_date,
      tasksWorkedOn: data.tasks_worked_on ?? [],
      summary: data.summary,
      timeSpentMinutes: data.time_spent_minutes ?? 0,
      attachments: data.attachments ?? [],
      reviewStatus: data.review_status,
      managerFeedback: data.manager_feedback ?? undefined,
      feedbackBy: actor.fullName,
      createdAt: data.created_at,
    };
  }
  return withOpsDevLock(() => {
    const db = readOpsDb();
    const rep = db.workReports.find((r) => r.id === id);
    if (!rep) return null;
    rep.reviewStatus = reviewStatus;
    rep.managerFeedback = managerFeedback;
    rep.feedbackBy = actor.fullName;
    writeOpsDb(db);
    return rep;
  });
}
