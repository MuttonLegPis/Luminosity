// Vercel Serverless Function: Daily Scheduled Web Push Dispatcher (Vercel Cron)
'use strict';

const crypto = require('node:crypto');

const {
  parseJsonSafe,
  serviceHeaders,
  getSupabaseConfig,
  getBearerToken
} = require('../_lib/auth');
const {
  PUSH_SCHEMA_MISSING_CODE,
  PUSH_SCHEMA_MISSING_MESSAGE,
  isSchemaMissingError,
  createSupabaseError,
  getVapidConfig,
  sendPushToUser
} = require('../_lib/push');
const {
  getLocalDateInTimeZone,
  normalizeReminderPrefs,
  normalizePushPrefs,
  evaluateShootReminders,
  evaluatePaymentAlerts,
  buildAlertPayload,
  claimDispatchSlot,
  releaseDispatchSlot
} = require('../_lib/push-dispatch');
const lockout = require('../_lib/lockout');

function sha256Digest(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function isValidCronSecret(provided, expected) {
  if (typeof provided !== 'string' || !provided || typeof expected !== 'string' || !expected) {
    return false;
  }
  return crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(expected));
}

async function fetchSubscribedUserIds(cfg, fetchImpl) {
  const res = await fetchImpl(
    `${cfg.supabaseUrl}/rest/v1/push_subscriptions?select=user_id`,
    {
      method: 'GET',
      headers: serviceHeaders(cfg.serviceRoleKey)
    }
  );
  if (!res || !res.ok) {
    const errBody = res ? await parseJsonSafe(res) : null;
    throw createSupabaseError('fetchSubscribedUserIds', res, errBody);
  }
  const rows = await parseJsonSafe(res);
  if (!Array.isArray(rows)) return [];
  const seen = new Set();
  const ids = [];
  for (let i = 0; i < rows.length; i += 1) {
    const uid = rows[i] && typeof rows[i].user_id === 'string' ? rows[i].user_id.trim() : '';
    if (uid && !seen.has(uid)) {
      seen.add(uid);
      ids.push(uid);
    }
  }
  return ids;
}

async function isUserProfileActive(userId, cfg, fetchImpl) {
  const res = await fetchImpl(
    `${cfg.supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}&select=is_active&limit=1`,
    {
      method: 'GET',
      headers: serviceHeaders(cfg.serviceRoleKey)
    }
  );
  if (!res || !res.ok) {
    return false;
  }
  const rows = await parseJsonSafe(res);
  if (!Array.isArray(rows)) {
    return false;
  }
  if (rows.length === 0) {
    return true;
  }
  return rows[0].is_active !== false;
}

async function fetchUserKvPrefs(userId, cfg, fetchImpl) {
  const res = await fetchImpl(
    `${cfg.supabaseUrl}/rest/v1/studio_kv?user_id=eq.${encodeURIComponent(userId)}&key=in.(push:prefs,reminders:prefs)&select=key,value`,
    {
      method: 'GET',
      headers: serviceHeaders(cfg.serviceRoleKey)
    }
  );
  if (!res || !res.ok) {
    const errBody = res ? await parseJsonSafe(res) : null;
    throw createSupabaseError('fetchUserKvPrefs', res, errBody);
  }
  const rows = await parseJsonSafe(res);
  const map = {};
  if (Array.isArray(rows)) {
    for (let i = 0; i < rows.length; i += 1) {
      if (rows[i] && typeof rows[i].key === 'string') {
        map[rows[i].key] = rows[i].value;
      }
    }
  }
  return {
    pushPrefs: normalizePushPrefs(map['push:prefs']),
    reminderPrefs: normalizeReminderPrefs(map['reminders:prefs'])
  };
}

