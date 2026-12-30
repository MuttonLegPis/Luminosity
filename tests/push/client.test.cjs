'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PATHS = require('../_paths.cjs');
const { PUSH_CLIENT_SCRIPTS, readScripts, runScripts } = PATHS;
const AUTH_JS = fs.readFileSync(PATHS.AUTH_JS, 'utf8');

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
  const getRegistrationCalls = [];
  let permissionRequestCount = 0;
  let indexedDbAccessed = false;

  let currentSub = opts.subscription || null;
  let subscribedCalls = [];

  const origin = Object.prototype.hasOwnProperty.call(opts, 'origin')
    ? opts.origin
    : 'https://luminavfilms.com';

  const registration = {
    scope: opts.registrationScope || (origin ? origin + '/luminosity/' : '/luminosity/'),
    active: Object.prototype.hasOwnProperty.call(opts, 'registrationActive')
      ? opts.registrationActive
      : { state: 'activated' },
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
    ready: Object.prototype.hasOwnProperty.call(opts, 'serviceWorkerReady')
      ? opts.serviceWorkerReady
      : Promise.resolve(registration),
    async register(url, regOpts) {
      swRegistrations.push({ url: url, opts: regOpts });
      return registration;
    },
    async getRegistration(scopeArg) {
      getRegistrationCalls.push(scopeArg);
      if (typeof opts.getRegistrationImpl === 'function') {
        return await opts.getRegistrationImpl(scopeArg);
      }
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

  if (Object.prototype.hasOwnProperty.call(opts, 'getRegistrations')) {
    if (opts.getRegistrations !== undefined) {
      serviceWorker.getRegistrations = opts.getRegistrations;
    }
  }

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
      origin: origin,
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

  vm.runInContext(AUTH_JS, context, { filename: 'luminosity/scripts/core/auth.js' });
  runScripts(context, PUSH_CLIENT_SCRIPTS);

  return {
    window: windowObj,
    localStorage: localStorage,
    sessionStorage: sessionStorage,
    fetchCalls: fetchCalls,
    dispatchedEvents: dispatchedEvents,
    locationRedirects: locationRedirects,
    swRegistrations: swRegistrations,
    getRegistrationCalls: getRegistrationCalls,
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
  assert.deepEqual(env.locationRedirects, ['/luminosity/login']);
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
  assert.deepEqual(env.locationRedirects, ['/luminosity/login']);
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
  assert.deepEqual(env.locationRedirects, ['/luminosity/login']);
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
  assert.equal(env.swRegistrations[0].url, '/luminosity/sw.js');
  assert.equal(env.swRegistrations[0].opts.scope, '/luminosity/');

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
  assert.equal(readScripts(PUSH_CLIENT_SCRIPTS).includes('indexedDB'), false);
});

test('HTML entry points link manifest/Apple icons, load push/client.js only on authenticated pages before requireSession, and isolate root index.html', () => {
  const portalHtml = fs.readFileSync(PATHS.PORTAL_HTML, 'utf8');
  const trackerHtml = fs.readFileSync(PATHS.TRACKER_HTML, 'utf8');
  const invoicesHtml = fs.readFileSync(PATHS.INVOICES_HTML, 'utf8');
  const rootIndexHtml = fs.readFileSync(PATHS.ROOT_INDEX_HTML, 'utf8');

  for (const [name, html] of [
    ['luminosity/index.html', portalHtml],
    ['luminosity/tracker.html', trackerHtml],
    ['luminosity/invoices.html', invoicesHtml]
  ]) {
    assert.ok(html.includes('rel="manifest" href="/luminosity/manifest.webmanifest"'), `${name} missing manifest link`);
    assert.ok(html.includes('name="theme-color" content="#12100e"'), `${name} missing theme-color meta`);
    assert.ok(html.includes('/luminosity/images/icons/apple-touch-icon-180.png'), `${name} missing apple-touch-icon-180.png`);
    assert.ok(html.includes('/luminosity/images/icons/icon-192.png'), `${name} missing icon-192.png`);
  }

  // luminosity/index.html must never load /luminosity/scripts/push/client.js or register /luminosity/sw.js
  assert.equal(portalHtml.includes('/luminosity/scripts/push/client.js'), false);
  assert.equal(portalHtml.includes('/luminosity/sw.js'), false);

  // luminosity/tracker.html and luminosity/invoices.html must load push/client.js strictly before require-session.js
  for (const [name, html] of [['luminosity/tracker.html', trackerHtml], ['luminosity/invoices.html', invoicesHtml]]) {
    const pushIdx = html.indexOf('<script src="/luminosity/scripts/push/client.js"></script>');
    const reqIdx = html.indexOf('<script src="/luminosity/scripts/core/require-session.js"></script>');
    assert.ok(pushIdx !== -1, `${name} missing /luminosity/scripts/push/client.js script tag`);
    assert.ok(reqIdx !== -1, `${name} missing /luminosity/scripts/core/require-session.js script tag`);
    assert.ok(pushIdx < reqIdx, `${name} must load /luminosity/scripts/push/client.js before require-session.js`);
  }
  const requireSessionSrc = fs.readFileSync(PATHS.REQUIRE_SESSION_JS, 'utf8');
  assert.ok(requireSessionSrc.includes('LuminosityAuth.requireSession()'), 'require-session.js must invoke LuminosityAuth.requireSession()');

  // Root index.html must link to /luminosity and stay isolated from Luminosity scripts, manifest, and /admin (D-05)
  assert.ok(rootIndexHtml.includes('href="/luminosity"'), 'root index.html must link to /luminosity');
  assert.equal(rootIndexHtml.includes('auth.js'), false, 'root index.html must not load auth.js');
  assert.equal(rootIndexHtml.includes('db.js'), false, 'root index.html must not load db.js');
  assert.equal(rootIndexHtml.includes('push/client.js'), false, 'root index.html must not load push/client.js');
  assert.equal(rootIndexHtml.includes('manifest.webmanifest'), false, 'root index.html must not link manifest.webmanifest');
  assert.equal(rootIndexHtml.includes('/admin'), false, 'root index.html must not expose /admin');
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

test('unowned browser PushSubscription without owner marker is immediately unsubscribed and never auto-registered (CR-04)', async () => {
  const priorEndpoint = 'https://push.example.com/sub/unowned-device';
  const priorSub = createSubscriptionMock(priorEndpoint);

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: priorSub,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-B', studioUserId: 'studio_b', access_token: 'tok-B' })
    },
    localStorage: {},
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
  assert.equal(state.status, 'granted-not-enabled');
  assert.equal(state.subscribed, false);
  assert.equal(env.fetchCalls.some((c) => c.method === 'POST' && c.url === '/api/push/subscriptions'), false);
  assert.equal(env.permissionRequestCount, 0);
});

test('first-visit subscribe() awaits navigator.serviceWorker.ready when registration.active is null (WR-02)', async () => {
  const events = [];
  const createdEndpoint = 'https://push.example.com/sub/first-visit-active';
  let resolveReady;
  const readyPromise = new Promise((resolve) => {
    resolveReady = resolve;
  });

  const readyReg = {
    scope: 'https://luminavfilms.com/luminosity/',
    active: { state: 'activated' },
    pushManager: {
      async getSubscription() {
        return null;
      },
      async subscribe(subOpts) {
        events.push('readyReg.pushManager.subscribe');
        assert.equal(subOpts.userVisibleOnly, true);
        return createSubscriptionMock(createdEndpoint);
      }
    }
  };

  const env = createBrowserEnv({
    permission: 'granted',
    registrationActive: null,
    serviceWorkerReady: readyPromise,
    onSubscribe: async () => {
      events.push('inactiveReg.pushManager.subscribe');
      throw new Error('must not subscribe on inactive registration');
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
        events.push('POST /api/push/subscriptions');
        return { ok: true, status: 200, async json() { return { registered: true, endpoint: createdEndpoint }; } };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  const subPromise = env.window.LuminosityPush.subscribe();
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(env.subscribedCalls.length, 0, 'must not call subscribe on inactive registration');
  assert.deepEqual(events, [], 'pushManager.subscribe must wait until serviceWorker.ready resolves');

  events.push('resolveReady');
  resolveReady(readyReg);

  const res = await subPromise;
  assert.equal(res.ok, true);
  assert.equal(res.state.status, 'enabled');
  assert.equal(res.endpoint, createdEndpoint);
  assert.deepEqual(events, ['resolveReady', 'readyReg.pushManager.subscribe', 'POST /api/push/subscriptions']);
});

test('bootTracker() invokes LuminosityPush.initOnBoot() fire-and-forget outside Promise.all before renderAll() (WR-03)', () => {
  const trackerAppSource = fs.readFileSync(PATHS.TRACKER_APP_JS, 'utf8');
  const startIdx = trackerAppSource.indexOf('async function bootTracker()');
  const endIdx = trackerAppSource.indexOf('T.bootTracker = bootTracker;', startIdx);
  assert.ok(startIdx !== -1 && endIdx > startIdx, 'bootTracker() function not found in luminosity/scripts/tracker/app.js');

  const bootBody = trackerAppSource.slice(startIdx, endIdx);
  const promiseAllMatch = bootBody.match(/await\s+Promise\.all\(\[[\s\S]*?\]\);/);
  assert.ok(promiseAllMatch, 'await Promise.all([...]) not found in bootTracker()');
  assert.equal(
    promiseAllMatch[0].includes('LuminosityPush.initOnBoot'),
    false,
    'Promise.all before renderAll() must not await LuminosityPush.initOnBoot'
  );
  assert.match(
    bootBody,
    /window\.LuminosityPush\.initOnBoot\(\)\.catch\(/,
    'bootTracker() must still invoke window.LuminosityPush.initOnBoot().catch(...)'
  );
});

test('offline and 5xx /api/config errors report reconnect-error without caching failure and recover cleanly (WR-05)', async () => {
  const endpoint = 'https://push.example.com/sub/owned-offline';
  const sub = createSubscriptionMock(endpoint);
  let configMode = 'network-error';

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
        if (configMode === 'network-error') {
          throw new Error('Offline network failure');
        }
        if (configMode === '503') {
          return { ok: false, status: 503, async json() { return { error: 'Service unavailable' }; } };
        }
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
      return { ok: true, status: 200, async json() { return {}; } };
    }
  });

  // 1. Network error -> reconnect-error (not unconfigured), preserving subscribed: true
  const offlineState = await env.window.LuminosityPush.reconcile({ reason: 'boot' });
  assert.equal(offlineState.status, 'reconnect-error');
  assert.equal(offlineState.subscribed, true);
  assert.equal(offlineState.serverSynced, false);
  assert.equal(offlineState.endpoint, endpoint);

  // 2. Transient 503 -> still reconnect-error (error was not cached)
  configMode = '503';
  const status503State = await env.window.LuminosityPush.reconcile({ reason: 'tray-open' });
  assert.equal(status503State.status, 'reconnect-error');
  assert.equal(status503State.subscribed, true);
  assert.equal(status503State.serverSynced, false);

  // 3. Recovery on 200 OK -> transitions cleanly to enabled without requiring forceConfigRefresh
  configMode = 'ok';
  const recoveredState = await env.window.LuminosityPush.reconcile({ reason: 'tray-open' });
  assert.equal(recoveredState.status, 'enabled');
  assert.equal(recoveredState.subscribed, true);
  assert.equal(recoveredState.serverSynced, true);
  assert.equal(recoveredState.endpoint, endpoint);
});

test('pushsubscriptionchange with empty oldEndpoint deletes fallback previousEndpoint captured before overwrite (WR-08)', async () => {
  const oldEndpoint = 'https://push.example.com/sub/prev-firefox';
  const newEndpoint = 'https://push.example.com/sub/rot-firefox';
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

  // Emit rotation event with empty oldEndpoint (simulating Firefox/Safari nullable oldSubscription)
  env.serviceWorker.emitMessage({
    type: 'luminosity:push-subscription-changed',
    oldEndpoint: '',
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

  assert.ok(postCall, 'Expected POST /api/push/subscriptions for rotated endpoint');
  assert.equal(JSON.parse(postCall.body).endpoint, newEndpoint);
  assert.ok(deleteCall, 'Expected DELETE /api/push/subscriptions using fallback previousEndpoint');
  assert.equal(JSON.parse(deleteCall.body).endpoint, oldEndpoint);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), newEndpoint);
});

test('G-06-1: subscribe() surfaces actionable guidance for Brave, AbortError, NotAllowedError, and generic errors', async () => {
  const cases = [
    {
      label: 'Brave AbortError',
      isBrave: true,
      err: Object.assign(new Error('Registration failed - push service error'), { name: 'AbortError' }),
      check(msg) {
        assert.ok(msg.includes('brave://settings/privacy'), msg);
        assert.ok(msg.includes('Use Google services for push messaging'), msg);
      }
    },
    {
      label: 'non-Brave AbortError',
      isBrave: false,
      err: Object.assign(new Error('Registration failed - push service error'), { name: 'AbortError' }),
      check(msg) {
        assert.ok(msg.includes('AbortError'), msg);
        assert.ok(msg.includes('browser settings'), msg);
      }
    },
    {
      label: 'NotAllowedError',
      isBrave: false,
      err: Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
      check(msg) {
        assert.equal(msg, 'Notification permission is blocked in your browser settings.');
      }
    },
    {
      label: 'generic error',
      isBrave: false,
      err: new Error('boom'),
      check(msg) {
        assert.equal(msg, 'Could not subscribe this browser to push notifications.');
      }
    }
  ];

  for (const tc of cases) {
    const env = createBrowserEnv({
      permission: 'granted',
      subscription: null,
      onSubscribe: async () => {
        throw tc.err;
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
        return { ok: true, status: 200, async json() { return {}; } };
      }
    });

    if (tc.isBrave) {
      env.window.navigator.brave = {
        async isBrave() {
          return true;
        }
      };
    }

    const res = await env.window.LuminosityPush.subscribe();
    assert.equal(res.ok, false, tc.label);
    assert.equal(res.state.status, 'reconnect-error', tc.label);
    assert.equal(res.state.error, res.error, tc.label);
    tc.check(res.error);
  }
});

test('DEBT-04: getExistingRegistration strictly queries /luminosity/ without unscoped fallback and ignores legacy root scope', async () => {
  // Case A: no /luminosity/ registration exists -> must NOT call unscoped getRegistration()
  const envA = createBrowserEnv({
    permission: 'granted',
    noExistingRegistration: true,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    }
  });

  await envA.window.LuminosityPush.cleanupOnLogout({ accessToken: 'tok-A' });
  assert.deepEqual(envA.getRegistrationCalls, ['/luminosity/']);

  // Case B: getRegistration('/luminosity/') returns a legacy root scope registration (origin + '/') -> ignored
  let legacyUnsubscribeCalled = false;
  const legacyRootReg = {
    scope: 'https://luminavfilms.com/',
    pushManager: {
      async getSubscription() {
        return {
          endpoint: 'https://push.example.com/sub/legacy-root',
          async unsubscribe() {
            legacyUnsubscribeCalled = true;
            return true;
          }
        };
      }
    }
  };
  const envB = createBrowserEnv({
    permission: 'granted',
    getRegistrationImpl: async () => legacyRootReg,
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    }
  });

  const resB = await envB.window.LuminosityPush.unsubscribe();
  assert.equal(resB.ok, true);
  assert.deepEqual(envB.getRegistrationCalls, ['/luminosity/']);
  assert.equal(legacyUnsubscribeCalled, false, 'legacy root registration must be ignored by getExistingRegistration');
});

test('DEBT-04: initOnBoot performs one-time cleanup of legacy root /sw.js without touching /luminosity/ or /special/ registrations', async () => {
  const legacyEndpoint = 'https://push.example.com/sub/legacy-v011';
  const legacySub = createSubscriptionMock(legacyEndpoint);
  let legacyUnregistered = 0;
  let lumUnregistered = 0;
  let specialUnregistered = 0;
  let getRegistrationsCount = 0;

  const legacyRootReg = {
    scope: 'https://luminavfilms.com/',
    pushManager: {
      async getSubscription() {
        return legacySub;
      }
    },
    async unregister() {
      legacyUnregistered += 1;
      return true;
    }
  };
  const lumReg = {
    scope: 'https://luminavfilms.com/luminosity/',
    pushManager: {
      async getSubscription() {
        return null;
      }
    },
    async unregister() {
      lumUnregistered += 1;
      return true;
    }
  };
  const specialReg = {
    scope: 'https://luminavfilms.com/special/',
    pushManager: {
      async getSubscription() {
        return null;
      }
    },
    async unregister() {
      specialUnregistered += 1;
      return true;
    }
  };

  const env = createBrowserEnv({
    permission: 'default',
    subscription: null,
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': legacyEndpoint
    },
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    getRegistrations: async () => {
      getRegistrationsCount += 1;
      return [legacyRootReg, lumReg, specialReg];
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
      return { ok: true, status: 200, async json() { return { deleted: true }; } };
    }
  });

  await env.window.LuminosityPush.initOnBoot();

  assert.equal(getRegistrationsCount, 1);
  assert.equal(legacySub.wasUnsubscribed, true, 'legacy root push subscription must be unsubscribed');
  assert.equal(legacyUnregistered, 1, 'legacy root SW must be unregistered');
  assert.equal(lumUnregistered, 0, '/luminosity/ SW must NOT be unregistered');
  assert.equal(specialUnregistered, 0, '/special/ SW must NOT be unregistered');

  // Legacy endpoint delete was attempted on server and matching localStorage markers cleared
  const deleteCall = env.fetchCalls.find((c) => c.method === 'DELETE' && c.url === '/api/push/subscriptions');
  assert.ok(deleteCall, 'best-effort DELETE /api/push/subscriptions expected for legacy root endpoint');
  assert.equal(JSON.parse(deleteCall.body).endpoint, legacyEndpoint);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), null);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), null);

  // /luminosity/sw.js was registered after cleanup
  assert.equal(env.swRegistrations.length, 1);
  assert.equal(env.swRegistrations[0].url, '/luminosity/sw.js');
  assert.equal(env.swRegistrations[0].opts.scope, '/luminosity/');

  // One-time idempotency: second call does not re-query getRegistrations() or re-unregister
  const second = await env.window.LuminosityPush.cleanupLegacyRootServiceWorker();
  assert.equal(second.cleaned, 0);
  assert.equal(second.skipped, true);
  assert.equal(getRegistrationsCount, 1);
  assert.equal(legacyUnregistered, 1);
});

