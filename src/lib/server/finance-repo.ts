import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/client';
import { EmployeeProfile } from '@/types/aura';
import {
  BonusRecord,
  BusinessExpenseRecord,
  ClientPaymentRecord,
  EmployeeAdvanceRecord,
  ExpenseCategory,
  ExpenseStatus,
  FreelancerContractRecord,
  InvoiceLineItem,
  InvoiceRecord,
  PaymentReminderItem,
  RecurringExpenseRecord,
  ReimbursementRecord,
} from '@/types/phase05';
import { assertPersistenceReady, listEmployeesRepo } from './workforce-repo';
import { listClientsRepo, listProjectsBundleRepo } from './crm-repo';
import { readFinanceDb, writeFinanceDb } from './finance-store';

// Safe 2-decimal monetary rounding (paise precision, never raw float drift)
export function roundMoney(val: number): number {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

let financeDevQueue: Promise<unknown> = Promise.resolve();
export function withFinanceDevLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = financeDevQueue.then(() => fn());
  financeDevQueue = next.catch(() => undefined);
  return next;
}

export function computeInvoiceTotals(
  rawItems: { description: string; hsnSacCode?: string; quantity: number; unitPrice: number; gstRate: number }[],
  discountAmount = 0
): {
  items: InvoiceLineItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
} {
  let subtotal = 0;
  let taxAmount = 0;
  const items: InvoiceLineItem[] = rawItems.map((it) => {
    const qty = roundMoney(it.quantity);
    const price = roundMoney(it.unitPrice);
    const rate = roundMoney(it.gstRate);
    const lineSubtotal = roundMoney(qty * price);
    const lineTax = roundMoney((lineSubtotal * rate) / 100);
    const lineTotal = roundMoney(lineSubtotal + lineTax);
    subtotal = roundMoney(subtotal + lineSubtotal);
    taxAmount = roundMoney(taxAmount + lineTax);
    return {
      id: `ii-${crypto.randomUUID().slice(0, 6)}`,
      description: it.description.trim(),
      hsnSacCode: it.hsnSacCode?.trim(),
      quantity: qty,
      unitPrice: price,
      gstRate: rate,
      lineSubtotal,
      lineTax,
      lineTotal,
    };
  });
  const safeDiscount = Math.min(subtotal, Math.max(0, roundMoney(discountAmount)));
  const totalAmount = roundMoney(Math.max(0, subtotal - safeDiscount + taxAmount));
  return { items, subtotal, taxAmount, totalAmount };
}

/* ==========================================================================
   INVOICES & CLIENT PAYMENTS
   ========================================================================== */

export async function listInvoicesRepo(): Promise<InvoiceRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [invRes, itemRes, clRes, pRes] = await Promise.all([
      admin.from('invoices').select('*').order('invoice_date', { ascending: false }),
      admin.from('invoice_items').select('*'),
      admin.from('clients').select('id, company_name'),
      admin.from('projects').select('id, name'),
    ]);
    const cMap = new Map<string, string>((clRes.data ?? []).map((c: { id: string; company_name: string }) => [c.id, c.company_name]));
    const pMap = new Map<string, string>((pRes.data ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));

    return (invRes.data ?? []).map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      clientId: inv.client_id,
      clientName: cMap.get(inv.client_id) ?? '',
      projectId: inv.project_id,
      projectName: inv.project_id ? pMap.get(inv.project_id) ?? null : null,
      invoiceDate: inv.invoice_date,
      dueDate: inv.due_date,
      currency: 'INR',
      clientGstin: inv.client_gstin ?? undefined,
      placeOfSupply: inv.place_of_supply ?? undefined,
      items: (itemRes.data ?? [])
        .filter((it) => it.invoice_id === inv.id)
        .map((it) => ({
          id: it.id,
          description: it.description,
          hsnSacCode: it.hsn_sac_code ?? undefined,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unit_price),
          gstRate: Number(it.gst_rate),
          lineSubtotal: Number(it.line_subtotal),
          lineTax: Number(it.line_tax),
          lineTotal: Number(it.line_total),
        })),
      subtotal: Number(inv.subtotal),
      discountAmount: Number(inv.discount_amount),
      taxAmount: Number(inv.tax_amount),
      totalAmount: Number(inv.total_amount),
      amountPaid: Number(inv.amount_paid),
      balanceDue: Number(inv.balance_due),
      paymentTerms: inv.payment_terms ?? 'Net 15',
      notes: inv.notes ?? undefined,
      status: inv.status,
      createdAt: inv.created_at,
      updatedAt: inv.updated_at,
    }));
  }
  return readFinanceDb().invoices;
}

