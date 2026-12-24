'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const TRAY_STATE_PATH = path.join(ROOT, 'assets/js/push-tray-state.js');
const REMINDERS_JS_PATH = path.join(ROOT, 'assets/js/tracker-reminders.js');
const TRACKER_HTML_PATH = path.join(ROOT, 'tracker.html');

const { deriveTrayState } = require(TRAY_STATE_PATH);
const TRAY_STATE_JS = fs.readFileSync(TRAY_STATE_PATH, 'utf8');
const REMINDERS_JS = fs.readFileSync(REMINDERS_JS_PATH, 'utf8');
const TRACKER_HTML = fs.readFileSync(TRACKER_HTML_PATH, 'utf8');

function createElement(id, tagName) {
  const attrs = new Map();
  const listeners = new Map();
  const classes = new Set();
  return {
    id: id,
    tagName: (tagName || 'DIV').toUpperCase(),
    hidden: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    dataset: {},
    parentElement: null,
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
      const fns = listeners.get(type) || [];
      for (const fn of fns) fn(evt || { type: type });
    }
  };
}

function createRemindersHarness(options) {
  const opts = options || {};
  const els = {
    deviceNotificationsSection: createElement('deviceNotificationsSection', 'SECTION'),
    pushMasterToggle: createElement('pushMasterToggle', 'BUTTON'),
    pushToggleSpinner: createElement('pushToggleSpinner', 'SPAN'),
    pushStatusText: createElement('pushStatusText', 'DIV'),
    pushActionHint: createElement('pushActionHint', 'DIV'),
    pushErrorRow: createElement('pushErrorRow', 'DIV'),
    pushErrorText: createElement('pushErrorText', 'SPAN'),
    pushRetryBtn: createElement('pushRetryBtn', 'BUTTON'),
    remindersPushDot: createElement('remindersPushDot', 'SPAN'),
    remindersBtn: createElement('remindersBtn', 'BUTTON'),
    remindersBadge: createElement('remindersBadge', 'SPAN'),
    remindersTray: createElement('remindersTray', 'DIV'),
    remindersList: createElement('remindersList', 'DIV')
  };

  els.pushToggleSpinner.hidden = true;
  els.pushErrorRow.hidden = true;
  els.pushErrorText.hidden = true;
  els.pushRetryBtn.hidden = true;
  els.remindersTray.hidden = true;
  els.remindersPushDot.hidden = true;

  let pushState = Object.assign({
    status: 'default',
    supported: true,
    permission: 'default',
    pushConfigured: true,
    subscribed: false,
    serverSynced: false,
    endpoint: '',
    error: '',
    iosNeedsInstall: false
  }, opts.initialPushState || {});

  const windowListeners = new Map();
  const calls = {
    subscribe: 0,
    unsubscribe: 0,
    reconcile: []
  };

  const windowObj = {
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    emitPushState(nextState) {
      pushState = Object.assign({}, nextState);
      const fns = windowListeners.get('studio:push-state-change') || [];
      for (const fn of fns) {
        fn({ type: 'studio:push-state-change', detail: Object.assign({}, pushState) });
      }
    },
    LuminosityPush: {
      getState() { return Object.assign({}, pushState); },
      async subscribe() {
        calls.subscribe += 1;
        if (typeof opts.onSubscribe === 'function') {
          return await opts.onSubscribe(s => { pushState = Object.assign({}, s); });
        }
        pushState = Object.assign({}, pushState, {
          status: 'enabled',
          permission: 'granted',
          subscribed: true,
          serverSynced: true,
          error: ''
        });
        return { ok: true, state: Object.assign({}, pushState) };
      },
      async unsubscribe() {
        calls.unsubscribe += 1;
        if (typeof opts.onUnsubscribe === 'function') {
          return await opts.onUnsubscribe(s => { pushState = Object.assign({}, s); });
        }
        pushState = Object.assign({}, pushState, {
          status: 'granted-not-enabled',
          permission: 'granted',
          subscribed: false,
          serverSynced: false,
          error: ''
        });
        return { ok: true, state: Object.assign({}, pushState) };
      },
      async reconcile(args) {
        calls.reconcile.push(args);
        if (typeof opts.onReconcile === 'function') {
          return await opts.onReconcile(args, s => { pushState = Object.assign({}, s); });
        }
        return Object.assign({}, pushState);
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
      state: {
        projects: [],
        reminderPrefs: { leadDays: 3, dismissed: {} },
        isRemindersTrayOpen: false
      },
      STATUS: { upcoming: { color: '#ccc', label: 'Upcoming' } },
      ICONS: { bell: '' },
      VALID_REMINDER_LEAD_DAYS: [1, 3, 7, 14],
      escapeHTML: s => String(s || ''),
      fmtDateSingle: s => String(s || ''),
      getLocalTodayISO: () => '2026-12-23',
      classifyProjectReminders: () => ({ activeCount: 0, overdueCount: 0, dismissedCount: 0, leadDays: 3, overdue: [], upcoming: [] }),
      saveReminderPrefs: async () => true,
      showToast: () => {}
    }
  };

  const documentObj = {
    getElementById(id) {
      return els[id] || null;
    },
    body: {
      classList: {
        toggle() {},
        remove() {}
      }
    }
  };

  windowObj.window = windowObj;
  const ctx = vm.createContext({
    window: windowObj,
    document: documentObj,
    Object: Object,
    Array: Array,
    String: String,
    Number: Number,
    Boolean: Boolean,
    Promise: Promise,
    Date: Date,
    console: { warn() {}, error() {} }
  });

  vm.runInContext(TRAY_STATE_JS, ctx, { filename: 'assets/js/push-tray-state.js' });
  vm.runInContext(REMINDERS_JS, ctx, { filename: 'assets/js/tracker-reminders.js' });

  return {
    window: windowObj,
    els: els,
    calls: calls,
    getPushState: () => Object.assign({}, pushState)
  };
}

test('deriveTrayState enforces priority order and strict enabled condition', () => {
  assert.equal(deriveTrayState({ status: 'ios-needs-install', supported: false, iosNeedsInstall: true, permission: 'denied', error: 'boom' }).id, 'ios-install');
  assert.equal(deriveTrayState({ supported: false, iosNeedsInstall: true }).id, 'ios-install');
  assert.equal(deriveTrayState({ supported: false, iosNeedsInstall: false, permission: 'denied', error: 'boom' }).id, 'unsupported');
  assert.equal(deriveTrayState({ supported: true, iosNeedsInstall: true, permission: 'denied', error: 'boom' }).id, 'ios-install');
  assert.equal(deriveTrayState({ supported: true, iosNeedsInstall: false, permission: 'denied', error: 'boom' }).id, 'denied');
  assert.equal(deriveTrayState({ supported: true, permission: 'granted', subscribed: true, serverSynced: true, error: 'sync failed' }).id, 'error');
  assert.equal(deriveTrayState({ supported: true, status: 'reconnect-error', permission: 'granted', subscribed: false, serverSynced: false }).id, 'error');

  // enabled ONLY when permission granted AND subscribed AND serverSynced
  const enabled = deriveTrayState({ supported: true, permission: 'granted', subscribed: true, serverSynced: true });
  assert.equal(enabled.id, 'enabled');
  assert.equal(enabled.toggleOn, true);
  assert.equal(enabled.toggleDisabled, false);

  assert.equal(deriveTrayState({ supported: true, permission: 'granted', subscribed: true, serverSynced: false }).id, 'granted-not-enabled');
  assert.equal(deriveTrayState({ supported: true, permission: 'granted', subscribed: false, serverSynced: false }).id, 'granted-not-enabled');
  assert.equal(deriveTrayState({ supported: true, permission: 'default', subscribed: false, serverSynced: false }).id, 'default');
});

test('master toggle flips optimistically with spinner, calls subscribe(), and ends ON when serverSynced', async () => {
  let resolveSub;
  let optimisticCheckedDuringFlight = null;
  let spinnerHiddenDuringFlight = null;

  const h = createRemindersHarness({
    initialPushState: { status: 'default', supported: true, permission: 'default', subscribed: false, serverSynced: false },
    onSubscribe: (setState) => new Promise(resolve => {
      resolveSub = () => {
        const next = { status: 'enabled', supported: true, permission: 'granted', subscribed: true, serverSynced: true, error: '' };
        setState(next);
        resolve({ ok: true, state: next });
      };
    })
  });

  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'false');

  const clickPromise = h.window.TrackerApp.reminders.handlePushToggleClick();
  optimisticCheckedDuringFlight = h.els.pushMasterToggle.getAttribute('aria-checked');
  spinnerHiddenDuringFlight = h.els.pushToggleSpinner.hidden;

  assert.equal(optimisticCheckedDuringFlight, 'true');
  assert.equal(spinnerHiddenDuringFlight, false);
  assert.equal(h.calls.subscribe, 1);

  resolveSub();
  await clickPromise;

  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'true');
  assert.equal(h.els.pushToggleSpinner.hidden, true);
  assert.equal(h.els.pushErrorText.hidden, true);
});

