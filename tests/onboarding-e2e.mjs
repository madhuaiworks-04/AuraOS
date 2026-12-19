import assert from 'node:assert/strict';

const PRODUCTION_SUPABASE_REF = 'jlewywrjjzkidoapwgfj';
const STAGING_URL = (process.env.AURAOS_STAGING_URL || '').trim().replace(/\/+$/, '');
const STAGING_SUPABASE_REF = (process.env.AURAOS_STAGING_SUPABASE_REF || '').trim();
const ADMIN_EMAIL = (process.env.STAGING_SUPER_ADMIN_EMAIL || '').trim();
const ADMIN_PASSWORD = process.env.STAGING_SUPER_ADMIN_PASSWORD || '';

function enforceStagingGuard() {
  if (!STAGING_URL || !STAGING_SUPABASE_REF || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error(
      'REFUSED: Set AURAOS_STAGING_URL, AURAOS_STAGING_SUPABASE_REF, STAGING_SUPER_ADMIN_EMAIL, and STAGING_SUPER_ADMIN_PASSWORD.'
    );
    process.exit(1);
  }
  if (
    STAGING_SUPABASE_REF === PRODUCTION_SUPABASE_REF ||
    (process.env.NEXT_PUBLIC_SUPABASE_URL || '').includes(PRODUCTION_SUPABASE_REF)
  ) {
    console.error(
      `REFUSED: Refusing to run onboarding E2E against Mumbai production Supabase (${PRODUCTION_SUPABASE_REF}).`
    );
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

  const loginAdmin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  assert.equal(loginAdmin.status, 200, 'Admin login failed');
  const adminCookie = cookieFrom(loginAdmin.setCookie);

  const testEmail = `onboarding.e2e.${Date.now()}@aurabuilt.test`;
  const testPassword = 'OnboardingTestPassword2026!';
  let createdEmployeeId = '';
  let rawToken = '';

  try {
    // 1-3. Create temporary test employee & generate invitation link
    const created = await req('/api/employees', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        fullName: 'Temp Onboarding Tester',
        email: testEmail,
        designation: 'QA Engineer',
        department: 'Engineering',
        role: 'employee',
        sendInvite: true,
      },
    });
    assert.equal(created.status, 201, `Employee creation failed: ${created.status}`);
    createdEmployeeId = created.json.employee?.id || '';
    assert.ok(createdEmployeeId, 'Expected created employee ID');
    assert.equal(created.json.employee?.accountStatus, 'Invited');
    assert.ok(created.json.inviteUrl?.startsWith('/activate?token='), 'Expected inviteUrl');

    rawToken = new URL(created.json.inviteUrl, STAGING_URL).searchParams.get('token') || '';
    assert.ok(rawToken.length >= 32, 'Expected cryptographically random invitation token');

    // Negative check: invalid token
    const invalidAct = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: 'invalid-token-0000', password: testPassword },
    });
    assert.equal(invalidAct.status, 400);

    // 5-9. Activate account & verify Active + auth linkage
    const activated = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: rawToken, password: testPassword },
    });
    assert.equal(activated.status, 200, `Activation failed: ${activated.status}`);
    assert.equal(activated.json.activated, true);

    // Negative check: duplicate / reuse token
    const reuseAct = await req('/api/auth/activate', {
      method: 'POST',
      body: { token: rawToken, password: testPassword },
    });
    assert.ok(reuseAct.status === 400 || reuseAct.status === 409, 'Token reuse must fail');

    // Negative check: wrong password
    const wrongLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: 'WrongPassword123!' },
    });
    assert.equal(wrongLogin.status, 401);

    // 10-11. Login with test employee credentials & verify role
    const empLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: testPassword },
    });
    assert.equal(empLogin.status, 200);
    assert.equal(empLogin.json.user?.role, 'employee');
    const empCookie = cookieFrom(empLogin.setCookie);

    const empProfile = await req(`/api/employees/${createdEmployeeId}`, { cookie: empCookie });
    assert.equal(empProfile.status, 200);
    assert.equal(empProfile.json.employee?.accountStatus, 'Active');

    // 12. Verify unauthorized admin & finance APIs return 403
    for (const restricted of ['/api/admin/audit-logs', '/api/invoices', '/api/finance/intelligence']) {
      const r = await req(restricted, { cookie: empCookie });
      assert.equal(r.status, 403, `Expected 403 for ${restricted}`);
    }

    // 13. Logout
    const lo = await req('/api/auth/logout', { method: 'POST', cookie: empCookie });
    assert.equal(lo.status, 200);
    assert.ok((lo.setCookie || '').includes('Max-Age=0'));

    console.log('PASS: Employee onboarding E2E completed cleanly.');
  } finally {
    // 14. Clean up temporary employee record (archives in staging)
    if (createdEmployeeId) {
      await req(`/api/employees/${createdEmployeeId}`, {
        method: 'DELETE',
        cookie: adminCookie,
      });
    }
  }
}

run().catch((err) => {
  console.error('Onboarding E2E failed:', err?.message || err);
  process.exit(1);
});
