'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const configHandler = require('../api/config');
const subscriptionsHandler = require('../api/push/subscriptions');
const pushLib = require('../api/_lib/push');

const TEST_USER_ID = '11111111-2222-4333-8444-555555555555';
const SAMPLE_P256DH = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const SAMPLE_AUTH = 'tBHItJI5svbpez7KI4CCXg';
const SAMPLE_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/device-alpha-token';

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

function withEnv(overrides, fn) {
  const keys = Object.keys(overrides);
  const previous = {};
  for (const key of keys) {
    previous[key] = Object.prototype.hasOwnProperty.call(process.env, key)
      ? process.env[key]
      : undefined;
    if (overrides[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = overrides[key];
    }
  }

  return Promise.resolve()
    .then(fn)
    .finally(function () {
      for (const key of keys) {
        if (previous[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previous[key];
        }
      }
    });
}

const BASE_SUPABASE_ENV = {
  SUPABASE_URL: 'https://demo-project.supabase.co',
  SUPABASE_ANON_KEY: 'anon-test-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key',
  NEXT_PUBLIC_SUPABASE_URL: undefined,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined
};

const FULL_VAPID_ENV = Object.assign({}, BASE_SUPABASE_ENV, {
  VAPID_PUBLIC_KEY: 'BPublicKeyExample1234567890_abcdefghijklmnopqrstuvwxyz',
  VAPID_PRIVATE_KEY: 'SuperSecretPrivateKey_DoNotLeak_99999',
  VAPID_SUBJECT: 'mailto:studio-secret@example.com'
});

const UNCONFIGURED_VAPID_ENV = Object.assign({}, BASE_SUPABASE_ENV, {
  VAPID_PUBLIC_KEY: undefined,
  VAPID_PRIVATE_KEY: undefined,
  VAPID_SUBJECT: undefined
});

// =========================================================================
// 1. GET /api/config
// =========================================================================

test('GET /api/config returns 200 with pushConfigured: false when VAPID env vars are absent', async function () {
  await withEnv(UNCONFIGURED_VAPID_ENV, async function () {
    const res = createMockRes();
    configHandler({ method: 'GET' }, res);

    assert.equal(res._status, 200);
    assert.equal(res._body.configured, true);
    assert.equal(res._body.supabaseUrl, BASE_SUPABASE_ENV.SUPABASE_URL);
    assert.equal(res._body.supabaseAnonKey, BASE_SUPABASE_ENV.SUPABASE_ANON_KEY);
    assert.equal(res._body.pushConfigured, false);
    assert.equal(res._body.vapidPublicKey, '');
  });
});

test('GET /api/config returns 200 with vapidPublicKey and pushConfigured: true without leaking private key or subject', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const res = createMockRes();
    configHandler({ method: 'GET' }, res);

    assert.equal(res._status, 200);
    assert.equal(res._body.configured, true);
    assert.equal(res._body.pushConfigured, true);
    assert.equal(res._body.vapidPublicKey, FULL_VAPID_ENV.VAPID_PUBLIC_KEY);

    const serialized = JSON.stringify(res._body);
    assert.equal(serialized.includes(FULL_VAPID_ENV.VAPID_PRIVATE_KEY), false);
    assert.equal(serialized.includes(FULL_VAPID_ENV.VAPID_SUBJECT), false);
  });
});

test('GET /api/config degrades cleanly to pushConfigured: false when only partial VAPID vars are set', async function () {
  await withEnv(
    Object.assign({}, BASE_SUPABASE_ENV, {
      VAPID_PUBLIC_KEY: 'BPublicOnly',
      VAPID_PRIVATE_KEY: undefined,
      VAPID_SUBJECT: 'mailto:studio@example.com'
    }),
    async function () {
      const res = createMockRes();
      configHandler({ method: 'GET' }, res);

      assert.equal(res._status, 200);
      assert.equal(res._body.pushConfigured, false);
      assert.equal(res._body.vapidPublicKey, '');
    }
  );
});

// =========================================================================
// 2. /api/push/subscriptions
// =========================================================================

test('/api/push/subscriptions returns 503 when VAPID env vars are unset', async function () {
  await withEnv(UNCONFIGURED_VAPID_ENV, async function () {
    const res = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      headers: { authorization: 'Bearer valid-jwt' }
    }, res);

    assert.equal(res._status, 503);
    assert.equal(res._body.configured, false);
    assert.equal(res._headers['cache-control'], 'no-store');
  });
});

