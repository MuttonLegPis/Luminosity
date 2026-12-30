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

  const P = window.LuminosityPushInternal;
  if (!P) return;

  const {
    PUSH_OWNER_USER_KEY,
    PUSH_REGISTERED_ENDPOINT_KEY,
    LOGOUT_PUSH_DELETE_TIMEOUT_MS,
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
    getState,
    updateState,
    getActiveSession,
    getActiveUser,
    getExistingRegistration,
    cleanupLegacyRootServiceWorker,
    getLocalSubscription,
    registerServiceWorker,
    loadPushConfig,
    registerWithServer,
    deleteFromServer,
    reconcile,
    subscribe,
    unsubscribe,
  } = P;

  let sendTestInFlightPromise = null;
  let lastTestSentAt = 0;
  let swMessagesBound = false;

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
