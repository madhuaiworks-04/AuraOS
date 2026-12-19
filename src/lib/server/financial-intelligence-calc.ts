import type { ClientRecord, CrmProjectRecord } from '@/types/phase03';
import type { TimesheetRecord } from '@/types/aura';
import type {
  BusinessExpenseRecord,
  ClientPaymentRecord,
  FreelancerContractRecord,
  InvoiceRecord,
  PayrollRunRecord,
  RecurringExpenseRecord,
} from '@/types/phase05';
import type { MarketingCampaignRecord } from '@/types/phase06';
import type {
  AiCfoAnswer,
  ClientProfitabilityItem,
  CostOptimizationRecommendation,
  CostProvenanceTag,
  EmployeeAllocationConfig,
  FinancialDashboardKpis,
  ForecastScenarioResult,
  PeriodPreset,
  PotentialDuplicateSubscription,
  ProjectProfitabilityDetail,
} from '@/types/phase08';

export function roundINR(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function resolveDateWindow(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string,
  nowDate = new Date()
): { label: string; start: string; end: string; prevStart: string; prevEnd: string } {
  const y = nowDate.getUTCFullYear();
  const m = nowDate.getUTCMonth();
  const d = nowDate.getUTCDate();
  const iso = (dt: Date) => dt.toISOString().slice(0, 10);

  if (preset === 'custom' && customStart && customEnd) {
    const s = new Date(`${customStart}T00:00:00Z`);
    const e = new Date(`${customEnd}T00:00:00Z`);
    const spanDays = Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
    const prevEnd = new Date(s.getTime() - 86400000);
    const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 86400000);
    return {
      label: `${customStart} to ${customEnd}`,
      start: customStart,
      end: customEnd,
      prevStart: iso(prevStart),
      prevEnd: iso(prevEnd),
    };
  }

  if (preset === 'today') {
    const today = iso(new Date(Date.UTC(y, m, d)));
    const yest = iso(new Date(Date.UTC(y, m, d - 1)));
    return { label: 'Today', start: today, end: today, prevStart: yest, prevEnd: yest };
  }

  if (preset === 'this_week') {
    const dayOfWeek = nowDate.getUTCDay();
    const startDt = new Date(Date.UTC(y, m, d - dayOfWeek));
    const endDt = new Date(Date.UTC(y, m, d + (6 - dayOfWeek)));
    const prevStart = new Date(startDt.getTime() - 7 * 86400000);
    const prevEnd = new Date(startDt.getTime() - 86400000);
    return {
      label: 'This Week',
      start: iso(startDt),
      end: iso(endDt),
      prevStart: iso(prevStart),
      prevEnd: iso(prevEnd),
    };
  }

  if (preset === 'last_month') {
    const startDt = new Date(Date.UTC(y, m - 1, 1));
    const endDt = new Date(Date.UTC(y, m, 0));
    const prevStart = new Date(Date.UTC(y, m - 2, 1));
    const prevEnd = new Date(Date.UTC(y, m - 1, 0));
    return {
      label: 'Last Month',
      start: iso(startDt),
      end: iso(endDt),
      prevStart: iso(prevStart),
      prevEnd: iso(prevEnd),
    };
  }

  if (preset === 'this_quarter') {
    const qStartMonth = Math.floor(m / 3) * 3;
    const startDt = new Date(Date.UTC(y, qStartMonth, 1));
    const endDt = new Date(Date.UTC(y, qStartMonth + 3, 0));
    const prevStart = new Date(Date.UTC(y, qStartMonth - 3, 1));
    const prevEnd = new Date(Date.UTC(y, qStartMonth, 0));
    return {
      label: 'This Quarter',
      start: iso(startDt),
      end: iso(endDt),
      prevStart: iso(prevStart),
      prevEnd: iso(prevEnd),
    };
  }

  if (preset === 'this_year') {
    return {
      label: `FY ${y}`,
      start: `${y}-01-01`,
      end: `${y}-12-31`,
      prevStart: `${y - 1}-01-01`,
      prevEnd: `${y - 1}-12-31`,
    };
  }

  // Default: this_month
  const startDt = new Date(Date.UTC(y, m, 1));
  const endDt = new Date(Date.UTC(y, m + 1, 0));
  const prevStart = new Date(Date.UTC(y, m - 1, 1));
  const prevEnd = new Date(Date.UTC(y, m, 0));
  return {
    label: 'This Month',
    start: iso(startDt),
    end: iso(endDt),
    prevStart: iso(prevStart),
    prevEnd: iso(prevEnd),
  };
}

function inRange(dateStr: string | null | undefined, start: string, end: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  return d >= start && d <= end;
}

export interface RawFinanceSnapshot {
  invoices: InvoiceRecord[];
  payments: ClientPaymentRecord[];
  expenses: BusinessExpenseRecord[];
  payrollRuns: PayrollRunRecord[];
  freelancerContracts: FreelancerContractRecord[];
  recurringExpenses: RecurringExpenseRecord[];
  clients: ClientRecord[];
  projects: CrmProjectRecord[];
  timesheets: TimesheetRecord[];
  campaigns: MarketingCampaignRecord[];
}

