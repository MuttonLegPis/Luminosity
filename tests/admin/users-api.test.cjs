'use strict';

// Characterization tests for api/admin/users.js — the admin-secret-gated
// Studio User provisioning API. The handler reads process.env at call time
// and has no injection seam, so every test stubs process.env and
// globalThis.fetch itself and restores both afterwards. Fake values only.

const test = require('node:test');
const assert = require('node:assert/strict');

const usersHandler = require('../../api/admin/users');
const { COOKIE_NAME, createAdminToken } = require('../../api/_lib/admin-session');

const TEST_USER_UUID = '11111111-2222-4333-8444-555555555555';
const CREATED_USER_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const FAKE_ADMIN_SECRET = 'fake-admin-secret-for-tests';
const FAKE_SUPABASE_URL = 'https://fake-project.supabase.co';
const FAKE_SERVICE_ROLE_KEY = 'fake-service-role-key';

const ENV_KEYS = [
  'ADMIN_SECRET_KEY',
  'SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY'
];

function createMockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;

  const res = {
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = value;
    },
    status(code) {
      statusCode = code;
      return res;
    },
    json(payload) {
      body = payload;
      return res;
    },
    get _status() {
      return statusCode;
    },
    get _headers() {
      return headers;
    },
    get _body() {
      return body;
    }
  };
  return res;
}

function makeJsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    async json() {
      return data;
    }
  };
}

// Env manager: snapshots the real env once per test, clears the keys this
// handler reads on every apply, and restores exactly once afterwards.
function makeEnvManager(t) {
  let saved = null;
  return function apply(values) {
    if (!saved) {
      saved = new Map();
      for (const key of ENV_KEYS) {
        saved.set(key, Object.prototype.hasOwnProperty.call(process.env, key)
          ? process.env[key]
          : undefined);
      }
      t.after(function () {
        for (const [key, value] of saved) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
      });
    }
    for (const key of ENV_KEYS) delete process.env[key];
    for (const [key, value] of Object.entries(values || {})) {
      if (value !== undefined) process.env[key] = value;
    }
  };
}

function createFetchSpy() {
  const calls = [];
  const state = { impl: null };
  return {
    calls: calls,
    setImpl: function (fn) {
      state.impl = fn;
    },
    fetchImpl: async function (url, fetchOpts) {
      const method = (fetchOpts && fetchOpts.method) || 'GET';
      calls.push({
        url: url,
        method: method,
        headers: (fetchOpts && fetchOpts.headers) || {},
        body: fetchOpts && fetchOpts.body
      });
      if (typeof state.impl !== 'function') {
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      }
      return state.impl(url, fetchOpts, method);
    }
  };
}

function stubFetch(t, spy) {
  const original = globalThis.fetch;
  globalThis.fetch = spy.fetchImpl;
  t.after(function () {
    globalThis.fetch = original;
  });
}

function usersEnv(overrides) {
  return Object.assign({
    ADMIN_SECRET_KEY: FAKE_ADMIN_SECRET,
    SUPABASE_URL: FAKE_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY
  }, overrides || {});
}

function validCookieHeader(secret, options) {
  const minted = createAdminToken(secret || FAKE_ADMIN_SECRET, options);
  return `${COOKIE_NAME}=${minted.token}`;
}

function adminReq(method, overrides) {
  return Object.assign({
    method: method,
    headers: { cookie: validCookieHeader() }
  }, overrides || {});
}

function assertNoStore(res) {
  assert.equal(res._headers['cache-control'], 'no-store');
}

test('500 when any required admin env value is missing', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);

  const missingSets = [
    { ADMIN_SECRET_KEY: undefined },
    { SUPABASE_URL: undefined, NEXT_PUBLIC_SUPABASE_URL: undefined },
    { SUPABASE_SERVICE_ROLE_KEY: undefined }
  ];
  for (const missing of missingSets) {
    applyEnv(usersEnv(missing));
    const res = createMockRes();
    await usersHandler(adminReq('GET'), res);
    assert.equal(res._status, 500);
    assert.equal(res._body.error, 'Admin server environment variables are not configured.');
    assertNoStore(res);
  }
  assert.equal(spy.calls.length, 0);
});

