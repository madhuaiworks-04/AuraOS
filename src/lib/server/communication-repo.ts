import crypto from 'node:crypto';
import type { EmployeeProfile } from '@/types/aura';
import type {
  AuraNotificationRecord,
  ClientConversationRecord,
  ClientConversationStatus,
  ConversationAssignmentRecord,
  ConversationPriority,
  EmailThreadRecord,
  GmailAccountRecord,
  InternalNoteRecord,
  MessageAttachmentRecord,
  NotificationPreferenceRecord,
  TeamConversationRecord,
  TeamConversationType,
  TeamMessageRecord,
} from '@/types/phase07';
import { readCommunicationDb, writeCommunicationDb } from './communication-store';
import {
  decryptGmailToken,
  encryptGmailToken,
  isGoogleOAuthConfigured,
  refreshGoogleAccessToken,
  sendGmailRawMessage,
} from './gmail-oauth';
import { listClientsRepo } from './crm-repo';
import { listEmployeesRepo } from './workforce-repo';
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import { isProductionEnv } from './auth-crypto';
import { isAdminOrSuper, isManagerOrAbove } from '@/lib/auth/rbac';

export function assertPersistenceReady(): void {
  if (isProductionEnv() && (!isSupabaseConfigured() || !isSupabaseAdminConfigured())) {
    throw new Error(
      'SERVICE_UNAVAILABLE:Production communication persistence requires full Supabase configuration.'
    );
  }
}

