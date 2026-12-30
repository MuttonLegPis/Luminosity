'use strict';

// Tests for api/_lib/admin-session.js and api/admin/session.js —
// HMAC-SHA256 signed HttpOnly admin session cookies and 5-failure admin lockout.
// Fake values only; process.env and globalThis.fetch are stubbed and restored.

const test = require('node:test');
const assert = require('node:assert/strict');

const adminSession = require('../../api/_lib/admin-session');
const sessionHandler = require('../../api/admin/session');

const FAKE_ADMIN_SECRET = 'fake-admin-secret-for-session-tests';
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

function makeEnvManager(t) {
  let saved = null;
  return function apply(values) {
    if (!saved) {
      saved = new Map();
      for (const key of ENV_KEYS) {
        saved.set(
          key,
          Object.prototype.hasOwnProperty.call(process.env, key)
            ? process.env[key]
            : undefined
        );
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
  return Object.assign(
    {
      ADMIN_SECRET_KEY: FAKE_ADMIN_SECRET,
      SUPABASE_URL: FAKE_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY
    },
    overrides || {}
  );
}

// In-memory mock of Supabase public.auth_lockouts + reserve_auth_attempt RPC
function createLockoutMock(spy) {
  const rows = new Map();

  spy.setImpl(function (url, fetchOpts, method) {
    if (url.includes('/rest/v1/rpc/reserve_auth_attempt') && method === 'POST') {
      const payload = JSON.parse(fetchOpts.body);
      const key = payload.p_lock_key;
      const maxAttempts = payload.p_max_attempts || 5;
      const lockoutSec = payload.p_lockout_seconds || 900;
      const existing = rows.get(key) || {
        lock_key: key,
        failed_attempts: 0,
        locked_until: null
      };
      const nowMs = Date.now();
      const stillLocked = existing.locked_until && Date.parse(existing.locked_until) > nowMs;
      if (stillLocked) {
        const retryAfter = Math.max(1, Math.ceil((Date.parse(existing.locked_until) - nowMs) / 1000));
        return makeJsonResponse(200, [
          {
            failed_attempts: existing.failed_attempts,
            allowed: false,
            locked_until: existing.locked_until,
            retry_after_seconds: retryAfter
          }
        ]);
      }
      existing.failed_attempts += 1;
      if (existing.failed_attempts >= maxAttempts) {
        existing.locked_until = new Date(nowMs + lockoutSec * 1000).toISOString();
      }
      rows.set(key, existing);
      const retryAfter = existing.locked_until
        ? Math.max(0, Math.ceil((Date.parse(existing.locked_until) - nowMs) / 1000))
        : 0;
      return makeJsonResponse(200, [
        {
          failed_attempts: existing.failed_attempts,
          allowed: true,
          locked_until: existing.locked_until,
          retry_after_seconds: retryAfter
        }
      ]);
    }

    if (url.includes('/rest/v1/auth_lockouts') && method === 'DELETE') {
      const match = url.match(/lock_key=eq\.([^&]+)/);
      const key = match ? decodeURIComponent(match[1]) : '';
      rows.delete(key);
      return makeJsonResponse(204, null);
    }

    throw new Error(`Unexpected fetch: ${method} ${url}`);
  });

  return rows;
}

// ---------------------------------------------------------------------------
// Unit tests: api/_lib/admin-session.js
// ---------------------------------------------------------------------------

test('admin-session: createAdminToken and verifyAdminToken round-trip', () => {
  const nowSec = 1700000000;
  const minted = adminSession.createAdminToken(FAKE_ADMIN_SECRET, {
    nowSec: nowSec,
    ttlSec: 1800
  });

  assert.equal(minted.ttlSec, 1800);
  assert.equal(minted.expiresAt, nowSec + 1800);
  assert.equal(minted.token.split('.').length, 2);

  const verified = adminSession.verifyAdminToken(minted.token, FAKE_ADMIN_SECRET, {
    nowSec: nowSec + 60
  });
  assert.deepEqual(verified, {
    valid: true,
    expiresAt: nowSec + 1800,
    iat: nowSec
  });
});

test('admin-session: rejects tampered payload, tampered signature, expired, future iat, and rotated secret', () => {
  const nowSec = 1700000000;
  const minted = adminSession.createAdminToken(FAKE_ADMIN_SECRET, {
    nowSec: nowSec,
    ttlSec: 1800
  });
  const [payloadB64, sigB64] = minted.token.split('.');

  // Tampered payload
  const forgedPayload = Buffer.from(
    JSON.stringify({ v: 1, iat: nowSec, exp: nowSec + 999999, jti: '00' }),
    'utf8'
  ).toString('base64url');
  assert.deepEqual(
    adminSession.verifyAdminToken(`${forgedPayload}.${sigB64}`, FAKE_ADMIN_SECRET, { nowSec }),
    { valid: false }
  );

  // Tampered signature
  const badSig = sigB64.slice(0, -2) + (sigB64.endsWith('AA') ? 'BB' : 'AA');
  assert.deepEqual(
    adminSession.verifyAdminToken(`${payloadB64}.${badSig}`, FAKE_ADMIN_SECRET, { nowSec }),
    { valid: false }
  );

  // Expired token (nowSec >= exp)
  assert.deepEqual(
    adminSession.verifyAdminToken(minted.token, FAKE_ADMIN_SECRET, { nowSec: nowSec + 1800 }),
    { valid: false }
  );

  // Future iat beyond 60s clock skew
  assert.deepEqual(
    adminSession.verifyAdminToken(minted.token, FAKE_ADMIN_SECRET, { nowSec: nowSec - 61 }),
    { valid: false }
  );

  // Within 60s clock skew is accepted
  assert.equal(
    adminSession.verifyAdminToken(minted.token, FAKE_ADMIN_SECRET, { nowSec: nowSec - 30 }).valid,
    true
  );

  // Rotated ADMIN_SECRET_KEY invalidates existing token
  assert.deepEqual(
    adminSession.verifyAdminToken(minted.token, 'rotated-new-admin-secret', { nowSec }),
    { valid: false }
  );
});

test('admin-session: Set-Cookie builders include Secure by default and omit only on plain HTTP localhost', () => {
  const prodCookie = adminSession.buildSessionCookieHeader('tok.sig', 1800, { headers: {} });
  assert.ok(prodCookie.includes(`${adminSession.COOKIE_NAME}=tok.sig`));
  assert.ok(prodCookie.includes('HttpOnly'));
  assert.ok(prodCookie.includes('Secure'));
  assert.ok(prodCookie.includes('SameSite=Strict'));
  assert.ok(prodCookie.includes('Path=/api/admin'));
  assert.ok(prodCookie.includes('Max-Age=1800'));

  const localHttpCookie = adminSession.buildSessionCookieHeader('tok.sig', 1800, {
    headers: { 'x-forwarded-proto': 'http', host: 'localhost:3000' }
  });
  assert.ok(!localHttpCookie.includes('; Secure'));

  const nonLocalHttpCookie = adminSession.buildSessionCookieHeader('tok.sig', 1800, {
    headers: { 'x-forwarded-proto': 'http', host: 'studio.example.com' }
  });
  assert.ok(nonLocalHttpCookie.includes('; Secure'));

  const clearCookie = adminSession.buildClearCookieHeader({ headers: {} });
  assert.ok(clearCookie.includes(`${adminSession.COOKIE_NAME}=;`));
  assert.ok(clearCookie.includes('Max-Age=0'));
  assert.ok(clearCookie.includes('Expires=Thu, 01 Jan 1970 00:00:00 GMT'));
  assert.ok(clearCookie.includes('HttpOnly'));
  assert.ok(clearCookie.includes('SameSite=Strict'));
  assert.ok(clearCookie.includes('Secure'));
});

// ---------------------------------------------------------------------------
// Handler tests: api/admin/session.js
// ---------------------------------------------------------------------------

test('POST /api/admin/session: 500 when ADMIN_SECRET_KEY or Supabase env vars are missing', async (t) => {
  const applyEnv = makeEnvManager(t);

  applyEnv({ SUPABASE_URL: FAKE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY });
  let res = createMockRes();
  await sessionHandler({ method: 'POST', headers: {}, body: { secret: FAKE_ADMIN_SECRET } }, res);
  assert.equal(res._status, 500);
  assert.equal(res._headers['cache-control'], 'no-store');
  assert.match(res._body.error, /not configured/i);

  applyEnv({ ADMIN_SECRET_KEY: FAKE_ADMIN_SECRET, SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_ROLE_KEY });
  res = createMockRes();
  await sessionHandler({ method: 'POST', headers: {}, body: { secret: FAKE_ADMIN_SECRET } }, res);
  assert.equal(res._status, 500);
  assert.match(res._body.error, /not configured/i);

  applyEnv({ ADMIN_SECRET_KEY: FAKE_ADMIN_SECRET, SUPABASE_URL: FAKE_SUPABASE_URL });
  res = createMockRes();
  await sessionHandler({ method: 'POST', headers: {}, body: { secret: FAKE_ADMIN_SECRET } }, res);
  assert.equal(res._status, 500);
  assert.match(res._body.error, /not configured/i);
});

test('admin-session: parseCookies keeps first duplicate (RFC 6265) and joins array Cookie headers', () => {
  const cookies = adminSession.parseCookies({
    headers: {
      cookie: [
        `${adminSession.COOKIE_NAME}=first-valid`,
        `${adminSession.COOKIE_NAME}=second-stale; other=ok`
      ]
    }
  });
  assert.equal(cookies[adminSession.COOKIE_NAME], 'first-valid');
  assert.equal(cookies.other, 'ok');
  assert.equal(Object.getPrototypeOf(cookies), null);
});

test('POST /api/admin/session: 400 on invalid JSON body', async (t) => {
  const applyEnv = makeEnvManager(t);
  applyEnv(sessionEnv());

  const res = createMockRes();
  await sessionHandler({ method: 'POST', headers: {}, body: '{not-valid-json' }, res);

  assert.equal(res._status, 400);
  assert.equal(res._headers['cache-control'], 'no-store');
  assert.equal(res._body.error, 'Invalid JSON request body.');
});

test('POST /api/admin/session: 401 on wrong or missing secret', async (t) => {
  const applyEnv = makeEnvManager(t);
  applyEnv(sessionEnv());
  const spy = createFetchSpy();
  stubFetch(t, spy);
  createLockoutMock(spy);

  const resMissing = createMockRes();
  await sessionHandler(
    { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.10' }, body: {} },
    resMissing
  );
  assert.equal(resMissing._status, 401);
  assert.equal(resMissing._headers['set-cookie'], undefined);

  const resWrong = createMockRes();
  await sessionHandler(
    {
      method: 'POST',
      headers: { 'x-vercel-forwarded-for': '203.0.113.10' },
      body: { secret: 'wrong-secret' }
    },
    resWrong
  );
  assert.equal(resWrong._status, 401);
  assert.equal(resWrong._headers['set-cookie'], undefined);
  assert.match(resWrong._body.error, /Invalid admin secret key/);
});

test('POST /api/admin/session: 200 on valid secret sets HttpOnly Secure SameSite=Strict cookie', async (t) => {
  const applyEnv = makeEnvManager(t);
  applyEnv(sessionEnv());
  const spy = createFetchSpy();
  stubFetch(t, spy);
  createLockoutMock(spy);

  const res = createMockRes();
  await sessionHandler(
    {
      method: 'POST',
      headers: { 'x-vercel-forwarded-for': '203.0.113.20' },
      body: { secret: FAKE_ADMIN_SECRET }
    },
    res
  );

  assert.equal(res._status, 200);
  assert.equal(res._headers['cache-control'], 'no-store');
  assert.equal(res._body.authenticated, true);
  assert.equal(typeof res._body.expiresAt, 'number');

  const setCookie = res._headers['set-cookie'];
  assert.ok(typeof setCookie === 'string');
  assert.ok(setCookie.startsWith(`${adminSession.COOKIE_NAME}=`));
  assert.ok(setCookie.includes('HttpOnly'));
  assert.ok(setCookie.includes('Secure'));
  assert.ok(setCookie.includes('SameSite=Strict'));
  assert.ok(setCookie.includes('Path=/api/admin'));
  assert.ok(setCookie.includes('Max-Age=1800'));

  // Verify the minted cookie actually passes GET /api/admin/session
  const cookiePair = setCookie.split(';')[0];
  const getRes = createMockRes();
  await sessionHandler({ method: 'GET', headers: { cookie: cookiePair } }, getRes);
  assert.equal(getRes._status, 200);
  assert.equal(getRes._body.authenticated, true);
  assert.equal(getRes._body.expiresAt, res._body.expiresAt);
});

test('POST /api/admin/session: 5 failures lock the IP with 429 + Retry-After; other IP unaffected; valid login clears lockout', async (t) => {
  const applyEnv = makeEnvManager(t);
  applyEnv(sessionEnv());
  const spy = createFetchSpy();
  stubFetch(t, spy);
  const rows = createLockoutMock(spy);

  const attackerIp = '198.51.100.42';
  const otherIp = '198.51.100.99';

  // Attempts 1-5: wrong secret -> 401 and record failures under admin:admin:<ip>
  for (let i = 1; i <= 5; i += 1) {
    const res = createMockRes();
    await sessionHandler(
      {
        method: 'POST',
        headers: { 'x-vercel-forwarded-for': attackerIp },
        body: { secret: `bad-secret-${i}` }
      },
      res
    );
    assert.equal(res._status, 401, `Attempt ${i} should return 401`);
  }

  assert.equal(rows.get(`admin:admin:${attackerIp}`).failed_attempts, 5);
  assert.ok(rows.get(`admin:admin:${attackerIp}`).locked_until);

  // Attempt 6: even with the RIGHT secret, IP is locked -> 429 + Retry-After
  const lockedRes = createMockRes();
  await sessionHandler(
    {
      method: 'POST',
      headers: { 'x-vercel-forwarded-for': attackerIp },
      body: { secret: FAKE_ADMIN_SECRET }
    },
    lockedRes
  );
  assert.equal(lockedRes._status, 429);
  assert.ok(Number(lockedRes._headers['retry-after']) > 0);
  assert.equal(lockedRes._headers['set-cookie'], undefined);
  assert.ok(lockedRes._body.retryAfter > 0);
  assert.match(lockedRes._body.error, /Too many failed attempts/);

  // Different IP is not locked: 2 failures then valid secret clears lockout row
  for (let i = 1; i <= 2; i += 1) {
    const res = createMockRes();
    await sessionHandler(
      {
        method: 'POST',
        headers: { 'x-vercel-forwarded-for': otherIp },
        body: { secret: 'wrong' }
      },
      res
    );
    assert.equal(res._status, 401);
  }
  assert.equal(rows.get(`admin:admin:${otherIp}`).failed_attempts, 2);

  const okRes = createMockRes();
  await sessionHandler(
    {
      method: 'POST',
      headers: { 'x-vercel-forwarded-for': otherIp },
      body: { secret: FAKE_ADMIN_SECRET }
    },
    okRes
  );
  assert.equal(okRes._status, 200);
  assert.equal(okRes._body.authenticated, true);
  assert.equal(rows.has(`admin:admin:${otherIp}`), false);
});

test('GET /api/admin/session: 200 with valid cookie, 401 with missing/tampered/expired cookie', async (t) => {
  const applyEnv = makeEnvManager(t);
  applyEnv(sessionEnv());

  // Missing cookie
  const missingRes = createMockRes();
  await sessionHandler({ method: 'GET', headers: {} }, missingRes);
  assert.equal(missingRes._status, 401);
  assert.equal(missingRes._body.authenticated, false);

  // Tampered cookie
  const tamperedRes = createMockRes();
  await sessionHandler(
    { method: 'GET', headers: { cookie: `${adminSession.COOKIE_NAME}=tampered.token` } },
    tamperedRes
  );
  assert.equal(tamperedRes._status, 401);
  assert.equal(tamperedRes._body.authenticated, false);

  // Expired cookie
  const expired = adminSession.createAdminToken(FAKE_ADMIN_SECRET, {
    nowSec: Math.floor(Date.now() / 1000) - 3600,
    ttlSec: 60
  });
  const expiredRes = createMockRes();
  await sessionHandler(
    { method: 'GET', headers: { cookie: `${adminSession.COOKIE_NAME}=${expired.token}` } },
    expiredRes
  );
  assert.equal(expiredRes._status, 401);
  assert.equal(expiredRes._body.authenticated, false);

  // Valid cookie
  const valid = adminSession.createAdminToken(FAKE_ADMIN_SECRET);
  const validRes = createMockRes();
  await sessionHandler(
    { method: 'GET', headers: { cookie: `${adminSession.COOKIE_NAME}=${valid.token}` } },
    validRes
  );
  assert.equal(validRes._status, 200);
  assert.equal(validRes._body.authenticated, true);
  assert.equal(validRes._body.expiresAt, valid.expiresAt);
});

test('DELETE /api/admin/session: 200 and clears cookie even without secret/cookie', async (t) => {
  const applyEnv = makeEnvManager(t);
  applyEnv({});

  const res = createMockRes();
  await sessionHandler({ method: 'DELETE', headers: {} }, res);

  assert.equal(res._status, 200);
  assert.equal(res._headers['cache-control'], 'no-store');
  assert.deepEqual(res._body, { authenticated: false });
  assert.ok(res._headers['set-cookie'].includes(`${adminSession.COOKIE_NAME}=;`));
  assert.ok(res._headers['set-cookie'].includes('Max-Age=0'));
  assert.ok(res._headers['set-cookie'].includes('Expires=Thu, 01 Jan 1970 00:00:00 GMT'));
});

test('PUT /api/admin/session: returns 405 Method not allowed', async (t) => {
  const applyEnv = makeEnvManager(t);
  applyEnv(sessionEnv());

  const res = createMockRes();
  await sessionHandler({ method: 'PUT', headers: {} }, res);

  assert.equal(res._status, 405);
  assert.equal(res._headers['cache-control'], 'no-store');
  assert.equal(res._body.error, 'Method not allowed.');
});
