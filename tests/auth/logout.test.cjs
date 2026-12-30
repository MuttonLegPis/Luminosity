'use strict';

// Characterization tests for api/auth/logout.js — server-side Supabase
// session revocation. The handler reads process.env at call time and has no
// injection seam, so every test stubs process.env and globalThis.fetch itself
// and restores both afterwards. Fake values only.

const test = require('node:test');
const assert = require('node:assert/strict');

const logoutHandler = require('../../api/auth/logout');

const FAKE_SUPABASE_URL = 'https://fake-project.supabase.co';
const FAKE_ANON_KEY = 'fake-anon-key';
const FAKE_TOKEN = 'fake-jwt-token';

const ENV_KEYS = [
  'SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY'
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

function logoutEnv(overrides) {
  return Object.assign({
    SUPABASE_URL: FAKE_SUPABASE_URL,
    SUPABASE_ANON_KEY: FAKE_ANON_KEY
  }, overrides || {});
}

test('405 for any method other than POST', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(logoutEnv());

  for (const method of ['GET', 'PUT', 'DELETE']) {
    const res = createMockRes();
    await logoutHandler({ method: method }, res);
    assert.equal(res._status, 405);
    assert.deepEqual(res._body, { success: false, error: 'Method not allowed.' });
    assert.equal(res._headers['cache-control'], 'no-store');
    assert.equal(res._headers['content-type'], 'application/json');
  }
  assert.equal(spy.calls.length, 0);
});

test('200 with a bearer token pins the upstream logout call and ignores upstream failures', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(logoutEnv());

  // Upstream succeeds.
  spy.setImpl(async () => makeJsonResponse(200, {}));
  let res = createMockRes();
  await logoutHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${FAKE_TOKEN}` }
  }, res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { success: true });
  assert.equal(res._headers['cache-control'], 'no-store');

  // Pinned as-is: the upstream response status is never checked — a failed
  // revocation still reports success (logout is idempotent by design).
  spy.setImpl(async () => makeJsonResponse(500, { message: 'upstream down' }));
  res = createMockRes();
  await logoutHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${FAKE_TOKEN}` }
  }, res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { success: true });

  assert.equal(spy.calls.length, 2);
  for (const call of spy.calls) {
    assert.equal(call.method, 'POST');
    assert.equal(call.url, `${FAKE_SUPABASE_URL}/auth/v1/logout`);
    assert.equal(call.headers.apikey, FAKE_ANON_KEY);
    assert.equal(call.headers.Authorization, `Bearer ${FAKE_TOKEN}`);
    assert.equal(call.body, undefined);
  }
});

test('200 without a token or without env, with zero upstream calls', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);

  // No authorization header at all.
  applyEnv(logoutEnv());
  let res = createMockRes();
  await logoutHandler({ method: 'POST' }, res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { success: true });

  // A non-Bearer scheme is not a token.
  res = createMockRes();
  await logoutHandler({
    method: 'POST',
    headers: { authorization: 'Token abc123' }
  }, res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { success: true });

  // Env missing: the upstream call is skipped even with a token.
  applyEnv(logoutEnv({
    SUPABASE_URL: undefined,
    NEXT_PUBLIC_SUPABASE_URL: undefined
  }));
  res = createMockRes();
  await logoutHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${FAKE_TOKEN}` }
  }, res);
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { success: true });
  assert.equal(res._headers['cache-control'], 'no-store');

  assert.equal(spy.calls.length, 0);
});

test('200 when the upstream call throws', async (t) => {
  const applyEnv = makeEnvManager(t);
  const spy = createFetchSpy();
  stubFetch(t, spy);
  applyEnv(logoutEnv());
  spy.setImpl(async () => { throw new Error('network down'); });

  const res = createMockRes();
  await logoutHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${FAKE_TOKEN}` }
  }, res);

  // The upstream error is swallowed; logout stays idempotent.
  assert.equal(res._status, 200);
  assert.deepEqual(res._body, { success: true });
  assert.equal(res._headers['cache-control'], 'no-store');
});
