import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/client';
import { EmployeeProfile } from '@/types/aura';
import {
  PayrollItemRecord,
  PayrollRunRecord,
  SalaryAgreementRecord,
} from '@/types/phase05';
import {
  assertPersistenceReady,
  listAttendanceBundleRepo,
  listEmployeesRepo,
} from './workforce-repo';
import { readFinanceDb, writeFinanceDb } from './finance-store';
import {
  listAdvancesRepo,
  listBonusesRepo,
  listReimbursementsRepo,
  roundMoney,
  withFinanceDevLock,
} from './finance-repo';

async function writePayrollAuditLog(
  entityType: string,
  entityId: string,
  actorId: string | null,
  action: string,
  details?: Record<string, unknown>
) {
  const admin = getSupabaseAdminClient();
  if (!admin) return;
  await admin.from('finance_audit_logs').insert({
    entity_type: entityType,
    entity_id: entityId,
    actor_id: actorId,
    action,
    details: details ?? null,
  });
}

export async function listSalaryAgreementsRepo(): Promise<SalaryAgreementRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data, error }, emps] = await Promise.all([
      admin.from('salary_agreements').select('*').order('created_at', { ascending: false }),
      listEmployeesRepo(),
    ]);
    if (error) throw new Error('Failed to load salary agreements from database.');
    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    return (data ?? []).map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      employeeName: empMap.get(r.employee_id) ?? 'Employee',
      salaryType: r.salary_type,
      baseSalary: Number(r.base_salary),
      effectiveDate: r.effective_date,
      paymentFrequency: r.payment_frequency,
      approvedAllowances: Number(r.approved_allowances),
      authorizedDeductions: Number(r.authorized_deductions),
      isActive: Boolean(r.is_active),
    }));
  }
  return readFinanceDb().salaryAgreements;
}

export async function listPayrollRunsRepo(): Promise<PayrollRunRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data: runs, error: runErr }, { data: items, error: itemErr }, emps] =
      await Promise.all([
        admin.from('payroll_runs').select('*').order('created_at', { ascending: false }),
        admin.from('payroll_items').select('*'),
        listEmployeesRepo(),
      ]);
    if (runErr || itemErr) throw new Error('Failed to load payroll runs from database.');

    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    const itemsByRun = new Map<string, PayrollItemRecord[]>();

    for (const it of items ?? []) {
      const mapped: PayrollItemRecord = {
        id: it.id,
        payrollRunId: it.payroll_run_id,
        employeeId: it.employee_id,
        employeeName: empMap.get(it.employee_id) ?? 'Employee',
        baseSalary: Number(it.base_salary),
        eligiblePaidDays: Number(it.eligible_paid_days),
        leaveAdjustments: Number(it.leave_adjustments),
        overtimeAmount: Number(it.overtime_amount),
        bonusAmount: Number(it.bonus_amount),
        allowancesAmount: Number(it.allowances_amount),
        authorizedDeductions: Number(it.authorized_deductions),
        advanceRecovery: Number(it.advance_recovery),
        reimbursementsAmount: Number(it.reimbursements_amount),
        netPayable: Number(it.net_payable),
        amountPaid: Number(it.amount_paid),
        paymentStatus: it.payment_status,
      };
      const arr = itemsByRun.get(it.payroll_run_id) ?? [];
      arr.push(mapped);
      itemsByRun.set(it.payroll_run_id, arr);
    }

    return (runs ?? []).map((r) => ({
      id: r.id,
      runCode: r.run_code,
      monthLabel: r.month_label,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      status: r.status,
      totalNetPayable: Number(r.total_net_payable),
      totalPaid: Number(r.total_paid),
      approvedByName: r.approved_by ? empMap.get(r.approved_by) ?? null : null,
      approvedAt: r.approved_at ?? null,
      items: itemsByRun.get(r.id) ?? [],
      createdAt: r.created_at,
    }));
  }
  return readFinanceDb().payrollRuns;
}

