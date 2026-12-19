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
  await test('1. Unauthenticated Phase 06 API requests return 401', async () => {
    for (const p of [
      '/api/marketing/overview',
      '/api/marketing/accounts',
      '/api/marketing/campaigns',
      '/api/marketing/content',
      '/api/marketing/shoots',
      '/api/marketing/ideas',
      '/api/marketing/assets',
    ]) {
      const r = await req(p);
      assert.equal(r.status, 401, `Expected 401 on ${p}, got ${r.status}`);
    }
  });

  const mgrLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'maya.lin@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const mgrCookie = cookieFrom(mgrLogin.setCookie);
  assert.ok(mgrCookie);

  const empLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'elena.vance@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const empCookie = cookieFrom(empLogin.setCookie);
  assert.ok(empCookie);

  const clientsRes = await req('/api/clients', { cookie: mgrCookie });
  const firstClientId = clientsRes.json.clients?.[0]?.id;
  assert.ok(firstClientId, 'Seeded CRM client expected');

  await test('2. Overview strictly separates Aura Built, Client overall, and Per-Client metrics', async () => {
    const ov = await req('/api/marketing/overview', { cookie: mgrCookie });
    assert.equal(ov.status, 200);
    assert.ok(ov.json.auraBuilt.totalAccounts >= 3);
    assert.ok(ov.json.clients.totalAccounts >= 2);
    assert.ok(Array.isArray(ov.json.byClient) && ov.json.byClient.length >= 1);
  });

  await test('3. Social account scope validation & duplicate handle protection (409)', async () => {
    const empCreate = await req('/api/marketing/accounts', {
      method: 'POST',
      cookie: empCookie,
      body: {
        accountScope: 'Aura Built',
        platform: 'Instagram',
        handle: '@unauth',
        displayName: 'Unauth',
      },
    });
    assert.equal(empCreate.status, 403);

    const badScope = await req('/api/marketing/accounts', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        accountScope: 'Client',
        platform: 'Instagram',
        handle: '@missingclient',
        displayName: 'Missing Client',
      },
    });
    assert.equal(badScope.status, 400);

    const dup = await req('/api/marketing/accounts', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        accountScope: 'Aura Built',
        platform: 'Instagram',
        handle: '@aurabuilt.in',
        displayName: 'Dup',
      },
    });
    assert.equal(dup.status, 409);

    const ok = await req('/api/marketing/accounts', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        accountScope: 'Aura Built',
        platform: 'X',
        handle: '@aurabuilt_hq',
        displayName: 'Aura Built X',
      },
    });
    assert.equal(ok.status, 201);
  });

  await test('4. Content creation, RBAC approval gate, and publishing flow', async () => {
    const draft = await req('/api/marketing/content', {
      method: 'POST',
      cookie: empCookie,
      body: {
        accountScope: 'Client',
        clientId: firstClientId,
        title: 'Phase 06 Launch Reel',
        contentType: 'Reel',
        platform: 'Instagram',
        caption: 'Behind the scenes.',
      },
    });
    assert.equal(draft.status, 201);
    const id = draft.json.contentItem.id;

    const empApprove = await req('/api/marketing/content', {
      method: 'PATCH',
      cookie: empCookie,
      body: { id, status: 'Approved' },
    });
    assert.equal(empApprove.status, 403);

    const mgrApprove = await req('/api/marketing/content', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { id, status: 'Approved', approvalNotes: 'Ready to publish' },
    });
    assert.equal(mgrApprove.status, 200);
    assert.equal(mgrApprove.json.contentItem.status, 'Approved');

    const mgrPublish = await req('/api/marketing/content', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { id, status: 'Published' },
    });
    assert.equal(mgrPublish.status, 200);
    assert.equal(mgrPublish.json.contentItem.status, 'Published');
  });

  await test('5. Idea Bank creation & one-click conversion to Content Studio', async () => {
    const idea = await req('/api/marketing/ideas', {
      method: 'POST',
      cookie: empCookie,
      body: {
        accountScope: 'Aura Built',
        title: 'AI Design Review Walkthrough',
        hook: 'How we ship 10x faster',
        format: 'Reel',
        platform: 'Instagram',
      },
    });
    assert.equal(idea.status, 201);
    const ideaId = idea.json.idea.id;

    const conv = await req('/api/marketing/ideas', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'convert', ideaId },
    });
    assert.equal(conv.status, 200);
    assert.equal(conv.json.idea.status, 'Converted');
    assert.equal(conv.json.contentItem.title, 'AI Design Review Walkthrough');

    const convAgain = await req('/api/marketing/ideas', {
      method: 'POST',
      cookie: empCookie,
      body: { action: 'convert', ideaId },
    });
    assert.equal(convAgain.status, 409);
  });

  await test('6. Campaigns, Shoots & Assets CRUD with RBAC', async () => {
    const cmp = await req('/api/marketing/campaigns', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        accountScope: 'Client',
        clientId: firstClientId,
        campaignName: 'New Year Showcase',
        objective: 'Reach & Footfall',
        startDate: '2026-12-25',
        endDate: '2027-01-05',
        budgetInr: 75000,
      },
    });
    assert.equal(cmp.status, 201);

    const shoot = await req('/api/marketing/shoots', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        accountScope: 'Client',
        clientId: firstClientId,
        title: 'Storefront Drone Shoot',
        shootDate: '2026-12-26',
        location: 'Jubilee Hills',
      },
    });
    assert.equal(shoot.status, 201);

    const asset = await req('/api/marketing/assets', {
      method: 'POST',
      cookie: empCookie,
      body: {
        accountScope: 'Aura Built',
        assetName: 'Q1 Motion Template',
        assetType: 'Design File',
        fileRef: 'assets/aura/motion-q1.aep',
      },
    });
    assert.equal(asset.status, 201);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nPhase 06 Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
