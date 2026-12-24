'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const webPush = require('web-push');

const PATHS = require('../_paths.cjs');
const configHandler = require('../../api/config');
const subscriptionsHandler = require('../../api/push/subscriptions');
const authLib = require('../../api/_lib/auth');
const pushLib = require('../../api/_lib/push');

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
        if (!opts || opts.method === 'GET') {
          return makeJsonResponse(200, []);
        }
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
    assert.equal(pushCalls.length, 3);

    // Call 1: per-user device cap check
    assert.equal(pushCalls[0].method, 'GET');

    // Call 2: cross-user stale row cleanup MUST precede upsert
    assert.equal(pushCalls[1].method, 'DELETE');
    assert.ok(pushCalls[1].url.includes(`endpoint=eq.${encodeURIComponent(SAMPLE_ENDPOINT)}`));
    assert.ok(pushCalls[1].url.includes(`user_id=neq.${encodeURIComponent(TEST_USER_ID)}`));

    // Call 3: idempotent composite-key upsert
    assert.equal(pushCalls[2].method, 'POST');
    assert.ok(pushCalls[2].url.includes('on_conflict=user_id,endpoint'));
    assert.equal(pushCalls[2].headers.Prefer, 'resolution=merge-duplicates,return=representation');
    const savedRow = JSON.parse(pushCalls[2].body);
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
    url: '/luminosity/tracker?project=prj_101',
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
  assert.equal(shoot.payload.icon, '/luminosity/images/icons/icon-192.png');
  assert.equal(shoot.payload.badge, '/luminosity/images/icons/badge-72.png');
  assert.equal(shoot.payload.data.url, '/luminosity/tracker?project=prj_101');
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
  assert.equal(paymentAlert.payload.data.url, '/luminosity/tracker');

  const testAlert = pushLib.buildNotificationPayload({
    alertType: 'test',
    url: '//evil.example/redirect'
  });
  assert.equal(testAlert.payload.title, 'Test Notification');
  assert.equal(testAlert.payload.body, 'Device notifications are working');
  assert.equal(testAlert.payload.data.url, '/luminosity/tracker');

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

