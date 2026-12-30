'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DB_SCRIPTS, runScripts, SCHEMA_SQL } = require('../_paths.cjs');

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
        log.opLog.push({ table: tableName, mode });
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

  const opLog = [];
  const log = { deleteCalls, upsertCalls, opLog };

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
    dispatchedEvents,
    opLog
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
    pendingDate: '',
    paymentRecords: [],
    createdAt: 1700000000000,
    updatedAt: 1700000000001
  });

  const cached = JSON.parse(localStorage.getItem('luminosity:u:user-A:projects-data'));
  assert.deepEqual(cached, [mapped]);
});

// ===========================================================================
// Task 2 characterization tests: migration, pending deletes, sync fallbacks,
// RPC error branches, realtime echo and empty input. Driven only through
// window.StudioDB, localStorage and the mock. Fixture values are invented.
// ===========================================================================

test('migration adopts shoots-data when canonical is absent, removes both legacy keys, and a second run is a no-op', async () => {
  const legacyProjects = [{ id: 'prj-legacy-1', title: 'Legacy Reel', clientId: 'cli-legacy-9' }];
  const { StudioDB, localStorage } = loadStudioDb({
    localSeed: {
      luminosity_cloud_disabled: '1',
      'luminosity:u:user-A:shoots-data': JSON.stringify(legacyProjects),
      'luminosity:u:user-A:projects-data-backup': JSON.stringify([{ id: 'prj-backup-1', title: 'Backup Reel' }])
    }
  });
  StudioDB.state.client = null;

  const first = await StudioDB.loadProjects();
  assert.deepEqual(first.map(p => p.id), ['prj-legacy-1']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data'), JSON.stringify(legacyProjects));
  assert.equal(localStorage.getItem('luminosity:u:user-A:shoots-data'), null);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data-backup'), null);

  const second = await StudioDB.loadProjects();
  assert.deepEqual(second.map(p => p.id), ['prj-legacy-1']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data'), JSON.stringify(legacyProjects));
  assert.equal(localStorage.getItem('luminosity:u:user-A:shoots-data'), null);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data-backup'), null);
});

test('migration falls back to projects-data-backup only when the legacy key is blank', async () => {
  const backupProjects = [{ id: 'prj-backup-1', title: 'Backup Reel' }];
  const { StudioDB, localStorage } = loadStudioDb({
    localSeed: {
      luminosity_cloud_disabled: '1',
      'luminosity:u:user-A:shoots-data': '   ',
      'luminosity:u:user-A:projects-data-backup': JSON.stringify(backupProjects)
    }
  });
  StudioDB.state.client = null;

  const projects = await StudioDB.loadProjects();
  assert.deepEqual(projects.map(p => p.id), ['prj-backup-1']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data'), JSON.stringify(backupProjects));
  assert.equal(localStorage.getItem('luminosity:u:user-A:shoots-data'), null);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data-backup'), null);
});

test('migration keeps an existing canonical cache value and still removes the legacy keys', async () => {
  const canonicalProjects = [{ id: 'prj-canonical-1', title: 'Canonical Reel' }];
  const { StudioDB, localStorage } = loadStudioDb({
    localSeed: {
      luminosity_cloud_disabled: '1',
      'luminosity:u:user-A:projects-data': JSON.stringify(canonicalProjects),
      'luminosity:u:user-A:shoots-data': JSON.stringify([{ id: 'prj-legacy-1', title: 'Legacy Reel' }]),
      'luminosity:u:user-A:projects-data-backup': JSON.stringify([{ id: 'prj-backup-1', title: 'Backup Reel' }])
    }
  });
  StudioDB.state.client = null;

  const projects = await StudioDB.loadProjects();
  assert.deepEqual(projects.map(p => p.id), ['prj-canonical-1']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data'), JSON.stringify(canonicalProjects));
  assert.equal(localStorage.getItem('luminosity:u:user-A:shoots-data'), null);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data-backup'), null);
});

test('failing project delete tombstones the id and marks dirty; the next load flushes it before selecting and a further load issues no delete', async () => {
  const errors = { projects: { delete: { message: 'pin: network down' } } };
  const { StudioDB, localStorage, deleteCalls, opLog } = loadStudioDb({
    errors,
    tables: {
      projects: [
        { id: 'prj-tomb-1', user_id: 'user-A', title: 'Tomb Target', created_at: 1700000000000, updated_at: 1700000000001 }
      ],
      clients: [],
      studio_kv: [],
      invoices: []
    }
  });

  assert.equal(await StudioDB.deleteProject('prj-tomb-1'), false);
  assert.deepEqual(JSON.parse(localStorage.getItem('luminosity:u:user-A:luminosity_deleted_projects')), ['prj-tomb-1']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_dirty'), '1');

  // Heal the cloud, then reload: the tombstone flush must issue the `in` delete
  // before the canonical select, and clear the tombstone.
  delete errors.projects.delete;
  const marker = opLog.length;
  const projects = await StudioDB.loadProjects();

  assert.deepEqual(projects.map(p => p.id), []);
  const opsAfter = opLog.slice(marker);
  const flushDeleteIdx = opsAfter.findIndex(op => op.table === 'projects' && op.mode === 'delete');
  const lastSelectIdx = opsAfter.findLastIndex(op => op.table === 'projects' && op.mode === 'select');
  assert.ok(flushDeleteIdx >= 0, 'expected a projects delete flush after healing');
  assert.ok(lastSelectIdx > flushDeleteIdx, 'expected the flush delete before the select');
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_deleted_projects'), null);

  const flushFilter = deleteCalls
    .flatMap(call => call.filters)
    .find(f => f.op === 'in' && f.col === 'id');
  assert.ok(flushFilter, 'expected the flush to use an in() id filter');
  // PINNED: vals originates inside the vm realm; round-trip to compare prototypes.
  assert.deepEqual(JSON.parse(JSON.stringify(flushFilter.vals)), ['prj-tomb-1']);

  // A further load has nothing left to flush.
  const deletesAfterFlush = deleteCalls.length;
  await StudioDB.loadProjects();
  assert.equal(deleteCalls.length, deletesAfterFlush);
});

test('failing client delete follows the same tombstone-and-flush path', async () => {
  const errors = { clients: { delete: { message: 'pin: network down' } } };
  const { StudioDB, localStorage, deleteCalls } = loadStudioDb({
    errors,
    tables: {
      clients: [
        { id: 'cli-tomb-1', user_id: 'user-A', name: 'Tomb Target', created_at: 1700000000000, updated_at: 1700000000001 }
      ],
      projects: [],
      studio_kv: [],
      invoices: []
    }
  });

  assert.equal(await StudioDB.deleteClient('cli-tomb-1'), false);
  assert.deepEqual(JSON.parse(localStorage.getItem('luminosity:u:user-A:luminosity_deleted_clients')), ['cli-tomb-1']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_clients_dirty'), '1');

  delete errors.clients.delete;
  const clients = await StudioDB.loadClients();
  assert.deepEqual(clients.map(c => c.id), []);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_deleted_clients'), null);

  const flushFilter = deleteCalls
    .flatMap(call => call.filters)
    .find(f => f.op === 'in' && f.col === 'id');
  assert.ok(flushFilter, 'expected the client flush to use an in() id filter');
  // PINNED: vals originates inside the vm realm; round-trip to compare prototypes.
  assert.deepEqual(JSON.parse(JSON.stringify(flushFilter.vals)), ['cli-tomb-1']);
});

test('clearAllProjects that fails in the cloud records clear-pending and the next successful load flushes it', async () => {
  let cloudFails = true;
  const rpcImpl = (fnName) => {
    if (fnName === 'clear_all_projects' && cloudFails) {
      return { data: null, error: { message: 'pin: cloud unavailable' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage, rpcCalls } = loadStudioDb({ rpcImpl });
  localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([
    { id: 'prj-clear-1', title: 'Clear One' },
    { id: 'prj-clear-2', title: 'Clear Two' }
  ]));

  assert.equal(await StudioDB.clearAllProjects(), false);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_clear_pending'), '1');
  assert.deepEqual(JSON.parse(localStorage.getItem('luminosity:u:user-A:luminosity_deleted_projects')), ['prj-clear-1', 'prj-clear-2']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_dirty'), '1');
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data'), '[]');

  // Heal the RPC and reload: the pending clear is flushed and the load returns [].
  cloudFails = false;
  const projects = await StudioDB.loadProjects();
  // PINNED: the cleared-sync empty literal is created inside the vm realm.
  assert.deepEqual(JSON.parse(JSON.stringify(projects)), []);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_clear_pending'), null);
  assert.equal(rpcCalls.filter(c => c.fnName === 'clear_all_projects').length, 2);
});

test('failing upsert marks dirty and error status; the next load upserts cached rows before selecting', async () => {
  const errors = { projects: { upsert: { message: 'pin: offline' } } };
  const { StudioDB, localStorage, opLog } = loadStudioDb({ errors });

  const ok = await StudioDB.saveProject({ id: 'prj-offline-1', title: 'Offline Reel', updatedAt: 1700000300000 });
  assert.equal(ok, false);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_dirty'), '1');
  assert.equal(StudioDB.state.status, 'error');
  assert.deepEqual(JSON.parse(localStorage.getItem('luminosity:u:user-A:projects-data')).map(p => p.id), ['prj-offline-1']);

  delete errors.projects.upsert;
  const marker = opLog.length;
  await StudioDB.loadProjects();

  const opsAfter = opLog.slice(marker);
  const upsertIdx = opsAfter.findIndex(op => op.table === 'projects' && op.mode === 'upsert');
  const lastSelectIdx = opsAfter.findLastIndex(op => op.table === 'projects' && op.mode === 'select');
  assert.ok(upsertIdx >= 0, 'expected the dirty cached row to be pushed');
  assert.ok(lastSelectIdx > upsertIdx, 'expected the dirty push before the select');
});

test('a load that fails falls back to the cache without tombstoned rows, and throwOnError rejects', async () => {
  const errors = {
    projects: {
      select: { message: 'pin: cloud read failed' },
      delete: { message: 'pin: cloud delete failed' }
    }
  };
  const { StudioDB, localStorage } = loadStudioDb({ errors });
  localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([
    { id: 'prj-fallback-keep', title: 'Keep Me' },
    { id: 'prj-fallback-gone', title: 'Tombstoned' }
  ]));
  localStorage.setItem('luminosity:u:user-A:luminosity_deleted_projects', JSON.stringify(['prj-fallback-gone']));

  const projects = await StudioDB.loadProjects();
  assert.deepEqual(projects.map(p => p.id), ['prj-fallback-keep']);

  const strict = loadStudioDb({ errors: { projects: { select: { message: 'pin: cloud read failed' } } } });
  strict.localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([{ id: 'prj-strict-1', title: 'Strict' }]));
  await assert.rejects(
    () => strict.StudioDB.loadProjects({ throwOnError: true }),
    /cloud read failed/
  );
});

test('a second saveProject does not reach the database until the first upsert resolves', async () => {
  let releaseGate;
  const gate = new Promise(resolve => { releaseGate = resolve; });
  const { StudioDB, upsertCalls, opLog } = loadStudioDb({ deferred: { 'projects:upsert': gate } });

  const first = StudioDB.saveProject({ id: 'prj-conc-1', title: 'First' });
  await new Promise(resolve => setTimeout(resolve, 0));
  const second = StudioDB.saveProject({ id: 'prj-conc-2', title: 'Second' });
  await new Promise(resolve => setTimeout(resolve, 0));

  // The first upsert is held on the gate; the second must not reach the DB yet.
  assert.equal(opLog.filter(op => op.table === 'projects' && op.mode === 'upsert').length, 1);
  assert.equal(upsertCalls.length, 0);

  releaseGate();
  const results = await Promise.all([first, second]);
  assert.deepEqual(results, [true, true]);
  assert.equal(upsertCalls.length, 2);
  assert.deepEqual(upsertCalls.map(call => call.rows[0].id), ['prj-conc-1', 'prj-conc-2']);
});

// ===========================================================================
// RPC error branches: missing-function table fallbacks vs hard failures.
// ===========================================================================

test('replaceAllProjects with a missing-function RPC error takes the select-then-delete-then-upsert table fallback', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'replace_all_projects') {
      return { data: null, error: { code: 'PGRST202', message: 'could not find the function public.replace_all_projects' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, tables, deleteCalls, upsertCalls } = loadStudioDb({
    rpcImpl,
    tables: {
      projects: [
        { id: 'prj-keep-1', user_id: 'user-A', title: 'Keep' },
        { id: 'prj-stale-1', user_id: 'user-A', title: 'Stale' }
      ],
      clients: [],
      studio_kv: [],
      invoices: []
    }
  });

  const ok = await StudioDB.replaceAllProjects([{ id: 'prj-keep-1', title: 'Keep' }]);
  assert.equal(ok, true);

  const staleDelete = deleteCalls.find(call =>
    call.table === 'projects' && call.filters.some(f => f.op === 'in' && f.col === 'id')
  );
  assert.ok(staleDelete, 'expected the fallback to delete stale rows');
  const inFilter = staleDelete.filters.find(f => f.op === 'in');
  assert.deepEqual(inFilter.vals, ['prj-stale-1']);

  const upsert = upsertCalls.find(call => call.table === 'projects');
  assert.ok(upsert, 'expected the fallback to upsert the kept rows');
  assert.deepEqual(upsert.rows.map(r => r.id), ['prj-keep-1']);
  assert.deepEqual(tables.projects.map(r => r.id), ['prj-keep-1']);
});

test('replaceAllProjects with a non-missing RPC error returns false and marks dirty', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'replace_all_projects') {
      return { data: null, error: { message: 'pin: server exploded' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage } = loadStudioDb({ rpcImpl });

  const ok = await StudioDB.replaceAllProjects([{ id: 'prj-hard-1', title: 'Hard Fail' }]);
  assert.equal(ok, false);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_dirty'), '1');
  assert.equal(StudioDB.state.status, 'error');
});

test('clearAllProjects with a 42883 missing-function error falls back to a user-scoped table delete', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'clear_all_projects') {
      return { data: null, error: { code: '42883', message: 'function clear_all_projects(text) does not exist' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage, tables, deleteCalls } = loadStudioDb({
    rpcImpl,
    tables: {
      projects: [
        { id: 'prj-mine-1', user_id: 'user-A', title: 'Mine' },
        { id: 'prj-theirs-1', user_id: 'user-B', title: 'Not Mine' }
      ],
      clients: [],
      studio_kv: [],
      invoices: []
    }
  });
  localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([
    { id: 'prj-mine-1', title: 'Mine' }
  ]));

  const ok = await StudioDB.clearAllProjects();
  assert.equal(ok, true);

  const fallbackDelete = deleteCalls.find(call => call.table === 'projects');
  assert.ok(fallbackDelete, 'expected the fallback table delete');
  assert.ok(fallbackDelete.filters.some(f => f.op === 'eq' && f.col === 'user_id' && f.val === 'user-A'));
  assert.ok(!fallbackDelete.filters.some(f => f.op === 'in'), 'the clear fallback must not scope by id list');

  assert.deepEqual(tables.projects.map(r => r.id), ['prj-theirs-1']);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_clear_pending'), null);
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_deleted_projects'), null);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data'), '[]');
});

test('storeSet of an invoice key with a missing-function RPC error upserts studio_kv and the invoices table', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'upsert_invoice_kv') {
      return { data: null, error: { code: 'PGRST202', message: 'could not find the function public.upsert_invoice_kv' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage, tables, rpcCalls } = loadStudioDb({ rpcImpl });
  const invoice = { id: 'inv-test-1', clientId: 'cli-1', date: '2026-01-15', items: [{ qty: 2, price: 50 }], discount: 10, advance: 5 };

  const ok = await StudioDB.storeSet('invoice:inv-test-1', JSON.stringify(invoice));
  assert.equal(ok, true);
  assert.ok(rpcCalls.some(c => c.fnName === 'upsert_invoice_kv'));

  const kvRow = tables.studio_kv.find(r => r.key === 'invoice:inv-test-1');
  assert.ok(kvRow, 'expected the kv fallback row');
  assert.equal(kvRow.user_id, 'user-A');

  const invRow = tables.invoices.find(r => r.id === 'inv-test-1');
  assert.ok(invRow, 'expected the invoice fallback row');
  assert.equal(invRow.total, 85); // 2*50 - 10 - 5

  assert.equal(localStorage.getItem('luminosity:u:user-A:invoiceApp:invoice:inv-test-1'), JSON.stringify(invoice));
});

test('storeSet of an invoice key with a non-missing RPC error fails and keeps the local copy', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'upsert_invoice_kv') {
      return { data: null, error: { message: 'pin: kv exploded' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage } = loadStudioDb({ rpcImpl });
  const invoice = { id: 'inv-test-2', items: [] };

  const ok = await StudioDB.storeSet('invoice:inv-test-2', JSON.stringify(invoice));
  assert.equal(ok, false);
  assert.equal(StudioDB.state.status, 'error');
  assert.equal(localStorage.getItem('luminosity:u:user-A:invoiceApp:invoice:inv-test-2'), JSON.stringify(invoice));
});

test('storeSet of invoice:draft skips the invoice RPC branch and upserts studio_kv directly', async () => {
  const { StudioDB, tables, rpcCalls } = loadStudioDb();
  const ok = await StudioDB.storeSet('invoice:draft', JSON.stringify({ id: 'draft-1', items: [] }));
  assert.equal(ok, true);
  assert.equal(rpcCalls.length, 0);
  const kvRow = tables.studio_kv.find(r => r.key === 'invoice:draft');
  assert.ok(kvRow, 'expected the draft kv row via the plain branch');
});

test('storeDelete of an invoice key with a missing-function RPC error deletes from studio_kv and invoices', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'delete_invoice_kv') {
      return { data: null, error: { code: '42883', message: 'function delete_invoice_kv does not exist' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage, deleteCalls } = loadStudioDb({ rpcImpl });
  localStorage.setItem('luminosity:u:user-A:invoiceApp:invoice:inv-del-1', '{"id":"inv-del-1"}');

  const ok = await StudioDB.storeDelete('invoice:inv-del-1');
  assert.equal(ok, true);

  const kvDelete = deleteCalls.find(call => call.table === 'studio_kv');
  assert.ok(kvDelete, 'expected the kv delete');
  assert.ok(kvDelete.filters.some(f => f.op === 'eq' && f.col === 'key' && f.val === 'invoice:inv-del-1'));

  const invDelete = deleteCalls.find(call => call.table === 'invoices');
  assert.ok(invDelete, 'expected the invoice row delete');
  assert.ok(invDelete.filters.some(f => f.op === 'eq' && f.col === 'id' && f.val === 'inv-del-1'));

  assert.equal(localStorage.getItem('luminosity:u:user-A:invoiceApp:invoice:inv-del-1'), null);
});

test('storeDelete of an invoice key with a non-missing RPC error fails with error status', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'delete_invoice_kv') {
      return { data: null, error: { message: 'pin: del exploded' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB } = loadStudioDb({ rpcImpl });

  const ok = await StudioDB.storeDelete('invoice:inv-del-2');
  assert.equal(ok, false);
  assert.equal(StudioDB.state.status, 'error');
});

test('nextInvoiceSeq returns the RPC number and caches it locally', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'next_invoice_seq') return { data: 7, error: null };
    return { data: null, error: null };
  };
  const { StudioDB, localStorage } = loadStudioDb({ rpcImpl });

  const seq = await StudioDB.nextInvoiceSeq('seq-invoice');
  assert.equal(seq, 7);
  assert.equal(localStorage.getItem('luminosity:u:user-A:invoiceApp:seq-invoice'), '7');
});

test('nextInvoiceSeq uses storeGet plus storeSet when the function is missing', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'next_invoice_seq') {
      return { data: null, error: { code: 'PGRST202', message: 'could not find the function' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage, upsertCalls } = loadStudioDb({ rpcImpl });
  localStorage.setItem('luminosity:u:user-A:invoiceApp:seq-invoice', '4');

  const seq = await StudioDB.nextInvoiceSeq('seq-invoice');
  assert.equal(seq, 5);
  assert.equal(localStorage.getItem('luminosity:u:user-A:invoiceApp:seq-invoice'), '5');

  const kvUpsert = upsertCalls.find(call => call.table === 'studio_kv');
  assert.ok(kvUpsert, 'expected storeSet to push the new sequence to studio_kv');
  assert.equal(kvUpsert.rows[0].key, 'seq-invoice');
  assert.equal(kvUpsert.rows[0].value, '5');
});

test('nextInvoiceSeq increments locally when the RPC fails with another error', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'next_invoice_seq') {
      return { data: null, error: { message: 'pin: seq exploded' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage, upsertCalls } = loadStudioDb({ rpcImpl });
  localStorage.setItem('luminosity:u:user-A:invoiceApp:seq-invoice', '6');

  const seq = await StudioDB.nextInvoiceSeq('seq-invoice');
  assert.equal(seq, 7);
  assert.equal(localStorage.getItem('luminosity:u:user-A:invoiceApp:seq-invoice'), '7');
  assert.equal(upsertCalls.length, 0);
});

test('replaceInvoiceKV reports cloudSynced false with the error message on a non-missing RPC error', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'replace_invoice_kv') {
      return { data: null, error: { message: 'pin: kv replace exploded' } };
    }
    return { data: null, error: null };
  };
  const { StudioDB, localStorage } = loadStudioDb({ rpcImpl });
  localStorage.setItem('luminosity:u:user-A:invoiceApp:invoice-history', JSON.stringify([
    { id: 'inv-hist-1' },
    { id: 'inv-hist-2' }
  ]));
  const invoice = { id: 'inv-test-3', items: [{ qty: 1, price: 25 }] };

  const result = await StudioDB.replaceInvoiceKV({ 'invoice:inv-test-3': JSON.stringify(invoice) }, false);

  assert.equal(result.count, 2);
  assert.equal(result.cloudSynced, false);
  assert.equal(result.error, 'pin: kv replace exploded');
  assert.equal(StudioDB.state.status, 'error');
  assert.equal(localStorage.getItem('luminosity:u:user-A:invoiceApp:invoice:inv-test-3'), JSON.stringify(invoice));
});

