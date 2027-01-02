'use strict';

// Characterization tests for api/auth/login.js — server-side Studio User ID +
// password sign-in. The handler reads process.env at call time and has no
// injection seam, so every test stubs process.env and globalThis.fetch itself
// and restores both afterwards. Fake values only.

const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

const loginHandler = require('../../api/auth/login');
const lockout = require('../../api/_lib/lockout');
const { SCHEMA_SQL } = require('../_paths.cjs');

const TEST_USER_UUID = '11111111-2222-4333-8444-555555555555';
const FAKE_SUPABASE_URL = 'https://fake-project.supabase.co';
const FAKE_ANON_KEY = 'fake-anon-key';
const FAKE_SERVICE_ROLE_KEY = 'fake-service-role-key';

const ENV_KEYS = [
  'SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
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

function loginEnv(overrides) {
  return Object.assign({
    SUPABASE_URL: FAKE_SUPABASE_URL,
    SUPABASE_ANON_KEY: FAKE_ANON_KEY
  }, overrides || {});
}

function postReq(body, headers) {
  return { method: 'POST', body: body, headers: headers || {} };
}

function createInMemoryLockoutRouter(store) {
  const rows = store || new Map();

  return function handleLockout(url, opts, method) {
    if (url.includes('/rest/v1/auth_lockouts')) {
      const match = url.match(/lock_key=eq\.([^&]+)/);
      const lockKey = match ? decodeURIComponent(match[1]) : '';
      if (method === 'GET') {
        const entry = rows.get(lockKey);
        return makeJsonResponse(200, entry ? [entry] : []);
      }
      if (method === 'DELETE') {
        rows.delete(lockKey);
        return makeJsonResponse(204, null);
      }
    }
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt') && method === 'POST') {
      const payload = JSON.parse(opts.body);
      const lockKey = payload.p_lock_key;
      const maxAttempts = payload.p_max_attempts || 5;
      const windowSeconds = payload.p_window_seconds || 900;
      const lockoutSeconds = payload.p_lockout_seconds || 900;
      const nowMs = Date.now();
      let entry = rows.get(lockKey);

      if (entry && entry.locked_until && Date.parse(entry.locked_until) > nowMs) {
        const retryAfterSeconds = Math.max(1, Math.ceil((Date.parse(entry.locked_until) - nowMs) / 1000));
        return makeJsonResponse(200, [{
          failed_attempts: entry.failed_attempts,
          allowed: false,
          locked_until: entry.locked_until,
          retry_after_seconds: retryAfterSeconds
        }]);
      }

      if (
        !entry ||
        (entry.locked_until && Date.parse(entry.locked_until) <= nowMs) ||
        Date.parse(entry.first_failed_at) < nowMs - windowSeconds * 1000
      ) {
        entry = {
          lock_key: lockKey,
          failed_attempts: 1,
          first_failed_at: new Date(nowMs).toISOString(),
          locked_until: maxAttempts <= 1 ? new Date(nowMs + lockoutSeconds * 1000).toISOString() : null
        };
      } else {
        const nextCount = entry.failed_attempts + 1;
        entry = {
          lock_key: lockKey,
          failed_attempts: nextCount,
          first_failed_at: entry.first_failed_at,
          locked_until: nextCount >= maxAttempts ? new Date(nowMs + lockoutSeconds * 1000).toISOString() : null
        };
      }

      rows.set(lockKey, entry);
      const retryAfterSeconds = entry.locked_until && Date.parse(entry.locked_until) > nowMs
        ? Math.ceil((Date.parse(entry.locked_until) - nowMs) / 1000)
        : 0;
      return makeJsonResponse(200, [{
        failed_attempts: entry.failed_attempts,
        allowed: true,
        locked_until: entry.locked_until,
        retry_after_seconds: retryAfterSeconds
      }]);
    }
    return null;
  };
}

const INVALID_CREDENTIALS = 'Invalid Studio User ID or password. Verify your credentials with a studio administrator and try again.';
const UPSTREAM_ERROR = 'Unable to reach studio authentication service. Refresh the page or check server configuration.';

function tokenSuccess(overrides) {
  return Object.assign({
    access_token: 'fake-access-token',
    refresh_token: 'fake-refresh-token',
    expires_in: 3600,
    expires_at: 1893456000,
    token_type: 'bearer',
    user: {
      id: TEST_USER_UUID,
      user_metadata: { studio_user_id: 'maya', display_name: 'Maya R' }
    }
  }, overrides || {});
}

