export type PeriodPreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'this_year'
  | 'custom';

export type CostProvenanceTag = 'ACTUAL' | 'ESTIMATED' | 'NOT_AVAILABLE';

export interface EmployeeAllocationConfig {
  method: 'revenue_share' | 'even_split' | 'timesheet_hours' | 'none';
  hourlyRateInr?: number;
  revenueShareFactor?: number;
}

export interface FinancialDashboardKpis {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  invoicedRevenue: number;
  grossInvoicedAmount: number;
  netInvoicedRevenueExclGst: number;
  gstChargedInvoiced: number;
  collectedRevenue: number;
  grossCollectedPayments: number;
  netCollectedRevenueExclGst: number | null;
  gstComponentOfCollected: number | null;
  gstAllocationIncomplete: boolean;
  gstAllocationNote: string;
  outstandingReceivables: number;
  totalExpensesPaid: number;
  totalExpensesApprovedUnpaid: number;
  totalExpensesPending: number;
  payrollPaid: number;
  payrollCommitted: number;
  freelancerPaid: number;
  freelancerCommitted: number;
  operatingExpensesPaid: number;
  grossProfitCashBasis: number;
  netOperatingCashSurplus: number;
  netOperatingProfitCashBasis: number;
  profitMarginPct: number | null;
  monthlyCashInflow: number;
  monthlyCashOutflow: number;
  availableCashPosition: number | null;
  availableCashNote: string;
  previousPeriodCollectedRevenue: number;
  revenueDeltaPct: number | null;
}

export interface ClientProfitabilityItem {
  clientId: string;
  clientName: string;
  revenueBasisLabel: 'Cash Basis (Collected)' | 'Accrual Basis (Net Invoiced Excl. GST)' | 'Dual (Cash & Accrual Separated)';
  invoicedRevenue: number;
  netInvoicedRevenueExclGst: number;
  gstChargedInvoiced: number;
  collectedRevenue: number;
  collectedRevenueExclGst: number | null;
  outstandingReceivables: number;
  employeeAllocatedCost: number | null;
  freelancerCost: number;
  accruedFreelancerCost: number;
  marketingProductionCost: number;
  paidMarketingProductionCost: number;
  campaignBudgetEstimate: number;
  otherDirectCost: number;
  paidOtherDirectCost: number;
  totalAllocatedCost: number | null;
  totalDirectCashCost: number;
  totalDirectAccrualCost: number;
  cashContribution: number | null;
  cashMarginPct: number | null;
  directCashContribution: number;
  accrualContribution: number | null;
  accrualMarginPct: number | null;
  directAccrualContribution: number;
  clientContribution: number | null;
  contributionMarginPct: number | null;
  isContributionComplete: boolean;
  missingDataWarnings: string[];
  employeeAllocationTag: CostProvenanceTag;
  marketingCostTag: CostProvenanceTag;
  overallCostTag: CostProvenanceTag;
  allocationMethod:
    | 'Actual + Estimated Employee Allocation'
    | 'Actual + Configured Employee Allocation'
    | 'Actual Direct Only'
    | 'Estimated Allocation';
  isIncompleteOrEstimated: boolean;
}

export interface ProjectProfitabilityDetail {
  projectId: string;
  projectCode: string;
  projectName: string;
  clientId: string;
  clientName: string;
  estimatedRevenue: number;
  invoicedAmount: number;
  collectedAmount: number;
  estimatedBudget: number;
  actualDirectCosts: number;
  employeeLabourCost: number | null;
  labourCostStatus: CostProvenanceTag;
  freelancerCost: number;
  marketingProductionCost: number;
  campaignBudgetEstimate: number;
  marketingCostStatus: CostProvenanceTag;
  otherProjectExpenses: number;
  totalCost: number;
  budgetUtilizationPct: number | null;
  remainingBudget: number;
  projectContribution: number;
  projectMarginPct: number | null;
  flags: string[];
  costProvenance:
    | 'Actual + Timesheet Labour'
    | 'Actual Direct Only'
    | 'Actual Direct (Labour Not Available)'
    | 'Actual + Estimated Labour';
}

export interface PotentialDuplicateSubscription {
  vendor: string;
  billingCycle: string;
  currency: string;
  confidenceLevel: 'High' | 'Medium';
  evidence: string;
  items: {
    id: string;
    expenseName: string;
    amountInr: number;
    nextDueDate: string;
  }[];
}

export type RecommendationStatus =
  | 'New'
  | 'Under Review'
  | 'Accepted'
  | 'Rejected'
  | 'Implemented';

export interface CostOptimizationRecommendation {
  id: string;
  recommendationCode: string;
  ruleKey: string;
  title: string;
  explanation: string;
  supportingRecords: { type: string; id: string; label: string; amountInr: number }[];
  estimatedSavingsInr: number;
  calculationMethodology: string;
  confidenceLevel: 'Low' | 'Medium' | 'High';
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  status: RecommendationStatus;
  reviewedByName?: string | null;
  reviewNotes?: string | null;
  generatedAt: string;
  updatedAt: string;
}

export interface ForecastScenarioResult {
  scenarioType: 'Conservative' | 'Expected' | 'Optimistic';
  assumptions: string;
  isEstimate: true;
  sufficientHistory: boolean;
  entries: {
    monthLabel: string;
    projectedInflowInr: number;
    projectedOutflowInr: number;
    projectedOperatingProfitInr: number;
    isEstimate: true;
  }[];
}

export interface AiCfoAnswer {
  question: string;
  answer: string;
  reportingPeriod: string;
  calculationExplanation: string;
  dataSources: string[];
  missingDataNotes: string[];
  valueClassification: 'Actual' | 'Estimated' | 'Forecast' | 'Mixed (Actual + Estimated)';
  aiProviderStatus: 'Deterministic Grounded Engine (External LLM Not Configured)' | 'AI Provider Connected';
}

export interface FinancialAuditEvent {
  id: string;
  entityType: string;
  entityId: string;
  actorId?: string | null;
  actorName: string;
  action: string;
  details?: string;
  createdAt: string;
}
