'use strict';

// Characterization tests for the tracker render + handoff layer (TEST-03):
//   - render.js: table row / grid card escaping, updateProjectStatus
//   - modals.js: openInInvoiceGenerator staging payload + navigation
//   - app.js: form-submit pendingDate stamping (Phase 12 INV-01)
// Loads state.js, render.js and modals.js in order in one vm realm, per
// tests/push/deeplink.test.cjs conventions.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { TRACKER_STATE_JS, TRACKER_RENDER_JS, TRACKER_MODALS_JS, TRACKER_APP_JS, runScripts } = require('../_paths.cjs');

const INCOMING_KEY = 'invoiceApp:incoming_project';
const SCOPED_INCOMING_KEY = 'user-alpha::' + INCOMING_KEY;
const PAYLOAD_KEYS = [
  'projectId', 'clientId', 'title', 'clientName', 'company', 'phone', 'email',
  'deliverables', 'projectScope', 'date', 'payment', 'paid', 'stagedAt'
];

function createStorageStub(setItemImpl) {
  const map = new Map();
  return {
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) {
      if (setItemImpl) return setItemImpl(String(k), String(v));
      map.set(String(k), String(v));
    },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    _map: map
  };
}

function createTrackerHarness(options) {
  const opts = options || {};
  const pending = [];
  const toasts = [];
  const persistent = new Map();

  const timers = {
    pending,
    setTimeout(fn, ms) { pending.push({ fn, ms: Number(ms) || 0 }); return pending.length; },
    clearTimeout() {},
    fireMatching(ms) {
      const i = pending.findIndex(t => t && t.ms === Number(ms));
      if (i < 0) return false;
      const [t] = pending.splice(i, 1);
      t.fn();
      return true;
    }
  };

  function toastContainer() {
    if (!persistent.has('#toastContainer')) {
      persistent.set('#toastContainer', { appendChild(t) { toasts.push(t); } });
    }
    return persistent.get('#toastContainer');
  }

  const curtainStub = opts.curtain === false ? null : {
    classes: new Set(),
    classList: {
      add(c) { curtainStub.classes.add(c); },
      remove(c) { curtainStub.classes.delete(c); },
      contains(c) { return curtainStub.classes.has(c); }
    }
  };

  const documentStub = {
    title: 'tracker-test',
    getElementById(id) { return id === 'slideCurtain' ? curtainStub : null; },
    querySelector(sel) {
      if (sel === '#toastContainer') return toastContainer();
      return null;
    },
    querySelectorAll() { return []; },
    createElement() {
      return { className: '', textContent: '', classList: { add() {}, remove() {} }, remove() {} };
    },
    addEventListener() {},
    removeEventListener() {}
  };

  const windowObj = {
    LuminosityAuth: opts.noAuth ? undefined : {
      getUserStorageKey(k) { return 'user-alpha::' + k; }
    },
    location: { href: '' },
    history: { replaceState() {} },
    innerHeight: 900,
    innerWidth: 1440,
    addEventListener() {},
    removeEventListener() {}
  };
  if (opts.noAuth) delete windowObj.LuminosityAuth;
  windowObj.window = windowObj;

  const localStorage = createStorageStub(opts.throwingLocal ? () => { throw new Error('quota exceeded'); } : undefined);
  const sessionStorage = createStorageStub(opts.throwingSession ? () => { throw new Error('quota exceeded'); } : undefined);

  const ctx = vm.createContext({
    window: windowObj,
    document: documentStub,
    localStorage,
    sessionStorage,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    console: { log() {}, warn() {}, error() {} }
  });

  // state.js first; render.js and modals.js destructure TrackerApp at load
  // time, so overrides must land between the loads.
  runScripts(ctx, [TRACKER_STATE_JS]);
  const T = windowObj.TrackerApp;
  const saveCalls = [];
  T.saveProject = async function (project) { saveCalls.push(project); return true; };
  // render.js destructures getLocalTodayISO at load time; a fixed date keeps
  // the PINNED INV-01 assertions deterministic.
  if (opts.today) T.getLocalTodayISO = () => opts.today;
  runScripts(ctx, [TRACKER_RENDER_JS, TRACKER_MODALS_JS]);

  return {
    T,
    window: windowObj,
    timers,
    toasts,
    saveCalls,
    localStorage,
    sessionStorage,
    curtain: curtainStub
  };
}