test('401 before any upstream call for every method when session cookie is missing, invalid, expired, wrong-key, or legacy x-admin-secret only', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  const expiredCookie = validCookieHeader(FAKE_ADMIN_SECRET, {
    nowSec: Math.floor(Date.now() / 1000) - 3600,
    ttlSec: 60
  });
  const wrongKeyCookie = validCookieHeader('different-admin-secret');

  const badHeaderSets = [
    { label: 'missing cookie', headers: {} },
    { label: 'tampered cookie', headers: { cookie: `${COOKIE_NAME}=forged.signature` } },
    { label: 'expired cookie', headers: { cookie: expiredCookie } },
    { label: 'wrong-key cookie', headers: { cookie: wrongKeyCookie } },
    { label: 'raw x-admin-secret without cookie', headers: { 'x-admin-secret': FAKE_ADMIN_SECRET } }
  ];

  for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
    for (const bad of badHeaderSets) {
      const res = createMockRes();
      await usersHandler({
        method: method,
        headers: bad.headers
      }, res);
      assert.equal(res._status, 401, `${method} with ${bad.label}`);
      assert.equal(res._body.error, 'Admin session expired or invalid. Unlock the admin console and try again.');
      assertNoStore(res);
    }
  }
  // T-11-13 / SECR-02: the cookie gate answers before the request ever reaches upstream.
  assert.equal(spy.calls.length, 0);
});

test('check order is env, then session cookie, then method', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);

  // Env missing beats an invalid cookie and a bad method.
  applyEnv(usersEnv({ ADMIN_SECRET_KEY: undefined }));
  let res = createMockRes();
  await usersHandler({ method: 'PUT', headers: { cookie: `${COOKIE_NAME}=bad.token` } }, res);
  assert.equal(res._status, 500);

  // An invalid cookie beats the method check.
  applyEnv(usersEnv());
  res = createMockRes();
  await usersHandler({ method: 'PUT', headers: { cookie: `${COOKIE_NAME}=bad.token` } }, res);
  assert.equal(res._status, 401);

  // With env and signed cookie valid, the method check finally runs.
  res = createMockRes();
  await usersHandler(adminReq('PUT'), res);
  assert.equal(res._status, 405);
  assert.equal(res._body.error, 'Method not allowed.');
  assertNoStore(res);
  assert.equal(spy.calls.length, 0);
});

test('GET maps profile rows to camelCase users and pins service headers', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async () => makeJsonResponse(200, [
    {
      user_id: TEST_USER_UUID,
      studio_user_id: 'maya',
      display_name: 'Maya R',
      is_active: true,
      created_at: '2026-12-01T00:00:00.000Z'
    },
    {
      user_id: CREATED_USER_UUID,
      studio_user_id: 'leo',
      display_name: null,
      is_active: false,
      created_at: '2026-12-02T00:00:00.000Z'
    }
  ]));

  const res = createMockRes();
  await usersHandler(adminReq('GET'), res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    users: [
      {
        id: TEST_USER_UUID,
        studioUserId: 'maya',
        displayName: 'Maya R',
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z'
      },
      {
        id: CREATED_USER_UUID,
        studioUserId: 'leo',
        displayName: '',
        isActive: false,
        createdAt: '2026-12-02T00:00:00.000Z'
      }
    ]
  });
  assertNoStore(res);

  assert.equal(spy.calls.length, 1);
  const listCall = spy.calls[0];
  assert.equal(listCall.method, 'GET');
  assert.ok(listCall.url.startsWith(`${FAKE_SUPABASE_URL}/rest/v1/studio_profiles?select=`));
  assert.ok(listCall.url.includes('order=created_at.desc,studio_user_id.asc'));
  assert.equal(listCall.headers.apikey, FAKE_SERVICE_ROLE_KEY);
  assert.equal(listCall.headers.Authorization, `Bearer ${FAKE_SERVICE_ROLE_KEY}`);
});

test('GET returns an empty users list when upstream rows are not an array', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async () => makeJsonResponse(200, { oops: true }));

  const res = createMockRes();
  await usersHandler(adminReq('GET'), res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { users: [] });
});

test('GET returns 502 when the upstream list fails', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async () => makeJsonResponse(500, { message: 'db down' }));

  const res = createMockRes();
  await usersHandler(adminReq('GET'), res);

  assert.equal(res._status, 502);
  assert.equal(res._body.error, 'Failed to load studio accounts from database.');
  assertNoStore(res);
});

