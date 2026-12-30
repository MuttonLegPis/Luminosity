/**
 * LUMINOSITY STUDIO SUITE — CLIENTS REPOSITORY
 *
 * Client rows, cloud sync, tombstone-safe deletes, and the optimistic local
 * cache extracted verbatim from core/db.js (DEBT-05, plan 11-05). Reads shared
 * state from window.StudioDBInternal and publishes its functions back onto it.
 */

(function (window) {
  'use strict';

  const N = window.StudioDBInternal;
  if (!N) return;

  const {
    STORAGE_CLIENTS_KEY,
    LS_CLIENTS_DIRTY_KEY,
    LS_CLIENTS_CLEAR_PENDING_KEY,
    state,
    safeLSGet,
    safeLSSet,
    safeLSRemove,
    userKey,
    recordLocalClientWrite,
    recordLocalClientDelete,
    readPendingClientDeletes,
    writePendingClientDeletes,
    addPendingClientDelete,
    removePendingClientDelete,
    removePendingClientDeletesForList,
    clearPendingClientDeletes,
    isCloudDisabled,
    isMissingRpcError,
    setStatus,
    runTrackedSync,
    ensureReady,
    toDbTimestamp,
  } = N;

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

  Object.assign(N, {
    ensureClientId,
    mapDbToClient,
    mapClientToDb,
    writeLocalClientsCache,
    readLocalClientsCache,
    clearAllClientsInternal,
    saveClientsInternal,
    loadClients,
    clearAllClients,
    saveClient,
    saveClients,
    replaceAllClients,
    deleteClient,
  });
})(window);