// ---------------------------------------------------------------------------
// render.js — escaping in table rows and grid cards
// ---------------------------------------------------------------------------

test('table row and grid card escape a markup-laden title and deliverables', () => {
  const h = createTrackerHarness();
  const p = {
    id: 'p1',
    title: '<img src=x onerror=alert(1)>Boom',
    deliverables: '<script>steal()</script>',
    status: 'ongoing',
    payment: '1000',
    paymentRecords: [{ amount: '400' }],
    startDate: '2026-12-01',
    endDate: '2026-12-05'
  };
  h.T.state.projects = [p];
  const seqMap = h.T.buildProjectSeqMap();

  const row = h.T.render.renderProjectTableRow(p, seqMap);
  assert.ok(row.includes('&lt;img src=x onerror=alert(1)&gt;Boom'), 'title escaped in row');
  assert.ok(!row.includes('<img src=x'), 'raw markup never reaches the row');
  assert.ok(row.includes('&lt;script&gt;steal()&lt;/script&gt;'), 'deliverables escaped in row');
  assert.ok(row.includes('#001'), 'sequence number rendered');
  assert.ok(row.includes('01 Dec 2026 → 05 Dec 2026'), 'date range rendered');
  assert.ok(row.includes('₹1,000'), 'payment rendered');
  assert.ok(row.includes('₹400'), 'paid rendered');
  assert.ok(row.includes('40%'), 'paid percentage rendered');
  assert.ok(row.includes('₹600 due'), 'remaining rendered');

  const card = h.T.render.renderProjectGridCard(p, seqMap);
  assert.ok(card.includes('&lt;img src=x onerror=alert(1)&gt;Boom'), 'title escaped in card');
  assert.ok(!card.includes('<img src=x'), 'raw markup never reaches the card');
  assert.ok(card.includes('PROJECT #001'), 'card sequence rendered');
  assert.ok(card.includes('₹600 Remaining'), 'card remaining rendered');
});

// ---------------------------------------------------------------------------
// render.js — updateProjectStatus (PINNED INV-01)
// ---------------------------------------------------------------------------

test('updateProjectStatus stamps the Pending day, keeps it when leaving, replaces it on re-entry (PINNED INV-01)', async () => {
  const h = createTrackerHarness({ today: '2026-12-30' });
  const p = { id: 'p1', title: 'Status Job', status: 'ongoing', payment: '100' };
  h.T.state.projects = [p];
  h.T.state.currentView = 'table';

  await h.window.updateProjectStatus('p1', 'completed');
  assert.equal(p.status, 'completed');
  assert.equal(typeof p.updatedAt, 'number');
  assert.ok(p.updatedAt > 0);
  assert.deepEqual(h.saveCalls, [p], 'saved exactly once with the project');
  assert.ok(h.toasts.some(t => t.textContent === 'Status changed to Completed'), 'toast rendered');
  assert.equal(p.pendingDate, undefined, 'moving to Completed records no pending date');

  // PINNED (Phase 12 INV-01): moving a project into "Payment Pending" records
  // the local today; leaving Pending keeps the recorded day (D-05); re-entering
  // Pending replaces an older value with today (D-04).
  await h.window.updateProjectStatus('p1', 'pending');
  assert.equal(p.status, 'pending');
  assert.equal(p.pendingDate, '2026-12-30', 'the day payment became Pending is recorded');

  await h.window.updateProjectStatus('p1', 'completed');
  assert.equal(p.pendingDate, '2026-12-30', 'leaving Pending keeps the recorded day (D-05)');

  p.pendingDate = '2020-01-01';
  await h.window.updateProjectStatus('p1', 'pending');
  assert.equal(p.pendingDate, '2026-12-30', 're-entering Pending replaces the older day with today');

  assert.equal(h.saveCalls.length, 4, 'each status change saves again');

  // Same status is a no-op.
  await h.window.updateProjectStatus('p1', 'pending');
  assert.equal(h.saveCalls.length, 4, 'unchanged status does not save');

  // Unknown id is a no-op.
  await h.window.updateProjectStatus('nope', 'completed');
  assert.equal(h.saveCalls.length, 4);
});

// ---------------------------------------------------------------------------
// modals.js — openInInvoiceGenerator staging payload
// ---------------------------------------------------------------------------

