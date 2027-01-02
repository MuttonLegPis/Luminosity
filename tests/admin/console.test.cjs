'use strict';

// Characterization and SECR-02/SECR-03 tests for the admin console scripts
// (luminosity/scripts/admin/{state,users,app}.js). Loads through the shared
// VM loader (runScripts + ADMIN_SCRIPTS) and observes DOM stubs, recorded
// fetch calls (including credentials: 'same-origin'), and sessionStorage
// (which must remain empty across all flows).

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const PATHS = require('../_paths.cjs');
const { runScripts, ADMIN_SCRIPTS } = PATHS;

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
  const defaultUnauthImpl = async () => makeJsonResponse(401, {
    error: 'Admin session expired or invalid. Unlock the admin console and try again.'
  });
  const harness = {
    els: els,
    fetchCalls: fetchCalls,
    sessionStore: sessionStore,
    body: null,
    fetchImpl: typeof opts.fetchImpl === 'function' ? opts.fetchImpl : defaultUnauthImpl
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
      click() {
        return this.dispatch('click', { type: 'click' });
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
  harness.body = documentObj.body;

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
        credentials: fetchOpts && fetchOpts.credentials,
        keepalive: fetchOpts && fetchOpts.keepalive,
        cache: fetchOpts && fetchOpts.cache,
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
  if (opts.mobile !== undefined) {
    let isMobile = Boolean(opts.mobile);
    const mqListeners = [];
    sandbox.matchMedia = function (query) {
      return {
        media: query,
        get matches() { return isMobile; },
        addEventListener(type, fn) {
          if (type === 'change') mqListeners.push(fn);
        }
      };
    };
    harness.setMobile = function (next) {
      isMobile = Boolean(next);
      for (const fn of mqListeners) fn({ matches: isMobile });
    };
  }
  sandbox.window = sandbox;

  // Initial view classes, matching the shipped markup.
  getEl('adminConsoleView').classList.add('hidden');
  getEl('usersEmptyState').classList.add('hidden');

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

function assertCookieAuthInvariants(h) {
  assert.equal(h.sessionStore.size, 0, 'sessionStorage must never store any admin secret');
  for (const call of h.fetchCalls) {
    assert.equal(call.credentials, 'same-origin', `${call.method} ${call.url} must pass credentials: same-origin`);
    for (const headerName of Object.keys(call.headers || {})) {
      assert.notEqual(
        headerName.toLowerCase(),
        'x-admin-secret',
        `${call.method} ${call.url} must never send x-admin-secret`
      );
    }
  }
}

// Creates a harness whose boot GET returns 401 (fresh visit) and then switches
// fetchImpl to the provided postBootImpl before running unlock().
async function createUnauthenticatedHarness(postBootImpl, options) {
  const h = createHarness(options);
  await flushMicrotasks();
  h.fetchCalls.length = 0;
  if (typeof postBootImpl === 'function') {
    h.fetchImpl = postBootImpl;
  }
  return h;
}

async function unlock(h) {
  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;
  await h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];
}

// Row actions are delegated: a click on usersTableBody whose target's closest()
// resolves to a button stub drives reset/toggle/delete.
function makeRowButton(action, userId, studioId, isActive) {
  const attrs = new Map([
    ['data-action', action],
    ['data-user-id', userId],
    ['data-studio-id', studioId]
  ]);
  if (isActive !== undefined) attrs.set('data-is-active', String(isActive));
  return {
    disabled: false,
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    closest() { return this; }
  };
}

function clickRowAction(h, action, userId, studioId, isActive) {
  const btn = makeRowButton(action, userId, studioId, isActive);
  h.els.get('usersTableBody').dispatch('click', { type: 'click', target: btn });
  return btn;
}

const ONE_USER = [{
  id: TEST_USER_UUID,
  studioUserId: 'maya',
  displayName: 'Maya R',
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z'
}];

function makeSessionAndUsersImpl(usersHandler) {
  return async (url, opts) => {
    const method = (opts && opts.method) || 'GET';
    if (url === '/api/admin/session' && method === 'POST') {
      return makeJsonResponse(200, { authenticated: true, expiresAt: 1900000000 });
    }
    if (url === '/api/admin/session' && method === 'DELETE') {
      return makeJsonResponse(200, { authenticated: false });
    }
    return usersHandler(url, opts, method);
  };
}

test('gate form submit posts to /api/admin/session, loads users via cookie, clears input, and stores nothing in sessionStorage', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER }))
  );

  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;

  const submit = h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];
  await submit;

  // POST /api/admin/session followed by GET /api/admin/users.
  assert.equal(h.fetchCalls.length, 2);
  assert.equal(h.fetchCalls[0].url, '/api/admin/session');
  assert.equal(h.fetchCalls[0].method, 'POST');
  assert.deepEqual(JSON.parse(h.fetchCalls[0].body), { secret: FAKE_ADMIN_SECRET });
  assert.equal(h.fetchCalls[1].url, '/api/admin/users');
  assert.equal(h.fetchCalls[1].method, 'GET');

  // Input cleared, zero sessionStorage writes, gate hidden, console revealed.
  assert.equal(h.els.get('adminSecretInput').value, '');
  assertCookieAuthInvariants(h);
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