let devLock: Promise<void> = Promise.resolve();
async function withCommDevLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const prev = devLock;
  let release!: () => void;
  devLock = new Promise<void>((res) => {
    release = res;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapGmailAccountRow(r: any): GmailAccountRecord {
  return {
    id: r.id,
    employeeId: r.employee_id,
    emailAddress: r.email_address,
    status: r.status,
    scopes: Array.isArray(r.scopes) ? r.scopes : [],
    lastSyncedAt: r.last_synced_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapEmailThreadRow(r: any): EmailThreadRecord {
  return {
    id: r.id,
    gmailAccountId: r.gmail_account_id,
    externalThreadId: r.external_thread_id,
    subject: r.subject,
    snippet: r.snippet,
    senderEmail: r.sender_email,
    senderName: r.sender_name,
    recipientEmails: Array.isArray(r.recipient_emails) ? r.recipient_emails : [],
    labels: Array.isArray(r.labels) ? r.labels : [],
    folder: r.folder,
    isRead: Boolean(r.is_read),
    isStarred: Boolean(r.is_starred),
    isArchived: Boolean(r.is_archived),
    linkedClientId: r.linked_client_id ?? null,
    linkedProjectId: r.linked_project_id ?? null,
    lastMessageAt: r.last_message_at,
  };
}

function mapClientConvRow(r: any): ClientConversationRecord {
  return {
    id: r.id,
    conversationCode: r.conversation_code,
    clientId: r.client_id,
    clientName: r.client_name,
    projectId: r.project_id ?? null,
    meetingId: r.meeting_id ?? null,
    subject: r.subject,
    status: r.status,
    priority: r.priority,
    assignedToId: r.assigned_to_id ?? null,
    assignedToName: r.assigned_to_name ?? null,
    followUpDate: r.follow_up_date ?? null,
    isStarred: Boolean(r.is_starred),
    unreadCount: Number(r.unread_count ?? 0),
    createdById: r.created_by_id ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapNotificationRow(r: any): AuraNotificationRecord {
  return {
    id: r.id,
    recipientId: r.recipient_id,
    sourcePhase: r.source_phase,
    category: r.category,
    priority: r.priority,
    title: r.title,
    message: r.message,
    sourceEntityType: r.source_entity_type ?? null,
    sourceEntityId: r.source_entity_id ?? null,
    eventDedupeKey: r.event_dedupe_key,
    deepLink: r.deep_link,
    isRead: Boolean(r.is_read),
    readAt: r.read_at ?? null,
    createdAt: r.created_at,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function listGmailAccountsRepo(actor: EmployeeProfile): Promise<GmailAccountRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('gmail_accounts')
      .select('id, employee_id, email_address, status, scopes, last_synced_at, created_at, updated_at')
      .eq('employee_id', actor.id);
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapGmailAccountRow);
  }
  return readCommunicationDb().gmailAccounts.filter((g) => g.employeeId === actor.id);
}

export async function saveGmailConnectionRepo(input: {
  employeeId: string;
  emailAddress: string;
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds: number;
  scopes: string[];
}): Promise<GmailAccountRecord> {
  assertPersistenceReady();
  const encAccess = encryptGmailToken(input.accessToken);
  const encRefresh = input.refreshToken ? encryptGmailToken(input.refreshToken) : null;
  const expiresAt = new Date(Date.now() + input.expiresInSeconds * 1000).toISOString();
  const now = new Date().toISOString();

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: acc, error } = await admin
      .from('gmail_accounts')
      .upsert(
        {
          organization_id: 'aura-built',
          employee_id: input.employeeId,
          email_address: input.emailAddress,
          status: 'Connected',
          scopes: input.scopes,
          last_synced_at: now,
          updated_at: now,
        },
        { onConflict: 'organization_id,employee_id,email_address' }
      )
      .select('id, employee_id, email_address, status, scopes, last_synced_at, created_at, updated_at')
      .single();
    if (error) throw new Error(error.message);

    await admin.from('gmail_oauth_credentials').upsert(
      {
        gmail_account_id: acc.id,
        encrypted_access_token: encAccess,
        encrypted_refresh_token: encRefresh,
        token_expires_at: expiresAt,
        updated_at: now,
      },
      { onConflict: 'gmail_account_id' }
    );
    return mapGmailAccountRow(acc);
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    let acc = db.gmailAccounts.find(
      (g) => g.employeeId === input.employeeId && g.emailAddress === input.emailAddress
    );
    if (!acc) {
      acc = {
        id: `gm-${crypto.randomUUID().slice(0, 8)}`,
        employeeId: input.employeeId,
        emailAddress: input.emailAddress,
        status: 'Connected',
        scopes: input.scopes,
        lastSyncedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      db.gmailAccounts.push(acc);
    } else {
      acc.status = 'Connected';
      acc.scopes = input.scopes;
      acc.lastSyncedAt = now;
      acc.updatedAt = now;
    }

    const existingCred = db.gmailCredentials.find((c) => c.gmailAccountId === acc!.id);
    if (existingCred) {
      existingCred.encryptedAccessToken = encAccess;
      if (encRefresh) existingCred.encryptedRefreshToken = encRefresh;
      existingCred.tokenExpiresAt = expiresAt;
    } else {
      db.gmailCredentials.push({
        gmailAccountId: acc.id,
        encryptedAccessToken: encAccess,
        encryptedRefreshToken: encRefresh,
        tokenExpiresAt: expiresAt,
      });
    }
    writeCommunicationDb(db);
    return acc;
  });
}

export async function disconnectGmailAccountRepo(actor: EmployeeProfile, accountId: string) {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: acc } = await admin
      .from('gmail_accounts')
      .select('id, employee_id')
      .eq('id', accountId)
      .maybeSingle();
    if (!acc) throw new Error('NOT_FOUND:Gmail account not found.');
    if (acc.employee_id !== actor.id && !isAdminOrSuper(actor.role)) {
      throw new Error('FORBIDDEN:Cannot disconnect another employee Gmail account.');
    }
    await admin.from('gmail_oauth_credentials').delete().eq('gmail_account_id', accountId);
    const { data: upd } = await admin
      .from('gmail_accounts')
      .update({ status: 'Disconnected', updated_at: new Date().toISOString() })
      .eq('id', accountId)
      .select('id, employee_id, email_address, status, scopes, last_synced_at, created_at, updated_at')
      .single();
    return mapGmailAccountRow(upd);
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const acc = db.gmailAccounts.find((g) => g.id === accountId);
    if (!acc) throw new Error('NOT_FOUND:Gmail account not found.');
    if (acc.employeeId !== actor.id && !isAdminOrSuper(actor.role)) {
      throw new Error('FORBIDDEN:Cannot disconnect another employee Gmail account.');
    }
    acc.status = 'Disconnected';
    acc.updatedAt = new Date().toISOString();
    db.gmailCredentials = db.gmailCredentials.filter((c) => c.gmailAccountId !== accountId);
    writeCommunicationDb(db);
    return acc;
  });
}

export async function listEmailThreadsRepo(
  actor: EmployeeProfile,
  folder?: string
): Promise<EmailThreadRecord[]> {
  assertPersistenceReady();
  const accounts = await listGmailAccountsRepo(actor);
  const accIds = accounts.map((a) => a.id);
  if (accIds.length === 0) return [];

  const admin = getSupabaseAdminClient();
  if (admin) {
    let q = admin
      .from('email_threads')
      .select('*')
      .in('gmail_account_id', accIds)
      .order('last_message_at', { ascending: false });
    if (folder) q = q.eq('folder', folder);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapEmailThreadRow);
  }

  return readCommunicationDb().emailThreads.filter(
    (t) => accIds.includes(t.gmailAccountId) && (!folder || t.folder === folder)
  );
}