test('database/schema.sql defines public.push_subscriptions with minimal columns, composite PK, RLS, and no realtime publication', function () {
  const sql = fs.readFileSync(PATHS.SCHEMA_SQL, 'utf8');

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
    'chk_push_subscriptions_endpoint_https',
    'chk_push_subscriptions_p256dh_format',
    'chk_push_subscriptions_auth_format',
    'revoke all on table public.push_subscriptions from anon, public;',
    'revoke insert, update on table public.push_subscriptions from authenticated;',
    'grant select, delete on table public.push_subscriptions to authenticated;',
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

test('vercel.json configures /luminosity/* rewrites, 308 legacy redirects, and /luminosity/sw.js & /luminosity/manifest.webmanifest headers (D-01, D-02, D-04)', function () {
  const raw = fs.readFileSync(PATHS.VERCEL_JSON, 'utf8');
  const config = JSON.parse(raw);

  assert.equal(Object.prototype.hasOwnProperty.call(config, 'installCommand'), false);
  assert.equal(config.framework, null);
  assert.equal(config.buildCommand, null);
  assert.equal(config.outputDirectory, '.');
  assert.equal(config.cleanUrls, true);

  // SW and manifest headers scoped to /luminosity/
  const swRule = config.headers.find(function (h) { return h.source === '/luminosity/sw.js'; });
  assert.ok(swRule, 'Missing /luminosity/sw.js header rule');
  const swCache = swRule.headers.find(function (h) { return h.key === 'Cache-Control'; });
  assert.equal(swCache && swCache.value, 'no-cache, no-store, must-revalidate');
  const swScope = swRule.headers.find(function (h) { return h.key === 'Service-Worker-Allowed'; });
  assert.equal(swScope && swScope.value, '/luminosity/');

  const manifestRule = config.headers.find(function (h) { return h.source === '/luminosity/manifest.webmanifest'; });
  assert.ok(manifestRule, 'Missing /luminosity/manifest.webmanifest header rule');
  const manifestCt = manifestRule.headers.find(function (h) { return h.key === 'Content-Type'; });
  assert.equal(manifestCt && manifestCt.value, 'application/manifest+json; charset=utf-8');

  // Permanent 308 legacy redirects (D-02)
  const expectedRedirects = [
    ['/tracker', '/luminosity/tracker'],
    ['/tracker.html', '/luminosity/tracker'],
    ['/invoices', '/luminosity/invoices'],
    ['/invoices.html', '/luminosity/invoices'],
    ['/special', '/special/']
  ];
  for (const [src, dest] of expectedRedirects) {
    const rule = (config.redirects || []).find(function (r) { return r.source === src; });
    assert.ok(rule, `Missing redirect rule for ${src}`);
    assert.equal(rule.destination, dest, `Unexpected redirect destination for ${src}`);
    assert.equal(rule.permanent, true, `Redirect for ${src} must be permanent (308)`);
  }

  // Rewrites (D-01, D-04) with no stale /tracker or /invoices rewrite
  const expectedRewrites = [
    ['/', '/index.html'],
    ['/admin', '/admin.html'],
    ['/luminosity', '/luminosity/index.html'],
    ['/luminosity/', '/luminosity/index.html'],
    ['/luminosity/login', '/luminosity/index.html'],
    ['/luminosity/tracker', '/luminosity/tracker.html'],
    ['/luminosity/invoices', '/luminosity/invoices.html'],
    ['/special/', 'https://MuttonLegPis.github.io/Birthday-assignment/'],
    ['/special/:path*', 'https://MuttonLegPis.github.io/Birthday-assignment/:path*']
  ];
  for (const [src, dest] of expectedRewrites) {
    const rule = (config.rewrites || []).find(function (r) { return r.source === src; });
    assert.ok(rule, `Missing rewrite rule for ${src}`);
    assert.equal(rule.destination, dest, `Unexpected rewrite destination for ${src}`);
  }
  assert.equal((config.rewrites || []).some(function (r) { return r.source === '/tracker' || r.source === '/invoices'; }), false);
});

test('Phase 8 structural hygiene: builds/ deleted, .vercelignore updated (D-06), and admin.html references /luminosity (D-07)', function () {
  assert.equal(fs.existsSync(path.join(PATHS.ROOT, 'builds')), false, 'builds/ directory must be deleted');
  const ignoreLines = fs.readFileSync(PATHS.VERCELIGNORE, 'utf8')
    .split(/\r?\n/)
    .map(function (l) { return l.trim(); })
    .filter(Boolean);
  assert.ok(ignoreLines.includes('database'), '.vercelignore must exclude database');
  assert.ok(ignoreLines.includes('.agents'), '.vercelignore must exclude .agents');
  assert.ok(ignoreLines.includes('graphify-out'), '.vercelignore must exclude graphify-out');
  assert.equal(ignoreLines.includes('builds'), false, '.vercelignore must not retain deleted builds entry');

  const adminHtml = fs.readFileSync(PATHS.ADMIN_HTML, 'utf8');
  assert.ok(adminHtml.includes('/luminosity/images/logo-dark.png'), 'admin.html must reference /luminosity/images/logo-dark.png');
  assert.ok(adminHtml.includes('href="/luminosity"'), 'admin.html must link back to /luminosity');
});

// =========================================================================
// 5. Phase 05-04 Gap-Closure Security & Robustness Regressions
// =========================================================================

test('CR-01: validateSubscriptionInput and POST /api/push/subscriptions reject SSRF, IP-literal, credentialed, and non-443 endpoints', async function () {
  const blockedEndpoints = [
    'https://127.0.0.1/push',
    'https://[::1]/push',
    'https://localhost/push',
    'https://foo.localhost/push',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.1/push',
    'https://192.168.1.1/push',
    'https://svc.internal/push',
    'https://printer.local/push',
    'https://intranet/push',
    'https://user:pass@fcm.googleapis.com/push',
    'https://fcm.googleapis.com:8443/push'
  ];

  const allowedEndpoints = [
    'https://fcm.googleapis.com/fcm/send/token',
    'https://fcm.googleapis.com:443/fcm/send/token'
  ];

  for (const endpoint of blockedEndpoints) {
    const check = pushLib.validateSubscriptionInput({
      endpoint: endpoint,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    });
    assert.equal(check.valid, false, `Expected endpoint to be rejected: ${endpoint}`);
  }

  for (const endpoint of allowedEndpoints) {
    const check = pushLib.validateSubscriptionInput({
      endpoint: endpoint,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    });
    assert.equal(check.valid, true, `Expected endpoint to be accepted: ${endpoint}`);
  }

  await withEnv(FULL_VAPID_ENV, async function () {
    const authFetch = async function (url) {
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      throw new Error(`Should not hit PostgREST for SSRF endpoint: ${url}`);
    };

    for (const endpoint of blockedEndpoints) {
      const res = createMockRes();
      await subscriptionsHandler({
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt' },
        body: {
          endpoint: endpoint,
          keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
        },
        _fetchImpl: authFetch
      }, res);
      assert.equal(res._status, 400, `POST should return 400 for blocked endpoint: ${endpoint}`);
    }
  });
});

test('CR-01: sendPushToUser re-validates every DB row and skips invalid endpoints without outbound send', async function () {
  const sentEndpoints = [];
  const validEndpoint = 'https://fcm.googleapis.com/fcm/send/valid-db-row';
  const badMetaEndpoint = 'http://169.254.169.254/latest/meta-data/';
  const badLoopbackEndpoint = 'https://127.0.0.1/push';

  const originalWarn = console.warn;
  const warnings = [];
  console.warn = function () {
    warnings.push(Array.from(arguments).join(' '));
  };

  try {
    const result = await pushLib.sendPushToUser({
      userId: TEST_USER_ID,
      payload: { alertType: 'test' },
      env: FULL_VAPID_ENV,
      webPushClient: {
        async sendNotification(sub) {
          sentEndpoints.push(sub.endpoint);
          return { statusCode: 201 };
        }
      },
      fetchImpl: async function () {
        return makeJsonResponse(200, [
          { user_id: TEST_USER_ID, endpoint: validEndpoint, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
          { user_id: TEST_USER_ID, endpoint: badMetaEndpoint, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
          { user_id: TEST_USER_ID, endpoint: badLoopbackEndpoint, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
        ]);
      }
    });

    assert.deepEqual(sentEndpoints, [validEndpoint]);
    assert.equal(result.total, 3);
    assert.equal(result.sent, 1);
    assert.equal(result.failed, 2);
    assert.equal(result.pruned, 0);
    assert.equal(result.results[1].status, 'failed');
    assert.equal(result.results[1].error, 'invalid_endpoint');
    assert.equal(result.results[2].status, 'failed');
    assert.equal(result.results[2].error, 'invalid_endpoint');
    assert.equal(warnings.length, 2);
  } finally {
    console.warn = originalWarn;
  }
});

test('CR-01: POST /api/push/subscriptions enforces 20-device per-user cap while keeping existing endpoints idempotent', async function () {
  const existingRows = Array.from({ length: pushLib.MAX_SUBSCRIPTIONS_PER_USER }, function (_, i) {
    return {
      user_id: TEST_USER_ID,
      endpoint: `https://fcm.googleapis.com/fcm/send/device-${i + 1}`,
      p256dh: SAMPLE_P256DH,
      auth: SAMPLE_AUTH
    };
  });

  await withEnv(FULL_VAPID_ENV, async function () {
    const calls = [];
    const fetchStub = async function (url, opts) {
      const method = (opts && opts.method) || 'GET';
      calls.push({ url: url, method: method });
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      if (url.includes('/rest/v1/push_subscriptions') && method === 'GET') {
        return makeJsonResponse(200, existingRows);
      }
      if (url.includes('/rest/v1/push_subscriptions')) {
        return makeJsonResponse(200, [{ user_id: TEST_USER_ID, endpoint: existingRows[4].endpoint }]);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    };

    // 21st distinct endpoint must be rejected with 400 and NO DELETE/POST writes
    const cappedRes = createMockRes();
    await subscriptionsHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: {
        endpoint: 'https://fcm.googleapis.com/fcm/send/device-21',
        keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
      },
      _fetchImpl: fetchStub
    }, cappedRes);

    assert.equal(cappedRes._status, 400);
    assert.equal(
      calls.some(function (c) { return c.url.includes('/rest/v1/push_subscriptions') && c.method === 'POST'; }),
      false
    );

    // Re-registering an existing endpoint must succeed (200) idempotently
    calls.length = 0;
    const existingRes = createMockRes();
    await subscriptionsHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: {
        endpoint: existingRows[4].endpoint,
        keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
      },
      _fetchImpl: fetchStub
    }, existingRes);

    assert.equal(existingRes._status, 200);
    assert.deepEqual(existingRes._body, { registered: true, endpoint: existingRows[4].endpoint });
    const writeMethods = calls
      .filter(function (c) { return c.url.includes('/rest/v1/push_subscriptions'); })
      .map(function (c) { return c.method; });
    assert.deepEqual(writeMethods, ['GET', 'DELETE', 'POST']);
  });
});

test('CR-02: sanitizeRelativeUrl and buildNotificationPayload block backslash, control-char, dot-segment, and external open redirects', function () {
  const maliciousUrls = [
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/\r/evil.example',
    '//evil.example',
    'https://evil.example',
    '/luminosity/tracker\u0000/x',
    '/.//evil.example',
    '/..//evil.example',
    '/a/..//evil.example',
    '/a/b/../../..//evil.example',
    '/.//evil.example?x=1#y'
  ];

  for (const raw of maliciousUrls) {
    const sanitized = pushLib.sanitizeRelativeUrl(raw);
    assert.equal(sanitized, '/luminosity/tracker', `sanitizeRelativeUrl failed for: ${JSON.stringify(raw)}`);
    assert.equal(
      new URL(sanitized, 'https://studio.luminosity.app').origin,
      'https://studio.luminosity.app',
      `sanitizeRelativeUrl must resolve same-origin for: ${JSON.stringify(raw)}`
    );
    assert.equal(
      pushLib.buildNotificationPayload({ url: raw }).payload.data.url,
      '/luminosity/tracker',
      `buildNotificationPayload failed for: ${JSON.stringify(raw)}`
    );
  }

  assert.equal(pushLib.sanitizeRelativeUrl('/luminosity/tracker?project=prj_1#top'), '/luminosity/tracker?project=prj_1#top');
  assert.equal(
    pushLib.buildNotificationPayload({ url: '/luminosity/tracker?project=prj_1#top' }).payload.data.url,
    '/luminosity/tracker?project=prj_1#top'
  );
});

test('CR-03: studio_profiles HTTP 500, network errors, and missing serviceRoleKey fail closed with 502 across GET, POST, and DELETE', async function () {
  const missingKeyProfile = await authLib.checkProfileActive(
    BASE_SUPABASE_ENV.SUPABASE_URL,
    '',
    TEST_USER_ID,
    {},
    async function () { throw new Error('should not fetch'); }
  );
  assert.deepEqual(missingKeyProfile, { ok: false, isActive: false, user: null });

  await withEnv(FULL_VAPID_ENV, async function () {
    const errorModes = [
      async function (url) {
        if (url.includes('/auth/v1/user')) {
          return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
        }
        if (url.includes('/rest/v1/studio_profiles')) {
          return makeJsonResponse(500, { message: 'PostgREST outage' });
        }
        throw new Error(`Should not proceed after profile failure: ${url}`);
      },
      async function (url) {
        if (url.includes('/auth/v1/user')) {
          return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
        }
        if (url.includes('/rest/v1/studio_profiles')) {
          throw new Error('ECONNRESET');
        }
        throw new Error(`Should not proceed after network exception: ${url}`);
      }
    ];

    for (const fetchImpl of errorModes) {
      for (const method of ['GET', 'POST', 'DELETE']) {
        const res = createMockRes();
        await subscriptionsHandler({
          method: method,
          url: `/api/push/subscriptions?endpoint=${encodeURIComponent(SAMPLE_ENDPOINT)}`,
          headers: { authorization: 'Bearer valid-jwt' },
          body: {
            endpoint: SAMPLE_ENDPOINT,
            keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
          },
          _fetchImpl: fetchImpl
        }, res);
        assert.equal(res._status, 502, `Expected 502 fail-closed for ${method}`);
      }
    }
  });
});

test('WR-01: disabled studio account receives 403 on GET/POST but 200 on DELETE /api/push/subscriptions for deactivation cleanup', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const deleteUrls = [];
    const fetchStub = async function (url, opts) {
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', display_name: 'Maya', is_active: false }]);
      }
      if (url.includes('/rest/v1/push_subscriptions') && opts && opts.method === 'DELETE') {
        deleteUrls.push(url);
        return makeJsonResponse(204, null);
      }
      throw new Error(`Unexpected fetch for inactive account: ${(opts && opts.method) || 'GET'} ${url}`);
    };

    const getRes = createMockRes();
    await subscriptionsHandler({
      method: 'GET',
      headers: { authorization: 'Bearer valid-jwt' },
      _fetchImpl: fetchStub
    }, getRes);
    assert.equal(getRes._status, 403);

    const postRes = createMockRes();
    await subscriptionsHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: {
        endpoint: SAMPLE_ENDPOINT,
        keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
      },
      _fetchImpl: fetchStub
    }, postRes);
    assert.equal(postRes._status, 403);

    const deleteRes = createMockRes();
    await subscriptionsHandler({
      method: 'DELETE',
      url: `/api/push/subscriptions?endpoint=${encodeURIComponent(SAMPLE_ENDPOINT)}`,
      headers: { authorization: 'Bearer valid-jwt' },
      _fetchImpl: fetchStub
    }, deleteRes);
    assert.equal(deleteRes._status, 200);
    assert.deepEqual(deleteRes._body, { deleted: true, endpoint: SAMPLE_ENDPOINT });
    assert.equal(deleteUrls.length, 1);
    assert.ok(deleteUrls[0].includes(`user_id=eq.${encodeURIComponent(TEST_USER_ID)}`));
    assert.ok(deleteUrls[0].includes(`endpoint=eq.${encodeURIComponent(SAMPLE_ENDPOINT)}`));
  });
});