// ===========================================================================
// Realtime echo suppression and empty-input guards.
// ===========================================================================

test('realtime projects updates ignore foreign users, echo local writes, and dispatch for everything else', async () => {
  const { StudioDB, channelHandlers, dispatchedEvents, localStorage, tables } = loadStudioDb();

  const initOk = await StudioDB.init();
  assert.equal(initOk, true);

  const handler = channelHandlers.find(h => h.type === 'postgres_changes' && h.filter && h.filter.table === 'projects');
  assert.ok(handler, 'expected a captured projects postgres_changes handler');

  const remoteEvents = () => dispatchedEvents.filter(ev => ev.type === 'studio:remote-project-change');

  // A successful local save tracks the write so the echo can be suppressed.
  const ok = await StudioDB.saveProject({ id: 'prj-echo-1', title: 'Echo Reel', updatedAt: 1700000500000 });
  assert.equal(ok, true);
  const writtenRow = tables.projects.find(r => r.id === 'prj-echo-1');
  assert.ok(writtenRow, 'expected the local save to reach the mock table');

  // Echo of the local write: same updated_at is ignored.
  handler.cb({
    eventType: 'UPDATE',
    new: { id: 'prj-echo-1', user_id: 'user-A', title: 'Echo Reel', updated_at: writtenRow.updated_at }
  });
  assert.equal(remoteEvents().length, 0, 'echo of a local write must not dispatch');

  // A row belonging to another user is ignored.
  handler.cb({
    eventType: 'UPDATE',
    new: { id: 'prj-other-1', user_id: 'user-B', title: 'Someone Else', updated_at: 1700000600000 }
  });
  assert.equal(remoteEvents().length, 0, 'another user row must not dispatch');

  // A genuine remote change dispatches and updates the local cache.
  handler.cb({
    eventType: 'UPDATE',
    new: { id: 'prj-remote-1', user_id: 'user-A', title: 'Remote Reel', updated_at: 1700000700000 }
  });
  const events = remoteEvents();
  assert.equal(events.length, 1);
  assert.equal(events[0].detail.eventType, 'UPDATE');
  assert.equal(events[0].detail.id, 'prj-remote-1');
  assert.equal(events[0].detail.project.id, 'prj-remote-1');

  const cached = JSON.parse(localStorage.getItem('luminosity:u:user-A:projects-data'));
  assert.deepEqual(cached.map(p => p.id), ['prj-remote-1', 'prj-echo-1']);
});