export async function sendGmailMessageRepo(
  actor: EmployeeProfile,
  input: { to: string; subject: string; body: string; threadId?: string }
) {
  assertPersistenceReady();
  if (!isGoogleOAuthConfigured()) {
    throw new Error('SERVICE_UNAVAILABLE:Google OAuth & Gmail API credentials are not configured.');
  }
  const accounts = await listGmailAccountsRepo(actor);
  const connected = accounts.find((a) => a.status === 'Connected');
  if (!connected) {
    throw new Error('BAD_REQUEST:No connected Gmail account found for this user.');
  }

  let accessToken = '';
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: cred } = await admin
      .from('gmail_oauth_credentials')
      .select('*')
      .eq('gmail_account_id', connected.id)
      .maybeSingle();
    if (!cred) throw new Error('BAD_REQUEST:Gmail credentials missing; please reconnect.');
    accessToken = decryptGmailToken(cred.encrypted_access_token);
    if (cred.token_expires_at && new Date(cred.token_expires_at).getTime() <= Date.now() + 60_000) {
      if (!cred.encrypted_refresh_token) {
        throw new Error('BAD_REQUEST:Gmail token expired; please reconnect.');
      }
      const refreshed = await refreshGoogleAccessToken(
        decryptGmailToken(cred.encrypted_refresh_token)
      );
      accessToken = refreshed.access_token;
      await admin
        .from('gmail_oauth_credentials')
        .update({
          encrypted_access_token: encryptGmailToken(accessToken),
          token_expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
        })
        .eq('gmail_account_id', connected.id);
    }
  } else {
    const db = readCommunicationDb();
    const cred = db.gmailCredentials.find((c) => c.gmailAccountId === connected.id);
    if (!cred) throw new Error('BAD_REQUEST:Gmail credentials missing; please reconnect.');
    accessToken = decryptGmailToken(cred.encryptedAccessToken);
  }

  return sendGmailRawMessage(accessToken, input);
}

export async function listTeamConversationsRepo(
  actor: EmployeeProfile
): Promise<TeamConversationRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: convs, error } = await admin
      .from('team_conversations')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    const { data: parts } = await admin.from('conversation_participants').select('*');
    const mapped: TeamConversationRecord[] = (convs ?? []).map((c) => ({
      id: c.id,
      conversationType: c.conversation_type,
      title: c.title,
      departmentId: c.department_id ?? null,
      createdById: c.created_by ?? null,
      assignedToId: c.assigned_to_id ?? null,
      participantIds: (parts ?? [])
        .filter((p) => p.conversation_id === c.id)
        .map((p) => p.employee_id),
      isArchived: Boolean(c.is_archived),
      unreadCount: 0,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    }));
    if (isAdminOrSuper(actor.role)) return mapped;
    return mapped.filter(
      (c) => c.participantIds.includes(actor.id) || c.createdById === actor.id
    );
  }

  const db = readCommunicationDb();
  if (isAdminOrSuper(actor.role)) return db.teamConversations;
  return db.teamConversations.filter(
    (c) => c.participantIds.includes(actor.id) || c.createdById === actor.id
  );
}

