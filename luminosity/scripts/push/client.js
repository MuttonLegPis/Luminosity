/**
 * LUMINOSITY STUDIO SUITE — CLIENT WEB PUSH LIFECYCLE MANAGER
 *
 * Manages /luminosity/sw.js registration on authenticated pages, /api/config VAPID
 * discovery, shared-device browser isolation, boot and Reminders tray-open
 * reconciliation, background subscription rotation sync, explicit user-gesture
 * subscribe/unsubscribe, and timeout-guarded logout cleanup.
 */

(function (window) {
  'use strict';

  const PUSH_OWNER_USER_KEY = 'luminosity:push_owner_user_id';
  const PUSH_REGISTERED_ENDPOINT_KEY = 'luminosity:push_registered_endpoint';
  const LOGOUT_PUSH_DELETE_TIMEOUT_MS = 3000;
  const SW_URL = '/luminosity/sw.js';
  const SW_SCOPE = '/luminosity/';
  const PUSH_EVENT_NAME = 'studio:push-state-change';
  const SW_MESSAGE_SUBSCRIPTION_CHANGED = 'luminosity:push-subscription-changed';
  const TEST_COOLDOWN_MS = 5000;

  let swRegisterPromise = null;
  let cachedConfig = null;
  let configInFlightPromise = null;
  let reconcileInFlightPromise = null;
  let sendTestInFlightPromise = null;
  let lastTestSentAt = 0;
  let swMessagesBound = false;
  let legacyRootCleanupDone = false;
  let legacyRootCleanupPromise = null;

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

  function isLegacyRootRegistration(reg) {
    if (!reg || typeof reg.scope !== 'string' || !reg.scope) return false;
    const origin = (
      window.location &&
      typeof window.location.origin === 'string' &&
      window.location.origin &&
      window.location.origin !== 'null'
    ) ? window.location.origin : '';
    if (origin) {
      return reg.scope === origin + '/';
    }
    return reg.scope === '/';
  }

  async function getExistingRegistration() {
    try {
      if (!window.navigator || !window.navigator.serviceWorker) return null;
      if (typeof window.navigator.serviceWorker.getRegistration === 'function') {
        const scoped = await window.navigator.serviceWorker.getRegistration(SW_SCOPE);
        return (!scoped || isLegacyRootRegistration(scoped)) ? null : scoped;
      }
    } catch (_) {
      // Ignore lookup failures
    }
    return null;
  }

  async function cleanupLegacyRootServiceWorker() {
    if (legacyRootCleanupDone) {
      return { cleaned: 0, skipped: true };
    }
    if (legacyRootCleanupPromise) {
      return legacyRootCleanupPromise;
    }
    if (
      !window.navigator ||
      !window.navigator.serviceWorker ||
      typeof window.navigator.serviceWorker.getRegistrations !== 'function'
    ) {
      legacyRootCleanupDone = true;
      return { cleaned: 0, skipped: true };
    }

    legacyRootCleanupPromise = (async function () {
      let cleaned = 0;
      try {
        const regs = await window.navigator.serviceWorker.getRegistrations();
        const list = Array.isArray(regs) ? regs : [];
        const session = getActiveSession();
        const token = session && session.access_token ? String(session.access_token) : '';

        for (let i = 0; i < list.length; i += 1) {
          const reg = list[i];
          if (!isLegacyRootRegistration(reg)) continue;

          const legacySub = await getLocalSubscription(reg);
          if (legacySub) {
            const legacyEndpoint = legacySub.endpoint ? String(legacySub.endpoint) : '';
            if (token && legacyEndpoint) {
              try {
                await deleteFromServer(legacyEndpoint, token, LOGOUT_PUSH_DELETE_TIMEOUT_MS);
              } catch (_) {
                // Best-effort server cleanup for legacy root endpoint
              }
            }
            try {
              if (typeof legacySub.unsubscribe === 'function') {
                await legacySub.unsubscribe();
              }
            } catch (_) {
              // Best-effort browser unsubscribe
            }
            if (legacyEndpoint && safeLSGet(PUSH_REGISTERED_ENDPOINT_KEY) === legacyEndpoint) {
              safeLSRemove(PUSH_REGISTERED_ENDPOINT_KEY);
              safeLSRemove(PUSH_OWNER_USER_KEY);
            }
          }

          if (typeof reg.unregister === 'function') {
            try {
              const ok = await reg.unregister();
              if (ok !== false) {
                cleaned += 1;
              }
            } catch (_) {
              // Best-effort legacy SW unregister
            }
          }
        }
      } catch (_) {
        // Ignore getRegistrations() failures in restricted contexts
      } finally {
        legacyRootCleanupDone = true;
        legacyRootCleanupPromise = null;
      }

      return { cleaned: cleaned, skipped: false };
    })();

    return legacyRootCleanupPromise;
  }

  async function getLocalSubscription(registration) {
    try {
      if (
        registration &&
        registration.pushManager &&
        typeof registration.pushManager.getSubscription === 'function'
      ) {
        return await registration.pushManager.getSubscription();
      }
    } catch (err) {
      console.warn('LuminosityPush getSubscription error:', err);
    }
    return null;
  }

  function serializeSubscription(subscription) {
    if (!subscription || typeof subscription !== 'object') return null;
    const raw = typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription;
    const endpoint = raw && typeof raw.endpoint === 'string'
      ? raw.endpoint.trim()
      : (typeof subscription.endpoint === 'string' ? subscription.endpoint.trim() : '');
    const keys = raw && raw.keys && typeof raw.keys === 'object' ? raw.keys : {};
    const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
    const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';
    if (!endpoint || !p256dh || !auth) return null;
    return {
      endpoint: endpoint,
      keys: {
        p256dh: p256dh,
        auth: auth
      }
    };
  }

  async function registerServiceWorker() {
    if (
      !window.navigator ||
      !('serviceWorker' in window.navigator) ||
      typeof window.navigator.serviceWorker.register !== 'function'
    ) {
      return null;
    }

    if (swRegisterPromise) {
      return swRegisterPromise;
    }

    swRegisterPromise = (async function () {
      try {
        return await window.navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
      } catch (err) {
        console.warn('LuminosityPush SW registration error:', err);
        swRegisterPromise = null;
        return null;
      }
    })();

    return swRegisterPromise;
  }

  async function loadPushConfig(forceRefresh) {
    if (!forceRefresh && cachedConfig) {
      return Object.assign({}, cachedConfig);
    }
    if (!forceRefresh && configInFlightPromise) {
      return configInFlightPromise;
    }

    const requestPromise = (async function () {
      try {
        const res = await fetch('/api/config', forceRefresh ? { cache: 'no-store' } : undefined);
        let cfg = null;
        try {
          cfg = await res.json();
        } catch (_) {
          cfg = null;
        }
        if (res && res.ok && cfg && typeof cfg === 'object') {
          const vapidPublicKey = typeof cfg.vapidPublicKey === 'string' ? cfg.vapidPublicKey.trim() : '';
          const pushConfigured = Boolean(cfg.pushConfigured && vapidPublicKey);
          cachedConfig = {
            ok: true,
            pushConfigured: pushConfigured,
            vapidPublicKey: pushConfigured ? vapidPublicKey : '',
            error: ''
          };
          return Object.assign({}, cachedConfig);
        }
      } catch (err) {
        console.warn('LuminosityPush config load error:', err);
      }
      return {
        ok: false,
        pushConfigured: false,
        vapidPublicKey: '',
        error: 'Unable to reach studio configuration service.'
      };
    })();

    if (!forceRefresh) {
      configInFlightPromise = requestPromise;
    }
    try {
      return await requestPromise;
    } finally {
      if (configInFlightPromise === requestPromise) {
        configInFlightPromise = null;
      }
    }
  }

  async function enforceSharedDeviceIsolation(activeUserId, registration) {
    const storedOwner = safeLSGet(PUSH_OWNER_USER_KEY);
    const localSub = await getLocalSubscription(registration);

    if (
      activeUserId &&
      ((localSub && (!storedOwner || storedOwner !== activeUserId)) ||
        (storedOwner && storedOwner !== activeUserId))
    ) {
      if (localSub && typeof localSub.unsubscribe === 'function') {
        try {
          await localSub.unsubscribe();
        } catch (err) {
          console.warn('LuminosityPush shared-device unsubscribe error:', err);
        }
      }
      safeLSRemove(PUSH_OWNER_USER_KEY);
      safeLSRemove(PUSH_REGISTERED_ENDPOINT_KEY);
      return {
        clearedStaleOwner: true,
        subscription: null
      };
    }

    return {
      clearedStaleOwner: false,
      subscription: localSub
    };
  }

  async function registerWithServer(subscription, token) {
    const payload = serializeSubscription(subscription);
    if (!payload) {
      return { ok: false, status: 0, error: 'Invalid browser push subscription payload.' };
    }
    if (!token) {
      return { ok: false, status: 401, error: 'Authentication required.' };
    }

    try {
      const res = await fetch('/api/push/subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token
        },
        cache: 'no-store',
        body: JSON.stringify(payload)
      });
      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }
      if (res && res.ok) {
        return {
          ok: true,
          status: res.status,
          endpoint: payload.endpoint,
          error: ''
        };
      }
      return {
        ok: false,
        status: res ? res.status : 0,
        error: (data && data.error) || 'Failed to register push subscription with server.'
      };
    } catch (err) {
      console.warn('LuminosityPush registerWithServer error:', err);
      return {
        ok: false,
        status: 0,
        error: 'Unable to reach studio push service.'
      };
    }
  }

  async function deleteFromServer(endpoint, token, timeoutMs) {
    const cleanEndpoint = typeof endpoint === 'string' ? endpoint.trim() : '';
    if (!cleanEndpoint || !token) {
      return { ok: false, status: 0, timedOut: false };
    }

    const effectiveTimeout = Number(timeoutMs) > 0 ? Number(timeoutMs) : LOGOUT_PUSH_DELETE_TIMEOUT_MS;
    const controller = typeof window.AbortController === 'function'
      ? new window.AbortController()
      : (typeof AbortController === 'function' ? new AbortController() : null);

    let timer = null;
    let timedOut = false;

    const timeoutPromise = new Promise(function (resolve) {
      timer = setTimeout(function () {
        timedOut = true;
        if (controller && typeof controller.abort === 'function') {
          try {
            controller.abort();
          } catch (_) {
            // Ignore abort errors
          }
        }
        resolve({ ok: false, status: 0, timedOut: true });
      }, effectiveTimeout);
      if (timer && typeof timer.unref === 'function') {
        timer.unref();
      }
    });

    const fetchPromise = (async function () {
      try {
        const res = await fetch('/api/push/subscriptions', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token
          },
          cache: 'no-store',
          keepalive: true,
          signal: controller ? controller.signal : undefined,
          body: JSON.stringify({ endpoint: cleanEndpoint })
        });
        return {
          ok: Boolean(res && res.ok),
          status: res ? res.status : 0,
          timedOut: false
        };
      } catch (_) {
        return {
          ok: false,
          status: 0,
          timedOut: timedOut
        };
      }
    })();

    try {
      return await Promise.race([fetchPromise, timeoutPromise]);
    } finally {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }
  }

  async function checkServerStatus(endpoint, token) {
    const cleanEndpoint = typeof endpoint === 'string' ? endpoint.trim() : '';
    if (!cleanEndpoint || !token) {
      return { ok: false, registered: false, status: 0, count: 0, error: 'Missing subscription endpoint or session.' };
    }

    try {
      const res = await fetch('/api/push/subscriptions?endpoint=' + encodeURIComponent(cleanEndpoint), {
        method: 'GET',
        headers: {
          Authorization: 'Bearer ' + token
        },
        cache: 'no-store'
      });
      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }
      if (res && res.ok && data && typeof data === 'object') {
        return {
          ok: true,
          registered: Boolean(data.registered),
          status: res.status,
          count: Number(data.count) || 0,
          error: ''
        };
      }
      return {
        ok: false,
        registered: false,
        status: res ? res.status : 0,
        count: 0,
        error: (data && data.error) || 'Failed to verify push subscription with server.'
      };
    } catch (err) {
      console.warn('LuminosityPush checkServerStatus error:', err);
      return {
        ok: false,
        registered: false,
        status: 0,
        count: 0,
        error: 'Unable to reach studio push service.'
      };
    }
  }

  async function reconcile(options) {
    if (reconcileInFlightPromise) {
      return reconcileInFlightPromise;
    }

    reconcileInFlightPromise = (async function () {
      const iosNeedsInstall = isIosNeedsInstall();
      const supported = isSupported();
      const permission = getPermission();
      const now = Date.now();

      if (iosNeedsInstall) {
        return updateState({
          status: 'ios-needs-install',
          supported: supported,
          permission: permission,
          subscribed: false,
          serverSynced: false,
          endpoint: '',
          error: '',
          iosNeedsInstall: true,
          lastReconciledAt: now
        });
      }

      if (!supported) {
        return updateState({
          status: 'unsupported',
          supported: false,
          permission: permission,
          subscribed: false,
          serverSynced: false,
          endpoint: '',
          error: '',
          iosNeedsInstall: false,
          lastReconciledAt: now
        });
      }

      const session = getActiveSession();
      const activeUser = getActiveUser();
      if (!session || !session.access_token || !activeUser || !activeUser.id) {
        return getState();
      }

      const registration = await registerServiceWorker();
      const isolation = await enforceSharedDeviceIsolation(activeUser.id, registration);

      const cfg = await loadPushConfig(Boolean(options && options.forceConfigRefresh));
      if (!cfg.ok) {
        const localSub = isolation.subscription;
        const storedOwner = safeLSGet(PUSH_OWNER_USER_KEY);
        const hasOwnedSub = Boolean(localSub && storedOwner === activeUser.id);
        return updateState({
          status: 'reconnect-error',
          supported: true,
          permission: permission,
          pushConfigured: state.pushConfigured,
          subscribed: hasOwnedSub,
          serverSynced: false,
          endpoint: hasOwnedSub ? localSub.endpoint : '',
          error: cfg.error || 'Unable to verify push configuration.',
          iosNeedsInstall: false,
          lastReconciledAt: now
        });
      }

      if (!cfg.pushConfigured) {
        return updateState({
          status: 'unconfigured',
          supported: true,
          permission: permission,
          pushConfigured: false,
          subscribed: false,
          serverSynced: false,
          endpoint: '',
          error: '',
          iosNeedsInstall: false,
          lastReconciledAt: now
        });
      }

      if (permission === 'denied') {
        return updateState({
          status: 'denied',
          supported: true,
          permission: 'denied',
          pushConfigured: true,
          subscribed: false,
          serverSynced: false,
          endpoint: '',
          error: '',
          iosNeedsInstall: false,
          lastReconciledAt: now
        });
      }

      const localSub = isolation.subscription;
      const storedOwner = safeLSGet(PUSH_OWNER_USER_KEY);
      const storedEndpoint = safeLSGet(PUSH_REGISTERED_ENDPOINT_KEY);

      if (localSub && storedOwner === activeUser.id) {
        const statusRes = await checkServerStatus(localSub.endpoint, session.access_token);
        if (statusRes.ok && statusRes.registered) {
          safeLSSet(PUSH_OWNER_USER_KEY, activeUser.id);
          safeLSSet(PUSH_REGISTERED_ENDPOINT_KEY, localSub.endpoint);
          return updateState({
            status: 'enabled',
            supported: true,
            permission: permission,
            pushConfigured: true,
            subscribed: true,
            serverSynced: true,
            endpoint: localSub.endpoint,
            error: '',
            iosNeedsInstall: false,
            lastReconciledAt: now
          });
        }

        if (statusRes.ok && !statusRes.registered) {
          const reRegRes = await registerWithServer(localSub, session.access_token);
          if (reRegRes.ok) {
            safeLSSet(PUSH_OWNER_USER_KEY, activeUser.id);
            safeLSSet(PUSH_REGISTERED_ENDPOINT_KEY, localSub.endpoint);
            return updateState({
              status: 'enabled',
              supported: true,
              permission: permission,
              pushConfigured: true,
              subscribed: true,
              serverSynced: true,
              endpoint: localSub.endpoint,
              error: '',
              iosNeedsInstall: false,
              lastReconciledAt: now
            });
          }

          return updateState({
            status: 'reconnect-error',
            supported: true,
            permission: permission,
            pushConfigured: true,
            subscribed: true,
            serverSynced: false,
            endpoint: localSub.endpoint,
            error: reRegRes.error || 'Could not sync push subscription with server. Reconnect notifications.',
            iosNeedsInstall: false,
            lastReconciledAt: now
          });
        }

        return updateState({
          status: 'reconnect-error',
          supported: true,
          permission: permission,
          pushConfigured: true,
          subscribed: true,
          serverSynced: false,
          endpoint: localSub.endpoint,
          error: statusRes.error || 'Could not verify push subscription with server.',
          iosNeedsInstall: false,
          lastReconciledAt: now
        });
      }

      if (!isolation.clearedStaleOwner && storedOwner === activeUser.id && storedEndpoint) {
        return updateState({
          status: 'reconnect-error',
          supported: true,
          permission: permission,
          pushConfigured: true,
          subscribed: false,
          serverSynced: false,
          endpoint: '',
          error: 'Browser push subscription was reset. Re-enable notifications on this device.',
          iosNeedsInstall: false,
          lastReconciledAt: now
        });
      }

      return updateState({
        status: permission === 'granted' ? 'granted-not-enabled' : 'default',
        supported: true,
        permission: permission,
        pushConfigured: true,
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: '',
        iosNeedsInstall: false,
        lastReconciledAt: now
      });
    })();

    try {
      return await reconcileInFlightPromise;
    } finally {
      reconcileInFlightPromise = null;
    }
  }

  async function isBraveBrowser(nav) {
    try {
      if (nav && nav.brave && typeof nav.brave.isBrave === 'function') {
        return Boolean(await nav.brave.isBrave());
      }
    } catch (_) {
      // Ignore Brave detection failures
    }
    return false;
  }

  function formatSubscribeError(err, isBrave) {
    const name = err && typeof err.name === 'string' ? err.name : '';
    const msg = err && typeof err.message === 'string' ? err.message : '';
    if (isBrave || /brave/i.test(msg)) {
      return 'Brave blocked push notifications. Enable "Use Google services for push messaging" in brave://settings/privacy, then reload and try again.';
    }
    if (
      name === 'AbortError' ||
      /push service error|registration failed|push service not available/i.test(msg)
    ) {
      return 'Browser push service could not register this device (AbortError). Ensure push messaging is enabled in your browser settings and try again.';
    }
    if (name === 'NotAllowedError') {
      return 'Notification permission is blocked in your browser settings.';
    }
    return 'Could not subscribe this browser to push notifications.';
  }

  async function subscribe() {
    const iosNeedsInstall = isIosNeedsInstall();
    const supported = isSupported();

    if (iosNeedsInstall) {
      const nextState = updateState({
        status: 'ios-needs-install',
        supported: supported,
        permission: getPermission(),
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: 'Add Luminosity to your Home Screen to enable notifications on iOS.',
        iosNeedsInstall: true
      });
      return { ok: false, error: nextState.error, state: nextState };
    }

    if (!supported) {
      const nextState = updateState({
        status: 'unsupported',
        supported: false,
        permission: getPermission(),
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: 'Web Push notifications are not supported in this browser.',
        iosNeedsInstall: false
      });
      return { ok: false, error: nextState.error, state: nextState };
    }

    const session = getActiveSession();
    const activeUser = getActiveUser();
    if (!session || !session.access_token || !activeUser || !activeUser.id) {
      return { ok: false, error: 'Authentication required.', state: getState() };
    }

    const cfg = await loadPushConfig();
    if (!cfg.ok) {
      const nextState = updateState({
        status: 'reconnect-error',
        supported: true,
        permission: getPermission(),
        pushConfigured: state.pushConfigured,
        subscribed: state.subscribed,
        serverSynced: false,
        endpoint: state.endpoint,
        error: cfg.error || 'Unable to reach studio configuration service.',
        iosNeedsInstall: false
      });
      return { ok: false, error: nextState.error, state: nextState };
    }

    if (!cfg.pushConfigured || !cfg.vapidPublicKey) {
      const nextState = updateState({
        status: 'unconfigured',
        supported: true,
        permission: getPermission(),
        pushConfigured: false,
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: 'Web Push is not configured on this server.',
        iosNeedsInstall: false
      });
      return { ok: false, error: nextState.error, state: nextState };
    }

    let permission = getPermission();
    if (permission === 'default' && window.Notification && typeof window.Notification.requestPermission === 'function') {
      try {
        permission = await window.Notification.requestPermission();
      } catch (err) {
        console.warn('LuminosityPush requestPermission error:', err);
        permission = getPermission();
      }
    }

    if (permission !== 'granted') {
      const nextState = updateState({
        status: permission === 'denied' ? 'denied' : 'default',
        supported: true,
        permission: permission,
        pushConfigured: true,
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: permission === 'denied' ? 'Notification permission is blocked in your browser settings.' : '',
        iosNeedsInstall: false
      });
      return { ok: false, error: nextState.error || 'Notification permission was not granted.', state: nextState };
    }

    let registration = await registerServiceWorker();
    if (
      registration &&
      !registration.active &&
      window.navigator &&
      window.navigator.serviceWorker &&
      window.navigator.serviceWorker.ready
    ) {
      try {
        const readyReg = await window.navigator.serviceWorker.ready;
        if (readyReg) {
          registration = readyReg;
        }
      } catch (_) {
        // Fall through to validation check below
      }
    }
    if (!registration || !registration.pushManager || typeof registration.pushManager.subscribe !== 'function') {
      const nextState = updateState({
        status: 'reconnect-error',
        supported: true,
        permission: permission,
        pushConfigured: true,
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: 'Service worker registration failed. Refresh and try again.',
        iosNeedsInstall: false
      });
      return { ok: false, error: nextState.error, state: nextState };
    }

    const isolation = await enforceSharedDeviceIsolation(activeUser.id, registration);
    let localSub = isolation.subscription;
    let createdLocally = false;

    if (!localSub) {
      try {
        const applicationServerKey = urlBase64ToUint8Array(cfg.vapidPublicKey);
        localSub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey
        });
        createdLocally = true;
      } catch (err) {
        console.warn('LuminosityPush pushManager.subscribe error:', err);
        const brave = await isBraveBrowser(window.navigator);
        const message = formatSubscribeError(err, brave);
        const nextState = updateState({
          status: 'reconnect-error',
          supported: true,
          permission: permission,
          pushConfigured: true,
          subscribed: false,
          serverSynced: false,
          endpoint: '',
          error: message,
          iosNeedsInstall: false
        });
        return { ok: false, error: message, state: nextState };
      }
    }

    const regRes = await registerWithServer(localSub, session.access_token);
    if (!regRes.ok) {
      if (createdLocally && localSub && typeof localSub.unsubscribe === 'function') {
        try {
          await localSub.unsubscribe();
        } catch (_) {
          // Ignore rollback failure
        }
      }
      const nextState = updateState({
        status: 'reconnect-error',
        supported: true,
        permission: permission,
        pushConfigured: true,
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: regRes.error || 'Failed to register push subscription with server.',
        iosNeedsInstall: false
      });
      return { ok: false, error: nextState.error, state: nextState };
    }

    safeLSSet(PUSH_OWNER_USER_KEY, activeUser.id);
    safeLSSet(PUSH_REGISTERED_ENDPOINT_KEY, localSub.endpoint);

    const nextState = updateState({
      status: 'enabled',
      supported: true,
      permission: permission,
      pushConfigured: true,
      subscribed: true,
      serverSynced: true,
      endpoint: localSub.endpoint,
      error: '',
      iosNeedsInstall: false,
      lastReconciledAt: Date.now()
    });

    return {
      ok: true,
      endpoint: localSub.endpoint,
      state: nextState
    };
  }

  async function unsubscribe() {
    const session = getActiveSession();
    const registration = await getExistingRegistration();
    const localSub = await getLocalSubscription(registration);

    if (localSub) {
      if (session && session.access_token && localSub.endpoint) {
        await deleteFromServer(localSub.endpoint, session.access_token, LOGOUT_PUSH_DELETE_TIMEOUT_MS);
      }
      if (typeof localSub.unsubscribe === 'function') {
        try {
          await localSub.unsubscribe();
        } catch (err) {
          console.warn('LuminosityPush unsubscribe error:', err);
        }
      }
    }

    safeLSRemove(PUSH_OWNER_USER_KEY);
    safeLSRemove(PUSH_REGISTERED_ENDPOINT_KEY);

    const permission = getPermission();
    const nextStatus = permission === 'denied'
      ? 'denied'
      : (permission === 'granted' ? 'granted-not-enabled' : 'default');

    const nextState = updateState({
      status: nextStatus,
      supported: isSupported(),
      permission: permission,
      subscribed: false,
      serverSynced: false,
      endpoint: '',
      error: '',
      iosNeedsInstall: isIosNeedsInstall()
    });

    return {
      ok: true,
      state: nextState
    };
  }

  async function cleanupOnLogout(session) {
    try {
      const registration = await getExistingRegistration();
      const localSub = await getLocalSubscription(registration);
      const sessionUserId = session && session.user && session.user.id ? String(session.user.id) : '';
      const storedOwner = safeLSGet(PUSH_OWNER_USER_KEY);

      if (localSub) {
        try {
          if (session && session.access_token && localSub.endpoint) {
            await deleteFromServer(localSub.endpoint, session.access_token, LOGOUT_PUSH_DELETE_TIMEOUT_MS);
          }
        } catch (err) {
          console.warn('LuminosityPush logout server delete error:', err);
        } finally {
          if (typeof localSub.unsubscribe === 'function') {
            try {
              await localSub.unsubscribe();
            } catch (err) {
              console.warn('LuminosityPush logout local unsubscribe error:', err);
            }
          }
          safeLSRemove(PUSH_OWNER_USER_KEY);
          safeLSRemove(PUSH_REGISTERED_ENDPOINT_KEY);
          const permission = getPermission();
          updateState({
            status: permission === 'denied' ? 'denied' : (permission === 'granted' ? 'granted-not-enabled' : 'default'),
            subscribed: false,
            serverSynced: false,
            endpoint: '',
            error: ''
          });
        }
        return;
      }

      if (!storedOwner || (sessionUserId && storedOwner === sessionUserId)) {
        safeLSRemove(PUSH_OWNER_USER_KEY);
        safeLSRemove(PUSH_REGISTERED_ENDPOINT_KEY);
      }

      updateState({
        subscribed: false,
        serverSynced: false,
        endpoint: '',
        error: ''
      });
    } catch (err) {
      console.warn('LuminosityPush cleanupOnLogout error:', err);
    }
  }

  async function handleSubscriptionChangedMessage(data) {
    if (!data || typeof data !== 'object' || !data.subscription) return;

    const session = getActiveSession();
    const activeUser = getActiveUser();
    const storedOwner = safeLSGet(PUSH_OWNER_USER_KEY);

    if (!session || !session.access_token || !activeUser || !activeUser.id) return;
    if (storedOwner && storedOwner !== activeUser.id) return;
    if (!storedOwner) return;

    const regRes = await registerWithServer(data.subscription, session.access_token);
    if (regRes.ok) {
      const previousEndpoint = safeLSGet(PUSH_REGISTERED_ENDPOINT_KEY) || '';
      const nextEndpoint = regRes.endpoint || (data.subscription && data.subscription.endpoint) || '';
      safeLSSet(PUSH_OWNER_USER_KEY, activeUser.id);
      if (nextEndpoint) {
        safeLSSet(PUSH_REGISTERED_ENDPOINT_KEY, nextEndpoint);
      }

      const oldEndpoint = (typeof data.oldEndpoint === 'string' && data.oldEndpoint.trim()) || previousEndpoint;
      if (oldEndpoint && oldEndpoint !== nextEndpoint) {
        await deleteFromServer(oldEndpoint, session.access_token, LOGOUT_PUSH_DELETE_TIMEOUT_MS);
      }

      updateState({
        status: 'enabled',
        supported: true,
        permission: getPermission(),
        pushConfigured: true,
        subscribed: true,
        serverSynced: true,
        endpoint: nextEndpoint,
        error: '',
        iosNeedsInstall: false,
        lastReconciledAt: Date.now()
      });
      return;
    }

    updateState({
      status: 'reconnect-error',
      supported: true,
      permission: getPermission(),
      pushConfigured: true,
      subscribed: true,
      serverSynced: false,
      endpoint: (data.subscription && data.subscription.endpoint) || '',
      error: regRes.error || 'Failed to sync rotated push subscription.',
      iosNeedsInstall: false,
      lastReconciledAt: Date.now()
    });
  }

  function bindServiceWorkerMessages() {
    if (swMessagesBound) return;
    if (
      !window.navigator ||
      !window.navigator.serviceWorker ||
      typeof window.navigator.serviceWorker.addEventListener !== 'function'
    ) {
      return;
    }

    swMessagesBound = true;
    window.navigator.serviceWorker.addEventListener('message', function (event) {
      if (!event || !event.data || event.data.type !== SW_MESSAGE_SUBSCRIPTION_CHANGED) {
        return;
      }
      handleSubscriptionChangedMessage(event.data).catch(function (err) {
        console.warn('LuminosityPush rotation sync error:', err);
      });
    });
  }

  async function sendTest() {
    if (sendTestInFlightPromise) {
      return sendTestInFlightPromise;
    }

    const session = getActiveSession();
    if (!session || !session.access_token) {
      return { ok: false, sent: 0, total: 0, error: 'Authentication required.' };
    }

    const now = Date.now();
    if (lastTestSentAt > 0 && now >= lastTestSentAt && (now - lastTestSentAt) < TEST_COOLDOWN_MS) {
      return {
        ok: false,
        sent: 0,
        total: 0,
        error: 'Please wait a few seconds before sending another test notification.'
      };
    }

    sendTestInFlightPromise = (async function () {
      try {
        const res = await fetch('/api/push/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + session.access_token
          },
          cache: 'no-store'
        });
        let data = null;
        try {
          data = await res.json();
        } catch (_) {
          data = null;
        }
        if (res && res.ok) {
          lastTestSentAt = Date.now();
          return {
            ok: true,
            sent: (data && Number(data.sent)) || 0,
            total: (data && Number(data.total)) || 0,
            error: ''
          };
        }
        if (res && res.status === 429) {
          lastTestSentAt = Date.now();
        }
        return {
          ok: false,
          sent: (data && Number(data.sent)) || 0,
          total: (data && Number(data.total)) || 0,
          error: (data && typeof data.error === 'string' && data.error)
            ? data.error
            : 'Unable to send test notification.'
        };
      } catch (err) {
        console.warn('LuminosityPush sendTest error:', err);
        return {
          ok: false,
          sent: 0,
          total: 0,
          error: 'Unable to reach studio push service.'
        };
      }
    })();

    try {
      return await sendTestInFlightPromise;
    } finally {
      sendTestInFlightPromise = null;
    }
  }

  async function getPreferences() {
    const fallback = { shoot: true, payment: true, timezone: null };
    const session = getActiveSession();
    if (!session || !session.access_token) return fallback;
    try {
      const res = await fetch('/api/push/preferences', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + session.access_token },
        cache: 'no-store'
      });
      if (!res || !res.ok) return fallback;
      const data = await res.json();
      return {
        shoot: !(data && data.shoot === false),
        payment: !(data && data.payment === false),
        timezone: (data && typeof data.timezone === 'string' && data.timezone) ? data.timezone : null
      };
    } catch (_) {
      return fallback;
    }
  }

  async function savePreferences(patch) {
    const session = getActiveSession();
    if (!session || !session.access_token) {
      return { ok: false, error: 'Authentication required.' };
    }
    const body = {};
    if (patch && typeof patch.shoot === 'boolean') body.shoot = patch.shoot;
    if (patch && typeof patch.payment === 'boolean') body.payment = patch.payment;
    if (patch && typeof patch.timezone === 'string') body.timezone = patch.timezone;
    try {
      const res = await fetch('/api/push/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + session.access_token
        },
        body: JSON.stringify(body),
        cache: 'no-store'
      });
      let data = null;
      try { data = await res.json(); } catch (_) { data = null; }
      if (res && res.ok) {
        return { ok: true, prefs: data };
      }
      return {
        ok: false,
        error: (data && typeof data.error === 'string' && data.error) ? data.error : 'Unable to save preferences.'
      };
    } catch (_) {
      return { ok: false, error: 'Unable to reach studio push service.' };
    }
  }

  let timezoneSyncedFor = null;
  async function syncTimezone() {
    const session = getActiveSession();
    if (!session || !session.access_token) return { ok: false, skipped: true };
    const uid = (session.user && session.user.id) || 'anon';
    if (timezoneSyncedFor === uid) return { ok: true, skipped: true };
    let tz = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch (_) {
      tz = '';
    }
    if (!tz) return { ok: false, skipped: true };
    timezoneSyncedFor = uid;
    const prefs = await getPreferences();
    if (prefs.timezone === tz) return { ok: true, skipped: true };
    const res = await savePreferences({ timezone: tz });
    if (!res.ok) timezoneSyncedFor = null;
    return res;
  }

  async function initOnBoot() {
    bindServiceWorkerMessages();
    await cleanupLegacyRootServiceWorker();
    await registerServiceWorker();
    const result = await reconcile({ reason: 'boot' });
    syncTimezone().catch(function () {});
    return result;
  }

  window.LuminosityPush = {
    initOnBoot: initOnBoot,
    cleanupLegacyRootServiceWorker: cleanupLegacyRootServiceWorker,
    registerServiceWorker: registerServiceWorker,
    loadPushConfig: loadPushConfig,
    reconcile: reconcile,
    subscribe: subscribe,
    unsubscribe: unsubscribe,
    sendTest: sendTest,
    getPreferences: getPreferences,
    savePreferences: savePreferences,
    syncTimezone: syncTimezone,
    cleanupOnLogout: cleanupOnLogout,
    getState: getState,
    isSupported: isSupported,
    isIosDevice: isIosDevice,
    isStandaloneDisplayMode: isStandaloneDisplayMode,
    isIosNeedsInstall: isIosNeedsInstall,
    getPermission: getPermission,
    urlBase64ToUint8Array: urlBase64ToUint8Array,
    PUSH_OWNER_USER_KEY: PUSH_OWNER_USER_KEY,
    PUSH_REGISTERED_ENDPOINT_KEY: PUSH_REGISTERED_ENDPOINT_KEY,
    LOGOUT_PUSH_DELETE_TIMEOUT_MS: LOGOUT_PUSH_DELETE_TIMEOUT_MS,
    TEST_COOLDOWN_MS: TEST_COOLDOWN_MS
  };
})(window);