test('saveProjects with an empty list routes through clearAllProjects', async () => {
  const { StudioDB, localStorage, rpcCalls } = loadStudioDb();
  localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([
    { id: 'prj-gone-1', title: 'Gone' }
  ]));

  const ok = await StudioDB.saveProjects([]);
  assert.equal(ok, true);
  assert.equal(rpcCalls.filter(c => c.fnName === 'clear_all_projects').length, 1);
  assert.equal(localStorage.getItem('luminosity:u:user-A:projects-data'), '[]');
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_clear_pending'), null);
});

test('deleteProject with a blank id returns false before touching storage', async () => {
  const { StudioDB, localStorage } = loadStudioDb();

  assert.equal(await StudioDB.deleteProject(''), false);
  assert.equal(await StudioDB.deleteProject('   '), false);
  assert.deepEqual(localStorage._dump(), {});
});

// ===========================================================================
// INV-01 (plan 12-01, Task 2): pendingDate survives a projects table without
// the pending_date column, and a non-empty cloud value wins over the cache.
// ===========================================================================

test('saveProject retries once without pending_date when the column is missing', async () => {
  let upsertAttempts = 0;
  const missingColumn = { code: 'PGRST204', message: "Could not find the 'pending_date' column of 'projects' in the schema cache" };
  const errors = {
    projects: {
      get upsert() {
        upsertAttempts += 1;
        return upsertAttempts === 1 ? missingColumn : undefined;
      }
    }
  };
  const { StudioDB, localStorage, opLog, upsertCalls } = loadStudioDb({ errors });

  const ok = await StudioDB.saveProject({ id: 'prj-retry-1', title: 'Retry Reel', pendingDate: '2026-12-01', updatedAt: 1700000300000 });
  assert.equal(ok, true);
  assert.equal(upsertAttempts, 2, 'the missing-column rejection must be retried exactly once');
  assert.equal(opLog.filter(op => op.table === 'projects' && op.mode === 'upsert').length, 2);

  const recorded = upsertCalls.filter(call => call.table === 'projects');
  assert.equal(recorded.length, 1);
  assert.ok(!('pending_date' in recorded[0].rows[0]), 'the retried upsert must not carry pending_date');
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_dirty'), null);
  assert.equal(StudioDB.state.status, 'connected');
});

