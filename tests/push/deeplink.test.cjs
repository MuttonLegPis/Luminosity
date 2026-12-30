'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const PATHS = require('../_paths.cjs');

function createStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    key(i) { return Array.from(map.keys())[i] || null; },
    get length() { return map.size; },
    _map: map
  };
}

function loadAuth(search = '', options = {}) {
  const sessionStorage = createStorage(options.sessionSeed || {});
  const localStorage = createStorage(options.localSeed || {});
  const redirects = [];
  const pushCleanups = [];
  const listeners = {};
  const fetchImpl = options.fetchImpl || (async () => ({ ok: true, status: 200, json: async () => ({}) }));

  const win = {
    sessionStorage,
    localStorage,
    location: {
      search,
      pathname: '/luminosity/tracker',
      hash: '',
      replace(url) { redirects.push(url); },
      href: '/luminosity/tracker' + search
    },
    addEventListener(type, fn) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(fn);
    },
    dispatchEvent() {},
    CustomEvent: class CustomEvent { constructor(name, init) { this.name = name; this.detail = init && init.detail; } },
    setTimeout,
    clearTimeout,
    fetch: fetchImpl
  };
  if (options.withPushStub) {
    win.LuminosityPush = {
      async cleanupOnLogout(session) {
        pushCleanups.push(session);
      }
    };
  }
  win.window = win;

  const code = fs.readFileSync(PATHS.AUTH_JS, 'utf8');
  vm.runInNewContext(code, { window: win, URLSearchParams, console, setTimeout, clearTimeout, fetch: win.fetch });
  return { auth: win.LuminosityAuth, localStorage, sessionStorage, redirects, pushCleanups, listeners };
}

test('auth.js requireSession preserves valid ?project=<id> and rejects malicious values (NAV-02)', () => {
  const okCtx = loadAuth('?project=prj_abc123');
  assert.equal(okCtx.auth.requireSession(), false);
  assert.deepEqual(okCtx.redirects, ['/luminosity/login?project=prj_abc123']);
  assert.equal(okCtx.localStorage.getItem('luminosity:pending_project_id'), 'prj_abc123');

  const badCtx = loadAuth('?project=../../evil');
  assert.equal(badCtx.auth.requireSession(), false);
  assert.deepEqual(badCtx.redirects, ['/luminosity/login']);
  assert.equal(badCtx.localStorage.getItem('luminosity:pending_project_id'), null);
});

test('auth.js logout clears pending deep-link project ID for shared-device safety', async () => {
  const ctx = loadAuth('?project=prj_shared1');
  ctx.auth.capturePendingProjectFromUrl();
  assert.equal(ctx.localStorage.getItem('luminosity:pending_project_id'), 'prj_shared1');

  await ctx.auth.logout({ noRedirect: true });
  assert.equal(ctx.localStorage.getItem('luminosity:pending_project_id'), null);
});

test('luminosity/index.html loads portal/app.js which captures pending project on pageshow and forwards on login redirect', () => {
  const html = fs.readFileSync(PATHS.PORTAL_HTML, 'utf8');
  assert.ok(
    html.includes('<script src="/luminosity/scripts/portal/app.js"></script>'),
    'luminosity/index.html must load /luminosity/scripts/portal/app.js'
  );
  const portalApp = fs.readFileSync(PATHS.PORTAL_APP_JS, 'utf8');
  assert.match(portalApp, /capturePendingProjectFromUrl\s*\(\s*\)/);
  assert.match(portalApp, /getPendingProjectId\s*\(\s*\)/);
  assert.match(portalApp, /\/luminosity\/tracker\?project=/);
});

