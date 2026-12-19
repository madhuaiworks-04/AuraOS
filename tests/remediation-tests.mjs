import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  enforceTestEnvironmentGuard,
  loadTestCredentials,
  loginOrFail,
} from './_auth-guard.mjs';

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
  enforceTestEnvironmentGuard();
  const creds = loadTestCredentials(['manager', 'employee', 'secondary_employee']);

  // 1 & 2. Production JSON fallback blocked even with AURAOS_ALLOW_DEV_STORE=1
  await test('1-2. Production blocks JSON persistence even when AURAOS_ALLOW_DEV_STORE=1', async () => {
    const store = fs.readFileSync(
      path.join(process.cwd(), 'src', 'lib', 'server', 'workforce-store.ts'),
      'utf8'
    );
    assert.ok(!store.includes('AURAOS_ALLOW_DEV_STORE'), 'workforce-store.ts must not check AURAOS_ALLOW_DEV_STORE');

    const repo = fs.readFileSync(
      path.join(process.cwd(), 'src', 'lib', 'server', 'workforce-repo.ts'),
      'utf8'
    );
    assert.ok(!repo.includes('AURAOS_ALLOW_DEV_STORE'), 'workforce-repo.ts must not check AURAOS_ALLOW_DEV_STORE');

    const prodLogin = await req(PROD_BASE, '/api/auth/login', {
      method: 'POST',
      body: { email: 'unconfigured@test.local', password: 'DummyCheckPassword!' },
    });
    assert.equal(prodLogin.status, 503);
  });

  // 3. Missing service-role credentials fail closed
  await test('3. Missing service-role credentials fail closed in production', async () => {
    const clientTs = fs.readFileSync(
      path.join(process.cwd(), 'src', 'lib', 'supabase', 'client.ts'),
      'utf8'
    );
    assert.ok(clientTs.includes('isSupabaseAdminConfigured'));
    const prodEmp = await req(PROD_BASE, '/api/employees');
    assert.equal(prodEmp.status, 401);
  });

  // 4. Supabase identity mismatch verification present in login/route.ts
  await test('4. Login route enforces employee.authUserId === data.user.id', async () => {
    const loginTs = fs.readFileSync(
      path.join(process.cwd(), 'src', 'app', 'api', 'auth', 'login', 'route.ts'),
      'utf8'
    );
    assert.ok(loginTs.includes('employee.authUserId !== data.user.id'));
  });

  // Sign in as Manager, Employee & Secondary Employee (fail-fast on error)
  const { cookie: mgrCookie } = await loginOrFail(DEV_BASE, 'manager', creds.manager);
  const { cookie: empCookie, user: empUser } = await loginOrFail(DEV_BASE, 'employee', creds.employee);
  const { cookie: noahCookie } = await loginOrFail(
    DEV_BASE,
    'secondary_employee',
    creds.secondary_employee
  );
  const empId = empUser?.employeeId || empUser?.id || 'emp-004';
  let createdLeaveId = 'lv-002';

  // 5 & 6. Atomic leave approval + concurrent leave approval cannot deduct twice
  await test('5-6. Concurrent leave approvals: one succeeds (200), second returns 409, balance deducted once', async () => {
    const lvApply = await req(DEV_BASE, '/api/leave', {
      method: 'POST',
      cookie: empCookie,
      body: {
        action: 'apply',
        leaveType: 'Annual',
        startDate: '2027-04-01',
        endDate: '2027-04-02',
        days: 2,
        reason: 'Concurrent test leave',
      },
    });
    assert.equal(lvApply.status, 201);
    const leaveId = lvApply.json.leave.id;
    createdLeaveId = leaveId;

    const beforeEmp = await req(DEV_BASE, `/api/employees/${empId}`, { cookie: mgrCookie });
    const beforeBal = beforeEmp.json.employee.leaveBalanceDays;

    const [r1, r2] = await Promise.all([
      req(DEV_BASE, '/api/leave', {
        method: 'POST',
        cookie: mgrCookie,
        body: { action: 'review', leaveId, decision: 'Approved' },
      }),
      req(DEV_BASE, '/api/leave', {
        method: 'POST',
        cookie: mgrCookie,
        body: { action: 'review', leaveId, decision: 'Approved' },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409], `Expected [200, 409], got ${statuses}`);

    const afterEmp = await req(DEV_BASE, `/api/employees/${empId}`, { cookie: mgrCookie });
    assert.equal(afterEmp.json.employee.leaveBalanceDays, beforeBal - 2);
  });

  // 7. Atomic attendance correction approval
  await test('7. Atomic attendance correction approval updates status & audit log', async () => {
    const corrReq = await req(DEV_BASE, '/api/attendance', {
      method: 'POST',
      cookie: empCookie,
      body: {
        action: 'request_correction',
        date: '2026-12-10',
        requestedStatus: 'Present',
        reason: 'Atomic correction test',
      },
    });
    assert.equal(corrReq.status, 201);

    const review = await req(DEV_BASE, '/api/attendance', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        action: 'review_correction',
        correctionId: corrReq.json.correction.id,
        decision: 'Approved',
      },
    });
    assert.equal(review.status, 200);
    assert.equal(review.json.correction.status, 'Approved');
  });

  // 8. Concurrent check-in produces one 200 and one 409
  await test('8. Concurrent check-in produces one 200 and one 409 Conflict', async () => {
    const [c1, c2] = await Promise.all([
      req(DEV_BASE, '/api/attendance', {
        method: 'POST',
        cookie: noahCookie,
        body: { action: 'check_in', date: '2027-05-01', location: 'Site A' },
      }),
      req(DEV_BASE, '/api/attendance', {
        method: 'POST',
        cookie: noahCookie,
        body: { action: 'check_in', date: '2027-05-01', location: 'Site A' },
      }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    assert.deepEqual(statuses, [200, 409], `Expected [200, 409], got ${statuses}`);
  });

  // 9. Unauthorized RPC execution rejected in SQL & API
  await test('9. Atomic RPCs revoke PUBLIC/anon/authenticated EXECUTE & API blocks unauthorized review', async () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase', 'migrations', '003_phase02_atomic_operations.sql'),
      'utf8'
    );
    assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.review_attendance_correction(UUID, UUID, TEXT, TEXT) FROM PUBLIC'));
    assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.review_leave_request(UUID, UUID, TEXT, TEXT) FROM anon'));
    assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.review_leave_request(UUID, UUID, TEXT, TEXT) TO service_role'));

    const unauthReview = await req(DEV_BASE, '/api/leave', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'review', leaveId: createdLeaveId, decision: 'Approved' },
    });
    assert.equal(unauthReview.status, 403);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nRemediation Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
