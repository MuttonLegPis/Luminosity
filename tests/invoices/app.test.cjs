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
    click() { el.dispatch('click', { target: el }); },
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
  // Faithful DOM behaviour: assigning textContent wipes child elements.
  let _textContent = '';
  Object.defineProperty(el, 'textContent', {
    get() { return _textContent; },
    set(v) { _textContent = String(v); el.children.length = 0; }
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
    },
    fireMatching(ms) {
      const i = pending.findIndex(t => t.ms === Number(ms));
      if (i < 0) return false;
      const [t] = pending.splice(i, 1);
      t.fn();
      return true;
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
  const createdElements = [];
  let confirmResponse = opts.confirmResponse !== undefined ? opts.confirmResponse : true;
  let storeSetInterceptor = opts.storeSetInterceptor; // (key, value) => false to refuse

  const documentStub = {
    title: 'Luminosity Invoices (test)',
    createElement(tag) {
      const el = makeElement(tag);
      createdElements.push(el);
      return el;
    },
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
  if (opts.mobile !== undefined) {
    const matchesMobile = Boolean(opts.mobile);
    sandbox.innerWidth = matchesMobile ? 390 : 1440;
    sandbox.matchMedia = (query) => ({
      matches: matchesMobile && String(query).includes('768px'),
      media: String(query),
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    });
  }
  sandbox.window = sandbox;

  // Pre-load seeding so init() sees the same starting state a real page load would.
  if (opts.seedStudio) {
    for (const [k, v] of Object.entries(opts.seedStudio)) studioStore.set(k, String(v));
  }
  if (opts.seedLocalStorage) {
    for (const [k, v] of Object.entries(opts.seedLocalStorage)) localStorageStub.setItem(k, String(v));
  }
  if (opts.seedSessionStorage) {
    for (const [k, v] of Object.entries(opts.seedSessionStorage)) sessionStorageStub.setItem(k, String(v));
  }

  const ctx = vm.createContext(sandbox);
  if (Array.isArray(opts.random)) {
    // Deterministic Math.random inside the vm realm (invoice id suffixes, item keys).
    sandbox.__rndQueue = opts.random.slice();
    vm.runInContext(
      'Math.random = function () { return window.__rndQueue.length ? window.__rndQueue.shift() : 0.5; };',
      ctx
    );
  }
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
    createdElements,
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

  // Generated id shape: 3 month letters + one leading random digit + 2-digit
  // sequence + one trailing random digit (sequence 1 on a fresh boot).
  assert.match(invoiceId, /^[A-Z]{3}\d01\d$/, 'generated invoice id shape');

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

  // D-01: the id is stored bare and shown on the sheet with '#'.
  assert.ok(!invoiceId.includes('#'), 'stored id carries no #');
  assert.equal(h.el('metaId').textContent, '#' + invoiceId, 'sheet shows # plus the id');
  // The entry carries the generation provenance copied from invoice.idSeq.
  assert.equal(history[0].seqMonth, localTodayISO().slice(0, 7));
  assert.equal(history[0].seq, 1, 'fresh boot numbers at sequence 1');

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

// ---------------------------------------------------------------------------
// Task 2: characterization of current behaviour. Surprising assertions are
// marked PINNED (current defect pinned as-is for Phases 12-14) and listed in
// the phase SUMMARY.
// ---------------------------------------------------------------------------

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function setField(h, id, value) {
  const el = h.el(id);
  el.value = value;
  el.dispatch('input', { target: el });
}

function historyEntry(id, total) {
  return { id, total, billName: 'Seed', dateIso: '2026-01-01', dateDisplay: '1/1/2026', project: '', savedAt: 1 };
}

function seqEntry(mon, monKey, seq) {
  return {
    id: `${mon}3${String(seq).padStart(2, '0')}1`, total: 1, billName: 'Seed',
    dateIso: localTodayISO(), dateDisplay: localTodayDisplay(), project: '', savedAt: 1,
    seq: seq, seqMonth: monKey
  };
}

test('invoice id retry lands on a fresh suffix when the first candidate collides', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const h = createInvoiceHarness({
    // Queue: item key, then lead+tail per attempt. The first attempt builds
    // MON4012 (lead 4, tail 2) and collides; the second (lead 7, tail 5) is free.
    random: [0.1, 0.42, 0.25, 0.75, 0.55],
    seedStudio: { 'invoice-history': JSON.stringify([historyEntry(`${mon}4012`, 1)]) }
  });
  const id = await h.waitForHydration();
  assert.equal(id, `${mon}7015`);
});

test('invoice id moves to the next sequence when all 10 random attempts collide', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const monKey = localTodayISO().slice(0, 7);
  // Queue: item key, then ten lead+tail pairs that all build MON4012 (lead 4,
  // tail 2), then a free pair for sequence 02 (lead 7, tail 5).
  const random = [0.1];
  for (let i = 0; i < 10; i++) random.push(0.42, 0.25);
  random.push(0.75, 0.55);
  const h = createInvoiceHarness({
    random,
    seedStudio: { 'invoice-history': JSON.stringify([historyEntry(`${mon}4012`, 5)]) }
  });
  const id = await h.waitForHydration();
  // Ten collisions on sequence 01 move numbering to sequence 02 — the
  // duplicate id is never returned.
  assert.equal(id, `${mon}7025`);
  // The sequence used differs from the counter value, so it is stored.
  assert.equal(h.kv('seq:' + monKey), '2');
});

test('history seq 6 for this month gives sequence 07 and raises the stored counter to 7', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const monKey = localTodayISO().slice(0, 7);
  const h = createInvoiceHarness({
    // Item key, then lead 4 and tail 5 for sequence 07.
    random: [0.1, 0.42, 0.55],
    seedStudio: { 'invoice-history': JSON.stringify([seqEntry(mon, monKey, 6)]) }
  });
  const id = await h.waitForHydration();
  assert.equal(id, `${mon}4075`, 'MON + d + 07 + d');
  assert.equal(h.kv('seq:' + monKey), '7', 'stored counter raised to the sequence used');
});

test('history seq 98 gives sequence 99 with one leading digit; seq 99 gives sequence 100 with two', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const monKey = localTodayISO().slice(0, 7);
  const h98 = createInvoiceHarness({
    random: [0.1, 0.42, 0.55],
    seedStudio: { 'invoice-history': JSON.stringify([seqEntry(mon, monKey, 98)]) }
  });
  assert.equal(await h98.waitForHydration(), `${mon}4995`, 'MON + d + 99 + d');

  const h99 = createInvoiceHarness({
    random: [0.1, 0.42, 0.55],
    seedStudio: { 'invoice-history': JSON.stringify([seqEntry(mon, monKey, 99)]) }
  });
  assert.equal(await h99.waitForHydration(), `${mon}421005`, 'MON + dd + 100 + d');
});

test('old-style id dated this month with no seq field gives next sequence 13', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const h = createInvoiceHarness({
    random: [0.1, 0.42, 0.55],
    seedStudio: {
      'invoice-history': JSON.stringify([{
        id: `${mon}1234`, total: 1, billName: 'Seed', dateIso: localTodayISO(),
        dateDisplay: localTodayDisplay(), project: '', savedAt: 1
      }])
    }
  });
  // The old shape reads MON + 12 + 34: sequence 12 counts, next is 13.
  assert.equal(await h.waitForHydration(), `${mon}4135`);
});