export function computeFinancialDashboardKpis(
  snap: RawFinanceSnapshot,
  window: { label: string; start: string; end: string; prevStart: string; prevEnd: string }
): FinancialDashboardKpis {
  const validInvoices = snap.invoices.filter((i) => i.status !== 'Cancelled');
  const invoicesById = new Map(validInvoices.map((i) => [i.id, i]));
  const periodInvoices = validInvoices.filter((i) => inRange(i.invoiceDate, window.start, window.end));
  const grossInvoicedAmount = roundINR(periodInvoices.reduce((s, i) => s + i.totalAmount, 0));
  const gstChargedInvoiced = roundINR(periodInvoices.reduce((s, i) => s + i.taxAmount, 0));
  const netInvoicedRevenueExclGst = roundINR(
    periodInvoices.reduce((s, i) => s + (i.totalAmount - i.taxAmount), 0)
  );
  const invoicedRevenue = grossInvoicedAmount;

  const periodPayments = snap.payments.filter((p) => inRange(p.paymentDate, window.start, window.end));
  const grossCollectedPayments = roundINR(periodPayments.reduce((s, p) => s + p.amountReceived, 0));
  const collectedRevenue = grossCollectedPayments;

  let gstAllocationIncomplete = false;
  let sumCollectedNet = 0;
  let sumCollectedGst = 0;
  for (const p of periodPayments) {
    const parentInv = invoicesById.get(p.invoiceId);
    if (!parentInv || parentInv.totalAmount <= 0) {
      gstAllocationIncomplete = true;
      continue;
    }
    const gstRatio = parentInv.taxAmount / parentInv.totalAmount;
    const payGst = roundINR(p.amountReceived * gstRatio);
    sumCollectedGst = roundINR(sumCollectedGst + payGst);
    sumCollectedNet = roundINR(sumCollectedNet + (p.amountReceived - payGst));
  }
  const netCollectedRevenueExclGst = gstAllocationIncomplete ? null : roundINR(sumCollectedNet);
  const gstComponentOfCollected = gstAllocationIncomplete ? null : roundINR(sumCollectedGst);
  const gstAllocationNote = gstAllocationIncomplete
    ? 'Net collected revenue (excl. GST) is Unavailable — one or more payments lack a matching parent invoice tax breakdown.'
    : 'Proportional GST allocation computed from each parent invoice taxAmount / totalAmount breakdown.';

  const prevPayments = snap.payments.filter((p) =>
    inRange(p.paymentDate, window.prevStart, window.prevEnd)
  );
  const previousPeriodCollectedRevenue = roundINR(
    prevPayments.reduce((s, p) => s + p.amountReceived, 0)
  );
  const revenueDeltaPct =
    previousPeriodCollectedRevenue > 0
      ? roundINR(
          ((collectedRevenue - previousPeriodCollectedRevenue) / previousPeriodCollectedRevenue) *
            100
        )
      : null;

  // Outstanding receivables across all valid non-cancelled invoices
  const outstandingReceivables = roundINR(
    validInvoices.reduce((s, i) => s + Math.max(0, i.balanceDue), 0)
  );

  const periodExpenses = snap.expenses.filter(
    (e) => e.status !== 'Rejected' && inRange(e.expenseDate, window.start, window.end)
  );
  const totalExpensesPaid = roundINR(
    periodExpenses.filter((e) => e.status === 'Paid').reduce((s, e) => s + e.amount, 0)
  );
  const totalExpensesApprovedUnpaid = roundINR(
    periodExpenses.filter((e) => e.status === 'Approved').reduce((s, e) => s + e.amount, 0)
  );
  const totalExpensesPending = roundINR(
    periodExpenses
      .filter((e) => e.status === 'Draft' || e.status === 'Submitted')
      .reduce((s, e) => s + e.amount, 0)
  );

  const periodPayroll = snap.payrollRuns.filter(
    (r) => r.status !== 'Cancelled' && r.periodStart <= window.end && r.periodEnd >= window.start
  );
  const payrollPaid = roundINR(periodPayroll.reduce((s, r) => s + r.totalPaid, 0));
  const payrollCommitted = roundINR(
    periodPayroll
      .filter((r) => r.status === 'Approved' || r.status === 'Partially Paid' || r.status === 'Paid')
      .reduce((s, r) => s + r.totalNetPayable, 0)
  );

  const periodFreelancers = snap.freelancerContracts.filter((f) =>
    inRange(f.dueDate, window.start, window.end)
  );
  const freelancerPaid = roundINR(
    periodFreelancers.reduce((s, f) => s + f.amountPaid, 0)
  );
  const freelancerCommitted = roundINR(
    periodFreelancers.reduce((s, f) => s + f.agreedAmount, 0)
  );

  const monthlyCashInflow = collectedRevenue;
  const monthlyCashOutflow = roundINR(totalExpensesPaid + payrollPaid + freelancerPaid);
  const grossProfitCashBasis = roundINR(collectedRevenue - totalExpensesPaid - freelancerPaid);
  const netOperatingCashSurplus = roundINR(monthlyCashInflow - monthlyCashOutflow);
  const netOperatingProfitCashBasis = netOperatingCashSurplus;
  const profitMarginPct =
    collectedRevenue > 0 ? roundINR((netOperatingCashSurplus / collectedRevenue) * 100) : null;

  return {
    periodLabel: window.label,
    periodStart: window.start,
    periodEnd: window.end,
    invoicedRevenue,
    grossInvoicedAmount,
    netInvoicedRevenueExclGst,
    gstChargedInvoiced,
    collectedRevenue,
    grossCollectedPayments,
    netCollectedRevenueExclGst,
    gstComponentOfCollected,
    gstAllocationIncomplete,
    gstAllocationNote,
    outstandingReceivables,
    totalExpensesPaid,
    totalExpensesApprovedUnpaid,
    totalExpensesPending,
    payrollPaid,
    payrollCommitted,
    freelancerPaid,
    freelancerCommitted,
    operatingExpensesPaid: totalExpensesPaid,
    grossProfitCashBasis,
    netOperatingCashSurplus,
    netOperatingProfitCashBasis,
    profitMarginPct,
    monthlyCashInflow,
    monthlyCashOutflow,
    availableCashPosition: null,
    availableCashNote: 'Not Available — Opening bank/cash ledger balance not configured.',
    previousPeriodCollectedRevenue,
    revenueDeltaPct,
  };
}

export function inferServiceCategory(description: string): string {
  const d = description.toLowerCase();
  if (d.includes('website') || d.includes('web ')) return 'Website Development';
  if (d.includes('software') || d.includes('app') || d.includes('automation')) {
    return 'Software Development';
  }
  if (d.includes('reel') || d.includes('shoot') || d.includes('content') || d.includes('video')) {
    return 'Content Creation';
  }
  if (d.includes('social') || d.includes('instagram') || d.includes('linkedin')) {
    return 'Social Media Management';
  }
  if (d.includes('campaign') || d.includes('ads') || d.includes('retainer')) {
    return 'Digital Marketing Retainers';
  }
  return 'Other Agency Services';
}