test('/api/push/subscriptions returns 401 when Bearer token is missing or rejected', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const missingRes = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      headers: {}
    }, missingRes);
    assert.equal(missingRes._status, 401);

    const rejectedRes = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      headers: { authorization: 'Bearer expired-token' },
      _fetchImpl: async function () {
        return makeJsonResponse(401, { message: 'Invalid JWT' });
      }
    }, rejectedRes);
    assert.equal(rejectedRes._status, 401);
  });
});

test('/api/push/subscriptions returns 403 when studio_profiles.is_active is false', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const res = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      headers: { authorization: 'Bearer valid-jwt' },
      _fetchImpl: async function (url) {
        if (url.includes('/auth/v1/user')) {
          return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
        }
        if (url.includes('/rest/v1/studio_profiles')) {
          return makeJsonResponse(200, [{ studio_user_id: 'maya', display_name: 'Maya', is_active: false }]);
        }
        throw new Error(`Unexpected fetch: ${url}`);
      }
    }, res);

    assert.equal(res._status, 403);
  });
});

test('POST /api/push/subscriptions rejects non-HTTPS endpoint and malformed p256dh/auth keys with 400', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const authFetch = async function (url) {
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      throw new Error(`Should not hit PostgREST for invalid input: ${url}`);
    };

    const httpRes = createMockRes();
    await subscriptionsHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: {
        endpoint: 'http://insecure.example.com/push/1',
        keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
      },
      _fetchImpl: authFetch
    }, httpRes);
    assert.equal(httpRes._status, 400);

    const badP256dhRes = createMockRes();
    await subscriptionsHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: {
        endpoint: SAMPLE_ENDPOINT,
        keys: { p256dh: 'not valid base64url!!', auth: SAMPLE_AUTH }
      },
      _fetchImpl: authFetch
    }, badP256dhRes);
    assert.equal(badP256dhRes._status, 400);

    const badAuthRes = createMockRes();
    await subscriptionsHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: {
        endpoint: SAMPLE_ENDPOINT,
        keys: { p256dh: SAMPLE_P256DH, auth: 'short' }
      },
      _fetchImpl: authFetch
    }, badAuthRes);
    assert.equal(badAuthRes._status, 400);
  });
});

test('POST /api/push/subscriptions deletes stale cross-user rows BEFORE idempotent composite-key upsert', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const calls = [];
    const fetchStub = async function (url, opts) {
      calls.push({ url: url, method: (opts && opts.method) || 'GET', headers: (opts && opts.headers) || {}, body: opts && opts.body });
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      if (url.includes('/rest/v1/push_subscriptions')) {
        return makeJsonResponse(200, [{ user_id: TEST_USER_ID, endpoint: SAMPLE_ENDPOINT }]);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const res = createMockRes();
    await subscriptionsHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: {
        endpoint: SAMPLE_ENDPOINT,
        keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
      },
      _fetchImpl: fetchStub
    }, res);

    assert.equal(res._status, 200);
    assert.deepEqual(res._body, { registered: true, endpoint: SAMPLE_ENDPOINT });

    const pushCalls = calls.filter(function (c) { return c.url.includes('/rest/v1/push_subscriptions'); });
    assert.equal(pushCalls.length, 2);

    // Call 1: cross-user stale row cleanup MUST precede upsert
    assert.equal(pushCalls[0].method, 'DELETE');
    assert.ok(pushCalls[0].url.includes(`endpoint=eq.${encodeURIComponent(SAMPLE_ENDPOINT)}`));
    assert.ok(pushCalls[0].url.includes(`user_id=neq.${encodeURIComponent(TEST_USER_ID)}`));

    // Call 2: idempotent composite-key upsert
    assert.equal(pushCalls[1].method, 'POST');
    assert.ok(pushCalls[1].url.includes('on_conflict=user_id,endpoint'));
    assert.equal(pushCalls[1].headers.Prefer, 'resolution=merge-duplicates,return=representation');
    const savedRow = JSON.parse(pushCalls[1].body);
    assert.equal(savedRow.user_id, TEST_USER_ID);
    assert.equal(savedRow.endpoint, SAMPLE_ENDPOINT);
    assert.equal(savedRow.p256dh, SAMPLE_P256DH);
    assert.equal(savedRow.auth, SAMPLE_AUTH);
  });
});

