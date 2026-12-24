'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const prefsHandler = require('../api/push/preferences');
const TRACKER_STATE_JS = fs.readFileSync(path.resolve(__dirname, '../assets/js/tracker-state.js'), 'utf8');

const TEST_USER_A = '11111111-2222-4333-8444-555555555555';
const TEST_USER_B = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const BASE_ENV = {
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

function createKvFetch(userId, initialRows, options) {
  const opts = options || {};
  const store = new Map();
  const calls = [];

  for (const row of initialRows || []) {
    store.set(`${row.user_id}::${row.key}`, Object.assign({}, row));
  }

  return {
    store: store,
    calls: calls,
    fetchImpl: async function (url, fetchOpts) {
      const method = (fetchOpts && fetchOpts.method) || 'GET';
      calls.push({ url: url, method: method, headers: (fetchOpts && fetchOpts.headers) || {}, body: fetchOpts && fetchOpts.body });

      if (url.includes('/auth/v1/user')) {
        return makeJsonResponse(200, { id: userId, user_metadata: { studio_user_id: 'maya' } });
      }
      if (url.includes('/rest/v1/studio_profiles')) {
        return makeJsonResponse(200, [{ studio_user_id: 'maya', is_active: opts.isActive !== false }]);
      }
      if (url.includes('/rest/v1/studio_kv')) {
        if (method === 'GET') {
          const parsed = new URL(url);
          const uidFilter = parsed.searchParams.get('user_id');
          const keyFilter = parsed.searchParams.get('key');
          const uid = uidFilter ? uidFilter.replace(/^eq\./, '') : '';
          const key = keyFilter ? keyFilter.replace(/^eq\./, '') : '';
          const row = store.get(`${uid}::${key}`);
          return makeJsonResponse(200, row ? [row] : []);
        }
        if (method === 'POST') {
          const payload = JSON.parse(fetchOpts.body);
          store.set(`${payload.user_id}::${payload.key}`, Object.assign({}, payload));
          return makeJsonResponse(200, [payload]);
        }
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    }
  };
}

test('GET/PUT /api/push/preferences returns 405 for unsupported methods', async function () {
  for (const method of ['POST', 'DELETE', 'PATCH']) {
    const res = createMockRes();
    await prefsHandler({
      method: method,
      headers: { authorization: 'Bearer valid-jwt' },
      _env: BASE_ENV
    }, res);
    assert.equal(res._status, 405, `Expected 405 for ${method}`);
    assert.equal(res._headers['cache-control'], 'no-store');
  }
});

test('GET/PUT /api/push/preferences returns 401 when unauthenticated and 403 when inactive', async function () {
  const missingRes = createMockRes();
  await prefsHandler({
    method: 'GET',
    headers: {},
    _env: BASE_ENV
  }, missingRes);
  assert.equal(missingRes._status, 401);

  const inactive = createKvFetch(TEST_USER_A, [], { isActive: false });
  const inactiveRes = createMockRes();
  await prefsHandler({
    method: 'PUT',
    headers: { authorization: 'Bearer valid-jwt' },
    body: { shoot: false },
    _env: BASE_ENV,
    _fetchImpl: inactive.fetchImpl
  }, inactiveRes);
  assert.equal(inactiveRes._status, 403);
});

test('GET /api/push/preferences defaults both alerts ON and timezone null when no row exists', async function () {
  assert.equal(prefsHandler.PREFS_KV_KEY, 'push:prefs');
  const stub = createKvFetch(TEST_USER_A, []);
  const res = createMockRes();

  await prefsHandler({
    method: 'GET',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, res);

  assert.equal(res._status, 200);
  assert.deepEqual(res._body, {
    shoot: true,
    payment: true,
    timezone: null
  });

  const kvGet = stub.calls.find(function (c) { return c.url.includes('/rest/v1/studio_kv'); });
  assert.ok(kvGet.url.includes(`user_id=eq.${encodeURIComponent(TEST_USER_A)}`));
  assert.ok(kvGet.url.includes('key=eq.push%3Aprefs'));
});

test('PUT /api/push/preferences merges with stored values, preserves unrelated keys, and ignores client-supplied user_id', async function () {
  const stub = createKvFetch(TEST_USER_A, [
    {
      user_id: TEST_USER_A,
      key: 'push:prefs',
      value: JSON.stringify({
        shoot: true,
        payment: false,
        timezone: 'Asia/Kolkata',
        customField: 'keep-me'
      })
    }
  ]);

  const res = createMockRes();
  await prefsHandler({
    method: 'PUT',
    headers: { authorization: 'Bearer valid-jwt' },
    body: {
      user_id: TEST_USER_B,
      shoot: false
    },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, res);

  assert.equal(res._status, 200);
  assert.equal(res._body.shoot, false);
  assert.equal(res._body.payment, false);
  assert.equal(res._body.timezone, 'Asia/Kolkata');

  const upsert = stub.calls.find(function (c) {
    return c.url.includes('/rest/v1/studio_kv') && c.method === 'POST';
  });
  assert.ok(upsert, 'Expected POST upsert to studio_kv');
  assert.ok(upsert.url.includes('on_conflict=user_id,key'));
  assert.equal(upsert.headers.Prefer, 'resolution=merge-duplicates,return=representation');

  const savedRow = JSON.parse(upsert.body);
  assert.equal(savedRow.user_id, TEST_USER_A);
  assert.equal(savedRow.key, 'push:prefs');
  assert.equal(typeof savedRow.value, 'string');

  const savedValue = JSON.parse(savedRow.value);
  assert.equal(savedValue.shoot, false);
  assert.equal(savedValue.payment, false);
  assert.equal(savedValue.timezone, 'Asia/Kolkata');
  assert.ok(typeof savedValue.updatedAt === 'string' && savedValue.updatedAt.length > 0);
  assert.equal(savedValue.customField, 'keep-me');

  // User B store untouched
  assert.equal(stub.store.has(`${TEST_USER_B}::push:prefs`), false);
});

test('PUT /api/push/preferences validates booleans and IANA timezone strictly with 400', async function () {
  const stub = createKvFetch(TEST_USER_A, []);

  const invalidBodies = [
    { shoot: 'false' },
    { shoot: 0 },
    { payment: 'true' },
    { payment: null },
    { timezone: 'Mars/Olympus_Mons' },
    { timezone: 'Not_A_Timezone/Foo' },
    { timezone: 123 },
    { timezone: {} },
    []
  ];

  for (const body of invalidBodies) {
    const res = createMockRes();
    await prefsHandler({
      method: 'PUT',
      headers: { authorization: 'Bearer valid-jwt' },
      body: body,
      _env: BASE_ENV,
      _fetchImpl: stub.fetchImpl
    }, res);
    assert.equal(res._status, 400, `Expected 400 for body ${JSON.stringify(body)}`);
  }

  // Valid timezone and null clear succeed
  const okTz = createMockRes();
  await prefsHandler({
    method: 'PUT',
    headers: { authorization: 'Bearer valid-jwt' },
    body: { timezone: 'America/New_York', payment: false },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, okTz);
  assert.equal(okTz._status, 200);
  assert.deepEqual(okTz._body, {
    shoot: true,
    payment: false,
    timezone: 'America/New_York'
  });

  const okClear = createMockRes();
  await prefsHandler({
    method: 'PUT',
    headers: { authorization: 'Bearer valid-jwt' },
    body: { timezone: null },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, okClear);
  assert.equal(okClear._status, 200);
  assert.deepEqual(okClear._body, {
    shoot: true,
    payment: false,
    timezone: null
  });
});

test('tracker-state.js saveReminderPrefs() never clobbers push:prefs stored by /api/push/preferences', async function () {
  const stub = createKvFetch(TEST_USER_A, []);

  const windowObj = {
    StudioDB: {
      async storeGet(key) {
        const row = stub.store.get(`${TEST_USER_A}::${key}`);
        return row ? row.value : null;
      },
      async storeSet(key, value) {
        stub.store.set(`${TEST_USER_A}::${key}`, {
          user_id: TEST_USER_A,
          key: key,
          value: value
        });
        return true;
      }
    }
  };
  windowObj.window = windowObj;

  const ctx = vm.createContext({
    window: windowObj,
    document: {
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    },
    localStorage: {
      getItem() { return null; },
      setItem() {},
      removeItem() {}
    },
    sessionStorage: {
      getItem() { return null; },
      setItem() {},
      removeItem() {}
    },
    Object,
    Array,
    String,
    Number,
    Boolean,
    Promise,
    Date,
    Math,
    JSON,
    console: { warn() {}, error() {} }
  });

  vm.runInContext(TRACKER_STATE_JS, ctx, { filename: 'assets/js/tracker-state.js' });
  const TrackerApp = windowObj.TrackerApp;
  assert.equal(TrackerApp.REMINDERS_PREFS_KEY, 'reminders:prefs');
  assert.equal(prefsHandler.PREFS_KV_KEY, 'push:prefs');

  // a. PUT /api/push/preferences with shoot: false, payment: true, timezone: 'Asia/Kolkata'
  const putRes1 = createMockRes();
  await prefsHandler({
    method: 'PUT',
    headers: { authorization: 'Bearer valid-jwt' },
    body: { shoot: false, payment: true, timezone: 'Asia/Kolkata' },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, putRes1);
  assert.equal(putRes1._status, 200);

  // b. Lead-time switch + reminder acknowledgment via TrackerApp.saveReminderPrefs()
  const okSave1 = await TrackerApp.saveReminderPrefs({
    leadDays: 7,
    dismissed: { prj_1: '2026-12-25' }
  });
  assert.equal(okSave1, true);
  assert.deepEqual(
    JSON.parse(stub.store.get(`${TEST_USER_A}::reminders:prefs`).value),
    { leadDays: 7, dismissed: { prj_1: '2026-12-25' } }
  );

  // c. Restore acknowledged reminders + change lead time via TrackerApp.saveReminderPrefs()
  const okSave2 = await TrackerApp.saveReminderPrefs({
    leadDays: 14,
    dismissed: {}
  });
  assert.equal(okSave2, true);
  assert.deepEqual(
    JSON.parse(stub.store.get(`${TEST_USER_A}::reminders:prefs`).value),
    { leadDays: 14, dismissed: {} }
  );

  // d. GET /api/push/preferences must still return original push preferences unchanged
  const getRes1 = createMockRes();
  await prefsHandler({
    method: 'GET',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, getRes1);
  assert.equal(getRes1._status, 200);
  assert.deepEqual(getRes1._body, {
    shoot: false,
    payment: true,
    timezone: 'Asia/Kolkata'
  });

  // e. PUT /api/push/preferences must not clobber tracker reminder prefs either
  const putRes2 = createMockRes();
  await prefsHandler({
    method: 'PUT',
    headers: { authorization: 'Bearer valid-jwt' },
    body: { payment: false },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, putRes2);
  assert.equal(putRes2._status, 200);

  const loadedReminderPrefs = await TrackerApp.loadReminderPrefs();
  assert.deepEqual(JSON.parse(JSON.stringify(loadedReminderPrefs)), { leadDays: 14, dismissed: {} });

  const getRes2 = createMockRes();
  await prefsHandler({
    method: 'GET',
    headers: { authorization: 'Bearer valid-jwt' },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, getRes2);
  assert.equal(getRes2._status, 200);
  assert.deepEqual(getRes2._body, {
    shoot: false,
    payment: false,
    timezone: 'Asia/Kolkata'
  });
});
