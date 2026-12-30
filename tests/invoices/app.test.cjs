'use strict';

// Characterization tests for luminosity/scripts/invoices/app.js (plan 11-03).
// The page is booted inside node:vm with a minimal DOM stub; tests drive it
// only through element events and the four window globals, never by calling
// internals. Current behaviour is pinned as-is for the module split
// (Phases 12-14); surprising assertions are marked PINNED and listed in the
// phase SUMMARY. File lists come from tests/_paths.cjs so the split plans
// can add entry files without touching these tests.

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const { runScripts, INVOICES_SCRIPTS } = require('../_paths.cjs');

// ---------------------------------------------------------------------------
// Tiny DOM. Element stubs remember listeners, attributes, classes and
// dataset. Setting innerHTML parses opening tags into remembered child stubs
// (class/dataset/value populated), so querySelector/querySelectorAll can scan
// the element's own and its appended children's innerHTML for `.name`,
// `[data-x]` and `.name[data-idx="N"]` and hand back those stubs.
// ---------------------------------------------------------------------------

const TAG_RE = /<\/?([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:\s*=\s*"[^"]*")?)*)\s*\/?>/g;
const ATTR_RE = /([\w-]+)(?:\s*=\s*"([^"]*)")?/g;

function camelCase(name) {
  return name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}

function makeStyle() {
  const props = new Map();
  return {
    setProperty(k, v) { props.set(k, String(v)); },
    getPropertyValue(k) { return props.has(k) ? props.get(k) : ''; },
    removeProperty(k) { props.delete(k); }
  };
}

function makeElement(tagName, id) {
  const listeners = new Map();
  const attrs = new Map();
  const classes = new Set();
  const syncClasses = (value) => {
    classes.clear();
    String(value).split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
  };
  const el = {
    id: id || '',
    tagName: (tagName || 'div').toUpperCase(),
    hidden: false,
    disabled: false,
    value: '',
    textContent: '',
    dataset: {},
    children: [],
    parentElement: null,
    style: makeStyle(),
    _attrs: attrs,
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
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'class') syncClasses(String(v));
    },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    appendChild(child) { child.parentElement = el; el.children.push(child); return child; },
    prepend(child) { child.parentElement = el; el.children.unshift(child); return child; },
    remove() {
      if (el.parentElement) {
        const i = el.parentElement.children.indexOf(el);
        if (i >= 0) el.parentElement.children.splice(i, 1);
        el.parentElement = null;
      }
    },
    focus() {},
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type) || [];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    dispatch(type, evt) {
      const base = {
        type,
        target: el,
        currentTarget: el,
        preventDefault() {},
        stopPropagation() {}
      };
      const e = evt ? Object.assign(base, evt) : base;
      for (const fn of (listeners.get(type) || []).slice()) fn(e);
    },
    querySelector(sel) { return queryAllInternal(el, sel)[0] || null; },
    querySelectorAll(sel) { return queryAllInternal(el, sel); }
  };
  Object.defineProperty(el, 'className', {
    get() { return [...classes].join(' '); },
    set(v) { syncClasses(v); }
  });
  let _innerHTML = '';
  Object.defineProperty(el, 'innerHTML', {
    get() { return _innerHTML; },
    set(v) {
      _innerHTML = String(v);
      el.children.length = 0;
      parseInnerHTML(el, _innerHTML);
    }
  });
  return el;
}

function parseInnerHTML(parent, html) {
  TAG_RE.lastIndex = 0;
  let m;
  while ((m = TAG_RE.exec(html)) !== null) {
    if (m[0][1] === '/') continue; // closing tag
    const child = makeElement(m[1]);
    ATTR_RE.lastIndex = 0;
    let a;
    const attrStr = m[2] || '';
    while ((a = ATTR_RE.exec(attrStr)) !== null) {
      const key = a[1];
      const val = a[2] !== undefined ? a[2] : '';
      child.setAttribute(key, val);
      if (key === 'value') child.value = val;
      else if (key.startsWith('data-')) child.dataset[camelCase(key.slice(5))] = val;
    }
    parent.appendChild(child);
  }
}

function collectDescendants(el, out) {
  for (const child of el.children) {
    out.push(child);
    collectDescendants(child, out);
  }
  return out;
}

