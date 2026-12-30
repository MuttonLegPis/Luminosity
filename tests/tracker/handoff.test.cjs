'use strict';

// Characterization tests for the tracker render + handoff layer (TEST-03):
//   - render.js: table row / grid card escaping, updateProjectStatus
//   - modals.js: openInInvoiceGenerator staging payload + navigation
// Loads state.js, render.js and modals.js in order in one vm realm, per
// tests/push/deeplink.test.cjs conventions.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { TRACKER_STATE_JS, TRACKER_RENDER_JS, TRACKER_MODALS_JS, runScripts } = require('../_paths.cjs');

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

test('updateProjectStatus sets status + updatedAt, saves once, toasts; no pending date is recorded', async () => {
  const h = createTrackerHarness();
  const p = { id: 'p1', title: 'Status Job', status: 'ongoing', payment: '100' };
  h.T.state.projects = [p];
  h.T.state.currentView = 'table';
  const keysBefore = Object.keys(p).slice().sort();

  await h.window.updateProjectStatus('p1', 'completed');
  assert.equal(p.status, 'completed');
  assert.equal(typeof p.updatedAt, 'number');
  assert.ok(p.updatedAt > 0);
  assert.deepEqual(h.saveCalls, [p], 'saved exactly once with the project');
  assert.ok(h.toasts.some(t => t.textContent === 'Status changed to Completed'), 'toast rendered');

  // PINNED (Phase 12 INV-01): moving a project to "Payment Pending" records no
  // date anywhere — the moment payment became pending is lost. Pin the current
  // key set so a future split cannot accidentally add (or drop) fields.
  await h.window.updateProjectStatus('p1', 'pending');
  assert.equal(p.status, 'pending');
  assert.deepEqual(
    Object.keys(p).slice().sort(),
    [...keysBefore, 'updatedAt'].sort(),
    'no pending-date field is recorded (INV-01)'
  );
  assert.equal(p.pendingDate, undefined);
  assert.equal(p.pendingSince, undefined);
  assert.equal(p.dueDate, undefined);
  assert.equal(h.saveCalls.length, 2, 'second status change saves again');

  // Same status is a no-op.
  await h.window.updateProjectStatus('p1', 'pending');
  assert.equal(h.saveCalls.length, 2, 'unchanged status does not save');

  // Unknown id is a no-op.
  await h.window.updateProjectStatus('nope', 'completed');
  assert.equal(h.saveCalls.length, 2);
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

test('an unknown project id stages nothing and navigates nowhere', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{ id: 'p1', title: 'Real', payment: '1' }];
  h.window.openInInvoiceGenerator('nope');
  assert.equal(h.localStorage.getItem(SCOPED_INCOMING_KEY), null);
  assert.equal(h.sessionStorage.getItem(INCOMING_KEY), null);
  assert.equal(h.timers.pending.length, 0, 'no navigation timer scheduled');
  assert.equal(h.window.location.href, '');
});

test('without LuminosityAuth the payload uses the plain incoming_project key', () => {
  const h = createTrackerHarness({ noAuth: true });
  h.T.state.projects = [{ id: 'p1', title: 'Plain', payment: '1' }];
  h.window.openInInvoiceGenerator('p1');
  assert.ok(h.localStorage.getItem(INCOMING_KEY), 'plain localStorage key used');
  assert.equal(h.localStorage.getItem(SCOPED_INCOMING_KEY), null);
});

test('PINNED (INV-05): storage that throws still navigates to the invoice page', () => {
  const h = createTrackerHarness({ throwingLocal: true });
  h.T.state.projects = [{ id: 'p1', title: 'Quota Job', payment: '5' }];

  h.window.openInInvoiceGenerator('p1');
  // The throw aborts the try block before sessionStorage is written, but the
  // transition to the invoice page still happens — PINNED for Phase 12.
  assert.equal(h.sessionStorage.getItem(INCOMING_KEY), null, 'session copy skipped after the throw');
  assert.equal(h.timers.fireMatching(360), true);
  assert.equal(h.window.location.href, '/luminosity/invoices', 'navigation happens regardless');
});
