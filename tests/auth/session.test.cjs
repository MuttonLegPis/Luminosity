'use strict';

// Characterization tests for api/auth/session.js — Bearer JWT session
// verification and refresh-token rotation. The handler reads process.env at
// call time and has no injection seam, so every test stubs process.env and
// globalThis.fetch itself and restores both afterwards. Fake values only.

const test = require('node:test');
const assert = require('node:assert/strict');

const sessionHandler = require('../../api/auth/session');

const TEST_USER_UUID = '11111111-2222-4333-8444-555555555555';
const FAKE_SUPABASE_URL = 'https://fake-project.supabase.co';
const FAKE_ANON_KEY = 'fake-anon-key';
const FAKE_SERVICE_ROLE_KEY = 'fake-service-role-key';
const FAKE_TOKEN = 'fake-jwt-token';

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

function sessionEnv(overrides) {
  return Object.assign({
    SUPABASE_URL: FAKE_SUPABASE_URL,
    SUPABASE_ANON_KEY: FAKE_ANON_KEY
  }, overrides || {});
}

const UPSTREAM_ERROR = 'Unable to reach studio authentication service. Refresh the page or check server configuration.';

function bearerReq(overrides) {
  return Object.assign({
    method: 'GET',
    headers: { authorization: `Bearer ${FAKE_TOKEN}` }
  }, overrides || {});
}

function userSuccess(overrides) {
  return Object.assign({
    id: TEST_USER_UUID,
    user_metadata: { studio_user_id: 'maya', display_name: 'Maya R' }
  }, overrides || {});
}

test('405 for methods other than GET or POST; a missing method is treated as GET', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv());

  for (const method of ['PUT', 'DELETE', 'PATCH']) {
    const res = createMockRes();
    await sessionHandler({ method: method }, res);
    assert.equal(res._status, 405);
    assert.deepEqual(res._body, { valid: false, error: 'Method not allowed.' });
    assert.equal(res._headers['cache-control'], 'no-store');
  }

  // A request without a method defaults to GET: env is fine, but there is no
  // bearer token, so the bearer path answers 401.
  const res = createMockRes();
  await sessionHandler({ headers: {} }, res);
  assert.equal(res._status, 401);
  assert.deepEqual(res._body, { valid: false, error: 'Authentication token required.' });

  assert.equal(spy.calls.length, 0);
});

test('500 when the Supabase env is missing', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);

  // No URL (both variants missing).
  applyEnv(sessionEnv({
    SUPABASE_URL: undefined,
    NEXT_PUBLIC_SUPABASE_URL: undefined
  }));
  let res = createMockRes();
  await sessionHandler(bearerReq(), res);
  assert.equal(res._status, 500);
  assert.deepEqual(res._body, { valid: false, error: UPSTREAM_ERROR });
  assert.equal(res._headers['cache-control'], 'no-store');

  // No anon key either.
  applyEnv(sessionEnv({
    SUPABASE_ANON_KEY: undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined
  }));
  res = createMockRes();
  await sessionHandler(bearerReq(), res);
  assert.equal(res._status, 500);

  // Pinned: the service-role key is optional — its absence is not a 500.
  // Without a bearer token the handler gets past the env check to the 401.
  applyEnv(sessionEnv());
  res = createMockRes();
  await sessionHandler({ method: 'GET', headers: {} }, res);
  assert.equal(res._status, 401);

  assert.equal(spy.calls.length, 0);
});