test('POST rejects bad bodies, handles and short passwords with 400 without upstream calls', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  const cases = [
    { body: '{{{', error: 'Invalid JSON request body.' },
    { body: { studioUserId: 'M', displayName: 'M', password: 'password123' }, error: 'Studio User ID must be 2-32 lowercase letters, numbers, hyphens, or underscores, starting with a letter or number.' },
    { body: { studioUserId: 'maya', displayName: 'Maya', password: 'short' }, error: 'Password must be at least 8 characters. Enter a longer password and try again.' },
    { body: { studioUserId: 'maya', displayName: 'Maya' }, error: 'Password must be at least 8 characters. Enter a longer password and try again.' }
  ];
  for (const testCase of cases) {
    const res = createMockRes();
    await usersHandler(adminReq('POST', { body: testCase.body }), res);
    assert.equal(res._status, 400, JSON.stringify(testCase.body));
    assert.equal(res._body.error, testCase.error);
    assertNoStore(res);
  }
  assert.equal(spy.calls.length, 0);
});

test('POST returns 409 from the pre-check without creating an auth user', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET') {
      return makeJsonResponse(200, [{ user_id: 'existing-id', studio_user_id: 'maya' }]);
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: 'maya', displayName: 'Maya', password: 'password123' }
  }), res);

  assert.equal(res._status, 409);
  assert.ok(res._body.error.includes('already provisioned'));
  assertNoStore(res);
  assert.equal(spy.calls.length, 1);
});

test('POST returns 409 when the auth service reports a duplicate', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET') return makeJsonResponse(200, []);
    if (method === 'POST' && url.includes('/auth/v1/admin/users')) {
      return makeJsonResponse(409, { message: 'user already exists' });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: 'maya', displayName: 'Maya', password: 'password123' }
  }), res);

  assert.equal(res._status, 409);
  assert.ok(res._body.error.includes('already provisioned'));
  assert.equal(spy.calls.length, 2);
});

test('POST returns 502 when the auth service fails or returns no id', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  // Upstream failure surfaces the upstream message.
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET') return makeJsonResponse(200, []);
    if (method === 'POST' && url.includes('/auth/v1/admin/users')) {
      return makeJsonResponse(500, { msg: 'Auth backend down' });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });
  let res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: 'maya', displayName: 'Maya', password: 'password123' }
  }), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, 'Auth backend down');

  // A successful auth response without an id is also 502.
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET') return makeJsonResponse(200, []);
    if (method === 'POST' && url.includes('/auth/v1/admin/users')) {
      return makeJsonResponse(200, { ok: true });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });
  res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: 'maya', displayName: 'Maya', password: 'password123' }
  }), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, 'Authentication service returned an invalid user record.');
  assertNoStore(res);
});

test('POST rolls back the auth user and returns 409 when the profile insert conflicts', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET') return makeJsonResponse(200, []);
    if (method === 'POST' && url.includes('/auth/v1/admin/users')) {
      return makeJsonResponse(200, { id: CREATED_USER_UUID, created_at: '2026-12-30T00:00:00.000Z' });
    }
    if (method === 'POST' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(409, { code: '23505' });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: 'maya', displayName: 'Maya', password: 'password123' }
  }), res);

  assert.equal(res._status, 409);
  assert.ok(res._body.error.includes('already provisioned'));
  assertNoStore(res);

  // Pre-check GET, auth create, failed profile insert, rollback DELETE.
  assert.equal(spy.calls.length, 4);
  const rollback = spy.calls[3];
  assert.equal(rollback.method, 'DELETE');
  assert.equal(rollback.url, `${FAKE_SUPABASE_URL}/auth/v1/admin/users/${CREATED_USER_UUID}`);
});

test('POST rolls back the auth user and returns 502 when the profile insert fails', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET') return makeJsonResponse(200, []);
    if (method === 'POST' && url.includes('/auth/v1/admin/users')) {
      return makeJsonResponse(200, { id: CREATED_USER_UUID, created_at: '2026-12-30T00:00:00.000Z' });
    }
    if (method === 'POST' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(500, { message: 'db down' });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: 'maya', displayName: 'Maya', password: 'password123' }
  }), res);

  assert.equal(res._status, 502);
  assert.equal(res._body.error, 'Failed to create studio profile record.');
  assertNoStore(res);
  assert.equal(spy.calls.length, 4);
  assert.equal(spy.calls[3].method, 'DELETE');
});

