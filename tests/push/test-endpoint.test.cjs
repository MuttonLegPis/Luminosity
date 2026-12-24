'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const testPushHandler = require('../../api/push/test');

const TEST_USER_A = '11111111-2222-4333-8444-555555555555';
const TEST_USER_B = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const SAMPLE_P256DH = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const SAMPLE_AUTH = 'tBHItJI5svbpez7KI4CCXg';

const FULL_VAPID_ENV = {
  SUPABASE_URL: 'https://demo-project.supabase.co',
  SUPABASE_ANON_KEY: 'anon-test-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key',
  VAPID_PUBLIC_KEY: 'BPublicKeyExample1234567890_abcdefghijklmnopqrstuvwxyz',
  VAPID_PRIVATE_KEY: 'SuperSecretPrivateKey_DoNotLeak_99999',
  VAPID_SUBJECT: 'mailto:studio@example.com'
};

const UNCONFIGURED_VAPID_ENV = {
  SUPABASE_URL: 'https://demo-project.supabase.co',
  SUPABASE_ANON_KEY: 'anon-test-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key'
};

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

function createAuthAndSubsFetch(userId, subscriptions, options) {
  const opts = options || {};
  const queriedUrls = [];

  return {
    queriedUrls: queriedUrls,
    fetchImpl: async function (url, fetchOpts) {
      queriedUrls.push({ url: url, method: (fetchOpts && fetchOpts.method) || 'GET' });
      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: userId, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: opts.isActive !== false }]);
      }
      if (url.includes('/rest/v1/push_subscriptions')) {
        if (fetchOpts && fetchOpts.method === 'DELETE') {
          return makeJsonResponse(204, null);
        }
        return makeJsonResponse(200, subscriptions);
      }
      throw new Error(`Unexpected fetch (must not read prefs or dedupe): ${url}`);
    }
  };
}

test('POST /api/push/test returns 405 for non-POST methods', async function () {
  testPushHandler._resetCooldowns();
  for (const method of ['GET', 'PUT', 'DELETE', 'PATCH']) {
    const res = createMockRes();
    await testPushHandler({
      method: method,
      headers: { authorization: 'Bearer valid-jwt' },
      _env: FULL_VAPID_ENV
    }, res);
    assert.equal(res._status, 405, `Expected 405 for ${method}`);
    assert.equal(res._headers['cache-control'], 'no-store');
  }
});

test('POST /api/push/test returns 503 when VAPID is unconfigured', async function () {
  testPushHandler._resetCooldowns();
  const res = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: UNCONFIGURED_VAPID_ENV
  }, res);

  assert.equal(res._status, 503);
  assert.equal(res._body.configured, false);
  assert.ok(typeof res._body.error === 'string' && res._body.error.length > 0);
});

test('POST /api/push/test returns 401 when unauthenticated and 403 when inactive', async function () {
  testPushHandler._resetCooldowns();

  const missingRes = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: {},
    _env: FULL_VAPID_ENV
  }, missingRes);
  assert.equal(missingRes._status, 401);

  const inactive = createAuthAndSubsFetch(TEST_USER_A, [], { isActive: false });
  const inactiveRes = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: inactive.fetchImpl
  }, inactiveRes);
  assert.equal(inactiveRes._status, 403);
});

test('POST /api/push/test returns 404 with sent 0 when user has zero subscriptions', async function () {
  testPushHandler._resetCooldowns();
  const stub = createAuthAndSubsFetch(TEST_USER_A, []);
  let sendCalled = false;

  const res = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: stub.fetchImpl,
    _now: 100000,
    _webPushClient: {
      async sendNotification() {
        sendCalled = true;
      }
    }
  }, res);

  assert.equal(sendCalled, false);
  assert.equal(res._status, 404);
  assert.equal(res._body.sent, 0);
  assert.equal(res._body.total, 0);
  assert.ok(res._body.error.toLowerCase().includes('no push notification devices'));
});

test('POST /api/push/test sends privacy-safe test push without reading prefs and returns accurate counts', async function () {
  testPushHandler._resetCooldowns();
  const subs = [
    { user_id: TEST_USER_A, endpoint: 'https://fcm.googleapis.com/fcm/send/dev-1', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
    { user_id: TEST_USER_A, endpoint: 'https://fcm.googleapis.com/fcm/send/dev-2', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
    { user_id: TEST_USER_A, endpoint: 'https://fcm.googleapis.com/fcm/send/dev-3', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
  ];
  const stub = createAuthAndSubsFetch(TEST_USER_A, subs);
  const deliveredPayloads = [];

  const res = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: stub.fetchImpl,
    _now: 200000,
    _webPushClient: {
      async sendNotification(sub, body) {
        deliveredPayloads.push(JSON.parse(body));
        if (sub.endpoint.endsWith('/dev-1')) return { statusCode: 201 };
        if (sub.endpoint.endsWith('/dev-2')) {
          const err = new Error('Gone');
          err.statusCode = 410;
          throw err;
        }
        const err = new Error('Server error');
        err.statusCode = 500;
        throw err;
      }
    }
  }, res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    sent: 1,
    total: 3,
    failed: 1,
    pruned: 1
  });

  // Never queried studio_kv / prefs
  assert.equal(
    stub.queriedUrls.some(function (c) { return c.url.includes('studio_kv'); }),
    false
  );

  // Payload check
  assert.equal(deliveredPayloads.length, 3);
  const sample = deliveredPayloads[0];
  assert.equal(sample.title, 'Test Notification');
  assert.equal(sample.body, 'Luminosity notifications are working');
  assert.equal(sample.data.alertType, 'test');
  assert.equal(sample.data.url, '/luminosity/tracker');
});

