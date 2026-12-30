/**
 * LUMINOSITY STUDIO SUITE — PROJECTS REPOSITORY
 *
 * Project rows, cloud sync, tombstone-safe deletes, and the optimistic local
 * cache extracted verbatim from core/db.js (DEBT-05, plan 11-05). Reads shared
 * state from window.StudioDBInternal and publishes its functions back onto it.
 */

(function (window) {
  'use strict';

  const N = window.StudioDBInternal;
  if (!N) return;

  const {
    STORAGE_PROJECTS_KEY,
    LS_PROJECTS_DIRTY_KEY,
    LS_CLEAR_PENDING_KEY,
    state,
    safeLSGet,
    safeLSSet,
    safeLSRemove,
    userKey,
    recordLocalProjectWrite,
    recordLocalProjectDelete,
    migrateLegacyProjectsCache,
    readPendingDeletes,
    writePendingDeletes,
    addPendingDelete,
    removePendingDelete,
    removePendingDeletesForList,
    clearPendingDeletes,
    isCloudDisabled,
    isMissingRpcError,
    setStatus,
    runTrackedSync,
    ensureReady,
  } = N;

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

  function mapDbToProject(row, prior) {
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
      pendingDate: row.pending_date || (prior && prior.pendingDate) || '',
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
      pending_date: String((p && p.pendingDate) || ''),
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

  // shortcut: the retry covers projects tables that have not re-run schema.sql yet; drop it once every deployment has the pending_date column
  function isMissingPendingDateColumn(error) {
    if (!error) return false;
    const code = String(error.code || '');
    if (code !== 'PGRST204' && code !== '42703') return false;
    return String(error.message || '').includes('pending_date');
  }

  function stripPendingDate(row) {
    const copy = {};
    Object.keys(row).forEach(key => {
      if (key !== 'pending_date') copy[key] = row[key];
    });
    return copy;
  }

  async function upsertProjectRows(rows, options) {
    const { error } = await state.client.from('projects').upsert(rows, options);
    if (error && isMissingPendingDateColumn(error)) {
      const stripped = Array.isArray(rows) ? rows.map(stripPendingDate) : stripPendingDate(rows);
      return await state.client.from('projects').upsert(stripped, options);
    }
    return { error };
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

      const { error } = await upsertProjectRows(dbRows, { onConflict: 'user_id,id' });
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
            const priorById = new Map();
            readLocalProjectsCache().forEach(p => {
              if (p && p.id) priorById.set(p.id, p);
            });
            const mapped = clearedThisSync
              ? []
              : data
                  .map(row => mapDbToProject(row, priorById.get(row.id)))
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

        const { error } = await upsertProjectRows(row, { onConflict: 'user_id,id' });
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

          const { error: upErr } = await upsertProjectRows(dbRows, { onConflict: 'user_id,id' });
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
        await N.refreshCloudStats();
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

  Object.assign(N, {
    toDbTimestamp,
    ensureProjectId,
    mapDbToProject,
    mapProjectToDb,
    writeLocalProjectsCache,
    readLocalProjectsCache,
    clearAllProjectsInternal,
    saveProjectsInternal,
    loadProjects,
    clearAllProjects,
    saveProject,
    saveProjects,
    replaceAllProjects,
    deleteProject,
  });
})(window);
