-- ============================================================================
-- AuraOS Phase 08: Financial Intelligence & AI Cost Optimizer
-- Reuses Phase 05 invoices, client_payments, business_expenses, payroll_runs,
-- freelancer_contracts & recurring_expenses without duplication.
-- ============================================================================

-- 1. Financial Budgets & Allocations
CREATE TABLE IF NOT EXISTS public.financial_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  budget_name TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  category TEXT NOT NULL,
  department_id TEXT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  allocated_amount_inr NUMERIC(14,2) NOT NULL CHECK (allocated_amount_inr >= 0),
  notes TEXT,
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (period_end >= period_start)
);

CREATE TABLE IF NOT EXISTS public.budget_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id UUID NOT NULL REFERENCES public.financial_budgets(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  allocated_amount_inr NUMERIC(14,2) NOT NULL CHECK (allocated_amount_inr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Cost Allocations (prevents duplicate allocation of the same cost source)
CREATE TABLE IF NOT EXISTS public.cost_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  allocation_dedupe_key TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('employee_allocation', 'freelancer', 'marketing_production', 'direct_expense')),
  source_record_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('client', 'project')),
  target_id UUID NOT NULL,
  amount_inr NUMERIC(14,2) NOT NULL CHECK (amount_inr >= 0),
  is_estimated BOOLEAN NOT NULL DEFAULT false,
  methodology TEXT NOT NULL,
  period_label TEXT NOT NULL,
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, allocation_dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_cost_allocations_target
  ON public.cost_allocations(target_type, target_id);

-- 3. AI Cost Optimization Recommendations
CREATE TABLE IF NOT EXISTS public.cost_optimization_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  recommendation_code TEXT NOT NULL UNIQUE,
  rule_key TEXT NOT NULL,
  title TEXT NOT NULL,
  explanation TEXT NOT NULL,
  supporting_records JSONB NOT NULL DEFAULT '[]'::jsonb,
  estimated_savings_inr NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (estimated_savings_inr >= 0),
  calculation_methodology TEXT NOT NULL,
  confidence_level TEXT NOT NULL CHECK (confidence_level IN ('Low', 'Medium', 'High')),
  priority TEXT NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Under Review', 'Accepted', 'Rejected', 'Implemented')),
  reviewed_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  reviewed_by_name TEXT,
  review_notes TEXT,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, rule_key)
);

CREATE INDEX IF NOT EXISTS idx_cost_opt_status_priority
  ON public.cost_optimization_recommendations(status, priority);

-- 4. Financial Forecast Scenarios & Entries (always labelled as estimates)
CREATE TABLE IF NOT EXISTS public.financial_forecast_scenarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  scenario_type TEXT NOT NULL CHECK (scenario_type IN ('Conservative', 'Expected', 'Optimistic')),
  horizon_months INTEGER NOT NULL DEFAULT 3 CHECK (horizon_months BETWEEN 1 AND 24),
  assumptions TEXT NOT NULL,
  is_estimate BOOLEAN NOT NULL DEFAULT true CHECK (is_estimate = true),
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.financial_forecast_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id UUID NOT NULL REFERENCES public.financial_forecast_scenarios(id) ON DELETE CASCADE,
  month_label TEXT NOT NULL,
  projected_inflow_inr NUMERIC(14,2) NOT NULL,
  projected_outflow_inr NUMERIC(14,2) NOT NULL,
  projected_operating_profit_inr NUMERIC(14,2) NOT NULL,
  is_estimate BOOLEAN NOT NULL DEFAULT true CHECK (is_estimate = true)
);

-- 5. Analysis Runs & Immutable Financial Audit Events
CREATE TABLE IF NOT EXISTS public.financial_analysis_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL DEFAULT 'aura-built',
  run_type TEXT NOT NULL,
  triggered_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  triggered_by_name TEXT NOT NULL,
  period_start DATE,
  period_end DATE,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.financial_audit_events (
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
ALTER TABLE public.financial_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_optimization_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_forecast_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_forecast_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_analysis_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_audit_events ENABLE ROW LEVEL SECURITY;

-- Admin / Super Admin full access; Managers/Team Leads limited to budgets/projects
DROP POLICY IF EXISTS fin_budgets_mgr_select ON public.financial_budgets;
CREATE POLICY fin_budgets_mgr_select ON public.financial_budgets
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin', 'manager', 'team_lead')
    )
  );

DROP POLICY IF EXISTS fin_budgets_admin_write ON public.financial_budgets;
CREATE POLICY fin_budgets_admin_write ON public.financial_budgets
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin')
    )
  );

DROP POLICY IF EXISTS cost_allocations_admin_all ON public.cost_allocations;
CREATE POLICY cost_allocations_admin_all ON public.cost_allocations
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin')
    )
  );

DROP POLICY IF EXISTS cost_opt_admin_all ON public.cost_optimization_recommendations;
CREATE POLICY cost_opt_admin_all ON public.cost_optimization_recommendations
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin')
    )
  );

DROP POLICY IF EXISTS forecast_scenarios_admin_all ON public.financial_forecast_scenarios;
CREATE POLICY forecast_scenarios_admin_all ON public.financial_forecast_scenarios
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin')
    )
  );

DROP POLICY IF EXISTS fin_audit_admin_select ON public.financial_audit_events;
CREATE POLICY fin_audit_admin_select ON public.financial_audit_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.auth_user_id = auth.uid()
      AND e.role_id IN ('super_admin', 'admin')
    )
  );
