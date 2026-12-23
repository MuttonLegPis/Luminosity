'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const AUTH_JS = fs.readFileSync(path.join(ROOT, 'assets/js/auth.js'), 'utf8');
const PUSH_JS = fs.readFileSync(path.join(ROOT, 'assets/js/push.js'), 'utf8');

function createStorageMock(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k) {
      return map.has(String(k)) ? map.get(String(k)) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    _dump() {
      return Object.fromEntries(map.entries());
    }
  };
}

function createSubscriptionMock(endpoint, overrides) {
  const opts = overrides || {};
  let unsubscribed = false;
  const sub = {
    endpoint: endpoint,
    keys: {
      p256dh: opts.p256dh || 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: opts.auth || 'tBHItJI5svbpez7KI4CCXg'
    },
    toJSON() {
      return {
        endpoint: this.endpoint,
        keys: {
          p256dh: this.keys.p256dh,
          auth: this.keys.auth
        }
      };
    },
    async unsubscribe() {
      unsubscribed = true;
      if (typeof opts.onUnsubscribe === 'function') {
        await opts.onUnsubscribe();
      }
      return true;
    },
    get wasUnsubscribed() {
      return unsubscribed;
    }
  };
  return sub;
}

function createBrowserEnv(options) {
  const opts = options || {};
  const localStorage = createStorageMock(opts.localStorage);
  const sessionStorage = createStorageMock(opts.sessionStorage);
  const windowListeners = new Map();
  const swListeners = new Map();
  const dispatchedEvents = [];
  const locationRedirects = [];
  const swRegistrations = [];
  let permissionRequestCount = 0;
  let indexedDbAccessed = false;

  let currentSub = opts.subscription || null;
  let subscribedCalls = [];

  const registration = {
    scope: '/',
    pushManager: {
      async getSubscription() {
        return currentSub;
      },
      async subscribe(subscribeOpts) {
        subscribedCalls.push(subscribeOpts);
        if (typeof opts.onSubscribe === 'function') {
          currentSub = await opts.onSubscribe(subscribeOpts);
          return currentSub;
        }
        currentSub = createSubscriptionMock(
          opts.newSubscriptionEndpoint || 'https://push.example.com/sub/new-1'
        );
        return currentSub;
      }
    }
  };

  const serviceWorker = {
    async register(url, regOpts) {
      swRegistrations.push({ url: url, opts: regOpts });
      return registration;
    },
    async getRegistration() {
      return opts.noExistingRegistration ? null : registration;
    },
    addEventListener(type, fn) {
      if (!swListeners.has(type)) swListeners.set(type, []);
      swListeners.get(type).push(fn);
    },
    emitMessage(data) {
      const fns = swListeners.get('message') || [];
      for (const fn of fns) {
        fn({ data: data });
      }
    }
  };

  let permissionValue = opts.permission || 'default';
  const NotificationMock = {
    get permission() {
      return permissionValue;
    },
    async requestPermission() {
      permissionRequestCount += 1;
      if (typeof opts.onRequestPermission === 'function') {
        permissionValue = await opts.onRequestPermission();
      }
      return permissionValue;
    }
  };

  function CustomEventMock(type, init) {
    this.type = type;
    this.detail = init && init.detail !== undefined ? init.detail : null;
  }

  const fetchCalls = [];
  const fetchMock = async function (url, init) {
    const call = {
      url: String(url),
      method: (init && init.method) || 'GET',
      headers: (init && init.headers) || {},
      body: init && init.body ? String(init.body) : '',
      signal: init && init.signal ? init.signal : null
    };
    fetchCalls.push(call);
    if (typeof opts.fetchHandler === 'function') {
      return await opts.fetchHandler(call, fetchCalls);
    }
    return {
      ok: true,
      status: 200,
      async json() { return {}; }
    };
  };

  const windowObj = {
    localStorage: localStorage,
    sessionStorage: sessionStorage,
    navigator: {
      userAgent: opts.userAgent || 'Mozilla/5.0 (X11; Linux x86_64) Chrome/125.0.0.0',
      platform: opts.platform || 'Linux x86_64',
      maxTouchPoints: opts.maxTouchPoints || 0,
      standalone: opts.standalone === true,
      serviceWorker: serviceWorker
    },
    PushManager: function PushManager() {},
    Notification: NotificationMock,
    CustomEvent: CustomEventMock,
    AbortController: AbortController,
    location: {
      replace(url) {
        locationRedirects.push(String(url));
      }
    },
    matchMedia(query) {
      return {
        matches: Boolean(opts.standaloneMatchMedia && query === '(display-mode: standalone)')
      };
    },
    atob(str) {
      return Buffer.from(str, 'base64').toString('binary');
    },
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      dispatchedEvents.push(evt);
      const fns = windowListeners.get(evt.type) || [];
      for (const fn of fns) {
        fn(evt);
      }
      return true;
    },
    fetch: fetchMock,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    console: {
      warn() {},
      error() {}
    }
  };

  Object.defineProperty(windowObj, 'indexedDB', {
    get() {
      indexedDbAccessed = true;
      throw new Error('indexedDB must never be accessed by push client');
    }
  });

  windowObj.window = windowObj;

  const context = vm.createContext(Object.assign({}, windowObj, {
    window: windowObj,
    self: windowObj,
    globalThis: windowObj,
    URL: URL,
    Uint8Array: Uint8Array,
    Promise: Promise,
    Date: Date,
    Number: Number,
    String: String,
    Boolean: Boolean,
    Object: Object,
    Array: Array,
    Error: Error,
    encodeURIComponent: encodeURIComponent,
    decodeURIComponent: decodeURIComponent,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    AbortController: AbortController,
    fetch: fetchMock
  }));

  vm.runInContext(AUTH_JS, context, { filename: 'assets/js/auth.js' });
  vm.runInContext(PUSH_JS, context, { filename: 'assets/js/push.js' });

  return {
    window: windowObj,
    localStorage: localStorage,
    sessionStorage: sessionStorage,
    fetchCalls: fetchCalls,
    dispatchedEvents: dispatchedEvents,
    locationRedirects: locationRedirects,
    swRegistrations: swRegistrations,
    serviceWorker: serviceWorker,
    subscribedCalls: subscribedCalls,
    get currentSub() {
      return currentSub;
    },
    set currentSub(val) {
      currentSub = val;
    },
    get permissionRequestCount() {
      return permissionRequestCount;
    },
    get indexedDbAccessed() {
      return indexedDbAccessed;
    }
  };
}