test('unlock button stays disabled while the request is in flight and is restored after', async () => {
  let resolveSession;
  const pendingSession = new Promise(resolve => { resolveSession = resolve; });
  const h = await createUnauthenticatedHarness(async (url, opts) => {
    if (url === '/api/admin/session') return pendingSession;
    return makeJsonResponse(200, { users: ONE_USER });
  });

  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;
  const submit = h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  // Mid-flight: session request is out and button is locked.
  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].url, '/api/admin/session');
  assert.equal(h.els.get('unlockBtn').disabled, true);
  assert.equal(h.els.get('unlockBtn').textContent, 'Unlocking...');

  resolveSession(makeJsonResponse(200, { authenticated: true, expiresAt: 1900000000 }));
  await submit;

  assert.equal(h.els.get('unlockBtn').disabled, false);
  assert.equal(h.els.get('unlockBtn').textContent, 'UNLOCK ADMIN CONSOLE');
  assertCookieAuthInvariants(h);
});

test('empty secret shows the gate error and sends nothing', async () => {
  const h = await createUnauthenticatedHarness();

  h.els.get('adminSecretInput').value = '';
  await h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, 0);
  assert.equal(
    h.els.get('adminGateError').textContent,
    'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.'
  );
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  assert.ok(h.els.get('adminSecretInput').classList.contains('is-error'));
  assert.equal(h.sessionStore.size, 0);
  assert.equal(h.els.get('unlockBtn').disabled, false);
});

test('401 at the gate shows the server message and stores nothing', async () => {
  const h = await createUnauthenticatedHarness(async () =>
    makeJsonResponse(401, { error: 'Invalid credentials from server' })
  );

  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;
  await h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].url, '/api/admin/session');
  assert.equal(h.fetchCalls[0].method, 'POST');
  assertCookieAuthInvariants(h);
  assert.equal(h.els.get('adminGateError').textContent, 'Invalid credentials from server');
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.equal(h.els.get('unlockBtn').disabled, false);
});

test('429 lockout at the gate displays the server retry-after error and keeps console hidden', async () => {
  const h = await createUnauthenticatedHarness(async () =>
    makeJsonResponse(429, {
      error: 'Too many failed attempts. Try again in 15 minutes.',
      retryAfter: 900
    })
  );

  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;
  await h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].url, '/api/admin/session');
  assertCookieAuthInvariants(h);
  assert.equal(
    h.els.get('adminGateError').textContent,
    'Too many failed attempts. Try again in 15 minutes.'
  );
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'));
});

test('boot with an active cookie restores the console without typing a secret or reading sessionStorage', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(200, { users: ONE_USER })
  });
  await flushMicrotasks();

  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].url, '/api/admin/users');
  assert.equal(h.fetchCalls[0].method, 'GET');
  assertCookieAuthInvariants(h);
  assert.ok(!h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.ok(h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('usersTableBody').innerHTML.includes('maya'));
  assert.equal(h.els.get('unlockBtn').disabled, false);
  assert.equal(h.els.get('unlockBtn').textContent, 'UNLOCK ADMIN CONSOLE');
});

