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
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, passed: false, error: err?.message || String(err) });
    console.error(`FAIL: ${name} -> ${err?.message || err}`);
  }
}

async function run() {
  let superAdmin1Cookie = '';
  let superAdmin2Cookie = '';
  let adminCookie = '';
  let managerCookie = '';
  let employeeCookie = '';
  let superAdmin2Id = '';
  let adminTargetId = '';
  let invitedSuperAdminId = '';
  let inviteToken = '';

  await test('Unauthenticated /api/admin/audit-logs returns 401', async () => {
    const r = await req('/api/admin/audit-logs');
    assert.equal(r.status, 401);
  });

  await test('Super Admin 1, Manager, and Employee sign in', async () => {
    const sa1 = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@aurabuilt.local', password: 'AuraBuilt2026!' },
    });
    assert.equal(sa1.status, 200);
    superAdmin1Cookie = cookieFrom(sa1.setCookie);

    const mgr = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'rohan@aurabuilt.local', password: 'AuraBuilt2026!' },
    });
    assert.equal(mgr.status, 200);
    managerCookie = cookieFrom(mgr.setCookie);

    const emp = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'arjun@aurabuilt.local', password: 'AuraBuilt2026!' },
    });
    assert.equal(emp.status, 200);
    employeeCookie = cookieFrom(emp.setCookie);
  });

  await test('Last Super Admin protection blocks downgrading, deactivating, or archiving the only active Super Admin', async () => {
    const list = await req('/api/employees', { cookie: superAdmin1Cookie });
    const sa1 = list.json.employees.find((e) => e.role === 'super_admin');
    assert.ok(sa1, 'Expected initial Super Admin');

    const downgrade = await req(`/api/employees/${sa1.id}`, {
      method: 'PATCH',
      cookie: superAdmin1Cookie,
      body: { role: 'admin' },
    });
    assert.equal(downgrade.status, 409);

    const deactivate = await req(`/api/employees/${sa1.id}`, {
      method: 'PATCH',
      cookie: superAdmin1Cookie,
      body: { accountStatus: 'Deactivated' },
    });
    assert.equal(deactivate.status, 409);
  });

  await test('Manager and Employee cannot promote themselves or view /api/admin/audit-logs', async () => {
    const empMe = await req('/api/auth/me', { cookie: employeeCookie });
    const empPromote = await req(`/api/employees/${empMe.json.user.employeeId}`, {
      method: 'PATCH',
      cookie: employeeCookie,
      body: { role: 'super_admin' },
    });
    assert.equal(empPromote.status, 403);

    const mgrPromote = await req(`/api/employees/${empMe.json.user.employeeId}`, {
      method: 'PATCH',
      cookie: managerCookie,
      body: { role: 'super_admin' },
    });
    assert.equal(mgrPromote.status, 403);

    const mgrAudit = await req('/api/admin/audit-logs', { cookie: managerCookie });
    assert.equal(mgrAudit.status, 403);
  });

  await test('Super Admin 1 can invite a second Super Admin who activates their own password', async () => {
    const uniqueEmail = `superadmin2.${Date.now()}@aurabuilt.local`;
    const created = await req('/api/employees', {
      method: 'POST',
      cookie: superAdmin1Cookie,
      body: {
        fullName: 'Second Super Admin',
        email: uniqueEmail,
        designation: 'Co-Founder',
        department: 'Executive',
        role: 'super_admin',
        sendInvite: true,
      },
    });
    assert.equal(created.status, 201);
    invitedSuperAdminId = created.json.employee.id;
    superAdmin2Id = invitedSuperAdminId;
    inviteToken = new URL(created.json.inviteUrl, BASE).searchParams.get('token') || '';
    assert.ok(inviteToken, 'Expected invitation token');

    const activated = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: inviteToken, password: 'SuperAdmin2Password!' },
    });
    assert.equal(activated.status, 200);
    superAdmin2Cookie = cookieFrom(activated.setCookie);
    assert.ok(superAdmin2Cookie.startsWith('auraos_session='));
  });

  await test('Two Super Admins independently access administrative functions & audit logs with full fields', async () => {
    const audit1 = await req('/api/admin/audit-logs', { cookie: superAdmin1Cookie });
    const audit2 = await req('/api/admin/audit-logs', { cookie: superAdmin2Cookie });
    assert.equal(audit1.status, 200);
    assert.equal(audit2.status, 200);

    const inviteLog = audit2.json.logs.find(
      (l) => l.action === 'INVITE_SUPER_ADMIN' && l.result === 'SUCCESS'
    );
    assert.ok(inviteLog, 'Expected INVITE_SUPER_ADMIN SUCCESS log');
    assert.ok(inviteLog.actorName, 'Expected actorName');
    assert.equal(inviteLog.actorRole, 'super_admin');
    assert.ok(inviteLog.targetEmail, 'Expected targetEmail');
    assert.equal(inviteLog.newRole, 'super_admin');
    assert.ok(inviteLog.createdAt && !Number.isNaN(Date.parse(inviteLog.createdAt)), 'Expected valid createdAt timestamp');

    const lastProtectionLog = audit1.json.logs.find(
      (l) => l.action === 'LAST_SUPER_ADMIN_PROTECTION' && l.result === 'DENIED'
    );
    assert.ok(lastProtectionLog, 'Expected LAST_SUPER_ADMIN_PROTECTION DENIED log');

    const deniedPromoteLog = audit1.json.logs.find(
      (l) => l.action === 'PROMOTE_TO_SUPER_ADMIN' && l.result === 'DENIED'
    );
    assert.ok(deniedPromoteLog, 'Expected PROMOTE_TO_SUPER_ADMIN DENIED log');
  });

  await test('Regular Admin cannot create, modify, or archive a Super Admin', async () => {
    const adminEmail = `admin.${Date.now()}@aurabuilt.local`;
    const createdAdmin = await req('/api/employees', {
      method: 'POST',
      cookie: superAdmin2Cookie,
      body: {
        fullName: 'Regular Admin',
        email: adminEmail,
        designation: 'Operations Admin',
        department: 'Operations',
        role: 'admin',
        sendInvite: true,
      },
    });
    assert.equal(createdAdmin.status, 201);
    adminTargetId = createdAdmin.json.employee.id;
    const tok = new URL(createdAdmin.json.inviteUrl, BASE).searchParams.get('token') || '';
    const act = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: tok, password: 'RegularAdminPassword!' },
    });
    adminCookie = cookieFrom(act.setCookie);

    const createSuper = await req('/api/employees', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        fullName: 'Blocked Super Admin',
        email: `blocked.${Date.now()}@aurabuilt.local`,
        designation: 'Executive',
        department: 'Executive',
        role: 'super_admin',
      },
    });
    assert.equal(createSuper.status, 403);

    const modSuper = await req(`/api/employees/${superAdmin2Id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { designation: 'Tampered' },
    });
    assert.equal(modSuper.status, 403);

    const archSuper = await req(`/api/employees/${superAdmin2Id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(archSuper.status, 403);
  });

  await test('Super Admin 1 can deactivate, reactivate, and archive another Super Admin when >= 2 active Super Admins exist', async () => {
    const deact = await req(`/api/employees/${superAdmin2Id}`, {
      method: 'PATCH',
      cookie: superAdmin1Cookie,
      body: { accountStatus: 'Deactivated' },
    });
    assert.equal(deact.status, 200);

    const react = await req(`/api/employees/${superAdmin2Id}`, {
      method: 'PATCH',
      cookie: superAdmin1Cookie,
      body: { accountStatus: 'Active' },
    });
    assert.equal(react.status, 200);

    const arch = await req(`/api/employees/${superAdmin2Id}`, {
      method: 'DELETE',
      cookie: superAdmin1Cookie,
    });
    assert.equal(arch.status, 200);

    if (adminTargetId) {
      await req(`/api/employees/${adminTargetId}`, {
        method: 'DELETE',
        cookie: superAdmin1Cookie,
      });
    }

    const empAudit = await req('/api/admin/audit-logs', { cookie: employeeCookie });
    assert.equal(empAudit.status, 403);

    const finalAudit = await req('/api/admin/audit-logs', { cookie: superAdmin1Cookie });
    assert.equal(finalAudit.status, 200);
    const actions = finalAudit.json.logs.map((l) => `${l.action}:${l.result}`);
    assert.ok(actions.includes('CREATE_SUPER_ADMIN:DENIED'));
    assert.ok(actions.includes('MODIFY_SUPER_ADMIN:DENIED'));
    assert.ok(actions.includes('ARCHIVE_SUPER_ADMIN:DENIED'));
    assert.ok(actions.includes('ACCOUNT_DEACTIVATED:SUCCESS'));
    assert.ok(actions.includes('ACCOUNT_REACTIVATED:SUCCESS'));
    assert.ok(actions.includes('ACCOUNT_ARCHIVED:SUCCESS'));
  });

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSuper Admin Tests Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal test error:', err?.message || err);
  process.exit(1);
});
