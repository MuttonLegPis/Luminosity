'use strict';
// Stateful offline route and WebSocket mocks for /api/*, e2e-mock Supabase, and Google Fonts (E2ET-01, D-01, D-02).

const MOCK_SUPABASE_URL = 'https://e2e-mock.supabase.co';
const MOCK_SUPABASE_WSS = 'wss://e2e-mock.supabase.co';
const MOCK_ANON_KEY = 'e2e-mock-anon-key';
const MOCK_ADMIN_SECRET = 'e2e-admin-secret';

const MOCK_USER = {
  id: '11111111-2222-4333-8444-555555555555',
  studioUserId: 'alex',
  displayName: 'Alex Rivera',
  email: 'alex@e2e-mock.supabase.co'
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': 'Content-Range'
};

function toBase64UrlJson(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function buildMockJwt(user, expiresAt) {
  const header = toBase64UrlJson({ alg: 'HS256', typ: 'JWT' });
  const payload = toBase64UrlJson({
    sub: user.id,
    email: user.email,
    aud: 'authenticated',
    role: 'authenticated',
    iat: expiresAt - 3600,
    exp: expiresAt
  });
  return `${header}.${payload}.e2e-mock-signature`;
}

function buildMockSession(options) {
  const opts = options || {};
  const user = opts.user ? { ...MOCK_USER, ...opts.user } : { ...MOCK_USER };
  const expiresIn = typeof opts.expiresIn === 'number' ? opts.expiresIn : 3600;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
  return {
    access_token: buildMockJwt(user, expiresAt),
    refresh_token: 'e2e-mock-refresh-token',
    expires_in: expiresIn,
    expires_at: expiresAt,
    token_type: 'bearer',
    user
  };
}

function createInitialState(options) {
  const opts = options || {};
  const nowIso = '2027-01-01T00:00:00.000Z';
  const kv = new Map();
  kv.set('invoice:draft', null);
  kv.set('invoice:history', []);
  kv.set('invoice:seq', 100);

  return {
    adminUnlocked: Boolean(opts.adminUnlocked),
    adminUsers: [
      {
        id: MOCK_USER.id,
        studioUserId: 'alex',
        displayName: 'Alex Rivera',
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z'
      }
    ],
    clients: [
      {
        id: 'cli-e2e-1',
        user_id: MOCK_USER.id,
        name: 'Maya Chen',
        company: 'Northstar Brand',
        email: 'maya@northstar.example',
        phone: '+1 555 0101',
        notes: 'Seeded E2E client',
        created_at: nowIso,
        updated_at: nowIso
      }
    ],
    projects: [
      {
        id: 'proj-e2e-1',
        user_id: MOCK_USER.id,
        client_id: 'cli-e2e-1',
        title: 'Autumn Campaign Film',
        start_date: '2027-01-10',
        pending_date: '2027-01-20',
        end_date: '2027-01-25',
        deliverables: '60s brand film + 3 cutdowns',
        payment: 4500,
        expenses: 500,
        expense_items: [],
        status: 'ongoing',
        payment_records: [
          {
            id: 'pay-e2e-1',
            amount: 1500,
            date: '2027-01-05',
            method: 'bank',
            note: 'Deposit'
          }
        ],
        created_at: nowIso,
        updated_at: nowIso
      }
    ],
    kv,
    invoices: [],
    invoiceSeq: 100
  };
}

function safeJsonParse(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function fulfillJson(route, status, body, extraHeaders) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    ...(extraHeaders || {})
  };
  return route.fulfill({
    status,
    headers,
    body: body === undefined ? '' : JSON.stringify(body)
  });
}

function extractEqFilter(searchParams, field) {
  const raw = searchParams.get(field);
  if (!raw || !raw.startsWith('eq.')) return null;
  return raw.slice(3);
}

function getCollectionKey(tableName) {
  if (tableName === 'projects') return 'projects';
  if (tableName === 'clients') return 'clients';
  if (tableName === 'invoices') return 'invoices';
  if (tableName === 'studio_kv') return 'studio_kv';
  return null;
}

