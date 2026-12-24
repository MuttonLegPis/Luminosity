/**
 * LUMINOSITY STUDIO SUITE — SUPABASE & CLOUD SYNC LAYER
 *
 * Provides automated background persistence to Supabase (PostgreSQL)
 * with offline fallback, tombstone-safe delete reconciliation, transactional RPCs,
 * optimistic UI caching, and realtime multi-device sync.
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

  let initPromise = null;
  let initInFlight = false;
  let activeSyncPromise = null;
  let lastSyncedAccessToken = '';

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
      lastSyncedAccessToken = '';
      state.userId = session.user.id;
      initPromise = null;
      return await init();
    }

    state.userId = session.user.id;

    if (!state.client) {
      return false;
    }

    if (lastSyncedAccessToken === session.access_token) {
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
      lastSyncedAccessToken = session.access_token;
      return true;
    } catch (err) {
      console.warn('StudioDB syncSession exception:', err);
      return false;
    }
  }

  async function ensureReady() {
    if (state.status === 'error' && !initInFlight) {
      initPromise = null;
    }

    if (activeSyncPromise) {
      try { await activeSyncPromise; } catch (e) {}
      if (state.status === 'error' && !initInFlight) {
        initPromise = null;
      }
    }

    const auth = window.LuminosityAuth;
    if (state.client && (state.status === 'connected' || state.status === 'syncing')) {
      if (auth && typeof auth.getActiveUser === 'function') {
        const activeUser = auth.getActiveUser();
        if (!activeUser || !activeUser.id) {
          removeRealtimeChannel();
          state.client = null;
          lastSyncedAccessToken = '';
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

    return await init();
  }

  // ---- INITIALIZATION ----
  async function init() {
    if (initPromise) return initPromise;

    initInFlight = true;
    initPromise = (async () => {
      try {
        const auth = window.LuminosityAuth;
        let session = auth && typeof auth.getSession === 'function' ? auth.getSession() : null;

        if (isCloudDisabled()) {
          removeRealtimeChannel();
          state.client = null;
          lastSyncedAccessToken = '';
          if (session && session.user && session.user.id) {
            if (typeof auth.ensureUserCacheIsolation === 'function') {
              auth.ensureUserCacheIsolation();
            }
            state.userId = session.user.id;
            migrateLegacyProjectsCache();
          } else {
            state.userId = null;
          }
          state.url = '';
          state.key = '';
          setStatus('unconfigured', 'Cloud Not Configured (Using Local Storage)');
          initPromise = null;
          return false;
        }

        const needsRefresh = Boolean(
          auth &&
          typeof auth.verifyServerSession === 'function' &&
          session &&
          session.refresh_token &&
          (
            (typeof auth.isSessionNearExpiry === 'function' && auth.isSessionNearExpiry(60)) ||
            (typeof auth.isAuthenticated === 'function' && !auth.isAuthenticated())
          )
        );
        if (needsRefresh) {
          await auth.verifyServerSession();
          session = auth.getSession();
        }

        const isAuthValid = auth && typeof auth.isAuthenticated === 'function'
          ? auth.isAuthenticated()
          : Boolean(session && session.access_token && session.user && session.user.id);

        if (!isAuthValid || !session || !session.access_token || !session.user || !session.user.id) {
          removeRealtimeChannel();
          state.client = null;
          lastSyncedAccessToken = '';
          state.userId = null;
          setStatus('error', 'Authentication required');
          initPromise = null;
          return false;
        }

        if (typeof auth.ensureUserCacheIsolation === 'function') {
          auth.ensureUserCacheIsolation();
        }
        state.userId = session.user.id;
        migrateLegacyProjectsCache();

        setStatus('connecting', 'Connecting to Supabase...');
        state.url = '';
        state.key = '';
        let configErrorMessage = '';

        try {
          const res = await fetch('/api/config');
          let cfg = null;
          try {
            cfg = await res.json();
          } catch (_) {
            cfg = null;
          }
          if (res.ok && cfg && cfg.configured && cfg.supabaseUrl && cfg.supabaseAnonKey) {
            state.url = String(cfg.supabaseUrl).trim();
            state.key = String(cfg.supabaseAnonKey).trim();
          } else if (cfg && cfg.error) {
            configErrorMessage = String(cfg.error);
          }
        } catch (e) {
          configErrorMessage = 'Unable to reach studio authentication service. Refresh the page or check server configuration.';
        }

        if (!state.url || !state.key) {
          removeRealtimeChannel();
          state.client = null;
          setStatus('error', configErrorMessage || 'Supabase runtime environment variables are not configured.');
          initPromise = null;
          return false;
        }

        if (typeof window.supabase === 'undefined') {
          state.client = null;
          setStatus('offline', 'Supabase JS library not loaded');
          initPromise = null;
          return false;
        }

        try {
          removeRealtimeChannel();
          const client = window.supabase.createClient(state.url, state.key, {
            auth: { persistSession: false, autoRefreshToken: false }
          });

          const { error: sessionErr } = await client.auth.setSession({
            access_token: session.access_token,
            refresh_token: session.refresh_token || ''
          });
          if (sessionErr) throw sessionErr;

          if (client.realtime && typeof client.realtime.setAuth === 'function') {
            client.realtime.setAuth(session.access_token);
          }

          await verifyCloudSchema(client);

          state.client = client;
          lastSyncedAccessToken = session.access_token;
          const latestSession = auth && typeof auth.getSession === 'function' ? auth.getSession() : null;
          if (latestSession && latestSession.access_token && latestSession.access_token !== session.access_token) {
            await syncSession(latestSession);
          }
          setStatus('connected', 'Cloud Database Active');
          setupRealtime();
          await refreshCloudStats();
          return true;
        } catch (err) {
          console.error('Failed to initialize Supabase client:', err);
          state.client = null;
          if (err && err.isSchemaMissing) {
            setStatus('error', 'Schema missing: run database/schema.sql');
          } else {
            setStatus('error', 'Cloud Connection Error: ' + (err?.message || 'Check network/credentials'));
          }
          initPromise = null;
          return false;
        }
      } finally {
        initInFlight = false;
      }
    })();

    return initPromise;
  }

  // Setup Realtime Live Sync across tabs/devices with per-tab revision/value echo checks
  function setupRealtime() {
    if (!state.client) return;
    try {
      removeRealtimeChannel();

      state.realtimeSubscription = state.client
        .channel('luminosity-live-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => {
          const eventType = payload && payload.eventType ? payload.eventType : '';

          if (eventType === 'DELETE') {
            const oldUserId = payload.old && payload.old.user_id ? String(payload.old.user_id) : '';
            if (oldUserId && state.userId && oldUserId !== state.userId) return;
            const delId = payload.old && payload.old.id ? String(payload.old.id) : '';
            if (delId && localProjectDeletes.has(delId)) {
              localProjectDeletes.delete(delId);
              return;
            }
            if (delId) {
              const cached = readLocalProjectsCache().filter(p => p && p.id !== delId);
              writeLocalProjectsCache(cached);
              state.cloudProjectsCount = cached.length;
            }
            window.dispatchEvent(new CustomEvent('studio:remote-project-change', {
              detail: { eventType: 'DELETE', id: delId, project: null, tabClientId: TAB_CLIENT_ID, payload }
            }));
            return;
          }

          const row = payload && payload.new;
          if (row && row.user_id && state.userId && String(row.user_id) !== state.userId) {
            return;
          }
          if (row && row.id) {
            const rowId = String(row.id);
            const trackedUpdatedAt = localProjectWrites.get(rowId);
            if (trackedUpdatedAt !== undefined && Number(row.updated_at) === Number(trackedUpdatedAt)) {
              localProjectWrites.delete(rowId);
              return;
            }

            const mapped = mapDbToProject(row);
            const cached = readLocalProjectsCache();
            const idx = cached.findIndex(p => p && p.id === mapped.id);
            if (idx >= 0) {
              cached[idx] = mapped;
            } else {
              cached.unshift(mapped);
            }
            writeLocalProjectsCache(cached);
            state.cloudProjectsCount = cached.length;

            window.dispatchEvent(new CustomEvent('studio:remote-project-change', {
              detail: { eventType, id: mapped.id, project: mapped, tabClientId: TAB_CLIENT_ID, payload }
            }));
            return;
          }

          window.dispatchEvent(new CustomEvent('studio:remote-project-change', {
            detail: { eventType, id: null, project: null, tabClientId: TAB_CLIENT_ID, payload }
          }));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, (payload) => {
          const eventType = payload && payload.eventType ? payload.eventType : '';

          if (eventType === 'DELETE') {
            const oldUserId = payload.old && payload.old.user_id ? String(payload.old.user_id) : '';
            if (oldUserId && state.userId && oldUserId !== state.userId) return;
            const delId = payload.old && payload.old.id ? String(payload.old.id) : '';
            if (delId && localClientDeletes.has(delId)) {
              localClientDeletes.delete(delId);
              return;
            }
            if (delId) {
              const cached = readLocalClientsCache().filter(c => c && c.id !== delId);
              writeLocalClientsCache(cached);
              state.cloudClientsCount = cached.length;
            }
            window.dispatchEvent(new CustomEvent('studio:remote-client-change', {
              detail: { eventType: 'DELETE', id: delId, client: null, tabClientId: TAB_CLIENT_ID, payload }
            }));
            return;
          }

          const row = payload && payload.new;
          if (row && row.user_id && state.userId && String(row.user_id) !== state.userId) {
            return;
          }
          if (row && row.id) {
            const rowId = String(row.id);
            const trackedUpdatedAt = localClientWrites.get(rowId);
            if (trackedUpdatedAt !== undefined && Number(row.updated_at) === Number(trackedUpdatedAt)) {
              localClientWrites.delete(rowId);
              return;
            }

            const mapped = mapDbToClient(row);
            const cached = readLocalClientsCache();
            const idx = cached.findIndex(c => c && c.id === mapped.id);
            if (idx >= 0) {
              cached[idx] = mapped;
            } else {
              cached.unshift(mapped);
            }
            writeLocalClientsCache(cached);
            state.cloudClientsCount = cached.length;

            window.dispatchEvent(new CustomEvent('studio:remote-client-change', {
              detail: { eventType, id: mapped.id, client: mapped, tabClientId: TAB_CLIENT_ID, payload }
            }));
            return;
          }

          window.dispatchEvent(new CustomEvent('studio:remote-client-change', {
            detail: { eventType, id: null, client: null, tabClientId: TAB_CLIENT_ID, payload }
          }));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_kv' }, (payload) => {
          const eventType = payload && payload.eventType ? payload.eventType : '';

          if (eventType === 'DELETE') {
            const oldUserId = payload.old && payload.old.user_id ? String(payload.old.user_id) : '';
            if (oldUserId && state.userId && oldUserId !== state.userId) return;
            const delKey = payload.old && payload.old.key ? String(payload.old.key) : '';
            if (delKey && localKvDeletes.has(delKey)) {
              localKvDeletes.delete(delKey);
              return;
            }
            if (delKey) {
              safeLSRemove(userKey(STORAGE_PREFIX + delKey));
            }
            window.dispatchEvent(new CustomEvent('studio:remote-kv-change', {
              detail: { eventType: 'DELETE', key: delKey, value: null, tabClientId: TAB_CLIENT_ID, payload }
            }));
            return;
          }

          const row = payload && payload.new;
          if (row && row.user_id && state.userId && String(row.user_id) !== state.userId) {
            return;
          }
          if (row && row.key) {
            const rowKey = String(row.key);
            const rowVal = row.value !== undefined && row.value !== null ? String(row.value) : '';
            const trackedVal = localKvWrites.get(rowKey);
            if (trackedVal !== undefined && rowVal === trackedVal) {
              localKvWrites.delete(rowKey);
              return;
            }
            if (row.value !== undefined && row.value !== null) {
              safeLSSet(userKey(STORAGE_PREFIX + rowKey), rowVal);
            }
            window.dispatchEvent(new CustomEvent('studio:remote-kv-change', {
              detail: { eventType, key: rowKey, value: rowVal, tabClientId: TAB_CLIENT_ID, payload }
            }));
            return;
          }

          window.dispatchEvent(new CustomEvent('studio:remote-kv-change', {
            detail: { eventType, key: null, value: null, tabClientId: TAB_CLIENT_ID, payload }
          }));
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime subscription warning:', e);
    }
  }

  // Refresh Cloud Row Counts
  async function refreshCloudStats() {
    if (!state.client) return { projectsCount: 0, invoicesCount: 0, error: null };
    try {
      const [{ count: prjCount, error: pErr }, { count: invCount, error: iErr }] = await Promise.all([
        state.client.from('projects').select('*', { count: 'exact', head: true }),
        state.client.from('invoices').select('*', { count: 'exact', head: true })
      ]);

      if (pErr || iErr) {
        const msg = (pErr && pErr.message) || (iErr && iErr.message) || 'Failed to read cloud stats';
        return {
          projectsCount: (!pErr && typeof prjCount === 'number') ? prjCount : state.cloudProjectsCount,
          invoicesCount: (!iErr && typeof invCount === 'number') ? invCount : state.cloudInvoicesCount,
          error: msg
        };
      }

      state.cloudProjectsCount = typeof prjCount === 'number' ? prjCount : 0;
      state.cloudInvoicesCount = typeof invCount === 'number' ? invCount : 0;

      return {
        projectsCount: state.cloudProjectsCount,
        invoicesCount: state.cloudInvoicesCount,
        error: null
      };
    } catch (e) {
      return {
        projectsCount: state.cloudProjectsCount,
        invoicesCount: state.cloudInvoicesCount,
        error: e?.message || 'Failed to read cloud stats'
      };
    }
  }

  // =========================================================================
  // PROJECTS REPOSITORY
  // =========================================================================
  function toDbTimestamp(val) {
    const n = Math.round(Number(val));
    return Number.isFinite(n) && n > 0 ? n : Date.now();
  }

  function ensureProjectId(p) {
    if (p && typeof p.id === 'string' && p.id.trim()) return p.id.trim();
    return 'prj_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function mapDbToProject(row) {
    return {
      id: row.id,
      clientId: row.client_id || '',
      title: row.title || '',
      startDate: row.start_date || '',
      endDate: row.end_date || '',
      deliverables: row.deliverables || '',
      payment: Number(row.payment) || 0,
      expenses: Number(row.expenses) || 0,
      expenseItems: Array.isArray(row.expense_items) ? row.expense_items : [],
      status: row.status || 'pending',
      paymentRecords: Array.isArray(row.payment_records) ? row.payment_records : [],
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now()
    };
  }

  function mapProjectToDb(p) {
    const id = ensureProjectId(p);
    if (p && !p.id) p.id = id;
    const row = {
      id: id,
      client_id: (p && p.clientId) ? String(p.clientId) : '',
      title: String((p && p.title) || ''),
      start_date: String((p && p.startDate) || ''),
      end_date: String((p && p.endDate) || ''),
      deliverables: String((p && p.deliverables) || ''),
      payment: Number(p && p.payment) || 0,
      expenses: Number(p && p.expenses) || 0,
      expense_items: Array.isArray(p && p.expenseItems) ? p.expenseItems : [],
      status: String((p && p.status) || 'pending'),
      payment_records: Array.isArray(p && p.paymentRecords) ? p.paymentRecords : [],
      created_at: toDbTimestamp(p && p.createdAt),
      updated_at: toDbTimestamp(p && p.updatedAt)
    };
    if (state.userId) {
      row.user_id = state.userId;
    }
    return row;
  }

  function writeLocalProjectsCache(projectsList) {
    try {
      const json = JSON.stringify(projectsList);
      safeLSSet(userKey(STORAGE_PROJECTS_KEY), json);
    } catch (e) {
      console.warn('Local storage write error:', e);
    }
  }

  function readLocalProjectsCache() {
    try {
      migrateLegacyProjectsCache();
      const saved = safeLSGet(userKey(STORAGE_PROJECTS_KEY));
      if (!saved) return [];
      const list = JSON.parse(saved);
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  async function clearAllProjectsInternal() {
    const existing = readLocalProjectsCache();
    const priorPendingDeletes = readPendingDeletes();
    const deletedIds = Array.from(new Set(
      priorPendingDeletes.concat(
        existing.map(p => (p && typeof p.id === 'string' ? p.id.trim() : '')).filter(Boolean)
      )
    ));

    writeLocalProjectsCache([]);
    safeLSSet(userKey(LS_CLEAR_PENDING_KEY), '1');
    deletedIds.forEach(id => recordLocalProjectDelete(id));

    if (isCloudDisabled()) {
      clearPendingDeletes();
      safeLSRemove(userKey(LS_CLEAR_PENDING_KEY));
      safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
      return true;
    }

    if (!state.client) {
      writePendingDeletes(deletedIds);
      safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
      return false;
    }

    try {
      setStatus('syncing', 'Clearing cloud projects...');

      let { error } = await state.client.rpc('clear_all_projects');
      if (error && isMissingRpcError(error)) {
        const res = await state.client.from('projects').delete().eq('user_id', state.userId);
        error = res.error;
      }
      if (error) throw error;

      clearPendingDeletes();
      safeLSRemove(userKey(LS_CLEAR_PENDING_KEY));
      safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
      state.cloudProjectsCount = 0;
      setStatus('connected', 'Cloud Database Active');
      return true;
    } catch (err) {
      console.error('Supabase clearAllProjects error:', err);
      writePendingDeletes(deletedIds);
      safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function saveProjectsInternal(projectsList) {
    if (!Array.isArray(projectsList)) return false;

    if (projectsList.length === 0) {
      return await clearAllProjectsInternal();
    }

    const dbRows = projectsList.map(mapProjectToDb);
    writeLocalProjectsCache(projectsList);
    removePendingDeletesForList(projectsList);
    safeLSRemove(userKey(LS_CLEAR_PENDING_KEY));

    if (isCloudDisabled()) {
      safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
      return true;
    }

    if (!state.client) {
      safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
      return false;
    }

    try {
      setStatus('syncing', 'Syncing to cloud...');
      dbRows.forEach(row => recordLocalProjectWrite(row.id, row.updated_at));

      const { error } = await state.client.from('projects').upsert(dbRows, { onConflict: 'user_id,id' });
      if (error) throw error;

      safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
      state.cloudProjectsCount = projectsList.length;
      setStatus('connected', 'Cloud Database Active');
      return true;
    } catch (err) {
      console.error('Supabase project upsert error:', err);
      safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function loadProjects(options) {
    const throwOnError = Boolean(options && options.throwOnError);
    await ensureReady();

    if (throwOnError && !state.client) {
      throw new Error(state.statusMessage || 'Supabase is not connected.');
    }

    return await runTrackedSync(async () => {
      if (state.client) {
        const flushedDeleteIds = new Set();
        let clearedThisSync = false;

        // 1. Flush pending clear-all intent if recorded while offline
        if (safeLSGet(userKey(LS_CLEAR_PENDING_KEY)) === '1') {
          const cachedBeforeClear = readLocalProjectsCache();
          const pendingBeforeClear = readPendingDeletes();
          const clearOk = await clearAllProjectsInternal();
          if (clearOk) {
            clearedThisSync = true;
            cachedBeforeClear.forEach(p => { if (p && p.id) flushedDeleteIds.add(p.id); });
            pendingBeforeClear.forEach(id => flushedDeleteIds.add(id));
          }
        }

        // 2. Flush pending delete tombstones BEFORE pulling remote rows
        const pendingDeletes = readPendingDeletes();
        if (pendingDeletes.length > 0) {
          try {
            pendingDeletes.forEach(id => recordLocalProjectDelete(id));
            const { error: delErr } = await state.client.from('projects').delete().eq('user_id', state.userId).in('id', pendingDeletes);
            if (!delErr) {
              pendingDeletes.forEach(id => flushedDeleteIds.add(id));
              clearPendingDeletes();
            } else {
              console.warn('Failed to flush pending project deletes:', delErr.message);
            }
          } catch (delEx) {
            console.warn('Exception flushing pending project deletes:', delEx);
          }
        }

        // 3. Push unsynced local mutations (never invoke clearAllProjects just because local cache is empty)
        const pendingLocalIds = new Set();
        if (safeLSGet(userKey(LS_PROJECTS_DIRTY_KEY)) === '1') {
          const stillDeleted = new Set(readPendingDeletes());
          const pendingLocal = readLocalProjectsCache().filter(p => p && p.id && !stillDeleted.has(p.id));
          if (pendingLocal.length > 0) {
            pendingLocal.forEach(p => {
              pendingLocalIds.add(p.id);
              flushedDeleteIds.delete(p.id);
            });
            await saveProjectsInternal(pendingLocal);
          } else {
            safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
          }
        }

        // 4. Pull canonical cloud state
        try {
          const { data, error } = await state.client
            .from('projects')
            .select('*')
            .eq('user_id', state.userId)
            .order('created_at', { ascending: false });

          if (error) {
            console.warn('Failed to load from Supabase:', error.message);
            setStatus('error', 'Cloud fetch failed: ' + error.message);
            if (throwOnError) throw new Error(error.message || 'Failed to load from Supabase');
          } else if (Array.isArray(data)) {
            const activeTombstones = new Set(readPendingDeletes());
            const mapped = clearedThisSync
              ? []
              : data
                  .map(mapDbToProject)
                  .filter(p => !activeTombstones.has(p.id) && (!flushedDeleteIds.has(p.id) || pendingLocalIds.has(p.id)));

            writeLocalProjectsCache(mapped);
            if (activeTombstones.size === 0 && safeLSGet(userKey(LS_CLEAR_PENDING_KEY)) !== '1') {
              safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
            }
            state.cloudProjectsCount = mapped.length;
            setStatus('connected', 'Cloud Database Active');
            return mapped;
          }
        } catch (e) {
          if (throwOnError) throw e;
          console.warn('Failed to load from Supabase, falling back to local storage:', e);
        }
      }

      const fallbackTombstones = new Set(readPendingDeletes());
      return readLocalProjectsCache().filter(p => p && !fallbackTombstones.has(p.id));
    });
  }

  async function clearAllProjects() {
    await ensureReady();
    return await runTrackedSync(async () => await clearAllProjectsInternal());
  }

  async function saveProject(project, allProjectsList) {
    if (!project || typeof project !== 'object') return false;

    const id = ensureProjectId(project);
    if (!project.id) project.id = id;

    let cachedList;
    if (Array.isArray(allProjectsList)) {
      cachedList = allProjectsList.slice();
      if (!cachedList.some(p => p && p.id === id)) {
        cachedList.unshift(project);
      }
    } else {
      cachedList = readLocalProjectsCache();
      const idx = cachedList.findIndex(p => p && p.id === id);
      if (idx >= 0) cachedList[idx] = project;
      else cachedList.unshift(project);
    }

    const row = mapProjectToDb(project);
    writeLocalProjectsCache(cachedList);
    removePendingDelete(id);
    safeLSRemove(userKey(LS_CLEAR_PENDING_KEY));

    await ensureReady();

    if (isCloudDisabled()) {
      safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
      return true;
    }

    if (!state.client) {
      safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
      return false;
    }

    return await runTrackedSync(async () => {
      const wasDirtyBefore = safeLSGet(userKey(LS_PROJECTS_DIRTY_KEY)) === '1';
      try {
        setStatus('syncing', 'Syncing project...');
        recordLocalProjectWrite(row.id, row.updated_at);

        const { error } = await state.client.from('projects').upsert(row, { onConflict: 'user_id,id' });
        if (error) throw error;

        if (!wasDirtyBefore && readPendingDeletes().length === 0 && safeLSGet(userKey(LS_CLEAR_PENDING_KEY)) !== '1') {
          safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
        }
        state.cloudProjectsCount = cachedList.length;
        setStatus('connected', 'Cloud Database Active');
        return true;
      } catch (err) {
        console.error('Supabase saveProject error:', err);
        safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
        setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
        return false;
      }
    });
  }

  async function saveProjects(projectsList) {
    if (!Array.isArray(projectsList)) return false;

    if (projectsList.length === 0) {
      return await clearAllProjects();
    }

    await ensureReady();
    return await runTrackedSync(async () => await saveProjectsInternal(projectsList));
  }

  async function replaceAllProjects(projectsList) {
    if (!Array.isArray(projectsList)) return false;
    if (projectsList.length === 0) {
      return await clearAllProjects();
    }

    await ensureReady();

    return await runTrackedSync(async () => {
      const dbRows = projectsList.map(mapProjectToDb);
      const keepIds = new Set(dbRows.map(r => r.id));
      const removedIds = Array.from(new Set(
        readLocalProjectsCache()
          .map(p => (p && typeof p.id === 'string' ? p.id.trim() : ''))
          .concat(readPendingDeletes())
          .filter(id => id && !keepIds.has(id))
      ));
      writeLocalProjectsCache(projectsList);
      clearPendingDeletes();
      safeLSRemove(userKey(LS_CLEAR_PENDING_KEY));

      if (isCloudDisabled()) {
        safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
        return true;
      }

      if (!state.client) {
        safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
        return false;
      }

      try {
        setStatus('syncing', 'Replacing cloud projects...');
        dbRows.forEach(row => recordLocalProjectWrite(row.id, row.updated_at));
        removedIds.forEach(id => recordLocalProjectDelete(id));

        const { error: rpcErr } = await state.client.rpc('replace_all_projects', { p_projects: dbRows });
        if (rpcErr) {
          if (!isMissingRpcError(rpcErr)) throw rpcErr;

          const { data: existing, error: listErr } = await state.client.from('projects').select('id').eq('user_id', state.userId);
          if (listErr) throw listErr;

          const staleIds = (existing || []).map(r => r.id).filter(id => !keepIds.has(id));

          if (staleIds.length > 0) {
            staleIds.forEach(id => recordLocalProjectDelete(id));
            const { error: delErr } = await state.client.from('projects').delete().eq('user_id', state.userId).in('id', staleIds);
            if (delErr) throw delErr;
          }

          const { error: upErr } = await state.client.from('projects').upsert(dbRows, { onConflict: 'user_id,id' });
          if (upErr) throw upErr;
        }

        safeLSRemove(userKey(LS_PROJECTS_DIRTY_KEY));
        state.cloudProjectsCount = projectsList.length;
        setStatus('connected', 'Cloud Database Active');
        return true;
      } catch (err) {
        console.error('Supabase replaceAllProjects error:', err);
        safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
        setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
        return false;
      }
    });
  }

  async function deleteProject(id) {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return false;

    try {
      const list = readLocalProjectsCache().filter(p => p && p.id !== cleanId);
      writeLocalProjectsCache(list);
    } catch (e) {}

    addPendingDelete(cleanId);

    await ensureReady();

    if (isCloudDisabled()) {
      removePendingDelete(cleanId);
      return true;
    }

    if (!state.client) {
      safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
      return false;
    }

    return await runTrackedSync(async () => {
      try {
        setStatus('syncing', 'Deleting project...');
        recordLocalProjectDelete(cleanId);
        const { error } = await state.client.from('projects').delete().eq('user_id', state.userId).eq('id', cleanId);
        if (error) throw error;

        removePendingDelete(cleanId);
        await refreshCloudStats();
        setStatus('connected', 'Cloud Database Active');
        return true;
      } catch (err) {
        console.error('Supabase project delete error:', err);
        addPendingDelete(cleanId);
        safeLSSet(userKey(LS_PROJECTS_DIRTY_KEY), '1');
        setStatus('error', 'Cloud delete failed: ' + (err.message || 'Error'));
        return false;
      }
    });
  }

  // =========================================================================
  // CLIENTS REPOSITORY
  // =========================================================================
  function ensureClientId(c) {
    if (c && typeof c.id === 'string' && c.id.trim()) return c.id.trim();
    return 'cli_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function mapDbToClient(row) {
    return {
      id: row.id,
      name: row.name || '',
      company: row.company || '',
      email: row.email || '',
      phone: row.phone || '',
      notes: row.notes || '',
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now()
    };
  }

  function mapClientToDb(c) {
    const id = ensureClientId(c);
    if (c && !c.id) c.id = id;
    const row = {
      id: id,
      name: String((c && c.name) || ''),
      company: String((c && c.company) || ''),
      email: String((c && c.email) || ''),
      phone: String((c && c.phone) || ''),
      notes: String((c && c.notes) || ''),
      created_at: toDbTimestamp(c && c.createdAt),
      updated_at: toDbTimestamp(c && c.updatedAt)
    };
    if (state.userId) {
      row.user_id = state.userId;
    }
    return row;
  }

  function writeLocalClientsCache(clientsList) {
    try {
      const json = JSON.stringify(clientsList);
      safeLSSet(userKey(STORAGE_CLIENTS_KEY), json);
    } catch (e) {
      console.warn('Local storage client write error:', e);
    }
  }

  function readLocalClientsCache() {
    try {
      const saved = safeLSGet(userKey(STORAGE_CLIENTS_KEY));
      if (!saved) return [];
      const list = JSON.parse(saved);
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  async function clearAllClientsInternal() {
    const existing = readLocalClientsCache();
    const priorPendingDeletes = readPendingClientDeletes();
    const deletedIds = Array.from(new Set(
      priorPendingDeletes.concat(
        existing.map(c => (c && typeof c.id === 'string' ? c.id.trim() : '')).filter(Boolean)
      )
    ));

    writeLocalClientsCache([]);
    safeLSSet(userKey(LS_CLIENTS_CLEAR_PENDING_KEY), '1');
    deletedIds.forEach(id => recordLocalClientDelete(id));

    if (isCloudDisabled()) {
      clearPendingClientDeletes();
      safeLSRemove(userKey(LS_CLIENTS_CLEAR_PENDING_KEY));
      safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
      return true;
    }

    if (!state.client) {
      writePendingClientDeletes(deletedIds);
      safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
      return false;
    }

    try {
      setStatus('syncing', 'Clearing cloud clients...');

      let { error } = await state.client.rpc('clear_all_clients');
      if (error && isMissingRpcError(error)) {
        const res = await state.client.from('clients').delete().eq('user_id', state.userId);
        error = res.error;
      }
      if (error) throw error;

      clearPendingClientDeletes();
      safeLSRemove(userKey(LS_CLIENTS_CLEAR_PENDING_KEY));
      safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
      state.cloudClientsCount = 0;
      setStatus('connected', 'Cloud Database Active');
      return true;
    } catch (err) {
      console.error('Supabase clearAllClients error:', err);
      writePendingClientDeletes(deletedIds);
      safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function saveClientsInternal(clientsList) {
    if (!Array.isArray(clientsList)) return false;

    if (clientsList.length === 0) {
      return await clearAllClientsInternal();
    }

    const dbRows = clientsList.map(mapClientToDb);
    writeLocalClientsCache(clientsList);
    removePendingClientDeletesForList(clientsList);
    safeLSRemove(userKey(LS_CLIENTS_CLEAR_PENDING_KEY));

    if (isCloudDisabled()) {
      safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
      return true;
    }

    if (!state.client) {
      safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
      return false;
    }

    try {
      setStatus('syncing', 'Syncing clients to cloud...');
      dbRows.forEach(row => recordLocalClientWrite(row.id, row.updated_at));

      const { error } = await state.client.from('clients').upsert(dbRows, { onConflict: 'user_id,id' });
      if (error) throw error;

      safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
      state.cloudClientsCount = clientsList.length;
      setStatus('connected', 'Cloud Database Active');
      return true;
    } catch (err) {
      console.error('Supabase client upsert error:', err);
      safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function loadClients(options) {
    const throwOnError = Boolean(options && options.throwOnError);
    await ensureReady();

    if (throwOnError && !state.client) {
      throw new Error(state.statusMessage || 'Supabase is not connected.');
    }

    return await runTrackedSync(async () => {
      if (state.client) {
        const flushedDeleteIds = new Set();
        let clearedThisSync = false;

        // 1. Flush pending clear-all intent if recorded while offline
        if (safeLSGet(userKey(LS_CLIENTS_CLEAR_PENDING_KEY)) === '1') {
          const cachedBeforeClear = readLocalClientsCache();
          const pendingBeforeClear = readPendingClientDeletes();
          const clearOk = await clearAllClientsInternal();
          if (clearOk) {
            clearedThisSync = true;
            cachedBeforeClear.forEach(c => { if (c && c.id) flushedDeleteIds.add(c.id); });
            pendingBeforeClear.forEach(id => flushedDeleteIds.add(id));
          }
        }

        // 2. Flush pending delete tombstones BEFORE pulling remote rows
        const pendingDeletes = readPendingClientDeletes();
        if (pendingDeletes.length > 0) {
          try {
            pendingDeletes.forEach(id => recordLocalClientDelete(id));
            const { error: delErr } = await state.client.from('clients').delete().eq('user_id', state.userId).in('id', pendingDeletes);
            if (!delErr) {
              pendingDeletes.forEach(id => flushedDeleteIds.add(id));
              clearPendingClientDeletes();
            } else {
              console.warn('Failed to flush pending client deletes:', delErr.message);
            }
          } catch (delEx) {
            console.warn('Exception flushing pending client deletes:', delEx);
          }
        }

        // 3. Push unsynced local mutations (never invoke clearAllClients just because local cache is empty)
        const pendingLocalIds = new Set();
        if (safeLSGet(userKey(LS_CLIENTS_DIRTY_KEY)) === '1') {
          const stillDeleted = new Set(readPendingClientDeletes());
          const pendingLocal = readLocalClientsCache().filter(c => c && c.id && !stillDeleted.has(c.id));
          if (pendingLocal.length > 0) {
            pendingLocal.forEach(c => {
              pendingLocalIds.add(c.id);
              flushedDeleteIds.delete(c.id);
            });
            await saveClientsInternal(pendingLocal);
          } else {
            safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
          }
        }

        // 4. Pull canonical cloud state
        try {
          const { data, error } = await state.client
            .from('clients')
            .select('*')
            .eq('user_id', state.userId)
            .order('name', { ascending: true });

          if (error) {
            console.warn('Failed to load clients from Supabase:', error.message);
            setStatus('error', 'Cloud fetch failed: ' + error.message);
            if (throwOnError) throw new Error(error.message || 'Failed to load clients from Supabase');
          } else if (Array.isArray(data)) {
            const activeTombstones = new Set(readPendingClientDeletes());
            const mapped = clearedThisSync
              ? []
              : data
                  .map(mapDbToClient)
                  .filter(c => !activeTombstones.has(c.id) && (!flushedDeleteIds.has(c.id) || pendingLocalIds.has(c.id)));

            writeLocalClientsCache(mapped);
            if (activeTombstones.size === 0 && safeLSGet(userKey(LS_CLIENTS_CLEAR_PENDING_KEY)) !== '1') {
              safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
            }
            state.cloudClientsCount = mapped.length;
            setStatus('connected', 'Cloud Database Active');
            return mapped;
          }
        } catch (e) {
          if (throwOnError) throw e;
          console.warn('Failed to load clients from Supabase, falling back to local storage:', e);
        }
      }

      const fallbackTombstones = new Set(readPendingClientDeletes());
      return readLocalClientsCache().filter(c => c && !fallbackTombstones.has(c.id));
    });
  }

  async function clearAllClients() {
    await ensureReady();
    return await runTrackedSync(async () => await clearAllClientsInternal());
  }

  async function saveClient(client, allClientsList) {
    if (!client || typeof client !== 'object') return false;

    const id = ensureClientId(client);
    if (!client.id) client.id = id;

    let cachedList;
    if (Array.isArray(allClientsList)) {
      cachedList = allClientsList.slice();
      const idx = cachedList.findIndex(c => c && c.id === id);
      if (idx >= 0) cachedList[idx] = client;
      else cachedList.unshift(client);
    } else {
      cachedList = readLocalClientsCache();
      const idx = cachedList.findIndex(c => c && c.id === id);
      if (idx >= 0) cachedList[idx] = client;
      else cachedList.unshift(client);
    }

    const row = mapClientToDb(client);
    writeLocalClientsCache(cachedList);
    removePendingClientDelete(id);
    safeLSRemove(userKey(LS_CLIENTS_CLEAR_PENDING_KEY));

    await ensureReady();

    if (isCloudDisabled()) {
      safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
      return true;
    }

    if (!state.client) {
      safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
      return false;
    }

    return await runTrackedSync(async () => {
      const wasDirtyBefore = safeLSGet(userKey(LS_CLIENTS_DIRTY_KEY)) === '1';
      try {
        setStatus('syncing', 'Syncing client...');
        recordLocalClientWrite(row.id, row.updated_at);

        const { error } = await state.client.from('clients').upsert(row, { onConflict: 'user_id,id' });
        if (error) throw error;

        if (!wasDirtyBefore && readPendingClientDeletes().length === 0 && safeLSGet(userKey(LS_CLIENTS_CLEAR_PENDING_KEY)) !== '1') {
          safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
        }
        state.cloudClientsCount = cachedList.length;
        setStatus('connected', 'Cloud Database Active');
        return true;
      } catch (err) {
        console.error('Supabase saveClient error:', err);
        safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
        setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
        return false;
      }
    });
  }

  async function saveClients(clientsList) {
    if (!Array.isArray(clientsList)) return false;

    if (clientsList.length === 0) {
      return await clearAllClients();
    }

    await ensureReady();
    return await runTrackedSync(async () => await saveClientsInternal(clientsList));
  }

  async function replaceAllClients(clientsList) {
    if (!Array.isArray(clientsList)) return false;
    if (clientsList.length === 0) {
      return await clearAllClients();
    }

    await ensureReady();

    return await runTrackedSync(async () => {
      const dbRows = clientsList.map(mapClientToDb);
      const keepIds = new Set(dbRows.map(r => r.id));
      const removedIds = Array.from(new Set(
        readLocalClientsCache()
          .map(c => (c && typeof c.id === 'string' ? c.id.trim() : ''))
          .concat(readPendingClientDeletes())
          .filter(id => id && !keepIds.has(id))
      ));
      writeLocalClientsCache(clientsList);
      clearPendingClientDeletes();
      safeLSRemove(userKey(LS_CLIENTS_CLEAR_PENDING_KEY));

      if (isCloudDisabled()) {
        safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
        return true;
      }

      if (!state.client) {
        safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
        return false;
      }

      try {
        setStatus('syncing', 'Replacing cloud clients...');
        dbRows.forEach(row => recordLocalClientWrite(row.id, row.updated_at));
        removedIds.forEach(id => recordLocalClientDelete(id));

        const { error: rpcErr } = await state.client.rpc('replace_all_clients', { p_clients: dbRows });
        if (rpcErr) {
          if (!isMissingRpcError(rpcErr)) throw rpcErr;

          const { data: existing, error: listErr } = await state.client.from('clients').select('id').eq('user_id', state.userId);
          if (listErr) throw listErr;

          const staleIds = (existing || []).map(r => r.id).filter(id => !keepIds.has(id));

          if (staleIds.length > 0) {
            staleIds.forEach(id => recordLocalClientDelete(id));
            const { error: delErr } = await state.client.from('clients').delete().eq('user_id', state.userId).in('id', staleIds);
            if (delErr) throw delErr;
          }

          const { error: upErr } = await state.client.from('clients').upsert(dbRows, { onConflict: 'user_id,id' });
          if (upErr) throw upErr;
        }

        safeLSRemove(userKey(LS_CLIENTS_DIRTY_KEY));
        state.cloudClientsCount = clientsList.length;
        setStatus('connected', 'Cloud Database Active');
        return true;
      } catch (err) {
        console.error('Supabase replaceAllClients error:', err);
        safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
        setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
        return false;
      }
    });
  }

  async function deleteClient(id) {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId) return false;

    try {
      const list = readLocalClientsCache().filter(c => c && c.id !== cleanId);
      writeLocalClientsCache(list);
    } catch (e) {}

    addPendingClientDelete(cleanId);

    await ensureReady();

    if (isCloudDisabled()) {
      removePendingClientDelete(cleanId);
      return true;
    }

    if (!state.client) {
      safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
      return false;
    }

    return await runTrackedSync(async () => {
      try {
        setStatus('syncing', 'Deleting client...');
        recordLocalClientDelete(cleanId);
        const { error } = await state.client.from('clients').delete().eq('user_id', state.userId).eq('id', cleanId);
        if (error) throw error;

        removePendingClientDelete(cleanId);
        state.cloudClientsCount = readLocalClientsCache().length;
        setStatus('connected', 'Cloud Database Active');
        return true;
      } catch (err) {
        console.error('Supabase client delete error:', err);
        addPendingClientDelete(cleanId);
        safeLSSet(userKey(LS_CLIENTS_DIRTY_KEY), '1');
        setStatus('error', 'Cloud delete failed: ' + (err.message || 'Error'));
        return false;
      }
    });
  }

  // =========================================================================
  // KEY-VALUE & INVOICE REPOSITORY
  // =========================================================================
  function buildInvoiceRow(invoiceJson) {
    try {
      const inv = typeof invoiceJson === 'string' ? JSON.parse(invoiceJson) : invoiceJson;
      if (!inv || !inv.id) return null;

      const items = Array.isArray(inv.items) ? inv.items : [];
      const subtotal = items.reduce((sum, it) => sum + (Number(it && it.qty) || 0) * (Number(it && it.price) || 0), 0);
      const discount = Number(inv.discount) || 0;
      const advance = Number(inv.advance) || 0;

      const row = {
        id: String(inv.id),
        client_id: (inv && inv.clientId) ? String(inv.clientId) : '',
        date: String(inv.date || ''),
        bill_name: String(inv.billName || ''),
        bill_company: String(inv.billCompany || ''),
        bill_phone: String(inv.billPhone || ''),
        bill_email: String(inv.billEmail || ''),
        project: String(inv.project || ''),
        items: items,
        discount: discount,
        advance: advance,
        total: subtotal - discount - advance,
        saved_at: Date.now()
      };
      if (state.userId) {
        row.user_id = state.userId;
      }
      return row;
    } catch (e) {
      return null;
    }
  }

  async function syncInvoiceToTable(invoiceJson) {
    if (!state.client) return false;
    const row = buildInvoiceRow(invoiceJson);
    if (!row) return true;

    try {
      const { error } = await state.client.from('invoices').upsert(row, { onConflict: 'user_id,id' });
      if (error) throw error;
      return true;
    } catch (err) {
      console.warn('syncInvoiceToTable error:', err);
      setStatus('error', 'Invoice sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function storeGet(key) {
    await ensureReady();

    if (state.client) {
      try {
        const { data, error } = await state.client
          .from('studio_kv')
          .select('value')
          .eq('user_id', state.userId)
          .eq('key', key)
          .maybeSingle();

        if (error) {
          console.warn(`Supabase storeGet("${key}") error:`, error.message);
        } else if (data && data.value !== undefined && data.value !== null) {
          safeLSSet(userKey(STORAGE_PREFIX + key), data.value);
          return data.value;
        }
      } catch (e) {
        console.warn(`Supabase storeGet("${key}") exception:`, e);
      }
    }

    return safeLSGet(userKey(STORAGE_PREFIX + key));
  }

  async function storeSet(key, value) {
    if (!key || value === undefined || value === null) return false;
    await ensureReady();

    const valStr = typeof value === 'string' ? value : JSON.stringify(value);
    if (typeof valStr !== 'string') return false;

    safeLSSet(userKey(STORAGE_PREFIX + key), valStr);

    if (isCloudDisabled()) return true;
    if (!state.client) return false;

    try {
      recordLocalKvWrite(key, valStr);
      const isInvoiceRecord = key.startsWith('invoice:') && key !== 'invoice:draft';

      if (isInvoiceRecord) {
        const invoiceRow = buildInvoiceRow(valStr);
        const { error: rpcErr } = await state.client.rpc('upsert_invoice_kv', {
          p_key: key,
          p_value: valStr,
          p_invoice: invoiceRow
        });

        if (rpcErr) {
          if (!isMissingRpcError(rpcErr)) throw rpcErr;

          const { error: kvErr } = await state.client.from('studio_kv').upsert(
            {
              user_id: state.userId,
              key: key,
              value: valStr,
              updated_at: new Date().toISOString()
            },
            { onConflict: 'user_id,key' }
          );
          if (kvErr) throw kvErr;

          const invOk = await syncInvoiceToTable(valStr);
          if (!invOk) return false;
        }
      } else {
        const { error } = await state.client.from('studio_kv').upsert(
          {
            user_id: state.userId,
            key: key,
            value: valStr,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,key' }
        );
        if (error) throw error;
      }

      if (state.status !== 'connected') {
        setStatus('connected', 'Cloud Database Active');
      }
      return true;
    } catch (err) {
      console.error('Supabase storeSet error:', err);
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function storeDelete(key) {
    if (!key) return false;
    await ensureReady();
    safeLSRemove(userKey(STORAGE_PREFIX + key));

    if (isCloudDisabled()) return true;
    if (!state.client) return false;

    try {
      recordLocalKvDelete(key);
      const isInvoiceRecord = key.startsWith('invoice:') && key !== 'invoice:draft';
      const invId = isInvoiceRecord ? key.slice('invoice:'.length) : null;

      if (isInvoiceRecord) {
        const { error: rpcErr } = await state.client.rpc('delete_invoice_kv', {
          p_key: key,
          p_invoice_id: invId
        });

        if (rpcErr) {
          if (!isMissingRpcError(rpcErr)) throw rpcErr;

          const { error: kvErr } = await state.client.from('studio_kv').delete().eq('user_id', state.userId).eq('key', key);
          if (kvErr) throw kvErr;

          const { error: invErr } = await state.client.from('invoices').delete().eq('user_id', state.userId).eq('id', invId);
          if (invErr) throw invErr;
        }
      } else {
        const { error: kvErr } = await state.client.from('studio_kv').delete().eq('user_id', state.userId).eq('key', key);
        if (kvErr) throw kvErr;
      }
      return true;
    } catch (err) {
      console.error('Supabase storeDelete error:', err);
      setStatus('error', 'Cloud delete failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function nextInvoiceSeq(seqKey) {
    if (!seqKey) return 1;
    await ensureReady();

    if (!isCloudDisabled() && state.client) {
      try {
        const { data, error } = await state.client.rpc('next_invoice_seq', { p_seq_key: seqKey });
        if (!error) {
          const seqNum = Number(data);
          if (Number.isFinite(seqNum) && seqNum > 0) {
            const valStr = String(Math.floor(seqNum));
            recordLocalKvWrite(seqKey, valStr);
            safeLSSet(userKey(STORAGE_PREFIX + seqKey), valStr);
            return Math.floor(seqNum);
          }
        } else if (isMissingRpcError(error)) {
          const currentRaw = await storeGet(seqKey);
          const nextNum = (parseInt(currentRaw, 10) || 0) + 1;
          await storeSet(seqKey, String(nextNum));
          return nextNum;
        } else {
          console.warn('Supabase nextInvoiceSeq warning:', error.message || error);
        }
      } catch (e) {
        console.warn('nextInvoiceSeq exception, falling back locally:', e);
      }
    }

    const localRaw = safeLSGet(userKey(STORAGE_PREFIX + seqKey));
    const nextLocal = (parseInt(localRaw, 10) || 0) + 1;
    safeLSSet(userKey(STORAGE_PREFIX + seqKey), String(nextLocal));
    return nextLocal;
  }

  async function listAllKeys() {
    await ensureReady();
    const keysSet = new Set();

    const prefix = userKey(STORAGE_PREFIX);
    if (prefix) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) {
            keysSet.add(k.slice(prefix.length));
          }
        }
      } catch (e) {}
    }

    if (state.client) {
      try {
        const { data, error } = await state.client.from('studio_kv').select('key').eq('user_id', state.userId);
        if (error) {
          console.warn('Supabase listAllKeys error:', error.message);
        } else if (Array.isArray(data)) {
          data.forEach(r => { if (r && r.key) keysSet.add(r.key); });
        }
      } catch (e) {}
    }

    return Array.from(keysSet);
  }

  async function replaceInvoiceKV(invMap, replaceExisting) {
    if (!invMap || typeof invMap !== 'object') return { count: 0, cloudSynced: true };
    await ensureReady();

    return await runTrackedSync(async () => {
      // Update localStorage
      const prefix = userKey(STORAGE_PREFIX);
      if (replaceExisting && prefix) {
        try {
          const existingKeys = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(prefix)) {
              const relKey = k.slice(prefix.length);
              if (!k.includes('diagnostic:') && !PROTECTED_KV_KEYS.has(relKey)) {
                existingKeys.push(k);
              }
            }
          }
          existingKeys.forEach(k => localStorage.removeItem(k));
        } catch (e) {}
      }

      const kvRows = [];
      const invoiceRows = [];
      const nowIso = new Date().toISOString();

      for (const rawKey of Object.keys(invMap)) {
        const relKey = rawKey.startsWith(STORAGE_PREFIX) ? rawKey.slice(STORAGE_PREFIX.length) : rawKey;
        if (!relKey || TRANSIENT_KV_KEYS.has(relKey) || PROTECTED_KV_KEYS.has(relKey) || relKey.startsWith('diagnostic:')) continue;

        const rawVal = invMap[rawKey];
        if (rawVal === undefined || rawVal === null) continue;
        const valStr = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
        if (typeof valStr !== 'string') continue;

        safeLSSet(userKey(STORAGE_PREFIX + relKey), valStr);
        kvRows.push({ user_id: state.userId, key: relKey, value: valStr, updated_at: nowIso });

        if (relKey.startsWith('invoice:') && relKey !== 'invoice:draft') {
          const invRow = buildInvoiceRow(valStr);
          if (invRow) invoiceRows.push(invRow);
        }
      }

      let invoiceCount = 0;
      try {
        const histRaw = safeLSGet(userKey(STORAGE_PREFIX + 'invoice-history'));
        if (histRaw) {
          const list = JSON.parse(histRaw);
          if (Array.isArray(list)) invoiceCount = list.length;
        }
      } catch (e) {}

      if (isCloudDisabled()) return { count: invoiceCount, cloudSynced: true };
      if (!state.client) return { count: invoiceCount, cloudSynced: false };

      try {
        setStatus('syncing', 'Syncing invoice database...');
        kvRows.forEach(r => recordLocalKvWrite(r.key, r.value));

        const { error: rpcErr } = await state.client.rpc('replace_invoice_kv', {
          p_kv_rows: kvRows,
          p_invoice_rows: invoiceRows,
          p_replace_existing: Boolean(replaceExisting)
        });

        if (rpcErr) {
          if (!isMissingRpcError(rpcErr)) throw rpcErr;

          if (replaceExisting) {
            const { error: delKvErr } = await state.client
              .from('studio_kv')
              .delete()
              .eq('user_id', state.userId)
              .neq('key', 'push:prefs')
              .neq('key', 'reminders:prefs');
            if (delKvErr) throw delKvErr;
            const { error: delInvErr } = await state.client.from('invoices').delete().eq('user_id', state.userId);
            if (delInvErr) throw delInvErr;
          }

          if (kvRows.length > 0) {
            const { error: kvErr } = await state.client.from('studio_kv').upsert(kvRows, { onConflict: 'user_id,key' });
            if (kvErr) throw kvErr;
          }

          if (invoiceRows.length > 0) {
            const { error: invErr } = await state.client.from('invoices').upsert(invoiceRows, { onConflict: 'user_id,id' });
            if (invErr) throw invErr;
          }
        }

        await refreshCloudStats();
        setStatus('connected', 'Cloud Database Active');
        return { count: invoiceCount, cloudSynced: true };
      } catch (err) {
        console.error('Supabase replaceInvoiceKV error:', err);
        setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
        return { count: invoiceCount, cloudSynced: false, error: err.message };
      }
    });
  }

  // Public API exported to window
  window.StudioDB = {
    state,
    init,
    ensureReady,
    syncSession,
    refreshCloudStats,
    loadProjects,
    saveProject,
    saveProjects,
    replaceAllProjects,
    clearAllProjects,
    deleteProject,
    loadClients,
    saveClient,
    saveClients,
    replaceAllClients,
    clearAllClients,
    deleteClient,
    storeGet,
    storeSet,
    storeDelete,
    listAllKeys,
    replaceInvoiceKV,
    nextInvoiceSeq,
    mapDbToProject,
    mapDbToClient,
    updateDOMStatusIndicators
  };

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('luminosity:session-updated', function (e) {
      const updatedSession = e && e.detail ? e.detail.session : null;
      if (updatedSession) {
        syncSession(updatedSession);
      }
    });
  }

  // Auto-run initialization when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(window);