export async function createPayrollRunRepo(
  monthLabel: string,
  periodStart: string,
  periodEnd: string
): Promise<PayrollRunRecord> {
  assertPersistenceReady();
  const cleanLabel = monthLabel.trim();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: existing } = await admin
      .from('payroll_runs')
      .select('id')
      .ilike('month_label', cleanLabel)
      .maybeSingle();
    if (existing) {
      throw new Error('CONFLICT:Payroll run already exists for this month.');
    }

    const { count } = await admin
      .from('payroll_runs')
      .select('*', { count: 'exact', head: true });
    const runCode = `PR-${new Date().getUTCFullYear()}-${String((count ?? 0) + 1).padStart(2, '0')}`;

    const { data, error } = await admin
      .from('payroll_runs')
      .insert({
        run_code: runCode,
        month_label: cleanLabel,
        period_start: periodStart,
        period_end: periodEnd,
        status: 'Draft',
        total_net_payable: 0,
        total_paid: 0,
      })
      .select('*')
      .single();
    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error('CONFLICT:Payroll run already exists for this month.');
      }
      throw new Error('Failed to create payroll run.');
    }

    await writePayrollAuditLog('payroll_run', data.id, null, 'Payroll Run Created', {
      runCode: data.run_code,
      monthLabel: data.month_label,
    });

    return {
      id: data.id,
      runCode: data.run_code,
      monthLabel: data.month_label,
      periodStart: data.period_start,
      periodEnd: data.period_end,
      status: data.status,
      totalNetPayable: Number(data.total_net_payable),
      totalPaid: Number(data.total_paid),
      items: [],
      createdAt: data.created_at,
    };
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    if (db.payrollRuns.some((r) => r.monthLabel.toLowerCase() === cleanLabel.toLowerCase())) {
      throw new Error('CONFLICT:Payroll run already exists for this month.');
    }
    const run: PayrollRunRecord = {
      id: `pr-${crypto.randomUUID().slice(0, 8)}`,
      runCode: `PR-${2026}-${String(db.payrollRuns.length + 1).padStart(2, '0')}`,
      monthLabel: cleanLabel,
      periodStart,
      periodEnd,
      status: 'Draft',
      totalNetPayable: 0,
      totalPaid: 0,
      items: [],
      createdAt: new Date().toISOString(),
    };
    db.payrollRuns.unshift(run);
    writeFinanceDb(db);
    return run;
  });
}

