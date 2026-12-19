import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/client';
import { EmployeeProfile } from '@/types/aura';
import {
  ApprovalStatus,
  ApprovalType,
  ClientApprovalHistoryRecord,
  ClientApprovalRecord,
  ClientRecord,
  CrmProjectRecord,
  DeliverableVersionRecord,
  LeadActivityRecord,
  LeadRecord,
  LeadStatus,
  MeetingRecord,
  ProjectDeliverableRecord,
  ProjectMemberRecord,
  ProjectMilestoneRecord,
} from '@/types/phase03';
import { assertPersistenceReady, listEmployeesRepo } from './workforce-repo';
import { readCrmDb, writeCrmDb } from './crm-store';

let crmDevQueue: Promise<unknown> = Promise.resolve();
function withCrmDevLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = crmDevQueue.then(() => fn());
  crmDevQueue = next.catch(() => undefined);
  return next;
}

export const ALLOWED_LEAD_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  New: ['Contacted', 'Qualified', 'Lost'],
  Contacted: ['Qualified', 'Proposal Sent', 'Lost', 'New'],
  Qualified: ['Proposal Sent', 'Negotiation', 'Lost', 'Contacted'],
  'Proposal Sent': ['Negotiation', 'Won', 'Lost', 'Qualified'],
  Negotiation: ['Won', 'Lost', 'Proposal Sent'],
  Won: [],
  Lost: ['New', 'Contacted'],
};

function mapRpcErr(raw: string, fallback: string): Error {
  for (const prefix of ['CONFLICT:', 'BAD_REQUEST:', 'FORBIDDEN:', 'NOT_FOUND:']) {
    if (raw.includes(prefix)) {
      return new Error(raw.slice(raw.indexOf(prefix)));
    }
  }
  return new Error(fallback);
}

export function computeProjectProgress(
  milestones: ProjectMilestoneRecord[],
  deliverables: ProjectDeliverableRecord[],
  status: CrmProjectRecord['status']
): number {
  if (status === 'Completed') return 100;
  const totalItems = milestones.length + deliverables.length;
  if (totalItems === 0) return 0;
  const completedMilestones = milestones.filter((m) => m.status === 'Completed').length;
  const completedDeliverables = deliverables.filter(
    (d) => d.reviewStatus === 'Approved' || d.reviewStatus === 'Delivered'
  ).length;
  return Math.round(((completedMilestones + completedDeliverables) / totalItems) * 100);
}

/* ==========================================================================
   CLIENTS
   ========================================================================== */

export async function listClientsRepo(): Promise<ClientRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [clRes, empRes] = await Promise.all([
      admin.from('clients').select('*').order('company_name'),
      admin.from('employees').select('id, full_name'),
    ]);
    const empMap = new Map<string, string>(
      (empRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );
    return (clRes.data ?? []).map((c) => ({
      id: c.id,
      clientCode: c.client_code,
      companyName: c.company_name,
      contactPerson: c.contact_person,
      email: c.email,
      phone: c.phone ?? '',
      whatsapp: c.whatsapp ?? undefined,
      businessCategory: c.business_category,
      website: c.website ?? undefined,
      address: c.address ?? undefined,
      city: c.city ?? undefined,
      state: c.state ?? undefined,
      gstin: c.gstin ?? undefined,
      clientSource: c.client_source ?? undefined,
      assignedAccountManagerId: c.assigned_account_manager_id,
      assignedAccountManagerName: c.assigned_account_manager_id
        ? empMap.get(c.assigned_account_manager_id) ?? null
        : null,
      status: c.status,
      notes: c.notes ?? undefined,
      archivedAt: c.archived_at,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    }));
  }
  return readCrmDb().clients;
}

export async function createClientRepo(
  input: Partial<ClientRecord>
): Promise<ClientRecord> {
  assertPersistenceReady();
  const emailLower = input.email!.trim().toLowerCase();
  const companyLower = input.companyName!.trim().toLowerCase();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: dup } = await admin
      .from('clients')
      .select('id')
      .ilike('email', emailLower)
      .maybeSingle();
    if (dup) throw new Error('CONFLICT:A client with this email already exists.');

    const { count } = await admin.from('clients').select('*', { count: 'exact', head: true });
    const clientCode = `CL-${String((count ?? 0) + 1).padStart(3, '0')}`;

    const { data, error } = await admin
      .from('clients')
      .insert({
        client_code: clientCode,
        company_name: input.companyName!.trim(),
        contact_person: input.contactPerson!.trim(),
        email: emailLower,
        phone: input.phone?.trim() || '',
        whatsapp: input.whatsapp?.trim() || null,
        business_category: input.businessCategory!.trim(),
        website: input.website?.trim() || null,
        address: input.address?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        gstin: input.gstin?.trim() || null,
        client_source: input.clientSource?.trim() || null,
        assigned_account_manager_id: input.assignedAccountManagerId || null,
        status: input.status || 'Active',
        notes: input.notes?.trim() || null,
      })
      .select('*')
      .single();

    if (error || !data) {
      if (error?.code === '23505') throw new Error('CONFLICT:Duplicate client record.');
      throw new Error('Failed to create client.');
    }
    return {
      id: data.id,
      clientCode: data.client_code,
      companyName: data.company_name,
      contactPerson: data.contact_person,
      email: data.email,
      phone: data.phone ?? '',
      businessCategory: data.business_category,
      assignedAccountManagerId: data.assigned_account_manager_id,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    if (
      db.clients.some(
        (c) =>
          c.email.toLowerCase() === emailLower ||
          c.companyName.trim().toLowerCase() === companyLower
      )
    ) {
      throw new Error('CONFLICT:A client with this email or company name already exists.');
    }
    const emps = await listEmployeesRepo();
    const mgr = input.assignedAccountManagerId
      ? emps.find((e) => e.id === input.assignedAccountManagerId)
      : undefined;

    const client: ClientRecord = {
      id: `cl-${crypto.randomUUID().slice(0, 8)}`,
      clientCode: `CL-${String(db.clients.length + 1).padStart(3, '0')}`,
      companyName: input.companyName!.trim(),
      contactPerson: input.contactPerson!.trim(),
      email: emailLower,
      phone: input.phone?.trim() || '',
      whatsapp: input.whatsapp?.trim(),
      businessCategory: input.businessCategory!.trim(),
      website: input.website?.trim(),
      address: input.address?.trim(),
      city: input.city?.trim(),
      state: input.state?.trim(),
      gstin: input.gstin?.trim(),
      clientSource: input.clientSource?.trim(),
      assignedAccountManagerId: mgr?.id ?? null,
      assignedAccountManagerName: mgr?.fullName ?? null,
      status: input.status || 'Active',
      notes: input.notes?.trim(),
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.clients.unshift(client);
    writeCrmDb(db);
    return client;
  });
}