test('POST returns 201 and pins the auth and profile payloads', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET') return makeJsonResponse(200, []);
    if (method === 'POST' && url.includes('/auth/v1/admin/users')) {
      return makeJsonResponse(200, { id: CREATED_USER_UUID, created_at: '2026-12-30T00:00:00.000Z' });
    }
    if (method === 'POST' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{
        user_id: CREATED_USER_UUID,
        studio_user_id: 'maya',
        display_name: 'Maya',
        is_active: true,
        created_at: '2026-12-30T00:00:00.000Z'
      }]);
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: '  Maya  ', displayName: ' Maya ', password: 'password123' }
  }), res);

  assert.equal(res._status, 201);
  assert.deepEqual(res._body, {
    user: {
      id: CREATED_USER_UUID,
      studioUserId: 'maya',
      displayName: 'Maya',
      isActive: true,
      createdAt: '2026-12-30T00:00:00.000Z'
    }
  });
  assertNoStore(res);

  assert.equal(spy.calls.length, 3);
  const authCall = spy.calls[1];
  assert.equal(authCall.url, `${FAKE_SUPABASE_URL}/auth/v1/admin/users`);
  assert.deepEqual(JSON.parse(authCall.body), {
    email: 'maya@users.luminosity.internal',
    password: 'password123',
    email_confirm: true,
    user_metadata: { studio_user_id: 'maya', display_name: 'Maya' }
  });
  const profileCall = spy.calls[2];
  assert.deepEqual(JSON.parse(profileCall.body), {
    user_id: CREATED_USER_UUID,
    studio_user_id: 'maya',
    display_name: 'Maya',
    is_active: true
  });
  assert.equal(profileCall.headers.Prefer, 'return=representation');
});

test('PATCH rejects bad bodies and fields with 400 without upstream calls', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  const cases = [
    { body: '{{{', error: 'Invalid JSON request body.' },
    { body: {}, error: 'Missing userId.' },
    { body: { userId: 'not-a-uuid', isActive: true }, error: 'Invalid userId format.' },
    { body: { userId: TEST_USER_UUID }, error: 'No fields to update.' },
    { body: { userId: TEST_USER_UUID, password: 'short' }, error: 'Password must be at least 8 characters. Enter a longer password and try again.' },
    { body: { userId: TEST_USER_UUID, isActive: 'yes' }, error: 'isActive must be a boolean.' }
  ];
  for (const testCase of cases) {
    const res = createMockRes();
    await usersHandler(adminReq('PATCH', { body: testCase.body }), res);
    assert.equal(res._status, 400, JSON.stringify(testCase.body));
    assert.equal(res._body.error, testCase.error);
    assertNoStore(res);
  }
  assert.equal(spy.calls.length, 0);
});

test('PATCH returns 404 when the auth user or the profile is gone', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  // Auth lookup 404.
  spy.setImpl(async () => makeJsonResponse(404, { message: 'User not found' }));
  let res = createMockRes();
  await usersHandler(adminReq('PATCH', {
    body: { userId: TEST_USER_UUID, isActive: true }
  }), res);
  assert.equal(res._status, 404);
  assert.equal(res._body.error, 'Studio user not found.');

  // Auth exists but the profile row is missing (isActive path).
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/auth/v1/admin/users/')) {
      return makeJsonResponse(200, { user: { id: TEST_USER_UUID, user_metadata: {} } });
    }
    return makeJsonResponse(200, []);
  });
  res = createMockRes();
  await usersHandler(adminReq('PATCH', {
    body: { userId: TEST_USER_UUID, isActive: true }
  }), res);
  assert.equal(res._status, 404);
  assert.equal(res._body.error, 'Studio profile not found.');
  assertNoStore(res);
});