export function computeRevenueAnalytics(snap: RawFinanceSnapshot) {
  const validInvoices = snap.invoices.filter((i) => i.status !== 'Cancelled');
  const invoicesById = new Map(validInvoices.map((i) => [i.id, i]));
  const byMonthMap = new Map<
    string,
    {
      month: string;
      invoiced: number;
      invoicedExclGst: number;
      gstCharged: number;
      collected: number;
      collectedExclGst: number | null;
      collectedGst: number | null;
    }
  >();

  let grossInvoicedAmount = 0;
  let netInvoicedRevenueExclGst = 0;
  let gstChargedInvoiced = 0;
  for (const inv of validInvoices) {
    const m = inv.invoiceDate.slice(0, 7);
    const cur = byMonthMap.get(m) || {
      month: m,
      invoiced: 0,
      invoicedExclGst: 0,
      gstCharged: 0,
      collected: 0,
      collectedExclGst: 0,
      collectedGst: 0,
    };
    const netInv = roundINR(inv.totalAmount - inv.taxAmount);
    cur.invoiced = roundINR(cur.invoiced + inv.totalAmount);
    cur.invoicedExclGst = roundINR(cur.invoicedExclGst + netInv);
    cur.gstCharged = roundINR(cur.gstCharged + inv.taxAmount);
    byMonthMap.set(m, cur);

    grossInvoicedAmount = roundINR(grossInvoicedAmount + inv.totalAmount);
    netInvoicedRevenueExclGst = roundINR(netInvoicedRevenueExclGst + netInv);
    gstChargedInvoiced = roundINR(gstChargedInvoiced + inv.taxAmount);
  }

  let grossCollectedPayments = 0;
  let sumCollectedNet = 0;
  let sumCollectedGst = 0;
  let gstAllocationIncomplete = false;
  for (const pay of snap.payments) {
    const m = pay.paymentDate.slice(0, 7);
    const cur = byMonthMap.get(m) || {
      month: m,
      invoiced: 0,
      invoicedExclGst: 0,
      gstCharged: 0,
      collected: 0,
      collectedExclGst: 0,
      collectedGst: 0,
    };
    cur.collected = roundINR(cur.collected + pay.amountReceived);
    grossCollectedPayments = roundINR(grossCollectedPayments + pay.amountReceived);

    const parentInv = invoicesById.get(pay.invoiceId);
    if (!parentInv || parentInv.totalAmount <= 0) {
      gstAllocationIncomplete = true;
      cur.collectedExclGst = null;
      cur.collectedGst = null;
    } else {
      const gstRatio = parentInv.taxAmount / parentInv.totalAmount;
      const payGst = roundINR(pay.amountReceived * gstRatio);
      const payNet = roundINR(pay.amountReceived - payGst);
      sumCollectedGst = roundINR(sumCollectedGst + payGst);
      sumCollectedNet = roundINR(sumCollectedNet + payNet);
      if (cur.collectedExclGst !== null && cur.collectedGst !== null) {
        cur.collectedExclGst = roundINR(cur.collectedExclGst + payNet);
        cur.collectedGst = roundINR(cur.collectedGst + payGst);
      }
    }
    byMonthMap.set(m, cur);
  }

  const byServiceMap = new Map<string, number>();
  for (const inv of validInvoices) {
    for (const item of inv.items) {
      const cat = inferServiceCategory(item.description);
      byServiceMap.set(cat, roundINR((byServiceMap.get(cat) || 0) + item.lineTotal));
    }
  }

  const byClientMap = new Map<string, { clientId: string; clientName: string; invoiced: number; invoicedExclGst: number; collected: number; outstanding: number }>();
  for (const inv of validInvoices) {
    const cur = byClientMap.get(inv.clientId) || {
      clientId: inv.clientId,
      clientName: inv.clientName,
      invoiced: 0,
      invoicedExclGst: 0,
      collected: 0,
      outstanding: 0,
    };
    cur.invoiced = roundINR(cur.invoiced + inv.totalAmount);
    cur.invoicedExclGst = roundINR(cur.invoicedExclGst + (inv.totalAmount - inv.taxAmount));
    cur.collected = roundINR(cur.collected + inv.amountPaid);
    cur.outstanding = roundINR(cur.outstanding + inv.balanceDue);
    byClientMap.set(inv.clientId, cur);
  }

  return {
    totals: {
      grossInvoicedAmount,
      netInvoicedRevenueExclGst,
      gstChargedInvoiced,
      grossCollectedPayments,
      netCollectedRevenueExclGst: gstAllocationIncomplete ? null : roundINR(sumCollectedNet),
      gstComponentOfCollected: gstAllocationIncomplete ? null : roundINR(sumCollectedGst),
      gstAllocationIncomplete,
      outstandingReceivables: roundINR(
        validInvoices.reduce((s, i) => s + Math.max(0, i.balanceDue), 0)
      ),
    },
    monthlySeries: Array.from(byMonthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    byServiceCategory: Array.from(byServiceMap.entries()).map(([category, invoicedTotal]) => ({
      category,
      invoicedTotal,
    })),
    byClient: Array.from(byClientMap.values()).sort((a, b) => b.collected - a.collected),
    methodologyNote:
      'Invoiced figures separate Gross Invoiced (incl. GST), Net Revenue (excl. GST), and GST Charged using per-invoice taxAmount. Collected figures allocate GST proportionally via parent invoice taxAmount / totalAmount.',
  };
}

export function computeExpenseIntelligence(snap: RawFinanceSnapshot) {
  const byCategoryMap = new Map<string, { category: string; paid: number; approvedUnpaid: number; pending: number }>();
  for (const exp of snap.expenses) {
    if (exp.status === 'Rejected') continue;
    const cur = byCategoryMap.get(exp.category) || {
      category: exp.category,
      paid: 0,
      approvedUnpaid: 0,
      pending: 0,
    };
    if (exp.status === 'Paid') cur.paid = roundINR(cur.paid + exp.amount);
    else if (exp.status === 'Approved') cur.approvedUnpaid = roundINR(cur.approvedUnpaid + exp.amount);
    else cur.pending = roundINR(cur.pending + exp.amount);
    byCategoryMap.set(exp.category, cur);
  }

  const recurringMonthly = roundINR(
    snap.recurringExpenses.reduce((s, r) => {
      if (r.billingCycle === 'Monthly') return s + r.amount;
      if (r.billingCycle === 'Quarterly') return s + r.amount / 3;
      return s + r.amount / 12;
    }, 0)
  );

  // Multi-factor duplicate subscription detection:
  // Groups by normalized vendor + billingCycle + currency, then requires name token similarity >= 0.5 OR amount within 1%
  const bucketMap = new Map<string, RecurringExpenseRecord[]>();
  for (const r of snap.recurringExpenses) {
    const key = `${r.vendor.trim().toLowerCase()}|${r.billingCycle}|INR`;
    const arr = bucketMap.get(key) || [];
    arr.push(r);
    bucketMap.set(key, arr);
  }

  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 1)
    );

  const jaccard = (a: string, b: string) => {
    const ta = tokenize(a);
    const tb = tokenize(b);
    if (ta.size === 0 || tb.size === 0) return 0;
    let inter = 0;
    for (const w of ta) if (tb.has(w)) inter++;
    return inter / (ta.size + tb.size - inter);
  };

  const potentialDuplicates: PotentialDuplicateSubscription[] = [];
  for (const group of bucketMap.values()) {
    if (group.length < 2) continue;
    const matchedIds = new Set<string>();
    let bestConfidence: 'High' | 'Medium' = 'Medium';
    const reasons = new Set<string>();

    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i];
        const b = group[j];
        const nameSim = jaccard(a.expenseName, b.expenseName);
        const maxAmt = Math.max(a.amount, b.amount, 1);
        const amtWithin1Pct = Math.abs(a.amount - b.amount) <= maxAmt * 0.01;
        if (nameSim >= 0.5 && amtWithin1Pct) {
          matchedIds.add(a.id);
          matchedIds.add(b.id);
          bestConfidence = 'High';
          reasons.add(`matching vendor "${a.vendor}", ${a.billingCycle} cycle, similar name & identical/near-identical amount`);
        } else if (nameSim >= 0.5 || amtWithin1Pct) {
          matchedIds.add(a.id);
          matchedIds.add(b.id);
          reasons.add(
            amtWithin1Pct
              ? `matching vendor "${a.vendor}", ${a.billingCycle} cycle, and amount within 1%`
              : `matching vendor "${a.vendor}", ${a.billingCycle} cycle, and overlapping service name`
          );
        }
      }
    }

    if (matchedIds.size >= 2) {
      const items = group.filter((r) => matchedIds.has(r.id));
      potentialDuplicates.push({
        vendor: items[0].vendor,
        billingCycle: items[0].billingCycle,
        currency: 'INR',
        confidenceLevel: bestConfidence,
        evidence: Array.from(reasons).join('; '),
        items: items.map((r) => ({
          id: r.id,
          expenseName: r.expenseName,
          amountInr: r.amount,
          nextDueDate: r.nextDueDate,
        })),
      });
    }
  }

  return {
    byCategory: Array.from(byCategoryMap.values()),
    recurringMonthly,
    recurringAnnual: roundINR(recurringMonthly * 12),
    potentialDuplicates,
  };
}

