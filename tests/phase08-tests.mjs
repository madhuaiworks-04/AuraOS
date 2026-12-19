import assert from 'node:assert/strict';

const DEV_BASE = process.env.AURAOS_DEV_URL || 'http://127.0.0.1:3008';
const PROD_BASE = process.env.AURAOS_PROD_URL || 'http://127.0.0.1:3010';

async function req(base, urlPath, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers['Cookie'] = cookie;
  const res = await fetch(`${base}${urlPath}`, {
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
  // 1. Unauthenticated & Production fail-closed guard
  await test('1. Unauthenticated Phase 08 endpoints return 401 & Prod fails closed', async () => {
    for (const p of [
      '/api/finance/intelligence',
      '/api/finance/intelligence/revenue',
      '/api/finance/intelligence/expenses',
      '/api/finance/intelligence/clients',
      '/api/finance/intelligence/projects',
      '/api/finance/intelligence/workforce-costs',
      '/api/finance/intelligence/cost-optimizer',
      '/api/finance/intelligence/forecast',
      '/api/finance/intelligence/allocations',
    ]) {
      const r = await req(DEV_BASE, p);
      assert.equal(r.status, 401, `Expected 401 on ${p}, got ${r.status}`);
    }
    const prod = await req(PROD_BASE, '/api/finance/intelligence');
    assert.ok(prod.status === 401 || prod.status === 503);
  });

  const adminLogin = await req(DEV_BASE, '/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const adminCookie = cookieFrom(adminLogin.setCookie);

  const mgrLogin = await req(DEV_BASE, '/api/auth/login', {
    method: 'POST',
    body: { email: 'maya.lin@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const mgrCookie = cookieFrom(mgrLogin.setCookie);

  const empLogin = await req(DEV_BASE, '/api/auth/login', {
    method: 'POST',
    body: { email: 'elena.vance@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const empCookie = cookieFrom(empLogin.setCookie);

  // 2. RBAC: Employee isolated (403); Manager blocked from confidential payroll analytics (403)
  await test('2. Financial RBAC isolates employees (403) & blocks Manager from payroll analytics (403)', async () => {
    const empDash = await req(DEV_BASE, '/api/finance/intelligence', { cookie: empCookie });
    assert.equal(empDash.status, 403);

    const mgrWorkforce = await req(DEV_BASE, '/api/finance/intelligence/workforce-costs', {
      cookie: mgrCookie,
    });
    assert.equal(mgrWorkforce.status, 403);

    const adminWorkforce = await req(DEV_BASE, '/api/finance/intelligence/workforce-costs', {
      cookie: adminCookie,
    });
    assert.equal(adminWorkforce.status, 200);
    assert.ok(typeof adminWorkforce.json.totalPaid === 'number');
  });

  // 3. Dashboard KPIs & Partial Payment / Receivables accuracy
  await test('3. Dashboard KPIs distinguish invoiced vs collected revenue & partial payments', async () => {
    const clientsRes = await req(DEV_BASE, '/api/clients', { cookie: adminCookie });
    const clientId = clientsRes.json.clients?.[0]?.id;
    assert.ok(clientId);

    const inv = await req(DEV_BASE, '/api/invoices', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        clientId,
        invoiceDate: new Date().toISOString().slice(0, 10),
        dueDate: '2027-01-15',
        items: [{ description: 'Website Development Sprint', quantity: 1, unitPrice: 10000, gstRate: 18 }],
      },
    });
    assert.equal(inv.status, 201);

    const pay = await req(DEV_BASE, '/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: inv.json.invoice.id,
        amountReceived: 5000,
        paymentMethod: 'UPI',
        transactionReference: `UTR-P08-${Date.now()}`,
      },
    });
    assert.equal(pay.status, 201);

    const dash = await req(DEV_BASE, '/api/finance/intelligence?preset=this_month', {
      cookie: adminCookie,
    });
    assert.equal(dash.status, 200);
    assert.ok(dash.json.kpis.collectedRevenue >= 5000);
    assert.ok(dash.json.kpis.outstandingReceivables >= 6800);
    assert.equal(dash.json.kpis.availableCashPosition, null);
  });

  // 4. Revenue, Expense, Client & Project profitability
  await test('4. Revenue, Expense, Client & Project profitability endpoints return grounded metrics', async () => {
    const rev = await req(DEV_BASE, '/api/finance/intelligence/revenue', { cookie: adminCookie });
    assert.equal(rev.status, 200);
    assert.ok(Array.isArray(rev.json.monthlySeries));

    const exp = await req(DEV_BASE, '/api/finance/intelligence/expenses', { cookie: adminCookie });
    assert.equal(exp.status, 200);
    assert.ok(typeof exp.json.recurringMonthly === 'number');

    const cli = await req(DEV_BASE, '/api/finance/intelligence/clients', { cookie: adminCookie });
    assert.equal(cli.status, 200);
    assert.ok(Array.isArray(cli.json.clients) && cli.json.clients.length > 0);
    assert.equal(cli.json.clients[0].isIncompleteOrEstimated, true);

    const prj = await req(DEV_BASE, '/api/finance/intelligence/projects', { cookie: adminCookie });
    assert.equal(prj.status, 200);
    assert.ok(Array.isArray(prj.json.projects) && prj.json.projects.length > 0);
  });

  // 5. Duplicate cost allocation prevention (409) & audit trail
  await test('5. Duplicate cost allocation rejected (409) and audit event recorded', async () => {
    const dedupeKey = `alloc-dedupe-${Date.now()}`;
    const a1 = await req(DEV_BASE, '/api/finance/intelligence/allocations', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        allocationDedupeKey: dedupeKey,
        sourceType: 'direct_expense',
        sourceRecordId: 'exp-001',
        targetType: 'client',
        targetId: '00000000-0000-0000-0000-000000000001',
        amountInr: 1500,
        isEstimated: false,
      },
    });
    assert.equal(a1.status, 201);

    const a2 = await req(DEV_BASE, '/api/finance/intelligence/allocations', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        allocationDedupeKey: dedupeKey,
        sourceType: 'direct_expense',
        sourceRecordId: 'exp-001',
        targetType: 'client',
        targetId: '00000000-0000-0000-0000-000000000001',
        amountInr: 1500,
        isEstimated: false,
      },
    });
    assert.equal(a2.status, 409);

    const audits = await req(DEV_BASE, '/api/finance/intelligence/allocations', {
      cookie: adminCookie,
    });
    assert.equal(audits.status, 200);
    assert.ok(audits.json.auditEvents.length >= 1);
  });

  // 6. Cost Optimizer human approval workflow & Forecasts
  await test('6. Cost Optimizer generates evidence-backed recommendations & Forecasts are marked estimates', async () => {
    const recs = await req(DEV_BASE, '/api/finance/intelligence/cost-optimizer', {
      cookie: adminCookie,
    });
    assert.equal(recs.status, 200);
    assert.ok(recs.json.recommendations.length > 0);

    const firstId = recs.json.recommendations[0].id;
    const mgrReview = await req(DEV_BASE, '/api/finance/intelligence/cost-optimizer', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { id: firstId, status: 'Accepted' },
    });
    assert.equal(mgrReview.status, 403);

    const adminReview = await req(DEV_BASE, '/api/finance/intelligence/cost-optimizer', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { id: firstId, status: 'Accepted', reviewNotes: 'Approved for Q1 review' },
    });
    assert.equal(adminReview.status, 200);
    assert.equal(adminReview.json.recommendation.status, 'Accepted');

    const fc = await req(DEV_BASE, '/api/finance/intelligence/forecast', {
      cookie: adminCookie,
    });
    assert.equal(fc.status, 200);
    assert.equal(fc.json.scenarios.length, 3);
    assert.ok(fc.json.scenarios.every((s) => s.isEstimate === true));
  });

  // 7. AI CFO grounded responses & salary RBAC
  await test('7. AI CFO answers grounded financial queries & blocks Manager from salary figures', async () => {
    const mgrSalary = await req(DEV_BASE, '/api/finance/intelligence/ai-cfo', {
      method: 'POST',
      cookie: mgrCookie,
      body: { question: 'How much do we spend on salaries?' },
    });
    assert.equal(mgrSalary.status, 200);
    assert.ok(mgrSalary.json.answer.toLowerCase().includes('restricted'));

    const adminProfit = await req(DEV_BASE, '/api/finance/intelligence/ai-cfo', {
      method: 'POST',
      cookie: adminCookie,
      body: { question: 'How much profit did Aura Built make this month?' },
    });
    assert.equal(adminProfit.status, 200);
    assert.ok(adminProfit.json.dataSources.includes('client_payments'));
    assert.ok(adminProfit.json.answer.includes('Net Operating Cash Surplus'));
  });

  // 8. Phase 08.1: GST-exclusive revenue, mixed GST rates (5% & 18%), proportional partial payment GST
  await test('8. Phase 08.1 GST-exclusive revenue & proportional partial-payment GST across 5% and 18% rates', async () => {
    const clientsRes = await req(DEV_BASE, '/api/clients', { cookie: adminCookie });
    const clientId = clientsRes.json.clients?.[0]?.id;
    assert.ok(clientId);
    const today = new Date().toISOString().slice(0, 10);

    const inv5 = await req(DEV_BASE, '/api/invoices', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        clientId,
        invoiceDate: today,
        dueDate: '2027-02-15',
        items: [{ description: 'Advisory 5% GST', quantity: 1, unitPrice: 10000, gstRate: 5 }],
      },
    });
    assert.equal(inv5.status, 201);

    const inv18 = await req(DEV_BASE, '/api/invoices', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        clientId,
        invoiceDate: today,
        dueDate: '2027-02-15',
        items: [{ description: 'Software Dev 18% GST', quantity: 1, unitPrice: 20000, gstRate: 18 }],
      },
    });
    assert.equal(inv18.status, 201);

    const pay5 = await req(DEV_BASE, '/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: inv5.json.invoice.id,
        amountReceived: 5250,
        paymentMethod: 'NEFT',
        transactionReference: `UTR-5PCT-${Date.now()}`,
      },
    });
    assert.equal(pay5.status, 201);

    const pay18 = await req(DEV_BASE, '/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: inv18.json.invoice.id,
        amountReceived: 11800,
        paymentMethod: 'NEFT',
        transactionReference: `UTR-18PCT-${Date.now()}`,
      },
    });
    assert.equal(pay18.status, 201);

    const dash = await req(DEV_BASE, '/api/finance/intelligence?preset=this_month', {
      cookie: adminCookie,
    });
    assert.equal(dash.status, 200);
    const k = dash.json.kpis;
    assert.ok(k.grossInvoicedAmount >= 34100);
    assert.ok(k.gstChargedInvoiced >= 4100);
    assert.ok(
      Math.abs(k.netInvoicedRevenueExclGst + k.gstChargedInvoiced - k.grossInvoicedAmount) < 0.05
    );
    assert.ok(k.netCollectedRevenueExclGst !== null && k.gstComponentOfCollected !== null);
    assert.ok(
      Math.abs(k.netCollectedRevenueExclGst + k.gstComponentOfCollected - k.grossCollectedPayments) < 0.05
    );

    const rev = await req(DEV_BASE, '/api/finance/intelligence/revenue', { cookie: adminCookie });
    assert.equal(rev.status, 200);
    assert.ok(rev.json.totals && rev.json.totals.netInvoicedRevenueExclGst > 0);
  });

  // 9. Phase 08.1: Cash surplus naming & freelancer date-window filtering
  await test('9. Phase 08.1 Cash Surplus naming & freelancer date-window filtering', async () => {
    const flList = await req(DEV_BASE, '/api/freelancer-payments', { cookie: adminCookie });
    assert.equal(flList.status, 200);
    const paidContract = (flList.json.contracts || []).find((c) => c.amountPaid > 0 && c.dueDate);
    assert.ok(paidContract, 'Expected at least one paid freelancer contract with dueDate');

    const inWindow = await req(
      DEV_BASE,
      `/api/finance/intelligence?preset=custom&start=${paidContract.dueDate}&end=${paidContract.dueDate}`,
      { cookie: adminCookie }
    );
    assert.equal(inWindow.status, 200);
    assert.equal(typeof inWindow.json.kpis.netOperatingCashSurplus, 'number');
    assert.ok(inWindow.json.kpis.freelancerPaid >= paidContract.amountPaid);

    const outOfWindow = await req(
      DEV_BASE,
      '/api/finance/intelligence?preset=custom&start=2020-01-01&end=2020-01-31',
      { cookie: adminCookie }
    );
    assert.equal(outOfWindow.status, 200);
    assert.equal(outOfWindow.json.kpis.freelancerPaid, 0);
  });

  // 10. Phase 08.1: Project-specific timesheets (NOT_AVAILABLE when missing) & campaign budget separation
  await test('10. Phase 08.1 Project labour Not Available when no project timesheets & budget separated', async () => {
    const prj = await req(DEV_BASE, '/api/finance/intelligence/projects', { cookie: adminCookie });
    assert.equal(prj.status, 200);
    const p0 = prj.json.projects[0];
    assert.ok(p0);
    assert.equal(p0.employeeLabourCost, null);
    assert.equal(p0.labourCostStatus, 'NOT_AVAILABLE');
    assert.ok(p0.flags.includes('Labour Cost Not Available'));

    const cli = await req(DEV_BASE, '/api/finance/intelligence/clients', { cookie: adminCookie });
    assert.equal(cli.status, 200);
    assert.ok(typeof cli.json.clients[0].campaignBudgetEstimate === 'number');
  });

  // 11. Phase 08.1: Multi-factor recurring duplicate detection (no same-vendor false positives)
  await test('11. Phase 08.1 Recurring duplicate detection avoids same-vendor false positives', async () => {
    await req(DEV_BASE, '/api/recurring-expenses', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        expenseName: 'Figma Design Seats',
        vendor: 'Figma',
        category: 'Software Subscriptions',
        billingCycle: 'Monthly',
        amount: 4500,
        nextDueDate: '2026-12-30',
      },
    });
    await req(DEV_BASE, '/api/recurring-expenses', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        expenseName: 'Figma FigJam Addon',
        vendor: 'Figma',
        category: 'Software Subscriptions',
        billingCycle: 'Monthly',
        amount: 1200,
        nextDueDate: '2026-12-30',
      },
    });
    await req(DEV_BASE, '/api/recurring-expenses', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        expenseName: 'Notion Workspace',
        vendor: 'Notion',
        category: 'Software Subscriptions',
        billingCycle: 'Monthly',
        amount: 2400,
        nextDueDate: '2026-12-30',
      },
    });
    await req(DEV_BASE, '/api/recurring-expenses', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        expenseName: 'Notion Workspace Team',
        vendor: 'Notion',
        category: 'Software Subscriptions',
        billingCycle: 'Monthly',
        amount: 2400,
        nextDueDate: '2026-12-30',
      },
    });

    const exp = await req(DEV_BASE, '/api/finance/intelligence/expenses', { cookie: adminCookie });
    assert.equal(exp.status, 200);
    const vendors = exp.json.potentialDuplicates.map((d) => d.vendor);
    assert.ok(!vendors.includes('Figma'), 'Distinct Figma products should not be flagged');
    assert.ok(vendors.includes('Notion'), 'Matching Notion subscriptions should be flagged');
    const notionDup = exp.json.potentialDuplicates.find((d) => d.vendor === 'Notion');
    assert.ok(notionDup.confidenceLevel && notionDup.evidence);
  });

  // 12. Phase 08.1 Client Profitability: Cash vs Accrual, unpaid/partial/full, mixed GST, missing labour, no 100% fake margin
  await test('12. Client Profitability separates Cash vs Accrual, handles unpaid/partial/mixed GST & never fakes 100% margin when labour N/A', async () => {
    const cliRes = await req(DEV_BASE, '/api/finance/intelligence/clients', { cookie: adminCookie });
    assert.equal(cliRes.status, 200);
    const nexus = cliRes.json.clients.find((c) => c.clientName.includes('Nexus'));
    assert.ok(nexus, 'Nexus AI Systems should exist in seeded clients');
    // Nexus has ₹0 collected and ₹1,50,000 net invoiced (₹1,77,000 gross): must NEVER show 100% margin or ₹1,77,000 as cash profit
    assert.equal(nexus.collectedRevenue, 0);
    assert.equal(nexus.cashMarginPct, null);
    assert.equal(nexus.contributionMarginPct, null);
    assert.equal(nexus.employeeAllocationTag, 'NOT_AVAILABLE');
    assert.equal(nexus.employeeAllocatedCost, null);
    assert.equal(nexus.cashContribution, null);
    assert.equal(nexus.accrualContribution, null);
    assert.equal(nexus.isContributionComplete, false);
    assert.ok(nexus.missingDataWarnings.length > 0);

    // Create a dedicated test client with multiple mixed-GST invoices, partial+full payments, and multiple expenses (Paid + Approved)
    const newCli = await req(DEV_BASE, '/api/clients', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        companyName: `Profitability Audit Corp ${Date.now()}`,
        contactPerson: 'Audit Lead',
        email: `audit-profit-${Date.now()}@example.com`,
        phone: '+91 9876543210',
        businessCategory: 'SaaS',
        status: 'Active',
      },
    });
    assert.equal(newCli.status, 201);
    const cid = newCli.json.client.id;
    const today = new Date().toISOString().slice(0, 10);

    // Invoice 1: ₹10,000 + 5% GST = ₹10,500 (fully paid)
    const invA = await req(DEV_BASE, '/api/invoices', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        clientId: cid,
        invoiceDate: today,
        dueDate: '2027-03-01',
        items: [{ description: 'Audit Consulting 5%', quantity: 1, unitPrice: 10000, gstRate: 5 }],
      },
    });
    assert.equal(invA.status, 201);
    await req(DEV_BASE, '/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: invA.json.invoice.id,
        amountReceived: 10500,
        paymentMethod: 'NEFT',
        transactionReference: `UTR-PA-${Date.now()}`,
      },
    });

    // Invoice 2: ₹20,000 + 18% GST = ₹23,600 (partially paid ₹11,800)
    const invB = await req(DEV_BASE, '/api/invoices', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        clientId: cid,
        invoiceDate: today,
        dueDate: '2027-03-01',
        items: [{ description: 'Platform Dev 18%', quantity: 1, unitPrice: 20000, gstRate: 18 }],
      },
    });
    assert.equal(invB.status, 201);
    await req(DEV_BASE, '/api/payments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        invoiceId: invB.json.invoice.id,
        amountReceived: 11800,
        paymentMethod: 'NEFT',
        transactionReference: `UTR-PB-${Date.now()}`,
      },
    });

    // Expense 1 (Paid) & Expense 2 (Approved unpaid) linked to same client
    const exp1 = await req(DEV_BASE, '/api/expenses', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        description: 'Client Hosting Cost',
        category: 'Hosting and Domains',
        vendor: 'AWS',
        amount: 4000,
        expenseDate: today,
        clientId: cid,
      },
    });
    assert.equal(exp1.status, 201);
    await req(DEV_BASE, '/api/expenses', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { id: exp1.json.expense.id, status: 'Approved' },
    });
    await req(DEV_BASE, '/api/expenses', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { id: exp1.json.expense.id, status: 'Paid' },
    });

    const exp2 = await req(DEV_BASE, '/api/expenses', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        description: 'Client Ad Production Approved Unpaid',
        category: 'Marketing',
        vendor: 'StudioX',
        amount: 2500,
        expenseDate: today,
        clientId: cid,
      },
    });
    assert.equal(exp2.status, 201);
    await req(DEV_BASE, '/api/expenses', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { id: exp2.json.expense.id, status: 'Approved' },
    });

    const cliAfter = await req(DEV_BASE, '/api/finance/intelligence/clients', { cookie: adminCookie });
    assert.equal(cliAfter.status, 200);
    const rec = cliAfter.json.clients.find((c) => c.clientId === cid);
    assert.ok(rec);
    assert.equal(rec.netInvoicedRevenueExclGst, 30000);
    assert.equal(rec.gstChargedInvoiced, 4100);
    assert.equal(rec.collectedRevenue, 22300);
    assert.equal(rec.collectedRevenueExclGst, 20000);
    assert.equal(rec.totalDirectCashCost, 4000);
    assert.equal(rec.totalDirectAccrualCost, 6500);
    assert.equal(rec.directCashContribution, 18300);
    assert.equal(rec.directAccrualContribution, 23500);
    assert.equal(rec.cashContribution, null);
    assert.equal(rec.cashMarginPct, null);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nPhase 08 Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
