'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { SCHEMA_SQL, DB_JS } = require('../_paths.cjs');

const schemaSql = fs.readFileSync(SCHEMA_SQL, 'utf8');
const dbSource = fs.readFileSync(DB_JS, 'utf8');

function createStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    _dump() {
      return Object.fromEntries(map.entries());
    }
  };
}

function loadStudioDb({ userId = 'user-A', localSeed = {}, rpcImpl, dbTables } = {}) {
  const localStorage = createStorage(localSeed);
  const rpcCalls = [];
  const deleteCalls = [];
  const upsertCalls = [];

  const tables = dbTables || {
    studio_kv: [],
    invoices: [],
    projects: [],
    clients: []
  };

  function makeQuery(tableName) {
    const filters = [];
    let mode = 'select';
    let upsertPayload = null;

    const builder = {
      select() {
        mode = 'select';
        return builder;
      },
      delete() {
        mode = 'delete';
        return builder;
      },
      upsert(rows) {
        mode = 'upsert';
        upsertPayload = Array.isArray(rows) ? rows : [rows];
        return builder;
      },
      eq(col, val) {
        filters.push({ op: 'eq', col, val });
        return builder;
      },
      neq(col, val) {
        filters.push({ op: 'neq', col, val });
        return builder;
      },
      limit() {
        return builder;
      },
      then(resolve, reject) {
        try {
          if (mode === 'select') {
            const rows = (tables[tableName] || []).filter((row) =>
              filters.every((f) => (f.op === 'eq' ? row[f.col] === f.val : row[f.col] !== f.val))
            );
            return Promise.resolve({ data: rows, count: rows.length, error: null }).then(resolve, reject);
          }

          if (mode === 'delete') {
            deleteCalls.push({ table: tableName, filters: filters.slice() });
            const existing = tables[tableName] || [];
            tables[tableName] = existing.filter((row) => {
              const matches = filters.every((f) =>
                f.op === 'eq' ? row[f.col] === f.val : row[f.col] !== f.val
              );
              return !matches;
            });
            return Promise.resolve({ error: null }).then(resolve, reject);
          }

          if (mode === 'upsert') {
            upsertCalls.push({ table: tableName, rows: upsertPayload });
            const existing = tables[tableName] || [];
            for (const row of upsertPayload) {
              const keyField = tableName === 'studio_kv' ? 'key' : 'id';
              const idx = existing.findIndex(
                (r) => r.user_id === row.user_id && r[keyField] === row[keyField]
              );
              if (idx >= 0) existing[idx] = { ...existing[idx], ...row };
              else existing.push({ ...row });
            }
            tables[tableName] = existing;
            return Promise.resolve({ error: null }).then(resolve, reject);
          }

          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        } catch (err) {
          return Promise.reject(err).then(resolve, reject);
        }
      }
    };

    return builder;
  }

  const mockClient = {
    auth: {
      async setSession() {
        return { data: {}, error: null };
      }
    },
    from(tableName) {
      return makeQuery(tableName);
    },
    async rpc(fnName, params) {
      rpcCalls.push({ fnName, params });
      if (typeof rpcImpl === 'function') {
        return await rpcImpl(fnName, params, tables);
      }
      return { data: null, error: null };
    },
    channel() {
      return {
        on() { return this; },
        subscribe() { return this; }
      };
    },
    removeChannel() {}
  };

  const sandbox = {
    window: null,
    document: {
      readyState: 'loading',
      addEventListener() {},
      querySelectorAll() { return []; },
      getElementById() { return null; }
    },
    localStorage,
    CustomEvent: class CustomEvent {
      constructor(type, init) {
        this.type = type;
        this.detail = init ? init.detail : null;
      }
    },
    console: {
      warn() {},
      error() {},
      log() {}
    },
    setTimeout,
    clearTimeout,
    Date,
    Math,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Promise,
    fetch: async () => ({
      ok: true,
      json: async () => ({
        configured: true,
        supabaseUrl: 'https://example.supabase.co',
        supabaseAnonKey: 'anon-test-key'
      })
    })
  };

  sandbox.window = {
    localStorage,
    LuminosityAuth: {
      getActiveUser() {
        return { id: userId };
      },
      getSession() {
        return {
          access_token: 'tok-test',
          refresh_token: 'ref-test',
          user: { id: userId }
        };
      },
      isAuthenticated() {
        return true;
      },
      isSessionNearExpiry() {
        return false;
      },
      ensureUserCacheIsolation() {},
      getUserStorageKey(baseKey, uid) {
        return `luminosity:u:${uid || userId}:${baseKey}`;
      }
    },
    supabase: {
      createClient() {
        return mockClient;
      }
    },
    addEventListener() {},
    dispatchEvent() {}
  };

  vm.createContext(sandbox);
  vm.runInContext(dbSource, sandbox, { filename: 'db.js' });

  // Pre-wire state so ensureReady() uses our mock client directly.
  sandbox.window.StudioDB.state.client = mockClient;
  sandbox.window.StudioDB.state.userId = userId;
  sandbox.window.StudioDB.state.status = 'connected';

  return {
    StudioDB: sandbox.window.StudioDB,
    localStorage,
    rpcCalls,
    deleteCalls,
    upsertCalls,
    tables
  };
}

