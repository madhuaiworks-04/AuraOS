-- ============================================================================
-- AuraOS Migration 011: Security & RLS Hardening
-- Fixes search_path on 002 SECURITY DEFINER helpers, enables RLS on 006 tables,
-- and replaces overly broad USING (TRUE) / invalid e.role policies in 007 & 008.
-- Safe & idempotent: does not modify migrations 001-010 or drop any data.
-- ============================================================================

-- 1. Harden SECURITY DEFINER RLS helper functions from migration 002 with safe search_path
CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_employee_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role_id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_role()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(public.current_employee_role() IN ('super_admin', 'admin'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_manager_of(target_emp_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees
    WHERE id = target_emp_id AND manager_id = public.current_employee_id()
  );
$$;

-- 2. Enable RLS & add policies on tables missed in migration 006
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_reminder_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advance_repayments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS expense_categories_select_auth ON public.expense_categories;
CREATE POLICY expense_categories_select_auth ON public.expense_categories
  FOR SELECT TO authenticated
  USING (public.current_employee_id() IS NOT NULL);

DROP POLICY IF EXISTS expense_categories_write_admin ON public.expense_categories;
CREATE POLICY expense_categories_write_admin ON public.expense_categories
  FOR ALL TO authenticated
  USING (public.is_admin_role())
  WITH CHECK (public.is_admin_role());

DROP POLICY IF EXISTS payment_reminder_logs_select_admin ON public.payment_reminder_logs;
CREATE POLICY payment_reminder_logs_select_admin ON public.payment_reminder_logs
  FOR SELECT TO authenticated
  USING (public.is_admin_role());

DROP POLICY IF EXISTS payment_reminder_logs_insert_admin ON public.payment_reminder_logs;
CREATE POLICY payment_reminder_logs_insert_admin ON public.payment_reminder_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_role());

DROP POLICY IF EXISTS advance_repayments_select_policy ON public.advance_repayments;
CREATE POLICY advance_repayments_select_policy ON public.advance_repayments
  FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR EXISTS (
      SELECT 1 FROM public.employee_advances ea
      WHERE ea.id = advance_id
        AND ea.employee_id = public.current_employee_id()
    )
  );

DROP POLICY IF EXISTS advance_repayments_write_admin ON public.advance_repayments;
CREATE POLICY advance_repayments_write_admin ON public.advance_repayments
  FOR ALL TO authenticated
  USING (public.is_admin_role())
  WITH CHECK (public.is_admin_role());

-- 3. Replace overly broad USING (TRUE) & broken e.role policies in migrations 007 and 008
-- Note: migrations 007/008 referenced employees.role (non-existent; actual column is role_id).
-- All replacement policies use public.current_employee_role(), public.current_employee_id(),
-- organization_id = 'aura-built', and project_members client scoping.

-- 3a. social_accounts
DROP POLICY IF EXISTS social_accounts_select_org ON public.social_accounts;
CREATE POLICY social_accounts_select_org ON public.social_accounts
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR account_scope = 'Aura Built'
      OR assigned_manager_id = public.current_employee_id()
      OR (
        client_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.projects p
          JOIN public.project_members pm ON pm.project_id = p.id
          WHERE p.client_id = social_accounts.client_id
            AND pm.employee_id = public.current_employee_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS social_accounts_write_mgr ON public.social_accounts;
CREATE POLICY social_accounts_write_mgr ON public.social_accounts
  FOR ALL TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager')
  )
  WITH CHECK (
    organization_id = 'aura-built'
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager')
  );

-- 3b. marketing_campaigns
DROP POLICY IF EXISTS marketing_campaigns_select_org ON public.marketing_campaigns;
CREATE POLICY marketing_campaigns_select_org ON public.marketing_campaigns
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR account_scope = 'Aura Built'
      OR owner_id = public.current_employee_id()
      OR (
        client_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.projects p
          JOIN public.project_members pm ON pm.project_id = p.id
          WHERE p.client_id = marketing_campaigns.client_id
            AND pm.employee_id = public.current_employee_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS marketing_campaigns_write_mgr ON public.marketing_campaigns;
CREATE POLICY marketing_campaigns_write_mgr ON public.marketing_campaigns
  FOR ALL TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager')
  )
  WITH CHECK (
    organization_id = 'aura-built'
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager')
  );

-- 3c. content_items
DROP POLICY IF EXISTS content_items_select_org ON public.content_items;
CREATE POLICY content_items_select_org ON public.content_items
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR account_scope = 'Aura Built'
      OR assigned_creator_id = public.current_employee_id()
      OR (
        client_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.projects p
          JOIN public.project_members pm ON pm.project_id = p.id
          WHERE p.client_id = content_items.client_id
            AND pm.employee_id = public.current_employee_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS content_items_insert_org ON public.content_items;
CREATE POLICY content_items_insert_org ON public.content_items
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead', 'employee', 'freelancer')
  );

