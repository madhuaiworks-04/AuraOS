import assert from 'node:assert/strict';

const PRODUCTION_SUPABASE_REF = 'jlewywrjjzkidoapwgfj';
const STAGING_URL = (process.env.AURAOS_STAGING_URL || '').trim().replace(/\/+$/, '');
const STAGING_SUPABASE_REF = (process.env.AURAOS_STAGING_SUPABASE_REF || '').trim();
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();

function enforceIsolatedStagingGuard() {
  if (!STAGING_URL) {
    console.error('REFUSED: AURAOS_STAGING_URL is required (e.g. https://staging.example.com or http://127.0.0.1:3009).');
    process.exit(1);
  }
  if (!STAGING_SUPABASE_REF) {
    console.error('REFUSED: AURAOS_STAGING_SUPABASE_REF is required to confirm target database isolation.');
    process.exit(1);
  }
  if (
    STAGING_SUPABASE_REF === PRODUCTION_SUPABASE_REF ||
    SUPABASE_URL.includes(PRODUCTION_SUPABASE_REF)
  ) {
    console.error(
      `REFUSED: Target Supabase project (${PRODUCTION_SUPABASE_REF}) is the Mumbai production database. Run only against an isolated staging Supabase project.`
    );
    process.exit(1);
  }
  if (!/^https?:\/\//i.test(STAGING_URL)) {
    console.error('REFUSED: AURAOS_STAGING_URL must start with http:// or https://.');
    process.exit(1);
  }
}

const ROLES = ['super_admin', 'admin', 'manager', 'team_lead', 'employee', 'freelancer'];

function loadRoleCredentials() {
  const creds = {};
  for (const role of ROLES) {
    const upper = role.toUpperCase();
    const email = (process.env[`STAGING_${upper}_EMAIL`] || '').trim();
    const password = process.env[`STAGING_${upper}_PASSWORD`] || '';
    if (!email || !password) {
      console.error(
        `REFUSED: Missing staging credentials for ${role} (STAGING_${upper}_EMAIL / STAGING_${upper}_PASSWORD).`
      );
      process.exit(1);
    }
    creds[role] = { email, password };
  }
  return creds;
}

async function req(urlPath, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers['Cookie'] = cookie;
  const res = await fetch(`${STAGING_URL}${urlPath}`, {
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
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, passed: false, error: err?.message || String(err) });
    console.error(`FAIL: ${name} -> ${err?.message || err}`);
  }
}

