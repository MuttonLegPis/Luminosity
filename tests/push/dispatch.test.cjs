'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const PATHS = require('../_paths.cjs');

const dispatchLib = require('../../api/_lib/push-dispatch');
const dispatchHandler = require('../../api/push/dispatch');

function createMockRes() {
  const headers = {};
  const state = { statusCode: 200, body: null, headers };
  return {
    state,
    setHeader(k, v) { headers[String(k).toLowerCase()] = v; },
    status(code) { state.statusCode = code; return this; },
    json(payload) { state.body = payload; return this; }
  };
}

function mockJsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return body; },
    async text() { return typeof body === 'string' ? body : JSON.stringify(body); }
  };
}

const BASE_ENV = {
  CRON_SECRET: 'test-cron-secret-123',
  VAPID_PUBLIC_KEY: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
  VAPID_PRIVATE_KEY: 'UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls',
  VAPID_SUBJECT: 'mailto:studio@example.com',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-key-test'
};

test('getLocalDateInTimeZone computes date per IANA timezone and falls back to UTC', () => {
  const instant = new Date('2026-12-24T22:30:00.000Z');
  assert.equal(dispatchLib.getLocalDateInTimeZone(instant, 'UTC'), '2026-12-24');
  assert.equal(dispatchLib.getLocalDateInTimeZone(instant, 'Asia/Kolkata'), '2026-12-25');
  assert.equal(dispatchLib.getLocalDateInTimeZone(instant, 'America/New_York'), '2026-12-24');
  assert.equal(dispatchLib.getLocalDateInTimeZone(instant, 'Invalid/Zone'), '2026-12-24');
  assert.equal(dispatchLib.getLocalDateInTimeZone(instant, null), '2026-12-24');
});

test('evaluateShootReminders matches tracker-state.js parity (DISP-01)', () => {
  const today = '2026-12-24';
  const projects = [
    { id: 'p_completed', title: 'Done', startDate: '2026-12-24', endDate: '2026-12-24', status: 'completed' },
    { id: 'p_undated', title: 'No Date', status: 'upcoming' },
    { id: 'p_start_future', title: 'Future Shoot', startDate: '2026-12-26', endDate: '2026-12-30', status: 'upcoming' },
    { id: 'p_start_past_end_soon', title: 'Mid Shoot', startDate: '2026-12-20', endDate: '2026-12-25', status: 'ongoing' },
    { id: 'p_overdue', title: 'Late Delivery', startDate: '2026-12-10', endDate: '2026-12-22', status: 'ongoing' },
    { id: 'p_too_far', title: 'Far Away', startDate: '2027-01-10', status: 'upcoming' },
    { id: 'p_dismissed', title: 'Acked', startDate: '2026-12-25', status: 'upcoming' },
    { id: 'p_rescheduled', title: 'Moved', startDate: '2026-12-26', status: 'upcoming' }
  ];
  const prefs = {
    leadDays: 3,
    dismissed: {
      p_dismissed: '2026-12-25',
      p_rescheduled: '2026-12-24'
    }
  };

  const alerts = dispatchLib.evaluateShootReminders(projects, prefs, today);
  const byId = Object.fromEntries(alerts.map(a => [a.projectId, a]));

  assert.equal(byId.p_completed, undefined);
  assert.equal(byId.p_undated, undefined);
  assert.equal(byId.p_too_far, undefined);
  assert.equal(byId.p_dismissed, undefined);

  assert.equal(byId.p_start_future.targetDate, '2026-12-26');
  assert.equal(byId.p_start_future.statusText, 'In 2d');

  assert.equal(byId.p_start_past_end_soon.targetDate, '2026-12-25');
  assert.equal(byId.p_start_past_end_soon.statusText, 'In 1d');

  assert.equal(byId.p_overdue.targetDate, '2026-12-22');
  assert.equal(byId.p_overdue.kind, 'overdue');
  assert.equal(byId.p_overdue.statusText, 'Overdue by 2d');

  assert.equal(byId.p_rescheduled.targetDate, '2026-12-26');

  const lead1 = dispatchLib.evaluateShootReminders(projects, { leadDays: 1, dismissed: {} }, today);
  assert.equal(lead1.some(a => a.projectId === 'p_start_future'), false);
  assert.equal(lead1.some(a => a.projectId === 'p_start_past_end_soon'), true);
});