test('DEBT-04: legacy root cleanup preserves localStorage markers belonging to an active /luminosity/ endpoint', async () => {
  const legacySub = createSubscriptionMock('https://push.example.com/sub/old-root');
  const activeLumEndpoint = 'https://push.example.com/sub/active-luminosity';
  let legacyUnregistered = 0;

  const env = createBrowserEnv({
    permission: 'granted',
    subscription: createSubscriptionMock(activeLumEndpoint),
    localStorage: {
      'luminosity:push_owner_user_id': 'user-A',
      'luminosity:push_registered_endpoint': activeLumEndpoint
    },
    sessionStorage: {
      'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' })
    },
    getRegistrations: async () => [{
      scope: 'https://luminavfilms.com/',
      pushManager: { async getSubscription() { return legacySub; } },
      async unregister() {
        legacyUnregistered += 1;
        return true;
      }
    }]
  });

  const res = await env.window.LuminosityPush.cleanupLegacyRootServiceWorker();
  assert.equal(res.cleaned, 1);
  assert.equal(res.skipped, false);
  assert.equal(legacyUnregistered, 1);
  assert.equal(env.localStorage.getItem('luminosity:push_registered_endpoint'), activeLumEndpoint);
  assert.equal(env.localStorage.getItem('luminosity:push_owner_user_id'), 'user-A');
});

