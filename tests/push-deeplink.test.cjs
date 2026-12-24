'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createStorage() {
  const map = new Map();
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

function loadAuth(search = '') {
  const sessionStorage = createStorage();
  const localStorage = createStorage();
  const redirects = [];
  const win = {
    sessionStorage,
    localStorage,
    location: {
      search,
      pathname: '/tracker',
      hash: '',
      replace(url) { redirects.push(url); },
      href: '/tracker' + search
    },
    addEventListener() {},
    dispatchEvent() {},
    CustomEvent: class CustomEvent { constructor(name, init) { this.name = name; this.detail = init && init.detail; } },
    setTimeout,
    clearTimeout,
    fetch: async () => ({ ok: true, json: async () => ({}) })
  };
  win.window = win;

  const code = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'auth.js'), 'utf8');
  vm.runInNewContext(code, { window: win, URLSearchParams, console, setTimeout, clearTimeout, fetch: win.fetch });
  return { auth: win.LuminosityAuth, localStorage, sessionStorage, redirects };
}

test('auth.js requireSession preserves valid ?project=<id> and rejects malicious values (NAV-02)', () => {
  const okCtx = loadAuth('?project=prj_abc123');
  assert.equal(okCtx.auth.requireSession(), false);
  assert.deepEqual(okCtx.redirects, ['index.html?project=prj_abc123']);
  assert.equal(okCtx.localStorage.getItem('luminosity:pending_project_id'), 'prj_abc123');

  const badCtx = loadAuth('?project=../../evil');
  assert.equal(badCtx.auth.requireSession(), false);
  assert.deepEqual(badCtx.redirects, ['index.html']);
  assert.equal(badCtx.localStorage.getItem('luminosity:pending_project_id'), null);
});

test('auth.js logout clears pending deep-link project ID for shared-device safety', async () => {
  const ctx = loadAuth('?project=prj_shared1');
  ctx.auth.capturePendingProjectFromUrl();
  assert.equal(ctx.localStorage.getItem('luminosity:pending_project_id'), 'prj_shared1');

  await ctx.auth.logout({ noRedirect: true });
  assert.equal(ctx.localStorage.getItem('luminosity:pending_project_id'), null);
});

test('index.html captures pending project on pageshow and forwards on login redirect', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /capturePendingProjectFromUrl\s*\(\s*\)/);
  assert.match(html, /getPendingProjectId\s*\(\s*\)/);
  assert.match(html, /tracker\.html\?project=/);
});

test('tracker-app.js handles deep-link consume, deleted toast, test ignore, SW message, and never dismisses reminders', async () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'tracker-app.js'), 'utf8');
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
    location: { search: '?project=prj_live1&tab=1', pathname: '/tracker', hash: '#table' },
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
  assert.deepEqual(replacedUrls, ['/tracker?tab=1#table']);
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
