// Vercel Serverless Function: Authenticated Web Push Reminder Preferences
//
// Persists per-user notification preferences in public.studio_kv under
// (user_id, key = 'push:prefs') as a JSON string containing
// { shoot, payment, timezone, updatedAt }.
// Intentionally isolated from luminosity/scripts/tracker/state.js's 'reminders:prefs'
// key ({ leadDays, dismissed }) to avoid client full-row overwrites.
// The Phase 7 scheduled push dispatcher reads 'push:prefs' using the
// Supabase service role to enforce per-type opt-outs and IANA timezones.
'use strict';

const {
  readJsonBody,
  parseJsonSafe,
  serviceHeaders,
  authenticateRequest
} = require('../_lib/auth');

const PREFS_KV_KEY = 'push:prefs';
const MAX_TIMEZONE_LENGTH = 128;
const MAX_PREFS_VALUE_BYTES = 16384;

function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch (_) {
    return false;
  }
}

function parseStoredPrefsObject(rows) {
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0]) {
    return {};
  }
  const rawValue = rows[0].value;
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return {};
  }
  try {
    const parsed = JSON.parse(rawValue);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch (_) {
    // Treat corrupted JSON as empty so user can cleanly recover via PUT
  }
  return {};
}

function toPublicPrefs(stored) {
  const src = stored && typeof stored === 'object' ? stored : {};
  return {
    shoot: typeof src.shoot === 'boolean' ? src.shoot : true,
    payment: typeof src.payment === 'boolean' ? src.payment : true,
    timezone: (typeof src.timezone === 'string' && src.timezone.trim()) ? src.timezone.trim() : null
  };
}

function validatePrefsPatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid JSON request body.' };
  }

  const patch = {};

  if (Object.prototype.hasOwnProperty.call(body, 'shoot')) {
    if (typeof body.shoot !== 'boolean') {
      return { valid: false, error: 'shoot must be a boolean.' };
    }
    patch.shoot = body.shoot;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'payment')) {
    if (typeof body.payment !== 'boolean') {
      return { valid: false, error: 'payment must be a boolean.' };
    }
    patch.payment = body.payment;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'timezone')) {
    if (body.timezone === null || body.timezone === '') {
      patch.timezone = null;
    } else if (typeof body.timezone === 'string') {
      const tz = body.timezone.trim();
      if (!tz) {
        patch.timezone = null;
      } else if (tz.length > MAX_TIMEZONE_LENGTH || !isValidTimeZone(tz)) {
        return { valid: false, error: 'Invalid IANA timezone.' };
      } else {
        patch.timezone = tz;
      }
    } else {
      return { valid: false, error: 'timezone must be a valid IANA timezone string or null.' };
    }
  }

  return { valid: true, patch: patch };
}

async function fetchStoredPrefs(auth, fetchImpl) {
  const supabaseUrl = auth.supabaseConfig.supabaseUrl;
  const serviceRoleKey = auth.supabaseConfig.serviceRoleKey;

  const getRes = await fetchImpl(
    `${supabaseUrl}/rest/v1/studio_kv?user_id=eq.${encodeURIComponent(auth.user.id)}&key=eq.${encodeURIComponent(PREFS_KV_KEY)}&select=value&limit=1`,
    {
      method: 'GET',
      headers: serviceHeaders(serviceRoleKey)
    }
  );

  if (!getRes || !getRes.ok) {
    throw new Error('Failed to load reminder preferences.');
  }

  const rows = await parseJsonSafe(getRes);
  return parseStoredPrefsObject(rows);
}

async function handleGet(res, auth, fetchImpl) {
  const stored = await fetchStoredPrefs(auth, fetchImpl);
  return res.status(200).json(toPublicPrefs(stored));
}

async function handlePut(req, res, auth, fetchImpl) {
  const body = await readJsonBody(req);
  const validation = validatePrefsPatch(body);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const existing = await fetchStoredPrefs(auth, fetchImpl);
  const currentPublic = toPublicPrefs(existing);
  const nowIso = new Date().toISOString();

  // Preserve any existing or forward-compatible fields stored under 'push:prefs'
  const nextStored = Object.assign({}, existing, {
    shoot: Object.prototype.hasOwnProperty.call(validation.patch, 'shoot')
      ? validation.patch.shoot
      : currentPublic.shoot,
    payment: Object.prototype.hasOwnProperty.call(validation.patch, 'payment')
      ? validation.patch.payment
      : currentPublic.payment,
    timezone: Object.prototype.hasOwnProperty.call(validation.patch, 'timezone')
      ? validation.patch.timezone
      : currentPublic.timezone,
    updatedAt: nowIso
  });

  const serializedValue = JSON.stringify(nextStored);
  if (Buffer.byteLength(serializedValue, 'utf8') > MAX_PREFS_VALUE_BYTES) {
    return res.status(400).json({ error: 'Preferences payload exceeds maximum allowed size.' });
  }

  const supabaseUrl = auth.supabaseConfig.supabaseUrl;
  const serviceRoleKey = auth.supabaseConfig.serviceRoleKey;

  const upsertRes = await fetchImpl(
    `${supabaseUrl}/rest/v1/studio_kv?on_conflict=user_id,key`,
    {
      method: 'POST',
      headers: serviceHeaders(serviceRoleKey, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      }),
      body: JSON.stringify({
        user_id: auth.user.id,
        key: PREFS_KV_KEY,
        value: serializedValue,
        updated_at: nowIso
      })
    }
  );

  if (!upsertRes || !upsertRes.ok) {
    return res.status(502).json({ error: 'Failed to save reminder preferences.' });
  }

  return res.status(200).json(toPublicPrefs(nextStored));
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const method = String((req && req.method) || '').toUpperCase();
  if (method !== 'GET' && method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const env = (req && req._env) || process.env;
  const fetchImpl = (req && typeof req._fetchImpl === 'function') ? req._fetchImpl : fetch;
  const auth = await authenticateRequest(req, {
    fetchImpl: fetchImpl,
    env: env
  });
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  try {
    if (method === 'GET') {
      return await handleGet(res, auth, fetchImpl);
    }
    return await handlePut(req, res, auth, fetchImpl);
  } catch (_) {
    return res.status(502).json({
      error: 'Unable to reach studio preferences service. Refresh the page or try again.'
    });
  }
}

handler.PREFS_KV_KEY = PREFS_KV_KEY;

module.exports = handler;