export function computeClientProfitability(
  snap: RawFinanceSnapshot,
  includePayrollEstimates = true,
  allocationConfig: EmployeeAllocationConfig = { method: 'revenue_share', hourlyRateInr: 650, revenueShareFactor: 0.35 }
): ClientProfitabilityItem[] {
  const validInvoices = snap.invoices.filter((i) => i.status !== 'Cancelled');
  const invoicesById = new Map(validInvoices.map((i) => [i.id, i]));
  const allocatedExpenseIds = new Set<string>();
  const allocatedFreelancerIds = new Set<string>();
  const totalPayrollPool = includePayrollEstimates
    ? snap.payrollRuns
        .filter((r) => r.status !== 'Cancelled')
        .reduce((s, r) => s + r.totalNetPayable, 0)
    : 0;
  const totalClientRevenuePool = Math.max(
    1,
    validInvoices.reduce((s, i) => s + (i.totalAmount - i.taxAmount), 0)
  );
  const activeClientCount = Math.max(1, snap.clients.length);

  return snap.clients.map((cli) => {
    const cliInvs = validInvoices.filter((i) => i.clientId === cli.id);
    const cliInvIds = new Set(cliInvs.map((i) => i.id));
    const invoicedRevenue = roundINR(cliInvs.reduce((s, i) => s + i.totalAmount, 0));
    const gstChargedInvoiced = roundINR(cliInvs.reduce((s, i) => s + i.taxAmount, 0));
    const netInvoicedRevenueExclGst = roundINR(
      cliInvs.reduce((s, i) => s + (i.totalAmount - i.taxAmount), 0)
    );
    const outstandingReceivables = roundINR(
      cliInvs.reduce((s, i) => s + Math.max(0, i.balanceDue), 0)
    );

    // Trace confirmed payments back to this client's valid invoices
    const cliPayments = snap.payments.filter((p) => cliInvIds.has(p.invoiceId));
    const collectedFromPayments = roundINR(cliPayments.reduce((s, p) => s + p.amountReceived, 0));
    const collectedRevenue =
      cliPayments.length > 0
        ? collectedFromPayments
        : roundINR(cliInvs.reduce((s, i) => s + i.amountPaid, 0));

    let collectedRevenueExclGst: number | null = 0;
    if (cliPayments.length > 0) {
      let netSum = 0;
      let incompleteGst = false;
      for (const pay of cliPayments) {
        const parentInv = invoicesById.get(pay.invoiceId);
        if (!parentInv || parentInv.totalAmount <= 0) {
          incompleteGst = true;
          break;
        }
        const gstRatio = parentInv.taxAmount / parentInv.totalAmount;
        netSum += pay.amountReceived * (1 - gstRatio);
      }
      collectedRevenueExclGst = incompleteGst ? null : roundINR(netSum);
    } else if (collectedRevenue > 0 && invoicedRevenue > 0) {
      // Fallback if invoice.amountPaid exists without separate payment rows
      const weightedNetRatio = netInvoicedRevenueExclGst / invoicedRevenue;
      collectedRevenueExclGst = roundINR(collectedRevenue * weightedNetRatio);
    } else {
      collectedRevenueExclGst = 0;
    }

    const cliProjectIds = new Set(
      snap.projects.filter((p) => p.clientId === cli.id).map((p) => p.id)
    );

    let marketingProductionCost = 0;
    let paidMarketingProductionCost = 0;
    let otherDirectCost = 0;
    let paidOtherDirectCost = 0;
    for (const exp of snap.expenses) {
      if (exp.status !== 'Paid' && exp.status !== 'Approved') continue;
      if (allocatedExpenseIds.has(exp.id)) continue;
      if (exp.clientId === cli.id || (exp.projectId && cliProjectIds.has(exp.projectId))) {
        allocatedExpenseIds.add(exp.id);
        const isMktg = exp.category === 'Marketing' || exp.category === 'Advertising';
        if (isMktg) {
          marketingProductionCost = roundINR(marketingProductionCost + exp.amount);
          if (exp.status === 'Paid') {
            paidMarketingProductionCost = roundINR(paidMarketingProductionCost + exp.amount);
          }
        } else {
          otherDirectCost = roundINR(otherDirectCost + exp.amount);
          if (exp.status === 'Paid') {
            paidOtherDirectCost = roundINR(paidOtherDirectCost + exp.amount);
          }
        }
      }
    }

    let freelancerCost = 0;
    let accruedFreelancerCost = 0;
    for (const f of snap.freelancerContracts) {
      if (allocatedFreelancerIds.has(f.id)) continue;
      if (f.projectId && cliProjectIds.has(f.projectId)) {
        allocatedFreelancerIds.add(f.id);
        freelancerCost = roundINR(freelancerCost + f.amountPaid);
        accruedFreelancerCost = roundINR(accruedFreelancerCost + f.agreedAmount);
      }
    }

    // Campaign budgets are strictly separate estimates and never included in actual expenditure
    const campaignBudgetEstimate = roundINR(
      snap.campaigns
        .filter((c) => c.clientId === cli.id && c.status === 'Active')
        .reduce((s, c) => s + c.budgetInr, 0)
    );

    let employeeAllocatedCost: number | null = null;
    let employeeAllocationTag: CostProvenanceTag = 'NOT_AVAILABLE';
    if (includePayrollEstimates && allocationConfig.method !== 'none') {
      if (allocationConfig.method === 'timesheet_hours') {
        const cliHours = snap.timesheets
          .filter((t) => {
            const pid = (t as TimesheetRecord & { projectId?: string }).projectId;
            return pid ? cliProjectIds.has(pid) : false;
          })
          .reduce((s, t) => s + t.totalMinutes / 60, 0);
        if (cliHours > 0) {
          employeeAllocatedCost = roundINR(cliHours * (allocationConfig.hourlyRateInr ?? 650));
          employeeAllocationTag = 'ESTIMATED';
        }
      } else if (allocationConfig.method === 'even_split') {
        if (totalPayrollPool > 0) {
          employeeAllocatedCost = roundINR(
            (totalPayrollPool * (allocationConfig.revenueShareFactor ?? 0.35)) / activeClientCount
          );
          employeeAllocationTag = 'ESTIMATED';
        }
      } else {
        if (totalPayrollPool > 0 && netInvoicedRevenueExclGst > 0) {
          const revShare = netInvoicedRevenueExclGst / totalClientRevenuePool;
          employeeAllocatedCost = roundINR(
            totalPayrollPool * revShare * (allocationConfig.revenueShareFactor ?? 0.35)
          );
          employeeAllocationTag = 'ESTIMATED';
        }
      }
    }

    const totalDirectCashCost = roundINR(
      paidOtherDirectCost + paidMarketingProductionCost + freelancerCost
    );
    const totalDirectAccrualCost = roundINR(
      otherDirectCost + marketingProductionCost + accruedFreelancerCost
    );
    const totalAllocatedCost =
      employeeAllocatedCost !== null
        ? roundINR(totalDirectAccrualCost + employeeAllocatedCost)
        : null;

    // A. Cash Contribution (Collected Revenue - Paid Direct Expenses - Paid Freelancer Costs - Labour)
    const directCashContribution = roundINR(collectedRevenue - totalDirectCashCost);
    const cashContribution =
      employeeAllocatedCost !== null
        ? roundINR(collectedRevenue - totalDirectCashCost - employeeAllocatedCost)
        : null;
    const cashMarginPct =
      cashContribution !== null && collectedRevenue > 0
        ? roundINR((cashContribution / collectedRevenue) * 100)
        : null;

    // B. Accrual Contribution (Net Invoiced Excl. GST - Accrued Direct Expenses - Accrued Freelancers - Labour)
    const directAccrualContribution = roundINR(
      netInvoicedRevenueExclGst - totalDirectAccrualCost
    );
    const accrualContribution =
      employeeAllocatedCost !== null
        ? roundINR(netInvoicedRevenueExclGst - totalDirectAccrualCost - employeeAllocatedCost)
        : null;
    const accrualMarginPct =
      accrualContribution !== null && netInvoicedRevenueExclGst > 0
        ? roundINR((accrualContribution / netInvoicedRevenueExclGst) * 100)
        : null;

    const isContributionComplete = employeeAllocationTag !== 'NOT_AVAILABLE';
    const missingDataWarnings: string[] = [];
    if (employeeAllocationTag === 'NOT_AVAILABLE') {
      missingDataWarnings.push(
        'Employee labour cost allocation is NOT_AVAILABLE — full contribution & margin cannot be verified.'
      );
    }
    if (collectedRevenue === 0 && netInvoicedRevenueExclGst > 0) {
      missingDataWarnings.push(
        `No cash collected yet (₹0 collected vs ₹${netInvoicedRevenueExclGst.toLocaleString('en-IN')} net invoiced excl. GST).`
      );
    }
    if (totalDirectAccrualCost === 0 && totalDirectCashCost === 0) {
      missingDataWarnings.push('No direct expenses or freelancer costs linked to this client.');
    }

    const marketingCostTag: CostProvenanceTag = 'ACTUAL';
    const overallCostTag: CostProvenanceTag =
      employeeAllocationTag === 'NOT_AVAILABLE'
        ? 'NOT_AVAILABLE'
        : employeeAllocationTag === 'ESTIMATED'
        ? 'ESTIMATED'
        : 'ACTUAL';

    return {
      clientId: cli.id,
      clientName: cli.companyName,
      revenueBasisLabel: 'Dual (Cash & Accrual Separated)',
      invoicedRevenue,
      netInvoicedRevenueExclGst,
      gstChargedInvoiced,
      collectedRevenue,
      collectedRevenueExclGst,
      outstandingReceivables,
      employeeAllocatedCost,
      freelancerCost,
      accruedFreelancerCost,
      marketingProductionCost,
      paidMarketingProductionCost,
      campaignBudgetEstimate,
      otherDirectCost,
      paidOtherDirectCost,
      totalAllocatedCost,
      totalDirectCashCost,
      totalDirectAccrualCost,
      cashContribution,
      cashMarginPct,
      directCashContribution,
      accrualContribution,
      accrualMarginPct,
      directAccrualContribution,
      clientContribution: cashContribution,
      contributionMarginPct: cashMarginPct,
      isContributionComplete,
      missingDataWarnings,
      employeeAllocationTag,
      marketingCostTag,
      overallCostTag,
      allocationMethod:
        employeeAllocationTag === 'ESTIMATED'
          ? 'Actual + Configured Employee Allocation'
          : 'Actual Direct Only',
      isIncompleteOrEstimated: true,
    };
  });
}