test('evaluatePaymentAlerts includes completed-but-unpaid and excludes paid/undated/future (DISP-02)', () => {
  const today = '2026-12-24';
  const projects = [
    { id: 'pay_completed_unpaid', title: 'Wedding', endDate: '2026-12-20', status: 'completed', payment: 50000, paymentRecords: [{ amount: 20000 }] },
    { id: 'pay_due_today_start_fallback', title: 'Portrait', startDate: '2026-12-24', endDate: '', status: 'ongoing', payment: 10000, paymentRecords: [] },
    { id: 'pay_fully_paid', title: 'Brand Film', endDate: '2026-12-10', status: 'completed', payment: 30000, paymentRecords: [{ amount: 15000 }, { amount: 15000 }] },
    { id: 'pay_undated', title: 'Open Retainer', status: 'pending', payment: 25000, paymentRecords: [] },
    { id: 'pay_future', title: 'Upcoming Job', endDate: '2026-12-30', status: 'upcoming', payment: 40000, paymentRecords: [] }
  ];

  const alerts = dispatchLib.evaluatePaymentAlerts(projects, today);
  const byId = Object.fromEntries(alerts.map(a => [a.projectId, a]));

  assert.deepEqual(Object.keys(byId).sort(), ['pay_completed_unpaid', 'pay_due_today_start_fallback']);
  assert.equal(byId.pay_completed_unpaid.statusText, 'Payment overdue');
  assert.equal(byId.pay_due_today_start_fallback.statusText, 'Payment due today');
});

test('buildAlertPayload is privacy-safe, deterministic tag, and deep-links to /luminosity/tracker?project=<id>', () => {
  const built = dispatchLib.buildAlertPayload('payment', {
    projectId: 'prj_abc123',
    title: 'Autumn Campaign',
    statusText: 'Payment overdue'
  });

  assert.equal(built.payload.title, 'Payment Due');
  assert.equal(built.payload.body, 'Autumn Campaign — Payment overdue');
  assert.equal(built.payload.tag, 'luminosity-payment-prj_abc123');
  assert.equal(built.payload.renotify, false);
  assert.equal(built.payload.icon, '/luminosity/images/icons/icon-192.png');
  assert.equal(built.payload.badge, '/luminosity/images/icons/badge-72.png');
  assert.equal(built.payload.data.url, '/luminosity/tracker?project=prj_abc123');
  assert.equal(built.payload.data.projectId, 'prj_abc123');
  assert.ok(built.byteLength <= 3850);
  assert.equal(built.serialized.includes('₹'), false);
});

test('api/push/dispatch enforces method, CRON_SECRET, and VAPID config', async () => {
  const res405 = createMockRes();
  await dispatchHandler({ method: 'DELETE', _env: BASE_ENV }, res405);
  assert.equal(res405.state.statusCode, 405);

  const res500 = createMockRes();
  await dispatchHandler({ method: 'GET', headers: { authorization: 'Bearer x' }, _env: { ...BASE_ENV, CRON_SECRET: '' } }, res500);
  assert.equal(res500.state.statusCode, 500);

  const res401 = createMockRes();
  await dispatchHandler({ method: 'GET', headers: { authorization: 'Bearer wrong' }, _env: BASE_ENV }, res401);
  assert.equal(res401.state.statusCode, 401);

  const res503 = createMockRes();
  await dispatchHandler({
    method: 'GET',
    headers: { authorization: 'Bearer test-cron-secret-123' },
    _env: { ...BASE_ENV, VAPID_PRIVATE_KEY: '' }
  }, res503);
  assert.equal(res503.state.statusCode, 503);
});

