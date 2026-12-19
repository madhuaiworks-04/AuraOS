-- ============================================================================
-- AuraOS Phase 03: CRM, Clients, Leads, Projects, Milestones, Deliverables,
-- Meetings & Client Approval System
-- ============================================================================

-- 1. Clients
CREATE TABLE IF NOT EXISTS public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_code TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  whatsapp TEXT,
  business_category TEXT NOT NULL,
  website TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  gstin TEXT,
  client_source TEXT,
  assigned_account_manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Potential', 'Onboarding', 'Inactive', 'Archived')),
  notes TEXT,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Leads & Lead Activities
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_code TEXT NOT NULL UNIQUE,
  contact_name TEXT NOT NULL,
  business_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  service_interested TEXT NOT NULL,
  lead_source TEXT,
  estimated_deal_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (estimated_deal_value >= 0),
  assigned_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  expected_closing_date DATE,
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost')),
  notes TEXT,
  next_follow_up_date DATE,
  converted_client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  converted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lead_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  activity_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Projects & Project Members
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  description TEXT,
  category TEXT NOT NULL,
  project_manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  start_date DATE NOT NULL,
  deadline DATE NOT NULL,
  estimated_budget NUMERIC(12,2) DEFAULT 0 CHECK (estimated_budget >= 0),
  agreed_value NUMERIC(12,2) DEFAULT 0 CHECK (agreed_value >= 0),
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status TEXT NOT NULL DEFAULT 'Planning' CHECK (status IN ('Planning', 'Not Started', 'In Progress', 'On Hold', 'Review', 'Completed', 'Cancelled', 'Archived')),
  notes TEXT,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (deadline >= start_date)
);

CREATE TABLE IF NOT EXISTS public.project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  responsibility TEXT NOT NULL DEFAULT 'Contributor',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, employee_id)
);

-- 4. Milestones & Deliverables
CREATE TABLE IF NOT EXISTS public.project_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  start_date DATE,
  due_date DATE NOT NULL,
  owner_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Completed', 'On Hold', 'Overdue')),
  completion_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.project_deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  assigned_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  due_date DATE NOT NULL,
  current_version INTEGER NOT NULL DEFAULT 1,
  attachment_ref TEXT,
  review_status TEXT NOT NULL DEFAULT 'Not Started' CHECK (review_status IN ('Not Started', 'In Progress', 'Internal Review', 'Client Review', 'Approved', 'Revision Required', 'Delivered')),
  approval_status TEXT NOT NULL DEFAULT 'Draft' CHECK (approval_status IN ('Draft', 'Submitted', 'Pending', 'Approved', 'Revision Requested', 'Rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.deliverable_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deliverable_id UUID NOT NULL REFERENCES public.project_deliverables(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  attachment_ref TEXT,
  notes TEXT,
  submitted_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  is_approved_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (deliverable_id, version_number)
);

-- 5. Meetings & Participants
CREATE TABLE IF NOT EXISTS public.meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  meeting_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  meeting_type TEXT NOT NULL CHECK (meeting_type IN ('Client Meeting', 'Internal Meeting', 'Project Review', 'Sales Meeting', 'Strategy Meeting')),
  location_or_link TEXT,
  organizer_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  agenda TEXT,
  notes TEXT,
  decisions TEXT,
  status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Completed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.meeting_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
  external_name TEXT,
  UNIQUE (meeting_id, employee_id)
);

-- 6. Client Approvals & History
CREATE TABLE IF NOT EXISTS public.client_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  deliverable_id UUID REFERENCES public.project_deliverables(id) ON DELETE SET NULL,
  milestone_id UUID REFERENCES public.project_milestones(id) ON DELETE SET NULL,
  approval_type TEXT NOT NULL CHECK (approval_type IN ('Design Approval', 'Content Approval', 'Deliverable Approval', 'Project Milestone Approval', 'Proposal Approval')),
  title TEXT NOT NULL,
  submitted_version INTEGER NOT NULL DEFAULT 1,
  submitted_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Draft', 'Submitted', 'Pending', 'Approved', 'Revision Requested', 'Rejected')),
  client_comments TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.client_approval_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_id UUID NOT NULL REFERENCES public.client_approvals(id) ON DELETE CASCADE,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  comments TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_clients_manager ON public.clients (assigned_account_manager_id, status);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_status ON public.leads (assigned_employee_id, status);
CREATE INDEX IF NOT EXISTS idx_projects_client_status ON public.projects (client_id, status);
CREATE INDEX IF NOT EXISTS idx_project_members_emp ON public.project_members (employee_id);
CREATE INDEX IF NOT EXISTS idx_milestones_project ON public.project_milestones (project_id, due_date);
CREATE INDEX IF NOT EXISTS idx_deliverables_project ON public.project_deliverables (project_id, review_status);
CREATE INDEX IF NOT EXISTS idx_meetings_date ON public.meetings (meeting_date, client_id);
CREATE INDEX IF NOT EXISTS idx_approvals_client_status ON public.client_approvals (client_id, status);

-- 8. Atomic RPCs: Lead Conversion & Client Approval Review
CREATE OR REPLACE FUNCTION public.convert_lead_to_client(
  p_lead_id UUID,
  p_actor_id UUID
)
RETURNS public.clients
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_client public.clients%ROWTYPE;
  v_count INTEGER;