test('GET /api/push/subscriptions queries in deterministic created_at.asc,endpoint.asc order and reports registered state', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const queriedUrls = [];
    const fetchStub = async function (url) {
      queriedUrls.push(url);
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: {} });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      if (url.includes('/rest/v1/push_subscriptions')) {
        return makeJsonResponse(200, [
          { user_id: TEST_USER_ID, endpoint: 'https://push.example/1', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
          { user_id: TEST_USER_ID, endpoint: 'https://push.example/2', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
        ]);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resAll = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      url: '/api/push/subscriptions',
      headers: { authorization: 'Bearer valid-jwt' },
      _fetchImpl: fetchStub
    }, resAll);

    assert.equal(resAll._status, 200);
    assert.deepEqual(resAll._body, {
      configured: true,
      count: 2,
      endpoints: ['https://push.example/1', 'https://push.example/2'],
      registered: true
    });
    const listUrl = queriedUrls.find(function (u) { return u.includes('/rest/v1/push_subscriptions'); });
    assert.ok(listUrl.includes('order=created_at.asc,endpoint.asc'));

    const resMatch = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      url: `/api/push/subscriptions?endpoint=${encodeURIComponent('https://push.example/2')}`,
      headers: { authorization: 'Bearer valid-jwt' },
      _fetchImpl: fetchStub
    }, resMatch);
    assert.equal(resMatch._status, 200);
    assert.equal(resMatch._body.registered, true);

    const resMissing = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      url: `/api/push/subscriptions?endpoint=${encodeURIComponent('https://push.example/other')}`,
      headers: { authorization: 'Bearer valid-jwt' },
      _fetchImpl: fetchStub
    }, resMissing);
    assert.equal(resMissing._status, 200);
    assert.equal(resMissing._body.registered, false);
  });
});

test('DELETE /api/push/subscriptions supports query string and JSON body and scopes deletion to authenticated user', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const deleteUrls = [];
    const fetchStub = async function (url, opts) {
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: {} });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      if (url.includes('/rest/v1/push_subscriptions') && opts && opts.method === 'DELETE') {
        deleteUrls.push(url);
        return makeJsonResponse(204, null);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resQuery = createMockRes();
    await subscriptionsHandler({
      method: 'DELETE',
      url: `/api/push/subscriptions?endpoint=${encodeURIComponent(SAMPLE_ENDPOINT)}`,
      headers: { authorization: 'Bearer valid-jwt' },
      _fetchImpl: fetchStub
    }, resQuery);
    assert.equal(resQuery._status, 200);
    assert.deepEqual(resQuery._body, { deleted: true, endpoint: SAMPLE_ENDPOINT });

    const secondEndpoint = 'https://push.example/body-device';
    const resBody = createMockRes();
    await subscriptionsHandler({
      method: 'DELETE',
      url: '/api/push/subscriptions',
      headers: { authorization: 'Bearer valid-jwt' },
      body: { endpoint: secondEndpoint },
      _fetchImpl: fetchStub
    }, resBody);
    assert.equal(resBody._status, 200);
    assert.deepEqual(resBody._body, { deleted: true, endpoint: secondEndpoint });

    assert.equal(deleteUrls.length, 2);
    assert.ok(deleteUrls[0].includes(`user_id=eq.${encodeURIComponent(TEST_USER_ID)}`));
    assert.ok(deleteUrls[0].includes(`endpoint=eq.${encodeURIComponent(SAMPLE_ENDPOINT)}`));
    assert.ok(deleteUrls[1].includes(`user_id=eq.${encodeURIComponent(TEST_USER_ID)}`));
    assert.ok(deleteUrls[1].includes(`endpoint=eq.${encodeURIComponent(secondEndpoint)}`));
  });
});

// =========================================================================
// 3. api/_lib/push.js (Payload Safety, TTL, Multi-Device Fan-Out & Pruning)
// =========================================================================