test('tracker/app.js handles deep-link consume, deleted toast, test ignore, SW message, and never dismisses reminders', async () => {
  const code = fs.readFileSync(PATHS.TRACKER_APP_JS, 'utf8');
  const localStorage = createStorage();
  localStorage.setItem('luminosity:pending_project_id', 'prj_live1');

  const replacedUrls = [];
  const toasts = [];
  const openedProjects = [];
  const swListeners = {};
  let dismissedMutated = false;

  const stubEl = () => ({
    addEventListener() {},
    setAttribute() {},
    classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
    style: {},
    textContent: '',
    innerHTML: '',
    value: ''
  });

  const state = {
    projects: [{ id: 'prj_live1', title: 'Live Project', startDate: '2026-12-25', status: 'upcoming' }],
    clients: [],
    currentView: 'table',
    lastListView: 'table',
    reminderPrefs: { leadDays: 3, dismissed: {} }
  };

  const T = {
    state,
    $: () => stubEl(),
    $$: () => [],
    initDom: () => {},
    dom: new Proxy({ viewBtns: [] }, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return stubEl();
      }
    }),
    uid: () => 'prj_new',
    HASH_TO_VIEW: {},
    getDefaultViewForOrientation: () => 'table',
    persistActiveView: () => {},
    loadProjects: async () => {},
    saveProject: async () => true,
    saveProjects: async () => true,
    loadClients: async () => {},
    hydrateReminderPrefsFromCache: () => {},
    loadReminderPrefs: async () => {},
    renderAll: () => {},
    syncActiveViewUI: () => {},
    showToast: (msg, type) => toasts.push({ msg, type }),
    modals: {
      closeDropletModal: () => {},
      handleProjectClientSelectChange: () => {},
      addExpenseItemRow: () => {},
      getModalExpenseItems: () => [],
      updateModalCalculations: () => {},
      getModalStatus: () => 'upcoming',
      setModalStatus: () => {},
      renderPaymentsModal: () => {},
      closeAllModalsInternal: () => {}
    },
    render: {
      closeStatusFilterDropdown: () => {},
      syncActiveViewUI: () => {},
      renderAll: () => {}
    },
    reminders: {
      acknowledgeReminder: () => { dismissedMutated = true; }
    }
  };

  const win = {
    TrackerApp: T,
    localStorage,
    location: { search: '?project=prj_live1&tab=1', pathname: '/luminosity/tracker', hash: '#table' },
    history: { replaceState(_s, _t, url) { replacedUrls.push(url); } },
    addEventListener() {},
    openEditProject(id) { openedProjects.push(id); },
    LuminosityAuth: {
      clearPendingProject() { localStorage.removeItem('luminosity:pending_project_id'); }
    }
  };
  win.window = win;

  const nav = {
    serviceWorker: {
      addEventListener(type, fn) { swListeners[type] = fn; }
    }
  };

  vm.runInNewContext(code, {
    window: win,
    document: { addEventListener() {}, body: { classList: { add() {}, remove() {}, contains() { return false; } } } },
    navigator: nav,
    localStorage,
    URLSearchParams,
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Date
  });

  // Allow bootTracker() microtasks to finish
  await new Promise(resolve => setTimeout(resolve, 20));

  assert.deepEqual(openedProjects, ['prj_live1']);
  assert.equal(localStorage.getItem('luminosity:pending_project_id'), null);
  assert.deepEqual(replacedUrls, ['/luminosity/tracker?tab=1#table']);
  assert.equal(dismissedMutated, false);
  assert.deepEqual(state.reminderPrefs.dismissed, {});

  // Test notification opens Tracker without opening any project or error toast
  T.openDeepLinkedProject('prj_live1', 'test');
  assert.deepEqual(openedProjects, ['prj_live1']);
  assert.equal(toasts.length, 0);

  // Deleted project displays clear toast instead of crashing
  T.openDeepLinkedProject('prj_deleted99', 'payment');
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].msg, 'That project is no longer available.');
  assert.equal(toasts[0].type, 'error');

  // SW warm-tab postMessage deep-links project directly
  assert.equal(typeof swListeners.message, 'function');
  swListeners.message({ data: { type: 'luminosity:notification-click', projectId: 'prj_live1', alertType: 'shoot' } });
  assert.deepEqual(openedProjects, ['prj_live1', 'prj_live1']);
  assert.equal(dismissedMutated, false);
});

const ACTIVE_SESSION = JSON.stringify({
  access_token: 'tok-live',
  refresh_token: 'ref-live',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'u1', email: 'u1@studio.test' }
});

const NO_REFRESH_SESSION = JSON.stringify({
  access_token: 'tok-live',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'u1', email: 'u1@studio.test' }
});

test('DEBT-02: passive 401 in refreshSession preserves pending project ID and forwards ?project= without unsubscribing push', async () => {
  const ctx = loadAuth('?project=prj_401a', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    withPushStub: true,
    fetchImpl: async (url) => {
      if (url === '/api/auth/session') return { ok: false, status: 401, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    }
  });

  const result = await ctx.auth.refreshSession();
  assert.equal(result.valid, false);
  assert.equal(ctx.localStorage.getItem('luminosity:pending_project_id'), 'prj_401a');
  assert.deepEqual(ctx.redirects, ['/luminosity/login?project=prj_401a']);
  assert.equal(ctx.pushCleanups.length, 0);
});