test('PATCH updates isActive and pins the ban_duration and profile payloads', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET' && url.includes('/auth/v1/admin/users/')) {
      return makeJsonResponse(200, {
        user: { id: TEST_USER_UUID, user_metadata: { studio_user_id: 'maya' } }
      });
    }
    if (method === 'GET' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{
        user_id: TEST_USER_UUID,
        studio_user_id: 'maya',
        display_name: 'Maya',
        is_active: true,
        created_at: '2026-12-01T00:00:00.000Z'
      }]);
    }
    if (method === 'PUT') return makeJsonResponse(200, {});
    if (method === 'PATCH' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{
        user_id: TEST_USER_UUID,
        studio_user_id: 'maya',
        display_name: 'Maya',
        is_active: false,
        created_at: '2026-12-01T00:00:00.000Z'
      }]);
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('PATCH', {
    body: { userId: TEST_USER_UUID, isActive: false }
  }), res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    user: {
      id: TEST_USER_UUID,
      studioUserId: 'maya',
      displayName: 'Maya',
      isActive: false,
      createdAt: '2026-12-01T00:00:00.000Z'
    }
  });
  assertNoStore(res);

  // Two lookups, the auth PUT and the profile PATCH.
  assert.equal(spy.calls.length, 4);
  assert.deepEqual(JSON.parse(spy.calls[2].body), { ban_duration: '876000h' });
  assert.deepEqual(JSON.parse(spy.calls[3].body), { is_active: false });
});

test('PATCH updates only the password and skips the profile table', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET' && url.includes('/auth/v1/admin/users/')) {
      return makeJsonResponse(200, { user: { id: TEST_USER_UUID, user_metadata: {} } });
    }
    if (method === 'GET' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{
        user_id: TEST_USER_UUID,
        studio_user_id: 'maya',
        display_name: 'Maya',
        is_active: true,
        created_at: '2026-12-01T00:00:00.000Z'
      }]);
    }
    if (method === 'PUT') return makeJsonResponse(200, {});
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('PATCH', {
    body: { userId: TEST_USER_UUID, password: 'newpassword1' }
  }), res);

  assert.equal(res._status, 200);
  assertNoStore(res);
  // Two lookups plus the auth PUT — no profile write for a password-only update.
  assert.equal(spy.calls.length, 3);
  assert.deepEqual(JSON.parse(spy.calls[2].body), { password: 'newpassword1' });
});

test('PATCH rolls back the auth update when the profile write fails', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'GET' && url.includes('/auth/v1/admin/users/')) {
      return makeJsonResponse(200, {
        user: { id: TEST_USER_UUID, user_metadata: { studio_user_id: 'maya' } }
      });
    }
    if (method === 'GET' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{
        user_id: TEST_USER_UUID,
        studio_user_id: 'maya',
        display_name: 'Maya',
        is_active: true,
        created_at: '2026-12-01T00:00:00.000Z'
      }]);
    }
    if (method === 'PUT') {
      // First PUT applies the change; the second is the rollback.
      if (spy.calls.filter(c => c.method === 'PUT').length === 1) {
        return makeJsonResponse(200, {});
      }
      return makeJsonResponse(200, {});
    }
    if (method === 'PATCH' && url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(500, { message: 'db down' });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await usersHandler(adminReq('PATCH', {
    body: { userId: TEST_USER_UUID, isActive: false }
  }), res);

  assert.equal(res._status, 502);
  assert.equal(res._body.error, 'Failed to update studio profile.');
  assertNoStore(res);

  // Two lookups, apply PUT, failed profile PATCH, rollback PUT.
  assert.equal(spy.calls.length, 5);
  const rollback = spy.calls[4];
  assert.equal(rollback.method, 'PUT');
  // The existing profile was active, so the rollback clears the ban.
  assert.deepEqual(JSON.parse(rollback.body), { ban_duration: 'none' });
});

test('DELETE reads the userId from the query, the URL or the body', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async () => makeJsonResponse(200, {}));

  const expectedBody = { success: true, deletedUserId: TEST_USER_UUID };

  // req.query wins, even over a conflicting body value.
  let res = createMockRes();
  await usersHandler(adminReq('DELETE', {
    query: { userId: TEST_USER_UUID },
    body: { userId: CREATED_USER_UUID }
  }), res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, expectedBody);

  // Falls back to the URL querystring.
  res = createMockRes();
  await usersHandler({
    method: 'DELETE',
    headers: { cookie: validCookieHeader() },
    url: `/api/admin/users?userId=${TEST_USER_UUID}`
  }, res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, expectedBody);

  // Falls back to the JSON body.
  res = createMockRes();
  await usersHandler(adminReq('DELETE', { body: { userId: TEST_USER_UUID } }), res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, expectedBody);

  assert.equal(spy.calls.length, 3);
  for (const call of spy.calls) {
    assert.equal(call.method, 'DELETE');
    assert.equal(call.url, `${FAKE_SUPABASE_URL}/auth/v1/admin/users/${TEST_USER_UUID}`);
    assert.equal(call.headers.apikey, FAKE_SERVICE_ROLE_KEY);
  }
  assertNoStore(res);
});