test('buildNotificationPayload formats D-04 titles/bodies, strips PII & financial amounts, sanitizes URLs, and enforces < 4096 bytes', function () {
  const shoot = pushLib.buildNotificationPayload({
    alertType: 'shoot',
    projectTitle: 'Summer Lookbook',
    statusText: 'due in 2 days',
    projectId: 'prj_101',
    url: '/tracker?project=prj_101',
    email: 'client@secret.example',
    phone: '+1-555-0199',
    billName: 'Private Client',
    billEmail: 'billing@secret.example',
    billPhone: '555-9999',
    clientName: 'Secret Corp',
    amount: 45000,
    balance: 18500,
    fee: 45000,
    payment: 26500,
    total: 45000
  });

  assert.equal(shoot.payload.title, 'Shoot Reminder');
  assert.equal(shoot.payload.body, 'Summer Lookbook — due in 2 days');
  assert.equal(shoot.payload.data.url, '/tracker?project=prj_101');
  assert.equal(shoot.payload.data.projectId, 'prj_101');
  assert.equal(shoot.payload.data.alertType, 'shoot');
  assert.ok(shoot.byteLength < pushLib.MAX_PUSH_PAYLOAD_BYTES);

  for (const forbidden of [
    'client@secret.example',
    '+1-555-0199',
    'Private Client',
    'billing@secret.example',
    '555-9999',
    'Secret Corp',
    '45000',
    '18500',
    '26500'
  ]) {
    assert.equal(shoot.serialized.includes(forbidden), false, `Payload leaked forbidden value: ${forbidden}`);
  }

  const paymentAlert = pushLib.buildNotificationPayload({
    alertType: 'payment',
    projectTitle: 'Autumn Campaign',
    statusText: 'balance past due',
    url: 'https://evil.example/phish'
  });
  assert.equal(paymentAlert.payload.title, 'Payment Due');
  assert.equal(paymentAlert.payload.body, 'Autumn Campaign — balance past due');
  assert.equal(paymentAlert.payload.data.url, '/tracker');

  const testAlert = pushLib.buildNotificationPayload({
    alertType: 'test',
    url: '//evil.example/redirect'
  });
  assert.equal(testAlert.payload.title, 'Test Notification');
  assert.equal(testAlert.payload.body, 'Device notifications are working');
  assert.equal(testAlert.payload.data.url, '/tracker');

  const oversized = pushLib.buildNotificationPayload({
    alertType: 'shoot',
    projectTitle: 'X'.repeat(6000),
    statusText: 'due tomorrow'
  });
  assert.ok(oversized.byteLength < pushLib.MAX_PUSH_PAYLOAD_BYTES);
  assert.ok(oversized.payload.body.endsWith('…'));
});

test('sendPushToUser handles zero subscriptions cleanly without throwing', async function () {
  let sendCalled = false;
  const result = await pushLib.sendPushToUser({
    userId: TEST_USER_ID,
    payload: { alertType: 'test' },
    env: FULL_VAPID_ENV,
    webPushClient: {
      async sendNotification() {
        sendCalled = true;
      }
    },
    fetchImpl: async function () {
      return makeJsonResponse(200, []);
    }
  });

  assert.equal(sendCalled, false);
  assert.deepEqual(result, {
    configured: true,
    total: 0,
    sent: 0,
    failed: 0,
    pruned: 0,
    results: []
  });
});

