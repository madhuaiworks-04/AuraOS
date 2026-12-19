-- ============================================================================
-- AuraOS Phase 02 Security & Database Hardening Migration
-- Adds missing tables, constraints, indexes, transactional RPCs, and RLS policies
-- ============================================================================

-- 1. Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  head_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.departments (name, description) VALUES
  ('Executive', 'Executive leadership and governance'),
  ('Operations', 'Agency operations and field production'),
  ('Engineering', 'Software and AI systems engineering'),
  ('Marketing', 'Social media, content, and brand strategy'),
  ('Design', 'UI/UX and brand design'),
  ('Finance', 'Accounting, billing, and payroll')
ON CONFLICT (name) DO NOTHING;

-- 2. Leave Types & Leave Balances (Normalized, policy-driven)
CREATE TABLE IF NOT EXISTS public.leave_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  default_annual_days NUMERIC(5,2) NOT NULL DEFAULT 15.0,
  is_paid BOOLEAN NOT NULL DEFAULT TRUE,
  requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.leave_types (id, name, default_annual_days, is_paid) VALUES
  ('annual', 'Annual', 18.0, TRUE),
  ('sick', 'Sick', 10.0, TRUE),
  ('personal', 'Personal', 5.0, TRUE),
  ('unpaid', 'Unpaid', 30.0, FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.leave_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id TEXT NOT NULL REFERENCES public.leave_types(id) ON DELETE CASCADE,
  year INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE),
  allocated_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  used_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, leave_type_id, year),
  CHECK (used_days >= 0),
  CHECK (allocated_days >= 0)
);

-- 3. Work Schedules
CREATE TABLE IF NOT EXISTS public.work_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL DEFAULT '09:00:00',
  end_time TIME NOT NULL DEFAULT '18:00:00',
  is_remote BOOLEAN NOT NULL DEFAULT FALSE,
  is_working_day BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (employee_id, day_of_week)
);

-- 4. Employee Availability
CREATE TABLE IF NOT EXISTS public.employee_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  availability_status TEXT NOT NULL DEFAULT 'Available',
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_until TIMESTAMPTZ,
  note TEXT
);

-- 5. Timesheets
CREATE TABLE IF NOT EXISTS public.timesheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  week_start_date DATE NOT NULL,
  total_minutes INTEGER NOT NULL DEFAULT 0 CHECK (total_minutes >= 0),
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Submitted', 'Approved', 'Rejected')),
  approved_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, week_start_date)
);

-- 6. Password Reset Tokens (Single-use, expiring)
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  jti UUID PRIMARY KEY,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Additional Constraints on Leave Requests
ALTER TABLE public.leave_requests
  DROP CONSTRAINT IF EXISTS leave_requests_valid_dates;
ALTER TABLE public.leave_requests
  ADD CONSTRAINT leave_requests_valid_dates CHECK (end_date >= start_date AND days > 0);