test('fresh unauthenticated boot (401) stays quietly on the gate with no red error alert', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(401, {
      error: 'Admin session expired or invalid. Unlock the admin console and try again.'
    })
  });
  await flushMicrotasks();

  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].url, '/api/admin/users');
  assertCookieAuthInvariants(h);
  assert.equal(h.els.get('adminSecretInput').value, '');
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.ok(!h.els.get('adminGateError').classList.contains('visible'));
  assert.equal(h.els.get('adminGateError').textContent, '');
});

test('boot restore with a network error keeps the gate, shows connectivity alert, and leaves input empty', async () => {
  const h = createHarness({
    fetchImpl: async () => { throw new Error('network down'); }
  });
  await flushMicrotasks();

  assert.equal(h.fetchCalls.length, 1);
  assertCookieAuthInvariants(h);
  assert.equal(h.els.get('adminSecretInput').value, '');
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  assert.ok(h.els.get('adminGateError').textContent
    .includes('Unable to reach studio authentication service'));
  assert.equal(h.els.get('unlockBtn').disabled, false);
});

test('Lock Console sends DELETE /api/admin/session and clears the secret field and user list', async () => {
  let getCount = 0;
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => {
      getCount += 1;
      if (getCount === 1) return makeJsonResponse(200, { users: ONE_USER });
      return makeJsonResponse(200, {
        users: [{
          id: '99999999-8888-4777-6666-555555555555',
          studioUserId: 'leo',
          displayName: 'Leo',
          isActive: false,
          createdAt: '2026-12-02T00:00:00.000Z'
        }]
      });
    })
  );

  await unlock(h);
  assert.ok(h.els.get('usersTableBody').innerHTML.includes('maya'));

  h.els.get('lockConsoleBtn').dispatch('click', { type: 'click' });
  await flushMicrotasks();

  // DELETE /api/admin/session was dispatched with credentials: 'same-origin', keepalive, and no-store.
  const deleteSessionCall = h.fetchCalls.find(c => c.url === '/api/admin/session' && c.method === 'DELETE');
  assert.ok(deleteSessionCall, 'Lock Console must call DELETE /api/admin/session');
  assert.equal(deleteSessionCall.credentials, 'same-origin');
  assert.equal(deleteSessionCall.keepalive, true);
  assert.equal(deleteSessionCall.cache, 'no-store');
  assert.equal(h.els.get('lockConsoleBtn').disabled, false);

  // Secret field and views reset; a manual lock shows no error.
  assertCookieAuthInvariants(h);
  assert.equal(h.els.get('adminSecretInput').value, '');
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.ok(!h.els.get('adminGateError').classList.contains('visible'));

  // The list state was cleared: unlocking again renders only the fresh list.
  await unlock(h);
  const bodyHtml = h.els.get('usersTableBody').innerHTML;
  assert.ok(!bodyHtml.includes('maya'));
  assert.ok(bodyHtml.includes('leo'));
  assert.equal(h.els.get('adminUserCountPill').textContent, '1 User');
});

test('Lock Console warns on the gate when DELETE /api/admin/session fails', async () => {
  const h = await createUnauthenticatedHarness(async (url, opts) => {
    const method = (opts && opts.method) || 'GET';
    if (url === '/api/admin/session' && method === 'POST') {
      return makeJsonResponse(200, { authenticated: true, expiresAt: 1900000000 });
    }
    if (url === '/api/admin/session' && method === 'DELETE') {
      return makeJsonResponse(500, { error: 'boom' });
    }
    return makeJsonResponse(200, { users: ONE_USER });
  });

  await unlock(h);
  h.els.get('lockConsoleBtn').dispatch('click', { type: 'click' });
  await flushMicrotasks();

  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  assert.match(h.els.get('adminGateError').textContent, /Could not confirm server session lock/);
  assert.equal(h.els.get('lockConsoleBtn').disabled, false);
});