export async function updateClientRepo(
  id: string,
  patch: Partial<ClientRecord>
): Promise<ClientRecord | null> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const updates: Record<string, unknown> = { updated_at: now };
    if (patch.companyName !== undefined) updates.company_name = patch.companyName;
    if (patch.contactPerson !== undefined) updates.contact_person = patch.contactPerson;
    if (patch.phone !== undefined) updates.phone = patch.phone;
    if (patch.businessCategory !== undefined) updates.business_category = patch.businessCategory;
    if (patch.assignedAccountManagerId !== undefined)
      updates.assigned_account_manager_id = patch.assignedAccountManagerId || null;
    if (patch.status !== undefined) {
      updates.status = patch.status;
      if (patch.status === 'Archived') updates.archived_at = now;
    }
    if (patch.notes !== undefined) updates.notes = patch.notes;

    const { data, error } = await admin
      .from('clients')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      clientCode: data.client_code,
      companyName: data.company_name,
      contactPerson: data.contact_person,
      email: data.email,
      phone: data.phone ?? '',
      businessCategory: data.business_category,
      assignedAccountManagerId: data.assigned_account_manager_id,
      status: data.status,
      notes: data.notes ?? undefined,
      archivedAt: data.archived_at,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    const idx = db.clients.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    const emps = await listEmployeesRepo();
    const mgr =
      patch.assignedAccountManagerId !== undefined
        ? emps.find((e) => e.id === patch.assignedAccountManagerId)
        : undefined;
    db.clients[idx] = {
      ...db.clients[idx],
      ...patch,
      id,
      assignedAccountManagerName:
        patch.assignedAccountManagerId !== undefined
          ? mgr?.fullName ?? null
          : db.clients[idx].assignedAccountManagerName,
      archivedAt:
        patch.status === 'Archived' ? now : db.clients[idx].archivedAt,
      updatedAt: now,
    };
    writeCrmDb(db);
    return db.clients[idx];
  });
}

/* ==========================================================================
   LEADS & CONVERSION
   ========================================================================== */

export async function listLeadsRepo(): Promise<{
  leads: LeadRecord[];
  activities: LeadActivityRecord[];
}> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [ldRes, actRes, empRes] = await Promise.all([
      admin.from('leads').select('*').order('created_at', { ascending: false }),
      admin.from('lead_activities').select('*').order('created_at', { ascending: false }),
      admin.from('employees').select('id, full_name'),
    ]);
    const empMap = new Map<string, string>(
      (empRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );
    return {
      leads: (ldRes.data ?? []).map((l) => ({
        id: l.id,
        leadCode: l.lead_code,
        contactName: l.contact_name,
        businessName: l.business_name,
        email: l.email,
        phone: l.phone ?? '',
        serviceInterested: l.service_interested,
        leadSource: l.lead_source ?? undefined,
        estimatedDealValue: Number(l.estimated_deal_value ?? 0),
        assignedEmployeeId: l.assigned_employee_id,
        assignedEmployeeName: l.assigned_employee_id
          ? empMap.get(l.assigned_employee_id) ?? null
          : null,
        expectedClosingDate: l.expected_closing_date ?? undefined,
        priority: l.priority,
        status: l.status,
        notes: l.notes ?? undefined,
        nextFollowUpDate: l.next_follow_up_date ?? undefined,
        convertedClientId: l.converted_client_id,
        convertedAt: l.converted_at,
        createdAt: l.created_at,
        updatedAt: l.updated_at,
      })),
      activities: (actRes.data ?? []).map((a) => ({
        id: a.id,
        leadId: a.lead_id,
        actorId: a.actor_id,
        actorName: a.actor_id ? empMap.get(a.actor_id) ?? 'Team' : 'System',
        activityType: a.activity_type,
        summary: a.summary,
        createdAt: a.created_at,
      })),
    };
  }
  const db = readCrmDb();
  return { leads: db.leads, activities: db.leadActivities };
}