export async function createTeamConversationRepo(
  actor: EmployeeProfile,
  input: {
    conversationType: TeamConversationType;
    title: string;
    departmentId?: string | null;
    participantIds: string[];
  }
): Promise<TeamConversationRecord> {
  assertPersistenceReady();
  if (!input.title.trim()) throw new Error('BAD_REQUEST:Conversation title is required.');
  const participants = Array.from(new Set([actor.id, ...input.participantIds]));

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('team_conversations')
      .insert({
        conversation_type: input.conversationType,
        title: input.title.trim(),
        department_id: input.departmentId ?? null,
        created_by: actor.id,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await admin.from('conversation_participants').insert(
      participants.map((pid) => ({
        conversation_id: data.id,
        employee_id: pid,
        role: pid === actor.id ? 'owner' : 'member',
      }))
    );
    return {
      id: data.id,
      conversationType: data.conversation_type,
      title: data.title,
      departmentId: data.department_id ?? null,
      createdById: data.created_by ?? null,
      assignedToId: data.assigned_to_id ?? null,
      participantIds: participants,
      isArchived: false,
      unreadCount: 0,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const now = new Date().toISOString();
    const conv: TeamConversationRecord = {
      id: `tconv-${crypto.randomUUID().slice(0, 8)}`,
      conversationType: input.conversationType,
      title: input.title.trim(),
      departmentId: input.departmentId ?? null,
      createdById: actor.id,
      participantIds: participants,
      isArchived: false,
      unreadCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.teamConversations.unshift(conv);
    writeCommunicationDb(db);
    return conv;
  });
}

export async function listTeamMessagesRepo(
  actor: EmployeeProfile,
  conversationId: string
): Promise<TeamMessageRecord[]> {
  assertPersistenceReady();
  const visible = await listTeamConversationsRepo(actor);
  if (!visible.some((c) => c.id === conversationId)) {
    throw new Error('FORBIDDEN:You do not have access to this team conversation.');
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('team_messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((m) => ({
      id: m.id,
      conversationId: m.conversation_id,
      parentMessageId: m.parent_message_id ?? null,
      senderId: m.sender_id ?? null,
      senderName: m.sender_name,
      body: m.body,
      mentions: Array.isArray(m.mentions) ? m.mentions : [],
      isPinned: Boolean(m.is_pinned),
      createdAt: m.created_at,
    }));
  }

  return readCommunicationDb().teamMessages.filter((m) => m.conversationId === conversationId);
}

export async function sendTeamMessageRepo(
  actor: EmployeeProfile,
  input: {
    conversationId: string;
    body: string;
    parentMessageId?: string | null;
    mentions?: string[];
  }
): Promise<TeamMessageRecord> {
  assertPersistenceReady();
  if (!input.body.trim()) throw new Error('BAD_REQUEST:Message body is required.');
  const visible = await listTeamConversationsRepo(actor);
  if (!visible.some((c) => c.id === input.conversationId)) {
    throw new Error('FORBIDDEN:You cannot post to a conversation you are not a participant of.');
  }

  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('team_messages')
      .insert({
        conversation_id: input.conversationId,
        parent_message_id: input.parentMessageId ?? null,
        sender_id: actor.id,
        sender_name: actor.fullName,
        body: input.body.trim(),
        mentions: input.mentions || [],
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await admin
      .from('team_conversations')
      .update({ updated_at: now })
      .eq('id', input.conversationId);
    return {
      id: data.id,
      conversationId: data.conversation_id,
      parentMessageId: data.parent_message_id ?? null,
      senderId: data.sender_id ?? null,
      senderName: data.sender_name,
      body: data.body,
      mentions: Array.isArray(data.mentions) ? data.mentions : [],
      isPinned: Boolean(data.is_pinned),
      createdAt: data.created_at,
    };
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const conv = db.teamConversations.find((c) => c.id === input.conversationId);
    if (!conv) throw new Error('NOT_FOUND:Conversation not found.');
    const msg: TeamMessageRecord = {
      id: `tmsg-${crypto.randomUUID().slice(0, 8)}`,
      conversationId: input.conversationId,
      parentMessageId: input.parentMessageId ?? null,
      senderId: actor.id,
      senderName: actor.fullName,
      body: input.body.trim(),
      mentions: input.mentions || [],
      isPinned: false,
      createdAt: now,
    };
    db.teamMessages.push(msg);
    conv.lastMessagePreview = msg.body.slice(0, 90);
    conv.updatedAt = now;
    writeCommunicationDb(db);
    return msg;
  });
}

export async function listClientConversationsRepo(
  actor: EmployeeProfile,
  clientId?: string
): Promise<ClientConversationRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  let rows: ClientConversationRecord[];
  if (admin) {
    let q = admin
      .from('client_conversations')
      .select('*')
      .order('updated_at', { ascending: false });
    if (clientId) q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    rows = (data ?? []).map(mapClientConvRow);
  } else {
    rows = readCommunicationDb().clientConversations.filter(
      (c) => !clientId || c.clientId === clientId
    );
  }

  if (isManagerOrAbove(actor.role)) return rows;
  return rows.filter((c) => c.assignedToId === actor.id || c.createdById === actor.id);
}