test('new-format entry carrying seq 7 gives next sequence 8, not the old-shape read', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const monKey = localTodayISO().slice(0, 7);
  const h = createInvoiceHarness({
    random: [0.1, 0.42, 0.55],
    seedStudio: {
      'invoice-history': JSON.stringify([{
        id: `${mon}4072`, total: 1, billName: 'Seed', dateIso: localTodayISO(),
        dateDisplay: localTodayDisplay(), project: '', savedAt: 1, seq: 7, seqMonth: monKey
      }])
    }
  });
  // The seq field wins over the old-shape read of the same digits (40 → 41).
  assert.equal(await h.waitForHydration(), `${mon}4085`);
});

test('history seq values that are not safe integers are ignored for numbering', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const base = { total: 1, billName: 'Seed', dateIso: '2020-01-01', dateDisplay: '1/1/2020', project: '', savedAt: 1 };
  const h = createInvoiceHarness({
    random: [0.1, 0.42, 0.55],
    seedStudio: {
      'invoice-history': JSON.stringify([
        Object.assign({ id: `${mon}0001`, seq: 'abc', seqMonth: '2020-01' }, base),
        Object.assign({ id: `${mon}0002`, seq: 2.5, seqMonth: '2020-01' }, base),
        Object.assign({ id: `${mon}0003`, seq: 99, seqMonth: '1999-01' }, base)
      ])
    }
  });
  // Nothing counts: numbering stays at sequence 01.
  assert.equal(await h.waitForHydration(), `${mon}4015`);
});

test('saving under a fresh id leaves existing history entries byte-identical', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const seedA = historyEntry(`${mon}0101`, 11);
  const seedB = historyEntry(`${mon}0102`, 22);
  const h = createInvoiceHarness({
    seedStudio: { 'invoice-history': JSON.stringify([seedA, seedB]) }
  });
  await h.waitForHydration();
  setField(h, 'billName', 'Fresh Client');
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();
  const history = h.kvJson('invoice-history');
  assert.equal(history.length, 3, 'new entry unshifted ahead of the seeds');
  assert.equal(JSON.stringify(history[1]), JSON.stringify(seedA), 'first seed untouched');
  assert.equal(JSON.stringify(history[2]), JSON.stringify(seedB), 'second seed untouched');
});

test('money fields coerce via Number()||0; Total Due label with discount/advance; negatives allowed', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const items = h.el('itemsContainer');
  const qty = items.querySelectorAll('.item-qty')[0];
  const price = items.querySelectorAll('.item-price')[0];
  qty.value = 'abc'; // garbage → Number()||0 → 0
  qty.dispatch('input', { target: qty });
  price.value = '12.34';
  price.dispatch('input', { target: price });

  // No discount/advance yet → plain "Total" row.
  assert.ok(h.el('subtotalsBlock').innerHTML.includes('>Total<'), 'plain Total label without discount/advance');

  setField(h, 'invoiceDiscount', '50');
  setField(h, 'invoiceAdvance', '20');
  assert.ok(h.el('subtotalsBlock').innerHTML.includes('Total Due'), 'Total Due label once discount/advance exist');

  // Garbage qty zeroes the line; discount+advance drive the total negative.
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();
  let history = h.kvJson('invoice-history');
  assert.equal(history[0].total, -70, 'total = 0*12.34 - 50 - 20');
  const saved = h.kvJson('invoice:' + history[0].id);
  assert.equal(saved.items[0].qty, 'abc', 'raw input string is stored; coercion happens at compute time');

  // Decimals: valid qty restores a fractional subtotal shown with 2 decimals,
  // label flips back to "Total", and the second save lands under a new id
  // without touching the first entry (D-02).
  qty.value = '2';
  qty.dispatch('input', { target: qty });
  setField(h, 'invoiceDiscount', '0');
  setField(h, 'invoiceAdvance', '0');
  assert.ok(h.el('subtotalsBlock').innerHTML.includes('24.68'), 'fractional subtotal rendered with decimals');
  assert.ok(h.el('subtotalsBlock').innerHTML.includes('>Total<'), 'label back to Total without discount/advance');
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();
  history = h.kvJson('invoice-history');
  assert.equal(history.length, 2, 'second save appends under a new id instead of replacing');
  assert.notEqual(history[0].id, history[1].id, 'the two entries have distinct ids');
  assert.equal(history[1].total, -70, 'first entry untouched');
  assert.ok(Math.abs(history[0].total - 24.68) < 1e-9, 'decimal total stored');
});

test('hand-typed id that already exists is replaced on save with a visible new id', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const existing = `${mon}0142`;
  const h = createInvoiceHarness({
    random: [0.1, 0.42, 0.55],
    seedStudio: { 'invoice-history': JSON.stringify([historyEntry(existing, 5)]) }
  });
  await h.waitForHydration();
  setField(h, 'invoiceIdInput', existing);
  h.el('btnSaveInvoice').textContent = 'Save Invoice';
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();
  const history = h.kvJson('invoice-history');
  const newId = history[0].id;
  assert.notEqual(newId, existing, 'the colliding id was replaced');
  assert.equal(history.length, 2, 'old entry kept, new one unshifted');
  assert.equal(history[1].id, existing, 'old entry untouched');
  assert.equal(h.el('invoiceIdInput').value, newId, 'id field shows the new id');
  assert.equal(h.el('metaId').textContent, '#' + newId, 'sheet shows the new id');
  assert.equal(h.el('chipId').textContent, newId, 'chip shows the new id');
  assert.equal(h.el('btnSaveInvoice').textContent, 'Saved as #' + newId, 'confirmation names the new id');
});

test('cloud-refused save flashes Saved Locally with the regenerated id', async () => {
  const mon = MONTHS[new Date().getMonth()];
  const existing = `${mon}0142`;
  const h = createInvoiceHarness({
    random: [0.1, 0.42, 0.55],
    seedStudio: { 'invoice-history': JSON.stringify([historyEntry(existing, 5)]) }
  });
  await h.waitForHydration();
  setField(h, 'invoiceIdInput', existing);
  h.setStoreSetInterceptor((key) => (key === 'invoice-history' ? false : undefined));
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();
  const localIndex = JSON.parse(h.localStorage.getItem('user-alpha::invoiceApp:invoice-history'));
  const newId = localIndex[0].id;
  assert.notEqual(newId, existing, 'the colliding id was replaced');
  assert.equal(h.el('btnSaveInvoice').textContent, 'Saved Locally as #' + newId);
  assert.equal(h.el('invoiceIdInput').value, newId, 'the form still shows the regenerated id');
  assert.equal(h.el('invoiceStatusNotice').hidden, false, 'notice shown on local-only save');
  assert.equal(h.el('invoiceStatusNotice').classList.contains('is-warning'), true, 'notice uses warning style');
  assert.ok(h.el('invoiceStatusNotice').textContent.includes('saved on this device only'), 'notice explains device-only save');
  assert.ok(h.el('invoiceStatusNotice').textContent.includes('#' + newId), 'notice names the regenerated id');
});

test('total save failure flashes Not saved and shows error notice', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  h.setStoreSetInterceptor(() => false);
  const origSetItem = h.localStorage.setItem;
  h.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  try {
    h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
    await h.drain();
    assert.equal(h.el('btnSaveInvoice').textContent, 'Not saved');
    assert.equal(h.el('invoiceStatusNotice').hidden, false, 'error notice visible');
    assert.equal(h.el('invoiceStatusNotice').classList.contains('is-error'), true, 'notice uses error style');
    assert.ok(h.el('invoiceStatusNotice').textContent.includes('Invoice could not be saved'), 'notice explains save failure');
    const direct = await h.window.InvoiceStudio.saveCurrentInvoiceToHistory();
    assert.equal(direct, 'failed', 'direct call returns failed when cloud and local storage fail');
  } finally {
    h.localStorage.setItem = origSetItem;
  }
});