function stagedPayloads(h) {
  const lsRaw = h.localStorage.getItem(SCOPED_INCOMING_KEY);
  const ssRaw = h.sessionStorage.getItem(INCOMING_KEY);
  return {
    ls: lsRaw === null ? null : JSON.parse(lsRaw),
    ss: ssRaw === null ? null : JSON.parse(ssRaw)
  };
}

test('openInInvoiceGenerator stages the exact 13-key payload in both storages and navigates', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{
    id: 'p1',
    clientId: 'c-9',
    title: 'Neon Nights',
    deliverables: '4 shoot days + edit',
    payment: '1500',
    paymentRecords: [{ amount: '300' }, { amount: 'abc' }],
    startDate: '2026-12-15'
  }];
  h.T.state.clients = [{
    id: 'c-9',
    name: 'Fictional Films',
    company: 'Fictional Films Pvt Ltd',
    phone: '+1 555 0100',
    email: 'billing@fictional.example'
  }];

  h.window.openInInvoiceGenerator('p1');

  const { ls, ss } = stagedPayloads(h);
  assert.ok(ls, 'scoped localStorage copy written');
  assert.ok(ss, 'sessionStorage copy written');
  assert.deepEqual(Object.keys(ls), PAYLOAD_KEYS, 'exactly 13 keys, in source order');
  assert.deepEqual(ls, ss, 'both copies are identical');

  assert.equal(ls.projectId, 'p1');
  assert.equal(ls.clientId, 'c-9');
  assert.equal(ls.title, 'Neon Nights');
  assert.equal(ls.clientName, 'Fictional Films', 'linked client name wins');
  assert.equal(ls.company, 'Fictional Films Pvt Ltd');
  assert.equal(ls.phone, '+1 555 0100');
  assert.equal(ls.email, 'billing@fictional.example');
  assert.equal(ls.deliverables, '4 shoot days + edit');
  assert.equal(ls.projectScope, 'Neon Nights\nScope: 4 shoot days + edit');
  assert.equal(ls.date, '2026-12-15', 'start date is staged');
  assert.equal(ls.payment, 1500);
  assert.equal(ls.paid, 300, 'payment records are summed');
  assert.equal(typeof ls.stagedAt, 'number');

  // Curtain activates and navigation lands after 360ms.
  assert.ok(h.curtain.classes.has('active'), 'slide curtain activated');
  assert.equal(h.timers.fireMatching(360), true);
  assert.equal(h.window.location.href, '/luminosity/invoices');
});

test('openInInvoiceGenerator stages pendingDate over startDate as the invoice date (INV-01)', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{
    id: 'p1',
    title: 'Neon Nights',
    deliverables: '4 shoot days + edit',
    payment: '1500',
    startDate: '2026-12-15',
    pendingDate: '2026-12-20'
  }];
  h.T.state.clients = [];

  h.window.openInInvoiceGenerator('p1');
  const { ls } = stagedPayloads(h);
  assert.deepEqual(Object.keys(ls), PAYLOAD_KEYS, 'still exactly 13 keys, in source order');
  assert.equal(ls.date, '2026-12-20', 'the recorded Pending day wins over the start date');
});

test('openInInvoiceGenerator falls back to project data when no client is linked', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{
    id: 'p2',
    clientId: '',
    title: 'Solo Job',
    deliverables: '',
    payment: 'abc',
    startDate: ''
  }];
  h.T.state.clients = [];

  h.window.openInInvoiceGenerator('p2');
  const { ls } = stagedPayloads(h);
  assert.equal(ls.clientName, 'Solo Job', 'clientName falls back to title');
  assert.equal(ls.company, '');
  assert.equal(ls.phone, '');
  assert.equal(ls.email, '');
  assert.equal(ls.projectScope, 'Solo Job', 'no deliverables means scope is the title');
  assert.equal(ls.payment, 0, 'garbage payment coerces to 0');
  assert.equal(ls.date, new Date().toISOString().slice(0, 10), 'missing start date falls back to today (UTC)');

  // clientId set but the client is missing resolves to null as well.
  const h2 = createTrackerHarness();
  h2.T.state.projects = [{ id: 'p3', clientId: 'c-missing', title: 'Orphan', payment: '10' }];
  h2.T.state.clients = [];
  h2.window.openInInvoiceGenerator('p3');
  assert.equal(stagedPayloads(h2).ls.clientName, 'Orphan');
});

