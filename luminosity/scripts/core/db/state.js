/**
 * LUMINOSITY STUDIO SUITE — DB STATE, SESSION & SYNC PRIMITIVES
 *
 * Shared state object, storage-key constants, session sync, and the primitive
 * helpers behind the Supabase data layer. Extracted from core/db.js (DEBT-05)
 * with zero behavior change. Exposes window.StudioDBInternal; the three
 * reassigned session bindings (initPromise, initInFlight,
 * lastSyncedAccessToken) live on that namespace so later-loaded files share
 * a single instance.
 */

(function (window) {
  'use strict';

  const STORAGE_PROJECTS_KEY = 'projects-data';
  const STORAGE_CLIENTS_KEY = 'clients-data';
  const STORAGE_LEGACY_KEY = 'shoots-data';
  const STORAGE_BACKUP_KEY = 'projects-data-backup';
  const STORAGE_PREFIX = 'invoiceApp:';

  const LS_DISABLED_KEY = 'luminosity_cloud_disabled';
  const LS_PROJECTS_DIRTY_KEY = 'luminosity_projects_dirty';
  const LS_DELETED_PROJECTS_KEY = 'luminosity_deleted_projects';
  const LS_CLEAR_PENDING_KEY = 'luminosity_projects_clear_pending';
  const LS_CLIENTS_DIRTY_KEY = 'luminosity_clients_dirty';
  const LS_DELETED_CLIENTS_KEY = 'luminosity_deleted_clients';
  const LS_CLIENTS_CLEAR_PENDING_KEY = 'luminosity_clients_clear_pending';
  const TRANSIENT_KV_KEYS = new Set(['diagnostic:write-test', 'diagnostic:last-load', 'incoming_project']);
  const PROTECTED_KV_KEYS = new Set(['push:prefs', 'reminders:prefs']);

  const TAB_CLIENT_ID = 'tab_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  const MAX_TRACKED_ECHOES = 250;

  const state = {
    url: '',
    key: '',
    userId: null,
    client: null,
    status: 'unconfigured', // 'unconfigured' | 'connecting' | 'connected' | 'syncing' | 'offline' | 'error'
    statusMessage: 'Connecting to Cloud Database...',
    isSyncing: false,
    cloudProjectsCount: 0,
    cloudClientsCount: 0,
    cloudInvoicesCount: 0,
    realtimeSubscription: null
  };

  let activeSyncPromise = null;

  const localProjectWrites = new Map(); // id -> updated_at
  const localProjectDeletes = new Set(); // id
  const localClientWrites = new Map(); // id -> updated_at
  const localClientDeletes = new Set(); // id
  const localKvWrites = new Map(); // key -> value string
  const localKvDeletes = new Set(); // key

  function safeLSGet(key) {
    if (!key) return null;
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeLSSet(key, val) {
    if (!key) return;
    try { localStorage.setItem(key, val); } catch (e) {}
  }
  function safeLSRemove(key) {
    if (!key) return;
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function userKey(baseKey) {
    if (!baseKey) return null;
    const auth = window.LuminosityAuth;
    const activeUser = auth && typeof auth.getActiveUser === 'function' ? auth.getActiveUser() : null;
    const uid = state.userId || (activeUser && activeUser.id ? String(activeUser.id) : '');
    if (!uid) return null;
    if (auth && typeof auth.getUserStorageKey === 'function') {
      return auth.getUserStorageKey(baseKey, uid);
    }
    return 'luminosity:u:' + uid + ':' + baseKey;
  }

  function trackMapSet(map, key, val) {
    if (map.has(key)) map.delete(key);
    while (map.size >= MAX_TRACKED_ECHOES) {
      const oldestKey = map.keys().next().value;
      map.delete(oldestKey);
    }
    map.set(key, val);
  }

  function trackSetAdd(set, val) {
    if (set.has(val)) set.delete(val);
    while (set.size >= MAX_TRACKED_ECHOES) {
      const oldest = set.values().next().value;
      set.delete(oldest);
    }
    set.add(val);
  }

  function recordLocalProjectWrite(id, updatedAt) {
    if (!id) return;
    localProjectDeletes.delete(id);
    trackMapSet(localProjectWrites, String(id), Number(updatedAt) || 0);
  }

  function recordLocalProjectDelete(id) {
    if (!id) return;
    localProjectWrites.delete(id);
    trackSetAdd(localProjectDeletes, String(id));
  }

  function recordLocalClientWrite(id, updatedAt) {
    if (!id) return;
    localClientDeletes.delete(id);
    trackMapSet(localClientWrites, String(id), Number(updatedAt) || 0);
  }

  function recordLocalClientDelete(id) {
    if (!id) return;
    localClientWrites.delete(id);
    trackSetAdd(localClientDeletes, String(id));
  }

  function recordLocalKvWrite(key, valStr) {
    if (!key) return;
    localKvDeletes.delete(key);
    trackMapSet(localKvWrites, String(key), String(valStr));
  }

  function recordLocalKvDelete(key) {
    if (!key) return;
    localKvWrites.delete(key);
    trackSetAdd(localKvDeletes, String(key));
  }

  function migrateLegacyProjectsCache() {
    try {
      const projectsKey = userKey(STORAGE_PROJECTS_KEY);
      const legacyKey = userKey(STORAGE_LEGACY_KEY);
      const backupKey = userKey(STORAGE_BACKUP_KEY);
      if (!projectsKey) return;
      const canonical = safeLSGet(projectsKey);
      if (canonical === null) {
        const legacy = safeLSGet(legacyKey);
        const backup = safeLSGet(backupKey);
        const candidate = (legacy && legacy.trim()) ? legacy : ((backup && backup.trim()) ? backup : null);
        if (candidate !== null) {
          safeLSSet(projectsKey, candidate);
        }
      }
      safeLSRemove(legacyKey);
      safeLSRemove(backupKey);
    } catch (e) {
      console.warn('Legacy cache migration warning:', e);
    }
  }

  function readPendingDeletes() {
    try {
      const raw = safeLSGet(userKey(LS_DELETED_PROJECTS_KEY));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const seen = new Set();
      const ids = [];
      parsed.forEach(item => {
        const id = typeof item === 'string' ? item.trim() : '';
        if (id && !seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
      });
      return ids;
    } catch (e) {
      return [];
    }
  }

  function writePendingDeletes(ids) {
    const key = userKey(LS_DELETED_PROJECTS_KEY);
    if (!key) return;
    if (!Array.isArray(ids) || ids.length === 0) {
      safeLSRemove(key);
      return;
    }
    safeLSSet(key, JSON.stringify(ids));
  }

  function addPendingDelete(id) {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    const ids = readPendingDeletes();
    if (!ids.includes(cleanId)) {
      ids.push(cleanId);
      writePendingDeletes(ids);
    }
  }

  function removePendingDelete(id) {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    const ids = readPendingDeletes();
    if (ids.includes(cleanId)) {
      writePendingDeletes(ids.filter(item => item !== cleanId));
    }
  }

  function removePendingDeletesForList(projectsList) {
    if (!Array.isArray(projectsList) || projectsList.length === 0) return;
    const activeIds = new Set(projectsList.map(p => (p && typeof p.id === 'string' ? p.id.trim() : '')).filter(Boolean));
    if (activeIds.size === 0) return;
    const ids = readPendingDeletes();
    if (ids.length === 0) return;
    writePendingDeletes(ids.filter(id => !activeIds.has(id)));
  }

  function clearPendingDeletes() {
    safeLSRemove(userKey(LS_DELETED_PROJECTS_KEY));
  }

  function readPendingClientDeletes() {
    try {
      const raw = safeLSGet(userKey(LS_DELETED_CLIENTS_KEY));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const seen = new Set();
      const ids = [];
      parsed.forEach(item => {
        const id = typeof item === 'string' ? item.trim() : '';
        if (id && !seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
      });
      return ids;
    } catch (e) {
      return [];
    }
  }

  function writePendingClientDeletes(ids) {
    const key = userKey(LS_DELETED_CLIENTS_KEY);
    if (!key) return;
    if (!Array.isArray(ids) || ids.length === 0) {
      safeLSRemove(key);
      return;
    }
    safeLSSet(key, JSON.stringify(ids));
  }

  function addPendingClientDelete(id) {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    const ids = readPendingClientDeletes();
    if (!ids.includes(cleanId)) {
      ids.push(cleanId);
      writePendingClientDeletes(ids);
    }
  }

  function removePendingClientDelete(id) {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return;
    const ids = readPendingClientDeletes();
    if (ids.includes(cleanId)) {
      writePendingClientDeletes(ids.filter(item => item !== cleanId));
    }
  }

  function removePendingClientDeletesForList(clientsList) {
    if (!Array.isArray(clientsList) || clientsList.length === 0) return;
    const activeIds = new Set(clientsList.map(c => (c && typeof c.id === 'string' ? c.id.trim() : '')).filter(Boolean));
    if (activeIds.size === 0) return;
    const ids = readPendingClientDeletes();
    if (ids.length === 0) return;
    writePendingClientDeletes(ids.filter(id => !activeIds.has(id)));
  }

  function clearPendingClientDeletes() {
    safeLSRemove(userKey(LS_DELETED_CLIENTS_KEY));
  }

  function isCloudDisabled() {
    return safeLSGet(LS_DISABLED_KEY) === '1';
  }

  function isMissingRpcError(err) {
    if (!err) return false;
    const code = String(err.code || '');
    const msg = String(err.message || '').toLowerCase();
    return code === 'PGRST202' ||
      code === '42883' ||
      msg.includes('could not find the function') ||
      (msg.includes('function') && msg.includes('does not exist'));
  }

  function setStatus(status, message) {
    state.status = status;
    state.statusMessage = message;
    state.isSyncing = status === 'syncing' || status === 'connecting';

    window.dispatchEvent(new CustomEvent('studio:db-status', {
      detail: { status, message, isOnline: status === 'connected' || status === 'syncing' }
    }));

    updateDOMStatusIndicators();
  }

  function updateDOMStatusIndicators() {
    const dots = document.querySelectorAll('.cloud-status-dot');
    const texts = document.querySelectorAll('.cloud-status-text');

    dots.forEach(dot => {
      dot.className = 'cloud-status-dot ' + state.status;
    });

    texts.forEach(text => {
      text.textContent = state.statusMessage;
    });
  }

  function removeRealtimeChannel() {
    if (state.client && state.realtimeSubscription) {
      try {
        state.client.removeChannel(state.realtimeSubscription);
      } catch (e) {}
    }
    state.realtimeSubscription = null;
  }

  async function verifyCloudSchema(client) {
    const checks = await Promise.all([
      client.from('clients').select('id').limit(1),
      client.from('projects').select('id').limit(1),
      client.from('studio_kv').select('key').limit(1),
      client.from('invoices').select('id').limit(1)
    ]);

    const labels = ['clients', 'projects', 'studio_kv', 'invoices'];
    for (let i = 0; i < checks.length; i++) {
      const err = checks[i].error;
      if (err) {
        if (err.code === '42P01' || (err.message && err.message.includes('does not exist'))) {
          const schemaErr = new Error(`Table "${labels[i]}" not found! Please run database/schema.sql in your Supabase SQL Editor.`);
          schemaErr.isSchemaMissing = true;
          throw schemaErr;
        }
        throw new Error(`Supabase "${labels[i]}" error: ` + (err.message || 'Connection failed'));
      }
    }
  }

  async function runTrackedSync(fn) {
    const prev = activeSyncPromise;
    let resolveCurrent;
    const current = new Promise(resolve => { resolveCurrent = resolve; });
    activeSyncPromise = current;

    if (prev) {
      try { await prev; } catch (e) {}
    }

    try {
      return await fn();
    } finally {
      if (activeSyncPromise === current) {
        activeSyncPromise = null;
      }
      resolveCurrent();
    }
  }

  async function syncSession(newSession) {
    const auth = window.LuminosityAuth;
    const session = newSession || (auth && typeof auth.getSession === 'function' ? auth.getSession() : null);
    if (!session || !session.access_token || !session.user || !session.user.id) {
      return false;
    }

    if (state.userId && state.userId !== session.user.id) {
      removeRealtimeChannel();
      state.client = null;
      N.lastSyncedAccessToken = '';
      state.userId = session.user.id;
      N.initPromise = null;
      return await N.init();
    }

    state.userId = session.user.id;

    if (!state.client) {
      return false;
    }

    if (N.lastSyncedAccessToken === session.access_token) {
      return true;
    }

    try {
      const { error } = await state.client.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token || ''
      });
      if (error) {
        console.warn('StudioDB syncSession setSession warning:', error.message || error);
        return false;
      }
      if (state.client.realtime && typeof state.client.realtime.setAuth === 'function') {
        state.client.realtime.setAuth(session.access_token);
      }
      N.lastSyncedAccessToken = session.access_token;
      return true;
    } catch (err) {
      console.warn('StudioDB syncSession exception:', err);
      return false;
    }
  }

  async function ensureReady() {
    if (state.status === 'error' && !N.initInFlight) {
      N.initPromise = null;
    }

    if (activeSyncPromise) {
      try { await activeSyncPromise; } catch (e) {}
      if (state.status === 'error' && !N.initInFlight) {
        N.initPromise = null;
      }
    }

    const auth = window.LuminosityAuth;
    if (state.client && (state.status === 'connected' || state.status === 'syncing')) {
      if (auth && typeof auth.getActiveUser === 'function') {
        const activeUser = auth.getActiveUser();
        if (!activeUser || !activeUser.id) {
          removeRealtimeChannel();
          state.client = null;
          N.lastSyncedAccessToken = '';
          state.userId = null;
          setStatus('error', 'Authentication required');
          return false;
        }
        if (state.userId && state.userId !== activeUser.id) {
          await syncSession();
        }
      }
      if (auth && typeof auth.isSessionNearExpiry === 'function' && auth.isSessionNearExpiry(60) && typeof auth.verifyServerSession === 'function') {
        const verifyRes = await auth.verifyServerSession();
        if (verifyRes && verifyRes.valid === false) {
          return false;
        }
        await syncSession();
      }
      return true;
    }

    return await N.init();
  }

  const N = window.StudioDBInternal = {
    initPromise: null,
    initInFlight: false,
    lastSyncedAccessToken: '',
    STORAGE_PROJECTS_KEY,
    STORAGE_CLIENTS_KEY,
    STORAGE_LEGACY_KEY,
    STORAGE_BACKUP_KEY,
    STORAGE_PREFIX,
    LS_DISABLED_KEY,
    LS_PROJECTS_DIRTY_KEY,
    LS_DELETED_PROJECTS_KEY,
    LS_CLEAR_PENDING_KEY,
    LS_CLIENTS_DIRTY_KEY,
    LS_DELETED_CLIENTS_KEY,
    LS_CLIENTS_CLEAR_PENDING_KEY,
    TRANSIENT_KV_KEYS,
    PROTECTED_KV_KEYS,
    TAB_CLIENT_ID,
    MAX_TRACKED_ECHOES,
    state,
    localProjectWrites,
    localProjectDeletes,
    localClientWrites,
    localClientDeletes,
    localKvWrites,
    localKvDeletes,
    safeLSGet,
    safeLSSet,
    safeLSRemove,
    userKey,
    trackMapSet,
    trackSetAdd,
    recordLocalProjectWrite,
    recordLocalProjectDelete,
    recordLocalClientWrite,
    recordLocalClientDelete,
    recordLocalKvWrite,
    recordLocalKvDelete,
    migrateLegacyProjectsCache,
    readPendingDeletes,
    writePendingDeletes,
    addPendingDelete,
    removePendingDelete,
    removePendingDeletesForList,
    clearPendingDeletes,
    readPendingClientDeletes,
    writePendingClientDeletes,
    addPendingClientDelete,
    removePendingClientDelete,
    removePendingClientDeletesForList,
    clearPendingClientDeletes,
    isCloudDisabled,
    isMissingRpcError,
    setStatus,
    updateDOMStatusIndicators,
    removeRealtimeChannel,
    verifyCloudSchema,
    runTrackedSync,
    syncSession,
    ensureReady,
  };
})(window);