test('saveCurrentInvoiceToHistory returns 3-state status across all outcomes', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();

  // Normal save -> 'saved'
  assert.equal(await h.window.InvoiceStudio.saveCurrentInvoiceToHistory(), 'saved');

  // Unchanged reprint -> 'saved'
  assert.equal(await h.window.InvoiceStudio.saveCurrentInvoiceToHistory({ reuseUnchanged: true }), 'saved');

  // Cloud refused, localStorage succeeds -> 'savedLocally'
  setField(h, 'billName', 'Offline Client');
  h.setStoreSetInterceptor((key) => (key === 'invoice-history' ? false : undefined));
  assert.equal(await h.window.InvoiceStudio.saveCurrentInvoiceToHistory(), 'savedLocally');

  // Both fail -> 'failed'
  setField(h, 'billName', 'Lost Client');
  h.setStoreSetInterceptor(() => false);
  const origSetItem = h.localStorage.setItem;
  h.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  try {
    assert.equal(await h.window.InvoiceStudio.saveCurrentInvoiceToHistory(), 'failed');
  } finally {
    h.localStorage.setItem = origSetItem;
  }

  // Empty id -> 'failed'
  h.setStoreSetInterceptor(null);
  setField(h, 'invoiceIdInput', '   ');
  assert.equal(await h.window.InvoiceStudio.saveCurrentInvoiceToHistory(), 'failed');
});

test('btnPrint and btnExportPdf show error notice when save throws but still run output', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  let pdfSaved = false;
  h.window.html2pdf = function () {
    const chain = {
      set() { return chain; },
      from() { return chain; },
      async save() { pdfSaved = true; }
    };
    return chain;
  };
  h.setStoreSetInterceptor(() => { throw new Error('network down'); });

  h.el('btnPrint').dispatch('click', { target: h.el('btnPrint') });
  await h.drain();
  assert.equal(h.printCalls.length, 1, 'btnPrint still prints after save throws');
  assert.equal(h.el('invoiceStatusNotice').hidden, false, 'notice visible after print save error');
  assert.equal(h.el('invoiceStatusNotice').classList.contains('is-error'), true, 'print save error uses is-error');

  h.el('invoiceStatusNotice').hidden = true;
  h.el('btnExportPdf').dispatch('click', { target: h.el('btnExportPdf') });
  await h.drain(10);
  assert.ok(h.timers.fireMatching(80), 'export delay timer fired');
  await h.drain(20);
  assert.equal(pdfSaved, true, 'btnExportPdf still runs html2pdf after save throws');
  assert.equal(h.el('invoiceStatusNotice').hidden, false, 'notice visible after export save error');
  assert.equal(h.el('invoiceStatusNotice').classList.contains('is-error'), true, 'export save error uses is-error');
});

test('exportInvoiceAsPDF fallback notice does not blame mobile browser', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  h.window.html2pdf = function () {
    const chain = {
      set() { return chain; },
      from() { return chain; },
      async save() { throw new Error('canvas boom'); }
    };
    return chain;
  };
  h.el('btnExportPdf').dispatch('click', { target: h.el('btnExportPdf') });
  await h.drain(10);
  assert.ok(h.timers.fireMatching(80), 'export delay timer fired');
  await h.drain(20);
  assert.equal(
    h.el('invoiceStatusNotice').textContent,
    'PDF export failed in this browser. Opening the print dialog instead.'
  );
  assert.equal(
    h.el('invoiceStatusNotice').textContent.toLowerCase().includes('mobile browser'),
    false,
    'fallback copy must not blame mobile browser'
  );
  assert.equal(h.printCalls.length, 1, 'fallback still calls clean print');
});

test('two save clicks before the first finishes add one entry', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const btn = h.el('btnSaveInvoice');
  btn.dispatch('click', { target: btn });
  assert.equal(btn.disabled, true, 'button disables for the duration of the save');
  btn.dispatch('click', { target: btn });
  await h.drain();
  assert.equal(h.kvJson('invoice-history').length, 1, 'the second click was ignored while the save ran');
  assert.equal(btn.disabled, false, 'button re-enabled after the save');
});

test('button label returns to its original text after two flashes within 1400ms', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const btn = h.el('btnSaveInvoice');
  btn.textContent = 'Save Invoice';
  btn.dispatch('click', { target: btn });
  await h.drain();
  assert.equal(btn.textContent, 'Saved', 'first save flashes Saved (id unchanged)');
  btn.dispatch('click', { target: btn });
  await h.drain();
  assert.ok(btn.textContent.startsWith('Saved as #'), 'second save flashes the regenerated id');
  assert.ok(h.timers.fireMatching(1400), 'first restore timer fired');
  assert.ok(h.timers.fireMatching(1400), 'second restore timer fired');
  assert.equal(btn.textContent, 'Save Invoice', 'label restored from the stored original');
});

test('print twice on an unchanged invoice keeps one entry and the same id', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const id = h.el('invoiceIdInput').value;
  h.el('btnPrint').dispatch('click', { target: h.el('btnPrint') });
  await h.drain();
  assert.equal(h.kvJson('invoice-history').length, 1, 'first print saves the invoice');
  h.el('btnPrint').dispatch('click', { target: h.el('btnPrint') });
  await h.drain();
  const history = h.kvJson('invoice-history');
  assert.equal(history.length, 1, 'second print of the unchanged invoice adds nothing');
  assert.equal(history[0].id, id, 'same id');
  assert.equal(h.el('invoiceIdInput').value, id, 'id field unchanged');
  assert.equal(h.printCalls.length, 2, 'both prints reached the printer');
});

test('edit then print saves under a new id and shows the Saved as notice', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const firstId = h.el('invoiceIdInput').value;
  h.el('btnPrint').dispatch('click', { target: h.el('btnPrint') });
  await h.drain();
  setField(h, 'billName', 'Edited Client');
  h.el('btnPrint').dispatch('click', { target: h.el('btnPrint') });
  await h.drain();
  const history = h.kvJson('invoice-history');
  assert.equal(history.length, 2, 'the edited invoice is saved again');
  assert.notEqual(history[0].id, firstId, 'under a new id');
  assert.equal(history[1].id, firstId, 'first entry kept');
  assert.equal(h.el('invoiceIdInput').value, history[0].id, 'field shows the new id');
  assert.equal(h.el('invoiceStatusNotice').textContent, 'Saved as #' + history[0].id, 'notice names the new id');
});

test('loaded invoice exports under its own id without a new entry', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const originalId = h.el('invoiceIdInput').value;
  setField(h, 'billName', 'Loaded Client');
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();

  // Load the saved invoice back from the Database view.
  const search = h.el('dbSearch');
  search.value = 'Loaded';
  search.dispatch('input', { target: search });
  await h.drain();
  const loadBtn = h.el('dbTableBody').querySelectorAll('[data-load]')[0];
  assert.ok(loadBtn, 'load button rendered');
  loadBtn.dispatch('click', { target: loadBtn });
  await h.drain();
  assert.equal(h.el('invoiceIdInput').value, originalId, 'load keeps the stored id');

  // Export PDF: identical to the saved copy, so no new entry and its own id.
  let capturedOpts = null;
  h.window.html2pdf = function () {
    return {
      set(opts) { capturedOpts = opts; return { from: () => ({ save: () => Promise.resolve() }) }; }
    };
  };
  h.el('btnExportPdf').dispatch('click', { target: h.el('btnExportPdf') });
  await h.drain(10);
  assert.ok(h.timers.fireMatching(80), 'export delay timer fired');
  await h.drain(20);
  assert.ok(capturedOpts, 'html2pdf().set() invoked');
  assert.equal(capturedOpts.filename, `${originalId} - Loaded Client.pdf`, 'exports under its own id');
  assert.equal(h.kvJson('invoice-history').length, 1, 'no new entry for the unchanged copy');
});

