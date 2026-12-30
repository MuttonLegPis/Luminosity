'use strict';

// Characterization tests for the admin console inline script in admin.html.
// The script loads through the shared loader (runScripts + ADMIN_SCRIPTS) into
// a vm context whose `window` is the sandbox global, so every assertion
// observes DOM stubs, recorded fetch calls and the session store — never a
// closure variable. Behaviour is pinned as-is (defects included) so the later
// admin extraction cannot change it unnoticed.

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const PATHS = require('../_paths.cjs');
const { runScripts, ADMIN_SCRIPTS } = PATHS;

const SESSION_ADMIN_SECRET_KEY = 'luminosity:admin_secret';
const FAKE_ADMIN_SECRET = 'fake-test-secret-not-real';
const TEST_USER_UUID = '11111111-2222-4333-8444-555555555555';

function makeClassList() {
  const classes = new Set();
  return {
    add(c) { classes.add(c); },
    remove(c) { classes.delete(c); },
    contains(c) { return classes.has(c); },
    toggle(c, force) {
      if (force === undefined) {
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c);
        return true;
      }
      if (force) classes.add(c); else classes.delete(c);
      return Boolean(force);
    }
  };
}

function makeJsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    async json() {
      return data;
    }
  };
}

// Flushes pending microtasks (the vm script's async chains) via a host macrotask.
function flushMicrotasks() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function createHarness(options) {
  const opts = options || {};
  const els = new Map();
  const docListeners = new Map();
  const sessionStore = new Map();
  const fetchCalls = [];
  const harness = {
    els: els,
    fetchCalls: fetchCalls,
    sessionStore: sessionStore,
    fetchImpl: typeof opts.fetchImpl === 'function' ? opts.fetchImpl : null
  };

  function makeEl(id) {
    const attrs = new Map();
    const listeners = new Map();
    return {
      id: id,
      tagName: 'DIV',
      hidden: false,
      disabled: false,
      value: '',
      textContent: '',
      innerHTML: '',
      className: '',
      type: 'text',
      title: '',
      offsetWidth: 0,
      parentNode: null,
      children: [],
      classList: makeClassList(),
      setAttribute(k, v) { attrs.set(String(k), String(v)); },
      getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      removeAttribute(k) { attrs.delete(String(k)); },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, evt) {
        const results = [];
        for (const fn of listeners.get(type) || []) results.push(fn(evt || { type: type }));
        return results;
      },
      focus() {},
      closest() { return null; },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
        child.parentNode = null;
        return child;
      }
    };
  }

  function getEl(id) {
    if (!els.has(id)) els.set(id, makeEl(id));
    return els.get(id);
  }

  const documentObj = {
    getElementById(id) { return getEl(id); },
    createElement(tag) {
      const el = makeEl('');
      el.tagName = String(tag || 'div').toUpperCase();
      return el;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    body: { classList: makeClassList() }
  };

  harness.dispatchDocument = function (type, evt) {
    const results = [];
    for (const fn of docListeners.get(type) || []) results.push(fn(evt || { type: type }));
    return results;
  };

  const sandbox = {
    document: documentObj,
    sessionStorage: {
      getItem(k) { return sessionStore.has(String(k)) ? sessionStore.get(String(k)) : null; },
      setItem(k, v) { sessionStore.set(String(k), String(v)); },
      removeItem(k) { sessionStore.delete(String(k)); }
    },
    requestAnimationFrame(fn) { fn(); },
    setTimeout() { return 0; },
    fetch(url, fetchOpts) {
      const method = (fetchOpts && fetchOpts.method) || 'GET';
      fetchCalls.push({
        url: url,
        method: method,
        headers: (fetchOpts && fetchOpts.headers) || {},
        body: fetchOpts && fetchOpts.body
      });
      if (typeof harness.fetchImpl !== 'function') {
        return Promise.reject(new Error(`Unexpected fetch: ${method} ${url}`));
      }
      return harness.fetchImpl(url, fetchOpts);
    },
    console: { log() {}, warn() {}, error() {} }
  };
  sandbox.window = sandbox;

  if (opts.savedSecret !== undefined) {
    sessionStore.set(SESSION_ADMIN_SECRET_KEY, opts.savedSecret);
  }

  // The create form's reset() clears its own inputs, like the real form does.
  getEl('createUserForm').reset = function () {
    getEl('newStudioUserId').value = '';
    getEl('newDisplayName').value = '';
    getEl('newPassword').value = '';
  };

  const ctx = vm.createContext(sandbox);
  runScripts(ctx, ADMIN_SCRIPTS);
  return harness;
}

test('gate form submit with a fake secret unlocks the console end to end', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(200, {
      users: [
        {
          id: TEST_USER_UUID,
          studioUserId: 'maya',
          displayName: 'Maya R',
          isActive: true,
          createdAt: '2026-12-01T00:00:00.000Z'
        }
      ]
    })
  });

  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;

  const submit = h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];
  await submit;

  // One GET /api/admin/users carrying the secret header.
  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].url, '/api/admin/users');
  assert.equal(h.fetchCalls[0].method, 'GET');
  assert.equal(h.fetchCalls[0].headers['x-admin-secret'], FAKE_ADMIN_SECRET);

  // Secret stored under the session key, gate hidden, console revealed.
  assert.equal(h.sessionStore.get(SESSION_ADMIN_SECRET_KEY), FAKE_ADMIN_SECRET);
  assert.ok(h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(!h.els.get('adminConsoleView').classList.contains('hidden'));

  // One row per user plus the singular count pill.
  const bodyHtml = h.els.get('usersTableBody').innerHTML;
  assert.equal((bodyHtml.match(/<tr>/g) || []).length, 1);
  assert.ok(bodyHtml.includes('maya'));
  assert.ok(bodyHtml.includes(`data-user-id="${TEST_USER_UUID}"`));
  assert.ok(bodyHtml.includes('data-action="reset-password"'));
  assert.ok(bodyHtml.includes('data-action="toggle-status"'));
  assert.ok(bodyHtml.includes('data-action="delete-user"'));
  assert.equal(h.els.get('adminUserCountPill').textContent, '1 User');

  // Unlock button restored after the flight.
  assert.equal(h.els.get('unlockBtn').disabled, false);
  assert.equal(h.els.get('unlockBtn').textContent, 'UNLOCK ADMIN CONSOLE');
});