export async function createInvoiceRepo(
  actor: EmployeeProfile,
  input: {
    clientId: string;
    projectId?: string | null;
    invoiceDate?: string;
    dueDate: string;
    clientGstin?: string;
    placeOfSupply?: string;
    paymentTerms?: string;
    discountAmount?: number;
    notes?: string;
    items: { description: string; hsnSacCode?: string; quantity: number; unitPrice: number; gstRate: number }[];
  }
): Promise<InvoiceRecord> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const invoiceDate = input.invoiceDate || now.slice(0, 10);
  if (input.dueDate < invoiceDate) {
    throw new Error('BAD_REQUEST:Due date must be on or after invoice date.');
  }
  if (!input.items || input.items.length === 0) {
    throw new Error('BAD_REQUEST:At least one line item is required.');
  }
  const { items, subtotal, taxAmount, totalAmount } = computeInvoiceTotals(
    input.items,
    input.discountAmount ?? 0
  );

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { count } = await admin.from('invoices').select('*', { count: 'exact', head: true });
    const invoiceNumber = `INV-2026-${String((count ?? 0) + 1).padStart(3, '0')}`;
    const { data, error } = await admin
      .from('invoices')
      .insert({
        invoice_number: invoiceNumber,
        client_id: input.clientId,
        project_id: input.projectId || null,
        invoice_date: invoiceDate,
        due_date: input.dueDate,
        currency: 'INR',
        client_gstin: input.clientGstin?.trim() || null,
        place_of_supply: input.placeOfSupply?.trim() || null,
        subtotal,
        discount_amount: roundMoney(input.discountAmount ?? 0),
        tax_amount: taxAmount,
        total_amount: totalAmount,
        amount_paid: 0,
        balance_due: totalAmount,
        payment_terms: input.paymentTerms || 'Net 15',
        notes: input.notes?.trim() || null,
        status: 'Sent',
        created_by: actor.id,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create invoice.');

    for (const it of items) {
      await admin.from('invoice_items').insert({
        invoice_id: data.id,
        description: it.description,
        hsn_sac_code: it.hsnSacCode || null,
        quantity: it.quantity,
        unit_price: it.unitPrice,
        gst_rate: it.gstRate,
        line_subtotal: it.lineSubtotal,
        line_tax: it.lineTax,
        line_total: it.lineTotal,
      });
    }
    return {
      id: data.id,
      invoiceNumber,
      clientId: data.client_id,
      clientName: '',
      projectId: data.project_id,
      invoiceDate,
      dueDate: data.due_date,
      currency: 'INR',
      items,
      subtotal,
      discountAmount: roundMoney(input.discountAmount ?? 0),
      taxAmount,
      totalAmount,
      amountPaid: 0,
      balanceDue: totalAmount,
      paymentTerms: data.payment_terms,
      status: data.status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withFinanceDevLock(async () => {
    const db = readFinanceDb();
    const [clients, projBundle] = await Promise.all([listClientsRepo(), listProjectsBundleRepo()]);
    const client = clients.find((c) => c.id === input.clientId);
    if (!client) throw new Error('NOT_FOUND:Client not found.');
    const proj = input.projectId ? projBundle.projects.find((p) => p.id === input.projectId) : undefined;

    const inv: InvoiceRecord = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      invoiceNumber: `INV-2026-${String(db.invoices.length + 1).padStart(3, '0')}`,
      clientId: client.id,
      clientName: client.companyName,
      projectId: proj?.id ?? null,
      projectName: proj?.name ?? null,
      invoiceDate,
      dueDate: input.dueDate,
      currency: 'INR',
      clientGstin: input.clientGstin?.trim(),
      placeOfSupply: input.placeOfSupply?.trim(),
      items,
      subtotal,
      discountAmount: roundMoney(input.discountAmount ?? 0),
      taxAmount,
      totalAmount,
      amountPaid: 0,
      balanceDue: totalAmount,
      paymentTerms: input.paymentTerms || 'Net 15',
      notes: input.notes?.trim(),
      status: 'Sent',
      createdAt: now,
      updatedAt: now,
    };
    db.invoices.unshift(inv);
    db.auditLogs.unshift({
      id: `faud-${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'invoice',
      entityId: inv.id,
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'Invoice Created',
      details: `${inv.invoiceNumber} for INR ${inv.totalAmount}`,
      createdAt: now,
    });
    writeFinanceDb(db);
    return inv;
  });
}

export async function listPaymentsRepo(): Promise<ClientPaymentRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data } = await admin.from('client_payments').select('*').order('payment_date', { ascending: false });
    return (data ?? []).map((p) => ({
      id: p.id,
      clientId: p.client_id,
      clientName: '',
      invoiceId: p.invoice_id,
      invoiceNumber: '',
      amountReceived: Number(p.amount_received),
      paymentDate: p.payment_date,
      paymentMethod: p.payment_method,
      transactionReference: p.transaction_reference,
      notes: p.notes ?? undefined,
      isReconciled: p.is_reconciled,
      createdAt: p.created_at,
    }));
  }
  return readFinanceDb().payments;
}

export async function recordClientPaymentRepo(
  actor: EmployeeProfile,
  input: {
    invoiceId: string;
    amountReceived: number;
    paymentDate?: string;
    paymentMethod: ClientPaymentRecord['paymentMethod'];
    transactionReference: string;
    notes?: string;
  }
): Promise<{ payment: ClientPaymentRecord; invoice: InvoiceRecord }> {
  assertPersistenceReady();
  const amount = roundMoney(input.amountReceived);
  if (amount <= 0) throw new Error('BAD_REQUEST:Payment amount must be greater than zero.');
  const txRef = input.transactionReference.trim();
  if (!txRef) throw new Error('BAD_REQUEST:Transaction reference is required.');
  const payDate = input.paymentDate || new Date().toISOString().slice(0, 10);

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin.rpc('record_client_payment_atomic', {
      p_invoice_id: input.invoiceId,
      p_amount: amount,
      p_payment_date: payDate,
      p_payment_method: input.paymentMethod,
      p_transaction_ref: txRef,
      p_actor_id: actor.id,
      p_notes: input.notes || '',
    });
    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error('CONFLICT:Duplicate transaction reference: payment already recorded.');
      }
      const msg = error?.message || '';
      for (const p of ['CONFLICT:', 'BAD_REQUEST:', 'NOT_FOUND:']) {
        if (msg.includes(p)) throw new Error(msg.slice(msg.indexOf(p)));
      }
      throw new Error('Failed to record client payment.');
    }
    const invoices = await listInvoicesRepo();
    const updatedInv = invoices.find((i) => i.id === input.invoiceId)!;
    return {
      payment: {
        id: data.id,
        clientId: data.client_id,
        clientName: updatedInv?.clientName ?? '',
        invoiceId: data.invoice_id,
        invoiceNumber: updatedInv?.invoiceNumber ?? '',
        amountReceived: Number(data.amount_received),
        paymentDate: data.payment_date,
        paymentMethod: data.payment_method,
        transactionReference: data.transaction_reference,
        recordedById: actor.id,
        recordedByName: actor.fullName,
        notes: data.notes ?? undefined,
        isReconciled: data.is_reconciled,
        createdAt: data.created_at,
      },
      invoice: updatedInv,
    };
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    if (db.payments.some((p) => p.transactionReference.toLowerCase() === txRef.toLowerCase())) {
      throw new Error('CONFLICT:Duplicate transaction reference: payment already recorded.');
    }
    const inv = db.invoices.find((i) => i.id === input.invoiceId);
    if (!inv) throw new Error('NOT_FOUND:Invoice not found.');
    if (inv.status === 'Cancelled') {
      throw new Error('CONFLICT:Cannot record payment against a cancelled invoice.');
    }
    if (amount > inv.balanceDue) {
      throw new Error('BAD_REQUEST:Payment amount exceeds invoice balance due.');
    }

    const now = new Date().toISOString();
    const payment: ClientPaymentRecord = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      clientId: inv.clientId,
      clientName: inv.clientName,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      amountReceived: amount,
      paymentDate: payDate,
      paymentMethod: input.paymentMethod,
      transactionReference: txRef,
      recordedById: actor.id,
      recordedByName: actor.fullName,
      notes: input.notes?.trim(),
      isReconciled: false,
      createdAt: now,
    };

    inv.amountPaid = roundMoney(inv.amountPaid + amount);
    inv.balanceDue = roundMoney(Math.max(0, inv.totalAmount - inv.amountPaid));
    inv.status = inv.balanceDue === 0 ? 'Paid' : 'Partially Paid';
    inv.updatedAt = now;

    db.payments.unshift(payment);
    db.auditLogs.unshift({
      id: `faud-${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'invoice',
      entityId: inv.id,
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'Payment Recorded',
      details: `INR ${amount} via ${txRef}`,
      createdAt: now,
    });
    writeFinanceDb(db);
    return { payment, invoice: inv };
  });
}

/* ==========================================================================
   REMINDERS, EXPENSES, FREELANCERS, ADVANCES, REIMBURSEMENTS, BONUSES
   ========================================================================== */

export async function listRemindersRepo(): Promise<PaymentReminderItem[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data } = await admin.from('payment_reminders').select('*').order('scheduled_date');
    return (data ?? []).map((r) => ({
      id: r.id,
      invoiceId: r.invoice_id,
      invoiceNumber: '',
      clientId: r.client_id,
      clientName: '',
      balanceDue: 0,
      scheduleStage: r.schedule_stage,
      scheduledDate: r.scheduled_date,
      channel: r.channel,
      deliveryStatus: r.delivery_status,
      followUpOwnerId: r.follow_up_owner_id,
      conversationNotes: r.conversation_notes ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
  return readFinanceDb().reminders;
}

export async function createReminderRepo(
  actor: EmployeeProfile,
  input: {
    invoiceId: string;
    scheduleStage: string;
    scheduledDate: string;
    channel: 'In-App' | 'Email' | 'WhatsApp';
    conversationNotes?: string;
  }
): Promise<PaymentReminderItem> {
  assertPersistenceReady();
  const now = new Date().toISOString();
  const deliveryStatus =
    input.channel === 'In-App' ? 'Queued' : 'Provider Not Configured';

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: inv } = await admin.from('invoices').select('client_id').eq('id', input.invoiceId).maybeSingle();
    if (!inv) throw new Error('NOT_FOUND:Invoice not found.');
    const { data, error } = await admin
      .from('payment_reminders')
      .insert({
        invoice_id: input.invoiceId,
        client_id: inv.client_id,
        schedule_stage: input.scheduleStage,
        scheduled_date: input.scheduledDate,
        channel: input.channel,
        delivery_status: deliveryStatus,
        follow_up_owner_id: actor.id,
        conversation_notes: input.conversationNotes?.trim() || null,
      })
      .select('*')
      .single();
    if (error || !data) {
      if (error?.code === '23505') throw new Error('CONFLICT:Duplicate reminder schedule.');
      throw new Error('Failed to schedule reminder.');
    }
    return {
      id: data.id,
      invoiceId: data.invoice_id,
      invoiceNumber: '',
      clientId: data.client_id,
      clientName: '',
      balanceDue: 0,
      scheduleStage: data.schedule_stage,
      scheduledDate: data.scheduled_date,
      channel: data.channel,
      deliveryStatus: data.delivery_status,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const inv = db.invoices.find((i) => i.id === input.invoiceId);
    if (!inv) throw new Error('NOT_FOUND:Invoice not found.');
    if (
      db.reminders.some(
        (r) =>
          r.invoiceId === inv.id &&
          r.scheduleStage === input.scheduleStage &&
          r.scheduledDate === input.scheduledDate
      )
    ) {
      throw new Error('CONFLICT:Duplicate reminder already scheduled for this stage and date.');
    }
    const rem: PaymentReminderItem = {
      id: `rem-${crypto.randomUUID().slice(0, 8)}`,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      clientId: inv.clientId,
      clientName: inv.clientName,
      balanceDue: inv.balanceDue,
      scheduleStage: input.scheduleStage,
      scheduledDate: input.scheduledDate,
      channel: input.channel,
      deliveryStatus,
      followUpOwnerId: actor.id,
      followUpOwnerName: actor.fullName,
      conversationNotes: input.conversationNotes?.trim(),
      createdAt: now,
      updatedAt: now,
    };
    db.reminders.unshift(rem);
    writeFinanceDb(db);
    return rem;
  });
}

const EXPENSE_CATEGORY_MAP: Record<string, ExpenseCategory> = {
  salaries: 'Salaries',
  freelancer_payments: 'Freelancer Payments',
  software_subscriptions: 'Software Subscriptions',
  hosting_domains: 'Hosting and Domains',
  api_usage: 'API Usage',
  marketing: 'Marketing',
  advertising: 'Advertising',
  equipment: 'Equipment',
  travel: 'Travel',
  office_expenses: 'Office Expenses',
  client_project_expenses: 'Client Project Expenses',
  miscellaneous: 'Miscellaneous',
};

function toExpenseCategoryId(name?: string): string {
  if (!name) return 'miscellaneous';
  const entry = Object.entries(EXPENSE_CATEGORY_MAP).find(
    ([, label]) => label.toLowerCase() === name.trim().toLowerCase()
  );
  return entry ? entry[0] : 'miscellaneous';
}

function toExpenseCategoryName(id?: string): ExpenseCategory {
  if (!id) return 'Miscellaneous';
  return EXPENSE_CATEGORY_MAP[id] || 'Miscellaneous';
}

async function writeFinanceAuditLog(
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

export async function listExpensesRepo(): Promise<BusinessExpenseRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data, error }, clients, projBundle, emps] = await Promise.all([
      admin.from('business_expenses').select('*').order('created_at', { ascending: false }),
      listClientsRepo(),
      listProjectsBundleRepo(),
      listEmployeesRepo(),
    ]);
    if (error) throw new Error('Failed to load expenses from database.');
    const clientMap = new Map(clients.map((c) => [c.id, c.companyName]));
    const projMap = new Map(projBundle.projects.map((p) => [p.id, p.name]));
    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    return (data ?? []).map((r) => ({
      id: r.id,
      expenseCode: r.expense_code,
      description: r.description,
      category: toExpenseCategoryName(r.category_id),
      vendor: r.vendor,
      amount: Number(r.amount),
      currency: 'INR' as const,
      expenseDate: r.expense_date,
      paymentDate: r.payment_date ?? undefined,
      paymentMethod: r.payment_method ?? undefined,
      clientId: r.client_id ?? null,
      clientName: r.client_id ? clientMap.get(r.client_id) ?? null : null,
      projectId: r.project_id ?? null,
      projectName: r.project_id ? projMap.get(r.project_id) ?? null : null,
      receiptRef: r.receipt_ref ?? undefined,
      recurringExpenseId: r.recurring_expense_id ?? null,
      submittedById: r.submitted_by ?? '',
      submittedByName: r.submitted_by ? empMap.get(r.submitted_by) ?? 'Staff' : 'Staff',
      approvedById: r.approved_by ?? null,
      approvedByName: r.approved_by ? empMap.get(r.approved_by) ?? null : null,
      status: r.status as ExpenseStatus,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
  return readFinanceDb().expenses;
}

export async function createExpenseRepo(
  actor: EmployeeProfile,
  input: Partial<BusinessExpenseRecord>
): Promise<BusinessExpenseRecord> {
  assertPersistenceReady();
  const amount = roundMoney(Number(input.amount ?? 0));
  if (amount <= 0) throw new Error('BAD_REQUEST:Expense amount must be greater than zero.');
  const now = new Date().toISOString();

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { count } = await admin
      .from('business_expenses')
      .select('*', { count: 'exact', head: true });
    const expenseCode = `EXP-${101 + (count ?? 0)}`;
    const [clients, projBundle] = await Promise.all([listClientsRepo(), listProjectsBundleRepo()]);
    const client = input.clientId ? clients.find((c) => c.id === input.clientId) : undefined;
    const proj = input.projectId ? projBundle.projects.find((p) => p.id === input.projectId) : undefined;

    const { data, error } = await admin
      .from('business_expenses')
      .insert({
        expense_code: expenseCode,
        description: input.description!.trim(),
        category_id: toExpenseCategoryId(input.category),
        vendor: input.vendor!.trim(),
        amount,
        currency: 'INR',
        expense_date: input.expenseDate || now.slice(0, 10),
        client_id: client?.id ?? null,
        project_id: proj?.id ?? null,
        receipt_ref: input.receiptRef?.trim() || null,
        submitted_by: actor.id,
        status: 'Submitted',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create expense record.');

    await writeFinanceAuditLog('business_expense', data.id, actor.id, 'Expense Submitted', {
      expenseCode: data.expense_code,
      amount,
      vendor: data.vendor,
    });

    return {
      id: data.id,
      expenseCode: data.expense_code,
      description: data.description,
      category: toExpenseCategoryName(data.category_id),
      vendor: data.vendor,
      amount: Number(data.amount),
      currency: 'INR',
      expenseDate: data.expense_date,
      clientId: data.client_id ?? null,
      clientName: client?.companyName ?? null,
      projectId: data.project_id ?? null,
      projectName: proj?.name ?? null,
      receiptRef: data.receipt_ref ?? undefined,
      submittedById: actor.id,
      submittedByName: actor.fullName,
      status: data.status as ExpenseStatus,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  return withFinanceDevLock(async () => {
    const db = readFinanceDb();
    const [clients, projBundle] = await Promise.all([listClientsRepo(), listProjectsBundleRepo()]);
    const client = input.clientId ? clients.find((c) => c.id === input.clientId) : undefined;
    const proj = input.projectId ? projBundle.projects.find((p) => p.id === input.projectId) : undefined;
    const exp: BusinessExpenseRecord = {
      id: `exp-${crypto.randomUUID().slice(0, 8)}`,
      expenseCode: `EXP-${101 + db.expenses.length}`,
      description: input.description!.trim(),
      category: input.category || 'Miscellaneous',
      vendor: input.vendor!.trim(),
      amount,
      currency: 'INR',
      expenseDate: input.expenseDate || now.slice(0, 10),
      clientId: client?.id ?? null,
      clientName: client?.companyName ?? null,
      projectId: proj?.id ?? null,
      projectName: proj?.name ?? null,
      receiptRef: input.receiptRef?.trim(),
      submittedById: actor.id,
      submittedByName: actor.fullName,
      status: 'Submitted',
      createdAt: now,
      updatedAt: now,
    };
    db.expenses.unshift(exp);
    writeFinanceDb(db);
    return exp;
  });
}

export async function updateExpenseStatusRepo(
  actor: EmployeeProfile,
  id: string,
  status: ExpenseStatus
): Promise<BusinessExpenseRecord | null> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const now = new Date().toISOString();
    const updates: Record<string, unknown> = { status, updated_at: now };
    if (status === 'Approved') updates.approved_by = actor.id;
    if (status === 'Paid') updates.payment_date = now.slice(0, 10);

    const { data, error } = await admin
      .from('business_expenses')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw new Error('Failed to update expense status.');
    if (!data) return null;

    await writeFinanceAuditLog('business_expense', data.id, actor.id, `Expense ${status}`, {
      expenseCode: data.expense_code,
      status,
    });

    const all = await listExpensesRepo();
    return all.find((e) => e.id === data.id) ?? null;
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const exp = db.expenses.find((e) => e.id === id);
    if (!exp) return null;
    exp.status = status;
    if (status === 'Approved') {
      exp.approvedById = actor.id;
      exp.approvedByName = actor.fullName;
    }
    if (status === 'Paid') {
      exp.paymentDate = new Date().toISOString().slice(0, 10);
    }
    exp.updatedAt = new Date().toISOString();
    writeFinanceDb(db);
    return exp;
  });
}

export async function listFreelancerContractsRepo(): Promise<FreelancerContractRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data, error }, emps, projBundle] = await Promise.all([
      admin.from('freelancer_contracts').select('*').order('created_at', { ascending: false }),
      listEmployeesRepo(),
      listProjectsBundleRepo(),
    ]);
    if (error) throw new Error('Failed to load freelancer contracts from database.');
    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    const projMap = new Map(projBundle.projects.map((p) => [p.id, p.name]));
    return (data ?? []).map((r) => ({
      id: r.id,
      contractCode: r.contract_code,
      freelancerId: r.freelancer_id,
      freelancerName: empMap.get(r.freelancer_id) ?? 'Freelancer',
      projectId: r.project_id ?? null,
      projectName: r.project_id ? projMap.get(r.project_id) ?? null : null,
      paymentModel: r.payment_model,
      agreedAmount: Number(r.agreed_amount),
      amountPaid: Number(r.amount_paid),
      dueDate: r.due_date,
      status: r.status,
    }));
  }
  return readFinanceDb().freelancerContracts;
}