test('print queued behind an unfinished save produces one entry', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const id = h.el('invoiceIdInput').value;
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  h.el('btnPrint').dispatch('click', { target: h.el('btnPrint') });
  await h.drain();
  const history = h.kvJson('invoice-history');
  assert.equal(history.length, 1, 'save and print together produce one entry');
  assert.equal(history[0].id, id, 'under the current id');
  assert.equal(h.printCalls.length, 1, 'the print still ran');
});

test('history is newest-first and drops entries past 500 with storeDelete', async () => {
  const seed = {};
  const entries = [];
  for (let i = 0; i < 500; i++) {
    const id = 'SEED' + String(i).padStart(4, '0');
    entries.push(historyEntry(id, 1));
    seed['invoice:' + id] = JSON.stringify({ id, items: [{ description: 'x', qty: 1, price: 1 }], discount: 0, advance: 0, date: '2026-01-01', billName: 'Seed' });
  }
  seed['invoice-history'] = JSON.stringify(entries);
  const h = createInvoiceHarness({ seedStudio: seed });
  await h.waitForHydration();
  setField(h, 'billName', 'Fresh Client');
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();
  const history = h.kvJson('invoice-history');
  assert.equal(history.length, 500, 'index capped at MAX_HISTORY=500');
  assert.equal(history[0].billName, 'Fresh Client', 'newest entry first');
  assert.equal(history[1].id, 'SEED0000', 'seed order preserved behind the new entry');
  assert.equal(history[499].id, 'SEED0498', 'tail shifted down after the drop');
  assert.equal(h.kv('invoice:SEED0499'), null, 'storeDelete removed the dropped (last) invoice payload');
  assert.ok(h.kv('invoice:' + history[0].id), 'new invoice payload stored');
});

test('database delete honors confirm; cancelling keeps the invoice', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  setField(h, 'billName', 'Delete Me');
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();
  const id = h.kvJson('invoice-history')[0].id;

  // Render the database table through the search box binding.
  const search = h.el('dbSearch');
  search.value = 'Delete';
  search.dispatch('input', { target: search });
  await h.drain();
  const delBtn = h.el('dbTableBody').querySelectorAll('[data-del]')[0];
  assert.ok(delBtn, 'delete button rendered');
  assert.equal(delBtn.dataset.del, id);

  h.setConfirmResponse(false);
  delBtn.dispatch('click', { target: delBtn });
  await h.drain();
  assert.ok(h.confirms.length === 1 && h.confirms[0].includes(id), 'confirm asked with the invoice id');
  assert.ok(h.kv('invoice:' + id), 'cancel keeps the payload');

  h.setConfirmResponse(true);
  delBtn.dispatch('click', { target: delBtn });
  await h.drain();
  assert.equal(h.kv('invoice:' + id), null, 'confirmed delete removes the payload');
  assert.equal(h.kvJson('invoice-history').length, 0, 'history entry removed');
});

test('settings merge onto defaults; unsafe logo data URLs rejected, safe ones kept', async () => {
  const safeLogo = 'data:image/png;base64,AAAA';
  const h = createInvoiceHarness({
    seedStudio: { settings: JSON.stringify({ currency: '€', companyName: 'Acme Fictions', logoDataUrl: safeLogo }) }
  });
  await h.waitForHydration();
  assert.equal(h.el('setCurrency').value, '€');
  assert.equal(h.el('setCompanyName').value, 'Acme Fictions');
  assert.ok(h.el('setTerms').value.includes('agreed project scope'), 'unset keys keep their defaults');
  const previewImg = h.el('settingsLogoPreview').children[0];
  assert.ok(previewImg && previewImg.src === safeLogo, 'safe png data URL rendered');

  // Unsafe data URL (text/html) is scrubbed on merge; preview falls back to the L box.
  const h2 = createInvoiceHarness({
    seedStudio: { settings: JSON.stringify({ logoDataUrl: 'data:text/html;base64,PHN2Zz4=' }) }
  });
  await h2.waitForHydration();
  const fallback2 = h2.el('settingsLogoPreview').children[0];
  assert.ok(fallback2 && fallback2.tagName === 'SPAN', 'unsafe logo falls back to the L box');
  assert.ok(fallback2.classList.contains('mono'), 'L box carries the mono style');
  assert.equal(fallback2.textContent, 'L');
});

test('settings autosave persists after 450ms and reports cloud sync status', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  setField(h, 'setCompanyName', 'Beta Studios');
  assert.equal(h.el('settingsSaveStatus').textContent, 'Saving…');
  assert.ok(h.timers.pending.some(t => t.ms === 450), '450ms autosave timer scheduled');
  h.timers.fireAll();
  await h.drain();
  assert.equal(h.kvJson('settings').companyName, 'Beta Studios');
  assert.equal(h.el('settingsSaveStatus').textContent, 'All changes synced to cloud');
});

test('INV-02: Remove logo clears the stored logo and both previews show the L box', async () => {
  const safeLogo = 'data:image/jpeg;base64,/9j/4AAQ';
  const h = createInvoiceHarness({
    seedStudio: { settings: JSON.stringify({ logoDataUrl: safeLogo }) }
  });
  await h.waitForHydration();
  h.el('btnRemoveLogo').dispatch('click', { target: h.el('btnRemoveLogo') });
  await h.drain();
  assert.equal(h.kvJson('settings').logoDataUrl, '', 'stored logo cleared');
  for (const id of ['settingsLogoPreview', 'logoBox']) {
    const box = h.el(id).children[0];
    assert.ok(box && box.tagName === 'SPAN', id + ' shows the L box, not a brand image');
    assert.ok(box.classList.contains('mono'), id + ' L box carries the mono style');
    assert.equal(box.textContent, 'L', id + ' L box text');
  }
});

test('INV-02: an empty logo renders the L box on the sheet and in settings (PDF clones the sheet)', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const sheetLogo = h.el('logoBox').children[0];
  assert.ok(sheetLogo && sheetLogo.tagName === 'SPAN', 'sheet logo box shows the L box');
  assert.ok(sheetLogo.classList.contains('mono'), 'sheet L box carries the mono style');
  assert.equal(sheetLogo.textContent, 'L');
  const preview = h.el('settingsLogoPreview').children[0];
  assert.ok(preview && preview.tagName === 'SPAN', 'settings preview shows the L box');
  assert.equal(preview.textContent, 'L');
});

test('CSV export prefixes formula-like cells and keeps finite numbers bare', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  setField(h, 'billName', '=SUM(A1:A9)');
  setField(h, 'projectDetails', '+danger');
  const items = h.el('itemsContainer');
  const qty = items.querySelectorAll('.item-qty')[0];
  const price = items.querySelectorAll('.item-price')[0];
  qty.value = '3';
  qty.dispatch('input', { target: qty });
  price.value = '100';
  price.dispatch('input', { target: price });
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();

  h.el('btnExportCsv').dispatch('click', { target: h.el('btnExportCsv') });
  await h.drain();

  assert.equal(h.blobs.length, 1, 'one blob created');
  const text = await h.blobs[0].text();
  assert.ok(text.startsWith('\uFEFF'), 'BOM prefix');
  assert.ok(text.includes('"\'=SUM(A1:A9)"'), 'formula cell quoted with leading apostrophe');
  assert.ok(text.includes("\"'+danger\""), 'plus-prefixed cell quoted with apostrophe');
  assert.ok(/,300,/.test(text), 'finite numeric cells stay bare (subtotal 300)');
  const anchor = h.createdElements.find(el => el.tagName === 'A' && el.download);
  assert.ok(anchor && anchor.download === `invoices-register-${localTodayISO()}.csv`, 'csv filename');
  assert.equal(h.blobs[0].type, 'text/csv;charset=utf-8;');
});