test('DEBT-04: initOnBoot degrades gracefully when getRegistrations is missing, rejects, or unregister rejects', async () => {
  const configFetch = async (call) => {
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
  };

  // Case 1: getRegistrations is absent
  const env1 = createBrowserEnv({
    permission: 'default',
    sessionStorage: { 'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' }) },
    fetchHandler: configFetch
  });
  const state1 = await env1.window.LuminosityPush.initOnBoot();
  assert.equal(state1.status, 'default');
  assert.equal(env1.swRegistrations.length, 1);

  // Case 2: getRegistrations rejects
  const env2 = createBrowserEnv({
    permission: 'default',
    sessionStorage: { 'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' }) },
    getRegistrations: async () => { throw new Error('SecurityError'); },
    fetchHandler: configFetch
  });
  const state2 = await env2.window.LuminosityPush.initOnBoot();
  assert.equal(state2.status, 'default');
  assert.equal(env2.swRegistrations.length, 1);

  // Case 3: legacy reg.unregister() rejects
  const env3 = createBrowserEnv({
    permission: 'default',
    sessionStorage: { 'luminosity:auth_session': makeSessionJson({ userId: 'user-A', access_token: 'tok-A' }) },
    getRegistrations: async () => [{
      scope: 'https://luminavfilms.com/',
      pushManager: { async getSubscription() { return null; } },
      async unregister() { throw new Error('Unregister failed'); }
    }],
    fetchHandler: configFetch
  });
  const state3 = await env3.window.LuminosityPush.initOnBoot();
  assert.equal(state3.status, 'default');
  assert.equal(env3.swRegistrations.length, 1);
});

test('window.LuminosityPush exposes exactly the 23 pinned public keys', () => {
  const env = createBrowserEnv();
  const expected = [
    'initOnBoot',
    'cleanupLegacyRootServiceWorker',
    'registerServiceWorker',
    'loadPushConfig',
    'reconcile',
    'subscribe',
    'unsubscribe',
    'sendTest',
    'getPreferences',
    'savePreferences',
    'syncTimezone',
    'cleanupOnLogout',
    'getState',
    'isSupported',
    'isIosDevice',
    'isStandaloneDisplayMode',
    'isIosNeedsInstall',
    'getPermission',
    'urlBase64ToUint8Array',
    'PUSH_OWNER_USER_KEY',
    'PUSH_REGISTERED_ENDPOINT_KEY',
    'LOGOUT_PUSH_DELETE_TIMEOUT_MS',
    'TEST_COOLDOWN_MS'
  ];
  assert.equal(expected.length, 23);
  assert.deepEqual(
    Object.keys(env.window.LuminosityPush).slice().sort(),
    expected.slice().sort(),
    'the LuminosityPush public surface is pinned; update this list deliberately when the API changes'
  );
});