async function fetchUserProjects(userId, cfg, fetchImpl) {
  const res = await fetchImpl(
    `${cfg.supabaseUrl}/rest/v1/projects?user_id=eq.${encodeURIComponent(userId)}&select=id,title,start_date,end_date,status,payment,payment_records`,
    {
      method: 'GET',
      headers: serviceHeaders(cfg.serviceRoleKey)
    }
  );
  if (!res || !res.ok) {
    const errBody = res ? await parseJsonSafe(res) : null;
    throw createSupabaseError('fetchUserProjects', res, errBody);
  }
  const rows = await parseJsonSafe(res);
  return Array.isArray(rows) ? rows : [];
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const method = String((req && req.method) || '').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const env = (req && req._env) || process.env;
  const cronSecret = String(env.CRON_SECRET || '').trim();
  if (!cronSecret) {
    return res.status(500).json({ error: 'CRON_SECRET is not configured on this server.' });
  }

  const providedToken = getBearerToken(req);
  if (!isValidCronSecret(providedToken, cronSecret)) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }

  const vapid = getVapidConfig(env);
  if (!vapid.configured) {
    return res.status(503).json({
      configured: false,
      error: 'Web Push is not configured on this server.'
    });
  }

  const cfg = getSupabaseConfig(env);
  if (!cfg.supabaseUrl || !cfg.serviceRoleKey) {
    return res.status(500).json({ error: 'Supabase service configuration is missing.' });
  }

  const fetchImpl = (req && typeof req._fetchImpl === 'function') ? req._fetchImpl : fetch;
  const webPushClient = req && req._webPushClient;
  const nowDate = (req && req._now !== undefined) ? new Date(req._now) : new Date();

  let userIds = [];
  try {
    userIds = await fetchSubscribedUserIds(cfg, fetchImpl);
  } catch (err) {
    console.error('api/push/dispatch load users error:', (err && err.code) || '', (err && err.message) || err);
    if (isSchemaMissingError(err)) {
      return res.status(503).json({
        error: PUSH_SCHEMA_MISSING_MESSAGE,
        code: PUSH_SCHEMA_MISSING_CODE
      });
    }
    return res.status(502).json({ error: 'Unable to load push subscribers.' });
  }

  const lockoutsPruned = await lockout.pruneStaleLockouts(cfg.supabaseUrl, cfg.serviceRoleKey, {
    fetchImpl: fetchImpl
  });

  const summary = {
    ok: true,
    usersProcessed: 0,
    usersSkipped: 0,
    claimed: 0,
    sent: 0,
    duplicates: 0,
    failed: 0,
    pruned: 0,
    lockoutsPruned: lockoutsPruned,
    errors: 0
  };

  for (let i = 0; i < userIds.length; i += 1) {
    const userId = userIds[i];
    try {
      const active = await isUserProfileActive(userId, cfg, fetchImpl);
      if (!active) {
        summary.usersSkipped += 1;
        continue;
      }

      const prefs = await fetchUserKvPrefs(userId, cfg, fetchImpl);
      const pushPrefs = prefs.pushPrefs;
      const reminderPrefs = prefs.reminderPrefs;

      if (!pushPrefs.shoot && !pushPrefs.payment) {
        summary.usersSkipped += 1;
        continue;
      }

      const projects = await fetchUserProjects(userId, cfg, fetchImpl);
      const localDate = getLocalDateInTimeZone(nowDate, pushPrefs.timezone);

      const candidates = [];
      if (pushPrefs.shoot) {
        const shootAlerts = evaluateShootReminders(projects, reminderPrefs, localDate);
        for (let s = 0; s < shootAlerts.length; s += 1) {
          candidates.push({ alertType: 'shoot', entry: shootAlerts[s] });
        }
      }
      if (pushPrefs.payment) {
        const paymentAlerts = evaluatePaymentAlerts(projects, localDate);
        for (let p = 0; p < paymentAlerts.length; p += 1) {
          candidates.push({ alertType: 'payment', entry: paymentAlerts[p] });
        }
      }

      summary.usersProcessed += 1;

      for (let c = 0; c < candidates.length; c += 1) {
        const item = candidates[c];
        const claimStatus = await claimDispatchSlot({
          userId: userId,
          projectId: item.entry.projectId,
          alertType: item.alertType,
          localDate: localDate,
          supabaseConfig: cfg,
          env: env,
          fetchImpl: fetchImpl
        });

        if (claimStatus === 'duplicate') {
          summary.duplicates += 1;
          continue;
        }

        summary.claimed += 1;
        const payload = buildAlertPayload(item.alertType, item.entry);
        const result = await sendPushToUser({
          userId: userId,
          payload: payload,
          supabaseConfig: cfg,
          env: env,
          fetchImpl: fetchImpl,
          webPushClient: webPushClient
        });

        summary.sent += result.sent || 0;
        summary.failed += result.failed || 0;
        summary.pruned += result.pruned || 0;

        if ((result.sent || 0) === 0 && (result.failed || 0) > 0 && (result.pruned || 0) === 0) {
          await releaseDispatchSlot({
            userId: userId,
            projectId: item.entry.projectId,
            alertType: item.alertType,
            localDate: localDate,
            supabaseConfig: cfg,
            env: env,
            fetchImpl: fetchImpl
          });
        }
      }
    } catch (err) {
      summary.errors += 1;
      console.error('api/push/dispatch user error:', userId, (err && err.message) || err);
    }
  }

  return res.status(200).json(summary);
}

module.exports = handler;
