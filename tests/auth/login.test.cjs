'use strict';

// Characterization tests for api/auth/login.js — server-side Studio User ID +
// password sign-in. The handler reads process.env at call time and has no
// injection seam, so every test stubs process.env and globalThis.fetch itself
// and restores both afterwards. Fake values only.

const test = require('node:test');
const assert = require('node:assert/strict');

const loginHandler = require('../../api/auth/login');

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

function postReq(body) {
  return { method: 'POST', body: body };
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
    if (method === 'POST') return makeJsonResponse(200, tokenSuccess());
    return makeJsonResponse(200, [{
      studio_user_id: 'maya',
      display_name: 'Maya R',
      is_active: false
    }]);
  });

  const res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);

  assert.equal(res._status, 403);
  // Pinned as-is: the login 403 message carries an admin-contact suffix that
  // the session API's 403 does not.
  assert.equal(res._body.error, 'Your studio account has been disabled. Contact a studio administrator.');
  assert.equal(res._headers['cache-control'], 'no-store');

  assert.equal(spy.calls.length, 2);
  const profileCall = spy.calls[1];
  assert.equal(profileCall.method, 'GET');
  assert.equal(profileCall.url,
    `${FAKE_SUPABASE_URL}/rest/v1/studio_profiles?user_id=eq.${TEST_USER_UUID}&select=studio_user_id,display_name,is_active&limit=1`);
  assert.equal(profileCall.headers.apikey, FAKE_SERVICE_ROLE_KEY);
  assert.equal(profileCall.headers.Authorization, `Bearer ${FAKE_SERVICE_ROLE_KEY}`);
});

test('200 pins the session payload and the profile enrichment', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(loginEnv({ SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY }));
  spy.setImpl(async (url, opts, method) => {
    if (method === 'POST') return makeJsonResponse(200, tokenSuccess());
    return makeJsonResponse(200, [{
      studio_user_id: 'maya-primary',
      display_name: 'Maya Primary',
      is_active: true
    }]);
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
  assert.equal(spy.calls.length, 2);
});

test('200 falls back to metadata and the handle when the profile is thin', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);

  // No service-role key: the profile lookup is skipped entirely.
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
    if (method === 'POST') return makeJsonResponse(200, tokenSuccess());
    return makeJsonResponse(200, []);
  });
  res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);
  assert.equal(res._status, 200);
  assert.equal(res._body.user.studioUserId, 'maya');
  assert.equal(res._body.user.displayName, 'Maya R');

  // A display name that is not a string keeps the metadata value, and a
  // displayName that ends up empty falls back to the studio user id.
  spy.setImpl(async (url, opts, method) => {
    if (method === 'POST') return makeJsonResponse(200, tokenSuccess({
      user: { id: TEST_USER_UUID, user_metadata: { studio_user_id: 'maya', display_name: 'Maya R' } }
    }));
    return makeJsonResponse(200, [{ studio_user_id: 'maya', display_name: null, is_active: true }]);
  });
  res = createMockRes();
  await loginHandler(postReq({ userId: 'maya', password: 'password123' }), res);
  assert.equal(res._status, 200);
  assert.equal(res._body.user.displayName, 'Maya R');

  spy.setImpl(async (url, opts, method) => {
    if (method === 'POST') return makeJsonResponse(200, tokenSuccess({
      user: { id: TEST_USER_UUID, user_metadata: {} }
    }));
    return makeJsonResponse(200, [{ studio_user_id: 'maya', display_name: '', is_active: true }]);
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
    if (method === 'POST') return makeJsonResponse(200, tokenSuccess());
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
