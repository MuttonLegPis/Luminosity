'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const PATHS = require('../_paths.cjs');
const REPO_ROOT = PATHS.ROOT;
const SW_PATH = PATHS.SW_PATH;
const MANIFEST_PATH = PATHS.MANIFEST_PATH;
const SW_SOURCE = fs.readFileSync(SW_PATH, 'utf8');

function clonePlain(value) {
  return JSON.parse(JSON.stringify(value));
}

function createSwHarness(options) {
  const opts = options || {};
  const listeners = new Map();
  const calls = {
    skipWaiting: 0,
    claim: 0,
    showNotification: [],
    matchAll: [],
    openWindow: [],
    subscribe: [],
    consoleLog: [],
    consoleWarn: []
  };

  const windowClients = opts.windowClients || [];

  const mockSelf = {
    location: { origin: opts.origin || 'https://studio.luminosity.app' },
    addEventListener(type, fn) {
      if (!listeners.has(type)) {
        listeners.set(type, []);
      }
      listeners.get(type).push(fn);
    },
    skipWaiting() {
      calls.skipWaiting += 1;
      return Promise.resolve();
    },
    registration: {
      showNotification(title, notifOptions) {
        calls.showNotification.push({ title, options: notifOptions });
        return Promise.resolve();
      },
      pushManager: {
        subscribe(subOpts) {
          calls.subscribe.push(subOpts);
          if (typeof opts.onSubscribe === 'function') {
            return Promise.resolve(opts.onSubscribe(subOpts));
          }
          return Promise.resolve({
            endpoint: 'https://push.example.test/sub/rotated-1',
            toJSON() {
              return {
                endpoint: 'https://push.example.test/sub/rotated-1',
                keys: { p256dh: 'rot-p256dh', auth: 'rot-auth' }
              };
            }
          });
        }
      }
    },
    clients: {
      claim() {
        calls.claim += 1;
        return Promise.resolve('claimed');
      },
      matchAll(query) {
        calls.matchAll.push(query);
        return Promise.resolve(windowClients);
      },
      openWindow(url) {
        calls.openWindow.push(url);
        return Promise.resolve({ url });
      }
    }
  };

  Object.defineProperty(mockSelf, 'indexedDB', {
    get() {
      throw new Error('sw.js must never access indexedDB');
    }
  });

  Object.defineProperty(mockSelf, 'caches', {
    get() {
      throw new Error('sw.js must never access Cache API');
    }
  });

  const sandbox = {
    self: mockSelf,
    URL,
    Promise,
    console: {
      log(...args) {
        calls.consoleLog.push(args);
      },
      warn(...args) {
        calls.consoleWarn.push(args);
      },
      error(...args) {
        calls.consoleWarn.push(args);
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(SW_SOURCE, sandbox, { filename: 'luminosity/sw.js' });

  async function dispatch(eventName, eventPayload) {
    const handlers = listeners.get(eventName) || [];
    const waitPromises = [];
    const event = Object.assign({}, eventPayload || {}, {
      waitUntil(promise) {
        waitPromises.push(Promise.resolve(promise));
      }
    });
    for (const handler of handlers) {
      handler(event);
    }
    await Promise.all(waitPromises);
    return { event, waitCount: waitPromises.length };
  }

  return { listeners, calls, dispatch, mockSelf };
}

test('sw.js registers strictly push-focused listeners with zero fetch or Cache/IndexedDB usage', () => {
  const { listeners, calls } = createSwHarness();

  assert.equal((listeners.get('install') || []).length, 1);
  assert.equal((listeners.get('activate') || []).length, 1);
  assert.equal((listeners.get('push') || []).length, 1);
  assert.equal((listeners.get('notificationclick') || []).length, 1);
  assert.equal((listeners.get('pushsubscriptionchange') || []).length, 1);
  assert.equal((listeners.get('fetch') || []).length, 0, 'sw.js must register zero fetch listeners');

  assert.deepEqual(
    Array.from(listeners.keys()).sort(),
    ['activate', 'install', 'notificationclick', 'push', 'pushsubscriptionchange'],
    'sw.js must register exactly these five listener types and nothing else'
  );

  assert.doesNotMatch(SW_SOURCE, /\bindexedDB\b/);
  assert.doesNotMatch(SW_SOURCE, /\bcaches\b/, 'sw.js must never reference the Cache API at all');
  assert.doesNotMatch(SW_SOURCE, /\bonfetch\b/, 'sw.js must never define an onfetch handler');
  assert.doesNotMatch(SW_SOURCE, /\bconsole\.log\b/);
  assert.equal(calls.consoleLog.length, 0);
});

test('install passes skipWaiting() to event.waitUntil() and activate passes clients.claim() to event.waitUntil()', async () => {
  const { calls, dispatch } = createSwHarness();

  const installRes = await dispatch('install');
  assert.equal(calls.skipWaiting, 1);
  assert.equal(installRes.waitCount, 1);

  const activateRes = await dispatch('activate');
  assert.equal(calls.claim, 1);
  assert.equal(activateRes.waitCount, 1);
});

test('push displays notification inside event.waitUntil with icon, badge, tag, and sanitized data', async () => {
  const { calls, dispatch } = createSwHarness();

  const res = await dispatch('push', {
    data: {
      json() {
        return {
          title: 'Shoot Reminder',
          body: 'Summer Lookbook — due in 2 days',
          tag: 'luminosity:shoot:prj_101',
          renotify: true,
          data: {
            url: '/luminosity/tracker?project=prj_101',
            projectId: 'prj_101',
            alertType: 'shoot'
          }
        };
      }
    }
  });

  assert.equal(res.waitCount, 1, 'showNotification must be wrapped in event.waitUntil');
  assert.equal(calls.showNotification.length, 1);
  const shown = calls.showNotification[0];
  assert.equal(shown.title, 'Shoot Reminder');
  assert.equal(shown.options.body, 'Summer Lookbook — due in 2 days');
  assert.equal(shown.options.icon, '/luminosity/images/icons/icon-192.png');
  assert.equal(shown.options.badge, '/luminosity/images/icons/badge-72.png');
  assert.equal(shown.options.tag, 'luminosity:shoot:prj_101');
  assert.equal(shown.options.renotify, true);
  assert.deepEqual(clonePlain(shown.options.data), {
    url: '/luminosity/tracker?project=prj_101',
    projectId: 'prj_101',
    alertType: 'shoot'
  });
});

test('push falls back safely on empty/malformed payload and blocks external/protocol-relative URLs', async () => {
  const { calls, dispatch } = createSwHarness();

  // 1. Missing event.data
  const emptyRes = await dispatch('push', {});
  assert.equal(emptyRes.waitCount, 1);
  assert.equal(calls.showNotification[0].title, 'Luminosity');
  assert.equal(calls.showNotification[0].options.body, 'You have a studio update');
  assert.equal(calls.showNotification[0].options.data.url, '/luminosity/tracker');

  // 2. Malformed JSON with plain-text fallback
  await dispatch('push', {
    data: {
      json() {
        throw new SyntaxError('Unexpected token');
      },
      text() {
        return 'Plain update message';
      }
    }
  });
  assert.equal(calls.showNotification[1].title, 'Luminosity');
  assert.equal(calls.showNotification[1].options.body, 'Plain update message');

  // 3. External, protocol-relative, backslash, control-character, and dot-segment URLs and external icon rejected
  const unsafeUrls = [
    'https://evil.example/phish',
    'http://evil.example/phish',
    '//evil.example/phish',
    '/\\evil.example/phish',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/\r/evil.example',
    '/\u0000/evil.example',
    '/luminosity/tracker\n//evil.example',
    '/.//evil.example',
    '/..//evil.example',
    '/a/..//evil.example',
    '/a/b/../../..//evil.example',
    '/.//evil.example?x=1#y',
    'javascript:alert(1)'
  ];

  for (const unsafeUrl of unsafeUrls) {
    await dispatch('push', {
      data: {
        json() {
          return {
            title: 'Payment Due',
            body: 'Editorial Campaign — balance past due',
            icon: 'https://evil.example/icon.png',
            data: { url: unsafeUrl }
          };
        }
      }
    });
    const last = calls.showNotification[calls.showNotification.length - 1];
    assert.equal(last.options.data.url, '/luminosity/tracker', `must reject unsafe URL: ${JSON.stringify(unsafeUrl)}`);
    assert.equal(
      new URL(last.options.data.url, 'https://studio.luminosity.app').origin,
      'https://studio.luminosity.app',
      `sanitized URL must resolve same-origin: ${JSON.stringify(unsafeUrl)}`
    );
    assert.equal(last.options.icon, '/luminosity/images/icons/icon-192.png', 'must reject external icon URL');
  }
});

test('notificationclick closes notification, focuses open Tracker tab, and posts message without reloading warm tab', async () => {
  const postedMessages = [];
  const navigatedUrls = [];
  let focused = 0;
  let closed = 0;

  const trackerClient = {
    url: 'https://studio.luminosity.app/luminosity/tracker',
    focus() {
      focused += 1;
      return Promise.resolve();
    },
    postMessage(msg) {
      postedMessages.push(msg);
    },
    navigate(url) {
      navigatedUrls.push(url);
      return Promise.resolve();
    }
  };

  const { calls, dispatch } = createSwHarness({
    windowClients: [
      { url: 'https://studio.luminosity.app/luminosity/invoices', focus() {}, postMessage() {} },
      trackerClient
    ]
  });

  const res = await dispatch('notificationclick', {
    notification: {
      data: {
        url: '/luminosity/tracker?project=prj_1',
        projectId: 'prj_1',
        alertType: 'payment'
      },
      close() {
        closed += 1;
      }
    }
  });

  assert.equal(res.waitCount, 1);
  assert.equal(closed, 1);
  assert.equal(focused, 1);
  assert.equal(calls.openWindow.length, 0);
  assert.deepEqual(clonePlain(postedMessages), [
    {
      type: 'luminosity:notification-click',
      url: '/luminosity/tracker?project=prj_1',
      projectId: 'prj_1',
      alertType: 'payment'
    }
  ]);
  assert.deepEqual(navigatedUrls, []);
});

test('notificationclick opens a new window when no Tracker tab is open and sanitizes external URLs', async () => {
  let closed = 0;
  const { calls, dispatch } = createSwHarness({
    windowClients: [
      { url: 'https://evil.example/luminosity/tracker', focus() { throw new Error('must not focus cross-origin'); } }
    ]
  });

  await dispatch('notificationclick', {
    notification: {
      data: { url: '/luminosity/tracker?project=prj_1' },
      close() {
        closed += 1;
      }
    }
  });

  assert.equal(closed, 1);
  assert.deepEqual(calls.openWindow, ['/luminosity/tracker?project=prj_1']);

  await dispatch('notificationclick', {
    notification: {
      data: { url: 'https://evil.example/steal' },
      close() {
        closed += 1;
      }
    }
  });

  assert.equal(closed, 2);
  assert.deepEqual(calls.openWindow, ['/luminosity/tracker?project=prj_1', '/luminosity/tracker']);

  const unsafeClickUrls = [
    '/\t/evil.example',
    '/\n/evil.example',
    '/\r/evil.example',
    '/\u0000/evil.example',
    '/luminosity/tracker\n//evil.example',
    '/\\evil.example',
    '/.//evil.example',
    '/..//evil.example',
    '/a/..//evil.example',
    '/a/b/../../..//evil.example',
    '/.//evil.example?x=1#y'
  ];

  for (const unsafeUrl of unsafeClickUrls) {
    await dispatch('notificationclick', {
      notification: {
        data: { url: unsafeUrl },
        close() {
          closed += 1;
        }
      }
    });
    const opened = calls.openWindow[calls.openWindow.length - 1];
    assert.equal(opened, '/luminosity/tracker', `notificationclick must reject unsafe URL: ${JSON.stringify(unsafeUrl)}`);
    assert.equal(
      new URL(opened, 'https://studio.luminosity.app').origin,
      'https://studio.luminosity.app',
      `notificationclick URL must stay same-origin: ${JSON.stringify(unsafeUrl)}`
    );
  }
});

test('notificationclick handles trackerClient.focus() rejection and falls back to openWindow when both focus and postMessage fail', async () => {
  // Case A: focus() rejects while postMessage() succeeds
  const postedMessages = [];
  const navigatedUrls = [];
  const partialClient = {
    url: 'https://studio.luminosity.app/luminosity/tracker',
    focus() {
      return Promise.reject(new Error('Focus restricted by browser'));
    },
    postMessage(msg) {
      postedMessages.push(msg);
    },
    navigate(url) {
      navigatedUrls.push(url);
      return Promise.resolve();
    }
  };

  const harnessA = createSwHarness({ windowClients: [partialClient] });
  const resA = await harnessA.dispatch('notificationclick', {
    notification: {
      data: {
        url: '/luminosity/tracker?project=prj_7',
        projectId: 'prj_7',
        alertType: 'shoot'
      },
      close() {}
    }
  });

  assert.equal(resA.waitCount, 1);
  assert.equal(harnessA.calls.openWindow.length, 0);
  assert.deepEqual(clonePlain(postedMessages), [
    {
      type: 'luminosity:notification-click',
      url: '/luminosity/tracker?project=prj_7',
      projectId: 'prj_7',
      alertType: 'shoot'
    }
  ]);
  assert.deepEqual(navigatedUrls, []);

  // Case B: focus() rejects AND postMessage() throws (closed/unreachable tab)
  const deadClient = {
    url: 'https://studio.luminosity.app/luminosity/tracker',
    focus() {
      return Promise.reject(new Error('Tab closed'));
    },
    postMessage() {
      throw new Error('Client unreachable');
    },
    navigate() {
      throw new Error('must not navigate unreachable client');
    }
  };

  const harnessB = createSwHarness({ windowClients: [deadClient] });
  const resB = await harnessB.dispatch('notificationclick', {
    notification: {
      data: {
        url: '/luminosity/tracker?project=prj_9',
        projectId: 'prj_9',
        alertType: 'payment'
      },
      close() {}
    }
  });

  assert.equal(resB.waitCount, 1);
  assert.deepEqual(harnessB.calls.openWindow, ['/luminosity/tracker?project=prj_9']);
});

test('notificationclick falls back to navigate() with sanitized URL only when focus succeeds and postMessage fails or is unavailable', async () => {
  // Case 1: focus() succeeds, postMessage() throws -> navigate() called with sanitized relative URL
  const navigated1 = [];
  let focused1 = 0;
  const throwingPmClient = {
    url: 'https://studio.luminosity.app/luminosity/tracker',
    focus() {
      focused1 += 1;
      return Promise.resolve();
    },
    postMessage() {
      throw new Error('postMessage unavailable');
    },
    navigate(url) {
      navigated1.push(url);
      return Promise.resolve();
    }
  };
  const h1 = createSwHarness({ windowClients: [throwingPmClient] });
  await h1.dispatch('notificationclick', {
    notification: {
      data: {
        url: '/luminosity/tracker?project=prj_fallback',
        projectId: 'prj_fallback',
        alertType: 'payment'
      },
      close() {}
    }
  });
  assert.equal(focused1, 1);
  assert.deepEqual(navigated1, ['/luminosity/tracker?project=prj_fallback']);
  assert.equal(h1.calls.openWindow.length, 0);

  // Case 2: focus() succeeds, postMessage is undefined -> navigate() called
  const navigated2 = [];
  const noPmClient = {
    url: 'https://studio.luminosity.app/luminosity/tracker',
    focus() {
      return Promise.resolve();
    },
    navigate(url) {
      navigated2.push(url);
      return Promise.resolve();
    }
  };
  const h2 = createSwHarness({ windowClients: [noPmClient] });
  await h2.dispatch('notificationclick', {
    notification: {
      data: { url: '/luminosity/tracker?project=prj_nopm', projectId: 'prj_nopm' },
      close() {}
    }
  });
  assert.deepEqual(navigated2, ['/luminosity/tracker?project=prj_nopm']);
  assert.equal(h2.calls.openWindow.length, 0);

  // Case 3: focus() succeeds, postMessage() throws, unsafe external/protocol-relative URLs -> sanitized to /luminosity/tracker (no external navigation)
  const navigated3 = [];
  const evilFallbackClient = {
    url: 'https://studio.luminosity.app/luminosity/tracker?project=prj_old',
    focus() {
      return Promise.resolve();
    },
    postMessage() {
      throw new Error('postMessage failed');
    },
    navigate(url) {
      navigated3.push(url);
      return Promise.resolve();
    }
  };
  const h3 = createSwHarness({ windowClients: [evilFallbackClient] });
  for (const unsafeUrl of [
    'https://evil.example/steal',
    '//evil.example/phish',
    'https://evil.example/steal?project=pwn',
    '//evil.example/phish?project=pwn'
  ]) {
    await h3.dispatch('notificationclick', {
      notification: {
        data: { url: unsafeUrl },
        close() {}
      }
    });
  }
  assert.deepEqual(navigated3, []);
  assert.equal(h3.calls.openWindow.length, 0);

  // Case 4: focus() succeeds, postMessage() throws, same query string -> navigate() not redundantly called
  const navigated4 = [];
  const sameQueryClient = {
    url: 'https://studio.luminosity.app/luminosity/tracker?project=prj_same',
    focus() {
      return Promise.resolve();
    },
    postMessage() {
      throw new Error('postMessage failed');
    },
    navigate(url) {
      navigated4.push(url);
      return Promise.resolve();
    }
  };
  const h4 = createSwHarness({ windowClients: [sameQueryClient] });
  await h4.dispatch('notificationclick', {
    notification: {
      data: { url: '/luminosity/tracker?project=prj_same', projectId: 'prj_same' },
      close() {}
    }
  });
  assert.deepEqual(navigated4, []);
  assert.equal(h4.calls.openWindow.length, 0);
});

test('pushsubscriptionchange re-subscribes with previous applicationServerKey and broadcasts to open windows without IndexedDB', async () => {
  const client1Messages = [];
  const client2Messages = [];
  const vapidKey = new Uint8Array([4, 1, 2, 3, 4]);

  const { calls, dispatch } = createSwHarness({
    windowClients: [
      { url: 'https://studio.luminosity.app/luminosity/tracker', postMessage(m) { client1Messages.push(m); } },
      { url: 'https://studio.luminosity.app/luminosity/invoices', postMessage(m) { client2Messages.push(m); } }
    ]
  });

  const res = await dispatch('pushsubscriptionchange', {
    oldSubscription: {
      endpoint: 'https://push.example.test/sub/old-1',
      options: { applicationServerKey: vapidKey }
    }
  });

  assert.equal(res.waitCount, 1);
  assert.equal(calls.subscribe.length, 1);
  assert.equal(calls.subscribe[0].userVisibleOnly, true);
  assert.equal(calls.subscribe[0].applicationServerKey, vapidKey);

  const expectedMessage = {
    type: 'luminosity:push-subscription-changed',
    subscription: {
      endpoint: 'https://push.example.test/sub/rotated-1',
      keys: { p256dh: 'rot-p256dh', auth: 'rot-auth' }
    },
    oldEndpoint: 'https://push.example.test/sub/old-1'
  };
  assert.deepEqual(clonePlain(client1Messages), [expectedMessage]);
  assert.deepEqual(clonePlain(client2Messages), [expectedMessage]);
  assert.equal(calls.consoleWarn.length, 0);
});

test('pushsubscriptionchange uses browser-supplied newSubscription directly and tolerates zero open windows', async () => {
  const { calls, dispatch } = createSwHarness({ windowClients: [] });

  const res = await dispatch('pushsubscriptionchange', {
    oldSubscription: { endpoint: 'https://push.example.test/sub/old-2' },
    newSubscription: {
      endpoint: 'https://push.example.test/sub/new-2',
      toJSON() {
        return {
          endpoint: 'https://push.example.test/sub/new-2',
          keys: { p256dh: 'new-p256dh', auth: 'new-auth' }
        };
      }
    }
  });

  assert.equal(res.waitCount, 1);
  assert.equal(calls.subscribe.length, 0, 'should not re-subscribe when event.newSubscription is already provided');
  assert.equal(calls.consoleWarn.length, 0);
});

test('manifest.webmanifest and dark-theme L monogram PNG icons meet PWA and iOS requirements', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

  assert.equal(manifest.name, 'Luminosity Studio');
  assert.equal(manifest.short_name, 'Luminosity');
  assert.equal(manifest.id, '/luminosity/tracker');
  assert.equal(manifest.start_url, '/luminosity/tracker');
  assert.equal(manifest.scope, '/luminosity/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#12100e');
  assert.equal(manifest.theme_color, '#12100e');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith('/luminosity/images/icons/'), `unexpected icon path: ${icon.src}`);
    assert.equal(icon.type, 'image/png');
    const diskPath = path.join(REPO_ROOT, icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `missing manifest icon on disk: ${icon.src}`);
  }

  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const expectedIcons = [
    { rel: 'luminosity/images/icons/icon-192.png', width: 192, height: 192, opaque: true },
    { rel: 'luminosity/images/icons/icon-512.png', width: 512, height: 512, opaque: true },
    { rel: 'luminosity/images/icons/apple-touch-icon-180.png', width: 180, height: 180, opaque: true },
    { rel: 'luminosity/images/icons/badge-72.png', width: 72, height: 72, opaque: false }
  ];

  for (const spec of expectedIcons) {
    const buf = fs.readFileSync(path.join(REPO_ROOT, spec.rel));
    assert.ok(buf.subarray(0, 8).equals(pngSignature), `invalid PNG signature: ${spec.rel}`);
    assert.equal(buf.readUInt32BE(16), spec.width, `unexpected width for ${spec.rel}`);
    assert.equal(buf.readUInt32BE(20), spec.height, `unexpected height for ${spec.rel}`);

    let offset = 8;
    const idatChunks = [];
    while (offset < buf.length) {
      const length = buf.readUInt32BE(offset);
      const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
      if (type === 'IDAT') {
        idatChunks.push(buf.subarray(offset + 8, offset + 8 + length));
      }
      offset += 12 + length;
    }
    const raw = zlib.inflateSync(Buffer.concat(idatChunks));
    assert.equal(raw.length, (spec.width * 4 + 1) * spec.height, `corrupt PNG scanlines: ${spec.rel}`);

    let minAlpha = 255;
    let maxAlpha = 0;
    for (let y = 0; y < spec.height; y += 1) {
      for (let x = 0; x < spec.width; x += 1) {
        const a = raw[y * (spec.width * 4 + 1) + 1 + x * 4 + 3];
        if (a < minAlpha) minAlpha = a;
        if (a > maxAlpha) maxAlpha = a;
      }
    }

    if (spec.opaque) {
      assert.equal(minAlpha, 255, `${spec.rel} must be fully opaque`);
      assert.equal(maxAlpha, 255, `${spec.rel} must be fully opaque`);
    } else {
      assert.equal(minAlpha, 0, `${spec.rel} must have transparent background`);
      assert.equal(maxAlpha, 255, `${spec.rel} must have opaque white badge glyph`);
    }
  }
});
