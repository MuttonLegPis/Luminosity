'use strict';

// Characterization tests for luminosity/scripts/tracker/state.js (TEST-03).
// Loads the real script in a vm realm with `window` as the global, per
// tests/push/preferences.test.cjs. Pure helpers only — no DOM rendering here.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { TRACKER_STATE_JS, runScripts } = require('../_paths.cjs');

function createStorageStub() {
  const map = new Map();
  return {
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    _map: map
  };
}

function createTrackerHarness(options) {
  const opts = options || {};
  const toasts = [];
  const persistent = new Map();

  function toastContainer() {
    if (!persistent.has('#toastContainer')) {
      persistent.set('#toastContainer', {
        appendChild(t) { toasts.push(t); }
      });
    }
    return persistent.get('#toastContainer');
  }

  const documentStub = {
    querySelector(sel) {
      if (sel === '#filterStart' || sel === '#filterEnd') {
        if (!persistent.has(sel)) persistent.set(sel, { value: '' });
        return persistent.get(sel);
      }
      if (sel === '#toastContainer') return toastContainer();
      return null;
    },
    querySelectorAll() { return []; },
    createElement() {
      return {
        className: '',
        textContent: '',
        classList: { add() {}, remove() {} },
        remove() {}
      };
    },
    addEventListener() {},
    removeEventListener() {}
  };

  const windowObj = {
    LuminosityAuth: {
      getUserStorageKey(k) { return 'user-alpha::' + k; }
    },
    location: { hash: '' },
    history: { replaceState() {} },
    innerHeight: 900,
    innerWidth: 1440,
    addEventListener() {},
    removeEventListener() {}
  };
  if (opts.studio) windowObj.StudioDB = opts.studio;
  windowObj.window = windowObj;

  const ctx = vm.createContext({
    window: windowObj,
    document: documentStub,
    localStorage: createStorageStub(),
    sessionStorage: createStorageStub(),
    setTimeout: () => 0, // toast auto-dismiss timers are never needed
    clearTimeout: () => {},
    console: { log() {}, warn() {}, error() {} }
  });
  runScripts(ctx, [TRACKER_STATE_JS]);

  return {
    T: windowObj.TrackerApp,
    window: windowObj,
    toasts,
    localStorage: ctx.localStorage,
    sessionStorage: ctx.sessionStorage,
    el(sel) { return documentStub.querySelector(sel); }
  };
}

function toastTexts(h) {
  return h.toasts.map(t => t.textContent);
}

// vm-realm objects/arrays have foreign prototypes and fail deepStrictEqual;
// normalize through JSON before comparing.
function plain(v) {
  return JSON.parse(JSON.stringify(v));
}

// ---------------------------------------------------------------------------
// fmtMoney
// ---------------------------------------------------------------------------

test('fmtMoney: en-IN grouping, sign outside the rupee sign, decimals only when fractional', () => {
  const h = createTrackerHarness();
  const fmt = h.T.fmtMoney;
  assert.equal(fmt(0), '₹0');
  assert.equal(fmt(1234), '₹1,234');
  assert.equal(fmt(1234567), '₹12,34,567', 'en-IN lakh grouping');
  assert.equal(fmt(1234.5), '₹1,234.50');
  assert.equal(fmt(2500.4), '₹2,500.40');
  assert.equal(fmt(-50.5), '-₹50.50', 'negative sign precedes the currency symbol');
  assert.equal(fmt(-0.4), '-₹0.40');
  assert.equal(fmt('abc'), '₹0', 'garbage coerces via Number()||0');
  assert.equal(fmt(''), '₹0');
  assert.equal(fmt(undefined), '₹0');
  assert.equal(fmt('750'), '₹750', 'numeric strings format like numbers');
});

// ---------------------------------------------------------------------------
// fmtDateSingle / fmtDateRange
// ---------------------------------------------------------------------------

