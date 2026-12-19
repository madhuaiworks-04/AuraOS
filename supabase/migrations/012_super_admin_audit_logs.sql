-- Phase 02+ Security Extension: Administrative & Super Admin Role Audit Logs
-- Safe, additive migration. Apply via Supabase SQL Editor or migration runner.

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  target_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  target_email TEXT NOT NULL,
  action TEXT NOT NULL,
  previous_role TEXT,
  new_role TEXT,
  result TEXT NOT NULL CHECK (result IN ('SUCCESS', 'DENIED', 'FAILED')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target_employee
  ON public.admin_audit_logs (target_employee_id);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_audit_logs_select_admins ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_select_admins
  ON public.admin_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
        AND e.role_id IN ('super_admin', 'admin')
        AND e.account_status = 'Active'
        AND e.employment_status <> 'Archived'
    )
  );