export async function createLeadRepo(
  actor: EmployeeProfile,
  input: Partial<LeadRecord>
): Promise<LeadRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { count } = await admin.from('leads').select('*', { count: 'exact', head: true });
    const leadCode = `LD-${String((count ?? 0) + 1).padStart(3, '0')}`;
    const { data, error } = await admin
      .from('leads')
      .insert({
        lead_code: leadCode,
        contact_name: input.contactName!.trim(),
        business_name: input.businessName!.trim(),
        email: input.email!.trim().toLowerCase(),
        phone: input.phone?.trim() || '',
        service_interested: input.serviceInterested!.trim(),
        lead_source: input.leadSource?.trim() || null,
        estimated_deal_value: Number(input.estimatedDealValue ?? 0),
        assigned_employee_id: input.assignedEmployeeId || actor.id,
        expected_closing_date: input.expectedClosingDate || null,
        priority: input.priority || 'Medium',
        status: input.status || 'New',
        notes: input.notes?.trim() || null,
        next_follow_up_date: input.nextFollowUpDate || null,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create lead.');
    await admin.from('lead_activities').insert({
      lead_id: data.id,
      actor_id: actor.id,
      activity_type: 'Created',
      summary: `Lead ${leadCode} created for ${data.business_name}`,
    });
    return {
      id: data.id,
      leadCode: data.lead_code,
      contactName: data.contact_name,
      businessName: data.business_name,
      email: data.email,
      phone: data.phone ?? '',
      serviceInterested: data.service_interested,
      estimatedDealValue: Number(data.estimated_deal_value ?? 0),
      assignedEmployeeId: data.assigned_employee_id,
      priority: data.priority,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    const emps = await listEmployeesRepo();
    const assignee = emps.find((e) => e.id === (input.assignedEmployeeId || actor.id));
    const lead: LeadRecord = {
      id: `ld-${crypto.randomUUID().slice(0, 8)}`,
      leadCode: `LD-${String(db.leads.length + 1).padStart(3, '0')}`,
      contactName: input.contactName!.trim(),
      businessName: input.businessName!.trim(),
      email: input.email!.trim().toLowerCase(),
      phone: input.phone?.trim() || '',
      serviceInterested: input.serviceInterested!.trim(),
      leadSource: input.leadSource?.trim(),
      estimatedDealValue: Number(input.estimatedDealValue ?? 0),
      assignedEmployeeId: assignee?.id ?? actor.id,
      assignedEmployeeName: assignee?.fullName ?? actor.fullName,
      expectedClosingDate: input.expectedClosingDate,
      priority: input.priority || 'Medium',
      status: input.status || 'New',
      notes: input.notes?.trim(),
      nextFollowUpDate: input.nextFollowUpDate,
      convertedClientId: null,
      convertedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.leads.unshift(lead);
    db.leadActivities.unshift({
      id: `lact-${crypto.randomUUID().slice(0, 8)}`,
      leadId: lead.id,
      actorId: actor.id,
      actorName: actor.fullName,
      activityType: 'Created',
      summary: `Lead ${lead.leadCode} created for ${lead.businessName}`,
      createdAt: now,
    });
    writeCrmDb(db);
    return lead;
  });
}

export async function updateLeadRepo(
  actor: EmployeeProfile,
  id: string,
  patch: Partial<LeadRecord> & { activityNote?: string }
): Promise<LeadRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: existing } = await admin.from('leads').select('*').eq('id', id).maybeSingle();
    if (!existing) throw new Error('NOT_FOUND:Lead not found.');

    if (patch.status && patch.status !== existing.status) {
      const allowed = ALLOWED_LEAD_TRANSITIONS[existing.status as LeadStatus] ?? [];
      if (!allowed.includes(patch.status)) {
        throw new Error(
          `BAD_REQUEST:Invalid stage transition from ${existing.status} to ${patch.status}.`
        );
      }
    }

    const updates: Record<string, unknown> = { updated_at: now };
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.assignedEmployeeId !== undefined)
      updates.assigned_employee_id = patch.assignedEmployeeId || null;
    if (patch.nextFollowUpDate !== undefined)
      updates.next_follow_up_date = patch.nextFollowUpDate || null;
    if (patch.notes !== undefined) updates.notes = patch.notes;
    if (patch.priority !== undefined) updates.priority = patch.priority;
    if (patch.estimatedDealValue !== undefined)
      updates.estimated_deal_value = Number(patch.estimatedDealValue);

    const { data: updated, error } = await admin
      .from('leads')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (error || !updated) throw new Error('Failed to update lead.');

    if (patch.status && patch.status !== existing.status) {
      await admin.from('lead_activities').insert({
        lead_id: id,
        actor_id: actor.id,
        activity_type: 'Stage Changed',
        summary: `Moved from ${existing.status} to ${patch.status}`,
      });
    }
    if (patch.activityNote?.trim()) {
      await admin.from('lead_activities').insert({
        lead_id: id,
        actor_id: actor.id,
        activity_type: 'Follow-up Note',
        summary: patch.activityNote.trim(),
      });
    }

    return {
      id: updated.id,
      leadCode: updated.lead_code,
      contactName: updated.contact_name,
      businessName: updated.business_name,
      email: updated.email,
      phone: updated.phone ?? '',
      serviceInterested: updated.service_interested,
      estimatedDealValue: Number(updated.estimated_deal_value ?? 0),
      assignedEmployeeId: updated.assigned_employee_id,
      priority: updated.priority,
      status: updated.status,
      notes: updated.notes ?? undefined,
      nextFollowUpDate: updated.next_follow_up_date ?? undefined,
      convertedClientId: updated.converted_client_id,
      convertedAt: updated.converted_at,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    const idx = db.leads.findIndex((l) => l.id === id);
    if (idx === -1) throw new Error('NOT_FOUND:Lead not found.');
    const existing = db.leads[idx];

    if (patch.status && patch.status !== existing.status) {
      const allowed = ALLOWED_LEAD_TRANSITIONS[existing.status] ?? [];
      if (!allowed.includes(patch.status)) {
        throw new Error(
          `BAD_REQUEST:Invalid stage transition from ${existing.status} to ${patch.status}.`
        );
      }
      db.leadActivities.unshift({
        id: `lact-${crypto.randomUUID().slice(0, 8)}`,
        leadId: id,
        actorId: actor.id,
        actorName: actor.fullName,
        activityType: 'Stage Changed',
        summary: `Moved from ${existing.status} to ${patch.status}`,
        createdAt: now,
      });
    }

    if (patch.activityNote?.trim()) {
      db.leadActivities.unshift({
        id: `lact-${crypto.randomUUID().slice(0, 8)}`,
        leadId: id,
        actorId: actor.id,
        actorName: actor.fullName,
        activityType: 'Follow-up Note',
        summary: patch.activityNote.trim(),
        createdAt: now,
      });
    }

    const emps = await listEmployeesRepo();
    const assignee =
      patch.assignedEmployeeId !== undefined
        ? emps.find((e) => e.id === patch.assignedEmployeeId)
        : undefined;

    db.leads[idx] = {
      ...existing,
      ...patch,
      id,
      assignedEmployeeName:
        patch.assignedEmployeeId !== undefined
          ? assignee?.fullName ?? null
          : existing.assignedEmployeeName,
      updatedAt: now,
    };
    writeCrmDb(db);
    return db.leads[idx];
  });
}