function makeSessionJson(overrides) {
  const o = overrides || {};
  const nowSec = Math.floor(Date.now() / 1000);
  return JSON.stringify({
    access_token: o.access_token || 'jwt-token-user-a',
    refresh_token: o.refresh_token !== undefined ? o.refresh_token : 'refresh-token-user-a',
    expires_in: 3600,
    expires_at: o.expires_at || (nowSec + 3600),
    token_type: 'bearer',
    user: {
      id: o.userId || 'user-A',
      studioUserId: o.studioUserId || 'studio_a',
      displayName: o.displayName || 'Studio A'
    }
  });
}

test('explicit logout sends DELETE /api/push/subscriptions BEFORE POST /api/auth/logout and clears local state', async () => {
  const endpoint = 'https://push.example.com/sub/device-1';
  const sub = createSubscriptionMock(endpoint);
  const eventsOrder = [];

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: sub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    localStorage: {
      'luminosity:active_user_id': 'user-A',
      'luminosity:u:user-A:projects-data': '[{"id":"prj_1"}]',
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      eventsOrder.push(`${call.method} ${call.url}`);
      return { ok: true, status: 200, async json() { return { deleted: true }; } };
    }
  });

  await env.window.LuminosityAuth.logout({ unsubscribePush: true });

  assert.deepEqual(eventsOrder, [
    'DELETE /api/push/subscriptions',
    'POST /api/auth/logout'
  ]);
  assert.equal(env.fetchCalls[0].headers.Authorization, 'Bearer tok-A');
  assert.deepEqual(JSON.parse(env.fetchCalls[0].body), { endpoint: endpoint });
  assert.equal(sub.wasUnsubscribed, true);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), null);
  assert.equal(env.localStorage.getItem('luminosity:u:user-A:projects-data'), null);
  assert.equal(env.sessionStorage.getItem('luminosity:auth_session'), null);
  assert.deepEqual(env.locationRedirects, ['index.html']);
});

