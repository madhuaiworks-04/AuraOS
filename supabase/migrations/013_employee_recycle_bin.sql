-- Phase 02+ Extension: Employee Account Recycle Bin Metadata
-- Safe, additive migration. Apply via Supabase SQL Editor or migration runner.

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS archived_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS archived_by_name TEXT,
  ADD COLUMN IF NOT EXISTS previous_employment_status TEXT,
  ADD COLUMN IF NOT EXISTS previous_account_status TEXT,
  ADD COLUMN IF NOT EXISTS previous_role TEXT;

CREATE INDEX IF NOT EXISTS idx_employees_archived_at
  ON public.employees (archived_at DESC)
  WHERE employment_status = 'Archived';