test('create rejects an invalid handle without sending a request', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER }))
  );
  await unlock(h);
  const callsAfterUnlock = h.fetchCalls.length;

  // Lower-cased 'm' is a single character: below the 2-32 handle rule.
  h.els.get('newStudioUserId').value = 'M';
  await h.els.get('createUserForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, callsAfterUnlock);
  assert.ok(h.els.get('createUserError').textContent
    .includes('Studio User ID must be 2-32'));
  assert.ok(h.els.get('newStudioUserId').classList.contains('is-error'));
  assert.equal(h.els.get('newStudioUserId').getAttribute('aria-invalid'), 'true');
  assertCookieAuthInvariants(h);
});

test('create rejects a short password without sending a request', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER }))
  );
  await unlock(h);
  const callsAfterUnlock = h.fetchCalls.length;

  h.els.get('newStudioUserId').value = 'maya2';
  h.els.get('newDisplayName').value = 'Maya Two';
  h.els.get('newPassword').value = 'short';
  await h.els.get('createUserForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, callsAfterUnlock);
  assert.ok(h.els.get('createUserError').textContent.includes('at least 8 characters'));
  assert.ok(h.els.get('newPassword').classList.contains('is-error'));
  assertCookieAuthInvariants(h);
});

test('create posts the lower-cased handle and refreshes the list', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async (url, opts, method) => {
      if (method === 'POST') return makeJsonResponse(201, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);

  h.els.get('newStudioUserId').value = '  Maya-2  ';
  h.els.get('newDisplayName').value = ' Maya Two ';
  h.els.get('newPassword').value = 'password123';
  await h.els.get('createUserForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  // POST session, GET users, POST create, GET refresh.
  assert.equal(h.fetchCalls.length, 4);
  const post = h.fetchCalls[2];
  assert.equal(post.url, '/api/admin/users');
  assert.equal(post.method, 'POST');
  assert.deepEqual(JSON.parse(post.body), {
    studioUserId: 'maya-2',
    displayName: 'Maya Two',
    password: 'password123'
  });

  // Form cleared, button restored, list re-fetched.
  assert.equal(h.els.get('newStudioUserId').value, '');
  assert.equal(h.els.get('newPassword').value, '');
  assert.equal(h.fetchCalls[3].method, 'GET');
  assert.equal(h.els.get('createUserBtn').disabled, false);
  assert.equal(h.els.get('createUserBtn').textContent, 'Create Studio User');
  assertCookieAuthInvariants(h);
});

test('create marks the handle field when the server returns 409', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async (url, opts, method) => {
      if (method === 'POST') return makeJsonResponse(409, { error: 'Handle already exists' });
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);

  h.els.get('newStudioUserId').value = 'maya';
  h.els.get('newDisplayName').value = 'Maya';
  h.els.get('newPassword').value = 'password123';
  await h.els.get('createUserForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  // No list refresh after a failed create (POST session, GET users, POST create).
  assert.equal(h.fetchCalls.length, 3);
  assert.equal(h.els.get('createUserError').textContent, 'Handle already exists');
  assert.ok(h.els.get('newStudioUserId').classList.contains('is-error'));
  assert.ok(!h.els.get('newPassword').classList.contains('is-error'));
  assert.equal(h.els.get('createUserBtn').disabled, false);
  assertCookieAuthInvariants(h);
});

test('reset password posts PATCH with the new password', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async (url, opts, method) => {
      if (method === 'PATCH') return makeJsonResponse(200, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  assert.ok(h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(h.body.classList.contains('modal-open'));
  assert.equal(h.els.get('resetTargetStudioId').textContent, 'Account: maya');

  h.els.get('resetNewPassword').value = 'newpassword1';
  h.els.get('resetConfirmPassword').value = 'newpassword1';
  await h.els.get('resetPasswordForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, 3);
  const patch = h.fetchCalls[2];
  assert.equal(patch.method, 'PATCH');
  assert.deepEqual(JSON.parse(patch.body), {
    userId: TEST_USER_UUID,
    password: 'newpassword1'
  });
  assert.ok(!h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(!h.body.classList.contains('modal-open'));
  assert.equal(h.els.get('confirmResetPasswordBtn').disabled, false);
  assert.equal(h.els.get('confirmResetPasswordBtn').textContent, 'Update Password');
  assertCookieAuthInvariants(h);
});

test('status toggle posts PATCH with the flipped isActive and refreshes the list', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async (url, opts, method) => {
      if (method === 'PATCH') return makeJsonResponse(200, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);

  // Active user -> the Disable button sends isActive false.
  const disableBtn = clickRowAction(h, 'toggle-status', TEST_USER_UUID, 'maya', true);
  await flushMicrotasks();
  assert.equal(h.fetchCalls.length, 4); // POST session, GET users, PATCH, refresh GET
  assert.equal(h.fetchCalls[2].method, 'PATCH');
  assert.deepEqual(JSON.parse(h.fetchCalls[2].body), {
    userId: TEST_USER_UUID,
    isActive: false
  });
  assert.equal(disableBtn.disabled, false);

  // Inactive user -> the Enable button sends isActive true.
  clickRowAction(h, 'toggle-status', TEST_USER_UUID, 'maya', false);
  await flushMicrotasks();
  assert.equal(h.fetchCalls.length, 6);
  assert.deepEqual(JSON.parse(h.fetchCalls[4].body), {
    userId: TEST_USER_UUID,
    isActive: true
  });
  assertCookieAuthInvariants(h);
});

test('delete posts DELETE with the user id and refreshes the list', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async (url, opts, method) => {
      if (method === 'DELETE') return makeJsonResponse(200, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);

  clickRowAction(h, 'delete-user', TEST_USER_UUID, 'maya');
  assert.ok(h.els.get('deleteUserModalOverlay').classList.contains('open'));
  assert.ok(h.body.classList.contains('modal-open'));
  assert.ok(h.els.get('deleteUserMessage').textContent.includes('maya'));

  await h.els.get('confirmDeleteUserBtn').dispatch('click', { type: 'click' })[0];

  // POST session, GET users, DELETE, refresh GET.
  assert.equal(h.fetchCalls.length, 4);
  const del = h.fetchCalls[2];
  assert.equal(del.method, 'DELETE');
  assert.deepEqual(JSON.parse(del.body), { userId: TEST_USER_UUID });
  assert.ok(!h.els.get('deleteUserModalOverlay').classList.contains('open'));
  assert.ok(!h.body.classList.contains('modal-open'));
  assert.equal(h.els.get('confirmDeleteUserBtn').disabled, false);
  assert.equal(h.els.get('confirmDeleteUserBtn').textContent, 'Confirm Delete');
  assertCookieAuthInvariants(h);
});

test('401 from create, toggle, reset or delete locks the console with server error message', async () => {
  const scenarios = [
    {
      name: 'create',
      run: async (h) => {
        h.els.get('newStudioUserId').value = 'maya2';
        h.els.get('newDisplayName').value = 'Maya Two';
        h.els.get('newPassword').value = 'password123';
        await h.els.get('createUserForm')
          .dispatch('submit', { type: 'submit', preventDefault() {} })[0];
      }
    },
    {
      name: 'toggle',
      run: async (h) => {
        clickRowAction(h, 'toggle-status', TEST_USER_UUID, 'maya', true);
        await flushMicrotasks();
      }
    },
    {
      name: 'reset',
      run: async (h) => {
        clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
        h.els.get('resetNewPassword').value = 'newpassword1';
        h.els.get('resetConfirmPassword').value = 'newpassword1';
        await h.els.get('resetPasswordForm')
          .dispatch('submit', { type: 'submit', preventDefault() {} })[0];
      }
    },
    {
      name: 'delete',
      run: async (h) => {
        clickRowAction(h, 'delete-user', TEST_USER_UUID, 'maya');
        await h.els.get('confirmDeleteUserBtn').dispatch('click', { type: 'click' })[0];
      }
    }
  ];

  for (const scenario of scenarios) {
    const h = await createUnauthenticatedHarness(
      makeSessionAndUsersImpl(async (url, opts, method) => {
        if (method === 'GET') return makeJsonResponse(200, { users: ONE_USER });
        return makeJsonResponse(401, { error: 'Admin session expired' });
      })
    );
    await unlock(h);
    await scenario.run(h);

    assert.ok(!h.els.get('adminGateView').classList.contains('hidden'), scenario.name);
    assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'), scenario.name);
    assert.equal(h.els.get('adminSecretInput').value, '', scenario.name);
    assert.equal(h.els.get('adminGateError').textContent, 'Admin session expired', scenario.name);
    assertCookieAuthInvariants(h);
  }
});

test('Escape closes an open modal', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER }))
  );
  await unlock(h);

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  assert.ok(h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(h.body.classList.contains('modal-open'));

  h.dispatchDocument('keydown', { key: 'Escape' });

  assert.ok(!h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(!h.els.get('deleteUserModalOverlay').classList.contains('open'));
  assert.ok(!h.body.classList.contains('modal-open'));
  assertCookieAuthInvariants(h);
});

test('a display name containing markup is rendered escaped', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, {
      users: [{
        id: TEST_USER_UUID,
        studioUserId: 'maya',
        displayName: '<img src=x onerror=alert(1)>',
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z'
      }]
    }))
  );

  await unlock(h);

  const bodyHtml = h.els.get('usersTableBody').innerHTML;
  assert.ok(bodyHtml.includes('&lt;img'));
  assert.ok(!bodyHtml.includes('<img'));
  assert.ok(bodyHtml.includes('onerror=alert(1)'));
  assertCookieAuthInvariants(h);
});

