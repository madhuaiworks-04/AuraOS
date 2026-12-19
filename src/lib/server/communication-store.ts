import fs from 'node:fs';
import path from 'node:path';
import type {
  AuraNotificationRecord,
  ClientConversationRecord,
  ConversationAssignmentRecord,
  EmailThreadRecord,
  GmailAccountRecord,
  InternalNoteRecord,
  MessageAttachmentRecord,
  NotificationPreferenceRecord,
  TeamConversationRecord,
  TeamMessageRecord,
} from '@/types/phase07';

export interface GmailStoredCredential {
  gmailAccountId: string;
  encryptedAccessToken: string;
  encryptedRefreshToken?: string | null;
  tokenExpiresAt?: string | null;
}

export interface CommunicationDbState {
  gmailAccounts: GmailAccountRecord[];
  gmailCredentials: GmailStoredCredential[];
  emailThreads: EmailThreadRecord[];
  teamConversations: TeamConversationRecord[];
  teamMessages: TeamMessageRecord[];
  clientConversations: ClientConversationRecord[];
  assignments: ConversationAssignmentRecord[];
  internalNotes: InternalNoteRecord[];
  attachments: MessageAttachmentRecord[];
  notifications: AuraNotificationRecord[];
  notificationPreferences: NotificationPreferenceRecord[];
  auditLogs: {
    id: string;
    entityType: string;
    entityId: string;
    actorId?: string | null;
    actorName: string;
    action: string;
    details?: string;
    createdAt: string;
  }[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'auraos-communication.json');

function assertDevStoreAllowed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FORBIDDEN_DEV_STORE:Communication JSON store is unconditionally disabled in production.'
    );
  }
}

function seedCommunicationDb(): CommunicationDbState {
  const now = new Date().toISOString();

  const teamConversations: TeamConversationRecord[] = [
    {
      id: 'tconv-001',
      conversationType: 'channel',
      title: '#general-operations',
      departmentId: 'dept-ops',
      createdById: 'emp-001',
      assignedToId: 'emp-002',
      participantIds: ['emp-001', 'emp-002', 'emp-003', 'emp-004'],
      isArchived: false,
      unreadCount: 1,
      lastMessagePreview: 'Morning standup notes and Q4 campaign priorities posted.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tconv-002',
      conversationType: 'direct',
      title: 'Maya Lin & Elena Vance',
      createdById: 'emp-002',
      assignedToId: 'emp-004',
      participantIds: ['emp-002', 'emp-004'],
      isArchived: false,
      unreadCount: 1,
      lastMessagePreview: 'Please review the festive shoot checklist before 4 PM.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const teamMessages: TeamMessageRecord[] = [
    {
      id: 'tmsg-001',
      conversationId: 'tconv-001',
      senderId: 'emp-001',
      senderName: 'Workspace Administrator',
      body: 'Morning standup notes and Q4 campaign priorities posted.',
      mentions: ['emp-002'],
      isPinned: true,
      createdAt: now,
    },
    {
      id: 'tmsg-002',
      conversationId: 'tconv-002',
      senderId: 'emp-002',
      senderName: 'Maya Lin',
      body: 'Please review the festive shoot checklist before 4 PM.',
      mentions: ['emp-004'],
      isPinned: false,
      createdAt: now,
    },
  ];

  const clientConversations: ClientConversationRecord[] = [
    {
      id: 'cconv-001',
      conversationCode: 'CC-101',
      clientId: 'cli-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      subject: 'Festive Reel Approval & Shoot Schedule Confirmation',
      status: 'Waiting for Client',
      priority: 'High',
      assignedToId: 'emp-002',
      assignedToName: 'Maya Lin',
      followUpDate: '2026-12-18',
      isStarred: true,
      unreadCount: 1,
      createdById: 'emp-002',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const internalNotes: InternalNoteRecord[] = [
    {
      id: 'note-001',
      entityType: 'client_conversation',
      entityId: 'cconv-001',
      authorId: 'emp-002',
      authorName: 'Maya Lin',
      noteBody: 'Internal pricing note: keep extra reel edits scoped under Q4 retainer.',
      isInternalOnly: true,
      createdAt: now,
    },
  ];

  const notifications: AuraNotificationRecord[] = [
    {
      id: 'notif-001',
      recipientId: 'emp-001',
      sourcePhase: 'Phase 05',
      category: 'Finance',
      priority: 'High',
      title: 'Invoice Payment Reminder Due',
      message: 'Vanguard Retail Group invoice follow-up scheduled.',
      sourceEntityType: 'invoice',
      sourceEntityId: 'inv-001',
      eventDedupeKey: 'seed-phase05-inv-001-emp-001',
      deepLink: '/finance/reminders',
      isRead: false,
      createdAt: now,
    },
    {
      id: 'notif-002',
      recipientId: 'emp-004',
      sourcePhase: 'Phase 04',
      category: 'Operations',
      priority: 'Medium',
      title: 'Site Visit Scheduled',
      message: 'Assigned to Festive Lookbook Shoot.',
      sourceEntityType: 'site_visit',
      sourceEntityId: 'sv-001',
      eventDedupeKey: 'seed-phase04-sv-001-emp-004',
      deepLink: '/operations/site-visits',
      isRead: false,
      createdAt: now,
    },
    {
      id: 'notif-003',
      recipientId: 'emp-002',
      sourcePhase: 'Phase 06',
      category: 'Marketing',
      priority: 'High',
      title: 'Content Awaiting Client Approval',
      message: 'Festive Silk Collection Reveal Reel is awaiting approval.',
      sourceEntityType: 'content_item',
      sourceEntityId: 'cnt-001',
      eventDedupeKey: 'seed-phase06-cnt-001-emp-002',
      deepLink: '/marketing/approvals',
      isRead: false,
      createdAt: now,
    },
  ];

  return {
    gmailAccounts: [],
    gmailCredentials: [],
    emailThreads: [],
    teamConversations,
    teamMessages,
    clientConversations,
    assignments: [],
    internalNotes,
    attachments: [],
    notifications,
    notificationPreferences: [],
    auditLogs: [],
  };
}

export function readCommunicationDb(): CommunicationDbState {
  assertDevStoreAllowed();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = seedCommunicationDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  return JSON.parse(raw) as CommunicationDbState;
}

export function writeCommunicationDb(state: CommunicationDbState): void {
  assertDevStoreAllowed();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}
