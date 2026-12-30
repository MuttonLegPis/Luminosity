'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { DB_SCRIPTS, runScripts } = require('../_paths.cjs');

const STUDIO_DB_KEYS = [
  'state', 'init', 'ensureReady', 'syncSession', 'refreshCloudStats',
  'loadProjects', 'saveProject', 'saveProjects', 'replaceAllProjects', 'clearAllProjects', 'deleteProject',
  'loadClients', 'saveClient', 'saveClients', 'replaceAllClients', 'clearAllClients', 'deleteClient',
  'storeGet', 'storeSet', 'storeDelete', 'listAllKeys', 'replaceInvoiceKV', 'nextInvoiceSeq',
  'mapDbToProject', 'mapDbToClient', 'updateDOMStatusIndicators'
];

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

// Mock query builder: select/delete/upsert with eq/neq/in/order/limit/maybeSingle,
// head counts, per-table+operation error injection (errors[table][mode]) and
// deferred gates (deferred['table:mode'] = promise awaited before the op applies).
function makeQuery(tableName, dbTables, errors, deferred, log) {
  const filters = [];
  let mode = 'select';
  let upsertPayload = null;
  let headMode = false;
  let singleMode = false;
  let orderSpec = null;

  function rowMatches(row, f) {
    if (f.op === 'eq') return row[f.col] === f.val;
    if (f.op === 'neq') return row[f.col] !== f.val;
    if (f.op === 'in') return f.vals.includes(row[f.col]);
    return true;
  }

  function matchingRows() {
    let rows = (dbTables[tableName] || []).filter((row) => filters.every((f) => rowMatches(row, f)));
    if (orderSpec) {
      const { col, ascending } = orderSpec;
      rows = rows.slice().sort((a, b) => {
        const av = a[col];
        const bv = b[col];
        if (av === bv) return 0;
        const cmp = (typeof av === 'number' && typeof bv === 'number') ? av - bv : String(av).localeCompare(String(bv));
        return ascending === false ? -cmp : cmp;
      });
    }
    return rows;
  }

  const builder = {
    select(cols, opts) {
      mode = 'select';
      headMode = Boolean(opts && opts.head);
      return builder;
    },
    delete() {
      mode = 'delete';
      return builder;
    },
    upsert(rows, opts) {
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
    in(col, vals) {
      filters.push({ op: 'in', col, vals: Array.isArray(vals) ? vals : [vals] });
      return builder;
    },
    order(col, opts) {
      orderSpec = { col, ascending: !(opts && opts.ascending === false) };
      return builder;
    },
    limit() {
      return builder;
    },
    maybeSingle() {
      singleMode = true;
      return builder;
    },
    async then(resolve, reject) {
      try {
        const gate = deferred[`${tableName}:${mode}`];
        if (gate) await gate;

        const injected = errors[tableName] && errors[tableName][mode];
        if (injected) {
          return Promise.resolve({ data: null, count: 0, error: injected }).then(resolve, reject);
        }

        if (mode === 'select') {
          const rows = matchingRows();
          if (headMode) {
            return Promise.resolve({ data: null, count: rows.length, error: null }).then(resolve, reject);
          }
          const data = singleMode ? (rows.length > 0 ? rows[0] : null) : rows;
          return Promise.resolve({ data, count: rows.length, error: null }).then(resolve, reject);
        }

        if (mode === 'delete') {
          log.deleteCalls.push({ table: tableName, filters: filters.slice() });
          const existing = dbTables[tableName] || [];
          dbTables[tableName] = existing.filter((row) => !filters.every((f) => rowMatches(row, f)));
          return Promise.resolve({ error: null }).then(resolve, reject);
        }

        if (mode === 'upsert') {
          log.upsertCalls.push({ table: tableName, rows: upsertPayload });
          const existing = dbTables[tableName] || [];
          for (const row of upsertPayload) {
            const keyField = tableName === 'studio_kv' ? 'key' : 'id';
            const idx = existing.findIndex((r) => r.user_id === row.user_id && r[keyField] === row[keyField]);
            if (idx >= 0) existing[idx] = { ...existing[idx], ...row };
            else existing.push({ ...row });
          }
          dbTables[tableName] = existing;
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

function loadStudioDb({ userId = 'user-A', localSeed = {}, rpcImpl, tables, errors = {}, deferred = {} } = {}) {
  const localStorage = createStorage(localSeed);
  const rpcCalls = [];
  const deleteCalls = [];
  const upsertCalls = [];
  const channelHandlers = [];
  const dispatchedEvents = [];

  const dbTables = tables || {
    projects: [],
    clients: [],
    studio_kv: [],
    invoices: []
  };

  const log = { deleteCalls, upsertCalls };

  const mockClient = {
    auth: {
      async setSession() {
        return { data: {}, error: null };
      }
    },
    from(tableName) {
      return makeQuery(tableName, dbTables, errors, deferred, log);
    },
    async rpc(fnName, params) {
      rpcCalls.push({ fnName, params });
      if (typeof rpcImpl === 'function') {
        return await rpcImpl(fnName, params, dbTables);
      }
      return { data: null, error: null };
    },
    channel() {
      return {
        on(type, filter, cb) {
          channelHandlers.push({ type, filter, cb });
          return this;
        },
        subscribe() {
          return this;
        }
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
    dispatchEvent(ev) {
      dispatchedEvents.push(ev);
      return true;
    }
  };

  vm.createContext(sandbox);
  runScripts(sandbox, DB_SCRIPTS);

  // Pre-wire state so ensureReady() uses our mock client directly and init never runs.
  sandbox.window.StudioDB.state.client = mockClient;
  sandbox.window.StudioDB.state.userId = userId;
  sandbox.window.StudioDB.state.status = 'connected';

  return {
    StudioDB: sandbox.window.StudioDB,
    localStorage,
    rpcCalls,
    deleteCalls,
    upsertCalls,
    tables: dbTables,
    channelHandlers,
    dispatchedEvents
  };
}

test('window.StudioDB exposes exactly the 26 pinned public keys', () => {
  const { StudioDB } = loadStudioDb();
  assert.deepEqual(Object.keys(StudioDB), STUDIO_DB_KEYS);
});

test('loadProjects maps one cloud row to the app shape and caches it under the user key', async () => {
  const { StudioDB, localStorage } = loadStudioDb({
    tables: {
      projects: [
        {
          id: 'prj-pin-1',
          user_id: 'user-A',
          client_id: 'cli-pin-1',
          title: 'Pinned Shoot',
          start_date: '2026-01-05',
          end_date: '2026-01-06',
          deliverables: 'pinned test reel',
          payment: 1200,
          expenses: 300,
          expense_items: [],
          status: 'paid',
          payment_records: [],
          created_at: 1700000000000,
          updated_at: 1700000000001
        }
      ],
      clients: [],
      studio_kv: [],
      invoices: []
    }
  });

  const projects = await StudioDB.loadProjects();

  assert.equal(projects.length, 1);
  // mapDbToProject builds its object inside the vm realm (vm-realm prototypes);
  // JSON round-trip normalises it so deepStrictEqual compares plain data only.
  const mapped = JSON.parse(JSON.stringify(projects[0]));
  assert.deepEqual(mapped, {
    id: 'prj-pin-1',
    clientId: 'cli-pin-1',
    title: 'Pinned Shoot',
    startDate: '2026-01-05',
    endDate: '2026-01-06',
    deliverables: 'pinned test reel',
    payment: 1200,
    expenses: 300,
    expenseItems: [],
    status: 'paid',
    paymentRecords: [],
    createdAt: 1700000000000,
    updatedAt: 1700000000001
  });

  const cached = JSON.parse(localStorage.getItem('luminosity:u:user-A:projects-data'));
  assert.deepEqual(cached, [mapped]);
});