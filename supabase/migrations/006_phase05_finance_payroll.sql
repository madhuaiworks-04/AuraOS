-- ============================================================================
-- AuraOS Phase 05: Finance, Invoicing, Expenses, Payroll & Profitability
-- Default Currency: INR (₹) | Monetary Precision: NUMERIC(14,2)
-- ============================================================================

-- 1. Expense Categories
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT
);

INSERT INTO public.expense_categories (id, name) VALUES
  ('salaries', 'Salaries'),
  ('freelancer_payments', 'Freelancer Payments'),
  ('software_subscriptions', 'Software Subscriptions'),
  ('hosting_domains', 'Hosting and Domains'),
  ('api_usage', 'API Usage'),
  ('marketing', 'Marketing'),
  ('advertising', 'Advertising'),
  ('equipment', 'Equipment'),
  ('travel', 'Travel'),
  ('office_expenses', 'Office Expenses'),
  ('client_project_expenses', 'Client Project Expenses'),
  ('miscellaneous', 'Miscellaneous')
ON CONFLICT (id) DO NOTHING;

-- 2. Invoices & Line Items
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  client_gstin TEXT,
  place_of_supply TEXT,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  balance_due NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (balance_due >= 0),
  payment_terms TEXT DEFAULT 'Net 15',
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Sent', 'Partially Paid', 'Paid', 'Due Soon', 'Overdue', 'Disputed', 'Cancelled')),
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (due_date >= invoice_date)
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  hsn_sac_code TEXT,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(14,2) NOT NULL CHECK (unit_price >= 0),
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18.00 CHECK (gst_rate >= 0 AND gst_rate <= 100),
  line_subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_tax NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- 3. Client Payments (Unique transaction reference prevents duplicate recording)
CREATE TABLE IF NOT EXISTS public.client_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  amount_received NUMERIC(14,2) NOT NULL CHECK (amount_received > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT NOT NULL,
  transaction_reference TEXT NOT NULL UNIQUE,
  payment_proof_ref TEXT,
  recorded_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  notes TEXT,
  is_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Payment Reminders & Logs
CREATE TABLE IF NOT EXISTS public.payment_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  schedule_stage TEXT NOT NULL,
  scheduled_date DATE NOT NULL,
  channel TEXT NOT NULL DEFAULT 'In-App' CHECK (channel IN ('In-App', 'Email', 'WhatsApp')),
  delivery_status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (delivery_status IN ('Scheduled', 'Queued', 'Sent', 'Provider Not Configured', 'Snoozed', 'Resolved')),
  follow_up_owner_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  conversation_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (invoice_id, schedule_stage, scheduled_date)
);

CREATE TABLE IF NOT EXISTS public.payment_reminder_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id UUID NOT NULL REFERENCES public.payment_reminders(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Recurring Expenses & Business Expenses
CREATE TABLE IF NOT EXISTS public.recurring_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_name TEXT NOT NULL,
  vendor TEXT NOT NULL,
  category_id TEXT REFERENCES public.expense_categories(id),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('Monthly', 'Quarterly', 'Annual')),
  start_date DATE NOT NULL,
  end_date DATE,
  next_due_date DATE NOT NULL,
  auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
  owner_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  reminder_days_before INTEGER NOT NULL DEFAULT 7,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.business_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES public.expense_categories(id),
  vendor TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  expense_date DATE NOT NULL,
  payment_date DATE,
  payment_method TEXT,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  receipt_ref TEXT,
  recurring_expense_id UUID REFERENCES public.recurring_expenses(id) ON DELETE SET NULL,
  submitted_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Submitted', 'Approved', 'Rejected', 'Paid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Salary Agreements, Payroll Runs, Payroll Items & Salary Payments
