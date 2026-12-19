import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  enforceTestEnvironmentGuard,
  loadTestCredentials,
  loginOrFail,
} from './_auth-guard.mjs';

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
  const creds = loadTestCredentials(['admin', 'manager', 'employee', 'secondary_employee']);
  const resetEmail = (process.env.TEST_RESET_EMAIL || creds.secondary_employee.email).trim();

  // 1. Unauthenticated API access
  await test('1. Unauthenticated API access returns 401 across protected endpoints', async () => {
    for (const p of [
      '/api/employees',
      '/api/employees/emp-001',
      '/api/attendance',
      '/api/leave',
      '/api/reports',
    ]) {
      const r = await req(p);
      assert.equal(r.status, 401, `Expected 401 on ${p}, got ${r.status}`);
    }
  });

  // Sign in as Admin, Manager, Employee (fail-fast on error)
  const { cookie: adminCookie } = await loginOrFail(BASE, 'admin', creds.admin);
  const { cookie: mgrCookie } = await loginOrFail(BASE, 'manager', creds.manager);
  const { cookie: empCookie } = await loginOrFail(BASE, 'employee', creds.employee);

  // 2. Employee data isolation
  await test('2. Employee data isolation (only self visible)', async () => {
    const list = await req('/api/employees', { cookie: empCookie });
    assert.equal(list.status, 200);
    assert.equal(list.json.employees.length, 1);
    assert.equal(list.json.employees[0].id, 'emp-004');

    const other = await req('/api/employees/emp-003', { cookie: empCookie });
    assert.equal(other.status, 403);
  });

  // 3. Manager team restrictions & sensitive field stripping
  await test('3. Manager team restrictions and sensitive field stripping', async () => {
    const list = await req('/api/employees', { cookie: mgrCookie });
    assert.equal(list.status, 200);
    const ids = list.json.employees.map((e) => e.id);
    assert.ok(!ids.includes('emp-001'), 'Manager must not see emp-001');
    assert.ok(ids.includes('emp-003'), 'Manager should see direct report emp-003');

    const teamProfile = await req('/api/employees/emp-003', { cookie: mgrCookie });
    assert.equal(teamProfile.status, 200);
    assert.equal(teamProfile.json.employee.address, undefined);
    assert.equal(teamProfile.json.employee.emergencyContactName, undefined);
  });

  // 4. Unauthorized profile editing
  await test('4. Unauthorized profile editing blocked with 403', async () => {
    const patchRes = await req('/api/employees/emp-004', {
      method: 'PATCH',
      cookie: empCookie,
      body: { role: 'super_admin' },
    });
    assert.equal(patchRes.status, 403);
  });

  // 5. Duplicate check-in
  await test('5. Duplicate check-in returns 409 Conflict', async () => {
    const dup = await req('/api/attendance', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'check_in', location: 'Remote' },
    });
    assert.equal(dup.status, 409);
  });

  // 6. Duplicate check-out
  await test('6. First check-out succeeds (200), duplicate check-out returns 409', async () => {
    const out1 = await req('/api/attendance', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'check_out' },
    });
    assert.equal(out1.status, 200);

    const out2 = await req('/api/attendance', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'check_out' },
    });
    assert.equal(out2.status, 409);
  });

  // 7. Invalid checkout (no check-in)
  await test('7. Check-out without active check-in returns 400', async () => {
    const { cookie: noahCookie } = await loginOrFail(
      BASE,
      'secondary_employee',
      creds.secondary_employee
    );
    const invalidOut = await req('/api/attendance', {
      method: 'POST',
      cookie: noahCookie,
      body: { action: 'check_out' },
    });
    assert.equal(invalidOut.status, 400);
  });

  // 8. Self-approval prevention
  await test('8. Manager cannot self-approve own attendance correction or leave', async () => {
    const corrReq = await req('/api/attendance', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        action: 'request_correction',
        requestedStatus: 'Work From Home',
        reason: 'Self approval test',
      },
    });
    assert.equal(corrReq.status, 201);

    const selfApprove = await req('/api/attendance', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        action: 'review_correction',
        correctionId: corrReq.json.correction.id,
        decision: 'Approved',
      },
    });
    assert.equal(selfApprove.status, 403);
  });

  // 9. Overlapping leave
  await test('9. Overlapping leave request returns 409 Conflict', async () => {
    const overlap = await req('/api/leave', {
      method: 'POST',
      cookie: empCookie,
      body: {
        action: 'apply',
        leaveType: 'Annual',
        startDate: '2026-12-24',
        endDate: '2026-12-26',
        days: 3,
        reason: 'Overlap test',
      },
    });
    assert.equal(overlap.status, 409);
  });

  // 10. Invalid leave dates
  await test('10. Leave with endDate < startDate returns 400', async () => {
    const invalid = await req('/api/leave', {
      method: 'POST',
      cookie: empCookie,
      body: {
        action: 'apply',
        leaveType: 'Annual',
        startDate: '2027-01-10',
        endDate: '2027-01-08',
        days: 1,
        reason: 'Invalid date order',
      },
    });
    assert.equal(invalid.status, 400);
  });

  // 11. Insufficient leave balance
  await test('11. Leave exceeding balance returns 400', async () => {
    const overBalance = await req('/api/leave', {
      method: 'POST',
      cookie: empCookie,
      body: {
        action: 'apply',
        leaveType: 'Annual',
        startDate: '2027-02-01',
        endDate: '2027-03-15',
        days: 40,
        reason: 'Exceeds balance',
      },
    });
    assert.equal(overBalance.status, 400);
  });

  // 12. Password reset token validation
  await test('12. Password reset requires valid single-use signed token', async () => {
    const badReset = await req('/api/auth/reset-password', {
      method: 'POST',
      body: { resetToken: 'invalid.token', newPassword: 'NewPassword123!' },
    });
    assert.equal(badReset.status, 400);

    const reqToken = await req('/api/auth/reset-password', {
      method: 'POST',
      body: { email: resetEmail },
    });
    assert.equal(reqToken.status, 200);
    const token = reqToken.json.devResetToken;
    assert.ok(token, 'Expected devResetToken in non-production');

    const use1 = await req('/api/auth/reset-password', {
      method: 'POST',
      body: { resetToken: token, newPassword: 'NewPassword123!' },
    });
    assert.equal(use1.status, 200);

    const reuse = await req('/api/auth/reset-password', {
      method: 'POST',
      body: { resetToken: token, newPassword: 'AnotherPassword123!' },
    });
    assert.equal(reuse.status, 400);
  });

  // 13. Invitation token validation
  await test('13. Invitation token activation works once and rejects reuse/invalid', async () => {
    const badAct = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: 'nonexistent-token', password: 'Password123!' },
    });
    assert.equal(badAct.status, 400);

    const created = await req('/api/employees', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        fullName: 'Invited Test User',
        email: `invited.${Date.now()}@aurabuilt.local`,
        designation: 'QA Engineer',
        department: 'Engineering',
      },
    });
    assert.equal(created.status, 201);
    const rawToken = created.json.inviteUrl.split('token=')[1];
    assert.ok(rawToken);

    const act1 = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: rawToken, password: 'ValidPassword123!' },
    });
    assert.equal(act1.status, 200);

    const actReuse = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: rawToken, password: 'ValidPassword123!' },
    });
    assert.equal(actReuse.status, 400);
  });

  // 14. RLS policies SQL verification
  await test('14. Migration 002 defines explicit RLS policies and required indexes', async () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '002_phase02_hardening_rls.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    for (const marker of [
      'CREATE POLICY employees_select_policy',
      'CREATE POLICY attendance_select_policy',
      'CREATE POLICY corrections_update_reviewer',
      'CREATE POLICY audit_logs_select_policy',
      'CREATE POLICY leave_update_reviewer',
      'idx_employees_manager_id',
      'idx_attendance_records_date',
      'idx_leave_requests_emp_status',
    ]) {
      assert.ok(sql.includes(marker), `Missing ${marker} in migration 002`);
    }
  });

  // 15. Production environment configuration guardrail check
  await test('15. Production config blocks local JSON store and hardcoded secrets', async () => {
    const authCrypto = fs.readFileSync(
      path.join(process.cwd(), 'src', 'lib', 'server', 'auth-crypto.ts'),
      'utf8'
    );
    assert.ok(
      authCrypto.includes('AURAOS_SESSION_SECRET must be configured'),
      'Missing production session secret guard'
    );
    const store = fs.readFileSync(
      path.join(process.cwd(), 'src', 'lib', 'server', 'workforce-store.ts'),
      'utf8'
    );
    assert.ok(
      store.includes('Local JSON workforce store is unconditionally disabled in production'),
      'Missing production local JSON store guard'
    );
  });

  // 16. Leave approval updates employee leave balance
  await test('16. Leave approval deducts employee leave balance safely', async () => {
    const beforeEmp = await req('/api/employees/emp-004', { cookie: adminCookie });
    const beforeBal = beforeEmp.json.employee.leaveBalanceDays;

    const lvList = await req('/api/leave', { cookie: mgrCookie });
    const pendingLv = lvList.json.leaveRequests.find(
      (l) => l.employeeId === 'emp-004' && l.status === 'Pending'
    );
    assert.ok(pendingLv, 'Expected pending leave for emp-004');

    const approveRes = await req('/api/leave', {
      method: 'POST',
      cookie: mgrCookie,
      body: { action: 'review', leaveId: pendingLv.id, decision: 'Approved' },
    });
    assert.equal(approveRes.status, 200);

    const afterEmp = await req('/api/employees/emp-004', { cookie: adminCookie });
    assert.equal(afterEmp.json.employee.leaveBalanceDays, beforeBal - pendingLv.days);
  });

  // 17. Daily work report submission & manager feedback
  await test('17. Daily work report submission & manager feedback (employee feedback blocked 403)', async () => {
    const repRes = await req('/api/reports', {
      method: 'POST',
      cookie: empCookie,
      body: {
        action: 'submit',
        summary: 'Completed social calendar Q1 draft',
        completedItems: ['Calendar'],
      },
    });
    assert.equal(repRes.status, 201);

    const selfFeedback = await req('/api/reports', {
      method: 'POST',
      cookie: empCookie,
      body: {
        action: 'feedback',
        reportId: repRes.json.report.id,
        managerFeedback: 'Self feedback',
      },
    });
    assert.equal(selfFeedback.status, 403);

    const mgrFeedback = await req('/api/reports', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        action: 'feedback',
        reportId: repRes.json.report.id,
        managerFeedback: 'Approved for publishing',
      },
    });
    assert.equal(mgrFeedback.status, 200);
  });

  // 18. Departments, Schedules & Timesheets endpoints enforce 401 and work authenticated
  await test('18. Departments, Schedules & Timesheets enforce 401 unauth and 200 auth', async () => {
    for (const p of ['/api/departments', '/api/schedules', '/api/timesheets']) {
      const unauth = await req(p);
      assert.equal(unauth.status, 401, `Expected 401 on ${p}`);
      const authed = await req(p, { cookie: adminCookie });
      assert.equal(authed.status, 200, `Expected 200 on ${p}`);
    }
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