test('405 for any method other than POST', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv());

  for (const method of ['GET', 'PUT', 'DELETE']) {
    const res = createMockRes();
    await loginHandler({ method: method }, res);
    assert.equal(res._status, 405);
    assert.deepEqual(res._body, { error: 'Method not allowed.' });
    assert.equal(res._headers['cache-control'], 'no-store');
    assert.equal(res._headers['content-type'], 'application/json');
  }
  assert.equal(spy.calls.length, 0);
});

test('400 for invalid JSON request bodies', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv());

  // A string that is not JSON, and a string that parses to a non-object.
  for (const body of ['{{{', '123']) {
    const res = createMockRes();
    await loginHandler(postReq(body), res);
    assert.equal(res._status, 400, body);
    assert.equal(res._body.error, 'Invalid JSON request body.');
    assert.equal(res._headers['cache-control'], 'no-store');
  }
  assert.equal(spy.calls.length, 0);
});

test('400 for invalid handles and missing or non-string passwords, with zero upstream calls', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv());

  const cases = [
    // No body at all: readJsonBody resolves {} which then fails the handle rule.
    { req: { method: 'POST' }, label: 'missing body' },
    { req: postReq({ password: 'password123' }), label: 'no handle' },
    { req: postReq({ userId: 'M', password: 'password123' }), label: 'one-char handle' },
    { req: postReq({ userId: 'maya' }), label: 'no password' },
    { req: postReq({ userId: 'maya', password: 123 }), label: 'non-string password' }
  ];
  for (const testCase of cases) {
    const res = createMockRes();
    await loginHandler(testCase.req, res);
    assert.equal(res._status, 400, testCase.label);
    assert.equal(res._body.error, INVALID_CREDENTIALS, testCase.label);
    assert.equal(res._headers['cache-control'], 'no-store');
  }
  assert.equal(spy.calls.length, 0);
});

test('500 when the Supabase env is missing, after the credential check', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);

  const validBody = { userId: 'maya', password: 'password123' };

  // Credentials are validated before the env, so a bad handle still 400s.
  applyEnv(loginEnv({ SUPABASE_URL: undefined, NEXT_PUBLIC_SUPABASE_URL: undefined }));
  let res = createMockRes();
  await loginHandler(postReq({ userId: 'M', password: 'password123' }), res);
  assert.equal(res._status, 400);

  // Valid credentials but no URL (both variants missing).
  res = createMockRes();
  await loginHandler(postReq(validBody), res);
  assert.equal(res._status, 500);
  assert.equal(res._body.error, UPSTREAM_ERROR);

  // No anon key either.
  applyEnv(loginEnv({ SUPABASE_ANON_KEY: undefined, NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined }));
  res = createMockRes();
  await loginHandler(postReq(validBody), res);
  assert.equal(res._status, 500);
  assert.equal(res._body.error, UPSTREAM_ERROR);
  assert.equal(res._headers['cache-control'], 'no-store');

  assert.equal(spy.calls.length, 0);
});

test('401 maps upstream 400 and 401 to the invalid-credentials message and pins the token request', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv());

  for (const upstreamStatus of [400, 401]) {
    spy.setImpl(async () => makeJsonResponse(upstreamStatus, { error: 'invalid login credentials' }));
    const res = createMockRes();
    await loginHandler(postReq({ userId: '  Maya-2  ', password: 'password123' }), res);
    assert.equal(res._status, 401);
    assert.equal(res._body.error, INVALID_CREDENTIALS);
    assert.equal(res._headers['cache-control'], 'no-store');
  }

  // Two upstream calls, both the password grant. The handle is trimmed and
  // lower-cased into the internal email; no service-role profile lookup runs
  // because the failure path never reaches it.
  assert.equal(spy.calls.length, 2);
  for (const call of spy.calls) {
    assert.equal(call.method, 'POST');
    assert.equal(call.url, `${FAKE_SUPABASE_URL}/auth/v1/token?grant_type=password`);
    assert.equal(call.headers.apikey, FAKE_ANON_KEY);
    assert.equal(call.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(call.body), {
      email: 'maya-2@users.luminosity.internal',
      password: 'password123'
    });
  }
});

