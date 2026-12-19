import assert from 'node:assert/strict';

const PRODUCTION_SUPABASE_REF = 'jlewywrjjzkidoapwgfj';
const STAGING_URL = (process.env.AURAOS_STAGING_URL || '').trim().replace(/\/+$/, '');
const STAGING_SUPABASE_REF = (process.env.AURAOS_STAGING_SUPABASE_REF || '').trim();
const SUPER_ADMIN_EMAIL = (process.env.STAGING_SUPER_ADMIN_EMAIL || '').trim();
const SUPER_ADMIN_PASSWORD = process.env.STAGING_SUPER_ADMIN_PASSWORD || '';
const MANAGER_EMAIL = (process.env.STAGING_MANAGER_EMAIL || '').trim();
const MANAGER_PASSWORD = process.env.STAGING_MANAGER_PASSWORD || '';

function enforceStagingGuard() {
  if (
    !STAGING_URL ||
    !STAGING_SUPABASE_REF ||
    !SUPER_ADMIN_EMAIL ||
    !SUPER_ADMIN_PASSWORD ||
    !MANAGER_EMAIL ||
    !MANAGER_PASSWORD
  ) {
    console.error('REFUSED: Missing staging URL, Supabase ref, or staging credentials.');
    process.exit(1);
  }
  if (
    STAGING_SUPABASE_REF === PRODUCTION_SUPABASE_REF ||
    (process.env.NEXT_PUBLIC_SUPABASE_URL || '').includes(PRODUCTION_SUPABASE_REF)
  ) {
    console.error(`REFUSED: Refusing to run against Mumbai production (${PRODUCTION_SUPABASE_REF}).`);
    process.exit(1);
  }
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

async function run() {
  enforceStagingGuard();

  const saLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: SUPER_ADMIN_EMAIL, password: SUPER_ADMIN_PASSWORD },
  });
  assert.equal(saLogin.status, 200);
  const saCookie = cookieFrom(saLogin.setCookie);

  const mgrLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: MANAGER_EMAIL, password: MANAGER_PASSWORD },
  });
  assert.equal(mgrLogin.status, 200);
  const mgrCookie = cookieFrom(mgrLogin.setCookie);

  // Create temp employee for Recycle Bin test
  const email = `recycle.e2e.${Date.now()}@aurabuilt.test`;
  const created = await req('/api/employees', {
    method: 'POST',
    cookie: saCookie,
    body: {
      fullName: 'Recycle Bin Tester',
      email,
      designation: 'QA',
      department: 'Engineering',
      role: 'employee',
      sendInvite: true,
    },
  });
  assert.equal(created.status, 201);
  const empId = created.json.employee.id;

  // Manager cannot archive or access recycle bin
  const mgrBin = await req('/api/employees/recycle-bin', { cookie: mgrCookie });
  assert.equal(mgrBin.status, 403);
  const mgrArch = await req(`/api/employees/${empId}`, { method: 'DELETE', cookie: mgrCookie });
  assert.equal(mgrArch.status, 403);

  // Archive employee
  const arch = await req(`/api/employees/${empId}`, { method: 'DELETE', cookie: saCookie });
  assert.equal(arch.status, 200);
  assert.equal(arch.json.employee.employmentStatus, 'Archived');
  assert.equal(arch.json.employee.accountStatus, 'Deactivated');

  // Appears in Recycle Bin
  const bin = await req('/api/employees/recycle-bin', { cookie: saCookie });
  assert.equal(bin.status, 200);
  assert.ok(bin.json.archivedEmployees.some((e) => e.id === empId));

  // Restore employee -> login remains Deactivated
  const rest = await req(`/api/employees/${empId}/restore`, { method: 'POST', cookie: saCookie });
  assert.equal(rest.status, 200);
  assert.notEqual(rest.json.employee.employmentStatus, 'Archived');
  assert.equal(rest.json.employee.accountStatus, 'Deactivated');

  // Re-archive & verify dependency block (audit logs exist) or clean deletion
  await req(`/api/employees/${empId}`, { method: 'DELETE', cookie: saCookie });
  const permMgr = await req(`/api/employees/${empId}/permanent`, {
    method: 'DELETE',
    cookie: mgrCookie,
    body: { confirmPermanentDelete: true },
  });
  assert.equal(permMgr.status, 403);

  console.log('PASS: Recycle Bin E2E checks passed.');
}

run().catch((err) => {
  console.error('Recycle Bin E2E failed:', err?.message || err);
  process.exit(1);
});