test('explicit logout still unsubscribes locally and completes when DELETE /api/push/subscriptions fails offline', async () => {
  const endpoint = 'https://push.example.com/sub/offline-1';
  const sub = createSubscriptionMock(endpoint);

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: sub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    localStorage: {
      'luminosity:active_user_id': 'user-A',
      'luminosity:u:user-A:projects-data': '[{"id":"prj_1"}]',
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/push/subscriptions') {
        throw new Error('Network offline');
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  await env.window.LuminosityAuth.logout({ unsubscribePush: true });

  assert.equal(sub.wasUnsubscribed, true);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), null);
  assert.equal(env.localStorage.getItem('luminosity:u:user-A:projects-data'), null);
  assert.equal(env.fetchCalls.some((c) => c.url === '/api/auth/logout'), true);
  assert.deepEqual(env.locationRedirects, ['index.html']);
});

test('explicit logout aborts stalled DELETE /api/push/subscriptions after ~3s timeout and still completes logout', async () => {
  const endpoint = 'https://push.example.com/sub/stalled-1';
  const sub = createSubscriptionMock(endpoint);
  let deleteSignalAborted = false;

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: sub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    localStorage: {
      'luminosity:active_user_id': 'user-A',
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/push/subscriptions') {
        return await new Promise((_, reject) => {
          if (call.signal) {
            call.signal.addEventListener('abort', () => {
              deleteSignalAborted = true;
              reject(new Error('Aborted'));
            });
          }
        });
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const startedAt = Date.now();
  await env.window.LuminosityAuth.logout({ unsubscribePush: true });
  const elapsedMs = Date.now() - startedAt;

  assert.equal(deleteSignalAborted, true);
  assert.ok(elapsedMs >= 2500 && elapsedMs < 6000, `Expected ~3s timeout, got ${elapsedMs}ms`);
  assert.equal(sub.wasUnsubscribed, true);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);
  assert.equal(env.fetchCalls.some((c) => c.url === '/api/auth/logout'), true);
  assert.deepEqual(env.locationRedirects, ['index.html']);
});