BEGIN
  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND:Lead not found.';
  END IF;
  IF v_lead.converted_client_id IS NOT NULL THEN
    RAISE EXCEPTION 'CONFLICT:Lead has already been converted to a client.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.clients WHERE LOWER(email) = LOWER(v_lead.email)) THEN
    RAISE EXCEPTION 'CONFLICT:A client with this email already exists.';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.clients;
  INSERT INTO public.clients (
    client_code, company_name, contact_person, email, phone,
    business_category, client_source, assigned_account_manager_id, status, notes
  ) VALUES (
    'CL-' || LPAD((v_count + 1)::TEXT, 3, '0'),
    v_lead.business_name,
    v_lead.contact_name,
    LOWER(v_lead.email),
    v_lead.phone,
    v_lead.service_interested,
    v_lead.lead_source,
    v_lead.assigned_employee_id,
    'Active',
    v_lead.notes
  ) RETURNING * INTO v_client;

  UPDATE public.leads
  SET status = 'Won', converted_client_id = v_client.id, converted_at = NOW(), updated_at = NOW()
  WHERE id = p_lead_id;

  INSERT INTO public.lead_activities (lead_id, actor_id, activity_type, summary)
  VALUES (p_lead_id, p_actor_id, 'Converted', 'Converted lead to client ' || v_client.client_code);

  RETURN v_client;
END;
$$;

REVOKE ALL ON FUNCTION public.convert_lead_to_client(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.convert_lead_to_client(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.review_client_approval(
  p_approval_id UUID,
  p_actor_name TEXT,
  p_decision TEXT,
  p_comments TEXT DEFAULT ''
)
RETURNS public.client_approvals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_app public.client_approvals%ROWTYPE;
BEGIN
  IF p_decision NOT IN ('Approved', 'Revision Requested', 'Rejected') THEN
    RAISE EXCEPTION 'BAD_REQUEST:Invalid approval decision.';
  END IF;

  SELECT * INTO v_app FROM public.client_approvals WHERE id = p_approval_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND:Approval record not found.';
  END IF;

  UPDATE public.client_approvals
  SET status = p_decision, reviewed_by = p_actor_name, reviewed_at = NOW(),
      client_comments = COALESCE(p_comments, ''), updated_at = NOW()
  WHERE id = p_approval_id
  RETURNING * INTO v_app;

  IF v_app.deliverable_id IS NOT NULL THEN
    UPDATE public.project_deliverables
    SET
      approval_status = p_decision,
      review_status = CASE
        WHEN p_decision = 'Approved' THEN 'Approved'
        WHEN p_decision = 'Revision Requested' THEN 'Revision Required'
        ELSE review_status
      END,
      updated_at = NOW()
    WHERE id = v_app.deliverable_id;

    IF p_decision = 'Approved' THEN
      UPDATE public.deliverable_versions
      SET is_approved_snapshot = TRUE
      WHERE deliverable_id = v_app.deliverable_id AND version_number = v_app.submitted_version;
    END IF;
  END IF;

  IF v_app.milestone_id IS NOT NULL AND p_decision = 'Approved' THEN
    UPDATE public.project_milestones
    SET status = 'Completed', completion_date = CURRENT_DATE, updated_at = NOW()
    WHERE id = v_app.milestone_id;
  END IF;

  INSERT INTO public.client_approval_history (approval_id, actor_name, action, comments)
  VALUES (p_approval_id, p_actor_name, p_decision, p_comments);

  RETURN v_app;
END;
$$;

REVOKE ALL ON FUNCTION public.review_client_approval(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_client_approval(UUID, TEXT, TEXT, TEXT) TO service_role;

-- 9. Enable RLS & Explicit Policies
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliverable_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_approval_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clients_select_policy ON public.clients;
CREATE POLICY clients_select_policy ON public.clients FOR SELECT TO authenticated
  USING (public.is_admin_role() OR assigned_account_manager_id = public.current_employee_id());

DROP POLICY IF EXISTS leads_select_policy ON public.leads;
CREATE POLICY leads_select_policy ON public.leads FOR SELECT TO authenticated
  USING (public.is_admin_role() OR assigned_employee_id = public.current_employee_id());

DROP POLICY IF EXISTS projects_select_policy ON public.projects;
CREATE POLICY projects_select_policy ON public.projects FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR project_manager_id = public.current_employee_id()
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = projects.id AND pm.employee_id = public.current_employee_id()
    )
  );

DROP POLICY IF EXISTS milestones_select_policy ON public.project_milestones;
CREATE POLICY milestones_select_policy ON public.project_milestones FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR owner_id = public.current_employee_id()
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = project_milestones.project_id AND pm.employee_id = public.current_employee_id()
    )
  );

DROP POLICY IF EXISTS deliverables_select_policy ON public.project_deliverables;
CREATE POLICY deliverables_select_policy ON public.project_deliverables FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR assigned_employee_id = public.current_employee_id()
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = project_deliverables.project_id AND pm.employee_id = public.current_employee_id()
    )
  );

DROP POLICY IF EXISTS meetings_select_policy ON public.meetings;
CREATE POLICY meetings_select_policy ON public.meetings FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR organizer_id = public.current_employee_id()
    OR EXISTS (
      SELECT 1 FROM public.meeting_participants mp
      WHERE mp.meeting_id = meetings.id AND mp.employee_id = public.current_employee_id()
    )
  );

DROP POLICY IF EXISTS approvals_select_policy ON public.client_approvals;
CREATE POLICY approvals_select_policy ON public.client_approvals FOR SELECT TO authenticated
  USING (
    public.is_admin_role()
    OR submitted_by = public.current_employee_id()
    OR EXISTS (
      SELECT 1 FROM public.project_members pm
      WHERE pm.project_id = client_approvals.project_id AND pm.employee_id = public.current_employee_id()
    )
  );