function compileSimpleSelector(sel) {
  const s = String(sel).trim();
  const m = s.match(/^([a-zA-Z][\w-]*)?((?:[.#][\w-]+|\[[^\]]+\])*)$/);
  if (!m) return null; // complex selectors (descendant/comma) are not needed
  const tag = m[1] ? m[1].toUpperCase() : null;
  const parts = [];
  const partRe = /([.#][\w-]+|\[[^\]]+\])/g;
  let p;
  const rest = m[2] || '';
  while ((p = partRe.exec(rest)) !== null) parts.push(p[0]);
  const checks = parts.map(part => {
    if (part[0] === '.') {
      const cls = part.slice(1);
      return (el) => el.classList.contains(cls);
    }
    if (part[0] === '#') {
      const id = part.slice(1);
      return (el) => el.id === id;
    }
    const am = part.slice(1, -1).match(/^([\w-]+)(?:="([^"]*)")?$/);
    if (!am) return null;
    const attr = am[1];
    const expected = am[2];
    if (attr.startsWith('data-')) {
      const dkey = camelCase(attr.slice(5));
      if (expected === undefined) return (el) => el.dataset[dkey] !== undefined;
      return (el) => el.dataset[dkey] === expected;
    }
    if (expected === undefined) return (el) => el._attrs.has(attr);
    return (el) => el._attrs.get(attr) === expected;
  });
  if (checks.some(c => c === null)) return null;
  return (el) => {
    if (tag && el.tagName !== tag) return false;
    return checks.every(c => c(el));
  };
}

function queryAllInternal(root, sel) {
  const pred = compileSimpleSelector(sel);
  if (!pred) return [];
  return collectDescendants(root, []).filter(pred);
}

// ---------------------------------------------------------------------------
// Controllable timers: the app schedules autosave (450/1000 ms), export
// (80 ms), navigation (380 ms) and label-restore (1400 ms) delays. Tests fire
// them explicitly instead of waiting on real time.
// ---------------------------------------------------------------------------

function createTimerQueue() {
  const pending = [];
  let seq = 0;
  return {
    pending,
    setTimeout(fn, ms) {
      seq += 1;
      pending.push({ id: seq, fn, ms: Number(ms) || 0 });
      return seq;
    },
    clearTimeout(id) {
      const i = pending.findIndex(t => t.id === id);
      if (i >= 0) pending.splice(i, 1);
    },
    fireAll() {
      let guard = 0;
      while (pending.length && guard++ < 100) {
        const batch = pending.splice(0, pending.length);
        for (const t of batch) t.fn();
      }
    }
  };
}

async function drainMicrotasks(rounds) {
  for (let i = 0; i < (rounds || 20); i++) {
    await new Promise(r => setImmediate(r));
  }
}

function createStorageStub() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { const keys = [...map.keys()]; return i < keys.length ? keys[i] : null; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    _map: map
  };
}

// ---------------------------------------------------------------------------
// Harness: window IS the vm global (sandbox.window = sandbox), per-id element
// stubs, in-memory StudioDB ("connected"), signed-in LuminosityAuth.
// ---------------------------------------------------------------------------

function createInvoiceHarness(options) {
  const opts = options || {};
  const timers = createTimerQueue();
  const byId = new Map();
  const docSelectors = new Map();
  const confirms = [];
  const alerts = [];
  const blobs = [];
  const printCalls = [];
  let confirmResponse = opts.confirmResponse !== undefined ? opts.confirmResponse : true;
  let storeSetInterceptor = opts.storeSetInterceptor; // (key, value) => false to refuse

  const documentStub = {
    title: 'Luminosity Invoices (test)',
    createElement(tag) { return makeElement(tag); },
    getElementById(id) {
      if (!byId.has(id)) byId.set(id, makeElement('div', id));
      return byId.get(id);
    },
    querySelector(sel) {
      if (!docSelectors.has(sel)) docSelectors.set(sel, makeElement('div'));
      return docSelectors.get(sel);
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {}
  };
  documentStub.body = makeElement('body');

  const localStorageStub = createStorageStub();
  const sessionStorageStub = createStorageStub();

  const studioStore = new Map();
  const seqCounters = new Map();
  const StudioDB = {
    state: { status: 'connected' },
    _store: studioStore,
    _clients: [],
    _projects: [],
    async storeGet(key) { return studioStore.has(key) ? studioStore.get(key) : null; },
    async storeSet(key, value) {
      if (typeof storeSetInterceptor === 'function' && storeSetInterceptor(key, value) === false) {
        return false;
      }
      studioStore.set(key, String(value));
      return true;
    },
    async storeDelete(key) { studioStore.delete(key); return true; },
    async listAllKeys() { return [...studioStore.keys()]; },
    async nextInvoiceSeq(key) {
      const n = (seqCounters.get(key) || 0) + 1;
      seqCounters.set(key, n);
      return n;
    },
    async replaceInvoiceKV(obj) {
      studioStore.clear();
      for (const [k, v] of Object.entries(obj || {})) studioStore.set(k, String(v));
      return { cloudSynced: true };
    },
    async loadClients() { return StudioDB._clients; },
    async loadProjects() { return StudioDB._projects; },
    updateDOMStatusIndicators() {}
  };

  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    localStorage: localStorageStub,
    sessionStorage: sessionStorageStub,
    document: documentStub,
    location: { href: '', reloads: 0, replaced: null, reload() { sandbox.location.reloads += 1; }, replace(url) { sandbox.location.replaced = url; } },
    navigator: { userAgent: 'node-test' },
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener() {},
    removeEventListener() {},
    print() { printCalls.push(1); },
    confirm(msg) { confirms.push(msg); return confirmResponse; },
    alert(msg) { alerts.push(msg); },
    LuminosityAuth: {
      getUserStorageKey(baseKey) { return 'user-alpha::' + baseKey; },
      ensureUserCacheIsolation() {}
    },
    StudioDB,
    Blob: class BlobStub {
      constructor(parts, opts2) {
        this.parts = parts || [];
        this.type = (opts2 && opts2.type) || '';
        blobs.push(this);
      }
      async text() { return this.parts.join(''); }
    },
    URL: {
      createObjectURL(blob) { const u = 'blob:mock/' + blobs.length; if (blob) blob.url = u; return u; },
      revokeObjectURL() {}
    }
  };
  sandbox.window = sandbox;

  const ctx = vm.createContext(sandbox);
  runScripts(ctx, INVOICES_SCRIPTS);

  return {
    ctx,
    sandbox,
    window: sandbox,
    document: documentStub,
    timers,
    byId,
    studio: StudioDB,
    localStorage: localStorageStub,
    sessionStorage: sessionStorageStub,
    confirms,
    alerts,
    blobs,
    printCalls,
    el(id) { return documentStub.getElementById(id); },
    setConfirmResponse(v) { confirmResponse = v; },
    setStoreSetInterceptor(fn) { storeSetInterceptor = fn; },
    kv(key) { return studioStore.has(key) ? studioStore.get(key) : null; },
    kvJson(key) { const raw = studioStore.get(key); return raw === undefined ? null : JSON.parse(raw); },
    async drain(rounds) { await drainMicrotasks(rounds || 20); },
    async waitForHydration() {
      for (let i = 0; i < 200; i++) {
        await drainMicrotasks(4);
        const idEl = byId.get('invoiceIdInput');
        if (idEl && idEl.value) return idEl.value;
      }
      throw new Error('Invoice page did not hydrate: invoiceIdInput.value was never set');
    }
  };
}

function localTodayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function localTodayDisplay() {
  const d = new Date();
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

// ---------------------------------------------------------------------------
// Task 1 (tracer): boot the page end to end and save one invoice.
// ---------------------------------------------------------------------------

test('boots the invoice page in vm and saves one invoice end to end', async () => {
  const h = createInvoiceHarness();
  const invoiceId = await h.waitForHydration();

  // Generated id shape: 3 month letters + 2-digit seq + 2 random digits.
  assert.match(invoiceId, /^[A-Z]{3}\d{4}$/, 'generated invoice id shape');

  // The four page globals the split must preserve.
  assert.equal(typeof h.window.updateMobileSheetScale, 'function');
  assert.equal(typeof h.window.setMobileMode, 'function');
  assert.equal(typeof h.window.flushPendingDraftSave, 'function');
  assert.equal(typeof h.window.slideTransitionToTracker, 'function');

  // Drive the form through element events only: qty, price, discount, advance.
  const itemsContainer = h.el('itemsContainer');
  const qtyInput = itemsContainer.querySelectorAll('.item-qty')[0];
  const priceInput = itemsContainer.querySelectorAll('.item-price')[0];
  assert.ok(qtyInput && priceInput, 'item rows rendered with qty and price inputs');

  qtyInput.value = '2';
  qtyInput.dispatch('input', { target: qtyInput });
  priceInput.value = '500';
  priceInput.dispatch('input', { target: priceInput });

  const billNameInput = h.el('billName');
  billNameInput.value = 'Fictional Client Co';
  billNameInput.dispatch('input', { target: billNameInput });

  const discountInput = h.el('invoiceDiscount');
  discountInput.value = '50';
  discountInput.dispatch('input', { target: discountInput });

  const advanceInput = h.el('invoiceAdvance');
  advanceInput.value = '20';
  advanceInput.dispatch('input', { target: advanceInput });

  // Save through the button click.
  const saveBtn = h.el('btnSaveInvoice');
  saveBtn.dispatch('click', { target: saveBtn });
  await h.drain();

  // History summary: total = subtotal (2 * 500) - discount (50) - advance (20).
  const history = h.kvJson('invoice-history');
  assert.ok(Array.isArray(history) && history.length === 1, 'one history entry stored');
  assert.equal(history[0].id, invoiceId);
  assert.equal(history[0].total, 930);
  assert.equal(history[0].billName, 'Fictional Client Co');
  assert.equal(history[0].dateIso, localTodayISO());
  assert.equal(history[0].dateDisplay, localTodayDisplay());

  // Full invoice payload under invoice:ID.
  const saved = h.kvJson('invoice:' + invoiceId);
  assert.ok(saved, 'invoice:ID payload stored');
  assert.equal(saved.id, invoiceId);
  assert.equal(String(saved.items[0].qty), '2');
  assert.equal(String(saved.items[0].price), '500');
  assert.equal(String(saved.discount), '50');
  assert.equal(String(saved.advance), '20');

  // Sidebar summary reflects the save.
  assert.equal(h.el('sidebarDbCount').textContent, '1 invoice');
  assert.ok(h.el('sidebarDbTotal').textContent.includes('930'), 'sidebar total includes 930');

  // Save button acknowledged the save.
  assert.equal(saveBtn.textContent, 'Saved');
});