test('401 session expiry in verifyServerSession and refreshSession preserves browser push subscription', async () => {
  const endpoint = 'https://push.example.com/sub/keep-on-401';
  const sub1 = createSubscriptionMock(endpoint);
  const env1 = createBrowserEnv({
    permission: 'granted',
    subscription: sub1,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', refresh_token: '' })
    },
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/auth/session') {
        return { ok: false, status: 401, async json() { return { error: 'Expired' }; } };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const res1 = await env1.window.LuminosityAuth.verifyServerSession();
  assert.equal(res1.valid, false);
  assert.equal(sub1.wasUnsubscribed, false);
  assert.equal(env1.fetchCalls.some((c) => c.url.startsWith('/api/push/subscriptions')), false);
  assert.equal(env1.localStorage.getItem('luminosity:push_owner_user_id'), 'user-A');

  const sub2 = createSubscriptionMock(endpoint);
  const env2 = createBrowserEnv({
    permission: 'granted',
    subscription: sub2,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', refresh_token: 'ref-1' })
    },
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/auth/session') {
        return { ok: false, status: 401, async json() { return { error: 'Invalid refresh' }; } };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const res2 = await env2.window.LuminosityAuth.refreshSession();
  assert.equal(res2.valid, false);
  assert.equal(sub2.wasUnsubscribed, false);
  assert.equal(env2.fetchCalls.some((c) => c.url.startsWith('/api/push/subscriptions')), false);
  assert.equal(env2.localStorage.getItem('luminosity:push_owner_user_id'), 'user-A');
});

test('403 disabled account in verifyServerSession and refreshSession unsubscribes push before logout', async () => {
  const endpoint = 'https://push.example.com/sub/disabled-403';

  for (const mode of ['verify', 'refresh']) {
    const sub = createSubscriptionMock(endpoint);
    const callOrder = [];
    const env = createBrowserEnv({
      permission: 'granted',
      subscription: sub,
      sessionStorage: {
        'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-403', refresh_token: 'ref-403' })
      },
      localStorage: {
        'luminosity:push_owner_user_id': 'user-A',
        'luminosity:push_registered_endpoint': endpoint
      },
      fetchHandler: async (call) => {
        callOrder.push(`${call.method} ${call.url}`);
        if (call.url === '/api/auth/session') {
          return { ok: false, status: 403, async json() { return { error: 'Account disabled' }; } };
        }
        return { ok: true, status: 200, async json() { return { deleted: true }; } };
      }
    });

    const res = mode === 'verify'
      ? await env.window.LuminosityAuth.verifyServerSession()
      : await env.window.LuminosityAuth.refreshSession();

    assert.equal(res.valid, false);
    assert.equal(sub.wasUnsubscribed, true);
    const delIdx = callOrder.indexOf('DELETE /api/push/subscriptions');
    const logoutIdx = callOrder.indexOf('POST /api/auth/logout');
    assert.ok(delIdx !== -1 && logoutIdx !== -1 && delIdx < logoutIdx, `Expected DELETE before logout in ${mode} mode: ${callOrder.join(' -> ')}`);
    assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);
  }
});

test('shared-device user switch immediately unsubscribes prior user subscription and leaves new user opted out', async () => {
  const priorEndpoint = 'https://push.example.com/sub/user-a-device';
  const priorSub = createSubscriptionMock(priorEndpoint);

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: priorSub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-B', studioUserId: 'studio_b', access_token: 'tok-B' })
    },
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': priorEndpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/config') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { pushConfigured: true, vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' };
          }
        };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const state = await env.window.LuminosityPush.initOnBoot();

  assert.equal(priorSub.wasUnsubscribed, true);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), null);
  assert.equal(state.status, 'granted-not-enabled');
  assert.equal(state.subscribed, false);
  assert.equal(env.fetchCalls.some((c) => c.method === 'POST' && c.url === '/api/push/subscriptions'), false);
  assert.equal(env.permissionRequestCount, 0);
});

test('boot and tray-open reconcile deduplicates concurrent calls, auto-re-registers missing server rows, and never auto-prompts', async () => {
  const endpoint = 'https://push.example.com/sub/reconcile-1';
  const sub = createSubscriptionMock(endpoint);
  let getCount = 0;
  let postCount = 0;

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: sub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/config') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { pushConfigured: true, vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' };
          }
        };
      }
      if (call.method === 'GET' && call.url.startsWith('/api/push/subscriptions')) {
        getCount += 1;
        await new Promise((r) => setTimeout(r, 20));
        return {
          ok: true,
          status: 200,
          async json() {
            return { configured: true, count: 0, endpoints: [], registered: false };
          }
        };
      }
      if (call.method === 'POST' && call.url === '/api/push/subscriptions') {
        postCount += 1;
        return {
          ok: true,
          status: 200,
          async json() {
            return { registered: true, endpoint: endpoint };
          }
        };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const [stateBoot, stateTray] = await Promise.all([
    env.window.LuminosityPush.reconcile({ reason: 'boot' }),
    env.window.LuminosityPush.reconcile({ reason: 'tray-open' })
  ]);

  assert.equal(getCount, 1);
  assert.equal(postCount, 1);
  assert.equal(stateBoot.status, 'enabled');
  assert.equal(stateTray.status, 'enabled');
  assert.equal(stateBoot.serverSynced, true);
  assert.equal(env.permissionRequestCount, 0);
});