export async function calculatePayrollRunRepo(runId: string): Promise<PayrollRunRecord> {
  assertPersistenceReady();
  const attBundle = await listAttendanceBundleRepo();

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: run, error: runErr } = await admin
      .from('payroll_runs')
      .select('*')
      .eq('id', runId)
      .maybeSingle();
    if (runErr) throw new Error('Failed to load payroll run.');
    if (!run) throw new Error('NOT_FOUND:Payroll run not found.');
    if (run.status === 'Approved' || run.status === 'Paid' || run.status === 'Partially Paid') {
      throw new Error('CONFLICT:Cannot recalculate an already approved or paid payroll run.');
    }

    const [agreements, advances, reimbursements, bonuses] = await Promise.all([
      listSalaryAgreementsRepo(),
      listAdvancesRepo(),
      listReimbursementsRepo(),
      listBonusesRepo(),
    ]);

    const activeAgreements = agreements.filter((a) => a.isActive);
    const insertRows = activeAgreements.map((ag) => {
      const empAtt = attBundle.records.filter(
        (rec) =>
          rec.employeeId === ag.employeeId &&
          rec.date >= run.period_start &&
          rec.date <= run.period_end &&
          rec.status !== 'Absent'
      );
      const eligiblePaidDays = empAtt.length > 0 ? empAtt.length : 22;

      const activeAdv = advances.find(
        (adv) =>
          adv.employeeId === ag.employeeId &&
          adv.status === 'Approved' &&
          adv.outstandingBalance > 0
      );
      const advanceRecovery = activeAdv
        ? roundMoney(Math.min(activeAdv.outstandingBalance, activeAdv.recoveryPerMonth))
        : 0;

      const reimbursementsAmount = roundMoney(
        reimbursements
          .filter(
            (r) =>
              r.employeeId === ag.employeeId &&
              r.approvalStatus === 'Approved' &&
              r.paymentStatus === 'Unpaid'
          )
          .reduce((s, r) => s + r.amount, 0)
      );

      const bonusAmount = roundMoney(
        bonuses
          .filter(
            (b) =>
              b.employeeId === ag.employeeId &&
              b.approvalStatus === 'Approved' &&
              b.paymentStatus === 'Unpaid'
          )
          .reduce((s, b) => s + b.amount, 0)
      );

      const netPayable = roundMoney(
        Math.max(
          0,
          ag.baseSalary +
            ag.approvedAllowances +
            bonusAmount +
            reimbursementsAmount -
            ag.authorizedDeductions -
            advanceRecovery
        )
      );

      return {
        payroll_run_id: run.id,
        employee_id: ag.employeeId,
        base_salary: ag.baseSalary,
        eligible_paid_days: eligiblePaidDays,
        leave_adjustments: 0,
        overtime_amount: 0,
        bonus_amount: bonusAmount,
        allowances_amount: ag.approvedAllowances,
        authorized_deductions: ag.authorizedDeductions,
        advance_recovery: advanceRecovery,
        reimbursements_amount: reimbursementsAmount,
        net_payable: netPayable,
        amount_paid: 0,
        payment_status: 'Pending',
      };
    });

    await admin.from('payroll_items').delete().eq('payroll_run_id', run.id);
    if (insertRows.length > 0) {
      const { error: insErr } = await admin.from('payroll_items').insert(insertRows);
      if (insErr) throw new Error('Failed to persist calculated payroll items.');
    }

    const totalNetPayable = roundMoney(
      insertRows.reduce((s, r) => s + Number(r.net_payable), 0)
    );
    const { error: updErr } = await admin
      .from('payroll_runs')
      .update({
        total_net_payable: totalNetPayable,
        status: 'Calculated',
        updated_at: new Date().toISOString(),
      })
      .eq('id', run.id);
    if (updErr) throw new Error('Failed to update payroll run totals.');

    await writePayrollAuditLog('payroll_run', run.id, null, 'Payroll Run Calculated', {
      itemCount: insertRows.length,
      totalNetPayable,
    });

    const runs = await listPayrollRunsRepo();
    const updated = runs.find((r) => r.id === run.id);
    if (!updated) throw new Error('NOT_FOUND:Payroll run not found after calculation.');
    return updated;
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const run = db.payrollRuns.find((r) => r.id === runId);
    if (!run) throw new Error('NOT_FOUND:Payroll run not found.');
    if (run.status === 'Approved' || run.status === 'Paid') {
      throw new Error('CONFLICT:Cannot recalculate an already approved or paid payroll run.');
    }

    const items: PayrollItemRecord[] = db.salaryAgreements
      .filter((a) => a.isActive)
      .map((ag) => {
        const empAtt = attBundle.records.filter(
          (rec) =>
            rec.employeeId === ag.employeeId &&
            rec.date >= run.periodStart &&
            rec.date <= run.periodEnd &&
            rec.status !== 'Absent'
        );
        const eligiblePaidDays = empAtt.length > 0 ? empAtt.length : 22;

        const activeAdv = db.advances.find(
          (adv) =>
            adv.employeeId === ag.employeeId &&
            adv.status === 'Approved' &&
            adv.outstandingBalance > 0
        );
        const advanceRecovery = activeAdv
          ? roundMoney(Math.min(activeAdv.outstandingBalance, activeAdv.recoveryPerMonth))
          : 0;

        const reimbursementsAmount = roundMoney(
          db.reimbursements
            .filter(
              (r) =>
                r.employeeId === ag.employeeId &&
                r.approvalStatus === 'Approved' &&
                r.paymentStatus === 'Unpaid'
            )
            .reduce((s, r) => s + r.amount, 0)
        );

        const bonusAmount = roundMoney(
          db.bonuses
            .filter(
              (b) =>
                b.employeeId === ag.employeeId &&
                b.approvalStatus === 'Approved' &&
                b.paymentStatus === 'Unpaid'
            )
            .reduce((s, b) => s + b.amount, 0)
        );

        const netPayable = roundMoney(
          Math.max(
            0,
            ag.baseSalary +
              ag.approvedAllowances +
              bonusAmount +
              reimbursementsAmount -
              ag.authorizedDeductions -
              advanceRecovery
          )
        );

        return {
          id: `pi-${crypto.randomUUID().slice(0, 8)}`,
          payrollRunId: run.id,
          employeeId: ag.employeeId,
          employeeName: ag.employeeName,
          baseSalary: ag.baseSalary,
          eligiblePaidDays,
          leaveAdjustments: 0,
          overtimeAmount: 0,
          bonusAmount,
          allowancesAmount: ag.approvedAllowances,
          authorizedDeductions: ag.authorizedDeductions,
          advanceRecovery,
          reimbursementsAmount,
          netPayable,
          amountPaid: 0,
          paymentStatus: 'Pending',
        };
      });

    run.items = items;
    run.totalNetPayable = roundMoney(items.reduce((s, i) => s + i.netPayable, 0));
    run.status = 'Calculated';
    writeFinanceDb(db);
    return run;
  });
}

