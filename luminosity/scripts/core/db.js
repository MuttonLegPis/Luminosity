/**
 * LUMINOSITY STUDIO SUITE — SUPABASE & CLOUD SYNC LAYER
 *
 * Provides automated background persistence to Supabase (PostgreSQL)
 * with offline fallback, tombstone-safe delete reconciliation, transactional RPCs,
 * optimistic UI caching, and realtime multi-device sync.
 */

(function (window) {
  'use strict';

  const N = window.StudioDBInternal;
  if (!N) return;

  const {
    state,
    STORAGE_PREFIX,
    TAB_CLIENT_ID,
    localProjectWrites,
    localProjectDeletes,
    localClientWrites,
    localClientDeletes,
    localKvWrites,
    localKvDeletes,
    safeLSSet,
    safeLSRemove,
    userKey,
    migrateLegacyProjectsCache,
    isCloudDisabled,
    setStatus,
    removeRealtimeChannel,
    verifyCloudSchema,
    syncSession,
    ensureReady,
    updateDOMStatusIndicators,
    mapDbToProject,
    writeLocalProjectsCache,
    readLocalProjectsCache,
    mapDbToClient,
    writeLocalClientsCache,
    readLocalClientsCache,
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
  } = N;

  // ---- INITIALIZATION ----
  async function init() {
    if (N.initPromise) return N.initPromise;

    N.initInFlight = true;
    N.initPromise = (async () => {
      try {
        const auth = window.LuminosityAuth;
        let session = auth && typeof auth.getSession === 'function' ? auth.getSession() : null;

        if (isCloudDisabled()) {
          removeRealtimeChannel();
          state.client = null;
          N.lastSyncedAccessToken = '';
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
          N.initPromise = null;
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
          N.lastSyncedAccessToken = '';
          state.userId = null;
          setStatus('error', 'Authentication required');
          N.initPromise = null;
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
          N.initPromise = null;
          return false;
        }

        if (typeof window.supabase === 'undefined') {
          state.client = null;
          setStatus('offline', 'Supabase JS library not loaded');
          N.initPromise = null;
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
          N.lastSyncedAccessToken = session.access_token;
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
          N.initPromise = null;
          return false;
        }
      } finally {
        N.initInFlight = false;
      }
    })();

    return N.initPromise;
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

            const cached = readLocalProjectsCache();
            const prior = cached.find(p => p && p.id === rowId);
            const mapped = mapDbToProject(row, prior);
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

  N.init = init;
  N.refreshCloudStats = refreshCloudStats;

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