export function computeProjectProfitability(
  snap: RawFinanceSnapshot,
  includeLabourEstimates = true,
  allocationConfig: EmployeeAllocationConfig = { method: 'timesheet_hours', hourlyRateInr: 650 }
): ProjectProfitabilityDetail[] {
  const validInvoices = snap.invoices.filter((i) => i.status !== 'Cancelled');
  const allocatedExpenseIds = new Set<string>();
  const allocatedFreelancerIds = new Set<string>();

  return snap.projects.map((p) => {
    const pInvs = validInvoices.filter((i) => i.projectId === p.id);
    const invoicedAmount = roundINR(pInvs.reduce((s, i) => s + i.totalAmount, 0));
    const collectedAmount = roundINR(pInvs.reduce((s, i) => s + i.amountPaid, 0));

    let marketingProductionCost = 0;
    let otherProjectExpenses = 0;
    for (const e of snap.expenses) {
      if (e.projectId !== p.id || (e.status !== 'Paid' && e.status !== 'Approved')) continue;
      if (allocatedExpenseIds.has(e.id)) continue;
      allocatedExpenseIds.add(e.id);
      if (e.category === 'Marketing' || e.category === 'Advertising') {
        marketingProductionCost = roundINR(marketingProductionCost + e.amount);
      } else {
        otherProjectExpenses = roundINR(otherProjectExpenses + e.amount);
      }
    }

    let freelancerCost = 0;
    for (const f of snap.freelancerContracts) {
      if (f.projectId !== p.id) continue;
      if (allocatedFreelancerIds.has(f.id)) continue;
      allocatedFreelancerIds.add(f.id);
      freelancerCost = roundINR(freelancerCost + f.amountPaid);
    }

    // Campaign budgets are tracked separately as estimates, never added to actual project expenditure
    const campaignBudgetEstimate = roundINR(
      snap.campaigns.filter((c) => c.projectId === p.id).reduce((s, c) => s + c.budgetInr, 0)
    );

    // Strictly use project-specific timesheets (never org-wide timesheets or 25% budget caps)
    const projectTimesheetHours = snap.timesheets
      .filter((t) => (t as TimesheetRecord & { projectId?: string }).projectId === p.id)
      .reduce((s, t) => s + t.totalMinutes / 60, 0);

    let employeeLabourCost: number | null = null;
    let labourCostStatus: CostProvenanceTag = 'NOT_AVAILABLE';
    if (includeLabourEstimates && allocationConfig.method !== 'none' && projectTimesheetHours > 0) {
      employeeLabourCost = roundINR(projectTimesheetHours * (allocationConfig.hourlyRateInr ?? 650));
      labourCostStatus = 'ESTIMATED';
    }

    const actualDirectCosts = roundINR(otherProjectExpenses + freelancerCost + marketingProductionCost);
    const totalCost = roundINR(actualDirectCosts + (employeeLabourCost ?? 0));
    const budgetUtilizationPct =
      p.estimatedBudget > 0 ? roundINR((totalCost / p.estimatedBudget) * 100) : null;
    const remainingBudget = roundINR(p.estimatedBudget - totalCost);

    const basisRevenue = collectedAmount > 0 ? collectedAmount : invoicedAmount;
    const projectContribution = roundINR(basisRevenue - totalCost);
    const projectMarginPct =
      basisRevenue > 0 ? roundINR((projectContribution / basisRevenue) * 100) : null;

    const flags: string[] = [];
    if (p.estimatedBudget > 0 && totalCost > p.estimatedBudget) flags.push('Exceeding Budget');
    if (projectMarginPct !== null && projectMarginPct < 25) flags.push('Low Margin');
    if (invoicedAmount - collectedAmount > 0) flags.push('Pending Collections');
    if (budgetUtilizationPct !== null && budgetUtilizationPct > 90) flags.push('High Cost');
    if (labourCostStatus === 'NOT_AVAILABLE') flags.push('Labour Cost Not Available');

    return {
      projectId: p.id,
      projectCode: p.projectCode,
      projectName: p.name,
      clientId: p.clientId,
      clientName: p.clientName,
      estimatedRevenue: p.agreedValue,
      invoicedAmount,
      collectedAmount,
      estimatedBudget: p.estimatedBudget,
      actualDirectCosts,
      employeeLabourCost,
      labourCostStatus,
      freelancerCost,
      marketingProductionCost,
      campaignBudgetEstimate,
      marketingCostStatus: 'ACTUAL',
      otherProjectExpenses,
      totalCost,
      budgetUtilizationPct,
      remainingBudget,
      projectContribution,
      projectMarginPct,
      flags,
      costProvenance:
        labourCostStatus === 'ESTIMATED'
          ? 'Actual + Timesheet Labour'
          : 'Actual Direct (Labour Not Available)',
    };
  });
}