export async function approvePayrollRunRepo(
  actor: EmployeeProfile,
  runId: string
): Promise<PayrollRunRecord> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const runs = await listPayrollRunsRepo();
    const run = runs.find((r) => r.id === runId);
    if (!run) throw new Error('NOT_FOUND:Payroll run not found.');
    if (run.status === 'Approved' || run.status === 'Paid' || run.status === 'Partially Paid') {
      throw new Error('CONFLICT:Payroll run is already approved.');
    }
    if (run.items.length === 0) {
      throw new Error('BAD_REQUEST:Calculate payroll before approving.');
    }

    const advances = await listAdvancesRepo();
    for (const item of run.items) {
      if (item.advanceRecovery > 0) {
        const adv = advances.find(
          (a) =>
            a.employeeId === item.employeeId &&
            a.status === 'Approved' &&
            a.outstandingBalance > 0
        );
        if (adv) {
          const nextBal = roundMoney(Math.max(0, adv.outstandingBalance - item.advanceRecovery));
          const nextStatus = nextBal === 0 ? 'Settled' : 'Approved';
          await admin.from('advance_repayments').insert({
            advance_id: adv.id,
            payroll_item_id: item.id,
            amount: item.advanceRecovery,
          });
          await admin
            .from('employee_advances')
            .update({ outstanding_balance: nextBal, status: nextStatus })
            .eq('id', adv.id);
        }
      }
    }

    const now = new Date().toISOString();
    const { error } = await admin
      .from('payroll_runs')
      .update({
        status: 'Approved',
        approved_by: actor.id,
        approved_at: now,
        updated_at: now,
      })
      .eq('id', runId);
    if (error) throw new Error('Failed to approve payroll run.');

    await writePayrollAuditLog('payroll_run', runId, actor.id, 'Payroll Run Approved', {
      totalNetPayable: run.totalNetPayable,
    });

    const refreshed = await listPayrollRunsRepo();
    const updated = refreshed.find((r) => r.id === runId);
    if (!updated) throw new Error('NOT_FOUND:Payroll run not found after approval.');
    return updated;
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const run = db.payrollRuns.find((r) => r.id === runId);
    if (!run) throw new Error('NOT_FOUND:Payroll run not found.');
    if (run.status === 'Approved' || run.status === 'Paid') {
      throw new Error('CONFLICT:Payroll run is already approved.');
    }
    if (run.items.length === 0) {
      throw new Error('BAD_REQUEST:Calculate payroll before approving.');
    }

    for (const item of run.items) {
      if (item.advanceRecovery > 0) {
        const adv = db.advances.find(
          (a) =>
            a.employeeId === item.employeeId &&
            a.status === 'Approved' &&
            a.outstandingBalance > 0
        );
        if (adv) {
          adv.outstandingBalance = roundMoney(
            Math.max(0, adv.outstandingBalance - item.advanceRecovery)
          );
          if (adv.outstandingBalance === 0) adv.status = 'Settled';
        }
      }
    }

    run.status = 'Approved';
    run.approvedByName = actor.fullName;
    run.approvedAt = new Date().toISOString();
    writeFinanceDb(db);
    return run;
  });
}