test('CSV export with no invoices flashes "No invoices" and creates no blob', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const btn = h.el('btnExportCsv');
  btn.dispatch('click', { target: btn });
  await h.drain();
  assert.equal(btn.textContent, 'No invoices');
  assert.equal(h.blobs.length, 0);
});

test('incoming handoff: newer stagedAt wins; staging keys cleared once the draft commits', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({
    seedLocalStorage: {
      [scopedKey]: JSON.stringify({ title: 'LS Version', stagedAt: 100, payment: 100 })
    },
    seedSessionStorage: {
      'invoiceApp:incoming_project': JSON.stringify({ title: 'SS Version', stagedAt: 200, payment: 200 })
    }
  });
  await h.waitForHydration();
  assert.equal(h.el('billName').value, 'SS Version', 'sessionStorage copy (newer stagedAt) wins');
  assert.equal(h.el('projectDetails').value, 'SS Version', 'project falls back to title');
  assert.equal(h.localStorage.getItem(scopedKey), null, 'scoped localStorage staging cleared');
  assert.equal(h.sessionStorage.getItem('invoiceApp:incoming_project'), null, 'sessionStorage staging cleared');
  const draft = h.kvJson('invoice:draft');
  assert.ok(draft, 'staged draft committed to the store');
  assert.equal(draft.items[0].description, 'Studio & Production Services', 'description uses deliverables only, never project title');
  assert.equal(draft.items[0].price, 200);
});

test('incoming handoff maps the full tracker payload onto the invoice', async () => {
  const payload = {
    projectId: 'p-1',
    clientId: 'c-9',
    title: 'Neon Nights',
    clientName: 'Fictional Films',
    company: 'Fictional Films Pvt Ltd',
    phone: '+1 555 0100',
    email: 'billing@fictional.example',
    deliverables: '4 shoot days + edit',
    projectScope: 'Full post production',
    date: '2026-12-15',
    payment: '1500',
    paid: '300',
    stagedAt: 999
  };
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({ seedLocalStorage: { [scopedKey]: JSON.stringify(payload) } });
  await h.waitForHydration();
  assert.equal(h.el('billName').value, 'Fictional Films', 'clientName wins over title');
  assert.equal(h.el('billCompany').value, 'Fictional Films Pvt Ltd');
  assert.equal(h.el('billPhone').value, '+1 555 0100');
  assert.equal(h.el('billEmail').value, 'billing@fictional.example');
  assert.equal(h.el('projectDetails').value, 'Full post production', 'projectScope wins over deliverables/title');
  assert.equal(h.el('invoiceDate').value, '2026-12-15');
  const draft = h.kvJson('invoice:draft');
  assert.equal(draft.clientId, 'c-9');
  assert.equal(draft.items[0].description, '4 shoot days + edit', 'deliverables only without project title');
  assert.equal(draft.items[0].price, 1500, 'payment coerced to number');
  assert.equal(draft.advance, 300, 'paid becomes advance');
  assert.equal(draft.discount, 0);
  assert.match(h.el('invoiceIdInput').value, /^DEC\d01\d$/, 'fresh id for the staged month');
});

test('PINNED (INV-05): handoff with refusing cloud store still drafts locally and warns', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({
    seedLocalStorage: { [scopedKey]: JSON.stringify({ title: 'Offline Job', clientName: 'Offline Job', deliverables: 'Edit', payment: 500, stagedAt: 5 }) }
  });
  // The interceptor is installed synchronously, before init()'s first await
  // resolves, so it is in place when persistInvoiceDraft runs.
  h.setStoreSetInterceptor((key) => (key === 'invoice:draft' ? false : undefined));
  await h.waitForHydration();
  const notice = h.el('invoiceStatusNotice');
  assert.equal(notice.textContent, 'Cloud sync offline — staged invoice draft saved on this device.');
  assert.equal(notice.hidden, false);
  assert.ok(notice.classList.contains('is-warning'));
  assert.ok(h.localStorage.getItem('user-alpha::invoiceApp:invoice:draft'), 'draft written to scoped localStorage');
  assert.equal(h.el('settingsSaveStatus').textContent, 'Cloud sync offline — staged invoice draft saved on this device.');
});

test('PINNED (INV-05): every malformed staged payload is reported, cleared from both stores, and the page boots', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const corruptValues = ['{not json', '[]', 'null', '"x"', '{"payment":5}', ''];
  for (const bad of corruptValues) {
    const h = createInvoiceHarness({
      seedLocalStorage: { [scopedKey]: bad },
      seedSessionStorage: { 'invoiceApp:incoming_project': bad }
    });
    const id = await h.waitForHydration();
    assert.match(id, /^[A-Z]{3}\d01\d$/, 'fresh invoice boots with a generated id for ' + JSON.stringify(bad));
    assert.equal(h.el('billName').value, '', 'no handoff data applied for ' + JSON.stringify(bad));
    const notice = h.el('invoiceStatusNotice');
    assert.equal(
      notice.textContent,
      'The project sent from the Tracker could not be read, so nothing was imported. Send it again from the Tracker.',
      'fixed error text for ' + JSON.stringify(bad)
    );
    assert.ok(notice.classList.contains('is-error'), 'error styling for ' + JSON.stringify(bad));
    assert.equal(notice.hidden, false, 'notice is visible');
    assert.equal(h.localStorage.getItem(scopedKey), null, 'localStorage copy cleared');
    assert.equal(h.sessionStorage.getItem('invoiceApp:incoming_project'), null, 'sessionStorage copy cleared');
  }
});

test('a corrupt copy never hides a valid one: the valid payload applies and no error notice shows', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({
    seedLocalStorage: { [scopedKey]: '{not json' },
    seedSessionStorage: { 'invoiceApp:incoming_project': JSON.stringify({ title: 'Valid Copy', clientName: 'Valid Copy', deliverables: 'Edit', stagedAt: 10, payment: 50 }) }
  });
  await h.waitForHydration();
  const notice = h.el('invoiceStatusNotice');
  assert.equal(h.el('billName').value, 'Valid Copy', 'valid copy applies despite the corrupt localStorage copy');
  assert.equal(notice.classList.contains('is-error'), false, 'no error notice when a valid copy exists');
  assert.equal(notice.textContent, '', 'complete valid payload emits no warning');
  assert.ok(h.kvJson('invoice:draft'), 'staged draft committed');
});

test('the corrupt-handoff notice is sticky: no auto-hide timer and the close button dismisses it', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({ seedLocalStorage: { [scopedKey]: '{not json' } });
  await h.waitForHydration();
  const notice = h.el('invoiceStatusNotice');
  assert.equal(notice.hidden, false, 'notice visible');
  assert.ok(!h.timers.pending.some(t => t.ms === 5500), 'no auto-hide timer for the sticky notice');
  const closeBtn = notice.children[0];
  assert.ok(closeBtn, 'close button prepended to the notice');
  assert.equal(closeBtn.tagName, 'BUTTON');
  assert.ok(closeBtn.classList.contains('toast-close'), 'toast-close class');
  assert.equal(closeBtn.getAttribute('aria-label'), 'Dismiss notice');
  assert.equal(closeBtn.textContent, '×');
  closeBtn.dispatch('click', { target: closeBtn });
  assert.equal(notice.hidden, true, 'close button hides the notice');
});