test('fmtDateSingle renders DD Mon YYYY for ISO dates and passes anything else through', () => {
  const h = createTrackerHarness();
  const fmt = h.T.fmtDateSingle;
  assert.equal(fmt('2026-12-05'), '05 Dec 2026');
  assert.equal(fmt('2026-1-5'), '05 Jan 2026', 'single-digit month/day still parse');
  assert.equal(fmt('2026-13-01'), '2026-13-01', 'impossible month falls through as raw text');
  assert.equal(fmt('garbage'), 'garbage');
  assert.equal(fmt(''), '');
  assert.equal(fmt(null), '');
  assert.equal(fmt(undefined), '');
});

test('fmtDateRange covers no-date, single, until and range forms', () => {
  const h = createTrackerHarness();
  const fmt = h.T.fmtDateRange;
  assert.equal(fmt('', ''), 'No Date Set');
  assert.equal(fmt(null, null), 'No Date Set');
  assert.equal(fmt('2026-12-05', ''), '05 Dec 2026');
  assert.equal(fmt('2026-12-05', '2026-12-05'), '05 Dec 2026', 'same start/end renders single');
  assert.equal(fmt('', '2026-12-09'), 'Until 09 Dec 2026');
  assert.equal(fmt('2026-12-01', '2026-12-09'), '01 Dec 2026 → 09 Dec 2026');
});

// ---------------------------------------------------------------------------
// getProjectDates (incl. legacy dates array)
// ---------------------------------------------------------------------------

test('getProjectDates prefers explicit fields, falls back to the legacy dates array', () => {
  const h = createTrackerHarness();
  const get = h.T.getProjectDates;
  assert.deepEqual(plain(get({ startDate: '2026-12-01', endDate: '2026-12-05' })), { start: '2026-12-01', end: '2026-12-05' });
  assert.deepEqual(
    plain(get({ dates: ['2026-12-09', null, '2026-12-01'] })),
    { start: '2026-12-01', end: '2026-12-09' },
    'legacy array is filtered and sorted'
  );
  assert.deepEqual(plain(get({ dates: ['2026-12-01'] })), { start: '2026-12-01', end: '2026-12-01' });
  assert.deepEqual(
    plain(get({ startDate: '2026-11-01', dates: ['2026-12-01'] })),
    { start: '2026-11-01', end: '2026-11-01' },
    'explicit start wins; end defaults to start'
  );
  assert.deepEqual(plain(get({})), { start: '', end: '' });
});

// ---------------------------------------------------------------------------
// Money totals
// ---------------------------------------------------------------------------

test('paid/remaining/expenses totals coerce garbage and never go below zero', () => {
  const h = createTrackerHarness();
  const T = h.T;
  assert.equal(T.getProjectPaidTotal({ paymentRecords: [{ amount: '300' }, { amount: 'abc' }] }), 300);
  assert.equal(T.getProjectPaidTotal({}), 0, 'missing paymentRecords is zero');
  assert.equal(T.getProjectPaidTotal({ paymentRecords: 'nope' }), 0);

  assert.equal(T.getProjectRemaining({ payment: 1000, paymentRecords: [{ amount: 300 }] }), 700);
  assert.equal(T.getProjectRemaining({ payment: 1000, paymentRecords: [{ amount: 1500 }] }), 0, 'remaining floors at 0');
  assert.equal(T.getProjectRemaining({ payment: 'abc' }), 0);

  assert.equal(
    T.getProjectExpensesTotal({ expenseItems: [{ amount: '100' }, { amount: '50.5' }] }),
    150.5
  );
  assert.equal(T.getProjectExpensesTotal({ expenseItems: [], expenses: '200' }), 200, 'empty array falls back to expenses');
  assert.equal(T.getProjectExpensesTotal({ expenses: 'abc' }), 0);
  assert.equal(T.getProjectExpensesTotal({}), 0);
});

// ---------------------------------------------------------------------------
// getFilteredProjects
// ---------------------------------------------------------------------------