test('502 for upstream failures, malformed successes and throwing fetches', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  const validBody = { userId: 'maya', password: 'password123' };

  // Any non-ok upstream status outside 400/401 is 502.
  spy.setImpl(async () => makeJsonResponse(500, { message: 'auth down' }));
  let res = createMockRes();
  await loginHandler(postReq(validBody), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, UPSTREAM_ERROR);

  // A 200 without an access token or user id is also 502.
  spy.setImpl(async () => makeJsonResponse(200, { token: 'nope' }));
  res = createMockRes();
  await loginHandler(postReq(validBody), res);
  assert.equal(res._status, 502);

  spy.setImpl(async () => makeJsonResponse(200, { access_token: 'tok', user: {} }));
  res = createMockRes();
  await loginHandler(postReq(validBody), res);
  assert.equal(res._status, 502);

  // A throwing fetch is caught by the handler.
  spy.setImpl(async () => { throw new Error('network down'); });
  res = createMockRes();
  await loginHandler(postReq(validBody), res);
  assert.equal(res._status, 502);
  assert.equal(res._body.error, UPSTREAM_ERROR);
  assert.equal(res._headers['cache-control'], 'no-store');
});

test('403 when the profile row says the account is disabled', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt')) {
      return makeJsonResponse(200, [{ failed_attempts: 1, allowed: true, retry_after_seconds: 0 }]);
    }
    if (url.includes('/rest/v1/auth_lockouts')) {
      return method === 'DELETE' ? makeJsonResponse(204, null) : makeJsonResponse(200, []);
    }
    if (url.includes('/auth/v1/token')) return makeJsonResponse(200, tokenSuccess());
    if (url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{
        studio_user_id: 'maya',
        display_name: 'Maya R',
        is_active: false
      }]);
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });

  const res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);

  assert.equal(res._status, 403);
  // Pinned as-is: the login 403 message carries an admin-contact suffix that
  // the session API's 403 does not.
  assert.equal(res._body.error, 'Your studio account has been disabled. Contact a studio administrator.');
  assert.equal(res._headers['cache-control'], 'no-store');

  const profileCall = spy.calls.find((c) => c.url.includes('/rest/v1/studio_profiles'));
  assert.ok(profileCall, 'expected studio_profiles lookup');
  assert.equal(profileCall.method, 'GET');
  assert.equal(profileCall.url,
    `${FAKE_SUPABASE_URL}/rest/v1/studio_profiles?user_id=eq.${TEST_USER_UUID}&select=studio_user_id,display_name,is_active&limit=1`);
  assert.equal(profileCall.headers.apikey, FAKE_SERVICE_ROLE_KEY);
  assert.equal(profileCall.headers.Authorization, `Bearer ${FAKE_SERVICE_ROLE_KEY}`);

  assert.ok(spy.calls.some((c) => c.method === 'POST' && c.url.includes('/rest/v1/rpc/reserve_auth_attempt')));
  assert.ok(spy.calls.some((c) => c.method === 'DELETE' && c.url.includes('/rest/v1/auth_lockouts')));
});

test('200 pins the session payload and the profile enrichment', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt')) {
      return makeJsonResponse(200, [{ failed_attempts: 1, allowed: true, retry_after_seconds: 0 }]);
    }
    if (url.includes('/rest/v1/auth_lockouts')) {
      return method === 'DELETE' ? makeJsonResponse(204, null) : makeJsonResponse(200, []);
    }
    if (url.includes('/auth/v1/token')) return makeJsonResponse(200, tokenSuccess());
    if (url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{
        studio_user_id: 'maya-primary',
        display_name: 'Maya Primary',
        is_active: true
      }]);
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });

  const res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    access_token: 'fake-access-token',
    refresh_token: 'fake-refresh-token',
    expires_in: 3600,
    expires_at: 1893456000,
    token_type: 'bearer',
    user: {
      id: TEST_USER_UUID,
      studioUserId: 'maya-primary',
      displayName: 'Maya Primary'
    }
  });
  assert.equal(res._headers['cache-control'], 'no-store');
  assert.ok(spy.calls.some((c) => c.method === 'POST' && c.url.includes('/rest/v1/rpc/reserve_auth_attempt')));
  assert.ok(spy.calls.some((c) => c.method === 'DELETE' && c.url.includes('/rest/v1/auth_lockouts')));
  assert.ok(spy.calls.some((c) => c.method === 'GET' && c.url.includes('/rest/v1/studio_profiles')));
});