test('WR-04: buildNotificationPayload caps plaintext at <= 3850 bytes so real web-push RFC 8291 encrypted body stays < 4096 bytes', function () {
  const keys = webPush.generateVAPIDKeys();
  const built = pushLib.buildNotificationPayload({
    alertType: 'shoot',
    title: 'T'.repeat(200),
    tag: 'G'.repeat(200),
    projectTitle: `${'A'.repeat(5000)}🎬📸`,
    statusText: 'due tomorrow'
  });

  assert.equal(pushLib.MAX_PLAINTEXT_PAYLOAD_BYTES, 3850);
  assert.ok(
    built.byteLength <= pushLib.MAX_PLAINTEXT_PAYLOAD_BYTES,
    `Plaintext byteLength ${built.byteLength} exceeded ${pushLib.MAX_PLAINTEXT_PAYLOAD_BYTES}`
  );

  const reqDetails = webPush.generateRequestDetails(
    {
      endpoint: SAMPLE_ENDPOINT,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    },
    built.serialized,
    {
      vapidDetails: {
        subject: 'mailto:studio@example.com',
        publicKey: keys.publicKey,
        privateKey: keys.privateKey
      }
    }
  );

  assert.ok(
    reqDetails.body.length < 4096,
    `RFC 8291 encrypted body must be < 4096 bytes, got ${reqDetails.body.length}`
  );
});