test('a seeded draft is restored unchanged after a corrupt handoff', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({
    seedStudio: {
      'invoice:draft': JSON.stringify({
        id: 'NOV26071',
        date: '2026-11-05',
        billName: 'Draft Client',
        items: [{ key: 'k1', description: 'Draft line', qty: 1, price: 100 }],
        advance: 0,
        discount: 0
      })
    },
    seedLocalStorage: { [scopedKey]: '{not json' }
  });
  await h.waitForHydration();
  assert.equal(h.el('billName').value, 'Draft Client', 'seeded draft restored after the corrupt handoff');
  assert.ok(h.el('invoiceStatusNotice').classList.contains('is-error'), 'corrupt handoff still reported');
});

test('flushPendingDraftSave writes the pending draft and cancels the autosave timer', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const id = h.el('invoiceIdInput').value;
  const items = h.el('itemsContainer');
  const price = items.querySelectorAll('.item-price')[0];
  price.value = '75';
  price.dispatch('input', { target: price });
  assert.ok(h.timers.pending.some(t => t.ms === 1000), 'draft autosave timer pending');

  const flushed = await h.window.flushPendingDraftSave();
  assert.equal(flushed, true);
  assert.ok(!h.timers.pending.some(t => t.ms === 1000), 'pending timer cancelled');
  const draft = h.kvJson('invoice:draft');
  assert.equal(draft.id, id);
  assert.equal(String(draft.items[0].price), '75');

  // Second flush with no pending timer still writes (hydrated + id present).
  const flushed2 = await h.window.flushPendingDraftSave();
  assert.equal(flushed2, true);
  assert.ok(h.kv('invoice:draft'));
});

test('database load repopulates the form; duplicate gets a fresh id and today\'s date', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const originalId = h.el('invoiceIdInput').value;
  setField(h, 'billName', 'Alpha Client');
  h.el('btnSaveInvoice').dispatch('click', { target: h.el('btnSaveInvoice') });
  await h.drain();

  const search = h.el('dbSearch');
  search.value = 'Alpha';
  search.dispatch('input', { target: search });
  await h.drain();
  const tbody = h.el('dbTableBody');
  const loadBtn = tbody.querySelectorAll('[data-load]')[0];
  assert.ok(loadBtn, 'load button rendered');
  loadBtn.dispatch('click', { target: loadBtn });
  await h.drain();
  assert.equal(h.el('billName').value, 'Alpha Client');
  assert.equal(h.el('invoiceIdInput').value, originalId, 'load keeps the stored id');

  // Change the form, then duplicate from the register.
  setField(h, 'billName', 'ZZZ');
  const dupBtn = tbody.querySelectorAll('[data-dup]')[0];
  dupBtn.dispatch('click', { target: dupBtn });
  await h.drain();
  assert.equal(h.el('billName').value, 'Alpha Client', 'duplicate carries the saved client name');
  const dupId = h.el('invoiceIdInput').value;
  assert.notEqual(dupId, originalId, 'duplicate gets a fresh id');
  // Boot numbered 01 and the saved entry counts 1, so the duplicate numbers 02.
  assert.match(dupId, /^[A-Z]{3}\d02\d$/);
  assert.equal(h.el('invoiceDate').value, localTodayISO(), 'duplicate date reset to today');
});

test('PDF export names the file "ID - sanitized billName.pdf"; falls back to clean print without html2pdf', async () => {
  // html2pdf present: filename captured from .set() options.
  const h = createInvoiceHarness();
  await h.waitForHydration();
  const id = h.el('invoiceIdInput').value;
  setField(h, 'billName', 'A<B>&C!');
  let capturedOpts = null;
  h.window.html2pdf = function () {
    return {
      set(opts) { capturedOpts = opts; return { from: () => ({ save: () => Promise.resolve() }) }; }
    };
  };
  h.el('btnExportPdf').dispatch('click', { target: h.el('btnExportPdf') });
  await h.drain(10);
  assert.ok(h.timers.fireMatching(80), 'export delay timer fired');
  await h.drain(20);
  assert.ok(capturedOpts, 'html2pdf().set() invoked');
  assert.equal(capturedOpts.filename, `${id} - ABC.pdf`, 'non-word characters stripped from filename');

  // Empty sanitized name falls back to "invoice". The first export already
  // saved this invoice, so this export collides and regenerates: the filename
  // uses the id now in #invoiceIdInput.
  setField(h, 'billName', '!!!');
  const idBeforeSecond = h.el('invoiceIdInput').value;
  h.el('btnExportPdf').dispatch('click', { target: h.el('btnExportPdf') });
  await h.drain(10);
  assert.ok(h.timers.fireMatching(80));
  await h.drain(20);
  const currentId = h.el('invoiceIdInput').value;
  assert.notEqual(currentId, idBeforeSecond, 'the colliding save regenerated the id');
  assert.equal(capturedOpts.filename, `${currentId} - invoice.pdf`);
  assert.equal(h.printCalls.length, 0, 'no print fallback while html2pdf exists');

  // No html2pdf: window.print() with a temporarily retitled document.
  const h2 = createInvoiceHarness();
  await h2.waitForHydration();
  const id2 = h2.el('invoiceIdInput').value;
  setField(h2, 'billName', 'Print Client');
  h2.el('btnExportPdf').dispatch('click', { target: h2.el('btnExportPdf') });
  await h2.drain(10);
  assert.ok(h2.timers.fireMatching(80));
  await h2.drain(20);
  assert.equal(h2.document.title, `${id2} - Print Client`, 'title set for print');
  assert.equal(h2.printCalls.length, 1, 'window.print called once');
  h2.timers.fireMatching(1500);
  await h2.drain(5);
  assert.equal(h2.document.title, 'Luminosity Invoices (test)', 'title restored after 1500ms');
});

test('new invoice deletes the stored draft', async () => {
  const h = createInvoiceHarness({
    seedStudio: {
      'invoice:draft': JSON.stringify({
        id: 'OLD0101', billName: 'Old Draft', date: '2026-01-01',
        items: [{ description: 'x', qty: 1, price: 1 }], discount: 0, advance: 0
      })
    }
  });
  await h.waitForHydration();
  assert.equal(h.el('billName').value, 'Old Draft', 'draft loaded at boot');
  assert.equal(h.el('invoiceIdInput').value, 'OLD0101');

  h.el('btnNewInvoiceTop').dispatch('click', { target: h.el('btnNewInvoiceTop') });
  await h.drain();
  assert.equal(h.kv('invoice:draft'), null, 'stored draft deleted');
  assert.equal(h.el('billName').value, '', 'form cleared');
  // The draft kept its own id at boot, so this is the first generation: seq 01.
  assert.match(h.el('invoiceIdInput').value, /^[A-Z]{3}\d01\d$/, 'fresh id generated');
});

test('backup export bundles KV data minus diagnostic keys into a versioned payload', async () => {
  const h = createInvoiceHarness({
    seedStudio: {
      'invoice-history': JSON.stringify([{ id: 'X1', total: 2 }]),
      settings: JSON.stringify({ currency: '€' }),
      'diagnostic:write-test': 'ok-1',
      'diagnostic:last-load': '123',
      'incoming_project': '{"title":"leak"}'
    }
  });
  await h.waitForHydration();
  h.el('btnExportBackup').dispatch('click', { target: h.el('btnExportBackup') });
  await h.drain();
  assert.equal(h.blobs.length, 1, 'one blob created');
  const payload = JSON.parse(await h.blobs[0].text());
  assert.equal(payload.app, 'luminosity-studio-suite');
  assert.equal(payload.version, 7);
  assert.ok(!Number.isNaN(Date.parse(payload.exportedAt)), 'exportedAt is an ISO timestamp');
  assert.deepEqual(payload.projects, []);
  assert.deepEqual(payload.shoots, []);
  assert.deepEqual(payload.clients, []);
  assert.ok(payload.invoicesData['invoice-history'], 'KV data included');
  assert.ok(payload.data['settings']);
  assert.equal(payload.invoicesData['diagnostic:write-test'], undefined, 'diagnostic key excluded');
  assert.equal(payload.invoicesData['diagnostic:last-load'], undefined, 'diagnostic key excluded');
  assert.equal(payload.invoicesData['incoming_project'], undefined, 'staging key excluded');
  const anchor = h.createdElements.find(el => el.tagName === 'A' && el.download);
  assert.ok(anchor && anchor.download === `studio-backup-${localTodayISO()}.json`, 'backup filename');
});

