'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const AUTH_JS = fs.readFileSync(path.join(ROOT, 'assets/js/auth.js'), 'utf8');
const PUSH_JS = fs.readFileSync(path.join(ROOT, 'assets/js/push.js'), 'utf8');
const TRAY_STATE_JS = fs.readFileSync(path.join(ROOT, 'assets/js/push-tray-state.js'), 'utf8');
const REMINDERS_JS = fs.readFileSync(path.join(ROOT, 'assets/js/tracker-reminders.js'), 'utf8');
const TRACKER_HTML = fs.readFileSync(path.join(ROOT, 'tracker.html'), 'utf8');
const VERCEL_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

function storage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); }
  };
}

function session() {
  return JSON.stringify({
    access_token: 'tok-A',
    refresh_token: 'r',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: { id: 'user-A', studioUserId: 'studio_a', displayName: 'A' }
  });
}

function makeEnv(fetchHandler) {
  const calls = [];
  const fetchMock = async (url, init) => {
    const call = {
      url: String(url),
      method: (init && init.method) || 'GET',
      headers: (init && init.headers) || {},
      body: init && init.body ? String(init.body) : ''
    };
    calls.push(call);
    return fetchHandler(call);
  };
  const win = {
    localStorage: storage(),
    sessionStorage: storage({ 'luminosity:auth_session': session() }),
    navigator: { userAgent: 'Mozilla/5.0 Chrome/125', platform: 'Linux', maxTouchPoints: 0 },
    CustomEvent: function (t, i) { this.type = t; this.detail = i && i.detail; },
    AbortController,
    location: { replace() {} },
    matchMedia() { return { matches: false }; },
    addEventListener() {},
    dispatchEvent() { return true; },
    fetch: fetchMock,
    setTimeout,
    clearTimeout,
    console: { warn() {}, error() {} }
  };
  win.window = win;
  const ctx = vm.createContext(Object.assign({}, win, {
    window: win, self: win, globalThis: win, URL, Uint8Array, Promise, Date, Number,
    String, Boolean, Object, Array, Error, Intl, JSON, Math, encodeURIComponent,
    decodeURIComponent, setTimeout, clearTimeout, AbortController, fetch: fetchMock
  }));
  vm.runInContext(AUTH_JS, ctx, { filename: 'auth.js' });
  vm.runInContext(PUSH_JS, ctx, { filename: 'push.js' });
  return { push: win.LuminosityPush, calls };
}

const ok = (body) => ({ ok: true, status: 200, async json() { return body; } });
const bad = (status, body) => ({ ok: false, status, async json() { return body; } });

test('sendTest POSTs with bearer token and resolves sent/total', async () => {
  const env = makeEnv(() => ok({ sent: 2, total: 2 }));
  const r = await env.push.sendTest();
  assert.equal(env.calls[0].url, '/api/push/test');
  assert.equal(env.calls[0].method, 'POST');
  assert.equal(env.calls[0].headers.Authorization, 'Bearer tok-A');
  assert.deepEqual({ ok: r.ok, sent: r.sent, total: r.total }, { ok: true, sent: 2, total: 2 });
});

test('sendTest concurrent calls share one request; cooldown blocks the next', async () => {
  const env = makeEnv(() => ok({ sent: 1, total: 1 }));
  const [a, b] = await Promise.all([env.push.sendTest(), env.push.sendTest()]);
  assert.equal(env.calls.length, 1);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  const c = await env.push.sendTest();
  assert.equal(c.ok, false);
  assert.equal(env.calls.length, 1);
});

test('sendTest surfaces server error text verbatim', async () => {
  const env = makeEnv(() => bad(409, { error: 'No active device subscriptions.' }));
  const r = await env.push.sendTest();
  assert.equal(r.ok, false);
  assert.equal(r.error, 'No active device subscriptions.');
});

test('getPreferences returns server values and defaults ON on failure', async () => {
  const env = makeEnv(() => ok({ shoot: false, payment: true, timezone: 'Asia/Kolkata' }));
  const p = await env.push.getPreferences();
  assert.deepEqual({ ...p }, { shoot: false, payment: true, timezone: 'Asia/Kolkata' });
  const env2 = makeEnv(() => bad(502, { error: 'x' }));
  const d = await env2.push.getPreferences();
  assert.deepEqual({ ...d }, { shoot: true, payment: true, timezone: null });
});

test('savePreferences PUTs only changed fields and reports failure', async () => {
  const env = makeEnv(() => ok({ shoot: false, payment: true, timezone: null }));
  const r = await env.push.savePreferences({ shoot: false });
  assert.equal(r.ok, true);
  assert.equal(env.calls[0].method, 'PUT');
  assert.deepEqual(JSON.parse(env.calls[0].body), { shoot: false });
  const env2 = makeEnv(() => bad(400, { error: 'shoot must be a boolean.' }));
  const f = await env2.push.savePreferences({ shoot: false });
  assert.equal(f.ok, false);
  assert.equal(f.error, 'shoot must be a boolean.');
});