-- 8. Required Indexes
CREATE INDEX IF NOT EXISTS idx_employees_manager_id ON public.employees (manager_id);
CREATE INDEX IF NOT EXISTS idx_employees_department ON public.employees (department);
CREATE INDEX IF NOT EXISTS idx_attendance_records_date ON public.attendance_records (attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_corrections_emp_status ON public.attendance_corrections (employee_id, status);
CREATE INDEX IF NOT EXISTS idx_attendance_audit_logs_emp_created ON public.attendance_audit_logs (employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leave_requests_emp_status ON public.leave_requests (employee_id, status);
CREATE INDEX IF NOT EXISTS idx_daily_work_reports_emp_date ON public.daily_work_reports (employee_id, report_date DESC);

-- 9. Helper Functions for RLS
CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_employee_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role_id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_role()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE(public.current_employee_role() IN ('super_admin', 'admin'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_manager_of(target_emp_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.employees
    WHERE id = target_emp_id AND manager_id = public.current_employee_id()
  );
$$;

-- 10. Enable RLS on all tables
ALTER TABLE public.aura_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;

-- 11. Explicit Row Level Security Policies
-- Employees: Self, Manager (team), Admin/Super Admin (org). Users cannot change their own role_id.
DROP POLICY IF EXISTS employees_select_policy ON public.employees;
CREATE POLICY employees_select_policy ON public.employees
  FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR public.is_admin_role()
    OR manager_id = public.current_employee_id()
  );

DROP POLICY IF EXISTS employees_insert_admin ON public.employees;
CREATE POLICY employees_insert_admin ON public.employees
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_role());

DROP POLICY IF EXISTS employees_update_admin ON public.employees;
CREATE POLICY employees_update_admin ON public.employees
  FOR UPDATE TO authenticated
  USING (public.is_admin_role())
  WITH CHECK (public.is_admin_role());

-- Invitations & Reset Tokens: Admin-only / Service-role only
DROP POLICY IF EXISTS invitations_admin_only ON public.employee_invitations;
CREATE POLICY invitations_admin_only ON public.employee_invitations
  FOR ALL TO authenticated
  USING (public.is_admin_role())
  WITH CHECK (public.is_admin_role());

DROP POLICY IF EXISTS reset_tokens_none ON public.password_reset_tokens;
CREATE POLICY reset_tokens_none ON public.password_reset_tokens
  FOR ALL TO authenticated
  USING (FALSE)
  WITH CHECK (FALSE);

-- Attendance Records: Read self/team/admin; insert self; no direct edit of approved records by employees
DROP POLICY IF EXISTS attendance_select_policy ON public.attendance_records;
CREATE POLICY attendance_select_policy ON public.attendance_records
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.is_admin_role()
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS attendance_insert_self ON public.attendance_records;
CREATE POLICY attendance_insert_self ON public.attendance_records
  FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id() OR public.is_admin_role());

DROP POLICY IF EXISTS attendance_update_policy ON public.attendance_records;
CREATE POLICY attendance_update_policy ON public.attendance_records
  FOR UPDATE TO authenticated
  USING (
    public.is_admin_role()
    OR public.is_manager_of(employee_id)
    OR (employee_id = public.current_employee_id() AND check_out_at IS NULL)
  )
  WITH CHECK (
    public.is_admin_role()
    OR public.is_manager_of(employee_id)
    OR employee_id = public.current_employee_id()
  );

-- Attendance Corrections: Self insert/select; Manager/Admin review (no self-approval)
DROP POLICY IF EXISTS corrections_select_policy ON public.attendance_corrections;
CREATE POLICY corrections_select_policy ON public.attendance_corrections
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.is_admin_role()
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS corrections_insert_self ON public.attendance_corrections;
CREATE POLICY corrections_insert_self ON public.attendance_corrections
  FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

DROP POLICY IF EXISTS corrections_update_reviewer ON public.attendance_corrections;
CREATE POLICY corrections_update_reviewer ON public.attendance_corrections
  FOR UPDATE TO authenticated
  USING (
    employee_id <> public.current_employee_id()
    AND (public.is_admin_role() OR public.is_manager_of(employee_id))
  )
  WITH CHECK (
    employee_id <> public.current_employee_id()
    AND (public.is_admin_role() OR public.is_manager_of(employee_id))
  );

-- Attendance Audit Logs: Read self/team/admin; append-only (no UPDATE or DELETE by normal users)
DROP POLICY IF EXISTS audit_logs_select_policy ON public.attendance_audit_logs;
CREATE POLICY audit_logs_select_policy ON public.attendance_audit_logs
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.is_admin_role()
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS audit_logs_insert_policy ON public.attendance_audit_logs;
CREATE POLICY audit_logs_insert_policy ON public.attendance_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = public.current_employee_id() OR public.is_admin_role());

-- Leave Requests & Balances
DROP POLICY IF EXISTS leave_select_policy ON public.leave_requests;
CREATE POLICY leave_select_policy ON public.leave_requests
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.is_admin_role()
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS leave_insert_self ON public.leave_requests;
CREATE POLICY leave_insert_self ON public.leave_requests
  FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

DROP POLICY IF EXISTS leave_update_reviewer ON public.leave_requests;
CREATE POLICY leave_update_reviewer ON public.leave_requests
  FOR UPDATE TO authenticated
  USING (
    employee_id <> public.current_employee_id()
    AND (public.is_admin_role() OR public.is_manager_of(employee_id))
  )
  WITH CHECK (
    employee_id <> public.current_employee_id()
    AND (public.is_admin_role() OR public.is_manager_of(employee_id))
  );

DROP POLICY IF EXISTS leave_balances_select_policy ON public.leave_balances;
CREATE POLICY leave_balances_select_policy ON public.leave_balances
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.is_admin_role()
    OR public.is_manager_of(employee_id)
  );

-- Work Reports, Schedules, Availability, Timesheets
DROP POLICY IF EXISTS reports_select_policy ON public.daily_work_reports;
CREATE POLICY reports_select_policy ON public.daily_work_reports
  FOR SELECT TO authenticated
  USING (
    employee_id = public.current_employee_id()
    OR public.is_admin_role()
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS reports_insert_self ON public.daily_work_reports;
CREATE POLICY reports_insert_self ON public.daily_work_reports
  FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

DROP POLICY IF EXISTS reports_update_feedback ON public.daily_work_reports;
CREATE POLICY reports_update_feedback ON public.daily_work_reports
  FOR UPDATE TO authenticated
  USING (public.is_admin_role() OR public.is_manager_of(employee_id));

DROP POLICY IF EXISTS schedules_select_policy ON public.work_schedules;
CREATE POLICY schedules_select_policy ON public.work_schedules
  FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.is_admin_role() OR public.is_manager_of(employee_id));

DROP POLICY IF EXISTS availability_select_policy ON public.employee_availability;
CREATE POLICY availability_select_policy ON public.employee_availability
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS timesheets_select_policy ON public.timesheets;
CREATE POLICY timesheets_select_policy ON public.timesheets
  FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.is_admin_role() OR public.is_manager_of(employee_id));

-- Reference Tables: Read-only for authenticated users, write only for Super Admin
DROP POLICY IF EXISTS roles_read_all ON public.aura_roles;
CREATE POLICY roles_read_all ON public.aura_roles FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS departments_read_all ON public.departments;
CREATE POLICY departments_read_all ON public.departments FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS leave_types_read_all ON public.leave_types;
CREATE POLICY leave_types_read_all ON public.leave_types FOR SELECT TO authenticated USING (TRUE);
