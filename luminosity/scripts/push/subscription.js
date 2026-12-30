/**
 * LUMINOSITY STUDIO SUITE — PUSH SUBSCRIPTION LAYER
 *
 * Boot and tray-open reconcile, explicit user-gesture subscribe and
 * unsubscribe. Extracted verbatim from push/client.js (DEBT-07, plan 11-05).
 * Reads window.LuminosityPushInternal and publishes its functions back onto it.
 */

(function (window) {
  'use strict';

  const P = window.LuminosityPushInternal;
  if (!P) return;

  const {
    PUSH_OWNER_USER_KEY,
    PUSH_REGISTERED_ENDPOINT_KEY,
    LOGOUT_PUSH_DELETE_TIMEOUT_MS,
    safeLSGet,
    safeLSSet,
    safeLSRemove,
    isSupported,
    isIosNeedsInstall,
    getPermission,
    urlBase64ToUint8Array,
    state,
    getState,
    updateState,
    getActiveSession,
    getActiveUser,
    getExistingRegistration,
    getLocalSubscription,
    registerServiceWorker,
    loadPushConfig,
    enforceSharedDeviceIsolation,
    registerWithServer,
    deleteFromServer,
    checkServerStatus,
  } = P;

  let reconcileInFlightPromise = null;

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

  Object.assign(P, {
    reconcile,
    isBraveBrowser,
    formatSubscribeError,
    subscribe,
    unsubscribe,
  });
})(window);
