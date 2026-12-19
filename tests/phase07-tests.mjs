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
  // 1. Authentication & Production fail-closed
  await test('1. Unauthenticated Phase 07 API requests return 401 & Prod fails closed', async () => {
    for (const p of [
      '/api/inbox',
      '/api/inbox/gmail/connect',
      '/api/inbox/gmail/messages',
      '/api/inbox/team',
      '/api/inbox/clients',
      '/api/notifications',
      '/api/inbox/search?q=test',
    ]) {
      const r = await req(DEV_BASE, p);
      assert.equal(r.status, 401, `Expected 401 on ${p}, got ${r.status}`);
    }
    const prod = await req(PROD_BASE, '/api/inbox');
    assert.ok(prod.status === 401 || prod.status === 503);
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
  assert.ok(firstClientId);

  // 2. Gmail honest disconnected state & OAuth security
  await test('2. Gmail returns honest disconnected/unconfigured state (503) & rejects invalid OAuth callback state', async () => {
    const status = await req(DEV_BASE, '/api/inbox/gmail/connect', { cookie: mgrCookie });
    assert.equal(status.status, 200);
    assert.equal(status.json.configured, false);

    const start = await req(DEV_BASE, '/api/inbox/gmail/connect', {
      method: 'POST',
      cookie: mgrCookie,
    });
    assert.equal(start.status, 503);

    const sendAttempt = await req(DEV_BASE, '/api/inbox/gmail/messages', {
      method: 'POST',
      cookie: mgrCookie,
      body: { to: 'client@example.com', subject: 'Test', body: 'Hello' },
    });
    assert.equal(sendAttempt.status, 503);

    const badCb = await req(DEV_BASE, '/api/inbox/gmail/callback?code=abc&state=tampered', {
      cookie: mgrCookie,
    });
    assert.ok(badCb.status === 403 || badCb.status === 503);
  });

  // 3. Team conversation creation, participant isolation & message sending
  await test('3. Team conversation creation, message sending, and participant isolation (403)', async () => {
    const created = await req(DEV_BASE, '/api/inbox/team', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        conversationType: 'group',
        title: 'Managers Private Sync',
        participantIds: ['emp-001'],
      },
    });
    assert.equal(created.status, 201);
    const convId = created.json.conversation.id;

    const msg = await req(DEV_BASE, `/api/inbox/team/${convId}/messages`, {
      method: 'POST',
      cookie: mgrCookie,
      body: { body: 'Confidential Q1 budget planning.' },
    });
    assert.equal(msg.status, 201);

    const empRead = await req(DEV_BASE, `/api/inbox/team/${convId}/messages`, {
      cookie: empCookie,
    });
    assert.equal(empRead.status, 403);

    const empPost = await req(DEV_BASE, `/api/inbox/team/${convId}/messages`, {
      method: 'POST',
      cookie: empCookie,
      body: { body: 'Unauthorized intrusion' },
    });
    assert.equal(empPost.status, 403);
  });

  // 4. Client conversation, assignment RBAC, internal notes & history
  let clientConvId = '';
  await test('4. Client conversation assignment, internal notes & employee isolation', async () => {
    const cc = await req(DEV_BASE, '/api/inbox/clients', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        clientId: firstClientId,
        subject: 'Q1 Social Retainer Renewal',
        priority: 'High',
      },
    });
    assert.equal(cc.status, 201);
    clientConvId = cc.json.conversation.id;

    // Unassigned employee cannot see manager's client conversation
    const empDetails = await req(DEV_BASE, `/api/inbox/clients/${clientConvId}`, {
      cookie: empCookie,
    });
    assert.equal(empDetails.status, 404);

    // Manager assigns to Elena (emp-004)
    const assign = await req(DEV_BASE, `/api/inbox/clients/${clientConvId}`, {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { assignedToId: 'emp-004', status: 'In Progress' },
    });
    assert.equal(assign.status, 200);
    assert.equal(assign.json.conversation.assignedToId, 'emp-004');

    // Employee cannot reassign (403)
    const empReassign = await req(DEV_BASE, `/api/inbox/clients/${clientConvId}`, {
      method: 'PATCH',
      cookie: empCookie,
      body: { assignedToId: 'emp-002' },
    });
    assert.equal(empReassign.status, 403);

    // Internal note added & assignment history preserved
    const note = await req(DEV_BASE, `/api/inbox/clients/${clientConvId}`, {
      method: 'POST',
      cookie: mgrCookie,
      body: { noteBody: 'Internal-only margin target: 42%.' },
    });
    assert.equal(note.status, 201);
    assert.equal(note.json.note.isInternalOnly, true);

    const details = await req(DEV_BASE, `/api/inbox/clients/${clientConvId}`, {
      cookie: mgrCookie,
    });
    assert.equal(details.status, 200);
    assert.ok(details.json.internalNotes.length >= 1);
    assert.ok(details.json.assignments.length >= 1);
  });

  // 5. Notifications persistence & duplicate prevention (409)
  await test('5. Notification persistence, duplicate prevention (409) & mark read', async () => {
    const key = `phase07-test-dedupe-${Date.now()}`;
    const n1 = await req(DEV_BASE, '/api/notifications', {
      method: 'POST',
      cookie: empCookie,
      body: {
        sourcePhase: 'Phase 04',
        category: 'Operations',
        title: 'Task Assigned',
        message: 'You were assigned a new reel edit.',
        eventDedupeKey: key,
      },
    });
    assert.equal(n1.status, 201);

    const n2 = await req(DEV_BASE, '/api/notifications', {
      method: 'POST',
      cookie: empCookie,
      body: {
        sourcePhase: 'Phase 04',
        category: 'Operations',
        title: 'Task Assigned',
        message: 'You were assigned a new reel edit.',
        eventDedupeKey: key,
      },
    });
    assert.equal(n2.status, 409);

    const mark = await req(DEV_BASE, '/api/notifications', {
      method: 'PATCH',
      cookie: empCookie,
      body: { action: 'mark_all_read' },
    });
    assert.equal(mark.status, 200);
    assert.ok(mark.json.notifications.every((n) => n.isRead === true));
  });

  // 6. Search respects permissions
  await test('6. Global communication search excludes unauthorized team messages', async () => {
    const empSearch = await req(DEV_BASE, '/api/inbox/search?q=Confidential', {
      cookie: empCookie,
    });
    assert.equal(empSearch.status, 200);
    assert.equal(empSearch.json.teamMessages.length, 0);

    const mgrSearch = await req(DEV_BASE, '/api/inbox/search?q=Confidential', {
      cookie: mgrCookie,
    });
    assert.equal(mgrSearch.status, 200);
    assert.ok(mgrSearch.json.teamMessages.length >= 1);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nPhase 07 Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