test('master toggle reverts to OFF with inline error when subscribe() fails', async () => {
  const h = createRemindersHarness({
    initialPushState: { status: 'default', supported: true, permission: 'default', subscribed: false, serverSynced: false },
    onSubscribe: async () => ({ ok: false, error: 'Server registration failed.' })
  });

  await h.window.TrackerApp.reminders.handlePushToggleClick();

  assert.equal(h.calls.subscribe, 1);
  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'false');
  assert.equal(h.els.pushToggleSpinner.hidden, true);
  assert.equal(h.els.pushErrorText.textContent, 'Server registration failed.');
  assert.equal(h.els.pushErrorText.hidden, false);
});

test('turning master toggle OFF calls unsubscribe() and updates UI', async () => {
  const h = createRemindersHarness({
    initialPushState: { status: 'enabled', supported: true, permission: 'granted', subscribed: true, serverSynced: true }
  });

  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'true');
  await h.window.TrackerApp.reminders.handlePushToggleClick();

  assert.equal(h.calls.unsubscribe, 1);
  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'false');
  assert.equal(h.els.pushToggleSpinner.hidden, true);
});

test('studio:push-state-change event re-renders tray controls from push state', () => {
  const h = createRemindersHarness({
    initialPushState: { status: 'default', supported: true, permission: 'default', subscribed: false, serverSynced: false }
  });

  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'false');
  h.window.emitPushState({ status: 'enabled', supported: true, permission: 'granted', subscribed: true, serverSynced: true, error: '' });
  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'true');
});