test('syncTimezone PUTs detected tz only when it differs, once per load', async () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const env = makeEnv((c) => ok({ shoot: true, payment: true, timezone: c.method === 'GET' ? 'Other/Zone' : tz }));
  await env.push.syncTimezone();
  const puts = env.calls.filter((c) => c.method === 'PUT');
  assert.equal(puts.length, 1);
  assert.deepEqual(JSON.parse(puts[0].body), { timezone: tz });
  await env.push.syncTimezone();
  assert.equal(env.calls.length, 2);
  const same = makeEnv(() => ok({ shoot: true, payment: true, timezone: tz }));
  await same.push.syncTimezone();
  assert.equal(same.calls.filter((c) => c.method === 'PUT').length, 0);
});

function createEl(id) {
  const attrs = new Map();
  const listeners = new Map();
  const classes = new Set();
  return {
    id,
    hidden: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    dataset: {},
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c);
          return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return Boolean(force);
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, evt) {
      for (const fn of (listeners.get(type) || [])) fn(evt || { type });
    }
  };
}

function makeTrayHarness(options) {
  const opts = options || {};
  const els = {};
  for (const id of [
    'deviceNotificationsSection', 'pushMasterToggle', 'pushToggleSpinner',
    'pushStatusText', 'pushActionHint', 'pushErrorRow', 'pushErrorText',
    'pushRetryBtn', 'pushEnabledOptions', 'pushPrefShoot', 'pushPrefPayment',
    'pushPrefError', 'pushSendTestBtn', 'pushTestSpinner', 'pushTestResult',
    'remindersPushDot', 'remindersBtn', 'remindersBadge', 'remindersTray', 'remindersList'
  ]) {
    els[id] = createEl(id);
  }
  els.pushEnabledOptions.hidden = true;
  els.pushTestSpinner.hidden = true;
  els.pushTestResult.hidden = true;
  els.pushPrefError.hidden = true;
  els.remindersTray.hidden = true;

  let pushState = Object.assign({
    status: 'enabled',
    supported: true,
    permission: 'granted',
    pushConfigured: true,
    subscribed: true,
    serverSynced: true,
    error: '',
    iosNeedsInstall: false
  }, opts.initialPushState || {});

  const calls = { sendTest: 0, getPreferences: 0, savePreferences: [], syncTimezone: 0, subscribe: 0 };

  const win = {
    addEventListener() {},
    LuminosityPush: {
      getState() { return Object.assign({}, pushState); },
      async subscribe() {
        calls.subscribe += 1;
        pushState = Object.assign({}, pushState, { status: 'enabled', permission: 'granted', subscribed: true, serverSynced: true, error: '' });
        return { ok: true, state: Object.assign({}, pushState) };
      },
      async unsubscribe() {
        pushState = Object.assign({}, pushState, { status: 'granted-not-enabled', subscribed: false, serverSynced: false });
        return { ok: true, state: Object.assign({}, pushState) };
      },
      async reconcile() { return Object.assign({}, pushState); },
      async sendTest() {
        calls.sendTest += 1;
        if (typeof opts.onSendTest === 'function') return await opts.onSendTest();
        return { ok: true, sent: 2, total: 2, error: '' };
      },
      async getPreferences() {
        calls.getPreferences += 1;
        if (typeof opts.onGetPreferences === 'function') return await opts.onGetPreferences();
        return { shoot: true, payment: true, timezone: 'Asia/Kolkata' };
      },
      async savePreferences(patch) {
        calls.savePreferences.push(Object.assign({}, patch));
        if (typeof opts.onSavePreferences === 'function') return await opts.onSavePreferences(patch);
        return { ok: true, prefs: Object.assign({ shoot: true, payment: true, timezone: null }, patch) };
      },
      async syncTimezone() {
        calls.syncTimezone += 1;
        return { ok: true };
      }
    },
    TrackerApp: {
      $$: () => [],
      dom: {
        remindersBtn: els.remindersBtn,
        remindersBadge: els.remindersBadge,
        remindersTray: els.remindersTray,
        remindersList: els.remindersList
      },
      state: { projects: [], reminderPrefs: { leadDays: 3, dismissed: {} }, isRemindersTrayOpen: false },
      STATUS: { upcoming: { color: '#ccc', label: 'Upcoming' } },
      ICONS: { bell: '' },
      VALID_REMINDER_LEAD_DAYS: [1, 3, 7, 14],
      escapeHTML: s => String(s || ''),
      fmtDateSingle: s => String(s || ''),
      getLocalTodayISO: () => '2026-12-24',
      classifyProjectReminders: () => ({ activeCount: 0, overdueCount: 0, dismissedCount: 0, leadDays: 3, overdue: [], upcoming: [] }),
      saveReminderPrefs: async () => true,
      showToast: () => {}
    }
  };
  win.window = win;
  const doc = {
    getElementById(id) { return els[id] || null; },
    body: { classList: { toggle() {}, remove() {} } }
  };
  const ctx = vm.createContext({
    window: win, document: doc, Object, Array, String, Number, Boolean, Promise, Date,
    console: { warn() {}, error() {} }
  });
  vm.runInContext(TRAY_STATE_JS, ctx, { filename: 'push-tray-state.js' });
  vm.runInContext(REMINDERS_JS, ctx, { filename: 'tracker-reminders.js' });
  return { win, els, calls, setPushState(next) { pushState = Object.assign({}, next); } };
}