export async function createClientConversationRepo(
  actor: EmployeeProfile,
  input: {
    clientId: string;
    projectId?: string | null;
    meetingId?: string | null;
    subject: string;
    priority?: ConversationPriority;
    assignedToId?: string | null;
    followUpDate?: string | null;
  }
): Promise<ClientConversationRecord> {
  assertPersistenceReady();
  if (!input.clientId || !input.subject.trim()) {
    throw new Error('BAD_REQUEST:clientId and subject are required.');
  }
  const clients = await listClientsRepo();
  const cli = clients.find((c) => c.id === input.clientId);
  if (!cli) throw new Error('NOT_FOUND:Client not found.');

  let assignedToName: string | null = null;
  if (input.assignedToId) {
    const emps = await listEmployeesRepo();
    const emp = emps.find((e) => e.id === input.assignedToId);
    if (emp) assignedToName = emp.fullName;
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const code = `CC-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const { data, error } = await admin
      .from('client_conversations')
      .insert({
        conversation_code: code,
        client_id: cli.id,
        client_name: cli.companyName,
        project_id: input.projectId ?? null,
        meeting_id: input.meetingId ?? null,
        subject: input.subject.trim(),
        status: 'Open',
        priority: input.priority || 'Medium',
        assigned_to_id: input.assignedToId ?? actor.id,
        assigned_to_name: assignedToName || actor.fullName,
        follow_up_date: input.followUpDate ?? null,
        created_by_id: actor.id,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return mapClientConvRow(data);
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const now = new Date().toISOString();
    const conv: ClientConversationRecord = {
      id: `cconv-${crypto.randomUUID().slice(0, 8)}`,
      conversationCode: `CC-${101 + db.clientConversations.length}`,
      clientId: cli.id,
      clientName: cli.companyName,
      projectId: input.projectId ?? null,
      meetingId: input.meetingId ?? null,
      subject: input.subject.trim(),
      status: 'Open',
      priority: input.priority || 'Medium',
      assignedToId: input.assignedToId ?? actor.id,
      assignedToName: assignedToName || actor.fullName,
      followUpDate: input.followUpDate ?? null,
      isStarred: false,
      unreadCount: 0,
      createdById: actor.id,
      createdAt: now,
      updatedAt: now,
    };
    db.clientConversations.unshift(conv);
    writeCommunicationDb(db);
    return conv;
  });
}

export async function updateClientConversationRepo(
  actor: EmployeeProfile,
  id: string,
  patch: {
    status?: ClientConversationStatus;
    priority?: ConversationPriority;
    assignedToId?: string | null;
    followUpDate?: string | null;
    isStarred?: boolean;
  }
): Promise<ClientConversationRecord> {
  assertPersistenceReady();
  const visible = await listClientConversationsRepo(actor);
  const current = visible.find((c) => c.id === id);
  if (!current) throw new Error('NOT_FOUND:Client conversation not found or access denied.');
  if (patch.assignedToId !== undefined && !isManagerOrAbove(actor.role)) {
    throw new Error('FORBIDDEN:Only managers or administrators can reassign conversations.');
  }

  let assignedToName = current.assignedToName ?? null;
  if (patch.assignedToId !== undefined && patch.assignedToId !== null) {
    const emps = await listEmployeesRepo();
    const emp = emps.find((e) => e.id === patch.assignedToId);
    if (!emp) throw new Error('NOT_FOUND:Assignee employee not found.');
    assignedToName = emp.fullName;
  }

  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('client_conversations')
      .update({
        status: patch.status ?? current.status,
        priority: patch.priority ?? current.priority,
        assigned_to_id:
          patch.assignedToId !== undefined ? patch.assignedToId : current.assignedToId,
        assigned_to_name: assignedToName,
        follow_up_date:
          patch.followUpDate !== undefined ? patch.followUpDate : current.followUpDate,
        is_starred: patch.isStarred !== undefined ? patch.isStarred : current.isStarred,
        updated_at: now,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);

    if (patch.assignedToId !== undefined || patch.status !== undefined) {
      await admin.from('conversation_assignments').insert({
        entity_type: 'client_conversation',
        entity_id: id,
        assigned_to_id:
          patch.assignedToId !== undefined ? patch.assignedToId : current.assignedToId,
        assigned_to_name: assignedToName,
        assigned_by_id: actor.id,
        assigned_by_name: actor.fullName,
        previous_status: current.status,
        new_status: patch.status ?? current.status,
        follow_up_date:
          patch.followUpDate !== undefined ? patch.followUpDate : current.followUpDate,
      });
    }
    return mapClientConvRow(data);
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const conv = db.clientConversations.find((c) => c.id === id);
    if (!conv) throw new Error('NOT_FOUND:Conversation not found.');
    const prevStatus = conv.status;
    if (patch.status) conv.status = patch.status;
    if (patch.priority) conv.priority = patch.priority;
    if (patch.assignedToId !== undefined) {
      conv.assignedToId = patch.assignedToId;
      conv.assignedToName = assignedToName;
    }
    if (patch.followUpDate !== undefined) conv.followUpDate = patch.followUpDate;
    if (patch.isStarred !== undefined) conv.isStarred = patch.isStarred;
    conv.updatedAt = now;

    if (patch.assignedToId !== undefined || patch.status !== undefined) {
      db.assignments.unshift({
        id: `assign-${crypto.randomUUID().slice(0, 8)}`,
        entityType: 'client_conversation',
        entityId: id,
        assignedToId: conv.assignedToId ?? null,
        assignedToName: conv.assignedToName ?? null,
        assignedById: actor.id,
        assignedByName: actor.fullName,
        previousStatus: prevStatus,
        newStatus: conv.status,
        followUpDate: conv.followUpDate ?? null,
        createdAt: now,
      });
    }
    writeCommunicationDb(db);
    return conv;
  });
}

export async function listClientConversationDetailsRepo(actor: EmployeeProfile, id: string) {
  assertPersistenceReady();
  const visible = await listClientConversationsRepo(actor);
  const conv = visible.find((c) => c.id === id);
  if (!conv) throw new Error('NOT_FOUND:Client conversation not found or access denied.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const [notesRes, assignRes, attRes] = await Promise.all([
      admin
        .from('internal_notes')
        .select('*')
        .eq('entity_type', 'client_conversation')
        .eq('entity_id', id)
        .order('created_at', { ascending: false }),
      admin
        .from('conversation_assignments')
        .select('*')
        .eq('entity_type', 'client_conversation')
        .eq('entity_id', id)
        .order('created_at', { ascending: false }),
      admin
        .from('message_attachments')
        .select('*')
        .eq('entity_type', 'client_conversation')
        .eq('entity_id', id),
    ]);
    return {
      conversation: conv,
      internalNotes: (notesRes.data ?? []).map((n) => ({
        id: n.id,
        entityType: n.entity_type,
        entityId: n.entity_id,
        authorId: n.author_id ?? null,
        authorName: n.author_name,
        noteBody: n.note_body,
        isInternalOnly: true as const,
        createdAt: n.created_at,
      })),
      assignments: (assignRes.data ?? []).map((a) => ({
        id: a.id,
        entityType: a.entity_type,
        entityId: a.entity_id,
        assignedToId: a.assigned_to_id ?? null,
        assignedToName: a.assigned_to_name ?? null,
        assignedById: a.assigned_by_id ?? null,
        assignedByName: a.assigned_by_name,
        previousStatus: a.previous_status ?? null,
        newStatus: a.new_status ?? null,
        followUpDate: a.follow_up_date ?? null,
        createdAt: a.created_at,
      })),
      attachments: (attRes.data ?? []).map((at) => ({
        id: at.id,
        entityType: at.entity_type,
        entityId: at.entity_id,
        fileName: at.file_name,
        mimeType: at.mime_type,
        sizeBytes: Number(at.size_bytes ?? 0),
        storagePath: at.storage_path,
        uploadedById: at.uploaded_by_id ?? null,
        createdAt: at.created_at,
      })),
    };
  }

  const db = readCommunicationDb();
  return {
    conversation: conv,
    internalNotes: db.internalNotes.filter(
      (n) => n.entityType === 'client_conversation' && n.entityId === id
    ),
    assignments: db.assignments.filter(
      (a) => a.entityType === 'client_conversation' && a.entityId === id
    ),
    attachments: db.attachments.filter(
      (a) => a.entityType === 'client_conversation' && a.entityId === id
    ),
  };
}

export async function addInternalNoteRepo(
  actor: EmployeeProfile,
  input: {
    entityType: 'client_conversation' | 'team_conversation' | 'email_thread';
    entityId: string;
    noteBody: string;
  }
): Promise<InternalNoteRecord> {
  assertPersistenceReady();
  if (!input.noteBody.trim()) throw new Error('BAD_REQUEST:Note body is required.');
  if (input.entityType === 'client_conversation') {
    const visible = await listClientConversationsRepo(actor);
    if (!visible.some((c) => c.id === input.entityId)) {
      throw new Error('FORBIDDEN:Access denied to this client conversation.');
    }
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('internal_notes')
      .insert({
        entity_type: input.entityType,
        entity_id: input.entityId,
        author_id: actor.id,
        author_name: actor.fullName,
        note_body: input.noteBody.trim(),
        is_internal_only: true,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      entityType: data.entity_type,
      entityId: data.entity_id,
      authorId: data.author_id ?? null,
      authorName: data.author_name,
      noteBody: data.note_body,
      isInternalOnly: true,
      createdAt: data.created_at,
    };
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const note: InternalNoteRecord = {
      id: `note-${crypto.randomUUID().slice(0, 8)}`,
      entityType: input.entityType,
      entityId: input.entityId,
      authorId: actor.id,
      authorName: actor.fullName,
      noteBody: input.noteBody.trim(),
      isInternalOnly: true,
      createdAt: new Date().toISOString(),
    };
    db.internalNotes.unshift(note);
    writeCommunicationDb(db);
    return note;
  });
}

export async function listNotificationsRepo(actor: EmployeeProfile): Promise<AuraNotificationRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('notifications')
      .select('*')
      .eq('recipient_id', actor.id)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapNotificationRow);
  }
  return readCommunicationDb().notifications.filter((n) => n.recipientId === actor.id);
}

export async function createNotificationRepo(input: {
  recipientId: string;
  sourcePhase: AuraNotificationRecord['sourcePhase'];
  category: string;
  priority?: ConversationPriority;
  title: string;
  message: string;
  sourceEntityType?: string;
  sourceEntityId?: string;
  eventDedupeKey: string;
  deepLink?: string;
}): Promise<AuraNotificationRecord> {
  assertPersistenceReady();
  if (!input.recipientId || !input.eventDedupeKey.trim() || !input.title.trim()) {
    throw new Error('BAD_REQUEST:recipientId, title, and eventDedupeKey are required.');
  }

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('notifications')
      .insert({
        recipient_id: input.recipientId,
        source_phase: input.sourcePhase,
        category: input.category,
        priority: input.priority || 'Medium',
        title: input.title.trim(),
        message: input.message.trim(),
        source_entity_type: input.sourceEntityType ?? null,
        source_entity_id: input.sourceEntityId ?? null,
        event_dedupe_key: input.eventDedupeKey.trim(),
        deep_link: input.deepLink || '/notifications',
      })
      .select()
      .single();
    if (error) {
      if (error.code === '23505') {
        throw new Error('CONFLICT:Duplicate notification event rejected.');
      }
      throw new Error(error.message);
    }
    return mapNotificationRow(data);
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const dup = db.notifications.find(
      (n) =>
        n.recipientId === input.recipientId &&
        n.eventDedupeKey === input.eventDedupeKey.trim()
    );
    if (dup) {
      throw new Error('CONFLICT:Duplicate notification event rejected.');
    }
    const notif: AuraNotificationRecord = {
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      recipientId: input.recipientId,
      sourcePhase: input.sourcePhase,
      category: input.category,
      priority: input.priority || 'Medium',
      title: input.title.trim(),
      message: input.message.trim(),
      sourceEntityType: input.sourceEntityType ?? null,
      sourceEntityId: input.sourceEntityId ?? null,
      eventDedupeKey: input.eventDedupeKey.trim(),
      deepLink: input.deepLink || '/notifications',
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(notif);
    writeCommunicationDb(db);
    return notif;
  });
}

export async function markNotificationsReadRepo(
  actor: EmployeeProfile,
  notificationId?: string
) {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  if (admin) {
    let q = admin
      .from('notifications')
      .update({ is_read: true, read_at: now })
      .eq('recipient_id', actor.id);
    if (notificationId) q = q.eq('id', notificationId);
    await q;
    return listNotificationsRepo(actor);
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    for (const n of db.notifications) {
      if (n.recipientId === actor.id && (!notificationId || n.id === notificationId)) {
        n.isRead = true;
        n.readAt = now;
      }
    }
    writeCommunicationDb(db);
    return db.notifications.filter((n) => n.recipientId === actor.id);
  });
}

export async function getNotificationPreferencesRepo(
  actor: EmployeeProfile
): Promise<NotificationPreferenceRecord> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data } = await admin
      .from('notification_preferences')
      .select('*')
      .eq('employee_id', actor.id)
      .maybeSingle();
    if (data) {
      return {
        employeeId: data.employee_id,
        inAppEnabled: Boolean(data.in_app_enabled),
        emailDigestEnabled: Boolean(data.email_digest_enabled),
        mutedCategories: Array.isArray(data.muted_categories) ? data.muted_categories : [],
        updatedAt: data.updated_at,
      };
    }
  } else {
    const found = readCommunicationDb().notificationPreferences.find(
      (p) => p.employeeId === actor.id
    );
    if (found) return found;
  }
  return {
    employeeId: actor.id,
    inAppEnabled: true,
    emailDigestEnabled: false,
    mutedCategories: [],
    updatedAt: new Date().toISOString(),
  };
}

export async function updateNotificationPreferencesRepo(
  actor: EmployeeProfile,
  patch: { inAppEnabled?: boolean; emailDigestEnabled?: boolean; mutedCategories?: string[] }
): Promise<NotificationPreferenceRecord> {
  assertPersistenceReady();
  const current = await getNotificationPreferencesRepo(actor);
  const next: NotificationPreferenceRecord = {
    employeeId: actor.id,
    inAppEnabled: patch.inAppEnabled ?? current.inAppEnabled,
    emailDigestEnabled: patch.emailDigestEnabled ?? current.emailDigestEnabled,
    mutedCategories: patch.mutedCategories ?? current.mutedCategories,
    updatedAt: new Date().toISOString(),
  };

  const admin = getSupabaseAdminClient();
  if (admin) {
    await admin.from('notification_preferences').upsert(
      {
        employee_id: actor.id,
        in_app_enabled: next.inAppEnabled,
        email_digest_enabled: next.emailDigestEnabled,
        muted_categories: next.mutedCategories,
        updated_at: next.updatedAt,
      },
      { onConflict: 'employee_id' }
    );
    return next;
  }

  return withCommDevLock(() => {
    const db = readCommunicationDb();
    const idx = db.notificationPreferences.findIndex((p) => p.employeeId === actor.id);
    if (idx >= 0) db.notificationPreferences[idx] = next;
    else db.notificationPreferences.push(next);
    writeCommunicationDb(db);
    return next;
  });
}

export async function getUnifiedInboxSummaryRepo(actor: EmployeeProfile) {
  assertPersistenceReady();
  const [gmailAccounts, emailThreads, teamConvs, clientConvs, notifications] = await Promise.all([
    listGmailAccountsRepo(actor),
    listEmailThreadsRepo(actor),
    listTeamConversationsRepo(actor),
    listClientConversationsRepo(actor),
    listNotificationsRepo(actor),
  ]);

  const gmailUnread = emailThreads.filter((e) => !e.isRead && !e.isArchived).length;
  const teamUnread = teamConvs.reduce((s, t) => s + t.unreadCount, 0);
  const clientAwaiting = clientConvs.filter(
    (c) => c.status === 'Waiting for Team' || c.status === 'Open' || c.status === 'In Progress'
  ).length;
  const assignedToMe = clientConvs.filter(
    (c) => c.assignedToId === actor.id && c.status !== 'Resolved' && c.status !== 'Archived'
  ).length;
  const priorityCount = clientConvs.filter(
    (c) => (c.priority === 'High' || c.priority === 'Urgent') && c.status !== 'Resolved'
  ).length;
  const unreadNotifications = notifications.filter((n) => !n.isRead).length;

  return {
    totalUnread: gmailUnread + teamUnread + unreadNotifications,
    gmailUnread,
    teamUnread,
    clientAwaiting,
    assignedToMe,
    priorityCount,
    unreadNotifications,
    gmailConnected: gmailAccounts.some((g) => g.status === 'Connected'),
    gmailAccounts,
    emailThreads,
    teamConversations: teamConvs,
    clientConversations: clientConvs,
    notifications,
  };
}

export async function searchCommunicationsRepo(actor: EmployeeProfile, query: string) {
  assertPersistenceReady();
  const q = query.trim().toLowerCase();
  if (!q) return { emails: [], teamMessages: [], clientConversations: [] };

  const [emails, teamConvs, clientConvs] = await Promise.all([
    listEmailThreadsRepo(actor),
    listTeamConversationsRepo(actor),
    listClientConversationsRepo(actor),
  ]);

  const allowedConvIds = new Set(teamConvs.map((c) => c.id));
  const allTeamMsgs: TeamMessageRecord[] = [];
  for (const cid of allowedConvIds) {
    const msgs = await listTeamMessagesRepo(actor, cid);
    allTeamMsgs.push(...msgs);
  }

  return {
    emails: emails.filter(
      (e) =>
        e.subject.toLowerCase().includes(q) ||
        e.senderEmail.toLowerCase().includes(q) ||
        e.snippet.toLowerCase().includes(q)
    ),
    teamMessages: allTeamMsgs.filter(
      (m) => m.body.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q)
    ),
    clientConversations: clientConvs.filter(
      (c) =>
        c.subject.toLowerCase().includes(q) ||
        c.clientName.toLowerCase().includes(q) ||
        c.conversationCode.toLowerCase().includes(q)
    ),
  };
}
