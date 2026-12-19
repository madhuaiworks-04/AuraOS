-- ============================================================================
-- AuraOS Phase 07: Unified Inbox & Communication Hub
-- Normalized tables, encrypted Gmail token vault, RLS & deduplicated alerts
-- ============================================================================

-- 1. Connected Gmail Accounts (public metadata, zero tokens)
CREATE TABLE IF NOT EXISTS public.gmail_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  email_address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Disconnected'
    CHECK (status IN ('Connected', 'Disconnected', 'Token Expired', 'Revoked')),
  scopes TEXT[] NOT NULL DEFAULT '{}',
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, employee_id, email_address)
);

-- 2. Encrypted OAuth Credentials (strictly server-side / service_role only)
CREATE TABLE IF NOT EXISTS public.gmail_oauth_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gmail_account_id UUID NOT NULL UNIQUE REFERENCES public.gmail_accounts(id) ON DELETE CASCADE,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  key_version TEXT NOT NULL DEFAULT 'aes-256-gcm-v1',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Email Sync Cursors
CREATE TABLE IF NOT EXISTS public.gmail_sync_cursors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gmail_account_id UUID NOT NULL UNIQUE REFERENCES public.gmail_accounts(id) ON DELETE CASCADE,
  history_id TEXT,
  next_page_token TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Email Threads & Metadata
CREATE TABLE IF NOT EXISTS public.email_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  gmail_account_id UUID NOT NULL REFERENCES public.gmail_accounts(id) ON DELETE CASCADE,
  external_thread_id TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '(No Subject)',
  snippet TEXT NOT NULL DEFAULT '',
  sender_email TEXT NOT NULL,
  sender_name TEXT NOT NULL DEFAULT '',
  recipient_emails TEXT[] NOT NULL DEFAULT '{}',
  labels TEXT[] NOT NULL DEFAULT '{}',
  folder TEXT NOT NULL DEFAULT 'inbox' CHECK (folder IN ('inbox', 'sent', 'archive')),
  is_read BOOLEAN NOT NULL DEFAULT false,
  is_starred BOOLEAN NOT NULL DEFAULT false,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  linked_client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  linked_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (gmail_account_id, external_thread_id)
);

CREATE INDEX IF NOT EXISTS idx_email_threads_account_folder
  ON public.email_threads(gmail_account_id, folder, is_read);

-- 5. Internal Team Conversations, Participants & Messages
CREATE TABLE IF NOT EXISTS public.team_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  conversation_type TEXT NOT NULL CHECK (conversation_type IN ('direct', 'group', 'channel')),
  title TEXT NOT NULL,
  department_id TEXT,
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  assigned_to_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversation_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.team_conversations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  last_read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_participants_emp
  ON public.conversation_participants(employee_id, conversation_id);

CREATE TABLE IF NOT EXISTS public.team_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.team_conversations(id) ON DELETE CASCADE,
  parent_message_id UUID REFERENCES public.team_messages(id) ON DELETE SET NULL,
  sender_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  mentions UUID[] NOT NULL DEFAULT '{}',
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_messages_conv_created
  ON public.team_messages(conversation_id, created_at DESC);