export async function recordFreelancerPaymentRepo(
  contractId: string,
  amount: number
): Promise<FreelancerContractRecord> {
  assertPersistenceReady();
  const safeAmt = roundMoney(amount);
  if (safeAmt <= 0) throw new Error('BAD_REQUEST:Amount must be greater than zero.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: c, error: cErr } = await admin
      .from('freelancer_contracts')
      .select('*')
      .eq('id', contractId)
      .maybeSingle();
    if (cErr) throw new Error('Failed to load freelancer contract.');
    if (!c) throw new Error('NOT_FOUND:Freelancer contract not found.');

    const agreed = Number(c.agreed_amount);
    const currentPaid = Number(c.amount_paid);
    const outstanding = roundMoney(agreed - currentPaid);
    if (safeAmt > outstanding) {
      throw new Error('BAD_REQUEST:Payment exceeds outstanding freelancer balance.');
    }

    const nextPaid = roundMoney(currentPaid + safeAmt);
    const nextStatus = nextPaid >= agreed ? 'Paid' : 'Partially Paid';

    const { error: payErr } = await admin.from('freelancer_payments').insert({
      contract_id: c.id,
      amount: safeAmt,
      payment_date: new Date().toISOString().slice(0, 10),
      transaction_reference: `FL-${crypto.randomUUID().slice(0, 12)}`,
    });
    if (payErr) throw new Error('Failed to record freelancer payment.');

    const { error: updErr } = await admin
      .from('freelancer_contracts')
      .update({ amount_paid: nextPaid, status: nextStatus })
      .eq('id', c.id);
    if (updErr) throw new Error('Failed to update freelancer contract balance.');

    await writeFinanceAuditLog('freelancer_payment', c.id, null, 'Freelancer Payment Recorded', {
      contractCode: c.contract_code,
      amount: safeAmt,
      nextPaid,
    });

    const all = await listFreelancerContractsRepo();
    const updated = all.find((f) => f.id === c.id);
    if (!updated) throw new Error('NOT_FOUND:Freelancer contract not found after update.');
    return updated;
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const c = db.freelancerContracts.find((f) => f.id === contractId);
    if (!c) throw new Error('NOT_FOUND:Freelancer contract not found.');
    const outstanding = roundMoney(c.agreedAmount - c.amountPaid);
    if (safeAmt > outstanding) {
      throw new Error('BAD_REQUEST:Payment exceeds outstanding freelancer balance.');
    }
    c.amountPaid = roundMoney(c.amountPaid + safeAmt);
    c.status = c.amountPaid >= c.agreedAmount ? 'Paid' : 'Partially Paid';
    writeFinanceDb(db);
    return c;
  });
}

