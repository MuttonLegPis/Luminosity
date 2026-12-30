'use strict';

// Tests for Tracker mobile tab bar, view switching, FAB visibility, and
// desktop preservation (<= 768px vs > 768px).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {
  TRACKER_STATE_JS,
  TRACKER_RENDER_JS,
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
    audioCues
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
