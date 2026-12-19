-- ============================================================================
-- AuraOS Phase 04: Tasks, Checkpoints, Time Slots, Site Visits,
-- Dependencies, Workload & Daily Work Reports Extensions
-- ============================================================================

-- 1. Extend existing Phase 02 daily_work_reports table (avoid duplicate table)
ALTER TABLE public.daily_work_reports
  ADD COLUMN IF NOT EXISTS tasks_worked_on TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS work_in_progress TEXT,
  ADD COLUMN IF NOT EXISTS time_spent_minutes INTEGER NOT NULL DEFAULT 0 CHECK (time_spent_minutes >= 0),
  ADD COLUMN IF NOT EXISTS next_day_plan TEXT,
  ADD COLUMN IF NOT EXISTS attachments TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'Submitted' CHECK (review_status IN ('Submitted', 'Reviewed', 'Correction Requested')),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Tasks
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  milestone_id UUID REFERENCES public.project_milestones(id) ON DELETE SET NULL,
  deliverable_id UUID REFERENCES public.project_deliverables(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status TEXT NOT NULL DEFAULT 'To Do' CHECK (status IN ('Backlog', 'To Do', 'In Progress', 'Blocked', 'In Review', 'Completed', 'Cancelled')),
  start_date DATE,
  due_date DATE,
  estimated_hours NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (estimated_hours >= 0),
  actual_hours NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (actual_hours >= 0),
  category TEXT NOT NULL DEFAULT 'General',
  internal_notes TEXT,
  completion_date TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Task Assignees
CREATE TABLE IF NOT EXISTS public.task_assignees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (task_id, employee_id)
);

-- 4. Task Comments & Attachments
CREATE TABLE IF NOT EXISTS public.task_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.task_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_ref TEXT NOT NULL,
  uploaded_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Task Dependencies
CREATE TABLE IF NOT EXISTS public.task_dependencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  depends_on_task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id)
);

-- 6. Task Checkpoints
CREATE TABLE IF NOT EXISTS public.task_checkpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  target_date DATE NOT NULL,
  completion_date DATE,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Submitted', 'Correction Requested', 'Approved')),
  progress_update TEXT,
  blocker_info TEXT,
  manager_feedback TEXT,
  reviewed_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Time Slots (Planned Allocation — separate from actual Attendance)
CREATE TABLE IF NOT EXISTS public.time_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  slot_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  activity_description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Planned' CHECK (status IN ('Planned', 'In Progress', 'Completed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time)
);

-- 8. Site Visits & Site Visit Reports
CREATE TABLE IF NOT EXISTS public.site_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  assigned_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  location TEXT NOT NULL,
  visit_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  purpose TEXT NOT NULL,
  contact_person TEXT,
  contact_number TEXT,
  status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Confirmed', 'In Progress', 'Completed', 'Rescheduled', 'Cancelled')),
  visit_notes TEXT,
  follow_up_actions TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_visit_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_visit_id UUID NOT NULL REFERENCES public.site_visits(id) ON DELETE CASCADE,
  submitted_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  summary TEXT NOT NULL,
  photos TEXT[] NOT NULL DEFAULT '{}',
  follow_up_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Task Activity Logs (Immutable audit history)
CREATE TABLE IF NOT EXISTS public.task_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Indexes
CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON public.tasks (project_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_client_due ON public.tasks (client_id, due_date);
CREATE INDEX IF NOT EXISTS idx_task_assignees_emp ON public.task_assignees (employee_id);
CREATE INDEX IF NOT EXISTS idx_task_checkpoints_emp_target ON public.task_checkpoints (employee_id, target_date);
CREATE INDEX IF NOT EXISTS idx_time_slots_emp_date ON public.time_slots (employee_id, slot_date);
CREATE INDEX IF NOT EXISTS idx_site_visits_date_emp ON public.site_visits (visit_date, assigned_employee_id);
CREATE INDEX IF NOT EXISTS idx_task_logs_task_created ON public.task_activity_logs (task_id, created_at DESC);

-- 11. Atomic Task Completion RPC
CREATE OR REPLACE FUNCTION public.complete_task_atomic(
  p_task_id UUID,
  p_actor_id UUID,
  p_override_reason TEXT DEFAULT NULL
)
RETURNS public.tasks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_task public.tasks%ROWTYPE;
  v_actor public.employees%ROWTYPE;
  v_blocking_count INTEGER;
BEGIN
  SELECT * INTO v_actor FROM public.employees WHERE id = p_actor_id;
  IF NOT FOUND OR v_actor.account_status <> 'Active' THEN
    RAISE EXCEPTION 'FORBIDDEN:Unauthorized actor.';
  END IF;

  SELECT * INTO v_task FROM public.tasks WHERE id = p_task_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND:Task not found.';
  END IF;

  IF v_task.status = 'Completed' THEN
    RAISE EXCEPTION 'CONFLICT:Task is already completed.';
  END IF;

  SELECT COUNT(*) INTO v_blocking_count
  FROM public.task_dependencies td
  JOIN public.tasks dep ON dep.id = td.depends_on_task_id
  WHERE td.task_id = p_task_id
    AND td.is_mandatory = TRUE
    AND dep.status <> 'Completed';

  IF v_blocking_count > 0 THEN
    IF v_actor.role_id NOT IN ('super_admin', 'admin', 'manager') OR NULLIF(TRIM(COALESCE(p_override_reason, '')), '') IS NULL THEN
      RAISE EXCEPTION 'CONFLICT:Mandatory task dependencies remain incomplete.';
    END IF;
  END IF;

  UPDATE public.tasks
  SET status = 'Completed', completion_date = NOW(), updated_at = NOW()
  WHERE id = p_task_id
  RETURNING * INTO v_task;

  INSERT INTO public.task_activity_logs (task_id, actor_id, action, details)
  VALUES (
    p_task_id,
    p_actor_id,
    'Completed',
    CASE WHEN v_blocking_count > 0 THEN 'Manager override: ' || p_override_reason ELSE 'Task marked completed' END
  );

  RETURN v_task;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_task_atomic(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_task_atomic(UUID, UUID, TEXT) TO service_role;

-- 12. RLS Policies
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visit_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tasks_select_policy ON public.tasks;
CREATE POLICY tasks_select_policy ON public.tasks FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR created_by = public.current_employee_id()
    OR EXISTS (
      SELECT 1 FROM public.task_assignees ta
      WHERE ta.task_id = tasks.id AND ta.employee_id = public.current_employee_id()
    )
  );

DROP POLICY IF EXISTS checkpoints_select_policy ON public.task_checkpoints;
CREATE POLICY checkpoints_select_policy ON public.task_checkpoints FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR employee_id = public.current_employee_id()
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS time_slots_select_policy ON public.time_slots;
CREATE POLICY time_slots_select_policy ON public.time_slots FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR employee_id = public.current_employee_id()
    OR public.is_manager_of(employee_id)
  );

DROP POLICY IF EXISTS site_visits_select_policy ON public.site_visits;
CREATE POLICY site_visits_select_policy ON public.site_visits FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR assigned_employee_id = public.current_employee_id()
    OR public.is_manager_of(assigned_employee_id)
  );