export async function listAdvancesRepo(): Promise<EmployeeAdvanceRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data, error }, emps] = await Promise.all([
      admin.from('employee_advances').select('*').order('created_at', { ascending: false }),
      listEmployeesRepo(),
    ]);
    if (error) throw new Error('Failed to load advances from database.');
    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    return (data ?? []).map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      employeeName: empMap.get(r.employee_id) ?? 'Employee',
      requestedAmount: Number(r.requested_amount),
      approvedAmount: Number(r.approved_amount),
      outstandingBalance: Number(r.outstanding_balance),
      purpose: r.purpose,
      recoveryPerMonth: Number(r.recovery_per_month),
      status: r.status,
      createdAt: r.created_at,
    }));
  }
  return readFinanceDb().advances;
}

export async function createAdvanceRepo(
  actor: EmployeeProfile,
  requestedAmount: number,
  purpose: string,
  recoveryPerMonth: number
): Promise<EmployeeAdvanceRecord> {
  assertPersistenceReady();
  const amt = roundMoney(requestedAmount);
  if (amt <= 0) throw new Error('BAD_REQUEST:Requested amount must be positive.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('employee_advances')
      .insert({
        employee_id: actor.id,
        requested_amount: amt,
        approved_amount: 0,
        outstanding_balance: 0,
        purpose: purpose.trim(),
        recovery_per_month: roundMoney(recoveryPerMonth),
        status: 'Pending',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create advance request.');

    await writeFinanceAuditLog('employee_advance', data.id, actor.id, 'Advance Requested', {
      requestedAmount: amt,
    });

    return {
      id: data.id,
      employeeId: data.employee_id,
      employeeName: actor.fullName,
      requestedAmount: Number(data.requested_amount),
      approvedAmount: Number(data.approved_amount),
      outstandingBalance: Number(data.outstanding_balance),
      purpose: data.purpose,
      recoveryPerMonth: Number(data.recovery_per_month),
      status: data.status,
      createdAt: data.created_at,
    };
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const adv: EmployeeAdvanceRecord = {
      id: `adv-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: actor.id,
      employeeName: actor.fullName,
      requestedAmount: amt,
      approvedAmount: 0,
      outstandingBalance: 0,
      purpose: purpose.trim(),
      recoveryPerMonth: roundMoney(recoveryPerMonth),
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    db.advances.unshift(adv);
    writeFinanceDb(db);
    return adv;
  });
}

export async function approveAdvanceRepo(id: string, approve: boolean): Promise<EmployeeAdvanceRecord | null> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data: existing, error: fErr } = await admin
      .from('employee_advances')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (fErr) throw new Error('Failed to load advance.');
    if (!existing) return null;

    const reqAmt = Number(existing.requested_amount);
    const updates = approve
      ? { status: 'Approved', approved_amount: reqAmt, outstanding_balance: reqAmt }
      : { status: 'Rejected' };

    const { data, error } = await admin
      .from('employee_advances')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to update advance status.');

    await writeFinanceAuditLog('employee_advance', data.id, null, approve ? 'Advance Approved' : 'Advance Rejected', {
      approvedAmount: Number(data.approved_amount),
    });

    const all = await listAdvancesRepo();
    return all.find((a) => a.id === data.id) ?? null;
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const adv = db.advances.find((a) => a.id === id);
    if (!adv) return null;
    if (approve) {
      adv.status = 'Approved';
      adv.approvedAmount = adv.requestedAmount;
      adv.outstandingBalance = adv.requestedAmount;
    } else {
      adv.status = 'Rejected';
    }
    writeFinanceDb(db);
    return adv;
  });
}

export async function listReimbursementsRepo(): Promise<ReimbursementRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data, error }, emps] = await Promise.all([
      admin.from('reimbursements').select('*').order('created_at', { ascending: false }),
      listEmployeesRepo(),
    ]);
    if (error) throw new Error('Failed to load reimbursements from database.');
    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    return (data ?? []).map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      employeeName: empMap.get(r.employee_id) ?? 'Employee',
      description: r.description,
      category: r.category,
      amount: Number(r.amount),
      submissionDate: r.submission_date,
      approvalStatus: r.approval_status,
      paymentStatus: r.payment_status,
    }));
  }
  return readFinanceDb().reimbursements;
}

export async function createReimbursementRepo(
  actor: EmployeeProfile,
  description: string,
  category: string,
  amount: number
): Promise<ReimbursementRecord> {
  assertPersistenceReady();
  const amt = roundMoney(amount);
  if (amt <= 0) throw new Error('BAD_REQUEST:Amount must be positive.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from('reimbursements')
      .insert({
        employee_id: actor.id,
        description: description.trim(),
        category: category.trim(),
        amount: amt,
        submission_date: new Date().toISOString().slice(0, 10),
        approval_status: 'Pending',
        payment_status: 'Unpaid',
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create reimbursement.');

    await writeFinanceAuditLog('reimbursement', data.id, actor.id, 'Reimbursement Submitted', {
      amount: amt,
    });

    return {
      id: data.id,
      employeeId: data.employee_id,
      employeeName: actor.fullName,
      description: data.description,
      category: data.category,
      amount: Number(data.amount),
      submissionDate: data.submission_date,
      approvalStatus: data.approval_status,
      paymentStatus: data.payment_status,
    };
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const rec: ReimbursementRecord = {
      id: `reim-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: actor.id,
      employeeName: actor.fullName,
      description: description.trim(),
      category: category.trim(),
      amount: amt,
      submissionDate: new Date().toISOString().slice(0, 10),
      approvalStatus: 'Pending',
      paymentStatus: 'Unpaid',
    };
    db.reimbursements.unshift(rec);
    writeFinanceDb(db);
    return rec;
  });
}

export async function listBonusesRepo(): Promise<BonusRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data, error }, emps] = await Promise.all([
      admin.from('bonuses').select('*').order('created_at', { ascending: false }),
      listEmployeesRepo(),
    ]);
    if (error) throw new Error('Failed to load bonuses from database.');
    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    return (data ?? []).map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      employeeName: empMap.get(r.employee_id) ?? 'Employee',
      bonusType: r.bonus_type,
      amount: Number(r.amount),
      reason: r.reason,
      projectId: r.project_id ?? null,
      approvalStatus: r.approval_status,
      paymentStatus: r.payment_status,
      approvalDate: r.approval_date ?? new Date().toISOString().slice(0, 10),
    }));
  }
  return readFinanceDb().bonuses;
}