CREATE TABLE IF NOT EXISTS public.salary_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  salary_type TEXT NOT NULL CHECK (salary_type IN ('Monthly', 'Daily', 'Hourly', 'Project-Based', 'Freelance')),
  base_salary NUMERIC(14,2) NOT NULL CHECK (base_salary >= 0),
  effective_date DATE NOT NULL,
  payment_frequency TEXT NOT NULL DEFAULT 'Monthly',
  approved_allowances NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (approved_allowances >= 0),
  authorized_deductions NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (authorized_deductions >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_code TEXT NOT NULL UNIQUE,
  month_label TEXT NOT NULL UNIQUE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Calculated', 'Pending Approval', 'Approved', 'Partially Paid', 'Paid', 'Cancelled')),
  total_net_payable NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_paid NUMERIC(14,2) NOT NULL DEFAULT 0,
  approved_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payroll_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  base_salary NUMERIC(14,2) NOT NULL DEFAULT 0,
  eligible_paid_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  leave_adjustments NUMERIC(14,2) NOT NULL DEFAULT 0,
  overtime_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  bonus_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  allowances_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  authorized_deductions NUMERIC(14,2) NOT NULL DEFAULT 0,
  advance_recovery NUMERIC(14,2) NOT NULL DEFAULT 0,
  reimbursements_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  net_payable NUMERIC(14,2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Partially Paid', 'Paid', 'Cancelled')),
  UNIQUE (payroll_run_id, employee_id)
);

CREATE TABLE IF NOT EXISTS public.salary_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_item_id UUID NOT NULL REFERENCES public.payroll_items(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT NOT NULL,
  transaction_reference TEXT NOT NULL UNIQUE,
  recorded_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Freelancer Contracts & Payments
CREATE TABLE IF NOT EXISTS public.freelancer_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_code TEXT NOT NULL UNIQUE,
  freelancer_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  payment_model TEXT NOT NULL CHECK (payment_model IN ('Project-Based', 'Milestone-Based', 'Hourly', 'Contract-Based')),
  agreed_amount NUMERIC(14,2) NOT NULL CHECK (agreed_amount >= 0),
  amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Partially Paid', 'Paid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.freelancer_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.freelancer_contracts(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  transaction_reference TEXT NOT NULL UNIQUE,
  approved_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Advances, Repayments, Reimbursements & Bonuses
CREATE TABLE IF NOT EXISTS public.employee_advances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  requested_amount NUMERIC(14,2) NOT NULL CHECK (requested_amount > 0),
  approved_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (approved_amount >= 0),
  outstanding_balance NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (outstanding_balance >= 0),
  purpose TEXT NOT NULL,
  recovery_per_month NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (recovery_per_month >= 0),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Settled')),
  approved_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.advance_repayments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advance_id UUID NOT NULL REFERENCES public.employee_advances(id) ON DELETE CASCADE,
  payroll_item_id UUID REFERENCES public.payroll_items(id) ON DELETE SET NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  repayment_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS public.reimbursements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  receipt_ref TEXT,
  submission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
  payment_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'Paid')),
  approved_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bonuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  bonus_type TEXT NOT NULL CHECK (bonus_type IN ('Performance', 'Project Completion', 'Special Incentive', 'Referral', 'Discretionary')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
  payment_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'Paid')),
  approved_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  approval_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Finance Audit Logs (Immutable)