test('all seven states have distinct non-empty message/actionHint and correct disabled flags', () => {
  const inputs = {
    unsupported: { status: 'unsupported', supported: false, iosNeedsInstall: false },
    'ios-install': { status: 'ios-needs-install', supported: false, iosNeedsInstall: true },
    denied: { supported: true, permission: 'denied' },
    error: { supported: true, status: 'reconnect-error', error: 'Server unreachable' },
    enabled: { supported: true, permission: 'granted', subscribed: true, serverSynced: true },
    'granted-not-enabled': { supported: true, permission: 'granted', subscribed: false, serverSynced: false },
    default: { supported: true, permission: 'default', subscribed: false, serverSynced: false }
  };

  const messages = new Set();
  const hints = new Set();
  const results = {};

  for (const [expectedId, input] of Object.entries(inputs)) {
    const res = deriveTrayState(input);
    assert.equal(res.id, expectedId);
    assert.equal(typeof res.message, 'string');
    assert.ok(res.message.trim().length > 0, `${expectedId} missing message`);
    assert.equal(typeof res.actionHint, 'string');
    assert.ok(res.actionHint.trim().length > 0, `${expectedId} missing actionHint`);
    messages.add(res.message);
    hints.add(res.actionHint);
    results[expectedId] = res;
  }

  assert.equal(messages.size, 7, 'Each of the 7 states must have a distinct message');
  assert.equal(hints.size, 7, 'Each of the 7 states must have a distinct actionHint');

  assert.match(results.denied.actionHint, /site settings/i);
  assert.match(results['ios-install'].actionHint, /Share\s*>\s*Add to Home Screen/i);
  assert.match(results.error.actionHint, /Retry/i);
  assert.match(results['granted-not-enabled'].actionHint, /Turn on/i);

  assert.equal(results.unsupported.toggleDisabled, true);
  assert.equal(results['ios-install'].toggleDisabled, true);
  assert.equal(results.denied.toggleDisabled, true);
  assert.equal(results.error.toggleDisabled, false);
  assert.equal(results.enabled.toggleDisabled, false);
  assert.equal(results['granted-not-enabled'].toggleDisabled, false);
  assert.equal(results.default.toggleDisabled, false);

  assert.equal(results['granted-not-enabled'].toggleOn, false);
  assert.equal(results.enabled.toggleOn, true);
});