test('tray Send Test button shows spinner while in flight, then renders device count or verbatim error via textContent', async () => {
  let resolveSend;
  const h = makeTrayHarness({
    onSendTest: () => new Promise((resolve) => { resolveSend = resolve; })
  });
  assert.equal(h.els.pushEnabledOptions.hidden, false);

  const p = h.win.TrackerApp.reminders.handlePushSendTestClick();
  assert.equal(h.els.pushSendTestBtn.disabled, true);
  assert.equal(h.els.pushTestSpinner.hidden, false);

  resolveSend({ ok: true, sent: 2, total: 2, error: '' });
  await p;
  assert.equal(h.els.pushSendTestBtn.disabled, false);
  assert.equal(h.els.pushTestSpinner.hidden, true);
  assert.equal(h.els.pushTestResult.textContent, 'Sent to 2 devices');
  assert.equal(h.els.pushTestResult.hidden, false);
  assert.equal(h.els.pushTestResult.classList.contains('is-error'), false);

  const hErr = makeTrayHarness({
    onSendTest: async () => ({ ok: false, sent: 0, total: 0, error: '<img onerror=1> No devices' })
  });
  await hErr.win.TrackerApp.reminders.handlePushSendTestClick();
  assert.equal(hErr.els.pushTestResult.textContent, '<img onerror=1> No devices');
  assert.equal(hErr.els.pushTestResult.innerHTML, '');
  assert.equal(hErr.els.pushTestResult.classList.contains('is-error'), true);
});

test('tray per-type toggles optimistically flip, persist only changed key, and revert with inline error on failure', async () => {
  const h = makeTrayHarness({
    onSavePreferences: async () => ({ ok: false, error: 'Preferences unavailable.' })
  });

  await h.win.TrackerApp.reminders.handlePrefToggle('shoot');
  assert.equal(h.calls.savePreferences.length, 1);
  assert.deepEqual(h.calls.savePreferences[0], { shoot: false });
  assert.equal(h.els.pushPrefShoot.getAttribute('aria-checked'), 'true');
  assert.equal(h.els.pushPrefError.textContent, 'Preferences unavailable.');
  assert.equal(h.els.pushPrefError.hidden, false);

  const hOk = makeTrayHarness();
  await hOk.win.TrackerApp.reminders.handlePrefToggle('payment');
  assert.deepEqual(hOk.calls.savePreferences[0], { payment: false });
  assert.equal(hOk.els.pushPrefPayment.getAttribute('aria-checked'), 'false');
  assert.equal(hOk.els.pushPrefError.hidden, true);
});

test('tray open loads preferences and syncs timezone; enabling master toggle loads preferences; options hidden when OFF', async () => {
  const h = makeTrayHarness({
    initialPushState: { status: 'default', supported: true, permission: 'default', subscribed: false, serverSynced: false },
    onGetPreferences: async () => ({ shoot: false, payment: true, timezone: 'UTC' })
  });
  assert.equal(h.els.pushEnabledOptions.hidden, true);

  h.win.TrackerApp.reminders.toggleRemindersTray(true);
  await new Promise(r => setTimeout(r, 15));
  assert.equal(h.calls.getPreferences, 1);
  assert.equal(h.calls.syncTimezone, 1);
  assert.equal(h.els.pushPrefShoot.getAttribute('aria-checked'), 'false');
  assert.equal(h.els.pushPrefPayment.getAttribute('aria-checked'), 'true');

  await h.win.TrackerApp.reminders.handlePushToggleClick();
  await new Promise(r => setTimeout(r, 15));
  assert.equal(h.calls.subscribe, 1);
  assert.equal(h.calls.getPreferences, 2);
  assert.equal(h.els.pushEnabledOptions.hidden, false);
});

test('tracker.html static wiring: toggles and Send Test inside tray, hidden by default, and CSP permits same-origin fetch', () => {
  const tray = TRACKER_HTML.slice(TRACKER_HTML.indexOf('id="remindersTray"'));
  assert.ok(tray.includes('id="pushEnabledOptions" hidden'));
  for (const id of ['pushPrefShoot', 'pushPrefPayment', 'pushSendTestBtn']) {
    assert.ok(tray.includes('id="' + id + '"'), id);
  }
  assert.ok(tray.includes('Shoot &amp; Delivery'));
  assert.ok(tray.includes('Payment / Invoice Due'));

  const rootHeaders = (VERCEL_JSON.headers || []).find((h) => h.source === '/(.*)');
  const cspHeader = rootHeaders && (rootHeaders.headers || []).find((h) => h.key === 'Content-Security-Policy');
  assert.ok(cspHeader && cspHeader.value.includes("connect-src 'self'"), 'CSP connect-src must permit same-origin fetch');
  assert.equal(REMINDERS_JS.includes('testResult.innerHTML'), false, 'T-06-08: testResult must use textContent');
  assert.equal(REMINDERS_JS.includes('prefError.innerHTML'), false, 'T-06-08: prefError must use textContent');
});
