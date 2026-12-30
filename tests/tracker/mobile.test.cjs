'use strict';

// Tests for Tracker mobile tab bar, view switching, FAB visibility, and
// desktop preservation (<= 768px vs > 768px).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {
  TRACKER_HTML,
  TRACKER_STATE_JS,
  TRACKER_RENDER_JS,
  TRACKER_MODALS_JS,
  TRACKER_APP_JS,
  TRACKER_MOBILE_JS,
  runScripts
} = require('../_paths.cjs');

function createElementStub(tag, opts) {
  const o = opts || {};
  const attrs = new Map();
  const classes = new Set(o.classes || []);
  const listeners = new Map();
  const dataset = Object.assign({}, o.dataset || {});

  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: o.id || '',
    dataset,
    hidden: Boolean(o.hidden),
    style: {},
    value: '',
    textContent: '',
    innerHTML: '',
    title: '',
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return Boolean(force);
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    hasAttribute(k) { return attrs.has(k); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(type, eventObj) {
      const list = listeners.get(type) || [];
      for (const fn of list) fn(eventObj);
    },
    closest(sel) {
      if (sel === '[data-mobile-tab]' && dataset.mobileTab) return el;
      return null;
    },
    _attrs: attrs,
    _classes: classes,
    _listeners: listeners
  };
  return el;
}

function createMobileTrackerHarness(options) {
  const opts = options || {};
  let mobileMatches = Boolean(opts.mobile);
  const mqlListeners = [];

  const elements = new Map();
  function getEl(selector, tag, initOpts) {
    if (!elements.has(selector)) {
      elements.set(selector, createElementStub(tag || 'div', initOpts));
    }
    return elements.get(selector);
  }

  const viewPanels = [
    getEl('#tableView', 'div', { id: 'tableView', classes: ['view-panel'] }),
    getEl('#gridView', 'div', { id: 'gridView', classes: ['view-panel'] }),
    getEl('#statsView', 'div', { id: 'statsView', classes: ['view-panel'] }),
    getEl('#clientsView', 'div', { id: 'clientsView', classes: ['view-panel'] })
  ];

  const tabButtons = ['projects', 'clients', 'analytics', 'invoices'].map((key) =>
    createElementStub('button', {
      classes: ['m-tab'],
      dataset: { mobileTab: key }
    })
  );

  const mobileTabBar = getEl('#mobileTabBar', 'nav', { id: 'mobileTabBar', classes: ['m-only', 'm-tabbar'] });
  const fabDock = getEl('#fabDock', 'div', { id: 'fabDock', classes: ['fab-dock'] });

  // Common tracker elements referenced during renderAll
  getEl('#tableBody', 'tbody', { id: 'tableBody' });
  getEl('#projectsGrid', 'div', { id: 'projectsGrid' });
  getEl('#statsGrid', 'div', { id: 'statsGrid' });
  getEl('#searchInput', 'input', { id: 'searchInput' });

  const documentStub = {
    title: 'tracker-mobile-test',
    body: createElementStub('body', { classes: ['page-tracker'] }),
    documentElement: { clientWidth: mobileMatches ? 390 : 1440, clientHeight: mobileMatches ? 844 : 900 },
    getElementById(id) {
      return getEl('#' + id, 'div', { id });
    },
    querySelector(sel) {
      if (elements.has(sel)) return elements.get(sel);
      if (typeof sel === 'string' && sel.startsWith('#')) {
        return getEl(sel, 'div', { id: sel.slice(1) });
      }
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '.view-panel') return viewPanels;
      if (sel === '#mobileTabBar [data-mobile-tab]') return tabButtons;
      return [];
    },
    createElement(tag) {
      return createElementStub(tag);
    },
    addEventListener() {},
    removeEventListener() {}
  };

  let slideToInvoiceCalls = 0;
  let audioCues = [];

  const windowObj = {
    matchMedia(query) {
      const isMobileQuery = String(query).includes('768px');
      return {
        get matches() { return isMobileQuery ? mobileMatches : false; },
        addEventListener(type, fn) {
          if (isMobileQuery && type === 'change') mqlListeners.push(fn);
        },
        removeEventListener() {}
      };
    },
    slideTransitionToInvoice() { slideToInvoiceCalls++; },
    LuminosityAudio: { play(cue) { audioCues.push(cue); } },
    location: { href: '', hash: '' },
    history: { replaceState() {} },
    innerWidth: mobileMatches ? 390 : 1440,
    innerHeight: mobileMatches ? 844 : 900,
    addEventListener() {},
    removeEventListener() {}
  };
  windowObj.window = windowObj;

  const ctx = vm.createContext({
    window: windowObj,
    document: documentStub,
    console: { log() {}, warn() {}, error() {} }
  });

  runScripts(ctx, [TRACKER_STATE_JS]);
  const T = windowObj.TrackerApp;
  T.initDom();
  T.state.projects = [];
  T.state.currentView = opts.initialView || 'table';
  T.clients = { renderClients() {} };
  const toasts = [];
  T.showToast = (msg, type) => { toasts.push({ msg, type }); };
  runScripts(ctx, [TRACKER_RENDER_JS, TRACKER_MOBILE_JS]);

  function clickTab(tabKey) {
    const btn = tabButtons.find((b) => b.dataset.mobileTab === tabKey);
    assert.ok(btn, `Missing tab button for ${tabKey}`);
    mobileTabBar.dispatchEvent('click', { target: btn });
  }

  function setMobile(nextMobile) {
    mobileMatches = Boolean(nextMobile);
    for (const fn of mqlListeners) fn({ matches: mobileMatches });
  }

  return {
    T,
    window: windowObj,
    document: documentStub,
    viewPanels,
    tabButtons,
    mobileTabBar,
    fabDock,
    clickTab,
    setMobile,
    getSlideToInvoiceCalls: () => slideToInvoiceCalls,
    audioCues,
    toasts
  };
}