test('error state shows Retry button and clicking it calls reconcile({reason: "retry"})', async () => {
  const h = createRemindersHarness({
    initialPushState: {
      status: 'reconnect-error',
      supported: true,
      permission: 'granted',
      subscribed: true,
      serverSynced: false,
      error: 'Sync failed.'
    },
    onReconcile: async (args, setState) => {
      const next = {
        status: 'enabled',
        supported: true,
        permission: 'granted',
        subscribed: true,
        serverSynced: true,
        error: ''
      };
      setState(next);
      return next;
    }
  });

  assert.equal(h.els.pushRetryBtn.hidden, false);
  assert.equal(h.els.pushErrorText.textContent, 'Sync failed.');
  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'false');

  h.els.pushRetryBtn.dispatch('click');
  await new Promise(r => setTimeout(r, 15));

  assert.equal(h.calls.reconcile.length, 1);
  assert.equal(h.calls.reconcile[0].reason, 'retry');
  assert.equal(h.els.pushMasterToggle.getAttribute('aria-checked'), 'true');
  assert.equal(h.els.pushRetryBtn.hidden, true);
  assert.equal(h.els.pushErrorText.hidden, true);
});

test('bell dot is shown when derived state is neither enabled nor unsupported', () => {
  const h = createRemindersHarness({
    initialPushState: { status: 'default', supported: true, permission: 'default', subscribed: false, serverSynced: false }
  });
  assert.equal(h.els.remindersPushDot.hidden, false);

  h.window.emitPushState({ status: 'granted-not-enabled', supported: true, permission: 'granted', subscribed: false, serverSynced: false });
  assert.equal(h.els.remindersPushDot.hidden, false);

  h.window.emitPushState({ status: 'denied', supported: true, permission: 'denied', subscribed: false, serverSynced: false });
  assert.equal(h.els.remindersPushDot.hidden, false);

  h.window.emitPushState({ status: 'ios-needs-install', supported: false, iosNeedsInstall: true, permission: 'default', subscribed: false, serverSynced: false });
  assert.equal(h.els.remindersPushDot.hidden, false);

  h.window.emitPushState({ status: 'reconnect-error', supported: true, permission: 'granted', error: 'fail' });
  assert.equal(h.els.remindersPushDot.hidden, false);

  h.window.emitPushState({ status: 'enabled', supported: true, permission: 'granted', subscribed: true, serverSynced: true, error: '' });
  assert.equal(h.els.remindersPushDot.hidden, true);

  h.window.emitPushState({ status: 'unsupported', supported: false, iosNeedsInstall: false, permission: 'default', subscribed: false, serverSynced: false });
  assert.equal(h.els.remindersPushDot.hidden, true);
});

test('static wiring: device section precedes reminder list, push-tray-state loads first, bell dot exists, no requestPermission', () => {
  const trayIdx = TRACKER_HTML.indexOf('id="remindersTray"');
  const deviceIdx = TRACKER_HTML.indexOf('id="deviceNotificationsSection"');
  const listIdx = TRACKER_HTML.indexOf('id="remindersList"');
  assert.ok(trayIdx !== -1 && deviceIdx !== -1 && listIdx !== -1, 'Missing tray/device/list markup');
  assert.ok(trayIdx < deviceIdx && deviceIdx < listIdx, 'Device notifications section must sit at top of #remindersTray before #remindersList');

  const btnIdx = TRACKER_HTML.indexOf('id="remindersBtn"');
  const dotIdx = TRACKER_HTML.indexOf('id="remindersPushDot"');
  const badgeIdx = TRACKER_HTML.indexOf('id="remindersBadge"');
  assert.ok(btnIdx !== -1 && dotIdx !== -1 && badgeIdx !== -1, 'Missing bell/badge/dot markup');
  assert.ok(dotIdx > btnIdx && dotIdx !== badgeIdx, 'Bell dot must live inside #remindersBtn wrapper and be distinct from #remindersBadge');

  const stateScriptIdx = TRACKER_HTML.indexOf('<script src="assets/js/push-tray-state.js"></script>');
  const remindersScriptIdx = TRACKER_HTML.indexOf('<script src="assets/js/tracker-reminders.js"></script>');
  assert.ok(stateScriptIdx !== -1 && remindersScriptIdx !== -1, 'Missing script tags');
  assert.ok(stateScriptIdx < remindersScriptIdx, 'push-tray-state.js must load before tracker-reminders.js');

  assert.equal(REMINDERS_JS.includes('requestPermission'), false, 'tracker-reminders.js must never call requestPermission directly');
  assert.equal(TRAY_STATE_JS.includes('requestPermission'), false, 'push-tray-state.js must never call requestPermission');
});