test('401 for missing tokens and rejected sessions on both paths', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));

  // GET without any bearer token.
  let res = createMockRes();
  await sessionHandler({ method: 'GET', headers: {} }, res);
  assert.equal(res._status, 401);
  assert.deepEqual(res._body, { valid: false, error: 'Authentication token required.' });

  // Bearer path: the upstream user lookup rejects the token.
  spy.setImpl(async () => makeJsonResponse(401, { message: 'invalid token' }));
  res = createMockRes();
  await sessionHandler(bearerReq(), res);
  assert.equal(res._status, 401);
  assert.deepEqual(res._body, { valid: false, error: 'Session expired or invalid.' });

  // Bearer path: a 200 without an id is also invalid.
  spy.setImpl(async () => makeJsonResponse(200, { email: 'no-id@example.com' }));
  res = createMockRes();
  await sessionHandler(bearerReq(), res);
  assert.equal(res._status, 401);

  // Refresh path: the upstream rotation rejects the token.
  spy.setImpl(async () => makeJsonResponse(400, { error: 'Invalid Refresh Token' }));
  res = createMockRes();
  await sessionHandler({ method: 'POST', body: { refresh_token: 'stale-refresh-token' } }, res);
  assert.equal(res._status, 401);
  assert.deepEqual(res._body, { valid: false, error: 'Session expired or invalid.' });

  // Refresh path: a 200 without a user id is also invalid.
  spy.setImpl(async () => makeJsonResponse(200, { access_token: 'tok' }));
  res = createMockRes();
  await sessionHandler({ method: 'POST', body: { refresh_token: 'stale-refresh-token' } }, res);
  assert.equal(res._status, 401);

  assert.equal(res._headers['cache-control'], 'no-store');
});

test('403 for a disabled profile on both the bearer and refresh paths', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  const disabledProfile = makeJsonResponse(200, [{
    studio_user_id: 'maya',
    display_name: 'Maya R',
    is_active: false
  }]);

  // Bearer path.
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/auth/v1/user')) return makeJsonResponse(200, userSuccess());
    return disabledProfile;
  });
  let res = createMockRes();
  await sessionHandler(bearerReq(), res);
  assert.equal(res._status, 403);
  // Pinned as-is: the session 403 has no admin-contact suffix, unlike login.
  assert.deepEqual(res._body, { valid: false, error: 'Your studio account has been disabled.' });

  // Refresh path.
  spy.setImpl(async (url, opts, method) => {
    if (method === 'POST') {
      return makeJsonResponse(200, {
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
        expires_in: 3600,
        expires_at: 1893456000,
        user: userSuccess()
      });
    }
    return disabledProfile;
  });
  res = createMockRes();
  await sessionHandler({ method: 'POST', body: { refresh_token: 'stale-refresh-token' } }, res);
  assert.equal(res._status, 403);
  assert.deepEqual(res._body, { valid: false, error: 'Your studio account has been disabled.' });
  assert.equal(res._headers['cache-control'], 'no-store');
});

test('200 for a bearer token with profile enrichment', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  spy.setImpl(async (url, opts, method) => {
    if (url.includes('/auth/v1/user')) return makeJsonResponse(200, userSuccess());
    return makeJsonResponse(200, [{
      studio_user_id: 'maya-primary',
      display_name: 'Maya Primary',
      is_active: true
    }]);
  });

  const res = createMockRes();
  await sessionHandler(bearerReq(), res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    valid: true,
    user: {
      id: TEST_USER_UUID,
      studioUserId: 'maya-primary',
      displayName: 'Maya Primary'
    }
  });
  assert.equal(res._headers['cache-control'], 'no-store');

  assert.equal(spy.calls.length, 2);
  const userCall = spy.calls[0];
  assert.equal(userCall.method, 'GET');
  assert.equal(userCall.url, `${FAKE_SUPABASE_URL}/auth/v1/user`);
  assert.equal(userCall.headers.apikey, FAKE_ANON_KEY);
  assert.equal(userCall.headers.Authorization, `Bearer ${FAKE_TOKEN}`);

  const profileCall = spy.calls[1];
  assert.equal(profileCall.method, 'GET');
  assert.equal(profileCall.url,
    `${FAKE_SUPABASE_URL}/rest/v1/studio_profiles?user_id=eq.${TEST_USER_UUID}&select=studio_user_id,display_name,is_active&limit=1`);
  assert.equal(profileCall.headers.apikey, FAKE_SERVICE_ROLE_KEY);
  assert.equal(profileCall.headers.Authorization, `Bearer ${FAKE_SERVICE_ROLE_KEY}`);
});