test('200 falls back to metadata and the handle when the profile is thin', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);

  // No service-role key: the profile lookup and lockout queries are skipped entirely.
  applyEnv(loginEnv());
  spy.setImpl(async () => makeJsonResponse(200, tokenSuccess({
    refresh_token: undefined,
    expires_in: undefined,
    expires_at: undefined,
    token_type: undefined,
    user: {
      id: TEST_USER_UUID,
      user_metadata: { studio_user_id: 'maya', display_name: 'Maya R' }
    }
  })));
  let res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    access_token: 'fake-access-token',
    refresh_token: '',
    expires_in: 3600,
    expires_at: null,
    token_type: 'bearer',
    user: {
      id: TEST_USER_UUID,
      studioUserId: 'maya',
      displayName: 'Maya R'
    }
  });
  assert.equal(spy.calls.length, 1);

  // An empty profile list keeps the metadata values.
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt')) {
      return makeJsonResponse(200, [{ failed_attempts: 1, allowed: true, retry_after_seconds: 0 }]);
    }
    if (url.includes('/rest/v1/auth_lockouts')) {
      return method === 'DELETE' ? makeJsonResponse(204, null) : makeJsonResponse(200, []);
    }
    if (url.includes('/auth/v1/token')) return makeJsonResponse(200, tokenSuccess());
    if (url.includes('/rest/v1/studio_profiles')) return makeJsonResponse(200, []);
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });
  res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);
  assert.equal(res._status, 200);
  assert.equal(res._body.user.studioUserId, 'maya');
  assert.equal(res._body.user.displayName, 'Maya R');

  // A display name that is not a string keeps the metadata value, and a
  // displayName that ends up empty falls back to the studio user id.
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt')) {
      return makeJsonResponse(200, [{ failed_attempts: 1, allowed: true, retry_after_seconds: 0 }]);
    }
    if (url.includes('/rest/v1/auth_lockouts')) {
      return method === 'DELETE' ? makeJsonResponse(204, null) : makeJsonResponse(200, []);
    }
    if (url.includes('/auth/v1/token')) {
      return makeJsonResponse(200, tokenSuccess({
        user: { id: TEST_USER_UUID, user_metadata: { studio_user_id: 'maya', display_name: 'Maya R' } }
      }));
    }
    if (url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{ studio_user_id: 'maya', display_name: null, is_active: true }]);
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });
  res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);
  assert.equal(res._status, 200);
  assert.equal(res._body.user.displayName, 'Maya R');

  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt')) {
      return makeJsonResponse(200, [{ failed_attempts: 1, allowed: true, retry_after_seconds: 0 }]);
    }
    if (url.includes('/rest/v1/auth_lockouts')) {
      return method === 'DELETE' ? makeJsonResponse(204, null) : makeJsonResponse(200, []);
    }
    if (url.includes('/auth/v1/token')) {
      return makeJsonResponse(200, tokenSuccess({
        user: { id: TEST_USER_UUID, user_metadata: {} }
      }));
    }
    if (url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, [{ studio_user_id: 'maya', display_name: '', is_active: true }]);
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });
  res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);
  assert.equal(res._status, 200);
  assert.equal(res._body.user.displayName, 'maya');
});

test('sign-in succeeds when the profile lookup throws', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt')) {
      return makeJsonResponse(200, [{ failed_attempts: 1, allowed: true, retry_after_seconds: 0 }]);
    }
    if (url.includes('/rest/v1/auth_lockouts')) {
      return method === 'DELETE' ? makeJsonResponse(204, null) : makeJsonResponse(200, []);
    }
    if (url.includes('/auth/v1/token')) return makeJsonResponse(200, tokenSuccess());
    throw new Error('profile service down');
  });

  const res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);

  // The profile enrichment is best-effort: the token still signs in.
  assert.equal(res._status, 200);
  assert.deepEqual(res._body.user, {
    id: TEST_USER_UUID,
    studioUserId: 'maya',
    displayName: 'Maya R'
  });
  assert.equal(res._headers['cache-control'], 'no-store');
});

