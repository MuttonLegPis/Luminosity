// Vercel Serverless Function: Authenticated Web Push Subscription CRUD
'use strict';

const {
  readJsonBody,
  parseJsonSafe,
  serviceHeaders,
  authenticateRequest
} = require('../_lib/auth');
const {
  MAX_SUBSCRIPTIONS_PER_USER,
  PUSH_SCHEMA_MISSING_CODE,
  PUSH_SCHEMA_MISSING_MESSAGE,
  isSchemaMissingError,
  createSupabaseError,
  getVapidConfig,
  validateSubscriptionInput,
  listUserSubscriptions
} = require('../_lib/push');

function extractQueryEndpoint(req) {
  if (req && req.query && typeof req.query.endpoint === 'string') {
    return req.query.endpoint.trim();
  }
  if (req && typeof req.url === 'string' && req.url.includes('?')) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return String(parsed.searchParams.get('endpoint') || '').trim();
    } catch (_) {
      return '';
    }
  }
  return '';
}

async function handleGet(req, res, auth, fetchImpl) {
  const rows = await listUserSubscriptions(auth.user.id, {
    supabaseConfig: auth.supabaseConfig,
    fetchImpl: fetchImpl
  });
  const endpoints = rows.map(function (row) { return row.endpoint; });
  const queryEndpoint = extractQueryEndpoint(req);

  return res.status(200).json({
    configured: true,
    count: rows.length,
    endpoints: endpoints,
    registered: queryEndpoint ? endpoints.includes(queryEndpoint) : rows.length > 0
  });
}

async function handlePost(req, res, auth, fetchImpl) {
  const body = await readJsonBody(req);
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const validation = validateSubscriptionInput(body);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const sub = validation.subscription;
  const existingRows = await listUserSubscriptions(auth.user.id, {
    supabaseConfig: auth.supabaseConfig,
    fetchImpl: fetchImpl
  });
  const alreadyRegistered = existingRows.some(function (row) {
    return row && row.endpoint === sub.endpoint;
  });
  if (!alreadyRegistered && existingRows.length >= MAX_SUBSCRIPTIONS_PER_USER) {
    return res.status(400).json({
      error: 'Maximum number of push notification devices reached for this account.'
    });
  }

  const doFetch = fetchImpl || fetch;
  const supabaseUrl = auth.supabaseConfig.supabaseUrl;
  const serviceRoleKey = auth.supabaseConfig.serviceRoleKey;

  // Remove any stale cross-user row sharing the exact same browser endpoint (D-09, T-05-05)
  const cleanupRes = await doFetch(
    `${supabaseUrl}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}&user_id=neq.${encodeURIComponent(auth.user.id)}`,
    {
      method: 'DELETE',
      headers: serviceHeaders(serviceRoleKey)
    }
  );

  if (!cleanupRes || !cleanupRes.ok) {
    const errBody = cleanupRes ? await parseJsonSafe(cleanupRes) : null;
    const err = createSupabaseError('cleanupStaleSubscription', cleanupRes, errBody);
    if (isSchemaMissingError(err)) {
      return res.status(503).json({
        error: PUSH_SCHEMA_MISSING_MESSAGE,
        code: PUSH_SCHEMA_MISSING_CODE
      });
    }
    return res.status(502).json({ error: 'Failed to clean up stale device subscription.' });
  }

  // Upsert idempotently on composite primary key (user_id, endpoint)
  const upsertRes = await doFetch(
    `${supabaseUrl}/rest/v1/push_subscriptions?on_conflict=user_id,endpoint`,
    {
      method: 'POST',
      headers: serviceHeaders(serviceRoleKey, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      }),
      body: JSON.stringify({
        user_id: auth.user.id,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        updated_at: new Date().toISOString()
      })
    }
  );

  if (!upsertRes || !upsertRes.ok) {
    const errBody = upsertRes ? await parseJsonSafe(upsertRes) : null;
    const err = createSupabaseError('upsertPushSubscription', upsertRes, errBody);
    if (isSchemaMissingError(err)) {
      return res.status(503).json({
        error: PUSH_SCHEMA_MISSING_MESSAGE,
        code: PUSH_SCHEMA_MISSING_CODE
      });
    }
    return res.status(502).json({ error: 'Failed to save push subscription.' });
  }

  return res.status(200).json({
    registered: true,
    endpoint: sub.endpoint
  });
}

async function handleDelete(req, res, auth, fetchImpl) {
  let endpoint = extractQueryEndpoint(req);

  if (!endpoint) {
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
  }

  if (!endpoint) {
    return res.status(400).json({ error: 'Missing subscription endpoint.' });
  }

  const doFetch = fetchImpl || fetch;
  const supabaseUrl = auth.supabaseConfig.supabaseUrl;
  const serviceRoleKey = auth.supabaseConfig.serviceRoleKey;

  const deleteRes = await doFetch(
    `${supabaseUrl}/rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(auth.user.id)}&endpoint=eq.${encodeURIComponent(endpoint)}`,
    {
      method: 'DELETE',
      headers: serviceHeaders(serviceRoleKey)
    }
  );

  if (!deleteRes || !deleteRes.ok) {
    const errBody = deleteRes ? await parseJsonSafe(deleteRes) : null;
    const err = createSupabaseError('deletePushSubscription', deleteRes, errBody);
    if (isSchemaMissingError(err)) {
      return res.status(503).json({
        error: PUSH_SCHEMA_MISSING_MESSAGE,
        code: PUSH_SCHEMA_MISSING_CODE
      });
    }
    return res.status(502).json({ error: 'Failed to remove push subscription.' });
  }

  return res.status(200).json({
    deleted: true,
    endpoint: endpoint
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const vapid = getVapidConfig();
  if (!vapid.configured) {
    return res.status(503).json({
      configured: false,
      error: 'Web Push is not configured on this server.'
    });
  }

  const method = String((req && req.method) || '').toUpperCase();
  const fetchImpl = (req && typeof req._fetchImpl === 'function') ? req._fetchImpl : fetch;
  const auth = await authenticateRequest(req, {
    fetchImpl: fetchImpl,
    allowInactive: method === 'DELETE'
  });
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  try {
    if (method === 'GET') {
      return await handleGet(req, res, auth, fetchImpl);
    }
    if (method === 'POST') {
      return await handlePost(req, res, auth, fetchImpl);
    }
    if (method === 'DELETE') {
      return await handleDelete(req, res, auth, fetchImpl);
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error('api/push/subscriptions error:', method, (err && err.code) || '', (err && err.message) || err);
    if (isSchemaMissingError(err)) {
      return res.status(503).json({
        error: PUSH_SCHEMA_MISSING_MESSAGE,
        code: PUSH_SCHEMA_MISSING_CODE
      });
    }
    return res.status(502).json({
      error: 'Unable to reach studio push service. Refresh the page or try again.'
    });
  }
};