test('mobile: clicking clients tab switches state.currentView, activates #clientsView, and updates aria-selected', () => {
  const h = createMobileTrackerHarness({ mobile: true, initialView: 'table' });
  h.clickTab('clients');

  assert.equal(h.T.state.currentView, 'clients');
  assert.ok(h.document.getElementById('clientsView').classList.contains('active'));
  assert.ok(!h.document.getElementById('gridView').classList.contains('active'));

  for (const btn of h.tabButtons) {
    const expected = btn.dataset.mobileTab === 'clients' ? 'true' : 'false';
    assert.equal(btn.getAttribute('aria-selected'), expected, `tab ${btn.dataset.mobileTab} aria-selected`);
  }
});

test('mobile: clicking analytics tab sets view to stats and hides #fabDock', () => {
  const h = createMobileTrackerHarness({ mobile: true, initialView: 'grid' });
  h.clickTab('analytics');

  assert.equal(h.T.state.currentView, 'stats');
  assert.ok(h.document.getElementById('statsView').classList.contains('active'));
  assert.equal(h.fabDock.hidden, true);
});

test('mobile: clicking invoices tab calls slideTransitionToInvoice once and leaves view unchanged', () => {
  const h = createMobileTrackerHarness({ mobile: true, initialView: 'clients' });
  h.T.render.renderAll();
  h.clickTab('invoices');

  assert.equal(h.getSlideToInvoiceCalls(), 1);
  assert.equal(h.T.state.currentView, 'clients');
});

test('mobile: currentView table activates #gridView while preserving state.currentView as table', () => {
  const h = createMobileTrackerHarness({ mobile: true, initialView: 'table' });

  assert.equal(h.T.state.currentView, 'table');
  assert.ok(h.document.getElementById('gridView').classList.contains('active'));
  assert.ok(!h.document.getElementById('tableView').classList.contains('active'));
  const projectsTab = h.tabButtons.find((b) => b.dataset.mobileTab === 'projects');
  assert.equal(projectsTab.getAttribute('aria-selected'), 'true');
});

test('desktop: currentView table activates #tableView, writes no tab attributes, and leaves #fabDock.hidden false', () => {
  const h = createMobileTrackerHarness({ mobile: false, initialView: 'table' });
  h.T.render.renderAll();

  assert.equal(h.T.state.currentView, 'table');
  assert.ok(h.document.getElementById('tableView').classList.contains('active'));
  assert.ok(!h.document.getElementById('gridView').classList.contains('active'));
  assert.equal(h.fabDock.hidden, false);
  for (const btn of h.tabButtons) {
    assert.equal(btn.getAttribute('aria-selected'), null, `desktop must not write aria-selected on ${btn.dataset.mobileTab}`);
  }
});

test('tracker.html wires mobileMoreBtn, mobile-sheet.js, and places mobileMoreSheet outside header', () => {
  const html = fs.readFileSync(TRACKER_HTML, 'utf8');
  assert.ok(html.includes('id="mobileMoreBtn"'), 'tracker.html must include #mobileMoreBtn');
  assert.ok(html.includes('id="mobileMoreSheet"'), 'tracker.html must include #mobileMoreSheet');
  assert.ok(html.includes('/luminosity/scripts/core/mobile-sheet.js'), 'tracker.html must load mobile-sheet.js');

  const headerCloseIdx = html.indexOf('</header>');
  const moreSheetIdx = html.indexOf('id="mobileMoreSheet"');
  assert.ok(headerCloseIdx > -1 && moreSheetIdx > headerCloseIdx, '#mobileMoreSheet must appear after </header> at body level');
});