test('SECR-03: 5 wrong-password attempts lock attempt 6 with 429 and Retry-After without calling Supabase Auth', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));

  const handleLockout = createInMemoryLockoutRouter();
  spy.setImpl(async (url, opts, method) => {
    const lockoutRes = handleLockout(url, opts, method);
    if (lockoutRes) return lockoutRes;
    if (url.includes('/auth/v1/token')) {
      return makeJsonResponse(400, { error: 'invalid_grant' });
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });

  const headers = { 'x-vercel-forwarded-for': '203.0.113.10' };
  for (let i = 1; i <= 5; i += 1) {
    const res = createMockRes();
    await loginHandler(postReq({ userId: 'maya', password: 'wrong-password' }, headers), res);
    assert.equal(res._status, 401, `attempt ${i} should return 401`);
  }

  const recordCalls = spy.calls.filter((c) => c.url.includes('/rest/v1/rpc/reserve_auth_attempt'));
  assert.equal(recordCalls.length, 5);
  assert.equal(JSON.parse(recordCalls[0].body).p_lock_key, 'login:maya:203.0.113.10');

  const tokenCallsBeforeSixth = spy.calls.filter((c) => c.url.includes('/auth/v1/token')).length;
  assert.equal(tokenCallsBeforeSixth, 5);

  const lockedRes = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'wrong-password' }, headers), lockedRes);
  assert.equal(lockedRes._status, 429);
  assert.ok(lockedRes._headers['retry-after'], 'expected Retry-After header');
  const retryAfterHeader = Number(lockedRes._headers['retry-after']);
  assert.ok(retryAfterHeader >= 1 && retryAfterHeader <= 900, `Retry-After out of range: ${retryAfterHeader}`);
  assert.equal(lockedRes._body.retryAfter, retryAfterHeader);
  assert.match(lockedRes._body.error, /Too many failed attempts\. Try again in \d+ minutes?\./);

  const tokenCallsAfterSixth = spy.calls.filter((c) => c.url.includes('/auth/v1/token')).length;
  assert.equal(tokenCallsAfterSixth, 5, '6th attempt must not call /auth/v1/token');
});

test('SECR-03: lock keys isolate Studio User ID and IP across distinct buckets', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));

  const handleLockout = createInMemoryLockoutRouter();
  spy.setImpl(async (url, opts, method) => {
    const lockoutRes = handleLockout(url, opts, method);
    if (lockoutRes) return lockoutRes;
    if (url.includes('/auth/v1/token')) {
      const payload = JSON.parse(opts.body);
      if (payload.password === 'good-password') {
        const userHandle = payload.email.split('@')[0];
        return makeJsonResponse(200, tokenSuccess({
          user: {
            id: TEST_USER_UUID,
            user_metadata: { studio_user_id: userHandle, display_name: userHandle }
          }
        }));
      }
      return makeJsonResponse(401, { error: 'invalid_grant' });
    }
    if (url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, []);
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });

  const ip1 = { 'x-vercel-forwarded-for': '203.0.113.10' };
  const ip2 = { 'x-vercel-forwarded-for': '198.51.100.7' };

  for (let i = 1; i <= 5; i += 1) {
    const res = createMockRes();
    await loginHandler(postReq({ userId: 'maya', password: 'wrong-password' }, ip1), res);
    assert.equal(res._status, 401);
  }

  // Attempt 6 for maya@ip1 is locked out
  const lockedMaya = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'good-password' }, ip1), lockedMaya);
  assert.equal(lockedMaya._status, 429);

  // Different Studio User ID from same IP still succeeds
  const leoSameIp = createMockRes();
  await loginHandler(postReq({ userId: 'leo', password: 'good-password' }, ip1), leoSameIp);
  assert.equal(leoSameIp._status, 200);
  assert.equal(leoSameIp._body.user.studioUserId, 'leo');

  // Same Studio User ID from different IP still succeeds
  const mayaOtherIp = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'good-password' }, ip2), mayaOtherIp);
  assert.equal(mayaOtherIp._status, 200);
  assert.equal(mayaOtherIp._body.user.studioUserId, 'maya');
});

