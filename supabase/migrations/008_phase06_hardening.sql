-- ============================================================================
-- AuraOS Phase 06.1: Social Media & Content Studio Core Hardening
-- Safe to apply after 007_phase06_social_marketing.sql
-- ============================================================================

-- 1. Analytics Provenance Columns on social_accounts
ALTER TABLE public.social_accounts
  ADD COLUMN IF NOT EXISTS sync_source TEXT NOT NULL DEFAULT 'NOT_SYNCED'
    CHECK (sync_source IN ('SEEDED', 'MANUAL', 'OAUTH_API', 'NOT_SYNCED')),
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS analytics_status TEXT NOT NULL DEFAULT 'NOT_SYNCED'
    CHECK (analytics_status IN ('SEEDED', 'MANUAL', 'OAUTH_API', 'NOT_SYNCED'));

-- 2. Publishing Safety: publishing_attempts table
CREATE TABLE IF NOT EXISTS public.publishing_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  content_id UUID NOT NULL REFERENCES public.content_items(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'X', 'Other')),
  publishing_method TEXT NOT NULL CHECK (publishing_method IN ('MANUAL', 'PLATFORM_API')),
  attempt_status TEXT NOT NULL CHECK (attempt_status IN ('Succeeded', 'Failed', 'Rejected')),
  external_post_id TEXT,
  attempted_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  attempted_by_name TEXT NOT NULL,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  error_message TEXT,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_publishing_attempts_content_id
  ON public.publishing_attempts(content_id, attempted_at DESC);

-- 3. Content Version History: content_versions table
CREATE TABLE IF NOT EXISTS public.content_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  content_id UUID NOT NULL REFERENCES public.content_items(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '',
  content_type TEXT NOT NULL,
  media_ref TEXT,
  change_summary TEXT NOT NULL DEFAULT 'Content updated',
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (content_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_content_versions_content_id
  ON public.content_versions(content_id, version_number DESC);

-- 4. Content Approval & Revision History: content_approval_history table
CREATE TABLE IF NOT EXISTS public.content_approval_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  content_id UUID NOT NULL REFERENCES public.content_items(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (
    decision IN ('Submitted for Review', 'Client Approval Requested', 'Approved', 'Revision Requested', 'Scheduled', 'Manually Published', 'Cancelled')
  ),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_approval_history_content_id
  ON public.content_approval_history(content_id, created_at DESC);

-- 5. Enable RLS on new tables & complete missing INSERT/UPDATE/DELETE policies for 007 tables
ALTER TABLE public.publishing_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_approval_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY publishing_attempts_select_org ON public.publishing_attempts
  FOR SELECT TO authenticated USING (true);
CREATE POLICY content_versions_select_org ON public.content_versions
  FOR SELECT TO authenticated USING (true);
CREATE POLICY content_approval_history_select_org ON public.content_approval_history
  FOR SELECT TO authenticated USING (true);

-- Write policies for managers/admins on accounts, campaigns, shoots, publishing_attempts
CREATE POLICY social_accounts_write_mgr ON public.social_accounts
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.role_id IN ('super_admin', 'admin', 'manager')))
  WITH CHECK (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.role_id IN ('super_admin', 'admin', 'manager')));

CREATE POLICY marketing_campaigns_write_mgr ON public.marketing_campaigns
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.role_id IN ('super_admin', 'admin', 'manager')))
  WITH CHECK (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.role_id IN ('super_admin', 'admin', 'manager')));

CREATE POLICY shoot_plans_write_mgr ON public.shoot_plans
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.role_id IN ('super_admin', 'admin', 'manager')))
  WITH CHECK (EXISTS (SELECT 1 FROM public.employees e WHERE e.auth_user_id = auth.uid() AND e.role_id IN ('super_admin', 'admin', 'manager')));

CREATE POLICY content_items_insert_org ON public.content_items
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY content_items_update_mgr_or_creator ON public.content_items
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND (e.role_id IN ('super_admin', 'admin', 'manager') OR e.id = assigned_creator_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND (e.role_id IN ('super_admin', 'admin', 'manager') OR e.id = assigned_creator_id)
    )
  );

CREATE POLICY content_ideas_insert_org ON public.content_ideas
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY content_ideas_update_org ON public.content_ideas
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY marketing_assets_insert_org ON public.marketing_assets
  FOR INSERT TO authenticated WITH CHECK (true);

-- 6. Atomic Manual Publishing RPC (prevents concurrent duplicate publishing)
CREATE OR REPLACE FUNCTION public.publish_content_manual_atomic(
  p_content_id UUID,
  p_actor_id UUID,
  p_actor_name TEXT,
  p_published_url TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS public.content_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item public.content_items;
  v_key TEXT;
BEGIN
  SELECT * INTO v_item
  FROM public.content_items
  WHERE id = p_content_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND:Content item not found.';
  END IF;

  IF v_item.status = 'Published' THEN
    RAISE EXCEPTION 'CONFLICT:Content item is already published.';
  END IF;

  IF v_item.status NOT IN ('Approved', 'Scheduled') THEN
    RAISE EXCEPTION 'BAD_REQUEST:Content item must be Approved or Scheduled before manual publishing.';
  END IF;

  v_key := COALESCE(p_idempotency_key, 'manual-' || p_content_id::TEXT);

  UPDATE public.content_items
  SET
    status = 'Published',
    scheduled_date = COALESCE(scheduled_date, CURRENT_DATE),
    published_url = COALESCE(p_published_url, published_url),
    updated_at = now()
  WHERE id = p_content_id
  RETURNING * INTO v_item;

  INSERT INTO public.publishing_attempts (
    content_id,
    platform,
    publishing_method,
    attempt_status,
    attempted_by,
    attempted_by_name,
    completed_at,
    idempotency_key
  ) VALUES (
    p_content_id,
    v_item.platform,
    'MANUAL',
    'Succeeded',
    p_actor_id,
    p_actor_name,
    now(),
    v_key
  );

  INSERT INTO public.content_approval_history (
    content_id,
    actor_id,
    actor_name,
    decision,
    notes
  ) VALUES (
    p_content_id,
    p_actor_id,
    p_actor_name,
    'Manually Published',
    COALESCE(p_published_url, 'Marked as manually published')
  );

  RETURN v_item;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_content_manual_atomic(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_content_manual_atomic(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;
