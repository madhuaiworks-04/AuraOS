import crypto from 'node:crypto';
import type { EmployeeProfile } from '@/types/aura';
import type {
  CostOptimizationRecommendation,
  FinancialAuditEvent,
  PeriodPreset,
  RecommendationStatus,
} from '@/types/phase08';
import {
  answerAiCfoQuestion,
  computeClientProfitability,
  computeExpenseIntelligence,
  computeFinancialDashboardKpis,
  computeForecastScenarios,
  computeProjectProfitability,
  computeRevenueAnalytics,
  generateDeterministicRecommendations,
  RawFinanceSnapshot,
  resolveDateWindow,
  roundINR,
} from './financial-intelligence-calc';
import {
  CostAllocationEntry,
  readPhase08Db,
  writePhase08Db,
} from './financial-intelligence-store';
import {
  listExpensesRepo,
  listFreelancerContractsRepo,
  listInvoicesRepo,
  listPaymentsRepo,
  listRecurringExpensesRepo,
} from './finance-repo';
import { listPayrollRunsRepo } from './payroll-repo';
import { listClientsRepo, listProjectsBundleRepo } from './crm-repo';
import { listTimesheetsRepo } from './workforce-repo';
import { listCampaignsRepo } from './marketing-repo';
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import { isProductionEnv } from './auth-crypto';
import { isAdminOrSuper } from '@/lib/auth/rbac';

export function assertPersistenceReady(): void {
  if (isProductionEnv() && (!isSupabaseConfigured() || !isSupabaseAdminConfigured())) {
    throw new Error(
      'SERVICE_UNAVAILABLE:Production financial intelligence requires full Supabase configuration.'
    );
  }
}