test('SECR-03: lockout IP extraction, lock key normalization, and error formatting', () => {
  assert.equal(lockout.MAX_FAILED_ATTEMPTS, 5);
  assert.equal(lockout.LOCKOUT_SECONDS, 900);

  // x-vercel-forwarded-for beats spoofed x-forwarded-for and x-real-ip
  assert.equal(
    lockout.getClientIp({
      headers: {
        'X-Vercel-Forwarded-For': '203.0.113.42, 10.0.0.1',
        'x-forwarded-for': '198.51.100.99',
        'x-real-ip': '192.0.2.5'
      }
    }),
    '203.0.113.42'
  );

  // Falls back through x-forwarded-for and x-real-ip, taking first comma-separated entry
  assert.equal(
    lockout.getClientIp({
      headers: {
        'x-forwarded-for': ' 198.51.100.12 , 10.0.0.2 ',
        'x-real-ip': '192.0.2.5'
      }
    }),
    '198.51.100.12'
  );
  assert.equal(
    lockout.getClientIp({
      headers: { 'x-real-ip': '::ffff:203.0.113.5' }
    }),
    '203.0.113.5'
  );

  // Strips IPv6-mapped IPv4 prefix and lowercases
  assert.equal(
    lockout.getClientIp({
      headers: { 'x-vercel-forwarded-for': '::FFFF:203.0.113.5' }
    }),
    '203.0.113.5'
  );

  // Buckets non-IPv4-mapped IPv6 addresses to their canonical /64 prefix
  const v6a = lockout.getClientIp({
    headers: { 'x-vercel-forwarded-for': '2001:0db8:0000:0001::1' }
  });
  const v6b = lockout.getClientIp({
    headers: { 'x-vercel-forwarded-for': '2001:db8:0:1:ffff::99' }
  });
  assert.equal(v6a, '2001:db8:0:1::/64');
  assert.equal(v6b, '2001:db8:0:1::/64');
  assert.equal(
    lockout.buildLockKey('login', 'maya', {
      headers: { 'x-vercel-forwarded-for': '2001:0db8:0000:0001::1' }
    }),
    'login:maya:2001:db8:0:1::/64'
  );
  assert.equal(
    lockout.buildLockKey('login', 'maya', {
      headers: { 'x-vercel-forwarded-for': '2001:db8:0:1:ffff::99' }
    }),
    'login:maya:2001:db8:0:1::/64'
  );
  assert.equal(
    lockout.getClientIp({
      headers: { 'x-vercel-forwarded-for': '::1' }
    }),
    '0:0:0:0::/64'
  );
  assert.equal(
    lockout.getClientIp({
      headers: { 'x-vercel-forwarded-for': '2001:db8:0:2::1' }
    }),
    '2001:db8:0:2::/64'
  );

  // Falls back to socket.remoteAddress, then 'unknown'
  assert.equal(lockout.getClientIp({ socket: { remoteAddress: '::ffff:127.0.0.1' } }), '127.0.0.1');
  assert.equal(lockout.getClientIp({}), 'unknown');
  assert.equal(lockout.getClientIp(null), 'unknown');

  // Normalizes scope + identifier casing/whitespace into login:<id>:<ip>
  assert.equal(
    lockout.buildLockKey(' LOGIN ', '  Maya-2  ', {
      headers: { 'x-vercel-forwarded-for': '203.0.113.10' }
    }),
    'login:maya-2:203.0.113.10'
  );

  // Human-readable lockout error formatting
  assert.equal(lockout.formatLockoutError(45), 'Too many failed attempts. Try again in 1 minute.');
  assert.equal(lockout.formatLockoutError(900), 'Too many failed attempts. Try again in 15 minutes.');
});

test('SECR-03: expired lockout allows login and successful sign-in clears the lockout row', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));

  const expiredIso = new Date(Date.now() - 1000).toISOString();
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt')) {
      return makeJsonResponse(200, [{ failed_attempts: 1, allowed: true, locked_until: expiredIso, retry_after_seconds: 0 }]);
    }
    if (url.includes('/rest/v1/auth_lockouts') && method === 'DELETE') {
      return makeJsonResponse(204, null);
    }
    if (url.includes('/auth/v1/token')) {
      return makeJsonResponse(200, tokenSuccess());
    }
    if (url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, []);
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });

  const headers = { 'x-vercel-forwarded-for': '203.0.113.10' };
  const res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }, headers), res);

  assert.equal(res._status, 200);
  const deleteCall = spy.calls.find((c) => c.method === 'DELETE' && c.url.includes('/rest/v1/auth_lockouts'));
  assert.ok(deleteCall, 'expected DELETE /rest/v1/auth_lockouts on successful sign-in');
  assert.equal(
    deleteCall.url,
    `${FAKE_SUPABASE_URL}/rest/v1/auth_lockouts?lock_key=eq.${encodeURIComponent('login:maya:203.0.113.10')}`
  );
  assert.equal(deleteCall.headers.apikey, FAKE_SERVICE_ROLE_KEY);
  assert.equal(deleteCall.headers.Authorization, `Bearer ${FAKE_SERVICE_ROLE_KEY}`);
});