test('saveProjects retries once without pending_date when the column is missing', async () => {
  let upsertAttempts = 0;
  const missingColumn = { code: '42703', message: 'column "pending_date" of relation "projects" does not exist' };
  const errors = {
    projects: {
      get upsert() {
        upsertAttempts += 1;
        return upsertAttempts === 1 ? missingColumn : undefined;
      }
    }
  };
  const { StudioDB, upsertCalls } = loadStudioDb({ errors });

  const ok = await StudioDB.saveProjects([
    { id: 'prj-retry-2', title: 'Retry Two', pendingDate: '2026-12-02' },
    { id: 'prj-retry-3', title: 'Retry Three' }
  ]);
  assert.equal(ok, true);
  assert.equal(upsertAttempts, 2, 'the missing-column rejection must be retried exactly once');

  const recorded = upsertCalls.filter(call => call.table === 'projects');
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].rows.length, 2);
  recorded[0].rows.forEach(row => assert.ok(!('pending_date' in row), 'the retried upsert must not carry pending_date'));
});

test('replaceAllProjects table fallback retries once without pending_date when the column is missing', async () => {
  const rpcImpl = (fnName) => {
    if (fnName === 'replace_all_projects') {
      return { data: null, error: { code: 'PGRST202', message: 'could not find the function public.replace_all_projects' } };
    }
    return { data: null, error: null };
  };
  let upsertAttempts = 0;
  const missingColumn = { code: 'PGRST204', message: "Could not find the 'pending_date' column of 'projects' in the schema cache" };
  const errors = {
    projects: {
      get upsert() {
        upsertAttempts += 1;
        return upsertAttempts === 1 ? missingColumn : undefined;
      }
    }
  };
  const { StudioDB, upsertCalls } = loadStudioDb({ errors, rpcImpl });

  const ok = await StudioDB.replaceAllProjects([{ id: 'prj-retry-4', title: 'Retry Four', pendingDate: '2026-12-04' }]);
  assert.equal(ok, true);
  assert.equal(upsertAttempts, 2, 'the missing-column rejection must be retried exactly once');

  const recorded = upsertCalls.filter(call => call.table === 'projects');
  assert.equal(recorded.length, 1);
  assert.ok(!('pending_date' in recorded[0].rows[0]), 'the retried upsert must not carry pending_date');
});