CREATE TABLE IF NOT EXISTS public.finance_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Indexes
CREATE INDEX IF NOT EXISTS idx_invoices_client_status ON public.invoices (client_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON public.invoices (due_date);
CREATE INDEX IF NOT EXISTS idx_client_payments_invoice ON public.client_payments (invoice_id);
CREATE INDEX IF NOT EXISTS idx_expenses_project_cat ON public.business_expenses (project_id, category_id, status);
CREATE INDEX IF NOT EXISTS idx_payroll_items_emp ON public.payroll_items (employee_id);
CREATE INDEX IF NOT EXISTS idx_finance_audit_entity ON public.finance_audit_logs (entity_type, entity_id);

-- 11. Atomic RPC: Record Client Payment & Update Invoice Balance
CREATE OR REPLACE FUNCTION public.record_client_payment_atomic(
  p_invoice_id UUID,
  p_amount NUMERIC(14,2),
  p_payment_date DATE,
  p_payment_method TEXT,
  p_transaction_ref TEXT,
  p_actor_id UUID,
  p_notes TEXT DEFAULT ''
)
RETURNS public.client_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inv public.invoices%ROWTYPE;
  v_pay public.client_payments%ROWTYPE;
  v_new_paid NUMERIC(14,2);
  v_new_bal NUMERIC(14,2);
  v_new_status TEXT;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'BAD_REQUEST:Payment amount must be greater than zero.';
  END IF;

  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND:Invoice not found.';
  END IF;
  IF v_inv.status = 'Cancelled' THEN
    RAISE EXCEPTION 'CONFLICT:Cannot record payment against a cancelled invoice.';
  END IF;
  IF p_amount > v_inv.balance_due THEN
    RAISE EXCEPTION 'BAD_REQUEST:Payment amount exceeds invoice balance due.';
  END IF;

  INSERT INTO public.client_payments (
    client_id, invoice_id, amount_received, payment_date,
    payment_method, transaction_reference, recorded_by, notes
  ) VALUES (
    v_inv.client_id, p_invoice_id, p_amount, p_payment_date,
    p_payment_method, p_transaction_ref, p_actor_id, p_notes
  ) RETURNING * INTO v_pay;

  v_new_paid := v_inv.amount_paid + p_amount;
  v_new_bal := GREATEST(0, v_inv.total_amount - v_new_paid);
  v_new_status := CASE WHEN v_new_bal = 0 THEN 'Paid' ELSE 'Partially Paid' END;

  UPDATE public.invoices
  SET amount_paid = v_new_paid, balance_due = v_new_bal, status = v_new_status, updated_at = NOW()
  WHERE id = p_invoice_id;

  INSERT INTO public.finance_audit_logs (entity_type, entity_id, actor_id, action, details)
  VALUES ('invoice', p_invoice_id, p_actor_id, 'Payment Recorded', jsonb_build_object('amount', p_amount, 'ref', p_transaction_ref));

  RETURN v_pay;
END;
$$;

REVOKE ALL ON FUNCTION public.record_client_payment_atomic(UUID, NUMERIC, DATE, TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_client_payment_atomic(UUID, NUMERIC, DATE, TEXT, TEXT, UUID, TEXT) TO service_role;

-- 12. RLS Policies (Strict Payroll & Finance Isolation)
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.freelancer_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.freelancer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reimbursements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bonuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS invoices_admin_only ON public.invoices;
CREATE POLICY invoices_admin_only ON public.invoices FOR ALL TO authenticated
  USING (public.is_admin_role()) WITH CHECK (public.is_admin_role());

DROP POLICY IF EXISTS payroll_items_self_or_admin ON public.payroll_items;
CREATE POLICY payroll_items_self_or_admin ON public.payroll_items FOR SELECT TO authenticated
  USING (public.is_admin_role() OR employee_id = public.current_employee_id());

DROP POLICY IF EXISTS salary_agreements_self_or_admin ON public.salary_agreements;
CREATE POLICY salary_agreements_self_or_admin ON public.salary_agreements FOR SELECT TO authenticated
  USING (public.is_admin_role() OR employee_id = public.current_employee_id());

DROP POLICY IF EXISTS advances_self_or_admin ON public.employee_advances;
CREATE POLICY advances_self_or_admin ON public.employee_advances FOR SELECT TO authenticated
  USING (public.is_admin_role() OR employee_id = public.current_employee_id());

DROP POLICY IF EXISTS reimbursements_self_or_admin ON public.reimbursements;
CREATE POLICY reimbursements_self_or_admin ON public.reimbursements FOR SELECT TO authenticated
  USING (public.is_admin_role() OR employee_id = public.current_employee_id());

DROP POLICY IF EXISTS bonuses_self_or_admin ON public.bonuses;
CREATE POLICY bonuses_self_or_admin ON public.bonuses FOR SELECT TO authenticated
  USING (public.is_admin_role() OR employee_id = public.current_employee_id());