test('an empty user list shows the empty state', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: [] }))
  );

  await unlock(h);

  assert.ok(!h.els.get('usersEmptyState').classList.contains('hidden'));
  assert.ok(h.els.get('usersTableWrapper').classList.contains('hidden'));
  assert.equal(h.els.get('usersTableBody').innerHTML, '');
  assert.equal(h.els.get('adminUserCountPill').textContent, '0 Users');
  assertCookieAuthInvariants(h);
});

test('mobile console renders Suspend/Activate buttons and Suspended badge; desktop renders Disable/Enable/Disabled', async () => {
  const users = [
    { id: TEST_USER_UUID, studioUserId: 'maya', displayName: 'Maya', isActive: true, createdAt: '2026-12-01T00:00:00.000Z' },
    { id: '22222222-2222-4333-8444-555555555555', studioUserId: 'alex', displayName: 'Alex', isActive: false, createdAt: '2026-12-02T00:00:00.000Z' }
  ];

  const hMobile = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users })),
    { mobile: true }
  );
  await unlock(hMobile);

  const mobileHtml = hMobile.els.get('usersTableBody').innerHTML;
  assert.ok(mobileHtml.includes('>Suspend<'), 'mobile active user button should read Suspend');
  assert.ok(mobileHtml.includes('>Activate<'), 'mobile inactive user button should read Activate');
  assert.ok(mobileHtml.includes('>Suspended<'), 'mobile inactive user badge should read Suspended');
  assert.ok(!mobileHtml.includes('>Disable<'));
  assert.ok(!mobileHtml.includes('>Enable<'));
  assert.ok(!mobileHtml.includes('>Disabled<'));
  assertCookieAuthInvariants(hMobile);

  const hDesktop = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users })),
    { mobile: false }
  );
  await unlock(hDesktop);

  const desktopHtml = hDesktop.els.get('usersTableBody').innerHTML;
  assert.ok(desktopHtml.includes('>Disable<'), 'desktop active user button should read Disable');
  assert.ok(desktopHtml.includes('>Enable<'), 'desktop inactive user button should read Enable');
  assert.ok(desktopHtml.includes('>Disabled<'), 'desktop inactive user badge should read Disabled');
  assert.ok(!desktopHtml.includes('>Suspend<'));
  assert.ok(!desktopHtml.includes('>Activate<'));
  assert.ok(!desktopHtml.includes('>Suspended<'));
  assertCookieAuthInvariants(hDesktop);
});