test('api/push/dispatch respects is_active, push:prefs opt-out, duplicates, transient release, and user isolation', async () => {
  const claimedKeys = new Set();
  const deletedClaims = [];
  const sentPayloads = [];

  const mockFetch = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    if (url.includes('/rest/v1/push_subscriptions?select=user_id')) {
      return mockJsonResponse(200, [
        { user_id: 'u_disabled' },
        { user_id: 'u_error' },
        { user_id: 'u_active' },
        { user_id: 'u_active' }
      ]);
    }
    if (url.includes('/rest/v1/studio_profiles?user_id=eq.u_disabled')) {
      return mockJsonResponse(200, [{ is_active: false }]);
    }
    if (url.includes('/rest/v1/studio_profiles?user_id=eq.u_error')) {
      return mockJsonResponse(200, [{ is_active: true }]);
    }
    if (url.includes('/rest/v1/studio_profiles?user_id=eq.u_active')) {
      return mockJsonResponse(200, [{ is_active: true }]);
    }
    if (url.includes('/rest/v1/studio_kv?user_id=eq.u_error')) {
      return mockJsonResponse(500, { message: 'boom' });
    }
    if (url.includes('/rest/v1/studio_kv?user_id=eq.u_active')) {
      return mockJsonResponse(200, [
        { key: 'push:prefs', value: JSON.stringify({ shoot: false, payment: true, timezone: 'Asia/Kolkata' }) },
        { key: 'reminders:prefs', value: JSON.stringify({ leadDays: 3, dismissed: {} }) }
      ]);
    }
    if (url.includes('/rest/v1/projects?user_id=eq.u_active')) {
      return mockJsonResponse(200, [
        { id: 'prj_dup', title: 'Already Sent', end_date: '2026-12-20', status: 'pending', payment: 1000, payment_records: [] },
        { id: 'prj_new', title: 'Fresh Due', end_date: '2026-12-22', status: 'pending', payment: 2000, payment_records: [] },
        { id: 'prj_shoot_only', title: 'Shoot Off', start_date: '2026-12-25', status: 'upcoming', payment: 0, payment_records: [] }
      ]);
    }
    if (url.includes('/rest/v1/push_dispatch_log') && method === 'POST') {
      const body = JSON.parse(init.body);
      const key = `${body.user_id}|${body.project_id}|${body.alert_type}|${body.local_date}`;
      if (body.project_id === 'prj_dup' || claimedKeys.has(key)) {
        return mockJsonResponse(409, { code: '23505' });
      }
      claimedKeys.add(key);
      return mockJsonResponse(201, null);
    }
    if (url.includes('/rest/v1/push_dispatch_log?') && method === 'DELETE') {
      deletedClaims.push(url);
      return mockJsonResponse(200, null);
    }
    if (url.includes('/rest/v1/rpc/prune_stale_auth_lockouts') && method === 'POST') {
      return mockJsonResponse(200, 3);
    }
    if (url.includes('/rest/v1/push_subscriptions?user_id=eq.u_active')) {
      return mockJsonResponse(200, [
        {
          user_id: 'u_active',
          endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
          p256dh: 'BOr123456789012345678901234567890',
          auth: 'authKey12345678'
        }
      ]);
    }
    return mockJsonResponse(404, {});
  };

  let failNext = true;
  const mockWebPush = {
    async sendNotification(sub, payload) {
      sentPayloads.push(JSON.parse(payload));
      if (failNext) {
        failNext = false;
        const err = new Error('transient');
        err.statusCode = 500;
        throw err;
      }
      return { statusCode: 201 };
    }
  };

  const res1 = createMockRes();
  await dispatchHandler({
    method: 'GET',
    headers: { authorization: 'Bearer test-cron-secret-123' },
    _env: BASE_ENV,
    _fetchImpl: mockFetch,
    _webPushClient: mockWebPush,
    _now: '2026-12-24T22:30:00.000Z'
  }, res1);

  assert.equal(res1.state.statusCode, 200);
  assert.equal(res1.state.body.usersSkipped, 1);
  assert.equal(res1.state.body.errors, 1);
  assert.equal(res1.state.body.usersProcessed, 1);
  assert.equal(res1.state.body.duplicates, 1);
  assert.equal(res1.state.body.claimed, 1);
  assert.equal(res1.state.body.failed, 1);
  assert.equal(res1.state.body.pruned, 0);
  assert.equal(res1.state.body.lockoutsPruned, 3);
  assert.equal(deletedClaims.length, 1);
  assert.equal(deletedClaims[0].includes('local_date=eq.2026-12-25'), true);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].data.projectId, 'prj_new');
});

test('database/schema.sql defines push_dispatch_log with composite PK and RLS', () => {
  const sql = fs.readFileSync(PATHS.SCHEMA_SQL, 'utf8');
  assert.match(sql, /create table if not exists public\.push_dispatch_log/i);
  assert.match(sql, /primary key \(user_id, project_id, alert_type, local_date\)/i);
  assert.match(sql, /alter table public\.push_dispatch_log enable row level security/i);
  assert.match(sql, /revoke all on table public\.push_dispatch_log from anon, public, authenticated/i);
});
