-- ============================================================================
-- AuraOS Phase 02 Critical Security Remediation: Atomic PostgreSQL RPCs
-- ============================================================================

-- 1. Atomic Attendance Correction Review
CREATE OR REPLACE FUNCTION public.review_attendance_correction(
  p_correction_id UUID,
  p_actor_id UUID,
  p_decision TEXT,
  p_review_comment TEXT DEFAULT ''
)
RETURNS public.attendance_corrections
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.employees%ROWTYPE;
  v_target public.employees%ROWTYPE;
  v_corr public.attendance_corrections%ROWTYPE;
  v_att public.attendance_records%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF p_decision NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'BAD_REQUEST:Invalid decision value.';
  END IF;

  SELECT * INTO v_actor FROM public.employees WHERE id = p_actor_id;
  IF NOT FOUND OR v_actor.account_status <> 'Active' OR v_actor.employment_status = 'Archived' THEN
    RAISE EXCEPTION 'FORBIDDEN:Unauthorized actor.';
  END IF;

  SELECT * INTO v_corr
  FROM public.attendance_corrections
  WHERE id = p_correction_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND:Correction request not found.';
  END IF;

  IF v_corr.employee_id = p_actor_id THEN
    RAISE EXCEPTION 'FORBIDDEN:Self-approval of attendance corrections is not permitted.';
  END IF;

  SELECT * INTO v_target FROM public.employees WHERE id = v_corr.employee_id;
  IF v_actor.role_id NOT IN ('super_admin', 'admin') THEN
    IF NOT (v_actor.role_id = 'manager' AND v_target.manager_id = p_actor_id) THEN
      RAISE EXCEPTION 'FORBIDDEN:Managers can only review corrections for their assigned team.';
    END IF;
  END IF;

  IF v_corr.status <> 'Pending' THEN
    RAISE EXCEPTION 'CONFLICT:Correction request has already been reviewed.';
  END IF;

  UPDATE public.attendance_corrections
  SET
    status = p_decision,
    reviewed_by = p_actor_id,
    review_comment = COALESCE(p_review_comment, ''),
    reviewed_at = v_now
  WHERE id = p_correction_id
  RETURNING * INTO v_corr;

  IF p_decision = 'Approved' THEN
    SELECT * INTO v_att
    FROM public.attendance_records
    WHERE employee_id = v_corr.employee_id
      AND attendance_date = v_corr.attendance_date
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.attendance_records
      SET
        check_in_at = COALESCE(v_corr.requested_check_in, check_in_at),
        check_out_at = COALESCE(v_corr.requested_check_out, check_out_at),
        status = v_corr.requested_status,
        updated_at = v_now
      WHERE id = v_att.id;
    ELSE
      INSERT INTO public.attendance_records (
        employee_id, attendance_date, check_in_at, check_out_at, status
      ) VALUES (
        v_corr.employee_id, v_corr.attendance_date, v_corr.requested_check_in, v_corr.requested_check_out, v_corr.requested_status
      );
    END IF;
  END IF;

  INSERT INTO public.attendance_audit_logs (
    attendance_id, employee_id, actor_id, action, new_state, comment
  ) VALUES (
    v_corr.attendance_id,
    v_corr.employee_id,
    p_actor_id,
    'Correction ' || p_decision,
    jsonb_build_object('status', CASE WHEN p_decision = 'Approved' THEN v_corr.requested_status ELSE 'Unchanged' END),
    COALESCE(NULLIF(p_review_comment, ''), v_corr.reason)
  );

  RETURN v_corr;
END;
$$;

REVOKE ALL ON FUNCTION public.review_attendance_correction(UUID, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_attendance_correction(UUID, UUID, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.review_attendance_correction(UUID, UUID, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.review_attendance_correction(UUID, UUID, TEXT, TEXT) TO service_role;

-- 2. Atomic Leave Request Review & Balance Deduction
CREATE OR REPLACE FUNCTION public.review_leave_request(
  p_leave_id UUID,
  p_actor_id UUID,
  p_decision TEXT,
  p_review_comment TEXT DEFAULT ''
)
RETURNS public.leave_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.employees%ROWTYPE;
  v_emp public.employees%ROWTYPE;
  v_leave public.leave_requests%ROWTYPE;
BEGIN
  IF p_decision NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'BAD_REQUEST:Invalid decision value.';
  END IF;

  SELECT * INTO v_actor FROM public.employees WHERE id = p_actor_id;
  IF NOT FOUND OR v_actor.account_status <> 'Active' OR v_actor.employment_status = 'Archived' THEN
    RAISE EXCEPTION 'FORBIDDEN:Unauthorized actor.';
  END IF;

  SELECT * INTO v_leave
  FROM public.leave_requests
  WHERE id = p_leave_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND:Leave request not found.';
  END IF;

  IF v_leave.employee_id = p_actor_id THEN
    RAISE EXCEPTION 'FORBIDDEN:Self-approval of leave requests is not permitted.';
  END IF;

  SELECT * INTO v_emp
  FROM public.employees
  WHERE id = v_leave.employee_id
  FOR UPDATE;

  IF v_actor.role_id NOT IN ('super_admin', 'admin') THEN
    IF NOT (v_actor.role_id = 'manager' AND v_emp.manager_id = p_actor_id) THEN
      RAISE EXCEPTION 'FORBIDDEN:Managers can only review leave requests for their assigned team.';
    END IF;
  END IF;

  IF v_leave.status <> 'Pending' THEN
    RAISE EXCEPTION 'CONFLICT:Leave request has already been reviewed.';
  END IF;

  IF p_decision = 'Approved' AND v_leave.leave_type <> 'Unpaid' THEN
    IF v_leave.days > v_emp.leave_balance_days THEN
      RAISE EXCEPTION 'BAD_REQUEST:Insufficient leave balance to approve this request.';
    END IF;

    UPDATE public.employees
    SET
      leave_balance_days = GREATEST(0, leave_balance_days - v_leave.days),
      updated_at = NOW()
    WHERE id = v_emp.id;
  END IF;

  UPDATE public.leave_requests
  SET
    status = p_decision,
    reviewed_by = p_actor_id,
    review_comment = COALESCE(p_review_comment, '')
  WHERE id = p_leave_id
  RETURNING * INTO v_leave;

  RETURN v_leave;
END;
$$;

REVOKE ALL ON FUNCTION public.review_leave_request(UUID, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_leave_request(UUID, UUID, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.review_leave_request(UUID, UUID, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.review_leave_request(UUID, UUID, TEXT, TEXT) TO service_role;