export async function convertLeadToClientRepo(
  actor: EmployeeProfile,
  leadId: string
): Promise<ClientRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data, error } = await admin.rpc('convert_lead_to_client', {
      p_lead_id: leadId,
      p_actor_id: actor.id,
    });
    if (error || !data) {
      throw mapRpcErr(error?.message || '', 'Lead conversion failed.');
    }
    return {
      id: data.id,
      clientCode: data.client_code,
      companyName: data.company_name,
      contactPerson: data.contact_person,
      email: data.email,
      phone: data.phone ?? '',
      businessCategory: data.business_category,
      assignedAccountManagerId: data.assigned_account_manager_id,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(() => {
    const db = readCrmDb();
    const lead = db.leads.find((l) => l.id === leadId);
    if (!lead) throw new Error('NOT_FOUND:Lead not found.');
    if (lead.convertedClientId) {
      throw new Error('CONFLICT:Lead has already been converted to a client.');
    }
    if (
      db.clients.some((c) => c.email.toLowerCase() === lead.email.toLowerCase())
    ) {
      throw new Error('CONFLICT:A client with this email already exists.');
    }

    const client: ClientRecord = {
      id: `cl-${crypto.randomUUID().slice(0, 8)}`,
      clientCode: `CL-${String(db.clients.length + 1).padStart(3, '0')}`,
      companyName: lead.businessName,
      contactPerson: lead.contactName,
      email: lead.email.toLowerCase(),
      phone: lead.phone,
      businessCategory: lead.serviceInterested,
      clientSource: lead.leadSource,
      assignedAccountManagerId: lead.assignedEmployeeId ?? actor.id,
      assignedAccountManagerName: lead.assignedEmployeeName ?? actor.fullName,
      status: 'Active',
      notes: lead.notes,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    db.clients.unshift(client);
    lead.status = 'Won';
    lead.convertedClientId = client.id;
    lead.convertedAt = now;
    lead.updatedAt = now;

    db.leadActivities.unshift({
      id: `lact-${crypto.randomUUID().slice(0, 8)}`,
      leadId: lead.id,
      actorId: actor.id,
      actorName: actor.fullName,
      activityType: 'Converted',
      summary: `Converted lead to client ${client.clientCode}`,
      createdAt: now,
    });

    writeCrmDb(db);
    return client;
  });
}

/* ==========================================================================
   PROJECTS, MEMBERS, MILESTONES & DELIVERABLES
   ========================================================================== */

export async function listProjectsBundleRepo(): Promise<{
  projects: CrmProjectRecord[];
  members: ProjectMemberRecord[];
  milestones: ProjectMilestoneRecord[];
  deliverables: ProjectDeliverableRecord[];
  versions: DeliverableVersionRecord[];
}> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [pRes, mRes, msRes, dRes, vRes, cRes, eRes] = await Promise.all([
      admin.from('projects').select('*').order('created_at', { ascending: false }),
      admin.from('project_members').select('*'),
      admin.from('project_milestones').select('*').order('due_date'),
      admin.from('project_deliverables').select('*').order('due_date'),
      admin.from('deliverable_versions').select('*').order('version_number', { ascending: false }),
      admin.from('clients').select('id, company_name'),
      admin.from('employees').select('id, full_name, designation'),
    ]);

    const clientMap = new Map<string, string>(
      (cRes.data ?? []).map((c: { id: string; company_name: string }) => [c.id, c.company_name])
    );
    const empMap = new Map<string, { name: string; desig: string }>(
      (eRes.data ?? []).map((e: { id: string; full_name: string; designation: string }) => [
        e.id,
        { name: e.full_name, desig: e.designation },
      ])
    );

    const milestones: ProjectMilestoneRecord[] = (msRes.data ?? []).map((m) => ({
      id: m.id,
      projectId: m.project_id,
      name: m.name,
      description: m.description ?? undefined,
      startDate: m.start_date ?? undefined,
      dueDate: m.due_date,
      ownerId: m.owner_id,
      ownerName: m.owner_id ? empMap.get(m.owner_id)?.name ?? null : null,
      status: m.status,
      completionDate: m.completion_date,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
    }));

    const deliverables: ProjectDeliverableRecord[] = (dRes.data ?? []).map((d) => ({
      id: d.id,
      projectId: d.project_id,
      clientId: d.client_id,
      clientName: clientMap.get(d.client_id) ?? '',
      name: d.name,
      description: d.description ?? undefined,
      assignedEmployeeId: d.assigned_employee_id,
      assignedEmployeeName: d.assigned_employee_id
        ? empMap.get(d.assigned_employee_id)?.name ?? null
        : null,
      dueDate: d.due_date,
      currentVersion: d.current_version,
      attachmentRef: d.attachment_ref ?? undefined,
      reviewStatus: d.review_status,
      approvalStatus: d.approval_status,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    }));

    const projects: CrmProjectRecord[] = (pRes.data ?? []).map((p) => {
      const pMs = milestones.filter((m) => m.projectId === p.id);
      const pDel = deliverables.filter((d) => d.projectId === p.id);
      return {
        id: p.id,
        projectCode: p.project_code,
        name: p.name,
        clientId: p.client_id,
        clientName: clientMap.get(p.client_id) ?? '',
        description: p.description ?? undefined,
        category: p.category,
        projectManagerId: p.project_manager_id,
        projectManagerName: p.project_manager_id
          ? empMap.get(p.project_manager_id)?.name ?? null
          : null,
        startDate: p.start_date,
        deadline: p.deadline,
        estimatedBudget: Number(p.estimated_budget ?? 0),
        agreedValue: Number(p.agreed_value ?? 0),
        priority: p.priority,
        status: p.status,
        computedProgress: computeProjectProgress(pMs, pDel, p.status),
        notes: p.notes ?? undefined,
        archivedAt: p.archived_at,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      };
    });

    const members: ProjectMemberRecord[] = (mRes.data ?? []).map((pm) => ({
      id: pm.id,
      projectId: pm.project_id,
      employeeId: pm.employee_id,
      employeeName: empMap.get(pm.employee_id)?.name ?? '',
      designation: empMap.get(pm.employee_id)?.desig ?? '',
      responsibility: pm.responsibility,
      assignedAt: pm.assigned_at,
    }));

    const versions: DeliverableVersionRecord[] = (vRes.data ?? []).map((v) => ({
      id: v.id,
      deliverableId: v.deliverable_id,
      versionNumber: v.version_number,
      attachmentRef: v.attachment_ref ?? undefined,
      notes: v.notes ?? undefined,
      submittedBy: v.submitted_by,
      isApprovedSnapshot: v.is_approved_snapshot,
      createdAt: v.created_at,
    }));

    return { projects, members, milestones, deliverables, versions };
  }

  const db = readCrmDb();
  const projects = db.projects.map((p) => ({
    ...p,
    computedProgress: computeProjectProgress(
      db.milestones.filter((m) => m.projectId === p.id),
      db.deliverables.filter((d) => d.projectId === p.id),
      p.status
    ),
  }));
  return {
    projects,
    members: db.projectMembers,
    milestones: db.milestones,
    deliverables: db.deliverables,
    versions: db.deliverableVersions,
  };
}