test('an unknown project id stages nothing, reports an error and navigates nowhere', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{ id: 'p1', title: 'Real', payment: '1' }];
  h.window.openInInvoiceGenerator('nope');
  assert.equal(h.localStorage.getItem(SCOPED_INCOMING_KEY), null);
  assert.equal(h.sessionStorage.getItem(INCOMING_KEY), null);
  assert.ok(
    h.toasts.some(t => t.textContent === 'That project no longer exists. Nothing was sent to Invoice Studio.'),
    'error toast reports the missing project'
  );
  // The toast schedules its own removal timer, so assert the absence of the
  // 360ms navigation timer rather than an empty timer list.
  assert.equal(h.timers.pending.some(t => t.ms === 360), false, 'no navigation timer scheduled');
  assert.equal(h.window.location.href, '');
});

test('without LuminosityAuth the payload uses the plain incoming_project key', () => {
  const h = createTrackerHarness({ noAuth: true });
  h.T.state.projects = [{ id: 'p1', title: 'Plain', payment: '1' }];
  h.window.openInInvoiceGenerator('p1');
  assert.ok(h.localStorage.getItem(INCOMING_KEY), 'plain localStorage key used');
  assert.equal(h.localStorage.getItem(SCOPED_INCOMING_KEY), null);
});

test('PINNED (INV-05): both stores throwing keeps the Tracker put with an error toast', () => {
  const h = createTrackerHarness({ throwingLocal: true, throwingSession: true });
  h.T.state.projects = [{ id: 'p1', title: 'Quota Job', payment: '5' }];

  h.window.openInInvoiceGenerator('p1');
  assert.ok(
    h.toasts.some(t => t.textContent === 'Could not send the project to Invoice Studio: browser storage is unavailable or full.'),
    'error toast explains the failed staging'
  );
  assert.equal(h.curtain.classes.has('active'), false, 'slide curtain not activated');
  assert.equal(h.timers.pending.some(t => t.ms === 360), false, 'no navigation timer scheduled');
  assert.equal(h.window.location.href, '', 'the Tracker stays put');
});

test('PINNED (INV-05): only localStorage throwing still stages the session copy and navigates', () => {
  const h = createTrackerHarness({ throwingLocal: true });
  h.T.state.projects = [{ id: 'p1', title: 'Quota Job', payment: '5' }];

  h.window.openInInvoiceGenerator('p1');
  assert.equal(h.localStorage.getItem(SCOPED_INCOMING_KEY), null, 'localStorage copy skipped after the throw');
  assert.ok(h.sessionStorage.getItem(INCOMING_KEY), 'session copy written');
  assert.equal(h.toasts.length, 0, 'no error toast when one store accepts the payload');
  assert.equal(h.timers.fireMatching(360), true);
  assert.equal(h.window.location.href, '/luminosity/invoices', 'navigation proceeds');
});

// ---------------------------------------------------------------------------
// app.js — form submit pendingDate stamping (PINNED INV-01)
// Runs the real tracker/app.js in a vm with a stubbed TrackerApp, the way
// tests/push/deeplink.test.cjs does, and drives the 'submit' listener that
// app.js registers on dom.projectForm.
// ---------------------------------------------------------------------------