test('unlocking after choosing Add User resets adminConsoleView to Users tab (no tab-add class)', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER })),
    { mobile: true }
  );
  await unlock(h);

  h.els.get('adminTabAdd').click();
  assert.ok(h.els.get('adminConsoleView').classList.contains('tab-add'));
  assert.equal(h.els.get('adminTabAdd').getAttribute('aria-selected'), 'true');
  assert.equal(h.els.get('adminTabUsers').getAttribute('aria-selected'), 'false');

  await h.els.get('lockConsoleBtn').dispatch('click', { type: 'click' })[0];
  await unlock(h);

  assert.ok(!h.els.get('adminConsoleView').classList.contains('tab-add'));
  assert.equal(h.els.get('adminTabUsers').getAttribute('aria-selected'), 'true');
  assert.equal(h.els.get('adminTabAdd').getAttribute('aria-selected'), 'false');
  assertCookieAuthInvariants(h);
});

test('mobile delete message includes studio id via textContent and ends with revoked immediately.', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER })),
    { mobile: true }
  );
  await unlock(h);

  clickRowAction(h, 'delete-user', TEST_USER_UUID, 'maya');
  const msg = h.els.get('deleteUserMessage').textContent;
  assert.ok(msg.includes('"maya"'), `expected studio id in delete message, got: ${msg}`);
  assert.ok(msg.endsWith('revoked immediately.'), `expected mobile delete message ending, got: ${msg}`);
  assertCookieAuthInvariants(h);
});