async function run() {
  enforceIsolatedStagingGuard();
  const creds = loadRoleCredentials();

  const sessions = {};
  const createdTaskIds = [];

  await test('Unauthenticated requests return 401 on protected endpoints', async () => {
    for (const ep of [
      '/api/employees',
      '/api/payroll',
      '/api/invoices',
      '/api/tasks',
      '/api/notifications',
      '/api/finance/intelligence',
    ]) {
      const r = await req(ep);
      assert.equal(r.status, 401, `Expected 401 for ${ep}, got ${r.status}`);
    }
  });

  await test('Tampered session cookie is rejected with 401', async () => {
    const r = await req('/api/employees', { cookie: 'auraos_session=tampered.signature' });
    assert.equal(r.status, 401);
  });

  for (const role of ROLES) {
    await test(`Authentication & session persistence for ${role}`, async () => {
      const login = await req('/api/auth/login', {
        method: 'POST',
        body: creds[role],
      });
      assert.equal(login.status, 200, `Login failed for ${role}: ${login.status}`);
      const cookie = cookieFrom(login.setCookie);
      assert.ok(cookie.startsWith('auraos_session='), `Missing auraos_session cookie for ${role}`);
      assert.equal(login.json.user?.role, role, `Role mismatch for ${role}`);

      const me1 = await req('/api/auth/me', { cookie });
      const me2 = await req('/api/auth/me', { cookie });
      assert.equal(me1.status, 200);
      assert.equal(me1.json.authenticated, true);
      assert.equal(me2.json.authenticated, true);
      assert.equal(me2.json.user?.role, role);

      sessions[role] = { cookie, user: me1.json.user };
    });
  }

  await test('Employee & freelancer data isolation on /api/employees', async () => {
    const empSession = sessions.employee;
    const empRes = await req('/api/employees', { cookie: empSession.cookie });
    assert.equal(empRes.status, 200);
    assert.equal(empRes.json.employees?.length, 1);
    assert.equal(empRes.json.employees[0].id, empSession.user.employeeId);

    const otherId = sessions.admin.user.employeeId;
    const forbidden = await req(`/api/employees/${otherId}`, { cookie: empSession.cookie });
    assert.equal(forbidden.status, 403);

    const freeRes = await req('/api/employees', { cookie: sessions.freelancer.cookie });
    assert.equal(freeRes.status, 200);
    assert.equal(freeRes.json.employees?.length, 1);
  });

  await test('Payroll RBAC isolation across all 6 roles (read-only)', async () => {
    for (const restricted of ['manager', 'team_lead']) {
      const r = await req('/api/payroll', { cookie: sessions[restricted].cookie });
      assert.equal(r.status, 403, `Expected 403 for ${restricted} on /api/payroll`);
    }
    for (const selfOnly of ['employee', 'freelancer']) {
      const r = await req('/api/payroll', { cookie: sessions[selfOnly].cookie });
      assert.equal(r.status, 200);
      for (const runItem of r.json.payrollRuns || []) {
        assert.equal(runItem.totalNetPayable, 0);
      }
    }
    for (const privileged of ['admin', 'super_admin']) {
      const r = await req('/api/payroll', { cookie: sessions[privileged].cookie });
      assert.equal(r.status, 200);
    }
  });

  await test('Finance & Financial Intelligence RBAC enforcement', async () => {
    for (const lowRole of ['employee', 'freelancer']) {
      const inv = await req('/api/invoices', { cookie: sessions[lowRole].cookie });
      const fi = await req('/api/finance/intelligence', { cookie: sessions[lowRole].cookie });
      assert.equal(inv.status, 403);
      assert.equal(fi.status, 403);
    }
    const adminInv = await req('/api/invoices', { cookie: sessions.admin.cookie });
    const adminFi = await req('/api/finance/intelligence', { cookie: sessions.admin.cookie });
    assert.equal(adminInv.status, 200);
    assert.equal(adminFi.status, 200);
  });

  await test('Projects read access & task assignment/notification workflow with cleanup', async () => {
    const empProj = await req('/api/projects', { cookie: sessions.employee.cookie });
    assert.equal(empProj.status, 200);

    // Employee cannot assign tasks to another employee
    const forbiddenTask = await req('/api/tasks', {
      method: 'POST',
      cookie: sessions.employee.cookie,
      body: {
        title: '[STAGING-E2E] Unauthorized assignment',
        assigneeIds: [sessions.manager.user.employeeId],
      },
    });
    assert.equal(forbiddenTask.status, 403);

    // Manager creates temporary staging task assigned to employee
    const created = await req('/api/tasks', {
      method: 'POST',
      cookie: sessions.manager.cookie,
      body: {
        title: `[STAGING-E2E] Task ${Date.now()}`,
        assigneeIds: [sessions.employee.user.employeeId],
        priority: 'Low',
      },
    });
    assert.equal(created.status, 201);
    const taskId = created.json.task?.id;
    assert.ok(taskId, 'Expected created task ID');
    createdTaskIds.push(taskId);

    const empTasks = await req('/api/tasks', { cookie: sessions.employee.cookie });
    assert.equal(empTasks.status, 200);
    assert.ok(empTasks.json.tasks.some((t) => t.id === taskId));

    const notif = await req('/api/notifications', { cookie: sessions.employee.cookie });
    assert.equal(notif.status, 200);
  });

  // Safe cleanup of temporary staging records
  for (const taskId of createdTaskIds) {
    const del = await req(`/api/tasks/${taskId}`, {
      method: 'DELETE',
      cookie: sessions.admin.cookie,
    });
    if (del.status !== 200 && del.status !== 204) {
      await req(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        cookie: sessions.admin.cookie,
        body: { status: 'Cancelled' },
      });
    }
  }

  await test('Logout invalidates session cookie', async () => {
    const lo = await req('/api/auth/logout', {
      method: 'POST',
      cookie: sessions.employee.cookie,
    });
    assert.equal(lo.status, 200);
    assert.ok((lo.setCookie || '').includes('Max-Age=0'));
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nStaging E2E Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Staging E2E fatal error:', err?.message || err);
  process.exit(1);
});
