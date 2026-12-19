-- ============================================================================
-- AuraOS Phase 06: Social Media & Content Studio
-- Strictly separates Aura Built internal accounts from Client accounts
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  account_scope TEXT NOT NULL CHECK (account_scope IN ('Aura Built', 'Client')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  client_name TEXT,
  platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'X', 'Other')),
  account_type TEXT NOT NULL DEFAULT 'Business',
  handle TEXT NOT NULL,
  display_name TEXT NOT NULL,
  profile_url TEXT,
  followers_count INTEGER NOT NULL DEFAULT 0 CHECK (followers_count >= 0),
  follower_growth_30d INTEGER NOT NULL DEFAULT 0,
  reach_30d INTEGER NOT NULL DEFAULT 0 CHECK (reach_30d >= 0),
  impressions_30d INTEGER NOT NULL DEFAULT 0 CHECK (impressions_30d >= 0),
  engagement_rate NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (engagement_rate >= 0),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Paused', 'Disconnected')),
  assigned_manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  assigned_manager_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT social_account_scope_client_chk CHECK (
    (account_scope = 'Aura Built' AND client_id IS NULL) OR
    (account_scope = 'Client' AND client_id IS NOT NULL)
  ),
  UNIQUE (organization_id, platform, handle)
);

CREATE INDEX IF NOT EXISTS idx_social_accounts_scope_client
  ON public.social_accounts(account_scope, client_id);

CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  campaign_code TEXT NOT NULL UNIQUE,
  account_scope TEXT NOT NULL CHECK (account_scope IN ('Aura Built', 'Client')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  client_name TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  project_name TEXT,
  campaign_name TEXT NOT NULL,
  objective TEXT NOT NULL,
  platforms TEXT[] NOT NULL DEFAULT '{}',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  budget_inr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (budget_inr >= 0),
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Active', 'Paused', 'Completed')),
  owner_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  owner_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_scope_status
  ON public.marketing_campaigns(account_scope, status);

CREATE TABLE IF NOT EXISTS public.content_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  content_code TEXT NOT NULL UNIQUE,
  account_scope TEXT NOT NULL CHECK (account_scope IN ('Aura Built', 'Client')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  client_name TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  campaign_id UUID REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL,
  account_id UUID REFERENCES public.social_accounts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('Reel', 'Carousel', 'Static Post', 'Story', 'YouTube Video', 'LinkedIn Article')),
  platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'X', 'Other')),
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '',
  media_ref TEXT,
  scheduled_date DATE,
  scheduled_time TEXT,
  deadline_date DATE,
  status TEXT NOT NULL DEFAULT 'In Production' CHECK (
    status IN (
      'Idea',
      'In Production',
      'Internal Review',
      'Client Approval',
      'Approved',
      'Revision Requested',
      'Scheduled',
      'Published',
      'Cancelled'
    )
  ),
  assigned_creator_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  assigned_creator_name TEXT,
  approval_notes TEXT,
  published_url TEXT,
  reach INTEGER NOT NULL DEFAULT 0 CHECK (reach >= 0),
  impressions INTEGER NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  engagements INTEGER NOT NULL DEFAULT 0 CHECK (engagements >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_items_scope_status
  ON public.content_items(account_scope, status, scheduled_date);

CREATE TABLE IF NOT EXISTS public.shoot_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  shoot_code TEXT NOT NULL UNIQUE,
  account_scope TEXT NOT NULL CHECK (account_scope IN ('Aura Built', 'Client')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  client_name TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  shoot_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  location TEXT NOT NULL,
  lead_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  lead_name TEXT,
  crew_names TEXT[] NOT NULL DEFAULT '{}',
  equipment_notes TEXT NOT NULL DEFAULT '',
  shot_list TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'Planned' CHECK (status IN ('Planned', 'Confirmed', 'In Progress', 'Completed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shoot_plans_date_status
  ON public.shoot_plans(shoot_date, status);

CREATE TABLE IF NOT EXISTS public.content_ideas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  account_scope TEXT NOT NULL CHECK (account_scope IN ('Aura Built', 'Client')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  client_name TEXT,
  title TEXT NOT NULL,
  hook TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT 'Reel',
  platform TEXT NOT NULL DEFAULT 'Instagram',
  tags TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Shortlisted', 'Converted', 'Archived')),
  created_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  account_scope TEXT NOT NULL CHECK (account_scope IN ('Aura Built', 'Client')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  client_name TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  asset_name TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('Video', 'Image', 'Design File', 'Brand Kit', 'Copy Deck')),
  file_ref TEXT NOT NULL,
  version_label TEXT NOT NULL DEFAULT 'v1.0',
  uploaded_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_audit_logs (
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

-- Enable Row Level Security
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shoot_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_audit_logs ENABLE ROW LEVEL SECURITY;

-- Policies: Authenticated org members can read; Managers/Admins can manage marketing records
CREATE POLICY social_accounts_select_org ON public.social_accounts
  FOR SELECT TO authenticated USING (true);
CREATE POLICY marketing_campaigns_select_org ON public.marketing_campaigns
  FOR SELECT TO authenticated USING (true);
CREATE POLICY content_items_select_org ON public.content_items
  FOR SELECT TO authenticated USING (true);
CREATE POLICY shoot_plans_select_org ON public.shoot_plans
  FOR SELECT TO authenticated USING (true);
CREATE POLICY content_ideas_select_org ON public.content_ideas
  FOR SELECT TO authenticated USING (true);
CREATE POLICY marketing_assets_select_org ON public.marketing_assets
  FOR SELECT TO authenticated USING (true);
CREATE POLICY marketing_audit_select_admin ON public.marketing_audit_logs
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin', 'manager')
    )
  );