DROP POLICY IF EXISTS content_items_update_mgr_or_creator ON public.content_items;
CREATE POLICY content_items_update_mgr_or_creator ON public.content_items
  FOR UPDATE TO authenticated
  USING (
    organization_id = 'aura-built'
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager')
      OR assigned_creator_id = public.current_employee_id()
    )
  )
  WITH CHECK (
    organization_id = 'aura-built'
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager')
      OR assigned_creator_id = public.current_employee_id()
    )
  );

-- 3d. shoot_plans
DROP POLICY IF EXISTS shoot_plans_select_org ON public.shoot_plans;
CREATE POLICY shoot_plans_select_org ON public.shoot_plans
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR account_scope = 'Aura Built'
      OR lead_id = public.current_employee_id()
      OR (
        client_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.projects p
          JOIN public.project_members pm ON pm.project_id = p.id
          WHERE p.client_id = shoot_plans.client_id
            AND pm.employee_id = public.current_employee_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS shoot_plans_write_mgr ON public.shoot_plans;
CREATE POLICY shoot_plans_write_mgr ON public.shoot_plans
  FOR ALL TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager')
  )
  WITH CHECK (
    organization_id = 'aura-built'
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager')
  );

-- 3e. content_ideas
DROP POLICY IF EXISTS content_ideas_select_org ON public.content_ideas;
CREATE POLICY content_ideas_select_org ON public.content_ideas
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR account_scope = 'Aura Built'
      OR created_by_id = public.current_employee_id()
      OR (
        client_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.projects p
          JOIN public.project_members pm ON pm.project_id = p.id
          WHERE p.client_id = content_ideas.client_id
            AND pm.employee_id = public.current_employee_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS content_ideas_insert_org ON public.content_ideas;
CREATE POLICY content_ideas_insert_org ON public.content_ideas
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
  );

DROP POLICY IF EXISTS content_ideas_update_org ON public.content_ideas;
CREATE POLICY content_ideas_update_org ON public.content_ideas
  FOR UPDATE TO authenticated
  USING (
    organization_id = 'aura-built'
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager')
      OR created_by_id = public.current_employee_id()
    )
  )
  WITH CHECK (
    organization_id = 'aura-built'
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager')
      OR created_by_id = public.current_employee_id()
    )
  );

-- 3f. marketing_assets
DROP POLICY IF EXISTS marketing_assets_select_org ON public.marketing_assets;
CREATE POLICY marketing_assets_select_org ON public.marketing_assets
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR account_scope = 'Aura Built'
      OR (
        client_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.projects p
          JOIN public.project_members pm ON pm.project_id = p.id
          WHERE p.client_id = marketing_assets.client_id
            AND pm.employee_id = public.current_employee_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS marketing_assets_insert_org ON public.marketing_assets;
CREATE POLICY marketing_assets_insert_org ON public.marketing_assets
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
  );

-- 3g. marketing_audit_logs (fix invalid e.role reference from 007)
DROP POLICY IF EXISTS marketing_audit_select_admin ON public.marketing_audit_logs;
CREATE POLICY marketing_audit_select_admin ON public.marketing_audit_logs
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_role() IN ('super_admin', 'admin', 'manager')
  );

-- 3h. publishing_attempts, content_versions, content_approval_history (scope to permitted content_items)
DROP POLICY IF EXISTS publishing_attempts_select_org ON public.publishing_attempts;
CREATE POLICY publishing_attempts_select_org ON public.publishing_attempts
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR EXISTS (
        SELECT 1 FROM public.content_items ci
        WHERE ci.id = publishing_attempts.content_id
          AND (ci.assigned_creator_id = public.current_employee_id() OR ci.account_scope = 'Aura Built')
      )
    )
  );

DROP POLICY IF EXISTS content_versions_select_org ON public.content_versions;
CREATE POLICY content_versions_select_org ON public.content_versions
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR EXISTS (
        SELECT 1 FROM public.content_items ci
        WHERE ci.id = content_versions.content_id
          AND (ci.assigned_creator_id = public.current_employee_id() OR ci.account_scope = 'Aura Built')
      )
    )
  );

DROP POLICY IF EXISTS content_approval_history_select_org ON public.content_approval_history;
CREATE POLICY content_approval_history_select_org ON public.content_approval_history
  FOR SELECT TO authenticated
  USING (
    organization_id = 'aura-built'
    AND public.current_employee_id() IS NOT NULL
    AND (
      public.current_employee_role() IN ('super_admin', 'admin', 'manager', 'team_lead')
      OR EXISTS (
        SELECT 1 FROM public.content_items ci
        WHERE ci.id = content_approval_history.content_id
          AND (ci.assigned_creator_id = public.current_employee_id() OR ci.account_scope = 'Aura Built')
      )
    )
  );