test('mobile: tapping cloud status pill when dot is offline shows the offline sentence toast', () => {
  const h = createMobileTrackerHarness({ mobile: true, initialView: 'grid' });
  const dot = h.document.getElementById('headerCloudDot');
  const pill = h.document.getElementById('headerCloudStatus');
  dot.classList.add('offline');

  pill.dispatchEvent('click', { target: pill });

  assert.equal(h.toasts.length, 1);
  assert.equal(h.toasts[0].msg, 'Offline — changes saved locally. Reconnect to sync with cloud.');
});

test('FAB click opens client modal on mobile clients view, project modal on mobile grid and desktop', () => {
  function runFabScenario(isMobileFlag, currentView) {
    let fabClickHandler = null;
    const fabBtnStub = {
      addEventListener(type, fn) { if (type === 'click') fabClickHandler = fn; },
      setAttribute() {},
      removeAttribute() {},
      classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
      style: {}
    };
    const stubEl = () => ({
      value: '',
      addEventListener() {},
      setAttribute() {},
      removeAttribute() {},
      classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
      style: {},
      textContent: '',
      innerHTML: ''
    });

    const dom = new Proxy({
      viewBtns: [],
      fabBtn: fabBtnStub
    }, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return stubEl();
      }
    });

    const calls = { project: 0, clientArgs: [] };
    const state = {
      projects: [],
      clients: [],
      currentView,
      lastListView: 'table',
      editingId: '',
      reminderPrefs: { leadDays: 3, dismissed: {} }
    };

    const T = {
      state,
      $: () => stubEl(),
      $$: () => [],
      initDom: () => {},
      dom,
      isMobile: () => isMobileFlag,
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
      getLocalTodayISO: () => '2026-12-30',
      showToast: () => {},
      clients: {
        openClientModal(arg) { calls.clientArgs.push(arg); }
      },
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
      }
    };

    const win = {
      TrackerApp: T,
      openNewProjectModal() { calls.project++; },
      location: { search: '', pathname: '/luminosity/tracker', hash: '' },
      history: { replaceState() {} },
      addEventListener() {},
      removeEventListener() {}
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
      localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
      sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
      URLSearchParams,
      console: { log() {}, warn() {}, error() {} },
      setTimeout,
      clearTimeout
    });

    runScripts(ctx, [TRACKER_APP_JS]);
    assert.equal(typeof fabClickHandler, 'function', 'app.js must bind click handler to dom.fabBtn');
    fabClickHandler();
    return calls;
  }

  const mobileClients = runFabScenario(true, 'clients');
  assert.deepEqual(mobileClients.clientArgs, [null]);
  assert.equal(mobileClients.project, 0);

  const mobileGrid = runFabScenario(true, 'grid');
  assert.equal(mobileGrid.project, 1);
  assert.equal(mobileGrid.clientArgs.length, 0);

  const desktopClients = runFabScenario(false, 'clients');
  assert.equal(desktopClients.project, 1);
  assert.equal(desktopClients.clientArgs.length, 0);
});

test('confirmDeleteProject uses mobile copy and escapes markup on mobile, preserving desktop copy', () => {
  function runConfirmDelete(mobile, title) {
    const h = createMobileTrackerHarness({ mobile, initialView: 'grid' });
    const ctx = vm.createContext({
      window: h.window,
      document: h.document,
      console: { log() {}, warn() {}, error() {} }
    });
    // Load modals.js into the same realm as state/render
    runScripts(ctx, [TRACKER_MODALS_JS]);
    h.T.state.projects = [{ id: 'prj_1', title }];
    h.window.confirmDeleteProject('prj_1');
    return {
      title: h.document.getElementById('confirmTitle').textContent,
      message: h.document.getElementById('confirmMessage').innerHTML,
      buttons: h.document.getElementById('confirmButtons').innerHTML
    };
  }

  const mobileOut = runConfirmDelete(true, 'Shoot <img src=x> Alpha');
  assert.equal(mobileOut.title, 'Delete Project');
  assert.ok(mobileOut.message.includes('Shoot &lt;img src=x&gt; Alpha'), 'project title must be escaped in mobile confirm message');
  assert.ok(!mobileOut.message.includes('<img src=x>'), 'raw HTML must not appear in mobile confirm message');
  assert.ok(mobileOut.buttons.includes('Keep Project'), 'mobile confirm must have Keep Project button');
  assert.ok(mobileOut.buttons.includes('Delete Project'), 'mobile confirm must have Delete Project button');
  assert.ok(!mobileOut.buttons.includes('Delete Forever'), 'mobile confirm must not use desktop Delete Forever button');

  const desktopOut = runConfirmDelete(false, 'Shoot Beta');
  assert.ok(desktopOut.buttons.includes('Delete Forever'), 'desktop confirm must preserve Delete Forever button');
  assert.ok(desktopOut.buttons.includes('Cancel'), 'desktop confirm must preserve Cancel button');
});

