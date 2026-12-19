-- ============================================================================
-- AuraOS Phase 02: Employee Management, Accounts, RBAC & Attendance Schema
-- Compatible with PostgreSQL / Supabase Auth
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Configurable Roles & Permissions
CREATE TABLE IF NOT EXISTS public.aura_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.aura_roles (id, name, description, permissions) VALUES
  ('super_admin', 'Super Admin', 'Unrestricted organization-wide access and RBAC administration', '["*"]'::jsonb),
  ('admin', 'Admin', 'Organization-wide employee, attendance, leave, and operations management', '["employees:read","employees:write","employees:archive","employees:sensitive","attendance:read","attendance:approve","leave:approve","payroll:view","accounts:manage"]'::jsonb),
  ('manager', 'Manager', 'Team-scoped employee oversight, attendance approvals, and work report feedback', '["employees:read_team","attendance:read_team","attendance:approve_team","leave:approve_team","reports:feedback"]'::jsonb),
  ('team_lead', 'Team Lead', 'Project & task coordination for assigned team members', '["employees:read_team","attendance:read_team","reports:read_team"]'::jsonb),
  ('employee', 'Employee', 'Personal workspace, self check-in/out, leave, and daily work reports', '["self:read","self:attendance","self:leave","self:reports"]'::jsonb),
  ('freelancer', 'Freelancer', 'Scoped contractor workspace, task tracking, and self check-in', '["self:read","self:attendance","self:reports"]'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- 2. Employees Table
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  address TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  designation TEXT NOT NULL,
  department TEXT NOT NULL,
  employment_type TEXT NOT NULL DEFAULT 'Full-Time',
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  role_id TEXT NOT NULL REFERENCES public.aura_roles(id) DEFAULT 'employee',
  skills TEXT[] NOT NULL DEFAULT '{}',
  responsibilities TEXT[] NOT NULL DEFAULT '{}',
  employment_status TEXT NOT NULL DEFAULT 'Active',
  availability TEXT NOT NULL DEFAULT 'Available',
  account_status TEXT NOT NULL DEFAULT 'Invited',
  leave_balance_days NUMERIC(5,2) NOT NULL DEFAULT 18.0,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Employee Invitations (No plain-text tokens stored)
CREATE TABLE IF NOT EXISTS public.employee_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Attendance Records
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  check_in_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  total_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN (
    'Present', 'Absent', 'Late', 'Half Day', 'On Leave', 'Holiday', 'Work From Home', 'Pending Verification'
  )),
  location TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, attendance_date)
);

-- 5. Attendance Correction Requests
CREATE TABLE IF NOT EXISTS public.attendance_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID REFERENCES public.attendance_records(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  requested_check_in TIMESTAMPTZ,
  requested_check_out TIMESTAMPTZ,
  requested_status TEXT NOT NULL DEFAULT 'Present',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  review_comment TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Attendance Audit Trail
CREATE TABLE IF NOT EXISTS public.attendance_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID REFERENCES public.attendance_records(id) ON DELETE SET NULL,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Leave Requests
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days NUMERIC(4,1) NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  review_comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Daily Work Reports
CREATE TABLE IF NOT EXISTS public.daily_work_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  report_date DATE NOT NULL DEFAULT CURRENT_DATE,
  summary TEXT NOT NULL,
  completed_items TEXT[] NOT NULL DEFAULT '{}',
  blockers TEXT,
  manager_feedback TEXT,
  feedback_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_work_reports ENABLE ROW LEVEL SECURITY;