function kvEntriesToRows(kvMap) {
  const nowIso = new Date().toISOString();
  const rows = [];
  for (const [key, value] of kvMap.entries()) {
    rows.push({
      user_id: MOCK_USER.id,
      key,
      value,
      updated_at: nowIso
    });
  }
  return rows;
}

function upsertRows(targetArray, incoming, keyField) {
  const items = Array.isArray(incoming) ? incoming : (incoming ? [incoming] : []);
  const saved = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const keyVal = item[keyField];
    const nowIso = new Date().toISOString();
    const row = {
      ...item,
      user_id: item.user_id || MOCK_USER.id,
      updated_at: item.updated_at || nowIso
    };
    if (keyVal !== undefined && keyVal !== null) {
      const idx = targetArray.findIndex((r) => String(r[keyField]) === String(keyVal));
      if (idx >= 0) {
        targetArray[idx] = { ...targetArray[idx], ...row };
        saved.push(targetArray[idx]);
        continue;
      }
    }
    if (!row.created_at) row.created_at = nowIso;
    targetArray.push(row);
    saved.push(row);
  }
  return saved;
}

function handleRestTable(route, state, tableName, url) {
  const req = route.request();
  const method = req.method().toUpperCase();

  if (method === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: CORS_HEADERS, body: '' });
  }

  const accept = req.headers()['accept'] || '';
  const prefer = req.headers()['prefer'] || '';
  const wantsObject = accept.includes('application/vnd.pgrst.object+json');
  const wantsCount = prefer.includes('count=exact');
  const wantsRepresentation = prefer.includes('return=representation');

  const key = getCollectionKey(tableName);
  if (!key) {
    return fulfillJson(route, 404, { message: `Unknown table: ${tableName}` }, CORS_HEADERS);
  }

  const idFilter = extractEqFilter(url.searchParams, 'id');
  const keyFilter = extractEqFilter(url.searchParams, 'key');
  const limitParam = url.searchParams.get('limit');
  const limit = limitParam !== null ? Number(limitParam) : null;

  if (tableName === 'studio_kv') {
    if (method === 'HEAD' || method === 'GET') {
      let rows = kvEntriesToRows(state.kv);
      if (keyFilter !== null) {
        rows = rows.filter((r) => r.key === keyFilter);
      }
      const total = rows.length;
      if (limit !== null && Number.isFinite(limit) && limit >= 0) {
        rows = rows.slice(0, limit);
      }
      const headers = { ...CORS_HEADERS };
      if (wantsCount) {
        headers['Content-Range'] = total > 0 ? `0-${Math.max(0, rows.length - 1)}/${total}` : '*/0';
      }
      if (method === 'HEAD') {
        return route.fulfill({ status: 200, headers, body: '' });
      }
      if (wantsObject) {
        return fulfillJson(route, 200, rows[0] || null, headers);
      }
      return fulfillJson(route, 200, rows, headers);
    }

    if (method === 'POST' || method === 'PATCH') {
      const body = safeJsonParse(req.postData());
      const items = Array.isArray(body) ? body : (body ? [body] : []);
      const saved = [];
      const nowIso = new Date().toISOString();
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const k = item.key !== undefined ? String(item.key) : keyFilter;
        if (!k) continue;
        state.kv.set(k, item.value);
        saved.push({ user_id: MOCK_USER.id, key: k, value: item.value, updated_at: nowIso });
      }
      if (wantsObject) {
        return fulfillJson(route, 200, saved[0] || null, CORS_HEADERS);
      }
      return fulfillJson(route, wantsRepresentation ? 200 : 201, saved, CORS_HEADERS);
    }

    if (method === 'DELETE') {
      if (keyFilter !== null) {
        state.kv.delete(keyFilter);
      }
      return route.fulfill({ status: 204, headers: CORS_HEADERS, body: '' });
    }
  }

  const list = state[key];
  if (method === 'HEAD' || method === 'GET') {
    let rows = list.slice();
    if (idFilter !== null) {
      rows = rows.filter((r) => String(r.id) === String(idFilter));
    }
    const total = rows.length;
    if (limit !== null && Number.isFinite(limit) && limit >= 0) {
      rows = rows.slice(0, limit);
    }
    const headers = { ...CORS_HEADERS };
    if (wantsCount) {
      headers['Content-Range'] = total > 0 ? `0-${Math.max(0, rows.length - 1)}/${total}` : '*/0';
    }
    if (method === 'HEAD') {
      return route.fulfill({ status: 200, headers, body: '' });
    }
    if (wantsObject) {
      return fulfillJson(route, 200, rows[0] || null, headers);
    }
    return fulfillJson(route, 200, rows, headers);
  }

  if (method === 'POST') {
    const body = safeJsonParse(req.postData());
    const saved = upsertRows(list, body, 'id');
    if (wantsObject) {
      return fulfillJson(route, 200, saved[0] || null, CORS_HEADERS);
    }
    return fulfillJson(route, wantsRepresentation ? 200 : 201, saved, CORS_HEADERS);
  }

  if (method === 'PATCH') {
    const patch = safeJsonParse(req.postData()) || {};
    const nowIso = new Date().toISOString();
    const updated = [];
    for (let i = 0; i < list.length; i += 1) {
      if (idFilter !== null && String(list[i].id) !== String(idFilter)) continue;
      list[i] = { ...list[i], ...patch, updated_at: nowIso };
      updated.push(list[i]);
    }
    if (wantsObject) {
      return fulfillJson(route, 200, updated[0] || null, CORS_HEADERS);
    }
    return fulfillJson(route, 200, updated, CORS_HEADERS);
  }

  if (method === 'DELETE') {
    if (idFilter !== null) {
      state[key] = list.filter((r) => String(r.id) !== String(idFilter));
    } else {
      state[key] = [];
    }
    return route.fulfill({ status: 204, headers: CORS_HEADERS, body: '' });
  }

  return fulfillJson(route, 405, { message: 'Method Not Allowed' }, CORS_HEADERS);
}

