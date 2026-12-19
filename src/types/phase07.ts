export type GmailConnectionStatus = 'Connected' | 'Disconnected' | 'Token Expired' | 'Revoked';

export interface GmailAccountRecord {
  id: string;
  employeeId: string;
  emailAddress: string;
  status: GmailConnectionStatus;
  scopes: string[];
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmailThreadRecord {
  id: string;
  gmailAccountId: string;
  externalThreadId: string;
  subject: string;
  snippet: string;
  senderEmail: string;
  senderName: string;
  recipientEmails: string[];
  labels: string[];
  folder: 'inbox' | 'sent' | 'archive';
  isRead: boolean;
  isStarred: boolean;
  isArchived: boolean;
  linkedClientId?: string | null;
  linkedProjectId?: string | null;
  lastMessageAt: string;
}

export type TeamConversationType = 'direct' | 'group' | 'channel';

export interface TeamConversationRecord {
  id: string;
  conversationType: TeamConversationType;
  title: string;
  departmentId?: string | null;
  createdById?: string | null;
  assignedToId?: string | null;
  participantIds: string[];
  isArchived: boolean;
  unreadCount: number;
  lastMessagePreview?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamMessageRecord {
  id: string;
  conversationId: string;
  parentMessageId?: string | null;
  senderId?: string | null;
  senderName: string;
  body: string;
  mentions: string[];
  isPinned: boolean;
  createdAt: string;
}

export type ClientConversationStatus =
  | 'Open'
  | 'In Progress'
  | 'Waiting for Client'
  | 'Waiting for Team'
  | 'Resolved'
  | 'Archived';

export type ConversationPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface ClientConversationRecord {
  id: string;
  conversationCode: string;
  clientId: string;
  clientName: string;
  projectId?: string | null;
  meetingId?: string | null;
  subject: string;
  status: ClientConversationStatus;
  priority: ConversationPriority;
  assignedToId?: string | null;
  assignedToName?: string | null;
  followUpDate?: string | null;
  isStarred: boolean;
  unreadCount: number;
  createdById?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationAssignmentRecord {
  id: string;
  entityType: 'client_conversation' | 'team_conversation';
  entityId: string;
  assignedToId?: string | null;
  assignedToName?: string | null;
  assignedById?: string | null;
  assignedByName: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  followUpDate?: string | null;
  createdAt: string;
}

export interface InternalNoteRecord {
  id: string;
  entityType: 'client_conversation' | 'team_conversation' | 'email_thread';
  entityId: string;
  authorId?: string | null;
  authorName: string;
  noteBody: string;
  isInternalOnly: true;
  createdAt: string;
}

export interface MessageAttachmentRecord {
  id: string;
  entityType: 'team_message' | 'client_conversation' | 'email_thread';
  entityId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  uploadedById?: string | null;
  createdAt: string;
}

export interface AuraNotificationRecord {
  id: string;
  recipientId: string;
  sourcePhase: 'Phase 02' | 'Phase 03' | 'Phase 04' | 'Phase 05' | 'Phase 06' | 'Phase 07';
  category: string;
  priority: ConversationPriority;
  title: string;
  message: string;
  sourceEntityType?: string | null;
  sourceEntityId?: string | null;
  eventDedupeKey: string;
  deepLink: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationPreferenceRecord {
  employeeId: string;
  inAppEnabled: boolean;
  emailDigestEnabled: boolean;
  mutedCategories: string[];
  updatedAt: string;
}