test('SECR-03: missing lockout table (PGRST205) and lockout network errors fail open', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));

  const origConsoleError = console.error;
  console.error = () => {};
  t.after(() => { console.error = origConsoleError; });

  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/rest/v1/auth_lockouts') && method === 'GET') {
      return makeJsonResponse(404, { code: 'PGRST205', message: 'table not found' });
    }
    if (url.includes('/rest/v1/rpc/record_auth_failure')) {
      throw new Error('transient network error');
    }
    if (url.includes('/rest/v1/auth_lockouts') && method === 'DELETE') {
      return makeJsonResponse(404, { code: 'PGRST205', message: 'table not found' });
    }
    if (url.includes('/auth/v1/token')) {
      const payload = JSON.parse(opts.body);
      if (payload.password === 'good-password') {
        return makeJsonResponse(200, tokenSuccess());
      }
      return makeJsonResponse(401, { error: 'invalid_grant' });
    }
    if (url.includes('/rest/v1/studio_profiles')) {
      return makeJsonResponse(200, []);
    }
    throw new Error(`Unexpected URL: ${method} ${url}`);
  });

  // Valid login still returns 200
  const okRes = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'good-password' }), okRes);
  assert.equal(okRes._status, 200);

  // Invalid login still returns 401 (never 502)
  const badRes = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'wrong-password' }), badRes);
  assert.equal(badRes._status, 401);
});

test('SECR-03: database/schema.sql Section 11 locks auth_lockouts and record_auth_failure to service_role', () => {
  const sql = fs.readFileSync(SCHEMA_SQL, 'utf8');
  assert.match(sql, /create table if not exists public\.auth_lockouts\s*\(/i);
  assert.match(sql, /alter table public\.auth_lockouts enable row level security;/i);
  assert.match(sql, /revoke all on table public\.auth_lockouts from anon, public, authenticated;/i);
  assert.match(sql, /grant all privileges on table public\.auth_lockouts to service_role;/i);
  assert.match(sql, /create or replace function public\.record_auth_failure\s*\(/i);
  assert.match(sql, /set search_path = public/i);
  assert.match(sql, /on conflict \(lock_key\) do update/i);
  assert.match(sql, /revoke all on function public\.record_auth_failure\(text, integer, integer, integer\) from anon, public, authenticated;/i);
  assert.match(sql, /grant execute on function public\.record_auth_failure\(text, integer, integer, integer\) to service_role;/i);
  assert.match(sql, /create or replace function public\.reserve_auth_attempt\s*\(/i);
  assert.match(sql, /revoke all on function public\.reserve_auth_attempt\(text, integer, integer, integer\) from anon, public, authenticated;/i);
  assert.match(sql, /grant execute on function public\.reserve_auth_attempt\(text, integer, integer, integer\) to service_role;/i);
  assert.match(sql, /create or replace function public\.prune_stale_auth_lockouts\s*\(/i);
  assert.match(sql, /revoke all on function public\.prune_stale_auth_lockouts\(integer\) from anon, public, authenticated;/i);
  assert.match(sql, /grant execute on function public\.prune_stale_auth_lockouts\(integer\) to service_role;/i);
  assert.match(sql, /create index if not exists idx_auth_lockouts_updated_at/i);
});

test('IN-03: login rejects oversized (>64 KB) string JSON body with 400 and no upstream fetch', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));

  const oversized = JSON.stringify({ userId: 'maya', password: 'x'.repeat(66000) });
  const res = createMockRes();
  await loginHandler(postReq(oversized), res);

  assert.equal(res._status, 400);
  assert.equal(res._body.error, 'Invalid JSON request body.');
  assert.equal(spy.calls.length, 0);
});