export function generateDeterministicRecommendations(
  snap: RawFinanceSnapshot
): Omit<CostOptimizationRecommendation, 'id' | 'status' | 'generatedAt' | 'updatedAt'>[] {
  const recs: Omit<CostOptimizationRecommendation, 'id' | 'status' | 'generatedAt' | 'updatedAt'>[] =
    [];
  const projects = computeProjectProfitability(snap, true);
  const clients = computeClientProfitability(snap, true);
  const expIntel = computeExpenseIntelligence(snap);

  for (const p of projects) {
    if (p.estimatedBudget > 0 && p.totalCost > p.estimatedBudget) {
      const overrun = roundINR(p.totalCost - p.estimatedBudget);
      recs.push({
        recommendationCode: `OPT-PRJ-${p.projectCode}`,
        ruleKey: `project-overrun-${p.projectId}`,
        title: `${p.projectName} exceeded its estimated budget by ₹${overrun.toLocaleString('en-IN')}`,
        explanation: `Total allocated & direct project cost (₹${p.totalCost.toLocaleString('en-IN')}) exceeded the estimated budget (₹${p.estimatedBudget.toLocaleString('en-IN')}). Review scope creep and unbilled hours.`,
        supportingRecords: [
          {
            type: 'project',
            id: p.projectId,
            label: `${p.projectCode} Budget vs Cost`,
            amountInr: overrun,
          },
        ],
        estimatedSavingsInr: overrun,
        calculationMethodology: 'totalProjectCost - estimatedBudget (Actual Direct + Estimated Labour)',
        confidenceLevel: 'High',
        priority: overrun > 25000 ? 'Critical' : 'High',
      });
    }
  }

  for (const dupGroup of expIntel.potentialDuplicates) {
    const extraCost = roundINR(dupGroup.items.slice(1).reduce((s, r) => s + r.amountInr, 0));
    recs.push({
      recommendationCode: `OPT-DUP-${dupGroup.vendor.slice(0, 4).toUpperCase()}`,
      ruleKey: `duplicate-vendor-${dupGroup.vendor.toLowerCase()}`,
      title: `Potential duplicate recurring subscriptions detected for ${dupGroup.vendor}`,
      explanation: `${dupGroup.items.length} active recurring commitments flagged (${dupGroup.evidence}). Verify whether seats or plans can be consolidated.`,
      supportingRecords: dupGroup.items.map((d) => ({
        type: 'recurring_expense',
        id: d.id,
        label: d.expenseName,
        amountInr: d.amountInr,
      })),
      estimatedSavingsInr: extraCost,
      calculationMethodology: `Multi-factor duplicate check (${dupGroup.evidence})`,
      confidenceLevel: dupGroup.confidenceLevel,
      priority: 'Medium',
    });
  }

  const positiveClients = clients.filter((c) => c.contributionMarginPct !== null);
  if (positiveClients.length > 0) {
    const lowest = [...positiveClients].sort(
      (a, b) => (a.contributionMarginPct ?? 0) - (b.contributionMarginPct ?? 0)
    )[0];
    if ((lowest.contributionMarginPct ?? 100) < 40) {
      const costTotal = lowest.totalAllocatedCost ?? lowest.totalDirectAccrualCost;
      recs.push({
        recommendationCode: `OPT-CLI-${lowest.clientId.slice(0, 6).toUpperCase()}`,
        ruleKey: `low-margin-client-${lowest.clientId}`,
        title: `${lowest.clientName} has a lower contribution margin (${lowest.contributionMarginPct}%)`,
        explanation: `Estimated servicing and direct costs total ₹${costTotal.toLocaleString('en-IN')} against revenue of ₹${(lowest.collectedRevenue || lowest.netInvoicedRevenueExclGst).toLocaleString('en-IN')}. Consider retainer repricing or scope tightening.`,
        supportingRecords: [
          {
            type: 'client',
            id: lowest.clientId,
            label: lowest.clientName,
            amountInr: costTotal,
          },
        ],
        estimatedSavingsInr: roundINR(costTotal * 0.15),
        calculationMethodology: '15% servicing cost optimization benchmark on low-margin client',
        confidenceLevel: 'Low',
        priority: 'Medium',
      });
    }
  }

  if (snap.recurringExpenses.length > 0) {
    const annualSub = expIntel.recurringAnnual;
    recs.push({
      recommendationCode: 'OPT-REC-ANNUAL',
      ruleKey: 'recurring-annual-audit',
      title: `Audit ₹${expIntel.recurringMonthly.toLocaleString('en-IN')}/mo (₹${annualSub.toLocaleString('en-IN')}/yr) in recurring commitments`,
      explanation:
        'Reviewing annual billing discounts and active seat counts on top recurring tools typically yields 8–12% savings without service disruption.',
      supportingRecords: snap.recurringExpenses.map((r) => ({
        type: 'recurring_expense',
        id: r.id,
        label: `${r.expenseName} (${r.billingCycle})`,
        amountInr: r.amount,
      })),
      estimatedSavingsInr: roundINR(expIntel.recurringMonthly * 0.1),
      calculationMethodology: '10% annualization & seat optimization estimate on recurring_expenses',
      confidenceLevel: 'Medium',
      priority: 'Low',
    });
  }

  return recs;
}