export async function createBonusRepo(
  input: Partial<BonusRecord>
): Promise<BonusRecord> {
  assertPersistenceReady();
  const amt = roundMoney(Number(input.amount ?? 0));
  if (amt <= 0) throw new Error('BAD_REQUEST:Bonus amount must be positive.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const emps = await listEmployeesRepo();
    const emp = emps.find((e) => e.id === input.employeeId);
    if (!emp) throw new Error('NOT_FOUND:Employee not found.');

    const approvalDate = new Date().toISOString().slice(0, 10);
    const { data, error } = await admin
      .from('bonuses')
      .insert({
        employee_id: emp.id,
        bonus_type: input.bonusType || 'Performance',
        amount: amt,
        reason: input.reason!.trim(),
        project_id: input.projectId ?? null,
        approval_status: 'Approved',
        payment_status: 'Unpaid',
        approval_date: approvalDate,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create bonus.');

    await writeFinanceAuditLog('bonus', data.id, null, 'Bonus Created', {
      employeeId: emp.id,
      amount: amt,
      bonusType: data.bonus_type,
    });

    return {
      id: data.id,
      employeeId: data.employee_id,
      employeeName: emp.fullName,
      bonusType: data.bonus_type,
      amount: Number(data.amount),
      reason: data.reason,
      projectId: data.project_id ?? null,
      approvalStatus: data.approval_status,
      paymentStatus: data.payment_status,
      approvalDate: data.approval_date ?? approvalDate,
    };
  }

  return withFinanceDevLock(async () => {
    const db = readFinanceDb();
    const emps = await listEmployeesRepo();
    const emp = emps.find((e) => e.id === input.employeeId);
    if (!emp) throw new Error('NOT_FOUND:Employee not found.');
    const bonus: BonusRecord = {
      id: `bon-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      bonusType: input.bonusType || 'Performance',
      amount: amt,
      reason: input.reason!.trim(),
      projectId: input.projectId ?? null,
      approvalStatus: 'Approved',
      paymentStatus: 'Unpaid',
      approvalDate: new Date().toISOString().slice(0, 10),
    };
    db.bonuses.unshift(bonus);
    writeFinanceDb(db);
    return bonus;
  });
}

export async function listRecurringExpensesRepo(): Promise<RecurringExpenseRecord[]> {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  if (admin) {
    const [{ data, error }, emps] = await Promise.all([
      admin.from('recurring_expenses').select('*').order('created_at', { ascending: false }),
      listEmployeesRepo(),
    ]);
    if (error) throw new Error('Failed to load recurring expenses from database.');
    const empMap = new Map(emps.map((e) => [e.id, e.fullName]));
    return (data ?? []).map((r) => ({
      id: r.id,
      expenseName: r.expense_name,
      vendor: r.vendor,
      category: toExpenseCategoryName(r.category_id),
      amount: Number(r.amount),
      billingCycle: r.billing_cycle,
      nextDueDate: r.next_due_date,
      autoRenew: Boolean(r.auto_renew),
      ownerName: r.owner_id ? empMap.get(r.owner_id) ?? 'Admin' : 'Admin',
    }));
  }
  return readFinanceDb().recurringExpenses;
}

export async function createRecurringExpenseRepo(
  actor: EmployeeProfile,
  input: Partial<RecurringExpenseRecord>
): Promise<RecurringExpenseRecord> {
  assertPersistenceReady();
  const amt = roundMoney(Number(input.amount ?? 0));
  if (amt <= 0) throw new Error('BAD_REQUEST:Amount must be positive.');

  const admin = getSupabaseAdminClient();
  if (admin) {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await admin
      .from('recurring_expenses')
      .insert({
        expense_name: input.expenseName!.trim(),
        vendor: input.vendor!.trim(),
        category_id: toExpenseCategoryId(input.category || 'Software Subscriptions'),
        amount: amt,
        currency: 'INR',
        billing_cycle: input.billingCycle || 'Monthly',
        start_date: today,
        next_due_date: input.nextDueDate || today,
        auto_renew: Boolean(input.autoRenew),
        owner_id: actor.id,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Failed to create recurring expense.');

    await writeFinanceAuditLog('recurring_expense', data.id, actor.id, 'Recurring Expense Created', {
      expenseName: data.expense_name,
      amount: amt,
    });

    return {
      id: data.id,
      expenseName: data.expense_name,
      vendor: data.vendor,
      category: toExpenseCategoryName(data.category_id),
      amount: Number(data.amount),
      billingCycle: data.billing_cycle,
      nextDueDate: data.next_due_date,
      autoRenew: Boolean(data.auto_renew),
      ownerName: actor.fullName,
    };
  }

  return withFinanceDevLock(() => {
    const db = readFinanceDb();
    const rec: RecurringExpenseRecord = {
      id: `rec-${crypto.randomUUID().slice(0, 8)}`,
      expenseName: input.expenseName!.trim(),
      vendor: input.vendor!.trim(),
      category: input.category || 'Software Subscriptions',
      amount: amt,
      billingCycle: input.billingCycle || 'Monthly',
      nextDueDate: input.nextDueDate!,
      autoRenew: Boolean(input.autoRenew),
      ownerName: actor.fullName,
    };
    db.recurringExpenses.unshift(rec);
    writeFinanceDb(db);
    return rec;
  });
}

export async function getFinancialReportsSummaryRepo() {
  assertPersistenceReady();
  const admin = getSupabaseAdminClient();
  const [invoices, payments, expenses, freelancerContracts, projBundle] = await Promise.all([
    listInvoicesRepo(),
    listPaymentsRepo(),
    listExpensesRepo(),
    listFreelancerContractsRepo(),
    listProjectsBundleRepo(),
  ]);

  let payrollPaid = 0;
  if (admin) {
    const { data: runs } = await admin.from('payroll_runs').select('total_paid');
    payrollPaid = roundMoney((runs ?? []).reduce((s, r) => s + Number(r.total_paid ?? 0), 0));
  } else {
    const db = readFinanceDb();
    payrollPaid = roundMoney(db.payrollRuns.reduce((s, r) => s + r.totalPaid, 0));
  }

  const invoicedRevenue = roundMoney(
    invoices.filter((i) => i.status !== 'Cancelled').reduce((s, i) => s + i.totalAmount, 0)
  );
  const collectedRevenue = roundMoney(
    payments.reduce((s, p) => s + p.amountReceived, 0)
  );
  const outstandingReceivables = roundMoney(
    invoices.filter((i) => i.status !== 'Cancelled').reduce((s, i) => s + i.balanceDue, 0)
  );
  const totalExpenses = roundMoney(
    expenses.filter((e) => e.status === 'Approved' || e.status === 'Paid').reduce((s, e) => s + e.amount, 0)
  );
  const freelancerPaid = roundMoney(
    freelancerContracts.reduce((s, f) => s + f.amountPaid, 0)
  );

  const projectProfitability = projBundle.projects.map((p) => {
    const pInvs = invoices.filter((i) => i.projectId === p.id && i.status !== 'Cancelled');
    const pInvIds = new Set(pInvs.map((i) => i.id));
    const pCollected = roundMoney(
      payments.filter((pay) => pInvIds.has(pay.invoiceId)).reduce((s, pay) => s + pay.amountReceived, 0)
    );
    const pInvoiced = roundMoney(pInvs.reduce((s, i) => s + i.totalAmount, 0));
    const pExpenses = roundMoney(
      expenses
        .filter((e) => e.projectId === p.id && (e.status === 'Approved' || e.status === 'Paid'))
        .reduce((s, e) => s + e.amount, 0)
    );
    const pFreelancer = roundMoney(
      freelancerContracts.filter((f) => f.projectId === p.id).reduce((s, f) => s + f.amountPaid, 0)
    );
    const totalCost = roundMoney(pExpenses + pFreelancer);
    return {
      projectId: p.id,
      projectCode: p.projectCode,
      projectName: p.name,
      clientName: p.clientName,
      agreedRevenue: p.agreedValue,
      invoicedAmount: pInvoiced,
      collectedRevenue: pCollected,
      actualExpenses: pExpenses,
      freelancerCost: pFreelancer,
      totalProjectCost: totalCost,
      grossProfitCashBasis: roundMoney(pCollected - totalCost),
      outstandingClientBalance: roundMoney(Math.max(0, pInvoiced - pCollected)),
    };
  });

  return {
    invoicedRevenue,
    collectedRevenue,
    outstandingReceivables,
    totalExpenses,
    payrollPaid,
    freelancerPaid,
    netCashProfit: roundMoney(collectedRevenue - totalExpenses - payrollPaid - freelancerPaid),
    projectProfitability,
  };
}