function createAppFormHarness(options) {
  const opts = options || {};
  const toasts = [];
  const saveCalls = [];

  const stubEl = (value) => ({
    value: value === undefined ? '' : value,
    addEventListener() {},
    setAttribute() {},
    classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
    style: {},
    textContent: '',
    innerHTML: ''
  });

  let submitHandler = null;
  const projectFormStub = {
    addEventListener(type, fn) { if (type === 'submit') submitHandler = fn; },
    reset() {}
  };

  const dom = new Proxy({
    viewBtns: [],
    projectForm: projectFormStub,
    titleInput: stubEl(opts.title === undefined ? 'Form Job' : opts.title),
    projectClientSelect: stubEl(opts.clientId || ''),
    modalStartDate: stubEl(opts.startDate === undefined ? '2026-12-01' : opts.startDate),
    modalEndDate: stubEl(opts.endDate === undefined ? '2026-12-05' : opts.endDate),
    deliverablesInput: stubEl('4 shoot days'),
    paymentInput: stubEl('500')
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return stubEl();
    }
  });

  const state = {
    projects: (opts.projects || []).map(p => Object.assign({}, p)),
    clients: [],
    currentView: 'table',
    lastListView: 'table',
    editingId: opts.editingId || '',
    reminderPrefs: { leadDays: 3, dismissed: {} }
  };

  const T = {
    state,
    $: () => stubEl(),
    $$: () => [],
    initDom: () => {},
    dom,
    uid: () => 'prj_new',
    HASH_TO_VIEW: {},
    getDefaultViewForOrientation: () => 'table',
    persistActiveView: () => {},
    loadProjects: async () => {},
    saveProject: async (project) => { saveCalls.push(project); return true; },
    saveProjects: async () => true,
    loadClients: async () => {},
    hydrateReminderPrefsFromCache: () => {},
    loadReminderPrefs: async () => {},
    getLocalTodayISO: () => opts.today || '2026-12-30',
    showToast: (msg, type) => toasts.push({ msg, type }),
    modals: {
      closeDropletModal: () => {},
      handleProjectClientSelectChange: () => {},
      addExpenseItemRow: () => {},
      getModalExpenseItems: () => [],
      updateModalCalculations: () => {},
      getModalStatus: () => opts.status || 'upcoming',
      setModalStatus: () => {},
      renderPaymentsModal: () => {},
      closeAllModalsInternal: () => {}
    },
    render: {
      closeStatusFilterDropdown: () => {},
      syncActiveViewUI: () => {},
      renderAll: () => {}
    }
  };

  const localStorage = createStorageStub();
  const win = {
    TrackerApp: T,
    localStorage,
    location: { search: '', pathname: '/luminosity/tracker', hash: '' },
    history: { replaceState() {} },
    addEventListener() {},
    removeEventListener() {},
    LuminosityAuth: {
      clearPendingProject() { localStorage.removeItem('luminosity:pending_project_id'); }
    }
  };
  win.window = win;

  const ctx = vm.createContext({
    window: win,
    document: {
      addEventListener() {},
      removeEventListener() {},
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      body: { classList: { add() {}, remove() {}, contains() { return false; } } }
    },
    navigator: { serviceWorker: { addEventListener() {} } },
    localStorage,
    sessionStorage: createStorageStub(),
    URLSearchParams,
    console: { log() {}, warn() {}, error() {} },
    setTimeout,
    clearTimeout
  });

  runScripts(ctx, [TRACKER_APP_JS]);

  return { T, state, saveCalls, toasts, submit: submitHandler };
}

test('form submit: a new Pending project records today as pendingDate, a new Upcoming one does not', async () => {
  const pending = createAppFormHarness({ status: 'pending', today: '2026-12-30' });
  await pending.submit({ preventDefault() {} });
  assert.equal(pending.state.projects.length, 1);
  assert.equal(pending.state.projects[0].status, 'pending');
  assert.equal(pending.state.projects[0].pendingDate, '2026-12-30', 'a new Pending project gets the local today');
  assert.deepEqual(pending.saveCalls, [pending.state.projects[0]], 'saved once with the project');

  const upcoming = createAppFormHarness({ status: 'upcoming', today: '2026-12-30' });
  await upcoming.submit({ preventDefault() {} });
  assert.equal(upcoming.state.projects.length, 1);
  assert.equal(upcoming.state.projects[0].status, 'upcoming');
  assert.equal(upcoming.state.projects[0].pendingDate, undefined, 'a new Upcoming project records no pending date');
});

test('form submit: editing Upcoming to Pending stamps pendingDate; editing Pending to Pending keeps the earlier day', async () => {
  const stamped = createAppFormHarness({
    status: 'pending',
    today: '2026-12-30',
    editingId: 'p1',
    projects: [{ id: 'p1', title: 'Old Job', status: 'upcoming', startDate: '2026-11-01', payment: '10' }]
  });
  await stamped.submit({ preventDefault() {} });
  const moved = stamped.state.projects[0];
  assert.equal(moved.status, 'pending');
  assert.equal(moved.pendingDate, '2026-12-30', 'the move into Pending is recorded');

  const kept = createAppFormHarness({
    status: 'pending',
    today: '2026-12-30',
    editingId: 'p1',
    projects: [{ id: 'p1', title: 'Old Job', status: 'pending', pendingDate: '2026-01-15', payment: '10' }]
  });
  await kept.submit({ preventDefault() {} });
  const reSaved = kept.state.projects[0];
  assert.equal(reSaved.status, 'pending');
  assert.equal(reSaved.pendingDate, '2026-01-15', 're-saving a Pending project keeps the earlier day (D-04)');
});