export async function recordSalaryPaymentRepo(
  runId: string,
  payrollItemId: string,
  amount: number
): Promise<PayrollRunRecord> {
  assertPersistenceReady();
  const payAmt = roundMoney(amount);
  if (payAmt <= 0) throw new Error('BAD_REQUEST:Payment amount must be positive.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const runs = await listPayrollRunsRepo();
    const run = runs.find((r) => r.id === runId);
    if (!run) throw new Error('NOT_FOUND:Payroll run not found.');
    if (run.status !== 'Approved' && run.status !== 'Partially Paid') {
      throw new Error('CONFLICT:Payroll run must be approved before recording salary payments.');
    }

    const item = run.items.find((i) => i.id === payrollItemId);
    if (!item) throw new Error('NOT_FOUND:Payroll item not found.');
    const remaining = roundMoney(item.netPayable - item.amountPaid);
    if (payAmt > remaining) {
      throw new Error('BAD_REQUEST:Payment exceeds remaining net payable.');
    }

    const { error: payErr } = await admin.from('salary_payments').insert({
      payroll_item_id: item.id,
      employee_id: item.employeeId,
      amount: payAmt,
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: 'Bank Transfer',
      transaction_reference: `SAL-${crypto.randomUUID().slice(0, 12)}`,
    });
    if (payErr) throw new Error('Failed to record salary payment.');

    const nextItemPaid = roundMoney(item.amountPaid + payAmt);
    const nextItemStatus = nextItemPaid >= item.netPayable ? 'Paid' : 'Partially Paid';
    const { error: itemUpdErr } = await admin
      .from('payroll_items')
      .update({ amount_paid: nextItemPaid, payment_status: nextItemStatus })
      .eq('id', item.id);
    if (itemUpdErr) throw new Error('Failed to update payroll item balance.');

    const nextRunPaid = roundMoney(
      run.items.reduce((s, i) => s + (i.id === item.id ? nextItemPaid : i.amountPaid), 0)
    );
    const nextRunStatus = nextRunPaid >= run.totalNetPayable ? 'Paid' : 'Partially Paid';
    const { error: runUpdErr } = await admin
      .from('payroll_runs')
      .update({
        total_paid: nextRunPaid,
        status: nextRunStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', run.id);
    if (runUpdErr) throw new Error('Failed to update payroll run payment totals.');

    await writePayrollAuditLog('salary_payment', item.id, null, 'Salary Payment Recorded', {
      payrollRunId: run.id,
      employeeId: item.employeeId,
      amount: payAmt,
      nextRunStatus,
    });

    const refreshed = await listPayrollRunsRepo();
    const updated = refreshed.find((r) => r.id === run.id);
    if (!updated) throw new Error('NOT_FOUND:Payroll run not found after salary payment.');
    return updated;
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const run = db.payrollRuns.find((r) => r.id === runId);
    if (!run) throw new Error('NOT_FOUND:Payroll run not found.');
    if (run.status !== 'Approved' && run.status !== 'Partially Paid') {
      throw new Error('CONFLICT:Payroll run must be approved before recording salary payments.');
    }
    const item = run.items.find((i) => i.id === payrollItemId);
    if (!item) throw new Error('NOT_FOUND:Payroll item not found.');
    const remaining = roundMoney(item.netPayable - item.amountPaid);
    if (payAmt > remaining) {
      throw new Error('BAD_REQUEST:Payment exceeds remaining net payable.');
    }

    item.amountPaid = roundMoney(item.amountPaid + payAmt);
    item.paymentStatus = item.amountPaid >= item.netPayable ? 'Paid' : 'Partially Paid';

    run.totalPaid = roundMoney(run.items.reduce((s, i) => s + i.amountPaid, 0));
    run.status = run.totalPaid >= run.totalNetPayable ? 'Paid' : 'Partially Paid';
    writeFinanceDb(db);
    return run;
  });
}