test('WR-07: sendPushToUser counts failed 404/410 prune attempts as failed with pruneFailed: true and warns on delivery failures', async function () {
  const ep410 = 'https://push.example/dev-410-prune-500';
  const ep404 = 'https://push.example/dev-404-prune-throw';
  const ep500 = 'https://push.example/dev-500-send-error';

  const originalWarn = console.warn;
  const warnings = [];
  console.warn = function () {
    warnings.push(Array.from(arguments).join(' '));
  };

  try {
    const result = await pushLib.sendPushToUser({
      userId: TEST_USER_ID,
      payload: { alertType: 'test' },
      env: FULL_VAPID_ENV,
      webPushClient: {
        async sendNotification(sub) {
          if (sub.endpoint === ep410) {
            const err = new Error('Gone');
            err.statusCode = 410;
            throw err;
          }
          if (sub.endpoint === ep404) {
            const err = new Error('Not Found');
            err.statusCode = 404;
            throw err;
          }
          const err = new Error('Upstream 500');
          err.statusCode = 500;
          throw err;
        }
      },
      fetchImpl: async function (url, opts) {
        if (!opts || opts.method === 'GET') {
          return makeJsonResponse(200, [
            { user_id: TEST_USER_ID, endpoint: ep410, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
            { user_id: TEST_USER_ID, endpoint: ep404, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
            { user_id: TEST_USER_ID, endpoint: ep500, p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
          ]);
        }
        if (opts.method === 'DELETE' && url.includes(encodeURIComponent(ep410))) {
          return makeJsonResponse(500, { error: 'db failure' });
        }
        if (opts.method === 'DELETE' && url.includes(encodeURIComponent(ep404))) {
          throw new Error('ECONNREFUSED');
        }
        throw new Error(`Unexpected fetch: ${opts.method} ${url}`);
      }
    });

    assert.equal(result.pruned, 0);
    assert.equal(result.failed, 3);
    assert.deepEqual(result.results[0], {
      endpoint: ep410,
      status: 'failed',
      statusCode: 410,
      pruned: false,
      pruneFailed: true
    });
    assert.deepEqual(result.results[1], {
      endpoint: ep404,
      status: 'failed',
      statusCode: 404,
      pruned: false,
      pruneFailed: true
    });
    assert.deepEqual(result.results[2], {
      endpoint: ep500,
      status: 'failed',
      statusCode: 500,
      pruned: false
    });
    assert.ok(warnings.some(function (w) { return w.includes('Web Push stale endpoint prune failed:'); }));
    assert.ok(warnings.some(function (w) { return w.includes('Web Push sendNotification error:') && w.includes('Upstream 500'); }));
    assert.equal(
      warnings.some(function (w) { return w.includes(FULL_VAPID_ENV.VAPID_PRIVATE_KEY); }),
      false
    );
  } finally {
    console.warn = originalWarn;
  }
});

test('WR-09: readJsonBody parses raw Buffer bodies, rejects oversize Buffers, and preserves split multi-byte UTF-8 stream chunks', async function () {
  const bufParsed = await authLib.readJsonBody({
    body: Buffer.from(JSON.stringify({ endpoint: 'https://push.example/—' }), 'utf8')
  });
  assert.deepEqual(bufParsed, { endpoint: 'https://push.example/—' });

  const oversizeBuf = await authLib.readJsonBody({
    body: Buffer.alloc(70000, 0x61)
  });
  assert.equal(oversizeBuf, null);

  const invalidBuf = await authLib.readJsonBody({
    body: Buffer.from('{bad json', 'utf8')
  });
  assert.equal(invalidBuf, null);

  // Split 3-byte UTF-8 em-dash (0xE2 0x80 0x94) across two stream chunks
  const fullBytes = Buffer.from(JSON.stringify({ label: 'Studio — Live' }), 'utf8');
  const emDashStart = fullBytes.indexOf(0xe2);
  assert.ok(emDashStart > 0);
  const chunk1 = fullBytes.subarray(0, emDashStart + 1);
  const chunk2 = fullBytes.subarray(emDashStart + 1);

  const streamReq = new EventEmitter();
  const streamPromise = authLib.readJsonBody(streamReq);
  streamReq.emit('data', chunk1);
  streamReq.emit('data', chunk2);
  streamReq.emit('end');

  const streamParsed = await streamPromise;
  assert.deepEqual(streamParsed, { label: 'Studio — Live' });
  assert.equal(streamParsed.label.includes('\uFFFD'), false);
});

// =========================================================================
// 6. Phase 05-06 Gap-Closure Validation Parity & Config Guard Regressions
// =========================================================================

test('WR-02: validateSubscriptionInput and POST /api/push/subscriptions reject control chars, uppercase scheme, empty @ authority, and empty DNS labels while accepting public substring hosts', async function () {
  const malformedEndpoints = [
    'https://fcm.googleapis.com/\r\nX-Injected: 1',
    'https://fcm.googleapis.com/\t/push',
    'https://fcm.googleapis.com/a b',
    'https://@fcm.googleapis.com/push',
    'https://.com/push',
    'https://foo..bar/push',
    'https://fcm.googleapis.com../push',
    'HTTPS://fcm.googleapis.com/push'
  ];

  const validPublicEndpoints = [
    'https://push.local.example.com/sub',
    'https://push.localized.example.com/sub',
    'https://push.internal-cdn.example.com/sub',
    'https://localhosted.example.com/sub',
    'https://push.example.com?region=us.local',
    'https://push.example.com#section.internal',
    'https://web.push.apple.com/QABCD1234',
    'https://updates.push.services.mozilla.com/wpush/v2/abc'
  ];

  for (const endpoint of malformedEndpoints) {
    const check = pushLib.validateSubscriptionInput({
      endpoint: endpoint,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    });
    assert.equal(check.valid, false, `Expected malformed endpoint to be rejected: ${JSON.stringify(endpoint)}`);
  }

  for (const endpoint of validPublicEndpoints) {
    const check = pushLib.validateSubscriptionInput({
      endpoint: endpoint,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    });
    assert.equal(check.valid, true, `Expected valid public endpoint to be accepted: ${JSON.stringify(endpoint)}`);
  }

  await withEnv(FULL_VAPID_ENV, async function () {
    const authFetch = async function (url) {
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      throw new Error(`Should not hit PostgREST for malformed endpoint: ${url}`);
    };

    for (const endpoint of malformedEndpoints) {
      const res = createMockRes();
      await subscriptionsHandler({
        method: 'POST',
        headers: { authorization: 'Bearer valid-jwt' },
        body: {
          endpoint: endpoint,
          keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
        },
        _fetchImpl: authFetch
      }, res);
      assert.equal(res._status, 400, `POST should return 400 for malformed endpoint: ${JSON.stringify(endpoint)}`);
    }
  });
});

test('WR-01: database/schema.sql chk_push_subscriptions_endpoint_https maintains 100% parity with validateSubscriptionInput()', function () {
  const sql = fs.readFileSync(PATHS.SCHEMA_SQL, 'utf8');
  const blockMatch = sql.match(/add constraint chk_push_subscriptions_endpoint_https\s+check\s*\(([\s\S]*?)\);/);
  assert.ok(blockMatch, 'chk_push_subscriptions_endpoint_https constraint block not found in database/schema.sql');
  const constraintBody = blockMatch[1];

  assert.ok(
    constraintBody.includes("endpoint !~ '[[:cntrl:][:space:]]'"),
    'chk_push_subscriptions_endpoint_https must reject [[:cntrl:][:space:]]'
  );

  const positiveMatch = constraintBody.match(/and endpoint ~ '([^']+)'/);
  const negativeMatch = constraintBody.match(/and endpoint !~\* '([^']+)'/);
  assert.ok(positiveMatch, 'positive endpoint regex not found in chk_push_subscriptions_endpoint_https');
  assert.ok(negativeMatch, 'negative endpoint regex not found in chk_push_subscriptions_endpoint_https');

  const positiveRe = new RegExp(positiveMatch[1]);
  const negativeRe = new RegExp(negativeMatch[1], 'i');
  const cntrlSpaceRe = /[\u0000-\u001f\u007f\s]/;

  function passesSqlConstraint(endpoint) {
    return (
      endpoint.length <= 2048 &&
      !cntrlSpaceRe.test(endpoint) &&
      positiveRe.test(endpoint) &&
      !negativeRe.test(endpoint)
    );
  }

  const validCorpus = [
    'https://fcm.googleapis.com/fcm/send/token',
    'https://fcm.googleapis.com:443/fcm/send/token',
    'https://push.local.example.com/sub',
    'https://push.localized.example.com/sub',
    'https://push.internal-cdn.example.com/sub',
    'https://localhosted.example.com/sub',
    'https://push.example.com?region=us.local',
    'https://push.example.com#section.internal',
    'https://web.push.apple.com/QABCD1234',
    'https://updates.push.services.mozilla.com/wpush/v2/abc'
  ];

  const blockedCorpus = [
    'https://127.0.0.1/push',
    'https://[::1]/push',
    'https://localhost/push',
    'https://foo.localhost/push',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.1/push',
    'https://192.168.1.1/push',
    'https://svc.internal/push',
    'https://printer.local/push',
    'https://printer.local./push',
    'https://box.home.arpa/push',
    'https://intranet/push',
    'https://user:pass@fcm.googleapis.com/push',
    'https://@fcm.googleapis.com/push',
    'https://fcm.googleapis.com:8443/push',
    'https://.com/push',
    'https://foo..bar/push',
    'https://fcm.googleapis.com../push',
    'https://fcm.googleapis.com/\r\nX-Injected: 1',
    'https://fcm.googleapis.com/a b',
    'HTTPS://fcm.googleapis.com/push'
  ];

  for (const endpoint of validCorpus) {
    const jsValid = pushLib.validateSubscriptionInput({
      endpoint: endpoint,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    }).valid;
    const sqlValid = passesSqlConstraint(endpoint);
    assert.equal(jsValid, true, `JS should accept valid endpoint: ${endpoint}`);
    assert.equal(sqlValid, true, `SQL should accept valid endpoint: ${endpoint}`);
    assert.equal(sqlValid, jsValid, `JS/SQL parity mismatch for valid endpoint: ${endpoint}`);
  }

  for (const endpoint of blockedCorpus) {
    const jsValid = pushLib.validateSubscriptionInput({
      endpoint: endpoint,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    }).valid;
    const sqlValid = passesSqlConstraint(endpoint);
    assert.equal(jsValid, false, `JS should reject blocked endpoint: ${JSON.stringify(endpoint)}`);
    assert.equal(sqlValid, false, `SQL should reject blocked endpoint: ${JSON.stringify(endpoint)}`);
    assert.equal(sqlValid, jsValid, `JS/SQL parity mismatch for blocked endpoint: ${JSON.stringify(endpoint)}`);
  }
});

test('IN-01: missing SUPABASE_SERVICE_ROLE_KEY returns 500 immediately without calling /auth/v1/user and subscriptions.js has no dead serviceRoleKey branch', async function () {
  await withEnv(
    Object.assign({}, FULL_VAPID_ENV, {
      SUPABASE_SERVICE_ROLE_KEY: undefined
    }),
    async function () {
      let fetchCalls = 0;
      const res = createMockRes();
      await subscriptionsHandler({
        method: 'GET',
        headers: { authorization: 'Bearer valid-jwt' },
        _fetchImpl: async function (url) {
          fetchCalls += 1;
          throw new Error(`Should not make outbound fetch when service role key is missing: ${url}`);
        }
      }, res);

      assert.equal(res._status, 500);
      assert.equal(fetchCalls, 0);
    }
  );

  const subscriptionsSource = fs.readFileSync(
    path.join(PATHS.ROOT, 'api', 'push', 'subscriptions.js'),
    'utf8'
  );
  assert.equal(
    subscriptionsSource.includes('!auth.supabaseConfig.serviceRoleKey'),
    false,
    'api/push/subscriptions.js must not retain unreachable !auth.supabaseConfig.serviceRoleKey branch'
  );
});

// =========================================================================
// 6. Phase 06-05 Gap-Closure: PGRST205 Missing Table -> 503 vs Generic 502
// =========================================================================

test('G-06-1: PGRST205 missing push_subscriptions returns HTTP 503 PUSH_SCHEMA_MISSING on GET and POST without leaking secrets', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const originalError = console.error;
    const errorLogs = [];
    console.error = function () {
      errorLogs.push(Array.from(arguments).join(' '));
    };

    const pgrst205Fetch = async function (url) {
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
      }
      if (url.includes('/rest/v1/push_subscriptions')) {
        return makeJsonResponse(404, {
          code: 'PGRST205',
          message: "Could not find the table 'public.push_subscriptions' in the schema cache"
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    try {
      const getRes = createMockRes();
      await subscriptionsHandler({
        method: 'GET',
        url: '/api/push/subscriptions',
        headers: { authorization: 'Bearer valid-jwt' },
        _fetchImpl: pgrst205Fetch
      }, getRes);

      assert.equal(getRes._status, 503);
      assert.equal(getRes._body.code, 'PUSH_SCHEMA_MISSING');
      assert.ok(getRes._body.error.includes('push_subscriptions'));
      assert.ok(getRes._body.error.includes('database/schema.sql'));

      const postRes = createMockRes();
      await subscriptionsHandler({
        method: 'POST',
        url: '/api/push/subscriptions',
        headers: { authorization: 'Bearer valid-jwt' },
        body: {
          endpoint: SAMPLE_ENDPOINT,
          keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
        },
        _fetchImpl: pgrst205Fetch
      }, postRes);

      assert.equal(postRes._status, 503);
      assert.equal(postRes._body.code, 'PUSH_SCHEMA_MISSING');
      assert.ok(postRes._body.error.includes('push_subscriptions'));
      assert.ok(postRes._body.error.includes('database/schema.sql'));

      const combinedLogs = errorLogs.join('\n');
      assert.ok(combinedLogs.includes('PGRST205'));
      assert.equal(combinedLogs.includes(FULL_VAPID_ENV.SUPABASE_SERVICE_ROLE_KEY), false);
      assert.equal(combinedLogs.includes(SAMPLE_P256DH), false);
      assert.equal(combinedLogs.includes(SAMPLE_AUTH), false);
    } finally {
      console.error = originalError;
    }
  });
});

test('G-06-1: POST/DELETE direct write PGRST205 returns HTTP 503 PUSH_SCHEMA_MISSING', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const originalError = console.error;
    console.error = function () {};

    try {
      const writeRes = createMockRes();
      await subscriptionsHandler({
        method: 'POST',
        url: '/api/push/subscriptions',
        headers: { authorization: 'Bearer valid-jwt' },
        body: {
          endpoint: SAMPLE_ENDPOINT,
          keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
        },
        _fetchImpl: async function (url, opts) {
          if (url.includes('/auth/v1/user')) {
            return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
          }
          if (url.includes('/rest/v1/studio_profiles')) {
            return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
          }
          if (url.includes('/rest/v1/push_subscriptions')) {
            if (!opts || opts.method === 'GET') {
              return makeJsonResponse(200, []);
            }
            return makeJsonResponse(404, {
              code: 'PGRST205',
              message: "Could not find the table 'public.push_subscriptions' in the schema cache"
            });
          }
          throw new Error(`Unexpected fetch: ${url}`);
        }
      }, writeRes);

      assert.equal(writeRes._status, 503);
      assert.equal(writeRes._body.code, 'PUSH_SCHEMA_MISSING');

      const delRes = createMockRes();
      await subscriptionsHandler({
        method: 'DELETE',
        url: `/api/push/subscriptions?endpoint=${encodeURIComponent(SAMPLE_ENDPOINT)}`,
        headers: { authorization: 'Bearer valid-jwt' },
        _fetchImpl: async function (url) {
          if (url.includes('/auth/v1/user')) {
            return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
          }
          if (url.includes('/rest/v1/studio_profiles')) {
            return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
          }
          if (url.includes('/rest/v1/push_subscriptions')) {
            return makeJsonResponse(404, {
              code: '42P01',
              message: 'relation "public.push_subscriptions" does not exist'
            });
          }
          throw new Error(`Unexpected fetch: ${url}`);
        }
      }, delRes);

      assert.equal(delRes._status, 503);
      assert.equal(delRes._body.code, 'PUSH_SCHEMA_MISSING');
    } finally {
      console.error = originalError;
    }
  });
});