let devLock: Promise<void> = Promise.resolve();
async function withPhase08Lock<T>(fn: () => Promise<T> | T): Promise<T> {
  const prev = devLock;
  let release!: () => void;
  devLock = new Promise<void>((res) => {
    release = res;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function loadFinanceSnapshot(actor: EmployeeProfile): Promise<RawFinanceSnapshot> {
  assertPersistenceReady();
  const canPayroll = isAdminOrSuper(actor.role);
  const [
    invoices,
    payments,
    expenses,
    payrollRuns,
    freelancerContracts,
    recurringExpenses,
    clients,
    projectBundle,
    timesheets,
    campaigns,
  ] = await Promise.all([
    listInvoicesRepo(),
    listPaymentsRepo(),
    listExpensesRepo(),
    canPayroll ? listPayrollRunsRepo() : Promise.resolve([]),
    listFreelancerContractsRepo(),
    listRecurringExpensesRepo(),
    listClientsRepo(),
    listProjectsBundleRepo(),
    listTimesheetsRepo(),
    listCampaignsRepo(actor),
  ]);

  return {
    invoices,
    payments,
    expenses,
    payrollRuns,
    freelancerContracts,
    recurringExpenses,
    clients,
    projects: projectBundle.projects,
    timesheets,
    campaigns,
  };
}

export async function getIntelligenceDashboardRepo(
  actor: EmployeeProfile,
  preset: PeriodPreset = 'this_month',
  customStart?: string,
  customEnd?: string
) {
  const snap = await loadFinanceSnapshot(actor);
  const window = resolveDateWindow(preset, customStart, customEnd);
  const kpis = computeFinancialDashboardKpis(snap, window);
  if (!isAdminOrSuper(actor.role)) {
    kpis.payrollPaid = 0;
    kpis.payrollCommitted = 0;
  }
  return { kpis, canViewPayroll: isAdminOrSuper(actor.role) };
}

export async function getRevenueAnalyticsRepo(actor: EmployeeProfile) {
  const snap = await loadFinanceSnapshot(actor);
  return computeRevenueAnalytics(snap);
}

export async function getExpenseIntelligenceRepo(actor: EmployeeProfile) {
  const snap = await loadFinanceSnapshot(actor);
  return computeExpenseIntelligence(snap);
}

export async function getClientProfitabilityRepo(actor: EmployeeProfile) {
  const snap = await loadFinanceSnapshot(actor);
  return {
    clients: computeClientProfitability(snap, isAdminOrSuper(actor.role)),
    payrollIncluded: isAdminOrSuper(actor.role),
  };
}

export async function getProjectProfitabilityRepo(actor: EmployeeProfile) {
  const snap = await loadFinanceSnapshot(actor);
  return {
    projects: computeProjectProfitability(snap, isAdminOrSuper(actor.role)),
    labourIncluded: isAdminOrSuper(actor.role),
  };
}

export async function getWorkforceCostAnalyticsRepo(actor: EmployeeProfile) {
  assertPersistenceReady();
  if (!isAdminOrSuper(actor.role)) {
    throw new Error(
      'FORBIDDEN:Only authorized Admin and Super Admin roles can access organization-wide payroll analytics.'
    );
  }
  const snap = await loadFinanceSnapshot(actor);
  const totalCommitted = roundINR(
    snap.payrollRuns
      .filter((r) => r.status !== 'Cancelled')
      .reduce((s, r) => s + r.totalNetPayable, 0)
  );
  const totalPaid = roundINR(
    snap.payrollRuns
      .filter((r) => r.status !== 'Cancelled')
      .reduce((s, r) => s + r.totalPaid, 0)
  );
  const freelancerCommitted = roundINR(
    snap.freelancerContracts.reduce((s, f) => s + f.agreedAmount, 0)
  );
  const freelancerPaid = roundINR(
    snap.freelancerContracts.reduce((s, f) => s + f.amountPaid, 0)
  );
  return {
    totalCommitted,
    totalPaid,
    freelancerCommitted,
    freelancerPaid,
    payrollRuns: snap.payrollRuns,
    freelancerContracts: snap.freelancerContracts,
  };
}

export async function createCostAllocationRepo(
  actor: EmployeeProfile,
  input: {
    allocationDedupeKey: string;
    sourceType: CostAllocationEntry['sourceType'];
    sourceRecordId: string;
    targetType: 'client' | 'project';
    targetId: string;
    amountInr: number;
    isEstimated: boolean;
    methodology: string;
    periodLabel: string;
  }
): Promise<CostAllocationEntry> {
  assertPersistenceReady();
  if (!isAdminOrSuper(actor.role)) {
    throw new Error('FORBIDDEN:Only administrators can record cost allocations.');
  }
  const safeAmt = roundINR(input.amountInr);
  if (safeAmt < 0) throw new Error('BAD_REQUEST:Allocation amount cannot be negative.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('cost_allocations')
      .insert({
        allocation_dedupe_key: input.allocationDedupeKey,
        source_type: input.sourceType,
        source_record_id: input.sourceRecordId,
        target_type: input.targetType,
        target_id: input.targetId,
        amount_inr: safeAmt,
        is_estimated: input.isEstimated,
        methodology: input.methodology,
        period_label: input.periodLabel,
        created_by: actor.id,
      })
      .select()
      .single();
    if (error) {
      if (error.code === '23505') {
        throw new Error('CONFLICT:This cost record has already been allocated for this target.');
      }
      throw new Error(error.message);
    }
    return {
      id: data.id,
      allocationDedupeKey: data.allocation_dedupe_key,
      sourceType: data.source_type,
      sourceRecordId: data.source_record_id,
      targetType: data.target_type,
      targetId: data.target_id,
      amountInr: Number(data.amount_inr),
      isEstimated: Boolean(data.is_estimated),
      methodology: data.methodology,
      periodLabel: data.period_label,
      createdAt: data.created_at,
    };
  }

  return withPhase08Lock(() => {
    const db = readPhase08Db();
    if (db.costAllocations.some((a) => a.allocationDedupeKey === input.allocationDedupeKey)) {
      throw new Error('CONFLICT:This cost record has already been allocated for this target.');
    }
    const entry: CostAllocationEntry = {
      id: `calloc-${crypto.randomUUID().slice(0, 8)}`,
      ...input,
      amountInr: safeAmt,
      createdAt: new Date().toISOString(),
    };
    db.costAllocations.unshift(entry);
    db.auditEvents.unshift({
      id: `faud-${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'cost_allocation',
      entityId: entry.id,
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'CREATE_COST_ALLOCATION',
      details: `${entry.sourceType} -> ${entry.targetType}:${entry.targetId} (₹${safeAmt})`,
      createdAt: entry.createdAt,
    });
    writePhase08Db(db);
    return entry;
  });
}

export async function listOrGenerateRecommendationsRepo(
  actor: EmployeeProfile
): Promise<CostOptimizationRecommendation[]> {
  const snap = await loadFinanceSnapshot(actor);
  const computed = generateDeterministicRecommendations(snap);
  const now = new Date().toISOString();

  const admin = getSupabaseAdminClient();
  if (admin) {
    for (const c of computed) {
      await admin.from('cost_optimization_recommendations').upsert(
        {
          organization_id: 'aura-built',
          recommendation_code: c.recommendationCode,
          rule_key: c.ruleKey,
          title: c.title,
          explanation: c.explanation,
          supporting_records: c.supportingRecords,
          estimated_savings_inr: c.estimatedSavingsInr,
          calculation_methodology: c.calculationMethodology,
          confidence_level: c.confidenceLevel,
          priority: c.priority,
        },
        { onConflict: 'organization_id,rule_key', ignoreDuplicates: true }
      );
    }
    const { data, error } = await admin
      .from('cost_optimization_recommendations')
      .select('*')
      .order('generated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: r.id,
      recommendationCode: r.recommendation_code,
      ruleKey: r.rule_key,
      title: r.title,
      explanation: r.explanation,
      supportingRecords: Array.isArray(r.supporting_records) ? r.supporting_records : [],
      estimatedSavingsInr: Number(r.estimated_savings_inr ?? 0),
      calculationMethodology: r.calculation_methodology,
      confidenceLevel: r.confidence_level,
      priority: r.priority,
      status: r.status,
      reviewedByName: r.reviewed_by_name ?? null,
      reviewNotes: r.review_notes ?? null,
      generatedAt: r.generated_at,
      updatedAt: r.updated_at,
    }));
  }

  return withPhase08Lock(() => {
    const db = readPhase08Db();
    for (const c of computed) {
      const exists = db.recommendations.find((r) => r.ruleKey === c.ruleKey);
      if (!exists) {
        db.recommendations.unshift({
          id: `rec-${crypto.randomUUID().slice(0, 8)}`,
          ...c,
          status: 'New',
          generatedAt: now,
          updatedAt: now,
        });
      }
    }
    writePhase08Db(db);
    return db.recommendations;
  });
}

export async function updateRecommendationStatusRepo(
  actor: EmployeeProfile,
  id: string,
  status: RecommendationStatus,
  reviewNotes?: string
): Promise<CostOptimizationRecommendation> {
  assertPersistenceReady();
  if (!isAdminOrSuper(actor.role)) {
    throw new Error('FORBIDDEN:Only authorized administrators can review cost optimization recommendations.');
  }
  const now = new Date().toISOString();

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('cost_optimization_recommendations')
      .update({
        status,
        reviewed_by: actor.id,
        reviewed_by_name: actor.fullName,
        review_notes: reviewNotes ?? null,
        updated_at: now,
      })
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('NOT_FOUND:Recommendation not found.');
    await admin.from('financial_audit_events').insert({
      entity_type: 'cost_optimization_recommendation',
      entity_id: id,
      actor_id: actor.id,
      actor_name: actor.fullName,
      action: `RECOMMENDATION_${status.toUpperCase().replace(/\s+/g, '_')}`,
      details: reviewNotes ?? data.title,
    });
    return {
      id: data.id,
      recommendationCode: data.recommendation_code,
      ruleKey: data.rule_key,
      title: data.title,
      explanation: data.explanation,
      supportingRecords: Array.isArray(data.supporting_records) ? data.supporting_records : [],
      estimatedSavingsInr: Number(data.estimated_savings_inr ?? 0),
      calculationMethodology: data.calculation_methodology,
      confidenceLevel: data.confidence_level,
      priority: data.priority,
      status: data.status,
      reviewedByName: data.reviewed_by_name ?? null,
      reviewNotes: data.review_notes ?? null,
      generatedAt: data.generated_at,
      updatedAt: data.updated_at,
    };
  }

  return withPhase08Lock(() => {
    const db = readPhase08Db();
    const rec = db.recommendations.find((r) => r.id === id);
    if (!rec) throw new Error('NOT_FOUND:Recommendation not found.');
    rec.status = status;
    rec.reviewedByName = actor.fullName;
    rec.reviewNotes = reviewNotes ?? null;
    rec.updatedAt = now;
    db.auditEvents.unshift({
      id: `faud-${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'cost_optimization_recommendation',
      entityId: rec.id,
      actorId: actor.id,
      actorName: actor.fullName,
      action: `RECOMMENDATION_${status.toUpperCase().replace(/\s+/g, '_')}`,
      details: reviewNotes ?? rec.title,
      createdAt: now,
    });
    writePhase08Db(db);
    return rec;
  });
}

export async function getForecastScenariosRepo(actor: EmployeeProfile) {
  const snap = await loadFinanceSnapshot(actor);
  return computeForecastScenarios(snap);
}

export async function askAiCfoRepo(actor: EmployeeProfile, question: string) {
  const snap = await loadFinanceSnapshot(actor);
  return answerAiCfoQuestion(snap, question, isAdminOrSuper(actor.role));
}

export async function listFinancialAuditEventsRepo(
  actor: EmployeeProfile
): Promise<FinancialAuditEvent[]> {
  assertPersistenceReady();
  if (!isAdminOrSuper(actor.role)) {
    throw new Error('FORBIDDEN:Financial audit history is restricted to administrators.');
  }
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('financial_audit_events')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((e) => ({
      id: e.id,
      entityType: e.entity_type,
      entityId: e.entity_id,
      actorId: e.actor_id ?? null,
      actorName: e.actor_name,
      action: e.action,
      details: e.details ?? undefined,
      createdAt: e.created_at,
    }));
  }
  return readPhase08Db().auditEvents;
}
