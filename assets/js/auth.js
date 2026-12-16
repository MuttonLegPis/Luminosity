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
  const EXPIRY_SKEW_SECONDS = 30;

  const USER_SCOPED_LOCAL_KEYS = [
    'projects-data',
    'shoots-data',
    'projects-data-backup',
    'luminosity_projects_dirty',
    'luminosity_deleted_projects',
    'luminosity_projects_clear_pending',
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

  /**
   * Remove all user-scoped data from localStorage without touching non-data settings.
   */
  function clearUserCache() {
    for (let i = 0; i < USER_SCOPED_LOCAL_KEYS.length; i++) {
      safeLocalRemove(USER_SCOPED_LOCAL_KEYS[i]);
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
    return safeSessionSet(SESSION_STORAGE_KEY, JSON.stringify(record));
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
    safeSessionRemove(SESSION_STORAGE_KEY);
    safeSessionRemove(LEGACY_SESSION_KEY);
    safeSessionRemove('invoiceApp:incoming_project');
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
    if (cachedUserId !== activeUser.id) {
      if (cachedUserId || hasAnyUserScopedLocalKeys()) {
        clearUserCache();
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
   * @param {{noRedirect?: boolean}} [options]
   */
  async function logout(options) {
    const session = getSession();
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

    clearSession();
    clearUserCache();

    if (!options || !options.noRedirect) {
      window.location.replace('index.html');
    }
  }

  /**
   * Verify the current session against /api/auth/session, rotating refresh token if needed.
   * @returns {Promise<{valid: boolean, user: object|null, offline?: boolean}>}
   */
  async function verifyServerSession() {
    const session = getSession();
    if (!session || !session.access_token) {
      return { valid: false, user: null };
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
          const refreshRes = await fetch('/api/auth/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
            body: JSON.stringify({ refresh_token: session.refresh_token })
          });

          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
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
        }

        await logout();
        return { valid: false, user: null };
      }

      if (res.status === 403) {
        await logout();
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
  }

  /**
   * Synchronously enforce an active session before protected workspace content paints,
   * and guard against browser back-forward cache restoration.
   * @returns {boolean}
   */
  function requireSession() {
    if (!isAuthenticated()) {
      clearSession();
      window.location.replace('index.html');
      return false;
    }

    ensureUserCacheIsolation();

    window.addEventListener('pageshow', function (event) {
      if (event.persisted && !isAuthenticated()) {
        clearSession();
        window.location.replace('index.html');
      }
    });

    return true;
  }

  window.LuminosityAuth = {
    login: login,
    logout: logout,
    getSession: getSession,
    getActiveUser: getActiveUser,
    isAuthenticated: isAuthenticated,
    requireSession: requireSession,
    verifyServerSession: verifyServerSession,
    clearSession: clearSession,
    clearUserCache: clearUserCache,
    ensureUserCacheIsolation: ensureUserCacheIsolation
  };
})(window);
