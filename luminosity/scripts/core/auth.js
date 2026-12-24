/**
 * LUMINOSITY STUDIO SUITE — SERVER-VERIFIED SESSION & CACHE ISOLATION GUARD
 *
 * Manages authenticated Supabase JWT sessions in sessionStorage, enforces
 * active-user localStorage cache isolation, and verifies/revokes server sessions.
 */

(function (window) {
  'use strict';

  const SESSION_STORAGE_KEY = 'luminosity:auth_session';
  const LEGACY_SESSION_KEY = 'luminosity:authenticated';
  const ACTIVE_USER_LS_KEY = 'luminosity:active_user_id';
  const PENDING_PROJECT_KEY = 'luminosity:pending_project_id';
  const PORTAL_URL = '/luminosity/login';
  const SAFE_PROJECT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
  const USER_STORAGE_PREFIX = 'luminosity:u:';
  const EXPIRY_SKEW_SECONDS = 30;
  const REFRESH_LEAD_SECONDS = 60;
  const REFRESH_RETRY_MS = 30000;

  let refreshTimer = null;
  let refreshInFlightPromise = null;
  let verifyInFlightPromise = null;

  const USER_SCOPED_LOCAL_KEYS = [
    'projects-data',
    'shoots-data',
    'projects-data-backup',
    'luminosity_projects_dirty',
    'luminosity_deleted_projects',
    'luminosity_projects_clear_pending',
    'clients-data',
    'luminosity_clients_dirty',
    'luminosity_deleted_clients',
    'luminosity_clients_clear_pending',
    'invoiceApp:incoming_project',
    ACTIVE_USER_LS_KEY
  ];

  function safeSessionGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeSessionSet(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
      return true;
    } catch (_) {
      return false;
    }
  }

  function safeSessionRemove(key) {
    try {
      window.sessionStorage.removeItem(key);
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function safeLocalGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeLocalSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function safeLocalRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function normalizeExpiresAtSeconds(rawExpiresAt) {
    if (rawExpiresAt === null || rawExpiresAt === undefined || rawExpiresAt === '') {
      return null;
    }
    const num = Number(rawExpiresAt);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num > 1e12 ? Math.floor(num / 1000) : Math.floor(num);
  }

  function hasAnyUserScopedLocalKeys() {
    try {
      const ls = window.localStorage;
      if (!ls) return false;
      for (let i = 0; i < USER_SCOPED_LOCAL_KEYS.length; i++) {
        if (USER_SCOPED_LOCAL_KEYS[i] !== ACTIVE_USER_LS_KEY && ls.getItem(USER_SCOPED_LOCAL_KEYS[i]) !== null) {
          return true;
        }
      }
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.indexOf('invoiceApp:') === 0) {
          return true;
        }
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function getUserStoragePrefix(userId) {
    let uid = userId ? String(userId).trim() : '';
    if (!uid) {
      const activeUser = getActiveUser();
      uid = activeUser && activeUser.id ? String(activeUser.id).trim() : '';
    }
    return uid ? (USER_STORAGE_PREFIX + uid + ':') : null;
  }

  function getUserStorageKey(baseKey, userId) {
    if (!baseKey) return null;
    const prefix = getUserStoragePrefix(userId);
    return prefix ? (prefix + String(baseKey)) : null;
  }

  function clearLegacyUnnamespacedCache() {
    for (let i = 0; i < USER_SCOPED_LOCAL_KEYS.length; i++) {
      if (USER_SCOPED_LOCAL_KEYS[i] !== ACTIVE_USER_LS_KEY) {
        safeLocalRemove(USER_SCOPED_LOCAL_KEYS[i]);
      }
    }
    try {
      const ls = window.localStorage;
      if (!ls) return;
      const toDelete = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.indexOf('invoiceApp:') === 0) {
          toDelete.push(k);
        }
      }
      for (let i = 0; i < toDelete.length; i++) {
        safeLocalRemove(toDelete[i]);
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function migrateLegacyCacheToUser(userId) {
    const prefix = getUserStoragePrefix(userId);
    if (!prefix) return;
    try {
      const ls = window.localStorage;
      if (!ls) return;
      for (let i = 0; i < USER_SCOPED_LOCAL_KEYS.length; i++) {
        const k = USER_SCOPED_LOCAL_KEYS[i];
        if (k === ACTIVE_USER_LS_KEY) continue;
        const legacyVal = ls.getItem(k);
        if (legacyVal !== null) {
          if (ls.getItem(prefix + k) === null) {
            ls.setItem(prefix + k, legacyVal);
          }
          ls.removeItem(k);
        }
      }
      const legacyInvoiceKeys = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.indexOf('invoiceApp:') === 0) {
          legacyInvoiceKeys.push(k);
        }
      }
      for (let i = 0; i < legacyInvoiceKeys.length; i++) {
        const k = legacyInvoiceKeys[i];
        const legacyVal = ls.getItem(k);
        if (legacyVal !== null && ls.getItem(prefix + k) === null) {
          ls.setItem(prefix + k, legacyVal);
        }
        ls.removeItem(k);
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  /**
   * Remove user-scoped data from localStorage without touching other users' namespaces.
   * @param {string} [userId]
   */
  function clearUserCache(userId) {
    clearLegacyUnnamespacedCache();
    const activeUser = getActiveUser();
    const targetUserId = userId ? String(userId).trim() : (activeUser && activeUser.id ? String(activeUser.id).trim() : '');
    const targetPrefix = targetUserId ? (USER_STORAGE_PREFIX + targetUserId + ':') : USER_STORAGE_PREFIX;

    if (!targetUserId || safeLocalGet(ACTIVE_USER_LS_KEY) === targetUserId) {
      safeLocalRemove(ACTIVE_USER_LS_KEY);
    }

    try {
      const ls = window.localStorage;
      if (!ls) return;
      const toDelete = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.indexOf(targetPrefix) === 0) {
          toDelete.push(k);
        }
      }
      for (let i = 0; i < toDelete.length; i++) {
        safeLocalRemove(toDelete[i]);
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  /**
   * Read the structured authentication session from sessionStorage.
   * @returns {object|null}
   */
  function getSession() {
    const raw = safeSessionGet(SESSION_STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      if (typeof parsed.access_token !== 'string' || !parsed.access_token) return null;
      if (!parsed.user || typeof parsed.user.id !== 'string' || !parsed.user.id) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function saveSession(payload) {
    if (!payload || !payload.access_token || !payload.user || !payload.user.id) {
      return false;
    }
    const expiresAt = normalizeExpiresAtSeconds(payload.expires_at) ||
      (payload.expires_in ? Math.floor(Date.now() / 1000) + Number(payload.expires_in) : null);

    const record = {
      access_token: String(payload.access_token),
      refresh_token: payload.refresh_token ? String(payload.refresh_token) : '',
      expires_in: Number(payload.expires_in) || 3600,
      expires_at: expiresAt,
      token_type: payload.token_type || 'bearer',
      user: {
        id: String(payload.user.id),
        studioUserId: String(payload.user.studioUserId || payload.user.studio_user_id || ''),
        displayName: String(payload.user.displayName || payload.user.display_name || payload.user.studioUserId || '')
      }
    };

    safeSessionRemove(LEGACY_SESSION_KEY);
    const ok = safeSessionSet(SESSION_STORAGE_KEY, JSON.stringify(record));
    if (ok) {
      scheduleTokenRefresh(record);
      notifySessionUpdated(record);
    }
    return ok;
  }

  function clearRefreshTimer() {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  function notifySessionUpdated(record) {
    if (!record) return;
    try {
      if (window.StudioDB && typeof window.StudioDB.syncSession === 'function') {
        window.StudioDB.syncSession(record);
      }
    } catch (_) {
      // Ignore sync errors when StudioDB is not ready
    }
    try {
      if (typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent('luminosity:session-updated', {
          detail: { session: record }
        }));
      }
    } catch (_) {
      // Ignore event dispatch errors in restricted environments
    }
  }

  function scheduleTokenRefresh(record) {
    clearRefreshTimer();
    const session = record || getSession();
    if (!session || !session.refresh_token) return;
    const expSec = normalizeExpiresAtSeconds(session.expires_at);
    if (expSec === null) return;
    const nowSec = Math.floor(Date.now() / 1000);
    const delaySec = Math.max(5, expSec - nowSec - REFRESH_LEAD_SECONDS);
    const delayMs = Math.min(delaySec * 1000, 2147483647);
    refreshTimer = setTimeout(function () {
      refreshTimer = null;
      refreshSession().catch(function () {});
    }, delayMs);
    if (refreshTimer && typeof refreshTimer.unref === 'function') {
      refreshTimer.unref();
    }
  }

  function isSessionNearExpiry(leadSeconds) {
    const session = getSession();
    if (!session) return false;
    const expSec = normalizeExpiresAtSeconds(session.expires_at);
    if (expSec === null) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    const skew = typeof leadSeconds === 'number' && leadSeconds >= 0 ? leadSeconds : REFRESH_LEAD_SECONDS;
    return expSec <= nowSec + skew;
  }

  /**
   * Return the active user metadata from the current session, or null.
   * @returns {{id: string, studioUserId: string, displayName: string}|null}
   */
  function getActiveUser() {
    const session = getSession();
    return session ? session.user : null;
  }

  /**
   * Clear the current browser tab authentication state and transient handoff keys.
   */
  function clearSession() {
    clearRefreshTimer();
    safeSessionRemove(SESSION_STORAGE_KEY);
    safeSessionRemove(LEGACY_SESSION_KEY);
    safeSessionRemove('invoiceApp:incoming_project');
    safeSessionRemove('luminosity:tracker:view');
  }

  /**
   * Ensure localStorage belongs strictly to the active authenticated user.
   * Wipes stale user-scoped keys if active_user_id is missing or belongs to another user.
   * @returns {boolean}
   */
  function ensureUserCacheIsolation() {
    const activeUser = getActiveUser();
    if (!activeUser || !activeUser.id) return false;

    const cachedUserId = safeLocalGet(ACTIVE_USER_LS_KEY);
    if (cachedUserId === activeUser.id) {
      migrateLegacyCacheToUser(activeUser.id);
    } else {
      if (cachedUserId || hasAnyUserScopedLocalKeys()) {
        clearLegacyUnnamespacedCache();
      }
      safeLocalSet(ACTIVE_USER_LS_KEY, activeUser.id);
    }
    return true;
  }

  /**
   * Check whether the current browser tab holds a valid, unexpired session.
   * @returns {boolean}
   */
  function isAuthenticated() {
    const session = getSession();
    if (!session) return false;
    const expSec = normalizeExpiresAtSeconds(session.expires_at);
    if (expSec !== null) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (expSec <= nowSec + EXPIRY_SKEW_SECONDS) {
        return false;
      }
    }
    return true;
  }

  /**
   * Authenticate against POST /api/auth/login with Studio User ID and password.
   * @param {string} userId
   * @param {string} password
   * @returns {Promise<{ok: boolean, user: object|null, error: string|null}>}
   */
  async function login(userId, password) {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          userId: String(userId || '').trim().toLowerCase(),
          password: typeof password === 'string' ? password : ''
        })
      });

      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }

      if (!res.ok || !data || !data.access_token || !data.user || !data.user.id) {
        return {
          ok: false,
          user: null,
          error: (data && data.error) || 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
        };
      }

      if (!saveSession(data)) {
        return {
          ok: false,
          user: null,
          error: 'Browser session storage is unavailable. Enable session storage to sign in.'
        };
      }

      ensureUserCacheIsolation();
      return {
        ok: true,
        user: getActiveUser(),
        error: null
      };
    } catch (_) {
      return {
        ok: false,
        user: null,
        error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
      };
    }
  }

  /**
   * Revoke the active session server-side, wipe user-scoped caches, and return to portal.
   * When options.unsubscribePush is true (explicit Log Out or 403 disabled account),
   * deletes the browser push subscription before revoking the JWT.
   * When options.preservePendingProject is true (passive 401 expiry only, and never when
   * unsubscribePush is true), preserves a sanitized luminosity:pending_project_id and
   * forwards ?project=<id> to the login portal.
   * @param {{noRedirect?: boolean, unsubscribePush?: boolean, preservePendingProject?: boolean}} [options]
   */
  async function logout(options) {
    const session = getSession();
    const shouldUnsubscribePush = Boolean(options && options.unsubscribePush === true);
    const shouldPreservePendingProject = Boolean(
      options && options.preservePendingProject === true && !shouldUnsubscribePush
    );

    let pendingId = '';
    if (shouldPreservePendingProject) {
      pendingId = capturePendingProjectFromUrl();
    } else {
      clearPendingProject();
    }

    if (
      shouldUnsubscribePush &&
      window.LuminosityPush &&
      typeof window.LuminosityPush.cleanupOnLogout === 'function'
    ) {
      try {
        await window.LuminosityPush.cleanupOnLogout(session);
      } catch (_) {
        // Best-effort push cleanup; logout always proceeds
      }
    }

    if (session && session.access_token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + session.access_token
          },
          keepalive: true,
          cache: 'no-store'
        });
      } catch (_) {
        // Best-effort revocation; local wipe always proceeds
      }
    }

    const activeUser = getActiveUser();
    clearSession();
    clearUserCache(activeUser && activeUser.id);

    if (!options || !options.noRedirect) {
      window.location.replace(pendingId ? (PORTAL_URL + '?project=' + encodeURIComponent(pendingId)) : PORTAL_URL);
    }
  }

  /**
   * Rotate the current session using refresh_token against POST /api/auth/session.
   * Deduplicates concurrent refresh attempts and schedules the next refresh.
   * @returns {Promise<{valid: boolean, user: object|null, offline?: boolean}>}
   */
  async function refreshSession() {
    if (refreshInFlightPromise) {
      return refreshInFlightPromise;
    }

    refreshInFlightPromise = (async function () {
      const session = getSession();
      if (!session || !session.refresh_token) {
        return { valid: false, user: null };
      }

      try {
        const refreshRes = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ refresh_token: session.refresh_token })
        });

        if (refreshRes.status === 401) {
          await logout({ unsubscribePush: false, preservePendingProject: true });
          return { valid: false, user: null };
        }

        if (refreshRes.status === 403) {
          await logout({ unsubscribePush: true, preservePendingProject: false });
          return { valid: false, user: null };
        }

        if (refreshRes.ok) {
          let refreshData = null;
          try {
            refreshData = await refreshRes.json();
          } catch (_) {
            refreshData = null;
          }
          if (refreshData && refreshData.access_token) {
            saveSession({
              access_token: refreshData.access_token,
              refresh_token: refreshData.refresh_token || session.refresh_token,
              expires_in: refreshData.expires_in,
              expires_at: refreshData.expires_at,
              user: refreshData.user || session.user
            });
            return { valid: true, user: getActiveUser() };
          }
        }

        if (getSession() && getSession().refresh_token) {
          clearRefreshTimer();
          refreshTimer = setTimeout(function () {
            refreshTimer = null;
            refreshSession().catch(function () {});
          }, REFRESH_RETRY_MS);
          if (refreshTimer && typeof refreshTimer.unref === 'function') {
            refreshTimer.unref();
          }
        }
        return { valid: isAuthenticated(), user: session.user };
      } catch (_) {
        if (getSession() && getSession().refresh_token) {
          clearRefreshTimer();
          refreshTimer = setTimeout(function () {
            refreshTimer = null;
            refreshSession().catch(function () {});
          }, REFRESH_RETRY_MS);
          if (refreshTimer && typeof refreshTimer.unref === 'function') {
            refreshTimer.unref();
          }
        }
        return { valid: isAuthenticated(), user: session.user, offline: true };
      }
    })();

    try {
      return await refreshInFlightPromise;
    } finally {
      refreshInFlightPromise = null;
    }
  }

  /**
   * Verify the current session against /api/auth/session, rotating refresh token if needed.
   * @returns {Promise<{valid: boolean, user: object|null, offline?: boolean}>}
   */
  async function verifyServerSession() {
    if (verifyInFlightPromise) {
      return verifyInFlightPromise;
    }

    verifyInFlightPromise = (async function () {
      const session = getSession();
      if (!session || !session.access_token) {
        return { valid: false, user: null };
      }

      if (session.refresh_token && isSessionNearExpiry(REFRESH_LEAD_SECONDS)) {
        return await refreshSession();
      }

      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          headers: {
            Authorization: 'Bearer ' + session.access_token
          },
          cache: 'no-store'
        });

        if (res.status === 401) {
          if (session.refresh_token) {
            return await refreshSession();
          }
          await logout({ unsubscribePush: false, preservePendingProject: true });
          return { valid: false, user: null };
        }

        if (res.status === 403) {
          await logout({ unsubscribePush: true, preservePendingProject: false });
          return { valid: false, user: null };
        }

        if (!res.ok) {
          return { valid: isAuthenticated(), user: session.user };
        }

        const data = await res.json();
        if (data && data.user && data.user.id) {
          saveSession({
            access_token: data.access_token || session.access_token,
            refresh_token: data.refresh_token || session.refresh_token,
            expires_in: data.expires_in || session.expires_in,
            expires_at: data.expires_at || session.expires_at,
            user: data.user
          });
        }
        return { valid: true, user: getActiveUser() };
      } catch (_) {
        return { valid: isAuthenticated(), user: session.user, offline: true };
      }
    })();

    try {
      return await verifyInFlightPromise;
    } finally {
      verifyInFlightPromise = null;
    }
  }

  function sanitizePendingProjectId(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    return SAFE_PROJECT_ID_RE.test(trimmed) ? trimmed : '';
  }

  function readPendingProjectFromUrl() {
    try {
      const search = (window.location && typeof window.location.search === 'string') ? window.location.search : '';
      if (!search) return '';
      const params = new URLSearchParams(search);
      return sanitizePendingProjectId(params.get('project') || '');
    } catch (_) {
      return '';
    }
  }

  function getPendingProjectId() {
    const fromUrl = readPendingProjectFromUrl();
    if (fromUrl) return fromUrl;
    try {
      return sanitizePendingProjectId(window.localStorage ? window.localStorage.getItem(PENDING_PROJECT_KEY) : '');
    } catch (_) {
      return '';
    }
  }

  function capturePendingProjectFromUrl() {
    const fromUrl = readPendingProjectFromUrl();
    if (fromUrl) {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(PENDING_PROJECT_KEY, fromUrl);
        }
      } catch (_) {
        // Ignore storage failures in restricted contexts
      }
      return fromUrl;
    }
    return getPendingProjectId();
  }

  function clearPendingProject() {
    try {
      if (window.localStorage) {
        window.localStorage.removeItem(PENDING_PROJECT_KEY);
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  /**
   * Synchronously enforce an active session before protected workspace content paints,
   * and guard against browser back-forward cache restoration.
   * @returns {boolean}
   */
  function requireSession() {
    const session = getSession();
    const hasRefreshToken = Boolean(session && session.access_token && session.refresh_token);

    if (!isAuthenticated()) {
      if (hasRefreshToken) {
        ensureUserCacheIsolation();
        verifyServerSession().catch(function () {});
        window.addEventListener('pageshow', function (event) {
          if (event.persisted && !isAuthenticated()) {
            const current = getSession();
            if (current && current.refresh_token) {
              verifyServerSession().catch(function () {});
            } else {
              const pendingId = capturePendingProjectFromUrl();
              clearSession();
              window.location.replace(pendingId ? (PORTAL_URL + '?project=' + encodeURIComponent(pendingId)) : PORTAL_URL);
            }
          }
        });
        return true;
      }
      const pendingId = capturePendingProjectFromUrl();
      clearSession();
      window.location.replace(pendingId ? (PORTAL_URL + '?project=' + encodeURIComponent(pendingId)) : PORTAL_URL);
      return false;
    }

    ensureUserCacheIsolation();
    scheduleTokenRefresh(session);

    window.addEventListener('pageshow', function (event) {
      if (event.persisted && !isAuthenticated()) {
        const current = getSession();
        if (current && current.refresh_token) {
          verifyServerSession().catch(function () {});
        } else {
          const pendingId = capturePendingProjectFromUrl();
          clearSession();
          window.location.replace(pendingId ? (PORTAL_URL + '?project=' + encodeURIComponent(pendingId)) : PORTAL_URL);
        }
      }
    });

    return true;
  }

  window.LuminosityAuth = {
    login: login,
    logout: logout,
    getSession: getSession,
    getActiveUser: getActiveUser,
    getUserStoragePrefix: getUserStoragePrefix,
    getUserStorageKey: getUserStorageKey,
    isAuthenticated: isAuthenticated,
    isSessionNearExpiry: isSessionNearExpiry,
    refreshSession: refreshSession,
    requireSession: requireSession,
    verifyServerSession: verifyServerSession,
    clearSession: clearSession,
    clearUserCache: clearUserCache,
    ensureUserCacheIsolation: ensureUserCacheIsolation,
    capturePendingProjectFromUrl: capturePendingProjectFromUrl,
    getPendingProjectId: getPendingProjectId,
    clearPendingProject: clearPendingProject
  };
})(window);