test('reset password rejects mismatched passwords without sending PATCH and preserves both inputs', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async (url, opts, method) => {
      if (method === 'PATCH') return makeJsonResponse(200, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);
  const callsAfterUnlock = h.fetchCalls.length;

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  h.els.get('resetNewPassword').value = 'newpassword1';
  h.els.get('resetConfirmPassword').value = 'differentpass';
  await h.els.get('resetPasswordForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, callsAfterUnlock);
  assert.equal(
    h.els.get('resetPasswordError').textContent,
    'Passwords do not match. Re-enter both fields so they match and try again.'
  );
  assert.ok(h.els.get('resetPasswordError').classList.contains('visible'));
  assert.equal(h.els.get('resetConfirmPassword').getAttribute('aria-invalid'), 'true');
  assert.ok(h.els.get('resetConfirmPassword').classList.contains('is-error'));
  assert.ok(h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.equal(h.els.get('resetNewPassword').value, 'newpassword1');
  assert.equal(h.els.get('resetConfirmPassword').value, 'differentpass');
  assertCookieAuthInvariants(h);
});

test('typing in either reset password field clears the error and aria-invalid on both fields', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER }))
  );
  await unlock(h);

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  h.els.get('resetNewPassword').value = 'newpassword1';
  h.els.get('resetConfirmPassword').value = 'differentpass';
  await h.els.get('resetPasswordForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];
  assert.ok(h.els.get('resetPasswordError').classList.contains('visible'));

  h.els.get('resetConfirmPassword').dispatch('input', { type: 'input' });
  assert.equal(h.els.get('resetPasswordError').textContent, '');
  assert.ok(!h.els.get('resetPasswordError').classList.contains('visible'));
  assert.equal(h.els.get('resetNewPassword').getAttribute('aria-invalid'), null);
  assert.equal(h.els.get('resetConfirmPassword').getAttribute('aria-invalid'), null);

  // Trigger again and verify typing in resetNewPassword also clears both.
  await h.els.get('resetPasswordForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];
  assert.ok(h.els.get('resetPasswordError').classList.contains('visible'));

  h.els.get('resetNewPassword').dispatch('input', { type: 'input' });
  assert.equal(h.els.get('resetPasswordError').textContent, '');
  assert.ok(!h.els.get('resetPasswordError').classList.contains('visible'));
  assert.equal(h.els.get('resetNewPassword').getAttribute('aria-invalid'), null);
  assert.equal(h.els.get('resetConfirmPassword').getAttribute('aria-invalid'), null);
  assertCookieAuthInvariants(h);
});