-- 6. Client Communication Hub
CREATE TABLE IF NOT EXISTS public.client_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  conversation_code TEXT NOT NULL UNIQUE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  client_name TEXT NOT NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  meeting_id UUID REFERENCES public.meetings(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open'
    CHECK (status IN ('Open', 'In Progress', 'Waiting for Client', 'Waiting for Team', 'Resolved', 'Archived')),
  priority TEXT NOT NULL DEFAULT 'Medium'
    CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  assigned_to_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  assigned_to_name TEXT,
  follow_up_date DATE,
  is_starred BOOLEAN NOT NULL DEFAULT false,
  unread_count INTEGER NOT NULL DEFAULT 0 CHECK (unread_count >= 0),
  created_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_conversations_client_status
  ON public.client_conversations(client_id, status, assigned_to_id);

-- 7. Conversation Assignments (immutable history)
CREATE TABLE IF NOT EXISTS public.conversation_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  entity_type TEXT NOT NULL CHECK (entity_type IN ('client_conversation', 'team_conversation')),
  entity_id UUID NOT NULL,
  assigned_to_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  assigned_to_name TEXT,
  assigned_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  assigned_by_name TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  follow_up_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conv_assignments_entity
  ON public.conversation_assignments(entity_type, entity_id, created_at DESC);

-- 8. Internal Notes (strictly internal; never exposed to external clients)
CREATE TABLE IF NOT EXISTS public.internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  entity_type TEXT NOT NULL CHECK (entity_type IN ('client_conversation', 'team_conversation', 'email_thread')),
  entity_id UUID NOT NULL,
  author_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  note_body TEXT NOT NULL,
  is_internal_only BOOLEAN NOT NULL DEFAULT true CHECK (is_internal_only = true),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Message Attachments Metadata
CREATE TABLE IF NOT EXISTS public.message_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  entity_type TEXT NOT NULL CHECK (entity_type IN ('team_message', 'client_conversation', 'email_thread')),
  entity_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  storage_path TEXT NOT NULL,
  uploaded_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Centralized Notifications, Preferences & Delivery History
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  recipient_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  source_phase TEXT NOT NULL CHECK (source_phase IN ('Phase 02', 'Phase 03', 'Phase 04', 'Phase 05', 'Phase 06', 'Phase 07')),
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  source_entity_type TEXT,
  source_entity_id TEXT,
  event_dedupe_key TEXT NOT NULL,
  deep_link TEXT NOT NULL DEFAULT '/notifications',
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (recipient_id, event_dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read
  ON public.notifications(recipient_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT true,
  email_digest_enabled BOOLEAN NOT NULL DEFAULT false,
  muted_categories TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notification_delivery_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('In-App', 'Email')),
  status TEXT NOT NULL CHECK (status IN ('Delivered', 'Skipped', 'Provider Not Configured')),
  detail TEXT,
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Communication Audit Logs
CREATE TABLE IF NOT EXISTS public.communication_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE public.gmail_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gmail_oauth_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gmail_sync_cursors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_delivery_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_audit_logs ENABLE ROW LEVEL SECURITY;

-- Zero client/authenticated policies on gmail_oauth_credentials (service_role only)

DROP POLICY IF EXISTS gmail_accounts_own ON public.gmail_accounts;
CREATE POLICY gmail_accounts_own ON public.gmail_accounts
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid() AND (e.id = employee_id OR e.role_id IN ('super_admin', 'admin'))
    )
  );

DROP POLICY IF EXISTS email_threads_own ON public.email_threads;
CREATE POLICY email_threads_own ON public.email_threads
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.gmail_accounts g
      JOIN public.employees e ON e.id = g.employee_id
      WHERE g.id = gmail_account_id AND e.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS team_conv_participant_select ON public.team_conversations;
CREATE POLICY team_conv_participant_select ON public.team_conversations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND (
        e.role_id IN ('super_admin', 'admin')
        OR EXISTS (SELECT 1 FROM public.conversation_participants cp WHERE cp.conversation_id = id AND cp.employee_id = e.id)
      )
    )
  );

DROP POLICY IF EXISTS team_msg_participant_select ON public.team_messages;
CREATE POLICY team_msg_participant_select ON public.team_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND (
        e.role_id IN ('super_admin', 'admin')
        OR EXISTS (SELECT 1 FROM public.conversation_participants cp WHERE cp.conversation_id = conversation_id AND cp.employee_id = e.id)
      )
    )
  );

DROP POLICY IF EXISTS client_conv_org_select ON public.client_conversations;
CREATE POLICY client_conv_org_select ON public.client_conversations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND (e.role_id IN ('super_admin', 'admin', 'manager', 'team_lead') OR e.id = assigned_to_id OR e.id = created_by_id)
    )
  );

DROP POLICY IF EXISTS internal_notes_staff_only ON public.internal_notes;
CREATE POLICY internal_notes_staff_only ON public.internal_notes
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid())
  );

DROP POLICY IF EXISTS notifications_recipient_only ON public.notifications;
CREATE POLICY notifications_recipient_only ON public.notifications
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.id = recipient_id)
  );

DROP POLICY IF EXISTS notification_prefs_own ON public.notification_preferences;
CREATE POLICY notification_prefs_own ON public.notification_preferences
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.id = employee_id)
  );