function seedProjects(h) {
  h.T.state.projects = [
    {
      id: 'p1', title: 'Neon Nights', deliverables: 'Drone work', status: 'ongoing',
      payment: '1000', createdAt: 1,
      paymentRecords: [{ note: 'UPI advance', method: 'UPI', amount: 500 }],
      expenseItems: [{ title: 'Fuel', amount: 100 }]
    },
    {
      id: 'p2', title: 'Sunset Reel', deliverables: '', status: 'pending',
      payment: '2000', createdAt: 2,
      paymentRecords: [{ note: 'balance', method: 'Cheque', amount: 2000 }],
      expenseItems: [{ title: 'Studio', amount: '50' }]
    },
    { id: 'p3', title: 'Quiet Job', status: 'completed', payment: '0', createdAt: 3 }
  ];
  h.T.state.currentFilter = 'all';
  h.T.state.searchQuery = '';
  h.T.state.sortColumn = 'date';
  h.T.state.sortDirection = 'asc';
}

// Array.from keeps the result in the host realm (vm arrays fail deepStrictEqual).
function ids(list) { return Array.from(list, p => p.id); }

test('getFilteredProjects filters by status and searches every indexed field', () => {
  const h = createTrackerHarness();
  seedProjects(h);
  const T = h.T;

  T.state.currentFilter = 'pending';
  assert.deepEqual(ids(T.getFilteredProjects()), ['p2']);
  T.state.currentFilter = 'all';

  const search = q => { T.state.searchQuery = q; return ids(T.getFilteredProjects()); };
  assert.deepEqual(search('neon'), ['p1'], 'title match is case-insensitive');
  assert.deepEqual(search('drone'), ['p1'], 'deliverables match');
  assert.deepEqual(search('payment pending'), ['p2'], 'status label match');
  assert.deepEqual(search('upi'), ['p1'], 'payment record note match');
  assert.deepEqual(search('cheque'), ['p2'], 'payment method match');
  assert.deepEqual(search('2000'), ['p2'], 'payment amount substring match');
  assert.deepEqual(search('fuel'), ['p1'], 'expense title match');
  assert.deepEqual(search('studio'), ['p2'], 'expense title match');
  assert.deepEqual(search('zzz'), []);
  T.state.searchQuery = '';
});

test('getFilteredProjects applies the date range filter as an overlap test', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [
    { id: 'd1', title: 'Overlap start', startDate: '2026-11-15', endDate: '2026-12-02' },
    { id: 'd2', title: 'Before window', startDate: '2026-11-01', endDate: '2026-11-20' },
    { id: 'd3', title: 'No dates' },
    { id: 'd4', title: 'After window', startDate: '2027-01-10' },
    { id: 'd5', title: 'End only', endDate: '2026-12-15' }
  ];
  h.T.state.currentFilter = 'all';
  h.T.state.searchQuery = '';

  const fS = h.el('#filterStart');
  const fE = h.el('#filterEnd');
  fS.value = '2026-12-01';
  fE.value = '2026-12-31';
  assert.deepEqual(ids(h.T.getFilteredProjects()), ['d1', 'd5'], 'overlapping and end-only projects survive');

  fS.value = '';
  fE.value = '';
  assert.equal(ids(h.T.getFilteredProjects()).length, 5, 'clearing the range restores all');
});

test('getFilteredProjects default sort puts dated projects first, then createdAt for undated', () => {
  const h = createTrackerHarness();
  h.T.state.projects = [
    { id: 's1', title: 'Dec ten', startDate: '2026-12-10', createdAt: 3 },
    { id: 's2', title: 'Dec one', startDate: '2026-12-01', createdAt: 2 },
    { id: 's3', title: 'Undated late', createdAt: 9 },
    { id: 's4', title: 'Undated early', createdAt: 4 }
  ];
  h.T.state.currentFilter = 'all';
  h.T.state.searchQuery = '';
  h.T.state.sortColumn = 'date';
  h.T.state.sortDirection = 'asc';
  assert.deepEqual(ids(h.T.getFilteredProjects()), ['s2', 's1', 's4', 's3']);

  h.T.state.sortDirection = 'desc';
  // PINNED: desc reverses every branch — undated projects jump to the front
  // (the "dated first" rule is direction-sensitive too), and each group's
  // internal order flips.
  assert.deepEqual(ids(h.T.getFilteredProjects()), ['s3', 's4', 's1', 's2'], 'undated first in desc, dates reversed');
});

// ---------------------------------------------------------------------------
// getProjectSeq
// ---------------------------------------------------------------------------