export async function createProjectRepo(
  actor: EmployeeProfile,
  input: Partial<CrmProjectRecord> & { memberIds?: string[] }
): Promise<CrmProjectRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  if (input.deadline! < input.startDate!) {
    throw new Error('BAD_REQUEST:Project deadline must be on or after start date.');
  }
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { count } = await admin.from('projects').select('*', { count: 'exact', head: true });
    const projectCode = `PRJ-${101 + (count ?? 0)}`;
    const { data, error } = await admin
      .from('projects')
      .insert({
        project_code: projectCode,
        name: input.name!.trim(),
        client_id: input.clientId!,
        description: input.description?.trim() || null,
        category: input.category!.trim(),
        project_manager_id: input.projectManagerId || actor.id,
        start_date: input.startDate!,
        deadline: input.deadline!,
        estimated_budget: Number(input.estimatedBudget ?? 0),
        agreed_value: Number(input.agreedValue ?? 0),
        priority: input.priority || 'Medium',
        status: input.status || 'Planning',
        notes: input.notes?.trim() || null,
      })
      .select('*')
      .single();

    if (error || !data) throw new Error('Failed to create project.');

    const memberIds = Array.from(
      new Set([input.projectManagerId || actor.id, ...(input.memberIds ?? [])])
    );
    for (const empId of memberIds) {
      await admin.from('project_members').upsert(
        {
          project_id: data.id,
          employee_id: empId,
          responsibility: empId === (input.projectManagerId || actor.id) ? 'Project Manager' : 'Contributor',
        },
        { onConflict: 'project_id,employee_id' }
      );
    }

    return {
      id: data.id,
      projectCode: data.project_code,
      name: data.name,
      clientId: data.client_id,
      clientName: '',
      category: data.category,
      projectManagerId: data.project_manager_id,
      startDate: data.start_date,
      deadline: data.deadline,
      estimatedBudget: Number(data.estimated_budget ?? 0),
      agreedValue: Number(data.agreed_value ?? 0),
      priority: data.priority,
      status: data.status,
      computedProgress: 0,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    const client = db.clients.find((c) => c.id === input.clientId);
    if (!client) throw new Error('NOT_FOUND:Selected client does not exist.');

    const emps = await listEmployeesRepo();
    const pm = emps.find((e) => e.id === (input.projectManagerId || actor.id));

    const project: CrmProjectRecord = {
      id: `prj-${crypto.randomUUID().slice(0, 8)}`,
      projectCode: `PRJ-${101 + db.projects.length}`,
      name: input.name!.trim(),
      clientId: client.id,
      clientName: client.companyName,
      description: input.description?.trim(),
      category: input.category!.trim(),
      projectManagerId: pm?.id ?? actor.id,
      projectManagerName: pm?.fullName ?? actor.fullName,
      startDate: input.startDate!,
      deadline: input.deadline!,
      estimatedBudget: Number(input.estimatedBudget ?? 0),
      agreedValue: Number(input.agreedValue ?? 0),
      priority: input.priority || 'Medium',
      status: input.status || 'Planning',
      computedProgress: 0,
      notes: input.notes?.trim(),
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.projects.unshift(project);

    const memberIds = Array.from(
      new Set([project.projectManagerId!, ...(input.memberIds ?? [])])
    );
    for (const empId of memberIds) {
      const emp = emps.find((e) => e.id === empId);
      if (emp) {
        db.projectMembers.push({
          id: `pm-${crypto.randomUUID().slice(0, 8)}`,
          projectId: project.id,
          employeeId: emp.id,
          employeeName: emp.fullName,
          designation: emp.designation,
          responsibility: emp.id === project.projectManagerId ? 'Project Manager' : 'Contributor',
          assignedAt: now,
        });
      }
    }

    writeCrmDb(db);
    return project;
  });
}