function handleRpc(route, state, rpcName) {
  const req = route.request();
  if (req.method().toUpperCase() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: CORS_HEADERS, body: '' });
  }

  const body = safeJsonParse(req.postData()) || {};

  if (rpcName === 'upsert_invoice_kv') {
    const k = body.p_key !== undefined ? body.p_key : body.key;
    const v = body.p_value !== undefined ? body.p_value : body.value;
    if (k !== undefined) state.kv.set(String(k), v);
    return fulfillJson(route, 200, { ok: true }, CORS_HEADERS);
  }

  if (rpcName === 'delete_invoice_kv') {
    const k = body.p_key !== undefined ? body.p_key : body.key;
    if (k !== undefined) state.kv.delete(String(k));
    return fulfillJson(route, 200, { ok: true }, CORS_HEADERS);
  }

  if (rpcName === 'replace_invoice_kv') {
    const entries = body.p_entries || body.entries || [];
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        if (entry && entry.key !== undefined) {
          state.kv.set(String(entry.key), entry.value);
        }
      }
    } else if (entries && typeof entries === 'object') {
      for (const [k, v] of Object.entries(entries)) {
        state.kv.set(k, v);
      }
    }
    return fulfillJson(route, 200, { ok: true }, CORS_HEADERS);
  }

  if (rpcName === 'next_invoice_seq') {
    state.invoiceSeq += 1;
    state.kv.set('invoice:seq', state.invoiceSeq);
    return fulfillJson(route, 200, state.invoiceSeq, CORS_HEADERS);
  }

  if (rpcName === 'replace_all_projects') {
    const rows = Array.isArray(body.p_projects || body.projects) ? (body.p_projects || body.projects) : [];
    state.projects = rows.map((r) => ({ ...r, user_id: r.user_id || MOCK_USER.id }));
    return fulfillJson(route, 200, { ok: true, count: state.projects.length }, CORS_HEADERS);
  }

  if (rpcName === 'replace_all_clients') {
    const rows = Array.isArray(body.p_clients || body.clients) ? (body.p_clients || body.clients) : [];
    state.clients = rows.map((r) => ({ ...r, user_id: r.user_id || MOCK_USER.id }));
    return fulfillJson(route, 200, { ok: true, count: state.clients.length }, CORS_HEADERS);
  }

  if (rpcName === 'clear_all_projects') {
    state.projects = [];
    return fulfillJson(route, 200, { ok: true }, CORS_HEADERS);
  }

  if (rpcName === 'clear_all_clients') {
    state.clients = [];
    return fulfillJson(route, 200, { ok: true }, CORS_HEADERS);
  }

  return fulfillJson(route, 200, { ok: true }, CORS_HEADERS);
}