test('200 for a bearer token without a service-role key falls back to metadata', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv());
  spy.setImpl(async () => makeJsonResponse(200, userSuccess({
    user_metadata: { studio_user_id: 'maya' }
  })));

  const res = createMockRes();
  await sessionHandler(bearerReq(), res);

  assert.equal(res._status, 200);
  // No profile lookup without the service-role key; the display name falls
  // back to the studio user id.
  assert.deepEqual(res._body, {
    valid: true,
    user: {
      id: TEST_USER_UUID,
      studioUserId: 'maya',
      displayName: 'maya'
    }
  });
  assert.equal(spy.calls.length, 1);
});

test('200 for a refresh token pins the rotation payload', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  spy.setImpl(async (url, opts, method) => {
    if (method === 'POST') {
      return makeJsonResponse(200, {
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
        expires_in: 3600,
        expires_at: 1893456000,
        user: userSuccess()
      });
    }
    return makeJsonResponse(200, [{
      studio_user_id: 'maya',
      display_name: 'Maya R',
      is_active: true
    }]);
  });

  const res = createMockRes();
  await sessionHandler({ method: 'POST', body: { refresh_token: 'stale-refresh-token' } }, res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    valid: true,
    access_token: 'new-access-token',
    refresh_token: 'new-refresh-token',
    expires_in: 3600,
    expires_at: 1893456000,
    user: {
      id: TEST_USER_UUID,
      studioUserId: 'maya',
      displayName: 'Maya R'
    }
  });
  assert.equal(res._headers['cache-control'], 'no-store');

  assert.equal(spy.calls.length, 2);
  const refreshCall = spy.calls[0];
  assert.equal(refreshCall.method, 'POST');
  assert.equal(refreshCall.url, `${FAKE_SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`);
  assert.equal(refreshCall.headers.apikey, FAKE_ANON_KEY);
  assert.equal(refreshCall.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(refreshCall.body), { refresh_token: 'stale-refresh-token' });
});

test('200 for a refresh token echoes the old token and defaults when upstream omits fields', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv());
  spy.setImpl(async (url, opts, method) => {
    if (method === 'POST') {
      return makeJsonResponse(200, {
        access_token: 'new-access-token',
        user: { id: TEST_USER_UUID, user_metadata: {} }
      });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });

  const res = createMockRes();
  await sessionHandler({ method: 'POST', body: { refresh_token: 'stale-refresh-token' } }, res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    valid: true,
    access_token: 'new-access-token',
    // The old refresh token is echoed when upstream does not rotate it.
    refresh_token: 'stale-refresh-token',
    expires_in: 3600,
    expires_at: null,
    user: {
      id: TEST_USER_UUID,
      studioUserId: '',
      // No studio user id anywhere: the display name falls back to the id.
      displayName: ''
    }
  });
  assert.equal(spy.calls.length, 1);
});

test('POST without a refresh token falls through to the bearer path', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv());

  // A whitespace-only refresh token trims to empty and does not trigger the
  // rotation call; the request keeps its bearer token instead.
  spy.setImpl(async () => makeJsonResponse(200, userSuccess()));
  const res = createMockRes();
  await sessionHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${FAKE_TOKEN}` },
    body: { refresh_token: '   ' }
  }, res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { valid: true, user: {
    id: TEST_USER_UUID,
    studioUserId: 'maya',
    displayName: 'Maya R'
  } });
  assert.equal(spy.calls.length, 1);
  assert.equal(spy.calls[0].url, `${FAKE_SUPABASE_URL}/auth/v1/user`);
});

test('502 when fetch throws on either path', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(sessionEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));

  // Bearer path.
  spy.setImpl(async () => { throw new Error('network down'); });
  let res = createMockRes();
  await sessionHandler(bearerReq(), res);
  assert.equal(res._status, 502);
  assert.deepEqual(res._body, { valid: false, error: UPSTREAM_ERROR });

  // Refresh path.
  res = createMockRes();
  await sessionHandler({ method: 'POST', body: { refresh_token: 'stale-refresh-token' } }, res);
  assert.equal(res._status, 502);
  assert.deepEqual(res._body, { valid: false, error: UPSTREAM_ERROR });
  assert.equal(res._headers['cache-control'], 'no-store');
});