test('tracker.html includes mobilePayLedgerRecordBtn with m-only class', () => {
  const html = fs.readFileSync(TRACKER_HTML, 'utf8');
  const match = html.match(/<button\b[^>]*id="mobilePayLedgerRecordBtn"[^>]*>/i);
  assert.ok(match, 'tracker.html must include #mobilePayLedgerRecordBtn');
  assert.match(match[0], /\bclass="[^"]*\bm-only\b[^"]*"/i, '#mobilePayLedgerRecordBtn must carry m-only class');
});

test('tracker.html contains mobileKpiStrip, mobileDateChip, mobileSortSelect, and mobileCardSheet', () => {
  const html = fs.readFileSync(TRACKER_HTML, 'utf8');
  assert.ok(html.includes('id="mobileKpiStrip"'), 'tracker.html must contain #mobileKpiStrip');
  assert.ok(html.includes('id="mobileDateChip"'), 'tracker.html must contain #mobileDateChip');
  assert.ok(html.includes('id="mobileSortSelect"'), 'tracker.html must contain #mobileSortSelect');
  assert.ok(html.includes('id="mobileCardSheet"'), 'tracker.html must contain #mobileCardSheet');
  assert.ok(html.includes('class="lbl-mobile m-only"'), 'tracker.html must contain .lbl-mobile.m-only');
});

test('mobile project card renders required actions, escapes title and client, and shows em dash for unset dates', () => {
  const h = createMobileTrackerHarness({ mobile: true, initialView: 'grid' });
  h.T.state.clients = [{ id: 'cli_1', name: 'Acme <script>alert(1)</script> Co' }];
  h.T.state.projects = [{
    id: 'prj_1',
    title: 'Film <script>evil()</script> Shoot',
    clientId: 'cli_1',
    status: 'ongoing',
    payment: 50000,
    paymentRecords: [{ id: 'py_1', amount: 20000 }],
    startDate: '',
    endDate: ''
  }];

  h.T.render.renderAll();
  const html = h.document.getElementById('projectsGrid').innerHTML;

  assert.ok(html.includes('m-card'), 'mobile card must have m-card class');
  assert.ok(html.includes('data-action="edit-project"'), 'mobile card must include edit-project action');
  assert.ok(html.includes('data-action="open-card-menu"'), 'mobile card must include open-card-menu action');
  assert.ok(html.includes('data-action="open-payment-recorder"'), 'mobile card must include open-payment-recorder action');
  assert.ok(html.includes('data-action="open-invoice-generator"'), 'mobile card must include open-invoice-generator action');
  assert.ok(html.includes('m-status-label'), 'mobile card status trigger must render m-status-label');
  assert.ok(!html.includes('<script>'), 'raw <script> must be escaped in mobile project card');
  assert.ok(html.includes('Film &lt;script&gt;evil()&lt;/script&gt; Shoot'), 'escaped project title must appear');
  assert.ok(html.includes('Acme &lt;script&gt;alert(1)&lt;/script&gt; Co'), 'escaped client name must appear');
  assert.ok(html.includes('>—<'), 'unset dates must render an em dash');
});

test('desktop project grid card preserves Official Inv and duplicate-project with no m-card', () => {
  const h = createMobileTrackerHarness({ mobile: false, initialView: 'grid' });
  h.T.state.projects = [{
    id: 'prj_2',
    title: 'Desktop Project',
    status: 'upcoming',
    payment: 12000,
    startDate: '2026-12-30'
  }];

  h.T.render.renderAll();
  const html = h.document.getElementById('projectsGrid').innerHTML;

  assert.ok(html.includes('Official Inv'), 'desktop card must still contain Official Inv');
  assert.ok(html.includes('duplicate-project'), 'desktop card must still contain duplicate-project');
  assert.ok(!html.includes('m-card'), 'desktop card must not contain m-card');
});

test('mobileSortSelect choosing payment:desc updates state.sortColumn and state.sortDirection', () => {
  const h = createMobileTrackerHarness({ mobile: true, initialView: 'grid' });
  const sortSelect = h.document.getElementById('mobileSortSelect');
  sortSelect.value = 'payment:desc';
  sortSelect.dispatchEvent('change', { target: sortSelect });

  assert.equal(h.T.state.sortColumn, 'payment');
  assert.equal(h.T.state.sortDirection, 'desc');
});