test('PINNED (INV-05): slideTransitionToTracker navigates even when storage throws', async () => {
  const h = createInvoiceHarness();
  await h.waitForHydration();
  // Break both storage tiers so the draft flush cannot persist anywhere.
  h.studio.storeSet = async () => { throw new Error('quota exceeded'); };
  h.localStorage.setItem = () => { throw new Error('quota exceeded'); };

  const nav = h.window.slideTransitionToTracker();
  await h.drain(5);
  assert.ok(h.timers.fireMatching(380), 'navigation delay fired');
  await nav;
  await h.drain(5);
  assert.equal(h.sandbox.location.href, '/luminosity/tracker', 'navigation happens regardless of storage failure');
});

test('D-12: mobile with a staged incoming project opens on preview tab', async () => {
  const h = createInvoiceHarness({
    mobile: true,
    seedLocalStorage: {
      'user-alpha::invoiceApp:incoming_project': JSON.stringify({
        title: 'Commercial Shoot',
        clientName: 'Asha Mehta',
        payment: 45000,
        paid: 10000
      })
    }
  });
  await h.waitForHydration();
  await h.drain();
  assert.equal(h.document.body.getAttribute('data-mobile-mode'), 'preview');
  assert.equal(h.document.body.getAttribute('data-mobile-tab'), 'preview');
});

test('D-12: mobile with no staged project stays on controls (Edit tab)', async () => {
  const h = createInvoiceHarness({ mobile: true });
  await h.waitForHydration();
  await h.drain();
  assert.equal(h.document.body.getAttribute('data-mobile-mode'), 'controls');
  assert.equal(h.document.body.getAttribute('data-mobile-tab'), 'edit');
});

test('D-12: desktop with a staged incoming project stays on controls', async () => {
  const h = createInvoiceHarness({
    mobile: false,
    seedLocalStorage: {
      'user-alpha::invoiceApp:incoming_project': JSON.stringify({
        title: 'Desktop Shoot',
        clientName: 'Rohan',
        payment: 30000
      })
    }
  });
  await h.waitForHydration();
  await h.drain();
  assert.equal(h.document.body.getAttribute('data-mobile-mode'), 'controls');
});

test('D-12: mobile with a corrupt staged handoff stays on controls with mobile error notice', async () => {
  const h = createInvoiceHarness({
    mobile: true,
    seedLocalStorage: {
      'user-alpha::invoiceApp:incoming_project': '{corrupt-json'
    }
  });
  await h.waitForHydration();
  await h.drain();
  assert.equal(h.document.body.getAttribute('data-mobile-mode'), 'controls');
  assert.equal(
    h.el('invoiceStatusNotice').textContent,
    'Could not load project handoff data. Start a new invoice or retry from Tracker.'
  );
  assert.equal(h.el('invoiceStatusNotice').hidden, false);
});

test('D-10: clicking #mobileSaveBtn on mobile after hydration saves one entry to invoice-history', async () => {
  const h = createInvoiceHarness({ mobile: true });
  await h.waitForHydration();
  await h.drain();

  h.el('billName').value = 'Maya Rao';
  h.el('billName').dispatch('input', { target: h.el('billName') });
  h.el('mobileSaveBtn').click();
  await h.drain();

  const history = h.kvJson('invoice-history');
  assert.ok(Array.isArray(history) && history.length === 1, 'one invoice saved to history');
  assert.equal(history[0].billName, 'Maya Rao');
});

test('D-10: mobile action bar visibility tracks edit, preview, saved and defaults tabs', async () => {
  const h = createInvoiceHarness({ mobile: true });
  await h.waitForHydration();
  await h.drain();

  // Direct visit starts on Edit: Save and Preview visible only.
  assert.equal(h.el('mobileActionBar').hidden, false);
  assert.equal(h.el('mobileSaveBtn').hidden, false);
  assert.equal(h.el('mobilePreviewBtn').hidden, false);
  assert.equal(h.el('mobileNewBtn').hidden, true);
  assert.equal(h.el('mobilePrintBtn').hidden, true);
  assert.equal(h.el('mobileExportBtn').hidden, true);

  // Switch to Preview via #mobilePreviewBtn: New, Print, Export visible only.
  h.el('mobilePreviewBtn').click();
  assert.equal(h.el('mobileActionBar').hidden, false);
  assert.equal(h.el('mobileSaveBtn').hidden, true);
  assert.equal(h.el('mobilePreviewBtn').hidden, true);
  assert.equal(h.el('mobileNewBtn').hidden, false);
  assert.equal(h.el('mobilePrintBtn').hidden, false);
  assert.equal(h.el('mobileExportBtn').hidden, false);

  // Saved and Defaults hide the action bar completely.
  h.window.InvoiceStudio.showMobileTab('saved');
  assert.equal(h.el('mobileActionBar').hidden, true);
  h.window.InvoiceStudio.showMobileTab('defaults');
  assert.equal(h.el('mobileActionBar').hidden, true);
});

test('D-11: mobile delete uses #mobileConfirmSheet without native confirm; Keep preserves and Delete removes', async () => {
  const h = createInvoiceHarness({ mobile: true });
  await h.waitForHydration();
  await h.drain();

  setField(h, 'billName', 'Mobile Client');
  h.el('mobileSaveBtn').click();
  await h.drain();
  const id = h.kvJson('invoice-history')[0].id;

  h.window.InvoiceStudio.showMobileTab('saved');
  await h.drain();

  const delBtn = h.el('dbTableBody').querySelectorAll('[data-del]')[0];
  assert.ok(delBtn, 'delete button rendered');
  assert.equal(h.confirms.length, 0);

  // First tap: Keep Invoice leaves the invoice in history.
  delBtn.click();
  await h.drain(5);
  assert.equal(h.confirms.length, 0, 'native confirm is not called on mobile');
  assert.equal(h.el('mobileConfirmSheet').hidden, false, 'confirm sheet opened');
  assert.equal(h.el('mobileConfirmMsg').textContent, `Delete invoice #${id} from saved history?`);
  h.el('mobileConfirmKeepBtn').click();
  await h.drain();
  assert.equal(h.el('mobileConfirmSheet').hidden, true, 'confirm sheet closed');
  assert.equal(h.kvJson('invoice-history').length, 1, 'Keep Invoice preserves the invoice');

  // Second tap: Delete Invoice removes the invoice.
  const delBtn2 = h.el('dbTableBody').querySelectorAll('[data-del]')[0];
  delBtn2.click();
  await h.drain(5);
  h.el('mobileConfirmDeleteBtn').click();
  await h.drain();
  assert.equal(h.confirms.length, 0, 'still no native confirm on mobile');
  assert.equal(h.kvJson('invoice-history').length, 0, 'Delete Invoice removes the invoice');
});