export function computeForecastScenarios(snap: RawFinanceSnapshot): ForecastScenarioResult[] {
  const window = resolveDateWindow('this_month');
  const kpis = computeFinancialDashboardKpis(snap, window);
  const expIntel = computeExpenseIntelligence(snap);

  const baseInflow = Math.max(kpis.collectedRevenue, kpis.invoicedRevenue * 0.75);
  const baseOutflow = Math.max(
    kpis.monthlyCashOutflow,
    expIntel.recurringMonthly + kpis.payrollCommitted + kpis.totalExpensesPaid
  );
  const sufficientHistory = snap.invoices.length >= 1 || snap.expenses.length >= 1;

  const months = ['Month +1', 'Month +2', 'Month +3'];
  const defs: {
    type: 'Conservative' | 'Expected' | 'Optimistic';
    inMult: number;
    outMult: number;
    assumptions: string;
  }[] = [
    {
      type: 'Conservative',
      inMult: 0.85,
      outMult: 1.05,
      assumptions: 'Assumes 85% collection velocity and +5% operational cost buffer.',
    },
    {
      type: 'Expected',
      inMult: 1.0,
      outMult: 1.0,
      assumptions: 'Projects current monthly run-rate of collections, payroll commitments, and recurring expenses.',
    },
    {
      type: 'Optimistic',
      inMult: 1.15,
      outMult: 0.95,
      assumptions: 'Assumes +15% collection/retainer expansion and 5% cost optimization.',
    },
  ];

  return defs.map((d) => ({
    scenarioType: d.type,
    assumptions: d.assumptions,
    isEstimate: true,
    sufficientHistory,
    entries: months.map((m) => {
      const inflow = roundINR(baseInflow * d.inMult);
      const outflow = roundINR(baseOutflow * d.outMult);
      return {
        monthLabel: m,
        projectedInflowInr: inflow,
        projectedOutflowInr: outflow,
        projectedOperatingProfitInr: roundINR(inflow - outflow),
        isEstimate: true,
      };
    }),
  }));
}

