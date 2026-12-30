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
    body: null,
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

test('unlock button stays disabled while the request is in flight and is restored after', async () => {
  let resolveList;
  const pending = new Promise(resolve => { resolveList = resolve; });
  const h = createHarness({ fetchImpl: () => pending });

  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;
  const submit = h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  // Mid-flight: the request is out and the button is locked.
  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.els.get('unlockBtn').disabled, true);
  assert.equal(h.els.get('unlockBtn').textContent, 'Unlocking...');

  resolveList(makeJsonResponse(200, { users: ONE_USER }));
  await submit;

  assert.equal(h.els.get('unlockBtn').disabled, false);
  assert.equal(h.els.get('unlockBtn').textContent, 'UNLOCK ADMIN CONSOLE');
});

test('empty secret shows the gate error and sends nothing', async () => {
  const h = createHarness();

  h.els.get('adminSecretInput').value = '';
  await h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, 0);
  assert.equal(h.els.get('adminGateError').textContent,
    'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.');
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  assert.ok(h.els.get('adminSecretInput').classList.contains('is-error'));
  assert.equal(h.sessionStore.has(SESSION_ADMIN_SECRET_KEY), false);
  assert.equal(h.els.get('unlockBtn').disabled, false);
});

test('401 at the gate shows the server message and stores nothing', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(401, { error: 'Invalid credentials from server' })
  });

  h.els.get('adminSecretInput').value = FAKE_ADMIN_SECRET;
  await h.els.get('adminGateForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.sessionStore.has(SESSION_ADMIN_SECRET_KEY), false);
  assert.equal(h.els.get('adminGateError').textContent, 'Invalid credentials from server');
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  // Still on the gate: the console was never revealed.
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.equal(h.els.get('unlockBtn').disabled, false);
});

test('boot with a saved secret restores the console without re-typing it', async () => {
  const h = createHarness({
    savedSecret: FAKE_ADMIN_SECRET,
    fetchImpl: async () => makeJsonResponse(200, { users: ONE_USER })
  });
  await flushMicrotasks();

  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].method, 'GET');
  assert.equal(h.fetchCalls[0].headers['x-admin-secret'], FAKE_ADMIN_SECRET);
  assert.equal(h.sessionStore.get(SESSION_ADMIN_SECRET_KEY), FAKE_ADMIN_SECRET);
  assert.ok(!h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.ok(h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('usersTableBody').innerHTML.includes('maya'));
  assert.equal(h.els.get('unlockBtn').disabled, false);
  assert.equal(h.els.get('unlockBtn').textContent, 'UNLOCK ADMIN CONSOLE');
});

test('boot restore with a rejected secret locks the console and clears the stored key', async () => {
  const h = createHarness({
    savedSecret: FAKE_ADMIN_SECRET,
    fetchImpl: async () => makeJsonResponse(401, { error: 'Expired secret' })
  });
  await flushMicrotasks();

  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.sessionStore.has(SESSION_ADMIN_SECRET_KEY), false);
  assert.equal(h.els.get('adminSecretInput').value, '');
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'));
  assert.equal(h.els.get('adminGateError').textContent, 'Expired secret');
});

test('boot restore with a network error keeps the gate and prefills the saved secret', async () => {
  const h = createHarness({
    savedSecret: FAKE_ADMIN_SECRET,
    fetchImpl: async () => { throw new Error('network down'); }
  });
  await flushMicrotasks();

  assert.equal(h.fetchCalls.length, 1);
  // Pinned as-is: the stored secret survives a transport failure and is
  // prefilled for a manual retry (later phases may want to clear it).
  assert.equal(h.sessionStore.get(SESSION_ADMIN_SECRET_KEY), FAKE_ADMIN_SECRET);
  assert.equal(h.els.get('adminSecretInput').value, FAKE_ADMIN_SECRET);
  assert.ok(!h.els.get('adminGateView').classList.contains('hidden'));
  assert.ok(h.els.get('adminGateError').classList.contains('visible'));
  assert.ok(h.els.get('adminGateError').textContent
    .includes('Unable to reach studio authentication service'));
  assert.equal(h.els.get('unlockBtn').disabled, false);
});