test('reconcile transitions to reconnect-error when auto-re-registration fails or local subscription was unexpectedly dropped', async () => {
  const endpoint = 'https://push.example.com/sub/broken-1';
  const sub = createSubscriptionMock(endpoint);

  // Case 1: Server auto-re-registration fails (500)
  const envFail = createBrowserEnv({
    permission: 'granted',
    subscription: sub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/config') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { pushConfigured: true, vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' };
          }
        };
      }
      if (call.method === 'GET' && call.url.startsWith('/api/push/subscriptions')) {
        return { ok: true, status: 200, async json() { return { configured: true, count: 0, registered: false }; } };
      }
      if (call.method === 'POST' && call.url === '/api/push/subscriptions') {
        return { ok: false, status: 500, async json() { return { error: 'Server failure' }; } };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const failedState = await envFail.window.LuminosityPush.reconcile({ reason: 'boot' });
  assert.equal(failedState.status, 'reconnect-error');
  assert.equal(failedState.serverSynced, false);
  assert.equal(
    envFail.dispatchedEvents.some((e) => e.type === 'studio:push-state-change' && e.detail.status === 'reconnect-error'),
    true
  );

  // Case 2: Browser unexpectedly dropped local subscription while owner + endpoint markers existed
  const envDropped = createBrowserEnv({
    permission: 'granted',
    subscription: null,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': endpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/config') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { pushConfigured: true, vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' };
          }
        };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const droppedState = await envDropped.window.LuminosityPush.reconcile({ reason: 'tray-open' });
  assert.equal(droppedState.status, 'reconnect-error');
  assert.equal(droppedState.subscribed, false);
  assert.equal(
    envDropped.dispatchedEvents.some((e) => e.type === 'studio:push-state-change' && e.detail.status === 'reconnect-error'),
    true
  );
});

test('service worker rotation message syncs new subscription, deletes old endpoint, and never accesses indexedDB', async () => {
  const oldEndpoint = 'https://push.example.com/sub/old-rot';
  const newEndpoint = 'https://push.example.com/sub/new-rot';
  const existingSub = createSubscriptionMock(oldEndpoint);

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: existingSub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': oldEndpoint
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/config') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { pushConfigured: true, vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' };
          }
        };
      }
      if (call.method === 'GET' && call.url.startsWith('/api/push/subscriptions')) {
        return { ok: true, status: 200, async json() { return { configured: true, count: 1, registered: true }; } };
      }
      return { ok: true, status: 200, async json() { return { registered: true, deleted: true }; } };
    }
  });

  await env.window.LuminosityPush.initOnBoot();
  assert.equal(env.swRegistrations.length, 1);
  assert.equal(env.swRegistrations[0].url, '/sw.js');
  assert.equal(env.swRegistrations[0].opts.scope, '/');

  env.serviceWorker.emitMessage({
    type: 'luminosity:push-subscription-changed',
    oldEndpoint: oldEndpoint,
    subscription: {
      endpoint: newEndpoint,
      keys: {
        p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
        auth: 'tBHItJI5svbpez7KI4CCXg'
      }
    }
  });

  await new Promise((r) => setTimeout(r, 30));

  const postCall = env.fetchCalls.find((c) => c.method === 'POST' && c.url === '/api/push/subscriptions');
  const deleteCall = env.fetchCalls.find((c) => c.method === 'DELETE' && c.url === '/api/push/subscriptions');

  assert.ok(postCall, 'Expected POST /api/push/subscriptions on rotation');
  assert.equal(JSON.parse(postCall.body).endpoint, newEndpoint);
  assert.ok(deleteCall, 'Expected DELETE /api/push/subscriptions for oldEndpoint');
  assert.equal(JSON.parse(deleteCall.body).endpoint, oldEndpoint);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), newEndpoint);
  assert.equal(env.indexedDbAccessed, false);
  assert.equal(PUSH_JS.includes('indexedDB'), false);
});

