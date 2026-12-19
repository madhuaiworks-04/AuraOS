import assert from 'node:assert/strict';

const BASE = process.env.AURAOS_TEST_URL || 'http://127.0.0.1:3008';

async function req(urlPath, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers['Cookie'] = cookie;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, setCookie };
}

function cookieFrom(setCookie) {
  return setCookie ? setCookie.split(';')[0] : '';
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, status: 'PASS' });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', error: err.message });
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

async function main() {
  // 1. Unauthenticated access rejected
  await test('1. Unauthenticated Phase 05 API requests return 401', async () => {
    for (const p of [
      '/api/invoices',
      '/api/payments',
      '/api/expenses',
      '/api/payroll',
      '/api/finance/reports',
      '/api/freelancer-payments',
      '/api/advances',
      '/api/reimbursements',
      '/api/bonuses',
      '/api/recurring-expenses',
    ]) {
      const r = await req(p);
      assert.equal(r.status, 401, `Expected 401 on ${p}, got ${r.status}`);
    }
  });

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const adminCookie = cookieFrom(adminLogin.setCookie);
  assert.ok(adminCookie, 'Admin login must return session cookie');

  const mgrLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'maya.lin@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const mgrCookie = cookieFrom(mgrLogin.setCookie);
  assert.ok(mgrCookie, 'Manager login must return session cookie');

  const empLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'elena.vance@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const empCookie = cookieFrom(empLogin.setCookie);
  assert.ok(empCookie, 'Employee login must return session cookie');

  // 2. Invoice creation & INR GST math
  let createdInvoiceId = '';
  await test('2. Invoice creation computes INR GST totals accurately', async () => {
    const clientsRes = await req('/api/clients', { cookie: adminCookie });
    const firstClientId = clientsRes.json.clients?.[0]?.id || 'cli-001';
    const inv = await req('/api/invoices', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        clientId: firstClientId,
        invoiceDate: '2026-12-15',
        dueDate: '2026-12-30',
        discountAmount: 1000,
        items: [
          {
            description: 'Instagram Reel Production',
            quantity: 2,
            unitPrice: 10000,
            gstRate: 18,
          },
        ],
      },
    });
    assert.equal(inv.status, 201, `Expected 201, got ${inv.status}: ${JSON.stringify(inv.json)}`);
    createdInvoiceId = inv.json.invoice.id;
    assert.equal(inv.json.invoice.subtotal, 20000);
    assert.equal(inv.json.invoice.taxAmount, 3600);
    assert.equal(inv.json.invoice.totalAmount, 22600);
    assert.equal(inv.json.invoice.balanceDue, 22600);
    assert.equal(inv.json.invoice.currency, 'INR');
  });

  // 3. Partial payment, over-balance rejection, and duplicate transactionReference rejection
  await test('3. Partial payment updates balance, rejects over-payment (400) & duplicate ref (409)', async () => {
    const pay1 = await req('/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: createdInvoiceId,
        amountReceived: 10000,
        paymentMethod: 'UPI',
        transactionReference: 'UTR-PHASE05-001',
      },
    });
    assert.equal(pay1.status, 201);
    assert.equal(pay1.json.invoice.amountPaid, 10000);
    assert.equal(pay1.json.invoice.balanceDue, 12600);
    assert.equal(pay1.json.invoice.status, 'Partially Paid');

    const dup = await req('/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: createdInvoiceId,
        amountReceived: 1000,
        paymentMethod: 'UPI',
        transactionReference: 'UTR-PHASE05-001',
      },
    });
    assert.equal(dup.status, 409);

    const over = await req('/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: createdInvoiceId,
        amountReceived: 50000,
        paymentMethod: 'UPI',
        transactionReference: 'UTR-PHASE05-OVER',
      },
    });
    assert.equal(over.status, 400);
  });

  // 4. Concurrent payment requests with same transactionReference
  await test('4. Concurrent duplicate payment requests allow only one 201 and reject duplicate with 409', async () => {
    const [r1, r2] = await Promise.all([
      req('/api/payments', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          invoiceId: createdInvoiceId,
          amountReceived: 2600,
          paymentMethod: 'Bank Transfer (NEFT/RTGS)',
          transactionReference: 'NEFT-CONCURRENT-99',
        },
      }),
      req('/api/payments', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          invoiceId: createdInvoiceId,
          amountReceived: 2600,
          paymentMethod: 'Bank Transfer (NEFT/RTGS)',
          transactionReference: 'NEFT-CONCURRENT-99',
        },
      }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);
  });

  // 5. Payment reminder scheduling & duplicate rejection
  await test('5. Payment reminder scheduling prevents duplicates (409)', async () => {
    const r1 = await req('/api/reminders', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: createdInvoiceId,
        scheduleStage: '3 days before due date',
        scheduledDate: '2026-12-27',
        channel: 'In-App',
      },
    });
    assert.equal(r1.status, 201);

    const r2 = await req('/api/reminders', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: createdInvoiceId,
        scheduleStage: '3 days before due date',
        scheduledDate: '2026-12-27',
        channel: 'In-App',
      },
    });
    assert.equal(r2.status, 409);
  });

  // 6. Expense submission & admin approval
  await test('6. Expense submission and admin approval workflow', async () => {
    const created = await req('/api/expenses', {
      method: 'POST',
      cookie: empCookie,
      body: {
        description: 'Client Shoot Props',
        category: 'Client Project Expenses',
        vendor: 'Hyderabad Studio Mart',
        amount: 2400,
      },
    });
    assert.equal(created.status, 201);
    const expId = created.json.expense.id;

    const empApprove = await req('/api/expenses', {
      method: 'PATCH',
      cookie: empCookie,
      body: { id: expId, status: 'Approved' },
    });
    assert.equal(empApprove.status, 403);

    const adminApprove = await req('/api/expenses', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { id: expId, status: 'Approved' },
    });
    assert.equal(adminApprove.status, 200);
    assert.equal(adminApprove.json.expense.status, 'Approved');
  });

  // 7. Payroll access control: Manager 403, Employee self-only
  await test('7. Payroll RBAC blocks Manager (403) and scopes Employee to self-only', async () => {
    const mgrRes = await req('/api/payroll', { cookie: mgrCookie });
    assert.equal(mgrRes.status, 403);

    const empRes = await req('/api/payroll', { cookie: empCookie });
    assert.equal(empRes.status, 200);
    for (const run of empRes.json.payrollRuns || []) {
      for (const item of run.items || []) {
        assert.equal(item.employeeId, 'emp-004');
      }
    }

    const empCreate = await req('/api/payroll', {
      method: 'POST',
      cookie: empCookie,
      body: { monthLabel: 'Feb 2027', periodStart: '2027-02-01', periodEnd: '2027-02-28' },
    });
    assert.equal(empCreate.status, 403);
  });

  // 8. Advances, Reimbursements & Payroll Create -> Calculate -> Approve -> Pay
  await test('8. Advance + Reimbursement + Payroll Calculate -> Approve -> Pay', async () => {
    const advReq = await req('/api/advances', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'request', requestedAmount: 6000, purpose: 'Laptop repair', recoveryPerMonth: 2000 },
    });
    assert.equal(advReq.status, 201);
    const advId = advReq.json.advance.id;

    const advApprove = await req('/api/advances', {
      method: 'POST',
      cookie: adminCookie,
      body: { action: 'review', advanceId: advId, approve: true },
    });
    assert.equal(advApprove.status, 200);

    const reimbReq = await req('/api/reimbursements', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'submit', description: 'Client cab fare', category: 'Travel', amount: 850 },
    });
    assert.equal(reimbReq.status, 201);
    const reimbId = reimbReq.json.reimbursement.id;

    const reimbApprove = await req('/api/reimbursements', {
      method: 'POST',
      cookie: adminCookie,
      body: { action: 'review', reimbursementId: reimbId, decision: 'Approved' },
    });
    assert.equal(reimbApprove.status, 200);

    const runRes = await req('/api/payroll', {
      method: 'POST',
      cookie: adminCookie,
      body: { monthLabel: 'January 2027', periodStart: '2027-01-01', periodEnd: '2027-01-31' },
    });
    assert.equal(runRes.status, 201);
    const runId = runRes.json.payrollRun.id;

    const calcRes = await req(`/api/payroll/${runId}/calculate`, {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(calcRes.status, 200);
    assert.equal(calcRes.json.payrollRun.status, 'Calculated');
    const elenaItem = calcRes.json.payrollRun.items.find((i) => i.employeeId === 'emp-004');
    assert.ok(elenaItem, 'Elena payroll item must be calculated');
    assert.ok(elenaItem.advanceRecovery >= 2000, 'Advance recovery should be included');
    assert.ok(elenaItem.reimbursementsAmount >= 850, 'Approved reimbursement should be included');

    const appRes = await req(`/api/payroll/${runId}/approve`, {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(appRes.status, 200);
    assert.equal(appRes.json.payrollRun.status, 'Approved');

    const payRes = await req(`/api/payroll/${runId}/pay`, {
      method: 'POST',
      cookie: adminCookie,
      body: { payrollItemId: elenaItem.id, amount: elenaItem.netPayable },
    });
    assert.equal(payRes.status, 200);
  });

  // 9. Freelancer payment & over-balance rejection
  await test('9. Freelancer payment updates balance and rejects over-payment (400)', async () => {
    const listRes = await req('/api/freelancer-payments', { cookie: adminCookie });
    assert.equal(listRes.status, 200);
    const contract = listRes.json.contracts[0];
    assert.ok(contract, 'Seeded freelancer contract expected');
    const remaining = contract.agreedAmount - contract.amountPaid;

    const overRes = await req('/api/freelancer-payments', {
      method: 'POST',
      cookie: adminCookie,
      body: { contractId: contract.id, amount: remaining + 5000 },
    });
    assert.equal(overRes.status, 400);

    const okRes = await req('/api/freelancer-payments', {
      method: 'POST',
      cookie: adminCookie,
      body: { contractId: contract.id, amount: Math.min(1000, remaining) },
    });
    assert.equal(okRes.status, 200);
  });

  // 10. Financial reports RBAC & consistency
  await test('10. Financial reports restricted to Admins and reflect collected cash', async () => {
    const empRep = await req('/api/finance/reports', { cookie: empCookie });
    assert.equal(empRep.status, 403);

    const adminRep = await req('/api/finance/reports', { cookie: adminCookie });
    assert.equal(adminRep.status, 200);
    assert.ok(adminRep.json.collectedRevenue >= 12600);
    assert.ok(Array.isArray(adminRep.json.projectProfitability));
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nPhase 05 Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