test('getProjectSeq numbers by createdAt then id, pads to 3, and invalidates its cache', () => {
  const h = createTrackerHarness();
  const T = h.T;
  T.state.projects = [
    { id: 'pb', createdAt: 3 },
    { id: 'pa', createdAt: 1 },
    { id: 'pc', createdAt: 2 }
  ];
  assert.equal(T.getProjectSeq('pa'), '001');
  assert.equal(T.getProjectSeq('pc'), '002');
  assert.equal(T.getProjectSeq('pb'), '003');
  assert.equal(T.getProjectSeq('unknown'), '001', 'unknown id falls back to 001');

  // Same createdAt breaks the tie by id.
  T.state.projects = [
    { id: 'z9', createdAt: 5 },
    { id: 'a1', createdAt: 5 }
  ];
  assert.equal(T.getProjectSeq('a1'), '001');
  assert.equal(T.getProjectSeq('z9'), '002');

  // Cache must rebuild when the roster changes.
  T.state.projects.push({ id: 'm5', createdAt: 0 });
  assert.equal(T.getProjectSeq('m5'), '001', 'cache invalidated on roster change');
});

// ---------------------------------------------------------------------------
// classifyProjectReminders / normalizeReminderPrefs
// ---------------------------------------------------------------------------

test('classifyProjectReminders surfaces one upcoming shoot and one overdue payment job', () => {
  const h = createTrackerHarness();
  const projects = [
    { id: 'a', title: 'Studio Shoot', status: 'ongoing', startDate: '2026-12-31' },
    { id: 'b', title: 'Balance Due', status: 'pending', endDate: '2026-12-28' },
    { id: 'c', title: 'Done Deal', status: 'completed', startDate: '2026-12-31' },
    { id: 'd', title: 'No Dates', status: 'ongoing' },
    { id: 'e', title: 'Far Future', status: 'ongoing', startDate: '2027-06-01' }
  ];
  const res = h.T.classifyProjectReminders(projects, { leadDays: 3, dismissed: {} }, '2026-12-30');
  assert.equal(res.leadDays, 3);
  assert.equal(res.overdueCount, 1);
  assert.equal(res.activeCount, 2);
  assert.equal(res.dismissedCount, 0);

  assert.equal(res.upcoming.length, 1);
  assert.equal(res.upcoming[0].id, 'a');
  assert.equal(res.upcoming[0].kind, 'upcoming');
  assert.equal(res.upcoming[0].deltaLabel, 'In 1d');
  assert.equal(res.upcoming[0].targetDate, '2026-12-31');

  assert.equal(res.overdue[0].id, 'b');
  assert.equal(res.overdue[0].deltaLabel, 'Overdue by 2d');
});

test('classifyProjectReminders honours due-today, dismissed, start-vs-end choice and sorting', () => {
  const h = createTrackerHarness();
  const T = h.T;

  // Due today.
  let res = T.classifyProjectReminders(
    [{ id: 't', title: 'Today', status: 'ongoing', startDate: '2026-12-30' }],
    { leadDays: 3, dismissed: {} }, '2026-12-30'
  );
  assert.equal(res.upcoming[0].deltaLabel, 'Due today');

  // Both dates: future start wins; past start falls back to the end date.
  res = T.classifyProjectReminders(
    [{ id: 'x', title: 'Range', status: 'ongoing', startDate: '2027-01-05', endDate: '2027-01-06' }],
    { leadDays: 14, dismissed: {} }, '2026-12-30'
  );
  assert.equal(res.upcoming[0].targetDate, '2027-01-05', 'future start is the target');
  res = T.classifyProjectReminders(
    [{ id: 'y', title: 'Past start', status: 'ongoing', startDate: '2026-12-20', endDate: '2026-12-31' }],
    { leadDays: 3, dismissed: {} }, '2026-12-30'
  );
  assert.equal(res.upcoming[0].targetDate, '2026-12-31', 'past start falls back to end');

  // Dismissed entries are counted, not shown.
  res = T.classifyProjectReminders(
    [{ id: 'a', title: 'A', status: 'ongoing', startDate: '2026-12-31' }],
    { leadDays: 3, dismissed: { a: '2026-12-31' } }, '2026-12-30'
  );
  assert.equal(res.dismissedCount, 1);
  assert.equal(res.activeCount, 0);

  // Same target date sorts by title.
  res = T.classifyProjectReminders(
    [
      { id: 'b2', title: 'Zebra', status: 'ongoing', startDate: '2026-12-31' },
      { id: 'b1', title: 'Apple', status: 'ongoing', startDate: '2026-12-31' }
    ],
    { leadDays: 3, dismissed: {} }, '2026-12-30'
  );
  assert.deepEqual(Array.from(res.upcoming, e => e.id), ['b1', 'b2']);
});

