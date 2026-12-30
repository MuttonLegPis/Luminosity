/**
 * LUMINOSITY STUDIO SUITE — KEY-VALUE & INVOICE REPOSITORY
 *
 * Invoice KV store, sequence numbering, and cloud sync extracted verbatim from
 * core/db.js (DEBT-05, plan 11-05). Reads shared state from
 * window.StudioDBInternal and publishes its functions back onto it.
 */

(function (window) {
  'use strict';

  const N = window.StudioDBInternal;
  if (!N) return;

  const {
    STORAGE_PREFIX,
    TRANSIENT_KV_KEYS,
    PROTECTED_KV_KEYS,
    state,
    safeLSGet,
    safeLSSet,
    safeLSRemove,
    userKey,
    recordLocalKvWrite,
    recordLocalKvDelete,
    isCloudDisabled,
    isMissingRpcError,
    setStatus,
    runTrackedSync,
    ensureReady,
  } = N;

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

        await N.refreshCloudStats();
        setStatus('connected', 'Cloud Database Active');
        return { count: invoiceCount, cloudSynced: true };
      } catch (err) {
        console.error('Supabase replaceInvoiceKV error:', err);
        setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
        return { count: invoiceCount, cloudSynced: false, error: err.message };
      }
    });
  }

  Object.assign(N, {
    buildInvoiceRow,
    syncInvoiceToTable,
    storeGet,
    storeSet,
    storeDelete,
    nextInvoiceSeq,
    listAllKeys,
    replaceInvoiceKV,
  });
})(window);