test('DEBT-01 SQL contract: public.replace_invoice_kv preserves push:prefs and reminders:prefs scoped to v_uid', () => {
  const fnMatch = schemaSql.match(
    /create or replace function public\.replace_invoice_kv\([\s\S]*?\n\$\$;$/m
  );
  assert.ok(fnMatch, 'Expected public.replace_invoice_kv function in database/schema.sql');
  const fnBody = fnMatch[0];

  assert.match(fnBody, /v_uid\s+uuid\s*:=\s*auth\.uid\(\)/, 'Must derive v_uid from auth.uid()');
  assert.match(fnBody, /if v_uid is null then\s+raise exception 'Authentication required';/, 'Must require authentication');
  assert.match(
    fnBody,
    /delete from public\.studio_kv where user_id = v_uid and key not in \('push:prefs', 'reminders:prefs'\);/,
    'Delete on studio_kv must be scoped to v_uid and exclude push:prefs and reminders:prefs'
  );
  assert.match(
    fnBody,
    /delete from public\.invoices where user_id = v_uid;/,
    'Delete on invoices must remain intact and scoped to v_uid'
  );
  assert.match(
    fnBody,
    /where r\.key is not null\s+and r\.key not in \('push:prefs', 'reminders:prefs'\)/,
    'Insert into studio_kv must reject stale push:prefs and reminders:prefs from backup payloads'
  );
});

test('DEBT-01 RPC path: replaceInvoiceKV preserves push:prefs and reminders:prefs in localStorage and filters them from RPC payload', async () => {
  const prefix = 'luminosity:u:user-A:invoiceApp:';
  const origPushPrefs = JSON.stringify({ enabled: true, tz: 'Asia/Kolkata' });
  const origReminderPrefs = JSON.stringify({ dailyDigest: true, hour: 9 });

  const { StudioDB, localStorage, rpcCalls } = loadStudioDb({
    userId: 'user-A',
    localSeed: {
      [`${prefix}push:prefs`]: origPushPrefs,
      [`${prefix}reminders:prefs`]: origReminderPrefs,
      [`${prefix}settings`]: JSON.stringify({ studioName: 'Old Studio' }),
      [`${prefix}invoice-history`]: JSON.stringify(['OLD01']),
      [`${prefix}invoice:OLD01`]: JSON.stringify({ id: 'OLD01', total: 100 })
    }
  });

  const backupMap = {
    'invoiceApp:settings': JSON.stringify({ studioName: 'Restored Studio' }),
    'invoiceApp:invoice-history': JSON.stringify(['NEW01']),
    'invoiceApp:invoice:NEW01': JSON.stringify({ id: 'NEW01', billName: 'Acme', items: [], total: 250 }),
    'push:prefs': JSON.stringify({ enabled: false, tz: 'UTC' }),
    'invoiceApp:reminders:prefs': JSON.stringify({ dailyDigest: false, hour: 0 })
  };

  const result = await StudioDB.replaceInvoiceKV(backupMap, true);
  assert.equal(result.cloudSynced, true);
  assert.equal(result.count, 1);

  // Protected preferences remain untouched in localStorage
  assert.equal(localStorage.getItem(`${prefix}push:prefs`), origPushPrefs);
  assert.equal(localStorage.getItem(`${prefix}reminders:prefs`), origReminderPrefs);

  // Ordinary invoice keys were wiped and replaced
  assert.equal(localStorage.getItem(`${prefix}invoice:OLD01`), null);
  assert.equal(localStorage.getItem(`${prefix}settings`), backupMap['invoiceApp:settings']);
  assert.equal(localStorage.getItem(`${prefix}invoice:NEW01`), backupMap['invoiceApp:invoice:NEW01']);

  // RPC received p_replace_existing: true and only non-protected keys
  const rpc = rpcCalls.find((c) => c.fnName === 'replace_invoice_kv');
  assert.ok(rpc, 'Expected replace_invoice_kv RPC call');
  assert.equal(rpc.params.p_replace_existing, true);
  const sentKeys = Array.from(rpc.params.p_kv_rows, (r) => r.key).sort();
  assert.deepEqual(sentKeys, ['invoice-history', 'invoice:NEW01', 'settings']);
});

test('DEBT-01 REST fallback path: replaceInvoiceKV applies .neq filters on studio_kv delete and isolates tenants', async () => {
  const prefix = 'luminosity:u:user-A:invoiceApp:';
  const origPushPrefs = JSON.stringify({ enabled: true });
  const origReminderPrefs = JSON.stringify({ leadMinutes: 30 });

  const tables = {
    studio_kv: [
      { user_id: 'user-A', key: 'push:prefs', value: origPushPrefs },
      { user_id: 'user-A', key: 'reminders:prefs', value: origReminderPrefs },
      { user_id: 'user-A', key: 'settings', value: '{"studioName":"Old"}' },
      { user_id: 'user-A', key: 'invoice:OLD01', value: '{"id":"OLD01"}' },
      { user_id: 'user-B', key: 'settings', value: '{"studioName":"OtherTenant"}' }
    ],
    invoices: [
      { user_id: 'user-A', id: 'OLD01' },
      { user_id: 'user-B', id: 'OTHER01' }
    ],
    projects: [],
    clients: []
  };

  const { StudioDB, deleteCalls } = loadStudioDb({
    userId: 'user-A',
    localSeed: {
      [`${prefix}push:prefs`]: origPushPrefs,
      [`${prefix}reminders:prefs`]: origReminderPrefs,
      [`${prefix}settings`]: '{"studioName":"Old"}'
    },
    dbTables: tables,
    rpcImpl: async () => ({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.replace_invoice_kv' }
    })
  });

  const backupMap = {
    settings: JSON.stringify({ studioName: 'Fallback Restored' }),
    'invoice-history': JSON.stringify(['NEW02']),
    'invoice:NEW02': JSON.stringify({ id: 'NEW02', billName: 'Beta', items: [] }),
    'push:prefs': JSON.stringify({ enabled: false }),
    'reminders:prefs': JSON.stringify({ leadMinutes: 0 })
  };

  const result = await StudioDB.replaceInvoiceKV(backupMap, true);
  assert.equal(result.cloudSynced, true);

  // Verify PostgREST delete filters on studio_kv
  const kvDelete = deleteCalls.find((c) => c.table === 'studio_kv');
  assert.ok(kvDelete, 'Expected fallback delete on studio_kv');
  assert.deepEqual(kvDelete.filters, [
    { op: 'eq', col: 'user_id', val: 'user-A' },
    { op: 'neq', col: 'key', val: 'push:prefs' },
    { op: 'neq', col: 'key', val: 'reminders:prefs' }
  ]);

  // Verify surviving rows in simulated studio_kv table
  const userARows = tables.studio_kv.filter((r) => r.user_id === 'user-A');
  const userAMap = Object.fromEntries(userARows.map((r) => [r.key, r.value]));
  assert.equal(userAMap['push:prefs'], origPushPrefs);
  assert.equal(userAMap['reminders:prefs'], origReminderPrefs);
  assert.equal(userAMap['invoice:OLD01'], undefined);
  assert.equal(userAMap.settings, backupMap.settings);
  assert.equal(userAMap['invoice:NEW02'], backupMap['invoice:NEW02']);

  // Verify tenant user-B is completely untouched
  const userBRows = tables.studio_kv.filter((r) => r.user_id === 'user-B');
  assert.deepEqual(userBRows, [{ user_id: 'user-B', key: 'settings', value: '{"studioName":"OtherTenant"}' }]);
  assert.deepEqual(
    tables.invoices.filter((r) => r.user_id === 'user-B'),
    [{ user_id: 'user-B', id: 'OTHER01' }]
  );
});

test('DEBT-01 clear-all flow: replaceInvoiceKV({}, true) wipes ordinary invoice keys while preserving push:prefs and reminders:prefs', async () => {
  const prefix = 'luminosity:u:user-A:invoiceApp:';
  const origPushPrefs = JSON.stringify({ enabled: true });
  const origReminderPrefs = JSON.stringify({ enabled: true });

  const tables = {
    studio_kv: [
      { user_id: 'user-A', key: 'push:prefs', value: origPushPrefs },
      { user_id: 'user-A', key: 'reminders:prefs', value: origReminderPrefs },
      { user_id: 'user-A', key: 'settings', value: '{"studioName":"Studio"}' },
      { user_id: 'user-A', key: 'invoice-history', value: '["INV1"]' }
    ],
    invoices: [{ user_id: 'user-A', id: 'INV1' }],
    projects: [],
    clients: []
  };

  const { StudioDB, localStorage } = loadStudioDb({
    userId: 'user-A',
    localSeed: {
      [`${prefix}push:prefs`]: origPushPrefs,
      [`${prefix}reminders:prefs`]: origReminderPrefs,
      [`${prefix}settings`]: '{"studioName":"Studio"}',
      [`${prefix}invoice-history`]: '["INV1"]',
      [`${prefix}invoice:INV1`]: '{"id":"INV1"}'
    },
    dbTables: tables,
    rpcImpl: async () => ({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function' }
    })
  });

  const result = await StudioDB.replaceInvoiceKV({}, true);
  assert.equal(result.cloudSynced, true);
  assert.equal(result.count, 0);

  // localStorage preserves protected prefs and wipes ordinary invoice keys
  assert.equal(localStorage.getItem(`${prefix}push:prefs`), origPushPrefs);
  assert.equal(localStorage.getItem(`${prefix}reminders:prefs`), origReminderPrefs);
  assert.equal(localStorage.getItem(`${prefix}settings`), null);
  assert.equal(localStorage.getItem(`${prefix}invoice-history`), null);
  assert.equal(localStorage.getItem(`${prefix}invoice:INV1`), null);

  // Mock DB preserves protected prefs and wipes ordinary keys + invoices
  assert.deepEqual(
    tables.studio_kv.map((r) => r.key).sort(),
    ['push:prefs', 'reminders:prefs']
  );
  assert.deepEqual(tables.invoices, []);
});