export async function updateProjectRepo(
  id: string,
  patch: Partial<CrmProjectRecord> & {
    addMemberId?: string;
    removeMemberId?: string;
    responsibility?: string;
  }
): Promise<CrmProjectRecord | null> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    if (patch.addMemberId) {
      await admin.from('project_members').upsert(
        {
          project_id: id,
          employee_id: patch.addMemberId,
          responsibility: patch.responsibility || 'Contributor',
        },
        { onConflict: 'project_id,employee_id' }
      );
    }
    if (patch.removeMemberId) {
      await admin
        .from('project_members')
        .delete()
        .eq('project_id', id)
        .eq('employee_id', patch.removeMemberId);
    }

    const updates: Record<string, unknown> = { updated_at: now };
    if (patch.name !== undefined) updates.name = patch.name;
    if (patch.status !== undefined) {
      updates.status = patch.status;
      if (patch.status === 'Archived') updates.archived_at = now;
    }
    if (patch.deadline !== undefined) updates.deadline = patch.deadline;
    if (patch.priority !== undefined) updates.priority = patch.priority;
    if (patch.notes !== undefined) updates.notes = patch.notes;

    const { data, error } = await admin
      .from('projects')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      projectCode: data.project_code,
      name: data.name,
      clientId: data.client_id,
      clientName: '',
      category: data.category,
      projectManagerId: data.project_manager_id,
      startDate: data.start_date,
      deadline: data.deadline,
      estimatedBudget: Number(data.estimated_budget ?? 0),
      agreedValue: Number(data.agreed_value ?? 0),
      priority: data.priority,
      status: data.status,
      computedProgress: 0,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    const idx = db.projects.findIndex((p) => p.id === id);
    if (idx === -1) return null;

    if (patch.addMemberId) {
      const emps = await listEmployeesRepo();
      const emp = emps.find((e) => e.id === patch.addMemberId);
      if (
        emp &&
        !db.projectMembers.some((m) => m.projectId === id && m.employeeId === emp.id)
      ) {
        db.projectMembers.push({
          id: `pm-${crypto.randomUUID().slice(0, 8)}`,
          projectId: id,
          employeeId: emp.id,
          employeeName: emp.fullName,
          designation: emp.designation,
          responsibility: patch.responsibility || 'Contributor',
          assignedAt: now,
        });
      }
    }
    if (patch.removeMemberId) {
      db.projectMembers = db.projectMembers.filter(
        (m) => !(m.projectId === id && m.employeeId === patch.removeMemberId)
      );
    }

    const { addMemberId: _a, removeMemberId: _r, responsibility: _resp, ...rest } = patch;
    void _a;
    void _r;
    void _resp;
    db.projects[idx] = {
      ...db.projects[idx],
      ...rest,
      id,
      archivedAt: patch.status === 'Archived' ? now : db.projects[idx].archivedAt,
      updatedAt: now,
    };
    writeCrmDb(db);
    return db.projects[idx];
  });
}

export async function createMilestoneRepo(
  projectId: string,
  input: Partial<ProjectMilestoneRecord>
): Promise<ProjectMilestoneRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data, error } = await admin
      .from('project_milestones')
      .insert({
        project_id: projectId,
        name: input.name!.trim(),
        description: input.description?.trim() || null,
        start_date: input.startDate || null,
        due_date: input.dueDate!,
        owner_id: input.ownerId || null,
        status: input.status || 'Not Started',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create milestone.');
    return {
      id: data.id,
      projectId: data.project_id,
      name: data.name,
      description: data.description ?? undefined,
      dueDate: data.due_date,
      ownerId: data.owner_id,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    const emps = await listEmployeesRepo();
    const owner = input.ownerId ? emps.find((e) => e.id === input.ownerId) : undefined;
    const ms: ProjectMilestoneRecord = {
      id: `ms-${crypto.randomUUID().slice(0, 8)}`,
      projectId,
      name: input.name!.trim(),
      description: input.description?.trim(),
      startDate: input.startDate,
      dueDate: input.dueDate!,
      ownerId: owner?.id ?? null,
      ownerName: owner?.fullName ?? null,
      status: input.status || 'Not Started',
      completionDate: input.status === 'Completed' ? now.slice(0, 10) : null,
      createdAt: now,
      updatedAt: now,
    };
    db.milestones.push(ms);
    writeCrmDb(db);
    return ms;
  });
}