async function installE2EMocks(context, options) {
  const state = createInitialState(options);

  // 1. Offline Google Fonts stubs (prevent external network/console errors).
  await context.route('https://fonts.googleapis.com/**', (route) => {
    return route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'text/css; charset=utf-8' },
      body: ''
    });
  });
  await context.route('https://fonts.gstatic.com/**', (route) => {
    return route.fulfill({ status: 200, body: '' });
  });

  // 2. Runtime public config (/api/config).
  await context.route('**/api/config', (route) => {
    return fulfillJson(route, 200, {
      supabaseUrl: MOCK_SUPABASE_URL,
      supabaseAnonKey: MOCK_ANON_KEY,
      configured: true,
      vapidPublicKey: '',
      pushConfigured: false
    }, { 'Cache-Control': 'no-store' });
  });

  // 3. Auth login (/api/auth/login).
  await context.route('**/api/auth/login', (route) => {
    const req = route.request();
    if (req.method().toUpperCase() !== 'POST') {
      return fulfillJson(route, 405, { error: 'Method Not Allowed' });
    }
    const body = safeJsonParse(req.postData()) || {};
    const userId = String(body.userId || '').trim();
    const password = String(body.password || '');
    if (!userId || !password) {
      return fulfillJson(route, 400, { error: 'Studio User ID and password are required.' });
    }
    return fulfillJson(route, 200, buildMockSession(), { 'Cache-Control': 'no-store' });
  });

  // 4. Auth session (/api/auth/session).
  await context.route('**/api/auth/session', (route) => {
    return fulfillJson(route, 200, buildMockSession(), { 'Cache-Control': 'no-store' });
  });

  // 5. Auth logout (/api/auth/logout).
  await context.route('**/api/auth/logout', (route) => {
    return fulfillJson(route, 200, { ok: true }, { 'Cache-Control': 'no-store' });
  });

  // 6. Admin session (/api/admin/session).
  await context.route('**/api/admin/session', (route) => {
    const method = route.request().method().toUpperCase();
    if (method === 'POST') {
      const body = safeJsonParse(route.request().postData()) || {};
      if (body.secret !== MOCK_ADMIN_SECRET) {
        return fulfillJson(
          route,
          401,
          { error: 'Invalid admin secret key.' },
          { 'Cache-Control': 'no-store' }
        );
      }
      state.adminUnlocked = true;
      return fulfillJson(
        route,
        200,
        { authenticated: true, expiresAt: Date.now() + 3600 * 1000 },
        {
          'Cache-Control': 'no-store',
          'Set-Cookie': 'luminosity_admin_session=e2e-mock; Path=/api/admin; HttpOnly; SameSite=Strict'
        }
      );
    }
    if (method === 'DELETE') {
      state.adminUnlocked = false;
      return fulfillJson(
        route,
        200,
        { authenticated: false },
        { 'Cache-Control': 'no-store' }
      );
    }
    return fulfillJson(route, 405, { error: 'Method Not Allowed' });
  });

  // 7. Admin users (/api/admin/users).
  await context.route('**/api/admin/users', (route) => {
    if (!state.adminUnlocked) {
      return fulfillJson(
        route,
        401,
        { error: 'Admin session expired or invalid.' },
        { 'Cache-Control': 'no-store' }
      );
    }
    const req = route.request();
    const method = req.method().toUpperCase();
    if (method === 'GET') {
      return fulfillJson(route, 200, { users: state.adminUsers }, { 'Cache-Control': 'no-store' });
    }
    const body = safeJsonParse(req.postData()) || {};
    if (method === 'POST') {
      const created = {
        id: `e2e-user-${state.adminUsers.length + 1}`,
        studioUserId: String(body.studioUserId || body.userId || 'new-user').toLowerCase(),
        displayName: String(body.displayName || 'Studio Member'),
        isActive: true,
        createdAt: new Date().toISOString()
      };
      state.adminUsers.push(created);
      return fulfillJson(route, 200, { user: created, users: state.adminUsers }, { 'Cache-Control': 'no-store' });
    }
    if (method === 'PATCH') {
      const targetId = body.id || body.userId;
      const idx = state.adminUsers.findIndex((u) => u.id === targetId || u.studioUserId === targetId);
      if (idx >= 0) {
        state.adminUsers[idx] = { ...state.adminUsers[idx], ...body };
      }
      return fulfillJson(route, 200, { users: state.adminUsers }, { 'Cache-Control': 'no-store' });
    }
    if (method === 'DELETE') {
      const targetId = body.id || body.userId;
      state.adminUsers = state.adminUsers.filter((u) => u.id !== targetId && u.studioUserId !== targetId);
      return fulfillJson(route, 200, { ok: true, users: state.adminUsers }, { 'Cache-Control': 'no-store' });
    }
    return fulfillJson(route, 405, { error: 'Method Not Allowed' });
  });

  // 8. Push API stubs (/api/push/**).
  await context.route('**/api/push/**', (route) => {
    return fulfillJson(route, 200, {
      ok: true,
      subscriptions: [],
      preferences: { enabled: false }
    });
  });

  // 9. Supabase Auth (/auth/v1/**).
  await context.route(`${MOCK_SUPABASE_URL}/auth/v1/**`, (route) => {
    const req = route.request();
    if (req.method().toUpperCase() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS_HEADERS, body: '' });
    }
    const url = new URL(req.url());
    if (url.pathname.endsWith('/user')) {
      return fulfillJson(route, 200, MOCK_USER, CORS_HEADERS);
    }
    return fulfillJson(route, 200, buildMockSession(), CORS_HEADERS);
  });

  // 10. Supabase PostgREST RPC (/rest/v1/rpc/**).
  await context.route(`${MOCK_SUPABASE_URL}/rest/v1/rpc/**`, (route) => {
    const url = new URL(route.request().url());
    const rpcName = url.pathname.replace(/^\/rest\/v1\/rpc\//, '').split('/')[0];
    return handleRpc(route, state, rpcName);
  });

  // 11. Supabase PostgREST tables (/rest/v1/{projects,clients,studio_kv,invoices}**).
  await context.route(`${MOCK_SUPABASE_URL}/rest/v1/*`, (route) => {
    const url = new URL(route.request().url());
    const tableName = url.pathname.replace(/^\/rest\/v1\//, '').split('/')[0];
    return handleRestTable(route, state, tableName, url);
  });

  // 12. Supabase Realtime WebSocket mock.
  if (typeof context.routeWebSocket === 'function') {
    await context.routeWebSocket(`${MOCK_SUPABASE_WSS}/realtime/v1/websocket**`, (ws) => {
      ws.onMessage((message) => {
        if (typeof message !== 'string') return;
        const parsed = safeJsonParse(message);
        if (!parsed || typeof parsed !== 'object') return;
        if (parsed.event === 'heartbeat' || parsed.event === 'phx_join') {
          ws.send(JSON.stringify({
            topic: parsed.topic,
            event: 'phx_reply',
            payload: { status: 'ok', response: {} },
            ref: parsed.ref
          }));
        }
      });
    });
  }

  return { state, mockUser: MOCK_USER };
}

module.exports = {
  MOCK_SUPABASE_URL,
  MOCK_SUPABASE_WSS,
  MOCK_ANON_KEY,
  MOCK_USER,
  MOCK_ADMIN_SECRET,
  createInitialState,
  buildMockSession,
  installE2EMocks
};
