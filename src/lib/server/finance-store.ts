import fs from 'fs';
import path from 'path';
import {
  BonusRecord,
  BusinessExpenseRecord,
  ClientPaymentRecord,
  EmployeeAdvanceRecord,
  FinanceAuditLog,
  FreelancerContractRecord,
  InvoiceRecord,
  PaymentReminderItem,
  PayrollRunRecord,
  RecurringExpenseRecord,
  ReimbursementRecord,
  SalaryAgreementRecord,
} from '@/types/phase05';

export interface FinanceDatabase {
  invoices: InvoiceRecord[];
  payments: ClientPaymentRecord[];
  reminders: PaymentReminderItem[];
  expenses: BusinessExpenseRecord[];
  salaryAgreements: SalaryAgreementRecord[];
  payrollRuns: PayrollRunRecord[];
  freelancerContracts: FreelancerContractRecord[];
  advances: EmployeeAdvanceRecord[];
  reimbursements: ReimbursementRecord[];
  bonuses: BonusRecord[];
  recurringExpenses: RecurringExpenseRecord[];
  auditLogs: FinanceAuditLog[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'auraos-finance.json');

function buildInitialFinanceSeed(): FinanceDatabase {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const invoices: InvoiceRecord[] = [
    {
      id: 'inv-001',
      invoiceNumber: 'INV-2026-001',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      invoiceDate: '2026-12-01',
      dueDate: '2026-12-16',
      currency: 'INR',
      clientGstin: '27AABCV1234D1Z5',
      placeOfSupply: 'Maharashtra (27)',
      items: [
        {
          id: 'ii-001',
          description: 'Brand Architecture & Design System Retainer',
          hsnSacCode: '998314',
          quantity: 1,
          unitPrice: 200000,
          gstRate: 18,
          lineSubtotal: 200000,
          lineTax: 36000,
          lineTotal: 236000,
        },
      ],
      subtotal: 200000,
      discountAmount: 0,
      taxAmount: 36000,
      totalAmount: 236000,
      amountPaid: 100000,
      balanceDue: 136000,
      paymentTerms: 'Net 15',
      notes: 'Milestone 1 advance received.',
      status: 'Partially Paid',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'inv-002',
      invoiceNumber: 'INV-2026-002',
      clientId: 'cl-002',
      clientName: 'Nexus AI Systems',
      projectId: 'prj-002',
      projectName: 'AI Workflow Automation Pilot',
      invoiceDate: '2026-11-20',
      dueDate: '2026-12-05',
      currency: 'INR',
      items: [
        {
          id: 'ii-002',
          description: 'AI Pipeline Discovery & Architecture',
          hsnSacCode: '998313',
          quantity: 1,
          unitPrice: 150000,
          gstRate: 18,
          lineSubtotal: 150000,
          lineTax: 27000,
          lineTotal: 177000,
        },
      ],
      subtotal: 150000,
      discountAmount: 0,
      taxAmount: 27000,
      totalAmount: 177000,
      amountPaid: 0,
      balanceDue: 177000,
      paymentTerms: 'Net 15',
      status: 'Overdue',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const payments: ClientPaymentRecord[] = [
    {
      id: 'pay-001',
      clientId: 'cl-001',
      clientName: 'Vanguard Retail Group',
      invoiceId: 'inv-001',
      invoiceNumber: 'INV-2026-001',
      amountReceived: 100000,
      paymentDate: '2026-12-03',
      paymentMethod: 'Bank Transfer (NEFT/RTGS)',
      transactionReference: 'UTR-20261203-001',
      recordedById: 'emp-001',
      recordedByName: 'Workspace Administrator',
      notes: 'Initial milestone payment',
      isReconciled: true,
      createdAt: now,
    },
  ];

  const reminders: PaymentReminderItem[] = [
    {
      id: 'rem-001',
      invoiceId: 'inv-002',
      invoiceNumber: 'INV-2026-002',
      clientId: 'cl-002',
      clientName: 'Nexus AI Systems',
      balanceDue: 177000,
      scheduleStage: '7 days overdue',
      scheduledDate: today,
      channel: 'In-App',
      deliveryStatus: 'Scheduled',
      followUpOwnerId: 'emp-002',
      followUpOwnerName: 'Maya Lin',
      conversationNotes: 'Awaiting accounts payable confirmation.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const expenses: BusinessExpenseRecord[] = [
    {
      id: 'exp-001',
      expenseCode: 'EXP-101',
      description: 'Vercel & Supabase Cloud Hosting',
      category: 'Hosting and Domains',
      vendor: 'Vercel Inc.',
      amount: 14500,
      currency: 'INR',
      expenseDate: '2026-12-05',
      paymentDate: '2026-12-05',
      paymentMethod: 'Card',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      submittedById: 'emp-003',
      submittedByName: 'Arjun Rao',
      approvedById: 'emp-001',
      approvedByName: 'Workspace Administrator',
      status: 'Paid',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'exp-002',
      expenseCode: 'EXP-102',
      description: 'AI Model API Usage (December)',
      category: 'API Usage',
      vendor: 'OpenAI / Google Cloud',
      amount: 22000,
      currency: 'INR',
      expenseDate: '2026-12-10',
      projectId: 'prj-002',
      projectName: 'AI Workflow Automation Pilot',
      submittedById: 'emp-003',
      submittedByName: 'Arjun Rao',
      status: 'Submitted',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const salaryAgreements: SalaryAgreementRecord[] = [
    {
      id: 'sal-001',
      employeeId: 'emp-001',
      employeeName: 'Workspace Administrator',
      salaryType: 'Monthly',
      baseSalary: 150000,
      effectiveDate: '2026-01-01',
      paymentFrequency: 'Monthly',
      approvedAllowances: 15000,
      authorizedDeductions: 5000,
      isActive: true,
    },
    {
      id: 'sal-002',
      employeeId: 'emp-002',
      employeeName: 'Maya Lin',
      salaryType: 'Monthly',
      baseSalary: 110000,
      effectiveDate: '2026-01-01',
      paymentFrequency: 'Monthly',
      approvedAllowances: 10000,
      authorizedDeductions: 3500,
      isActive: true,
    },
    {
      id: 'sal-003',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      salaryType: 'Monthly',
      baseSalary: 125000,
      effectiveDate: '2026-01-01',
      paymentFrequency: 'Monthly',
      approvedAllowances: 12000,
      authorizedDeductions: 4000,
      isActive: true,
    },
    {
      id: 'sal-004',
      employeeId: 'emp-004',
      employeeName: 'Elena Vance',
      salaryType: 'Monthly',
      baseSalary: 85000,
      effectiveDate: '2026-01-01',
      paymentFrequency: 'Monthly',
      approvedAllowances: 8000,
      authorizedDeductions: 2500,
      isActive: true,
    },
  ];

  const freelancerContracts: FreelancerContractRecord[] = [
    {
      id: 'fl-001',
      contractCode: 'FL-101',
      freelancerId: 'emp-005',
      freelancerName: 'Noah Sterling',
      projectId: 'prj-001',
      projectName: 'Brand & Digital Platform Architecture',
      paymentModel: 'Milestone-Based',
      agreedAmount: 45000,
      amountPaid: 15000,
      dueDate: '2026-12-22',
      status: 'Partially Paid',
    },
  ];

  const advances: EmployeeAdvanceRecord[] = [
    {
      id: 'adv-001',
      employeeId: 'emp-004',
      employeeName: 'Elena Vance',
      requestedAmount: 20000,
      approvedAmount: 20000,
      outstandingBalance: 20000,
      purpose: 'Equipment relocation',
      recoveryPerMonth: 5000,
      status: 'Approved',
      createdAt: now,
    },
  ];

  const reimbursements: ReimbursementRecord[] = [
    {
      id: 'reim-001',
      employeeId: 'emp-004',
      employeeName: 'Elena Vance',
      description: 'Studio props for Vanguard shoot',
      category: 'Client Project Expenses',
      amount: 3200,
      submissionDate: today,
      approvalStatus: 'Approved',
      paymentStatus: 'Unpaid',
    },
  ];

  const bonuses: BonusRecord[] = [
    {
      id: 'bon-001',
      employeeId: 'emp-003',
      employeeName: 'Arjun Rao',
      bonusType: 'Project Completion',
      amount: 15000,
      reason: 'Early delivery of AI Triage Milestone 1',
      projectId: 'prj-002',
      approvalStatus: 'Approved',
      paymentStatus: 'Unpaid',
      approvalDate: today,
    },
  ];

  const recurringExpenses: RecurringExpenseRecord[] = [
    {
      id: 'rec-001',
      expenseName: 'Google Workspace Business',
      vendor: 'Google Cloud',
      category: 'Software Subscriptions',
      amount: 9800,
      billingCycle: 'Monthly',
      nextDueDate: '2027-01-01',
      autoRenew: true,
      ownerName: 'Workspace Administrator',
    },
    {
      id: 'rec-002',
      expenseName: 'aurabuilt.in Domain & DNS',
      vendor: 'Cloudflare',
      category: 'Hosting and Domains',
      amount: 2400,
      billingCycle: 'Annual',
      nextDueDate: '2027-03-15',
      autoRenew: true,
      ownerName: 'Arjun Rao',
    },
  ];

  return {
    invoices,
    payments,
    reminders,
    expenses,
    salaryAgreements,
    payrollRuns: [],
    freelancerContracts,
    advances,
    reimbursements,
    bonuses,
    recurringExpenses,
    auditLogs: [],
  };
}

export function readFinanceDb(): FinanceDatabase {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON finance store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const seed = buildInitialFinanceSeed();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as FinanceDatabase;
}

export function writeFinanceDb(db: FinanceDatabase): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local JSON finance store is unconditionally disabled in production.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}