test('G-06-1: non-schema HTTP 500 and fetch rejections still return HTTP 502 with generic message', async function () {
  await withEnv(FULL_VAPID_ENV, async function () {
    const originalError = console.error;
    console.error = function () {};

    try {
      const res500 = createMockRes();
      await subscriptionsHandler({
        method: 'GET',
        url: '/api/push/subscriptions',
        headers: { authorization: 'Bearer valid-jwt' },
        _fetchImpl: async function (url) {
          if (url.includes('/auth/v1/user')) {
            return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
          }
          if (url.includes('/rest/v1/studio_profiles')) {
            return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
          }
          return makeJsonResponse(500, { code: 'XX000', message: 'Internal error' });
        }
      }, res500);

      assert.equal(res500._status, 502);
      assert.equal(res500._body.error, 'Unable to reach studio push service. Refresh the page or try again.');

      const resNet = createMockRes();
      await subscriptionsHandler({
        method: 'GET',
        url: '/api/push/subscriptions',
        headers: { authorization: 'Bearer valid-jwt' },
        _fetchImpl: async function (url) {
          if (url.includes('/auth/v1/user')) {
            return makeJsonResponse(200, { id: TEST_USER_ID, user_metadata: { studio_user_id: 'maya' } });
          }
          if (url.includes('/rest/v1/studio_profiles')) {
            return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
          }
          throw new Error('ECONNRESET');
        }
      }, resNet);

      assert.equal(resNet._status, 502);
      assert.equal(resNet._body.error, 'Unable to reach studio push service. Refresh the page or try again.');
    } finally {
      console.error = originalError;
    }
  });
});