test('an upsert error that does not name pending_date is not retried', async () => {
  let upsertAttempts = 0;
  const otherColumn = { code: 'PGRST204', message: "Could not find the 'client_id' column of 'projects' in the schema cache" };
  const errors = {
    projects: {
      get upsert() {
        upsertAttempts += 1;
        return otherColumn;
      }
    }
  };
  const { StudioDB, localStorage } = loadStudioDb({ errors });

  const ok = await StudioDB.saveProject({ id: 'prj-noretry-1', title: 'No Retry' });
  assert.equal(ok, false);
  assert.equal(upsertAttempts, 1, 'a rejection that does not name pending_date must not trigger the retry');
  assert.equal(localStorage.getItem('luminosity:u:user-A:luminosity_projects_dirty'), '1');
  assert.equal(StudioDB.state.status, 'error');
});

test('a cloud row without pending_date keeps the cached pendingDate through loadProjects', async () => {
  const { StudioDB, localStorage } = loadStudioDb({
    tables: {
      projects: [
        { id: 'prj-pull-missing', user_id: 'user-A', title: 'Missing Column Value', created_at: 1700000000000, updated_at: 1700000000001 },
        { id: 'prj-pull-empty', user_id: 'user-A', title: 'Empty Column Value', pending_date: '', created_at: 1700000000000, updated_at: 1700000000002 }
      ],
      clients: [],
      studio_kv: [],
      invoices: []
    }
  });
  localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([
    { id: 'prj-pull-missing', title: 'Missing Column Value', pendingDate: '2026-12-01' },
    { id: 'prj-pull-empty', title: 'Empty Column Value', pendingDate: '2026-12-02' }
  ]));

  const projects = await StudioDB.loadProjects();
  assert.equal(projects.find(p => p.id === 'prj-pull-missing').pendingDate, '2026-12-01');
  assert.equal(projects.find(p => p.id === 'prj-pull-empty').pendingDate, '2026-12-02');

  const cached = JSON.parse(localStorage.getItem('luminosity:u:user-A:projects-data'));
  assert.equal(cached.find(p => p.id === 'prj-pull-missing').pendingDate, '2026-12-01');
  assert.equal(cached.find(p => p.id === 'prj-pull-empty').pendingDate, '2026-12-02');
});