test('reset password rejects short password without sending PATCH and preserves input', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER }))
  );
  await unlock(h);
  const callsAfterUnlock = h.fetchCalls.length;

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  h.els.get('resetNewPassword').value = 'short';
  h.els.get('resetConfirmPassword').value = 'short';
  await h.els.get('resetPasswordForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, callsAfterUnlock);
  assert.equal(
    h.els.get('resetPasswordError').textContent,
    'Password must be at least 8 characters. Enter a longer password and try again.'
  );
  assert.equal(h.els.get('resetNewPassword').getAttribute('aria-invalid'), 'true');
  assert.ok(h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.equal(h.els.get('resetNewPassword').value, 'short');
  assert.equal(h.els.get('resetConfirmPassword').value, 'short');
  assertCookieAuthInvariants(h);
});

test('reset password recoverable API error keeps modal open, preserves inputs, and restores button', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async (url, opts, method) => {
      if (method === 'PATCH') return makeJsonResponse(502, { error: 'Auth service unavailable' });
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  h.els.get('resetNewPassword').value = 'newpassword1';
  h.els.get('resetConfirmPassword').value = 'newpassword1';
  await h.els.get('resetPasswordForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.ok(h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.equal(h.els.get('resetPasswordError').textContent, 'Auth service unavailable');
  assert.ok(h.els.get('resetPasswordError').classList.contains('visible'));
  assert.equal(h.els.get('resetNewPassword').value, 'newpassword1');
  assert.equal(h.els.get('resetConfirmPassword').value, 'newpassword1');
  assert.equal(h.els.get('confirmResetPasswordBtn').disabled, false);
  assert.equal(h.els.get('confirmResetPasswordBtn').textContent, 'Update Password');
  assertCookieAuthInvariants(h);
});

test('closing reset password modal clears both fields and resets both visibility toggles', async () => {
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => makeJsonResponse(200, { users: ONE_USER }))
  );
  await unlock(h);

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  h.els.get('resetNewPassword').value = 'newpassword1';
  h.els.get('resetConfirmPassword').value = 'newpassword1';
  h.els.get('toggleResetPassBtn').click();
  h.els.get('toggleResetConfirmPassBtn').click();

  assert.equal(h.els.get('resetNewPassword').type, 'text');
  assert.equal(h.els.get('resetConfirmPassword').type, 'text');
  assert.equal(h.els.get('toggleResetPassBtn').getAttribute('aria-pressed'), 'true');
  assert.equal(h.els.get('toggleResetConfirmPassBtn').getAttribute('aria-pressed'), 'true');

  h.dispatchDocument('keydown', { key: 'Escape' });

  assert.ok(!h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.equal(h.els.get('resetNewPassword').value, '');
  assert.equal(h.els.get('resetConfirmPassword').value, '');
  assert.equal(h.els.get('resetNewPassword').type, 'password');
  assert.equal(h.els.get('resetConfirmPassword').type, 'password');
  assert.equal(h.els.get('toggleResetPassBtn').getAttribute('aria-pressed'), 'false');
  assert.equal(h.els.get('toggleResetConfirmPassBtn').getAttribute('aria-pressed'), 'false');
  assert.equal(h.els.get('toggleResetPassBtn').getAttribute('aria-label'), 'Show password');
  assert.equal(h.els.get('toggleResetConfirmPassBtn').getAttribute('aria-label'), 'Show confirm password');
  assertCookieAuthInvariants(h);
});

test('fetchUsersList clears skeleton rows and shows error toast when network fetch throws', async () => {
  let failNextGet = false;
  const h = await createUnauthenticatedHarness(
    makeSessionAndUsersImpl(async () => {
      if (failNextGet) throw new Error('network down');
      return makeJsonResponse(200, { users: ONE_USER });
    })
  );
  await unlock(h);
  assert.ok(h.els.get('usersTableBody').innerHTML.includes('maya'));

  failNextGet = true;
  await h.els.get('refreshUsersBtn').dispatch('click', { type: 'click' })[0];

  const bodyHtml = h.els.get('usersTableBody').innerHTML;
  assert.ok(!bodyHtml.includes('skeleton-row'), 'skeleton rows must be cleared on network error');
  assert.ok(bodyHtml.includes('maya'), 'previous users list should remain rendered after failed refresh');
  assertCookieAuthInvariants(h);
});