export async function createDeliverableRepo(
  actor: EmployeeProfile,
  projectId: string,
  input: Partial<ProjectDeliverableRecord>
): Promise<ProjectDeliverableRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data: proj } = await admin
      .from('projects')
      .select('client_id')
      .eq('id', projectId)
      .maybeSingle();
    if (!proj) throw new Error('NOT_FOUND:Project not found.');

    const { data, error } = await admin
      .from('project_deliverables')
      .insert({
        project_id: projectId,
        client_id: proj.client_id,
        name: input.name!.trim(),
        description: input.description?.trim() || null,
        assigned_employee_id: input.assignedEmployeeId || actor.id,
        due_date: input.dueDate!,
        current_version: 1,
        attachment_ref: input.attachmentRef?.trim() || null,
        review_status: input.reviewStatus || 'In Progress',
        approval_status: 'Draft',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create deliverable.');

    await admin.from('deliverable_versions').insert({
      deliverable_id: data.id,
      version_number: 1,
      attachment_ref: data.attachment_ref,
      notes: 'Initial version',
      submitted_by: actor.id,
      is_approved_snapshot: false,
    });

    return {
      id: data.id,
      projectId: data.project_id,
      clientId: data.client_id,
      name: data.name,
      dueDate: data.due_date,
      currentVersion: data.current_version,
      reviewStatus: data.review_status,
      approvalStatus: data.approval_status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(async () => {
    const db = readCrmDb();
    const proj = db.projects.find((p) => p.id === projectId);
    if (!proj) throw new Error('NOT_FOUND:Project not found.');

    const emps = await listEmployeesRepo();
    const assignee = emps.find((e) => e.id === (input.assignedEmployeeId || actor.id));

    const del: ProjectDeliverableRecord = {
      id: `del-${crypto.randomUUID().slice(0, 8)}`,
      projectId,
      projectName: proj.name,
      clientId: proj.clientId,
      clientName: proj.clientName,
      name: input.name!.trim(),
      description: input.description?.trim(),
      assignedEmployeeId: assignee?.id ?? actor.id,
      assignedEmployeeName: assignee?.fullName ?? actor.fullName,
      dueDate: input.dueDate!,
      currentVersion: 1,
      attachmentRef: input.attachmentRef?.trim(),
      reviewStatus: input.reviewStatus || 'In Progress',
      approvalStatus: 'Draft',
      createdAt: now,
      updatedAt: now,
    };
    db.deliverables.push(del);
    db.deliverableVersions.push({
      id: `dv-${crypto.randomUUID().slice(0, 8)}`,
      deliverableId: del.id,
      versionNumber: 1,
      attachmentRef: del.attachmentRef,
      notes: 'Initial version',
      submittedBy: actor.id,
      isApprovedSnapshot: false,
      createdAt: now,
    });
    writeCrmDb(db);
    return del;
  });
}

/* ==========================================================================
   MEETINGS & CLIENT APPROVALS
   ========================================================================== */

export async function listMeetingsRepo(): Promise<MeetingRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [mRes, mpRes, cRes, pRes, eRes] = await Promise.all([
      admin.from('meetings').select('*').order('meeting_date', { ascending: false }),
      admin.from('meeting_participants').select('*'),
      admin.from('clients').select('id, company_name'),
      admin.from('projects').select('id, name'),
      admin.from('employees').select('id, full_name'),
    ]);
    const cMap = new Map<string, string>(
      (cRes.data ?? []).map((c: { id: string; company_name: string }) => [c.id, c.company_name])
    );
    const pMap = new Map<string, string>(
      (pRes.data ?? []).map((p: { id: string; name: string }) => [p.id, p.name])
    );
    const eMap = new Map<string, string>(
      (eRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );

    return (mRes.data ?? []).map((m) => ({
      id: m.id,
      title: m.title,
      clientId: m.client_id,
      clientName: m.client_id ? cMap.get(m.client_id) ?? null : null,
      projectId: m.project_id,
      projectName: m.project_id ? pMap.get(m.project_id) ?? null : null,
      meetingDate: m.meeting_date,
      startTime: m.start_time,
      endTime: m.end_time,
      meetingType: m.meeting_type,
      locationOrLink: m.location_or_link ?? undefined,
      organizerId: m.organizer_id,
      organizerName: m.organizer_id ? eMap.get(m.organizer_id) ?? null : null,
      participantIds: (mpRes.data ?? [])
        .filter((mp) => mp.meeting_id === m.id && mp.employee_id)
        .map((mp) => mp.employee_id),
      agenda: m.agenda ?? undefined,
      notes: m.notes ?? undefined,
      decisions: m.decisions ?? undefined,
      status: m.status,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
    }));
  }
  return readCrmDb().meetings;
}

export async function createMeetingRepo(
  actor: EmployeeProfile,
  input: Partial<MeetingRecord>
): Promise<MeetingRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data, error } = await admin
      .from('meetings')
      .insert({
        title: input.title!.trim(),
        client_id: input.clientId || null,
        project_id: input.projectId || null,
        meeting_date: input.meetingDate!,
        start_time: input.startTime!,
        end_time: input.endTime!,
        meeting_type: input.meetingType || 'Client Meeting',
        location_or_link: input.locationOrLink?.trim() || null,
        organizer_id: actor.id,
        agenda: input.agenda?.trim() || null,
        status: 'Scheduled',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create meeting.');
    for (const pid of input.participantIds ?? [actor.id]) {
      await admin
        .from('meeting_participants')
        .upsert({ meeting_id: data.id, employee_id: pid }, { onConflict: 'meeting_id,employee_id' });
    }
    return {
      id: data.id,
      title: data.title,
      clientId: data.client_id,
      projectId: data.project_id,
      meetingDate: data.meeting_date,
      startTime: data.start_time,
      endTime: data.end_time,
      meetingType: data.meeting_type,
      organizerId: data.organizer_id,
      participantIds: input.participantIds ?? [actor.id],
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(() => {
    const db = readCrmDb();
    const client = input.clientId ? db.clients.find((c) => c.id === input.clientId) : undefined;
    const proj = input.projectId ? db.projects.find((p) => p.id === input.projectId) : undefined;
    const meeting: MeetingRecord = {
      id: `mtg-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title!.trim(),
      clientId: client?.id ?? null,
      clientName: client?.companyName ?? null,
      projectId: proj?.id ?? null,
      projectName: proj?.name ?? null,
      meetingDate: input.meetingDate!,
      startTime: input.startTime!,
      endTime: input.endTime!,
      meetingType: input.meetingType || 'Client Meeting',
      locationOrLink: input.locationOrLink?.trim(),
      organizerId: actor.id,
      organizerName: actor.fullName,
      participantIds: input.participantIds ?? [actor.id],
      agenda: input.agenda?.trim(),
      notes: input.notes?.trim(),
      decisions: input.decisions?.trim(),
      status: 'Scheduled',
      createdAt: now,
      updatedAt: now,
    };
    db.meetings.unshift(meeting);
    writeCrmDb(db);
    return meeting;
  });
}

export async function updateMeetingRepo(
  id: string,
  patch: Partial<MeetingRecord>
): Promise<MeetingRecord | null> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const updates: Record<string, unknown> = { updated_at: now };
    if (patch.title !== undefined) updates.title = patch.title;
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.notes !== undefined) updates.notes = patch.notes;
    if (patch.decisions !== undefined) updates.decisions = patch.decisions;
    if (patch.agenda !== undefined) updates.agenda = patch.agenda;

    const { data, error } = await admin
      .from('meetings')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      title: data.title,
      clientId: data.client_id,
      projectId: data.project_id,
      meetingDate: data.meeting_date,
      startTime: data.start_time,
      endTime: data.end_time,
      meetingType: data.meeting_type,
      organizerId: data.organizer_id,
      participantIds: [],
      notes: data.notes ?? undefined,
      decisions: data.decisions ?? undefined,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(() => {
    const db = readCrmDb();
    const idx = db.meetings.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    db.meetings[idx] = { ...db.meetings[idx], ...patch, id, updatedAt: now };
    writeCrmDb(db);
    return db.meetings[idx];
  });
}

export async function listApprovalsBundleRepo(): Promise<{
  approvals: ClientApprovalRecord[];
  history: ClientApprovalHistoryRecord[];
}> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [aRes, hRes, cRes, pRes, eRes] = await Promise.all([
      admin.from('client_approvals').select('*').order('submitted_at', { ascending: false }),
      admin.from('client_approval_history').select('*').order('created_at', { ascending: false }),
      admin.from('clients').select('id, company_name'),
      admin.from('projects').select('id, name'),
      admin.from('employees').select('id, full_name'),
    ]);
    const cMap = new Map<string, string>(
      (cRes.data ?? []).map((c: { id: string; company_name: string }) => [c.id, c.company_name])
    );
    const pMap = new Map<string, string>(
      (pRes.data ?? []).map((p: { id: string; name: string }) => [p.id, p.name])
    );
    const eMap = new Map<string, string>(
      (eRes.data ?? []).map((e: { id: string; full_name: string }) => [e.id, e.full_name])
    );

    return {
      approvals: (aRes.data ?? []).map((a) => ({
        id: a.id,
        clientId: a.client_id,
        clientName: cMap.get(a.client_id) ?? '',
        projectId: a.project_id,
        projectName: pMap.get(a.project_id) ?? '',
        deliverableId: a.deliverable_id,
        milestoneId: a.milestone_id,
        approvalType: a.approval_type,
        title: a.title,
        submittedVersion: a.submitted_version,
        submittedBy: a.submitted_by,
        submittedByName: a.submitted_by ? eMap.get(a.submitted_by) ?? null : null,
        submittedAt: a.submitted_at,
        reviewedBy: a.reviewed_by,
        reviewedAt: a.reviewed_at,
        status: a.status,
        clientComments: a.client_comments ?? undefined,
        createdAt: a.created_at,
        updatedAt: a.updated_at,
      })),
      history: (hRes.data ?? []).map((h) => ({
        id: h.id,
        approvalId: h.approval_id,
        actorName: h.actor_name,
        action: h.action,
        comments: h.comments ?? undefined,
        createdAt: h.created_at,
      })),
    };
  }
  const db = readCrmDb();
  return { approvals: db.approvals, history: db.approvalHistory };
}

export async function createApprovalRepo(
  actor: EmployeeProfile,
  input: {
    clientId: string;
    projectId: string;
    deliverableId?: string | null;
    milestoneId?: string | null;
    approvalType: ApprovalType;
    title: string;
    submittedVersion?: number;
  }
): Promise<ClientApprovalRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data, error } = await admin
      .from('client_approvals')
      .insert({
        client_id: input.clientId,
        project_id: input.projectId,
        deliverable_id: input.deliverableId || null,
        milestone_id: input.milestoneId || null,
        approval_type: input.approvalType,
        title: input.title.trim(),
        submitted_version: input.submittedVersion ?? 1,
        submitted_by: actor.id,
        status: 'Pending',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create approval request.');
    await admin.from('client_approval_history').insert({
      approval_id: data.id,
      actor_name: actor.fullName,
      action: `Submitted v${data.submitted_version}`,
      comments: 'Submitted for client approval.',
    });
    return {
      id: data.id,
      clientId: data.client_id,
      projectId: data.project_id,
      deliverableId: data.deliverable_id,
      milestoneId: data.milestone_id,
      approvalType: data.approval_type,
      title: data.title,
      submittedVersion: data.submitted_version,
      submittedBy: data.submitted_by,
      submittedAt: data.submitted_at,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(() => {
    const db = readCrmDb();
    const client = db.clients.find((c) => c.id === input.clientId);
    const proj = db.projects.find((p) => p.id === input.projectId);
    const app: ClientApprovalRecord = {
      id: `app-${crypto.randomUUID().slice(0, 8)}`,
      clientId: input.clientId,
      clientName: client?.companyName ?? '',
      projectId: input.projectId,
      projectName: proj?.name ?? '',
      deliverableId: input.deliverableId ?? null,
      milestoneId: input.milestoneId ?? null,
      approvalType: input.approvalType,
      title: input.title.trim(),
      submittedVersion: input.submittedVersion ?? 1,
      submittedBy: actor.id,
      submittedByName: actor.fullName,
      submittedAt: now,
      reviewedBy: null,
      reviewedAt: null,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    };
    db.approvals.unshift(app);
    db.approvalHistory.unshift({
      id: `ah-${crypto.randomUUID().slice(0, 8)}`,
      approvalId: app.id,
      actorName: actor.fullName,
      action: `Submitted v${app.submittedVersion}`,
      comments: 'Submitted for client approval.',
      createdAt: now,
    });
    writeCrmDb(db);
    return app;
  });
}

export async function reviewApprovalRepo(
  actor: EmployeeProfile,
  id: string,
  decision: Extract<ApprovalStatus, 'Approved' | 'Revision Requested' | 'Rejected'>,
  comments: string
): Promise<ClientApprovalRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();

  if (admin) {
    const { data, error } = await admin.rpc('review_client_approval', {
      p_approval_id: id,
      p_actor_name: actor.fullName,
      p_decision: decision,
      p_comments: comments,
    });
    if (error || !data) throw mapRpcErr(error?.message || '', 'Approval review failed.');
    return {
      id: data.id,
      clientId: data.client_id,
      projectId: data.project_id,
      deliverableId: data.deliverable_id,
      milestoneId: data.milestone_id,
      approvalType: data.approval_type,
      title: data.title,
      submittedVersion: data.submitted_version,
      submittedBy: data.submitted_by,
      submittedAt: data.submitted_at,
      reviewedBy: data.reviewed_by,
      reviewedAt: data.reviewed_at,
      status: data.status,
      clientComments: data.client_comments ?? undefined,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCrmDevLock(() => {
    const db = readCrmDb();
    const app = db.approvals.find((a) => a.id === id);
    if (!app) throw new Error('NOT_FOUND:Approval record not found.');

    app.status = decision;
    app.reviewedBy = actor.fullName;
    app.reviewedAt = now;
    app.clientComments = comments;
    app.updatedAt = now;

    if (app.deliverableId) {
      const del = db.deliverables.find((d) => d.id === app.deliverableId);
      if (del) {
        del.approvalStatus = decision;
        if (decision === 'Approved') del.reviewStatus = 'Approved';
        else if (decision === 'Revision Requested') del.reviewStatus = 'Revision Required';
        del.updatedAt = now;
      }
      if (decision === 'Approved') {
        const ver = db.deliverableVersions.find(
          (v) => v.deliverableId === app.deliverableId && v.versionNumber === app.submittedVersion
        );
        if (ver) ver.isApprovedSnapshot = true;
      }
    }

    if (app.milestoneId && decision === 'Approved') {
      const ms = db.milestones.find((m) => m.id === app.milestoneId);
      if (ms) {
        ms.status = 'Completed';
        ms.completionDate = now.slice(0, 10);
        ms.updatedAt = now;
      }
    }

    db.approvalHistory.unshift({
      id: `ah-${crypto.randomUUID().slice(0, 8)}`,
      approvalId: app.id,
      actorName: actor.fullName,
      action: decision,
      comments,
      createdAt: now,
    });

    writeCrmDb(db);
    return app;
  });
}
