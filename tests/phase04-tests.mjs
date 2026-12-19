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
  await test('1. Unauthenticated Phase 04 API requests return 401', async () => {
    for (const p of [
      '/api/tasks',
      '/api/checkpoints',
      '/api/time-slots',
      '/api/site-visits',
      '/api/work-reports',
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

  const empLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'elena.vance@aurabuilt.local', password: 'AuraBuilt2026!' },
  });
  const empCookie = cookieFrom(empLogin.setCookie);

  // 2. Employee access & assignment restrictions
  await test('2. Employee cannot assign tasks to others or alter deadlines (403)', async () => {
    const assignOther = await req('/api/tasks', {
      method: 'POST',
      cookie: empCookie,
      body: { title: 'Unauthorized Assign', assigneeIds: ['emp-003'] },
    });
    assert.equal(assignOther.status, 403);

    const changeDeadline = await req('/api/tasks/tsk-002', {
      method: 'PATCH',
      cookie: empCookie,
      body: { dueDate: '2027-06-01' },
    });
    assert.equal(changeDeadline.status, 403);
  });

  // 3. Manager task creation & assignment
  let createdTaskId = '';
  await test('3. Manager can create and assign tasks to team members (201)', async () => {
    const res = await req('/api/tasks', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        title: 'Publishing Preparation',
        clientId: 'cl-001',
        projectId: 'prj-001',
        assigneeIds: ['emp-004'],
        priority: 'High',
        dueDate: '2026-12-22',
        estimatedHours: 6,
      },
    });
    assert.equal(res.status, 201);
    createdTaskId = res.json.task.id;
  });

  // 4. Dependency validation: circular dependency & incomplete dependency block
  await test('4. Circular dependency rejected (400) & incomplete dependency blocks completion (409)', async () => {
    const circular = await req('/api/tasks/tsk-002', {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { addDependencyTaskId: 'tsk-003' },
    });
    assert.equal(circular.status, 400);

    const blockedComplete = await req('/api/tasks/tsk-003/complete', {
      method: 'POST',
      cookie: empCookie,
      body: {},
    });
    assert.equal(blockedComplete.status, 409);

    const overrideComplete = await req('/api/tasks/tsk-003/complete', {
      method: 'POST',
      cookie: mgrCookie,
      body: { overrideReason: 'Client approved fast-track' },
    });
    assert.equal(overrideComplete.status, 200);
  });

  // 5. Concurrent task completion
  await test('5. Concurrent task completion produces one 200 and one 409 Conflict', async () => {
    const [r1, r2] = await Promise.all([
      req(`/api/tasks/${createdTaskId}/complete`, { method: 'POST', cookie: empCookie, body: {} }),
      req(`/api/tasks/${createdTaskId}/complete`, { method: 'POST', cookie: empCookie, body: {} }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409], `Expected [200, 409], got ${statuses}`);
  });

  // 6. Time slot overlap detection
  await test('6. Overlapping time slot returns 409 Conflict', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const overlap = await req('/api/time-slots', {
      method: 'POST',
      cookie: empCookie,
      body: {
        slotDate: today,
        startTime: '11:00',
        endTime: '12:30',
        activityDescription: 'Overlapping shoot prep',
      },
    });
    assert.equal(overlap.status, 409);
  });

  // 7. Site visit scheduling & completion
  await test('7. Manager schedules site visit (201) and updates status (200)', async () => {
    const sv = await req('/api/site-visits', {
      method: 'POST',
      cookie: mgrCookie,
      body: {
        title: 'Mall Atrium Inspection',
        location: 'Sri Sowbhagya Shopping Mall',
        visitDate: '2026-12-21',
        startTime: '10:00',
        endTime: '12:00',
        purpose: 'Photoshoot location check',
        assignedEmployeeId: 'emp-004',
      },
    });
    assert.equal(sv.status, 201);

    const upd = await req(`/api/site-visits/${sv.json.siteVisit.id}`, {
      method: 'PATCH',
      cookie: empCookie,
      body: { status: 'Completed', visitNotes: 'Lighting verified.' },
    });
    assert.equal(upd.status, 200);
  });

  // 8. Daily work report submission & manager feedback protection
  await test('8. Employee submits daily report (201), cannot edit manager feedback (403)', async () => {
    const rep = await req('/api/work-reports', {
      method: 'POST',
      cookie: empCookie,
      body: {
        summary: 'Completed reel selects',
        timeSpentMinutes: 360,
        nextDayPlan: 'Color grading',
      },
    });
    assert.equal(rep.status, 201);

    const empReview = await req(`/api/work-reports/${rep.json.workReport.id}`, {
      method: 'PATCH',
      cookie: empCookie,
      body: { reviewStatus: 'Reviewed', managerFeedback: 'Self review' },
    });
    assert.equal(empReview.status, 403);

    const mgrReview = await req(`/api/work-reports/${rep.json.workReport.id}`, {
      method: 'PATCH',
      cookie: mgrCookie,
      body: { reviewStatus: 'Reviewed', managerFeedback: 'Great progress' },
    });
    assert.equal(mgrReview.status, 200);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nPhase 04 Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