test('normalizeReminderPrefs rejects invalid lead days and malformed dismissed dates', () => {
  const h = createTrackerHarness();
  const norm = h.T.normalizeReminderPrefs;
  assert.deepEqual(plain(norm(null)), { leadDays: 3, dismissed: {} });
  assert.deepEqual(plain(norm('not json')), { leadDays: 3, dismissed: {} });
  assert.deepEqual(plain(norm({ leadDays: 5 })), { leadDays: 3, dismissed: {} }, 'invalid lead day falls back');
  assert.deepEqual(plain(norm({ leadDays: 7 })), { leadDays: 7, dismissed: {} });
  assert.deepEqual(
    plain(norm({ leadDays: 3, dismissed: { ok: '2026-12-31', bad: '31-12-2026', empty: '' } })),
    { leadDays: 3, dismissed: { ok: '2026-12-31' } },
    'only valid ISO dates survive'
  );
});

// ---------------------------------------------------------------------------
// escapeHTML
// ---------------------------------------------------------------------------

test('escapeHTML escapes the five markup-significant characters', () => {
  const h = createTrackerHarness();
  assert.equal(h.T.escapeHTML('<b>"&\'</b>'), '&lt;b&gt;&quot;&amp;&#39;&lt;/b&gt;');
  assert.equal(h.T.escapeHTML(null), '');
  assert.equal(h.T.escapeHTML(undefined), '');
  assert.equal(h.T.escapeHTML(0), '0');
});

// ---------------------------------------------------------------------------
// saveProject
// ---------------------------------------------------------------------------

test('saveProject routes through StudioDB.saveProject(project, state.projects)', async () => {
  const calls = [];
  const h = createTrackerHarness({
    studio: {
      async saveProject(project, list) { calls.push([project, list]); return true; }
    }
  });
  h.T.state.projects = [{ id: 'p1', title: 'X' }];
  const project = h.T.state.projects[0];
  const ok = await h.T.saveProject(project);
  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], project);
  assert.equal(calls[0][1], h.T.state.projects);
});

test('saveProject reports cloud failure and exceptions via toasts', async () => {
  const h = createTrackerHarness({
    studio: { async saveProject() { return false; } }
  });
  h.T.state.projects = [{ id: 'p1' }];
  assert.equal(await h.T.saveProject(h.T.state.projects[0]), false);
  assert.deepEqual(toastTexts(h), ['Saved locally, but cloud sync failed']);

  const h2 = createTrackerHarness({
    studio: { async saveProject() { throw new Error('boom'); } }
  });
  h2.T.state.projects = [{ id: 'p2' }];
  assert.equal(await h2.T.saveProject(h2.T.state.projects[0]), false);
  assert.deepEqual(toastTexts(h2), ['Save failed']);
});

test('saveProject without StudioDB writes the whole roster to scoped localStorage', async () => {
  const h = createTrackerHarness();
  h.T.state.projects = [{ id: 'p1', title: 'Stored' }];
  assert.equal(await h.T.saveProject(h.T.state.projects[0]), true);
  const raw = h.localStorage.getItem('user-alpha::projects-data');
  assert.deepEqual(JSON.parse(raw), [{ id: 'p1', title: 'Stored' }]);

  // A null project is a no-op.
  h.localStorage.clear();
  assert.equal(await h.T.saveProject(null), false);
  assert.equal(h.localStorage.getItem('user-alpha::projects-data'), null);
});
