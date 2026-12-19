export type InvoiceStatus =
  | 'Draft'
  | 'Sent'
  | 'Partially Paid'
  | 'Paid'
  | 'Due Soon'
  | 'Overdue'
  | 'Disputed'
  | 'Cancelled';

export interface InvoiceLineItem {
  id: string;
  description: string;
  hsnSacCode?: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  projectId?: string | null;
  projectName?: string | null;
  invoiceDate: string;
  dueDate: string;
  currency: 'INR';
  clientGstin?: string;
  placeOfSupply?: string;
  items: InvoiceLineItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentTerms: string;
  notes?: string;
  status: InvoiceStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClientPaymentRecord {
  id: string;
  clientId: string;
  clientName: string;
  invoiceId: string;
  invoiceNumber: string;
  amountReceived: number;
  paymentDate: string;
  paymentMethod: 'Bank Transfer (NEFT/RTGS)' | 'UPI' | 'Cheque' | 'Card' | 'Cash';
  transactionReference: string;
  paymentProofRef?: string;
  recordedById?: string | null;
  recordedByName?: string | null;
  notes?: string;
  isReconciled: boolean;
  createdAt: string;
}

export interface PaymentReminderItem {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  balanceDue: number;
  scheduleStage: string;
  scheduledDate: string;
  channel: 'In-App' | 'Email' | 'WhatsApp';
  deliveryStatus:
    | 'Scheduled'
    | 'Queued'
    | 'Sent'
    | 'Provider Not Configured'
    | 'Snoozed'
    | 'Resolved';
  followUpOwnerId?: string | null;
  followUpOwnerName?: string | null;
  conversationNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | 'Salaries'
  | 'Freelancer Payments'
  | 'Software Subscriptions'
  | 'Hosting and Domains'
  | 'API Usage'
  | 'Marketing'
  | 'Advertising'
  | 'Equipment'
  | 'Travel'
  | 'Office Expenses'
  | 'Client Project Expenses'
  | 'Miscellaneous';

export type ExpenseStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Paid';

export interface BusinessExpenseRecord {
  id: string;
  expenseCode: string;
  description: string;
  category: ExpenseCategory;
  vendor: string;
  amount: number;
  currency: 'INR';
  expenseDate: string;
  paymentDate?: string | null;
  paymentMethod?: string;
  clientId?: string | null;
  clientName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  receiptRef?: string;
  submittedById?: string | null;
  submittedByName?: string | null;
  approvedById?: string | null;
  approvedByName?: string | null;
  status: ExpenseStatus;
  createdAt: string;
  updatedAt: string;
}

export type SalaryType = 'Monthly' | 'Daily' | 'Hourly' | 'Project-Based' | 'Freelance';

export interface SalaryAgreementRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  salaryType: SalaryType;
  baseSalary: number;
  effectiveDate: string;
  paymentFrequency: string;
  approvedAllowances: number;
  authorizedDeductions: number;
  isActive: boolean;
}

export type PayrollRunStatus =
  | 'Draft'
  | 'Calculated'
  | 'Pending Approval'
  | 'Approved'
  | 'Partially Paid'
  | 'Paid'
  | 'Cancelled';

export interface PayrollItemRecord {
  id: string;
  payrollRunId: string;
  employeeId: string;
  employeeName: string;
  baseSalary: number;
  eligiblePaidDays: number;
  leaveAdjustments: number;
  overtimeAmount: number;
  bonusAmount: number;
  allowancesAmount: number;
  authorizedDeductions: number;
  advanceRecovery: number;
  reimbursementsAmount: number;
  netPayable: number;
  amountPaid: number;
  paymentStatus: 'Pending' | 'Partially Paid' | 'Paid' | 'Cancelled';
}

export interface PayrollRunRecord {
  id: string;
  runCode: string;
  monthLabel: string;
  periodStart: string;
  periodEnd: string;
  status: PayrollRunStatus;
  totalNetPayable: number;
  totalPaid: number;
  approvedByName?: string | null;
  approvedAt?: string | null;
  items: PayrollItemRecord[];
  createdAt: string;
}

export interface FreelancerContractRecord {
  id: string;
  contractCode: string;
  freelancerId: string;
  freelancerName: string;
  projectId?: string | null;
  projectName?: string | null;
  paymentModel: 'Project-Based' | 'Milestone-Based' | 'Hourly' | 'Contract-Based';
  agreedAmount: number;
  amountPaid: number;
  dueDate: string;
  status: 'Pending' | 'Approved' | 'Partially Paid' | 'Paid';
}

export interface EmployeeAdvanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  requestedAmount: number;
  approvedAmount: number;
  outstandingBalance: number;
  purpose: string;
  recoveryPerMonth: number;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Settled';
  createdAt: string;
}

export interface ReimbursementRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  description: string;
  category: string;
  amount: number;
  receiptRef?: string;
  submissionDate: string;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  paymentStatus: 'Unpaid' | 'Paid';
}

export interface BonusRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  bonusType: 'Performance' | 'Project Completion' | 'Special Incentive' | 'Referral' | 'Discretionary';
  amount: number;
  reason: string;
  projectId?: string | null;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  paymentStatus: 'Unpaid' | 'Paid';
  approvalDate?: string | null;
}

export interface RecurringExpenseRecord {
  id: string;
  expenseName: string;
  vendor: string;
  category: ExpenseCategory;
  amount: number;
  billingCycle: 'Monthly' | 'Quarterly' | 'Annual';
  nextDueDate: string;
  autoRenew: boolean;
  ownerName: string;
}

export interface FinanceAuditLog {
  id: string;
  entityType: string;
  entityId: string;
  actorId?: string | null;
  actorName: string;
  action: string;
  details?: string;
  createdAt: string;
}
