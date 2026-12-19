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
  // 1. Production Supabase guard (no JSON fallback in production)
  await test('1. Production marketing endpoint fails closed when Supabase is not configured', async () => {
    const r = await req(PROD_BASE, '/api/marketing/overview');
    assert.ok(r.status === 401 || r.status === 503, `Expected 401 or 503 in prod, got ${r.status}`);
  });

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

  const clientsRes = await req(DEV_BASE, '/api/clients', { cookie: mgrCookie });
  const firstClientId = clientsRes.json.clients?.[0]?.id;
  assert.ok(firstClientId, 'Seeded CRM client expected');

  // 2. Analytics provenance: seeded data labelled & new accounts show NOT_SYNCED
  await test('2. Analytics provenance labels seeded metrics and new accounts show NOT_SYNCED', async () => {
    const ov = await req(DEV_BASE, '/api/marketing/overview', { cookie: mgrCookie });
    assert.equal(ov.status, 200);
    assert.equal(ov.json.overall.syncSource, 'SEEDED');

    const newAcc = await req(DEV_BASE, '/api/marketing/accounts', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        accountScope: 'Client',
        clientId: firstClientId,
        platform: 'YouTube',
        handle: `@clientyt_${Date.now()}`,
        displayName: 'Client YouTube Channel',
      },
    });
    assert.equal(newAcc.status, 201);
    assert.equal(newAcc.json.account.syncSource, 'NOT_SYNCED');
    assert.equal(newAcc.json.account.analyticsStatus, 'NOT_SYNCED');
    assert.equal(newAcc.json.account.lastSyncedAt, null);
  });

  // 3. Content Version History & Approval History preserved sequentially
  let contentId = '';
  await test('3. Content version history & approval history preserved without overwriting', async () => {
    const created = await req(DEV_BASE, '/api/marketing/content', {
      method: 'POST',
      cookie: empCookie,
      body: {
        accountScope: 'Client',
        clientId: firstClientId,
        title: 'Hardening Versioned Reel',
        contentType: 'Reel',
        platform: 'Instagram',
        caption: 'Draft caption v1',
      },
    });
    assert.equal(created.status, 201);
    contentId = created.json.contentItem.id;

    const edit2 = await req(DEV_BASE, '/api/marketing/content', {
      method: 'PATCH',
      cookie: empCookie,
      body: {
        id: contentId,
        caption: 'Refined caption v2',
        changeSummary: 'Updated hook',
        status: 'Internal Review',
      },
    });
    assert.equal(edit2.status, 200);

    const mgrApprove = await req(DEV_BASE, '/api/marketing/content', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: {
        id: contentId,
        status: 'Approved',
        approvalNotes: 'Looks great for manual publish',
      },
    });
    assert.equal(mgrApprove.status, 200);

    const hist = await req(DEV_BASE, `/api/marketing/content/${contentId}/history`, {
      cookie: mgrCookie,
    });
    assert.equal(hist.status, 200);
    assert.equal(hist.json.versions.length, 2);
    assert.equal(hist.json.versions[0].versionNumber, 2);
    assert.equal(hist.json.versions[1].versionNumber, 1);
    assert.equal(hist.json.versions[1].caption, 'Draft caption v1');
    assert.ok(hist.json.approvalHistory.some((a) => a.decision === 'Approved'));
  });

  // 4. Platform API publishing rejected without real integration
  await test('4. PLATFORM_API publishing is rejected (400) without confirmed integration', async () => {
    const plat = await req(DEV_BASE, '/api/marketing/content', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: {
        id: contentId,
        status: 'Published',
        publishingMethod: 'PLATFORM_API',
      },
    });
    assert.equal(plat.status, 400);
  });

  // 5. Concurrent duplicate manual publishing prevented (one 200, one 409) & attempt recorded
  await test('5. Concurrent duplicate manual publishing produces one 200 and one 409 & records attempts', async () => {
    const [r1, r2] = await Promise.all([
      req(DEV_BASE, '/api/marketing/content', {
        method: 'PATCH',
        cookie: mgrCookie,
        body: { id: contentId, status: 'Published', publishingMethod: 'MANUAL' },
      }),
      req(DEV_BASE, '/api/marketing/content', {
        method: 'PATCH',
        cookie: mgrCookie,
        body: { id: contentId, status: 'Published', publishingMethod: 'MANUAL' },
      }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const hist = await req(DEV_BASE, `/api/marketing/content/${contentId}/history`, {
      cookie: mgrCookie,
    });
    assert.equal(hist.status, 200);
    assert.ok(
      hist.json.publishingAttempts.some(
        (p) => p.publishingMethod === 'MANUAL' && p.attemptStatus === 'Succeeded'
      )
    );
    assert.ok(
      hist.json.publishingAttempts.some((p) => p.attemptStatus === 'Rejected')
    );
  });

  // 6. Client & Employee isolation: employee cannot see or edit manager's unassigned client content
  await test('6. Employee cannot access or edit unassigned client content (403/404)', async () => {
    const mgrContent = await req(DEV_BASE, '/api/marketing/content', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        accountScope: 'Client',
        clientId: firstClientId,
        title: 'Manager Confidential Client Draft',
        contentType: 'Carousel',
        platform: 'Instagram',
      },
    });
    assert.equal(mgrContent.status, 201);
    const mgrContentId = mgrContent.json.contentItem.id;

    const empList = await req(DEV_BASE, '/api/marketing/content', { cookie: empCookie });
    assert.equal(empList.status, 200);
    assert.equal(
      empList.json.contentItems.some((c) => c.id === mgrContentId),
      false,
      'Unassigned client content must not leak to employee'
    );

    const empEdit = await req(DEV_BASE, '/api/marketing/content', {
      method: 'PATCH',
      cookie: empCookie,
      body: { id: mgrContentId, caption: 'Unauthorized tamper' },
    });
    assert.equal(empEdit.status, 403);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nPhase 06.1 Hardening Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