test('HTML entry points link manifest/Apple icons and load assets/js/push.js only on authenticated pages before requireSession', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const trackerHtml = fs.readFileSync(path.join(ROOT, 'tracker.html'), 'utf8');
  const invoicesHtml = fs.readFileSync(path.join(ROOT, 'invoices.html'), 'utf8');

  for (const [name, html] of [['index.html', indexHtml], ['tracker.html', trackerHtml], ['invoices.html', invoicesHtml]]) {
    assert.ok(html.includes('rel="manifest" href="/manifest.webmanifest"'), `${name} missing manifest link`);
    assert.ok(html.includes('name="theme-color" content="#12100e"'), `${name} missing theme-color meta`);
    assert.ok(html.includes('apple-touch-icon-180.png'), `${name} missing apple-touch-icon-180.png`);
    assert.ok(html.includes('icon-192.png'), `${name} missing icon-192.png`);
  }

  // index.html must never load assets/js/push.js or register /sw.js
  assert.equal(indexHtml.includes('assets/js/push.js'), false);
  assert.equal(indexHtml.includes('/sw.js'), false);

  // tracker.html and invoices.html must load assets/js/push.js strictly before requireSession()
  for (const [name, html] of [['tracker.html', trackerHtml], ['invoices.html', invoicesHtml]]) {
    const pushIdx = html.indexOf('<script src="assets/js/push.js"></script>');
    const reqIdx = html.indexOf('LuminosityAuth.requireSession()');
    assert.ok(pushIdx !== -1, `${name} missing assets/js/push.js script tag`);
    assert.ok(reqIdx !== -1, `${name} missing requireSession() call`);
    assert.ok(pushIdx < reqIdx, `${name} must load assets/js/push.js before requireSession()`);
  }
});

test('explicit subscribe() requests permission, registers with server, rolls back on failure, and unsubscribe() cleans up', async () => {
  const createdEndpoint = 'https://push.example.com/sub/gesture-1';
  let createdSub = null;
  let serverShouldFail = true;

  const env = createBrowserEnv({
    permission: 'default',
    onRequestPermission: async () => 'granted',
    onSubscribe: async () => {
      createdSub = createSubscriptionMock(createdEndpoint);
      return createdSub;
    },
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    fetchHandler: async (call) => {
      if (call.url === '/api/config') {
        return {
          ok: true,
          status: 200,
          async json() {
            return { pushConfigured: true, vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' };
          }
        };
      }
      if (call.method === 'POST' && call.url === '/api/push/subscriptions') {
        if (serverShouldFail) {
          return { ok: false, status: 500, async json() { return { error: 'Server error' }; } };
        }
        return { ok: true, status: 200, async json() { return { registered: true, endpoint: createdEndpoint }; } };
      }
      if (call.method === 'DELETE' && call.url === '/api/push/subscriptions') {
        return { ok: true, status: 200, async json() { return { deleted: true }; } };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  // First attempt: server returns 500 -> newly created local subscription must be rolled back
  const failRes = await env.window.LuminosityPush.subscribe();
  assert.equal(failRes.ok, false);
  assert.equal(failRes.state.status, 'reconnect-error');
  assert.equal(createdSub.wasUnsubscribed, true);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);
  assert.equal(env.permissionRequestCount, 1);

  // Reset mock sub and retry with server succeeding
  env.currentSub = null;
  serverShouldFail = false;
  const okRes = await env.window.LuminosityPush.subscribe();
  assert.equal(okRes.ok, true);
  assert.equal(okRes.state.status, 'enabled');
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), 'user-A');
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), createdEndpoint);

  // Explicit unsubscribe() removes server row, unsubscribes locally, and clears markers
  const unsubRes = await env.window.LuminosityPush.unsubscribe();
  assert.equal(unsubRes.ok, true);
  assert.equal(unsubRes.state.status, 'granted-not-enabled');
  assert.equal(createdSub.wasUnsubscribed, true);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), null);
});