test('POST /api/push/test never reports 200 when all deliveries fail (sent === 0)', async function () {
  testPushHandler._resetCooldowns();
  const subs = [
    { user_id: TEST_USER_A, endpoint: 'https://fcm.googleapis.com/fcm/send/dev-1', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
  ];
  const stub = createAuthAndSubsFetch(TEST_USER_A, subs);

  const res = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: stub.fetchImpl,
    _now: 300000,
    _webPushClient: {
      async sendNotification() {
        const err = new Error('Bad Gateway');
        err.statusCode = 502;
        throw err;
      }
    }
  }, res);

  assert.equal(res._status, 502);
  assert.equal(res._body.sent, 0);
  assert.equal(res._body.total, 1);
  assert.equal(res._body.failed, 1);
  assert.ok(typeof res._body.error === 'string' && res._body.error.length > 0);
});

test('POST /api/push/test enforces 5s per-user cooldown with 429 and Retry-After', async function () {
  testPushHandler._resetCooldowns();
  const subs = [
    { user_id: TEST_USER_A, endpoint: 'https://fcm.googleapis.com/fcm/send/dev-1', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
  ];
  const webPushStub = {
    async sendNotification() {
      return { statusCode: 201 };
    }
  };

  // First call succeeds
  const res1 = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: createAuthAndSubsFetch(TEST_USER_A, subs).fetchImpl,
    _now: 500000,
    _webPushClient: webPushStub
  }, res1);
  assert.equal(res1._status, 200);

  // Second call 2s later for same user -> 429
  const res2 = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: createAuthAndSubsFetch(TEST_USER_A, subs).fetchImpl,
    _now: 502000,
    _webPushClient: webPushStub
  }, res2);
  assert.equal(res2._status, 429);
  assert.equal(res2._headers['retry-after'], '3');

  // Different user is NOT blocked by User A's cooldown
  const resOther = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt-b' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: createAuthAndSubsFetch(TEST_USER_B, [
      { user_id: TEST_USER_B, endpoint: 'https://fcm.googleapis.com/fcm/send/dev-b', p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH }
    ]).fetchImpl,
    _now: 502000,
    _webPushClient: webPushStub
  }, resOther);
  assert.equal(resOther._status, 200);

  // After 5s cooldown expires, User A succeeds again
  const res3 = createMockRes();
  await testPushHandler({
    method: 'POST',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: FULL_VAPID_ENV,
    _fetchImpl: createAuthAndSubsFetch(TEST_USER_A, subs).fetchImpl,
    _now: 505000,
    _webPushClient: webPushStub
  }, res3);
  assert.equal(res3._status, 200);
});

test('G-06-1: POST /api/push/test returns HTTP 503 PUSH_SCHEMA_MISSING on PGRST205 and HTTP 502 on generic 500', async function () {
  testPushHandler._resetCooldowns();
  const originalError = console.error;
  console.error = function () {};

  try {
    const resMissing = createMockRes();
    await testPushHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      _env: FULL_VAPID_ENV,
      _now: 600000,
      _fetchImpl: async function (url) {
        if (url.includes('/auth/v1/user')) {
          return makeJsonResponse(200, { id: TEST_USER_A, user_metadata: { studio_user_id: 'maya' } });
        }
        if (url.includes('/rest/v1/studio_profiles')) {
          return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
        }
        return makeJsonResponse(404, {
          code: 'PGRST205',
          message: "Could not find the table 'public.push_subscriptions' in the schema cache"
        });
      }
    }, resMissing);

    assert.equal(resMissing._status, 503);
    assert.equal(resMissing._body.code, 'PUSH_SCHEMA_MISSING');
    assert.ok(resMissing._body.error.includes('push_subscriptions'));
    assert.ok(resMissing._body.error.includes('database/schema.sql'));

    const res500 = createMockRes();
    await testPushHandler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt-b' },
      _env: FULL_VAPID_ENV,
      _now: 600000,
      _fetchImpl: async function (url) {
        if (url.includes('/auth/v1/user')) {
          return makeJsonResponse(200, { id: TEST_USER_B, user_metadata: { studio_user_id: 'maya' } });
        }
        if (url.includes('/rest/v1/studio_profiles')) {
          return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: true }]);
        }
        return makeJsonResponse(500, { code: 'XX000', message: 'Internal error' });
      }
    }, res500);

    assert.equal(res500._status, 502);
    assert.equal(res500._body.error, 'Unable to reach studio push service. Refresh the page or try again.');
  } finally {
    console.error = originalError;
  }
});