test('D-11: desktop delete still calls native confirm with the current sentence', async () => {
  const h = createInvoiceHarness({ mobile: false });
  await h.waitForHydration();
  await h.drain();

  setField(h, 'billName', 'Desktop Client');
  h.el('btnSaveInvoice').click();
  await h.drain();
  const id = h.kvJson('invoice-history')[0].id;

  const search = h.el('dbSearch');
  search.value = 'Desktop';
  search.dispatch('input', { target: search });
  await h.drain();

  h.setConfirmResponse(false);
  const delBtn = h.el('dbTableBody').querySelectorAll('[data-del]')[0];
  delBtn.click();
  await h.drain();
  assert.equal(h.confirms.length, 1);
  assert.equal(
    h.confirms[0],
    `Delete invoice #${id}? It will be removed from your saved invoice register. This action cannot be undone.`
  );
  assert.equal(h.kvJson('invoice-history').length, 1);
});

test('T-14-09: invoice id with a double quote is escaped in data-more and aria-label', async () => {
  const quotedId = 'INV"99';
  const h = createInvoiceHarness({
    mobile: true,
    seedStudio: {
      'invoice-history': JSON.stringify([historyEntry(quotedId, 5000)]),
      ['invoice:' + quotedId]: JSON.stringify({
        id: quotedId,
        date: '2026-08-01',
        billName: 'Quote Client',
        project: 'Test',
        items: [{ description: 'Shoot', qty: 1, price: 5000 }],
        discount: 0,
        advance: 0
      })
    }
  });
  await h.waitForHydration();
  h.window.InvoiceStudio.showMobileTab('saved');
  await h.drain();

  const html = h.el('dbTableBody').innerHTML;
  assert.ok(
    html.includes('data-more="INV&quot;99"'),
    'data-more attribute escapes double quotes'
  );
  assert.ok(
    html.includes('aria-label="More actions for invoice #INV&quot;99"'),
    'aria-label escapes double quotes'
  );
});

// ---------------------------------------------------------------------------
// AUTO-01 / AUTO-02 — handoff sanitization, client fallback & warnings
// ---------------------------------------------------------------------------

test('AUTO-01: garbage handoff values never leak into invoice fields or overwrite studio defaults', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({
    seedStudio: {
      settings: JSON.stringify({ bizName: 'Luminav Films', bizEmail: 'studio@luminav.example', currency: '₹' })
    },
    seedLocalStorage: {
      [scopedKey]: JSON.stringify({
        clientId: '  null  ',
        title: '  Commercial Edit  ',
        clientName: 'undefined',
        company: 'NaN',
        phone: '   ',
        email: 'NULL',
        deliverables: 'undefined',
        projectScope: '   ',
        date: '2026-12-01',
        payment: 'NaN',
        paid: 'undefined',
        stagedAt: 100
      })
    }
  });
  await h.waitForHydration();

  assert.equal(h.el('billName').value, 'Commercial Edit', 'garbage clientName falls back to sanitized title');
  assert.equal(h.el('billCompany').value, '', 'NaN company sanitized to empty');
  assert.equal(h.el('billPhone').value, '', 'whitespace phone sanitized to empty');
  assert.equal(h.el('billEmail').value, '', 'NULL email sanitized to empty');
  assert.equal(h.el('projectDetails').value, 'Commercial Edit', 'whitespace projectScope falls back to title');
  const desc = h.el('itemsContainer').querySelectorAll('.item-desc')[0];
  assert.equal(h.kvJson('invoice:draft').items[0].description, 'Studio & Production Services', 'garbage deliverables fall back cleanly without injecting project title');
  assert.equal(h.window.InvoiceStudio.settings.bizName, 'Luminav Films', 'studio defaults untouched');
  assert.equal(h.window.InvoiceStudio.settings.bizEmail, 'studio@luminav.example', 'studio email untouched');
  assert.equal(h.window.InvoiceStudio.settings.currency, '₹', 'studio currency untouched');
});

test('AUTO-01: invalid incomingProject.date falls back to today ISO date', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const badDates = ['not-a-date', '2026-02-31', 'null', '   '];
  for (const badDate of badDates) {
    const h = createInvoiceHarness({
      seedLocalStorage: {
        [scopedKey]: JSON.stringify({
          title: 'Date Fallback Job',
          clientName: 'Date Client',
          deliverables: 'Edit',
          date: badDate,
          payment: 1200,
          stagedAt: 200
        })
      }
    });
    await h.waitForHydration();
    assert.equal(h.el('invoiceDate').value, localTodayISO(), `bad date ${JSON.stringify(badDate)} falls back to today`);
  }
});

test('AUTO-01: missing clientId performs exact case-insensitive savedClients match and fills missing contact fields', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({
    seedLocalStorage: {
      [scopedKey]: JSON.stringify({
        title: 'Autumn Campaign',
        clientName: '  acme studios  ',
        company: '',
        phone: 'null',
        email: '',
        deliverables: 'Full Shoot',
        payment: 5000,
        stagedAt: 300
      })
    }
  });
  h.studio._clients = [{
    id: 'cli-42',
    name: 'Acme Studios',
    company: 'Acme Studios LLP',
    phone: '+91 98765 43210',
    email: 'accounts@acme.example'
  }];
  await h.waitForHydration();

  assert.equal(h.window.InvoiceStudio.invoice.clientId, 'cli-42', 'matched clientId assigned');
  assert.equal(h.el('billName').value, 'acme studios', 'sanitized incoming client name preserved');
  assert.equal(h.el('billCompany').value, 'Acme Studios LLP', 'missing company filled from saved client');
  assert.equal(h.el('billPhone').value, '+91 98765 43210', 'garbage phone filled from saved client');
  assert.equal(h.el('billEmail').value, 'accounts@acme.example', 'missing email filled from saved client');
});

test('AUTO-02: valid handoff missing fee or deliverables populates available fields and shows non-blocking warning', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  const h = createInvoiceHarness({
    seedLocalStorage: {
      [scopedKey]: JSON.stringify({
        title: 'Partial Job',
        clientName: 'Partial Client',
        deliverables: '',
        payment: 0,
        stagedAt: 400
      })
    }
  });
  await h.waitForHydration();

  assert.equal(h.el('billName').value, 'Partial Client', 'available client name still populated');
  assert.equal(h.el('projectDetails').value, 'Partial Job', 'available project title still populated');
  const notice = h.el('invoiceStatusNotice');
  assert.equal(notice.hidden, false, 'warning notice visible');
  assert.equal(notice.classList.contains('is-warning'), true, 'uses warning style');
  assert.equal(notice.classList.contains('is-error'), false, 'not an error notice');
  assert.ok(notice.textContent.includes('project fee'), 'lists missing project fee');
  assert.ok(notice.textContent.includes('deliverables'), 'lists missing deliverables');
  assert.ok(h.timers.pending.some(t => t.ms === 5500), 'warning notice auto-dismisses (non-blocking)');
});

test('AUTO-02: whitespace-only or literal garbage title payload is treated as corrupt and cleared', async () => {
  const scopedKey = 'user-alpha::invoiceApp:incoming_project';
  for (const badTitle of ['   ', 'undefined', 'null', 'NaN']) {
    const h = createInvoiceHarness({
      seedLocalStorage: {
        [scopedKey]: JSON.stringify({ title: badTitle, payment: 500, stagedAt: 10 })
      }
    });
    await h.waitForHydration();
    const notice = h.el('invoiceStatusNotice');
    assert.equal(notice.hidden, false, `notice visible for title ${JSON.stringify(badTitle)}`);
    assert.equal(notice.classList.contains('is-error'), true, `sticky error style for title ${JSON.stringify(badTitle)}`);
    assert.equal(h.localStorage.getItem(scopedKey), null, 'corrupt payload cleared');
  }
});
