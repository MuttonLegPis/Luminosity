/**
 * LUMINOSITY STUDIO SUITE — PUSH PLATFORM LAYER
 *
 * Push constants, localStorage guards, platform detection, the shared state
 * object, and active session/user readers. Extracted verbatim from
 * push/client.js (DEBT-07, plan 11-05). Creates window.LuminosityPushInternal;
 * server.js, subscription.js and client.js destructure from it.
 */

(function (window) {
  'use strict';

  'use strict';

  const PUSH_OWNER_USER_KEY = 'luminosity:push_owner_user_id';
  const PUSH_REGISTERED_ENDPOINT_KEY = 'luminosity:push_registered_endpoint';
  const LOGOUT_PUSH_DELETE_TIMEOUT_MS = 3000;
  const SW_URL = '/luminosity/sw.js';
  const SW_SCOPE = '/luminosity/';
  const PUSH_EVENT_NAME = 'studio:push-state-change';
  const SW_MESSAGE_SUBSCRIPTION_CHANGED = 'luminosity:push-subscription-changed';
  const TEST_COOLDOWN_MS = 5000;

  function safeLSGet(key) {
    try {
      return window.localStorage ? window.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeLSSet(key, value) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(key, String(value));
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function safeLSRemove(key) {
    try {
      if (window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function isSupported() {
    try {
      return Boolean(
        window.navigator &&
        'serviceWorker' in window.navigator &&
        'PushManager' in window &&
        'Notification' in window
      );
    } catch (_) {
      return false;
    }
  }

  function isIosDevice() {
    try {
      const nav = window.navigator;
      if (!nav) return false;
      const ua = String(nav.userAgent || '');
      if (/iP(hone|ad|od)/i.test(ua)) return true;
      return nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1;
    } catch (_) {
      return false;
    }
  }

  function isStandaloneDisplayMode() {
    try {
      if (window.navigator && window.navigator.standalone === true) {
        return true;
      }
      if (typeof window.matchMedia === 'function') {
        const mq = window.matchMedia('(display-mode: standalone)');
        return Boolean(mq && mq.matches);
      }
    } catch (_) {
      // Ignore matchMedia failures
    }
    return false;
  }

  function isIosNeedsInstall() {
    return isIosDevice() && !isStandaloneDisplayMode();
  }

  function getPermission() {
    try {
      if (window.Notification && typeof window.Notification.permission === 'string') {
        return window.Notification.permission;
      }
    } catch (_) {
      // Ignore Notification access errors
    }
    return 'default';
  }

  function urlBase64ToUint8Array(base64String) {
    const raw = String(base64String || '').trim();
    const padding = '='.repeat((4 - (raw.length % 4)) % 4);
    const base64 = (raw + padding).replace(/-/g, '+').replace(/_/g, '/');
    const decodeBase64 = typeof window.atob === 'function'
      ? window.atob.bind(window)
      : (typeof atob === 'function' ? atob : null);
    if (!decodeBase64) {
      throw new Error('Base64 decoder unavailable.');
    }
    const binary = decodeBase64(base64);
    const output = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      output[i] = binary.charCodeAt(i);
    }
    return output;
  }

  const state = {
    status: 'default',
    supported: isSupported(),
    permission: getPermission(),
    pushConfigured: false,
    subscribed: false,
    serverSynced: false,
    endpoint: '',
    error: '',
    iosNeedsInstall: isIosNeedsInstall(),
    lastReconciledAt: 0
  };

  function getState() {
    return Object.assign({}, state);
  }

  function dispatchPushStateChange(snapshot) {
    try {
      if (typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent(PUSH_EVENT_NAME, {
          detail: snapshot
        }));
      }
    } catch (_) {
      // Ignore event dispatch failures
    }
  }

  function updateState(patch) {
    if (patch && typeof patch === 'object') {
      Object.assign(state, patch);
    }
    const snapshot = getState();
    dispatchPushStateChange(snapshot);
    return snapshot;
  }

  function getActiveSession() {
    try {
      if (window.LuminosityAuth && typeof window.LuminosityAuth.getSession === 'function') {
        return window.LuminosityAuth.getSession();
      }
    } catch (_) {
      // Ignore auth access errors
    }
    return null;
  }

  function getActiveUser() {
    try {
      if (window.LuminosityAuth && typeof window.LuminosityAuth.getActiveUser === 'function') {
        return window.LuminosityAuth.getActiveUser();
      }
    } catch (_) {
      // Ignore auth access errors
    }
    const session = getActiveSession();
    return session && session.user ? session.user : null;
  }

  const P = window.LuminosityPushInternal = {
    PUSH_OWNER_USER_KEY,
    PUSH_REGISTERED_ENDPOINT_KEY,
    LOGOUT_PUSH_DELETE_TIMEOUT_MS,
    SW_URL,
    SW_SCOPE,
    PUSH_EVENT_NAME,
    SW_MESSAGE_SUBSCRIPTION_CHANGED,
    TEST_COOLDOWN_MS,
    safeLSGet,
    safeLSSet,
    safeLSRemove,
    isSupported,
    isIosDevice,
    isStandaloneDisplayMode,
    isIosNeedsInstall,
    getPermission,
    urlBase64ToUint8Array,
    state,
    getState,
    dispatchPushStateChange,
    updateState,
    getActiveSession,
    getActiveUser,
  };
})(window);
