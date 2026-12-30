/**
 * LUMINOSITY STUDIO SUITE — PUSH SERVER LAYER
 *
 * Service worker registration, legacy root cleanup, subscription reads, VAPID
 * config discovery, shared-device isolation, and server register/delete/status
 * calls. Extracted verbatim from push/client.js (DEBT-07, plan 11-05). Reads
 * window.LuminosityPushInternal and publishes its functions back onto it.
 */

(function (window) {
  'use strict';

  const P = window.LuminosityPushInternal;
  if (!P) return;

  const {
    PUSH_OWNER_USER_KEY,
    PUSH_REGISTERED_ENDPOINT_KEY,
    LOGOUT_PUSH_DELETE_TIMEOUT_MS,
    SW_URL,
    SW_SCOPE,
    safeLSGet,
    safeLSRemove,
    getActiveSession,
  } = P;

  let swRegisterPromise = null;
  let cachedConfig = null;
  let configInFlightPromise = null;
  let legacyRootCleanupDone = false;
  let legacyRootCleanupPromise = null;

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

  Object.assign(P, {
    isLegacyRootRegistration,
    getExistingRegistration,
    cleanupLegacyRootServiceWorker,
    getLocalSubscription,
    serializeSubscription,
    registerServiceWorker,
    loadPushConfig,
    enforceSharedDeviceIsolation,
    registerWithServer,
    deleteFromServer,
    checkServerStatus,
  });
})(window);