test('DELETE rejects missing, malformed and invalid userIds with 400', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  const cases = [
    { req: adminReq('DELETE'), error: 'Missing userId.' },
    { req: adminReq('DELETE', { body: { userId: 'not-a-uuid' } }), error: 'Invalid userId format.' },
    { req: adminReq('DELETE', { body: '{{{' }), error: 'Invalid JSON request body.' }
  ];
  for (const testCase of cases) {
    const res = createMockRes();
    await usersHandler(testCase.req, res);
    assert.equal(res._status, 400, testCase.req.body ? String(testCase.req.body) : 'no body');
    assert.equal(res._body.error, testCase.error);
    assertNoStore(res);
  }
  assert.equal(spy.calls.length, 0);
});

test('DELETE returns 404 for a missing user and 502 for an upstream failure', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  spy.setImpl(async () => makeJsonResponse(404, { message: 'not found' }));
  let res = createMockRes();
  await usersHandler(adminReq('DELETE', { query: { userId: TEST_USER_UUID } }), res);
  assert.equal(res._status, 404);
  assert.equal(res._body.error, 'Studio user not found.');

  spy.setImpl(async () => makeJsonResponse(500, { message: 'boom' }));
  res = createMockRes();
  await usersHandler(adminReq('DELETE', { query: { userId: TEST_USER_UUID } }), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, 'Failed to delete studio user.');
  assertNoStore(res);
});

test('a throwing fetch becomes 502 on every method path', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());
  spy.setImpl(async () => { throw new Error('network down'); });

  const upstreamError = 'Unable to reach studio authentication service. Refresh the page or check server configuration.';

  let res = createMockRes();
  await usersHandler(adminReq('GET'), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, upstreamError);

  res = createMockRes();
  await usersHandler(adminReq('POST', {
    body: { studioUserId: 'maya', displayName: 'Maya', password: 'password123' }
  }), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, upstreamError);

  res = createMockRes();
  await usersHandler(adminReq('DELETE', { query: { userId: TEST_USER_UUID } }), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, upstreamError);
  assertNoStore(res);
});

test('IN-03: POST /api/admin/users rejects oversized (>64 KB) string JSON body with 400 and no upstream fetch', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  const oversized = JSON.stringify({
    studioUserId: 'maya',
    displayName: 'Maya',
    password: 'x'.repeat(66000)
  });
  const res = createMockRes();
  await usersHandler(adminReq('POST', { body: oversized }), res);

  assert.equal(res._status, 400);
  assert.equal(res._body.error, 'Invalid JSON request body.');
  assert.equal(spy.calls.length, 0);
  assertNoStore(res);
});

test('PATCH rejects non-string password values with 400 and zero upstream calls', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  for (const password of [12345678, null, {}]) {
    const res = createMockRes();
    await usersHandler(adminReq('PATCH', {
      body: { userId: TEST_USER_UUID, password }
    }), res);
    assert.equal(res._status, 400, JSON.stringify(password));
    assert.equal(res._body.error, 'Password must be at least 8 characters. Enter a longer password and try again.');
    assertNoStore(res);
  }
  assert.equal(spy.calls.length, 0);
});

test('PATCH returns 404 for a password-only reset when the auth user is missing', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(usersEnv());

  spy.setImpl(async () => makeJsonResponse(404, { message: 'User not found' }));
  const res = createMockRes();
  await usersHandler(adminReq('PATCH', {
    body: { userId: TEST_USER_UUID, password: 'newpassword1' }
  }), res);

  assert.equal(res._status, 404);
  assert.equal(res._body.error, 'Studio user not found.');
  assertNoStore(res);
  assert.ok(spy.calls.every(c => c.method === 'GET'));
  assert.equal(spy.calls.length, 2);
});