test('a non-empty cloud pending_date wins over the cached pendingDate on pull', async () => {
  const { StudioDB, localStorage } = loadStudioDb({
    tables: {
      projects: [
        { id: 'prj-pull-win', user_id: 'user-A', title: 'Cloud Wins', pending_date: '2026-12-25', created_at: 1700000000000, updated_at: 1700000000001 }
      ],
      clients: [],
      studio_kv: [],
      invoices: []
    }
  });
  localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([
    { id: 'prj-pull-win', title: 'Cloud Wins', pendingDate: '2026-12-01' }
  ]));

  const projects = await StudioDB.loadProjects();
  assert.equal(projects[0].pendingDate, '2026-12-25');
});

test('realtime project updates keep the cached pendingDate when the row has no pending_date', async () => {
  const { StudioDB, channelHandlers, dispatchedEvents, localStorage } = loadStudioDb();
  const initOk = await StudioDB.init();
  assert.equal(initOk, true);

  localStorage.setItem('luminosity:u:user-A:projects-data', JSON.stringify([
    { id: 'prj-rt-keep', title: 'Realtime Keep', pendingDate: '2026-12-01' }
  ]));

  const handler = channelHandlers.find(h => h.type === 'postgres_changes' && h.filter && h.filter.table === 'projects');
  assert.ok(handler, 'expected a captured projects postgres_changes handler');
  handler.cb({
    eventType: 'UPDATE',
    new: { id: 'prj-rt-keep', user_id: 'user-A', title: 'Realtime Keep', updated_at: 1700000800000 }
  });

  const events = dispatchedEvents.filter(ev => ev.type === 'studio:remote-project-change');
  assert.equal(events.length, 1);
  assert.equal(events[0].detail.project.pendingDate, '2026-12-01');

  const cached = JSON.parse(localStorage.getItem('luminosity:u:user-A:projects-data'));
  assert.equal(cached[0].pendingDate, '2026-12-01');
});

test('database/schema.sql adds pending_date and replace_all_projects carries it', () => {
  const sql = fs.readFileSync(SCHEMA_SQL, 'utf8');
  assert.ok(
    sql.includes("alter table public.projects add column if not exists pending_date text default '';"),
    'expected the idempotent pending_date alter beside the client_id alter'
  );

  const fnStart = sql.indexOf('create or replace function public.replace_all_projects');
  assert.ok(fnStart >= 0, 'expected replace_all_projects in schema.sql');
  const body = sql.slice(fnStart, sql.indexOf('$$;', fnStart));
  assert.ok(body.includes('pending_date text'), 'the recordset definition must name pending_date');
  assert.ok(body.includes("coalesce(r.pending_date, '')"), 'the select list must carry coalesce(r.pending_date, ...)');
  assert.ok(body.includes('pending_date = excluded.pending_date'), 'the conflict update must set pending_date');
});