test('sendPushToUser passes default TTL 86400 and per-call vapidDetails to webPushClient.sendNotification', async function () {
  const captured = [];
  const result = await pushLib.sendPushToUser({
    userId: TEST_USER_ID,
    payload: { alertType: 'test' },
    env: FULL_VAPID_ENV,
    webPushClient: {
      async sendNotification(sub, body, options) {
        captured.push({ sub: sub, body: body, options: options });
        return { statusCode: 201 };
      }
    },
    fetchImpl: async function () {
      return makeJsonResponse(200, [
        { user_id: TEST_USER_ID, endpoint: SAMPLE_ENDPOINT, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
      ]);
    }
  });

  assert.equal(result.sent, 1);
  assert.equal(result.failed, 0);
  assert.equal(result.pruned, 0);
  assert.equal(captured.length, 1);
  assert.equal(captured[0].options.TTL, 86400);
  assert.deepEqual(captured[0].options.vapidDetails, {
    subject: FULL_VAPID_ENV.VAPID_SUBJECT,
    publicKey: FULL_VAPID_ENV.VAPID_PUBLIC_KEY,
    privateKey: FULL_VAPID_ENV.VAPID_PRIVATE_KEY
  });
});

test('sendPushToUser fans out across 4 devices in deterministic order, isolates failures, and prunes 404/410 only', async function () {
  const endpoints = [
    'https://push.example/dev-1-ok',
    'https://push.example/dev-2-gone-410',
    'https://push.example/dev-3-transient-500',
    'https://push.example/dev-4-notfound-404'
  ];
  const prunedDeletes = [];

  const result = await pushLib.sendPushToUser({
    userId: TEST_USER_ID,
    payload: {
      alertType: 'payment',
      projectTitle: 'Studio Film',
      statusText: 'balance past due'
    },
    env: FULL_VAPID_ENV,
    webPushClient: {
      async sendNotification(sub) {
        if (sub.endpoint === endpoints[0]) {
          return { statusCode: 201 };
        }
        if (sub.endpoint === endpoints[1]) {
          const err = new Error('Gone');
          err.statusCode = 410;
          throw err;
        }
        if (sub.endpoint === endpoints[2]) {
          const err = new Error('Server Error');
          err.statusCode = 500;
          throw err;
        }
        if (sub.endpoint === endpoints[3]) {
          const err = new Error('Not Found');
          err.statusCode = 404;
          throw err;
        }
        throw new Error('Unexpected endpoint');
      }
    },
    fetchImpl: async function (url, opts) {
      if (!opts || opts.method === 'GET') {
        return makeJsonResponse(
          200,
          endpoints.map(function (ep) {
            return { user_id: TEST_USER_ID, endpoint: ep, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH };
          })
        );
      }
      if (opts.method === 'DELETE') {
        prunedDeletes.push(url);
        return makeJsonResponse(204, null);
      }
      throw new Error(`Unexpected fetch: ${opts.method} ${url}`);
    }
  });

  assert.equal(result.configured, true);
  assert.equal(result.total, 4);
  assert.equal(result.sent, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.pruned, 2);

  assert.deepEqual(
    result.results.map(function (r) { return [r.endpoint, r.status, r.statusCode]; }),
    [
      [endpoints[0], 'sent', 201],
      [endpoints[1], 'pruned', 410],
      [endpoints[2], 'failed', 500],
      [endpoints[3], 'pruned', 404]
    ]
  );

  // Only 410 and 404 were pruned — 500 was NOT pruned
  assert.equal(prunedDeletes.length, 2);
  assert.ok(prunedDeletes.some(function (u) {
    return u.includes(`user_id=eq.${encodeURIComponent(TEST_USER_ID)}`) &&
      u.includes(`endpoint=eq.${encodeURIComponent(endpoints[1])}`);
  }));
  assert.ok(prunedDeletes.some(function (u) {
    return u.includes(`user_id=eq.${encodeURIComponent(TEST_USER_ID)}`) &&
      u.includes(`endpoint=eq.${encodeURIComponent(endpoints[3])}`);
  }));
  assert.equal(
    prunedDeletes.some(function (u) { return u.includes(encodeURIComponent(endpoints[2])); }),
    false
  );
});

// =========================================================================
// 4. Static Schema & Deployment Config Invariants
// =========================================================================

test('supabase-schema.sql defines public.push_subscriptions with minimal columns, composite PK, RLS, and no realtime publication', function () {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase-schema.sql'), 'utf8');

  const requiredPatterns = [
    'create table if not exists public.push_subscriptions',
    'user_id uuid not null default auth.uid() references auth.users(id) on delete cascade',
    'endpoint text not null',
    'p256dh text not null',
    'auth text not null',
    'created_at timestamptz not null default now()',
    'updated_at timestamptz not null default now()',
    'primary key (user_id, endpoint)',
    'idx_push_subscriptions_user_id',
    'idx_push_subscriptions_endpoint',
    'revoke all on table public.push_subscriptions from anon, public;',
    'grant select, insert, update, delete on table public.push_subscriptions to authenticated;',
    'grant all privileges on table public.push_subscriptions to service_role;',
    'alter table public.push_subscriptions enable row level security;',
    'create policy "Users manage own push_subscriptions" on public.push_subscriptions',
    'using (auth.uid() = user_id)',
    'with check (auth.uid() = user_id)'
  ];

  for (const pat of requiredPatterns) {
    assert.ok(sql.includes(pat), `Missing expected SQL pattern: ${pat}`);
  }

  assert.equal(
    sql.includes('alter publication supabase_realtime add table public.push_subscriptions'),
    false,
    'push_subscriptions must not be added to supabase_realtime publication'
  );
});

test('vercel.json omits installCommand, preserves static build settings, and sets /sw.js and /manifest.webmanifest headers', function () {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8');
  const config = JSON.parse(raw);

  assert.equal(Object.prototype.hasOwnProperty.call(config, 'installCommand'), false);
  assert.equal(config.framework, null);
  assert.equal(config.buildCommand, null);
  assert.equal(config.outputDirectory, '.');
  assert.equal(config.cleanUrls, true);

  const swRule = config.headers.find(function (h) { return h.source === '/sw.js'; });
  assert.ok(swRule, 'Missing /sw.js header rule');
  const swCache = swRule.headers.find(function (h) { return h.key === 'Cache-Control'; });
  assert.equal(swCache && swCache.value, 'no-cache, no-store, must-revalidate');
  const swScope = swRule.headers.find(function (h) { return h.key === 'Service-Worker-Allowed'; });
  assert.equal(swScope && swScope.value, '/');

  const manifestRule = config.headers.find(function (h) { return h.source === '/manifest.webmanifest'; });
  assert.ok(manifestRule, 'Missing /manifest.webmanifest header rule');
  const manifestCt = manifestRule.headers.find(function (h) { return h.key === 'Content-Type'; });
  assert.equal(manifestCt && manifestCt.value, 'application/manifest+json; charset=utf-8');
});