// ---------------------------------------------------------------------------
// AUTO-01 / AUTO-02 — payload sanitization & ISO date precedence
// ---------------------------------------------------------------------------

test('AUTO-01: openInInvoiceGenerator strips null, undefined, NaN and whitespace-only fields while preserving 13-key order', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{
    id: 'p-dirty',
    clientId: '  null  ',
    title: '  Brand Film  ',
    deliverables: 'undefined',
    payment: 'NaN',
    paymentRecords: [{ amount: 'NaN' }, { amount: '250' }],
    startDate: '2026-12-10'
  }];
  h.T.state.clients = [];

  h.window.openInInvoiceGenerator('p-dirty');
  const { ls } = stagedPayloads(h);
  assert.ok(ls, 'payload staged');
  assert.deepEqual(Object.keys(ls), PAYLOAD_KEYS, 'exact 13-key order preserved');
  assert.equal(ls.clientId, '');
  assert.equal(ls.title, 'Brand Film');
  assert.equal(ls.clientName, 'Brand Film');
  assert.equal(ls.company, '');
  assert.equal(ls.phone, '');
  assert.equal(ls.email, '');
  assert.equal(ls.deliverables, '');
  assert.equal(ls.projectScope, 'Brand Film', 'sanitized deliverables omitted from scope');
  assert.equal(ls.payment, 0);
  assert.equal(ls.paid, 250);
  assert.equal(ls.date, '2026-12-10');
});

test('AUTO-01: openInInvoiceGenerator preserves and sanitizes valid linked client fields and rejects garbage client strings', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{
    id: 'p-client-2',
    clientId: 'c-2',
    title: '  Docu Shoot  ',
    deliverables: '  Full Edit  ',
    payment: '-500',
    startDate: '2026-11-20'
  }];
  h.T.state.clients = [{
    id: 'c-2',
    name: '  Studio North  ',
    company: 'undefined',
    phone: '  +91 99999 00000 ',
    email: 'null'
  }];

  h.window.openInInvoiceGenerator('p-client-2');
  const { ls } = stagedPayloads(h);
  assert.deepEqual(Object.keys(ls), PAYLOAD_KEYS);
  assert.equal(ls.clientId, 'c-2');
  assert.equal(ls.clientName, 'Studio North');
  assert.equal(ls.company, '');
  assert.equal(ls.phone, '+91 99999 00000');
  assert.equal(ls.email, '');
  assert.equal(ls.deliverables, 'Full Edit');
  assert.equal(ls.projectScope, 'Docu Shoot\nScope: Full Edit');
  assert.equal(ls.payment, 0, 'negative payment coerced to 0');
});

test('AUTO-01: openInInvoiceGenerator enforces valid ISO date precedence pendingDate -> startDate -> today', () => {
  const today = new Date().toISOString().slice(0, 10);

  // Invalid pendingDate falls back to valid startDate
  const h1 = createTrackerHarness();
  h1.T.state.projects = [{
    id: 'p-d1',
    title: 'Date Test 1',
    pendingDate: '2026-02-31',
    startDate: '2026-10-05',
    payment: '100'
  }];
  h1.window.openInInvoiceGenerator('p-d1');
  assert.equal(stagedPayloads(h1).ls.date, '2026-10-05', 'invalid calendar pendingDate falls back to startDate');

  // Both invalid fall back to today
  const h2 = createTrackerHarness();
  h2.T.state.projects = [{
    id: 'p-d2',
    title: 'Date Test 2',
    pendingDate: 'not-a-date',
    startDate: 'null',
    payment: '100'
  }];
  h2.window.openInInvoiceGenerator('p-d2');
  assert.equal(stagedPayloads(h2).ls.date, today, 'both invalid fall back to today ISO');

  // Valid pendingDate wins over valid startDate
  const h3 = createTrackerHarness();
  h3.T.state.projects = [{
    id: 'p-d3',
    title: 'Date Test 3',
    pendingDate: '2026-12-24',
    startDate: '2026-10-05',
    payment: '100'
  }];
  h3.window.openInInvoiceGenerator('p-d3');
  assert.equal(stagedPayloads(h3).ls.date, '2026-12-24');
});