test('Lock Console clears storage, the secret field and the user list', async () => {
  const responses = [
    makeJsonResponse(200, { users: ONE_USER }),
    makeJsonResponse(200, { users: [{
      id: '99999999-8888-4777-6666-555555555555',
      studioUserId: 'leo',
      displayName: 'Leo',
      isActive: false,
      createdAt: '2026-12-02T00:00:00.000Z'
    }] })
  ];
  let call = 0;
  const h = createHarness({ fetchImpl: async () => responses[call++] });

  await unlock(h);
  assert.ok(h.els.get('usersTableBody').innerHTML.includes('maya'));

  h.els.get('lockConsoleBtn').dispatch('click', { type: 'click' });

  // Storage, secret field and views reset; a manual lock shows no error.
  assert.equal(h.sessionStore.has(SESSION_ADMIN_SECRET_KEY), false);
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

test('create rejects an invalid handle without sending a request', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(200, { users: ONE_USER })
  });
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
});

test('create rejects a short password without sending a request', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(200, { users: ONE_USER })
  });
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
});

test('create posts the lower-cased handle and refreshes the list', async () => {
  const h = createHarness({
    fetchImpl: async (url, opts) => {
      const method = (opts && opts.method) || 'GET';
      if (method === 'POST') return makeJsonResponse(201, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    }
  });
  await unlock(h);

  h.els.get('newStudioUserId').value = '  Maya-2  ';
  h.els.get('newDisplayName').value = ' Maya Two ';
  h.els.get('newPassword').value = 'password123';
  await h.els.get('createUserForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  // Unlock GET, create POST, refresh GET.
  assert.equal(h.fetchCalls.length, 3);
  const post = h.fetchCalls[1];
  assert.equal(post.method, 'POST');
  assert.deepEqual(JSON.parse(post.body), {
    studioUserId: 'maya-2',
    displayName: 'Maya Two',
    password: 'password123'
  });

  // Form cleared, button restored, list re-fetched.
  assert.equal(h.els.get('newStudioUserId').value, '');
  assert.equal(h.els.get('newPassword').value, '');
  assert.equal(h.fetchCalls[2].method, 'GET');
  assert.equal(h.els.get('createUserBtn').disabled, false);
  assert.equal(h.els.get('createUserBtn').textContent, 'Create Studio User');
});

test('create marks the handle field when the server returns 409', async () => {
  const h = createHarness({
    fetchImpl: async (url, opts) => {
      const method = (opts && opts.method) || 'GET';
      if (method === 'POST') return makeJsonResponse(409, { error: 'Handle already exists' });
      return makeJsonResponse(200, { users: ONE_USER });
    }
  });
  await unlock(h);

  h.els.get('newStudioUserId').value = 'maya';
  h.els.get('newDisplayName').value = 'Maya';
  h.els.get('newPassword').value = 'password123';
  await h.els.get('createUserForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  // No list refresh after a failed create.
  assert.equal(h.fetchCalls.length, 2);
  assert.equal(h.els.get('createUserError').textContent, 'Handle already exists');
  assert.ok(h.els.get('newStudioUserId').classList.contains('is-error'));
  assert.ok(!h.els.get('newPassword').classList.contains('is-error'));
  assert.equal(h.els.get('createUserBtn').disabled, false);
});

test('reset password posts PATCH with the new password', async () => {
  const h = createHarness({
    fetchImpl: async (url, opts) => {
      const method = (opts && opts.method) || 'GET';
      if (method === 'PATCH') return makeJsonResponse(200, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    }
  });
  await unlock(h);

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  assert.ok(h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(h.body.classList.contains('modal-open'));
  assert.equal(h.els.get('resetTargetStudioId').textContent, 'Account: maya');

  h.els.get('resetNewPassword').value = 'newpassword1';
  await h.els.get('resetPasswordForm')
    .dispatch('submit', { type: 'submit', preventDefault() {} })[0];

  assert.equal(h.fetchCalls.length, 2);
  const patch = h.fetchCalls[1];
  assert.equal(patch.method, 'PATCH');
  assert.deepEqual(JSON.parse(patch.body), {
    userId: TEST_USER_UUID,
    password: 'newpassword1'
  });
  // Modal closed after success and the confirm button restored.
  assert.ok(!h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(!h.body.classList.contains('modal-open'));
  assert.equal(h.els.get('confirmResetPasswordBtn').disabled, false);
  assert.equal(h.els.get('confirmResetPasswordBtn').textContent, 'Update Password');
});

test('status toggle posts PATCH with the flipped isActive and refreshes the list', async () => {
  const h = createHarness({
    fetchImpl: async (url, opts) => {
      const method = (opts && opts.method) || 'GET';
      if (method === 'PATCH') return makeJsonResponse(200, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    }
  });
  await unlock(h);

  // Active user -> the Disable button sends isActive false.
  const disableBtn = clickRowAction(h, 'toggle-status', TEST_USER_UUID, 'maya', true);
  await flushMicrotasks();
  assert.equal(h.fetchCalls.length, 3); // unlock GET, PATCH, refresh GET
  assert.equal(h.fetchCalls[1].method, 'PATCH');
  assert.deepEqual(JSON.parse(h.fetchCalls[1].body), {
    userId: TEST_USER_UUID,
    isActive: false
  });
  assert.equal(disableBtn.disabled, false);

  // Inactive user -> the Enable button sends isActive true.
  clickRowAction(h, 'toggle-status', TEST_USER_UUID, 'maya', false);
  await flushMicrotasks();
  assert.equal(h.fetchCalls.length, 5);
  assert.deepEqual(JSON.parse(h.fetchCalls[3].body), {
    userId: TEST_USER_UUID,
    isActive: true
  });
});

test('delete posts DELETE with the user id and refreshes the list', async () => {
  const h = createHarness({
    fetchImpl: async (url, opts) => {
      const method = (opts && opts.method) || 'GET';
      if (method === 'DELETE') return makeJsonResponse(200, { ok: true });
      return makeJsonResponse(200, { users: ONE_USER });
    }
  });
  await unlock(h);

  clickRowAction(h, 'delete-user', TEST_USER_UUID, 'maya');
  assert.ok(h.els.get('deleteUserModalOverlay').classList.contains('open'));
  assert.ok(h.body.classList.contains('modal-open'));
  assert.ok(h.els.get('deleteUserMessage').textContent.includes('maya'));

  await h.els.get('confirmDeleteUserBtn').dispatch('click', { type: 'click' })[0];

  // Unlock GET, DELETE, refresh GET.
  assert.equal(h.fetchCalls.length, 3);
  const del = h.fetchCalls[1];
  assert.equal(del.method, 'DELETE');
  assert.deepEqual(JSON.parse(del.body), { userId: TEST_USER_UUID });
  assert.ok(!h.els.get('deleteUserModalOverlay').classList.contains('open'));
  assert.ok(!h.body.classList.contains('modal-open'));
  assert.equal(h.els.get('confirmDeleteUserBtn').disabled, false);
  assert.equal(h.els.get('confirmDeleteUserBtn').textContent, 'Confirm Delete');
});

test('401 from create, toggle, reset or delete locks the console', async () => {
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
    const h = createHarness({
      fetchImpl: async (url, opts) => {
        const method = (opts && opts.method) || 'GET';
        if (method === 'GET') return makeJsonResponse(200, { users: ONE_USER });
        return makeJsonResponse(401, { error: 'Admin secret revoked' });
      }
    });
    await unlock(h);
    await scenario.run(h);

    // Back at the gate with the server message; stored key cleared.
    assert.ok(!h.els.get('adminGateView').classList.contains('hidden'), scenario.name);
    assert.ok(h.els.get('adminConsoleView').classList.contains('hidden'), scenario.name);
    assert.equal(h.sessionStore.has(SESSION_ADMIN_SECRET_KEY), false, scenario.name);
    assert.equal(h.els.get('adminSecretInput').value, '', scenario.name);
    assert.equal(h.els.get('adminGateError').textContent, 'Admin secret revoked', scenario.name);
  }
});

test('Escape closes an open modal', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(200, { users: ONE_USER })
  });
  await unlock(h);

  clickRowAction(h, 'reset-password', TEST_USER_UUID, 'maya');
  assert.ok(h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(h.body.classList.contains('modal-open'));

  h.dispatchDocument('keydown', { key: 'Escape' });

  assert.ok(!h.els.get('resetPasswordModalOverlay').classList.contains('open'));
  assert.ok(!h.els.get('deleteUserModalOverlay').classList.contains('open'));
  assert.ok(!h.body.classList.contains('modal-open'));
});

test('a display name containing markup is rendered escaped', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(200, {
      users: [{
        id: TEST_USER_UUID,
        studioUserId: 'maya',
        displayName: '<img src=x onerror=alert(1)>',
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z'
      }]
    })
  });

  await unlock(h);

  const bodyHtml = h.els.get('usersTableBody').innerHTML;
  assert.ok(bodyHtml.includes('&lt;img'));
  assert.ok(!bodyHtml.includes('<img'));
  assert.ok(bodyHtml.includes('onerror=alert(1)'));
});

test('an empty user list shows the empty state', async () => {
  const h = createHarness({
    fetchImpl: async () => makeJsonResponse(200, { users: [] })
  });

  await unlock(h);

  assert.ok(!h.els.get('usersEmptyState').classList.contains('hidden'));
  assert.ok(h.els.get('usersTableWrapper').classList.contains('hidden'));
  assert.equal(h.els.get('usersTableBody').innerHTML, '');
  assert.equal(h.els.get('adminUserCountPill').textContent, '0 Users');
});