test('DEBT-02: passive 401 in verifyServerSession (direct and via refresh fallback) preserves pending project ID', async () => {
  // Direct 401 without refresh_token (with pre-stored pending_project_id)
  const directCtx = loadAuth('', {
    sessionSeed: { 'luminosity:auth_session': NO_REFRESH_SESSION },
    localSeed: { 'luminosity:pending_project_id': 'prj_direct401' },
    withPushStub: true,
    fetchImpl: async (url) => {
      if (url === '/api/auth/session') return { ok: false, status: 401, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    }
  });

  const directRes = await directCtx.auth.verifyServerSession();
  assert.equal(directRes.valid, false);
  assert.equal(directCtx.localStorage.getItem('luminosity:pending_project_id'), 'prj_direct401');
  assert.deepEqual(directCtx.redirects, ['/luminosity/login?project=prj_direct401']);
  assert.equal(directCtx.pushCleanups.length, 0);

  // 401 in verifyServerSession falling back to refreshSession which also returns 401
  const fallbackCtx = loadAuth('?project=prj_fallback401', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    withPushStub: true,
    fetchImpl: async (url) => {
      if (url === '/api/auth/session') return { ok: false, status: 401, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    }
  });

  const fallbackRes = await fallbackCtx.auth.verifyServerSession();
  assert.equal(fallbackRes.valid, false);
  assert.equal(fallbackCtx.localStorage.getItem('luminosity:pending_project_id'), 'prj_fallback401');
  assert.deepEqual(fallbackCtx.redirects, ['/luminosity/login?project=prj_fallback401']);
  assert.equal(fallbackCtx.pushCleanups.length, 0);
});

test('DEBT-02: malicious ?project= on passive 401 is rejected and redirects cleanly to /luminosity/login', async () => {
  const ctx = loadAuth('?project=../../evil', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    fetchImpl: async (url) => {
      if (url === '/api/auth/session') return { ok: false, status: 401, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    }
  });

  await ctx.auth.refreshSession();
  assert.equal(ctx.localStorage.getItem('luminosity:pending_project_id'), null);
  assert.deepEqual(ctx.redirects, ['/luminosity/login']);
});

test('DEBT-02: explicit logout({ unsubscribePush: true }) and default logout() clear pending project ID and omit ?project=', async () => {
  const explicitCtx = loadAuth('?project=prj_leak', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    localSeed: { 'luminosity:pending_project_id': 'prj_leak' },
    withPushStub: true
  });

  await explicitCtx.auth.logout({ unsubscribePush: true });
  assert.equal(explicitCtx.localStorage.getItem('luminosity:pending_project_id'), null);
  assert.deepEqual(explicitCtx.redirects, ['/luminosity/login']);
  assert.equal(explicitCtx.pushCleanups.length, 1);

  const defaultCtx = loadAuth('?project=prj_leak2', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    localSeed: { 'luminosity:pending_project_id': 'prj_leak2' }
  });

  await defaultCtx.auth.logout();
  assert.equal(defaultCtx.localStorage.getItem('luminosity:pending_project_id'), null);
  assert.deepEqual(defaultCtx.redirects, ['/luminosity/login']);
});

test('DEBT-02: 403 disabled-account in verifyServerSession and refreshSession clears pending project ID and cleans up push', async () => {
  const verifyCtx = loadAuth('?project=prj_403v', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    localSeed: { 'luminosity:pending_project_id': 'prj_403v' },
    withPushStub: true,
    fetchImpl: async (url) => {
      if (url === '/api/auth/session') return { ok: false, status: 403, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    }
  });

  const verifyRes = await verifyCtx.auth.verifyServerSession();
  assert.equal(verifyRes.valid, false);
  assert.equal(verifyCtx.localStorage.getItem('luminosity:pending_project_id'), null);
  assert.deepEqual(verifyCtx.redirects, ['/luminosity/login']);
  assert.equal(verifyCtx.pushCleanups.length, 1);

  const refreshCtx = loadAuth('?project=prj_403r', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    localSeed: { 'luminosity:pending_project_id': 'prj_403r' },
    withPushStub: true,
    fetchImpl: async (url) => {
      if (url === '/api/auth/session') return { ok: false, status: 403, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({}) };
    }
  });

  const refreshRes = await refreshCtx.auth.refreshSession();
  assert.equal(refreshRes.valid, false);
  assert.equal(refreshCtx.localStorage.getItem('luminosity:pending_project_id'), null);
  assert.deepEqual(refreshCtx.redirects, ['/luminosity/login']);
  assert.equal(refreshCtx.pushCleanups.length, 1);
});

test('DEBT-02: defense-in-depth guard ignores preservePendingProject when unsubscribePush is true', async () => {
  const ctx = loadAuth('?project=prj_guard', {
    sessionSeed: { 'luminosity:auth_session': ACTIVE_SESSION },
    localSeed: { 'luminosity:pending_project_id': 'prj_guard' },
    withPushStub: true
  });

  await ctx.auth.logout({ unsubscribePush: true, preservePendingProject: true });
  assert.equal(ctx.localStorage.getItem('luminosity:pending_project_id'), null);
  assert.deepEqual(ctx.redirects, ['/luminosity/login']);
  assert.equal(ctx.pushCleanups.length, 1);
});