export function answerAiCfoQuestion(
  snap: RawFinanceSnapshot,
  question: string,
  canViewPayroll: boolean
): AiCfoAnswer {
  const q = question.toLowerCase();
  const window = resolveDateWindow('this_month');
  const kpis = computeFinancialDashboardKpis(snap, window);
  const clients = computeClientProfitability(snap, canViewPayroll);
  const projects = computeProjectProfitability(snap, canViewPayroll);
  const expIntel = computeExpenseIntelligence(snap);
  const recs = generateDeterministicRecommendations(snap);
  const forecasts = computeForecastScenarios(snap);

  const missingDataNotes: string[] = [];
  if (kpis.availableCashPosition === null) {
    missingDataNotes.push('Opening bank/cash ledger balance is not configured.');
  }
  if (!canViewPayroll) {
    missingDataNotes.push('Confidential payroll figures are excluded for your role.');
  }

  const aiProviderStatus = process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY
    ? 'AI Provider Connected'
    : 'Deterministic Grounded Engine (External LLM Not Configured)';

  if (q.includes('salar') || q.includes('payroll')) {
    if (!canViewPayroll) {
      return {
        question,
        answer: 'Access restricted: Only authorized Admin and Super Admin roles can view organization-wide salary and payroll figures.',
        reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
        calculationExplanation: 'Enforced server-side payroll RBAC.',
        dataSources: ['RBAC Policy'],
        missingDataNotes,
        valueClassification: 'Actual',
        aiProviderStatus,
      };
    }
    return {
      question,
      answer: `Payroll paid in ${window.label} is ₹${kpis.payrollPaid.toLocaleString('en-IN')}, with ₹${kpis.payrollCommitted.toLocaleString('en-IN')} in approved payroll commitments.`,
      reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
      calculationExplanation: 'Sum of payroll_runs.total_paid and total_net_payable for approved/paid runs.',
      dataSources: ['payroll_runs'],
      missingDataNotes,
      valueClassification: 'Actual',
      aiProviderStatus,
    };
  }

  if (q.includes('pending') || q.includes('receivable') || q.includes('collect')) {
    return {
      question,
      answer: `Aura Built collected ₹${kpis.collectedRevenue.toLocaleString('en-IN')} in ${window.label}. Total outstanding receivables across unpaid valid invoices stand at ₹${kpis.outstandingReceivables.toLocaleString('en-IN')}.`,
      reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
      calculationExplanation: 'Collected = sum(client_payments.amount_received); Receivables = sum(valid invoices balance_due).',
      dataSources: ['invoices', 'client_payments'],
      missingDataNotes,
      valueClassification: 'Actual',
      aiProviderStatus,
    };
  }

  if (q.includes('client') && q.includes('profit')) {
    const completeClients = clients.filter((c) => c.cashContribution !== null);
    const top = [...completeClients].sort(
      (a, b) => (b.cashContribution ?? 0) - (a.cashContribution ?? 0)
    )[0];
    return {
      question,
      answer: top
        ? `Top client by Cash Contribution is ${top.clientName} at ₹${(top.cashContribution ?? 0).toLocaleString('en-IN')} (${top.cashMarginPct ?? 'N/A'}% cash margin).`
        : 'Client profitability figures are currently incomplete because employee labour allocation is unavailable.',
      reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
      calculationExplanation:
        'Cash Contribution = Collected Revenue - (Paid Direct Expenses + Paid Freelancer Costs + Allocated Labour).',
      dataSources: ['clients', 'invoices', 'client_payments', 'business_expenses', 'freelancer_contracts'],
      missingDataNotes,
      valueClassification: 'Mixed (Actual + Estimated)',
      aiProviderStatus,
    };
  }

  if (q.includes('project') && q.includes('budget')) {
    const over = projects.filter((p) => p.estimatedBudget > 0 && p.totalCost > p.estimatedBudget);
    return {
      question,
      answer:
        over.length > 0
          ? `${over.length} project(s) exceed budget: ${over.map((p) => `${p.projectName} (₹${(p.totalCost - p.estimatedBudget).toLocaleString('en-IN')} over)`).join(', ')}.`
          : 'No active projects currently exceed their estimated budget.',
      reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
      calculationExplanation: 'Compares totalCost (direct expenses + freelancer + labour estimate) against estimatedBudget.',
      dataSources: ['projects', 'business_expenses', 'freelancer_contracts'],
      missingDataNotes,
      valueClassification: 'Mixed (Actual + Estimated)',
      aiProviderStatus,
    };
  }

  if (q.includes('save') || q.includes('cut') || q.includes('optim')) {
    const totalEstSavings = roundINR(recs.reduce((s, r) => s + r.estimatedSavingsInr, 0));
    return {
      question,
      answer: `Identified ${recs.length} evidence-backed cost optimization opportunities with an estimated potential savings of ₹${totalEstSavings.toLocaleString('en-IN')} (requires human review; not actual realized savings).`,
      reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
      calculationExplanation: 'Deterministic rule analysis over project overruns, duplicate vendors, and recurring expenses.',
      dataSources: ['recurring_expenses', 'business_expenses', 'projects'],
      missingDataNotes,
      valueClassification: 'Estimated',
      aiProviderStatus,
    };
  }

  if (q.includes('forecast') || q.includes('next month') || q.includes('expected')) {
    const expected = forecasts.find((f) => f.scenarioType === 'Expected')!.entries[0];
    return {
      question,
      answer: `Expected Month +1 estimate: Projected inflow ₹${expected.projectedInflowInr.toLocaleString('en-IN')}, projected outflow ₹${expected.projectedOutflowInr.toLocaleString('en-IN')}, projected operating profit ₹${expected.projectedOperatingProfitInr.toLocaleString('en-IN')}.`,
      reportingPeriod: 'Next Month Estimate',
      calculationExplanation: 'Run-rate projection from current collections, recurring commitments, and payroll.',
      dataSources: ['client_payments', 'recurring_expenses', 'payroll_runs'],
      missingDataNotes,
      valueClassification: 'Forecast',
      aiProviderStatus,
    };
  }

  if (q.includes('recurring')) {
    return {
      question,
      answer: `Monthly recurring commitment is ₹${expIntel.recurringMonthly.toLocaleString('en-IN')} (₹${expIntel.recurringAnnual.toLocaleString('en-IN')} annualized across ${snap.recurringExpenses.length} tracked subscriptions).`,
      reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
      calculationExplanation: 'Normalizes Monthly, Quarterly (/3), and Annual (/12) recurring_expenses.',
      dataSources: ['recurring_expenses'],
      missingDataNotes,
      valueClassification: 'Actual',
      aiProviderStatus,
    };
  }

  // Default: Profit & Overview
  return {
    question,
    answer: `In ${window.label}, Aura Built collected ₹${kpis.collectedRevenue.toLocaleString('en-IN')} (invoiced ₹${kpis.invoicedRevenue.toLocaleString('en-IN')}), recorded ₹${kpis.monthlyCashOutflow.toLocaleString('en-IN')} in paid cash outflows, resulting in a Net Operating Cash Surplus of ₹${kpis.netOperatingCashSurplus.toLocaleString('en-IN')}.`,
    reportingPeriod: `${window.label} (${window.start} to ${window.end})`,
    calculationExplanation:
      'Net Operating Cash Surplus = Actual Cash Inflows (Collected Revenue) - Actual Cash Outflows (Paid Operating Expenses + Paid Payroll + Paid Freelancer Costs).',
    dataSources: ['invoices', 'client_payments', 'business_expenses', 'payroll_runs', 'freelancer_contracts'],
    missingDataNotes,
    valueClassification: 'Actual',
    aiProviderStatus,
  };
}
