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
  await test('1. Unauthenticated Phase 03 API requests return 401', async () => {
    for (const p of ['/api/clients', '/api/leads', '/api/projects', '/api/meetings', '/api/approvals']) {
      const r = await req(p);
      assert.equal(r.status, 401, `Expected 401 on ${p}, got ${r.status}`);
    }
  });

  const mgrLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'maya.lin@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const mgrCookie = cookieFrom(mgrLogin.setCookie);

  const empLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'elena.vance@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const empCookie = cookieFrom(empLogin.setCookie);

  // 2. RBAC & Client isolation
  await test('2. Employee cannot create clients/projects (403) and sees only assigned client', async () => {
    const createCl = await req('/api/clients', {
      method: 'POST',
      cookie: empCookie,
      body: { companyName: 'Test', contactPerson: 'A', email: 'a@test.com', businessCategory: 'SaaS' },
    });
    assert.equal(createCl.status, 403);

    const clList = await req('/api/clients', { cookie: empCookie });
    assert.equal(clList.status, 200);
    const ids = clList.json.clients.map((c) => c.id);
    assert.ok(ids.includes('cl-001'), 'Elena is on prj-001 -> cl-001');
    assert.ok(!ids.includes('cl-002'), 'Elena must not see unassigned cl-002');
  });

  // 3. Duplicate client prevention
  await test('3. Duplicate client email returns 409 Conflict', async () => {
    const dup = await req('/api/clients', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        companyName: 'Vanguard Duplicate',
        contactPerson: 'Sophia',
        email: 'sophia@vanguardretail.example',
        businessCategory: 'Retail',
      },
    });
    assert.equal(dup.status, 409);
  });

  // 4. Lead stage transition validation
  await test('4. Invalid lead stage transition returns 400; valid transition returns 200', async () => {
    const bad = await req('/api/leads/ld-002', {
      method: 'PATCH',
      cookie: empCookie,
      body: { status: 'Won' },
    });
    assert.equal(bad.status, 400);

    const ok = await req('/api/leads/ld-002', {
      method: 'PATCH',
      cookie: empCookie,
      body: { status: 'Contacted', activityNote: 'Discovery call booked' },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.lead.status, 'Contacted');
  });

  // 5. Concurrent lead conversion prevents duplicate clients
  await test('5. Concurrent lead conversion produces one 201 and one 409 Conflict', async () => {
    const [c1, c2] = await Promise.all([
      req('/api/leads/ld-001/convert', { method: 'POST', cookie: mgrCookie }),
      req('/api/leads/ld-001/convert', { method: 'POST', cookie: mgrCookie }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    assert.deepEqual(statuses, [201, 409], `Expected [201, 409], got ${statuses}`);
  });

  // 6. Project team assignment, milestone & deliverable creation
  await test('6. Project assignment, milestone & deliverable creation work end-to-end', async () => {
    const assign = await req('/api/projects/prj-001', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { addMemberId: 'emp-003', responsibility: 'Tech Advisor' },
    });
    assert.equal(assign.status, 200);

    const ms = await req('/api/projects/prj-001/milestones', {
      method: 'POST',
      cookie: mgrCookie,
      body: { name: 'QA Sign-off', dueDate: '2026-12-27' },
    });
    assert.equal(ms.status, 201);

    const del = await req('/api/projects/prj-001/deliverables', {
      method: 'POST',
      cookie: empCookie,
      body: { name: 'Launch Assets Pack', dueDate: '2026-12-26' },
    });
    assert.equal(del.status, 201);
  });

  // 7. Client approval updates linked deliverable status
  await test('7. Approving client approval updates linked deliverable to Approved', async () => {
    const appRes = await req('/api/approvals/app-001', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { decision: 'Approved', comments: 'Looks great!' },
    });
    assert.equal(appRes.status, 200);
    assert.equal(appRes.json.approval.status, 'Approved');

    const delRes = await req('/api/projects/prj-001/deliverables', { cookie: mgrCookie });
    const del = delRes.json.deliverables.find((d) => d.id === 'del-001');
    assert.equal(del.reviewStatus, 'Approved');
    assert.equal(del.approvalStatus, 'Approved');
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nPhase 03 Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
