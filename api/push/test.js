// Vercel Serverless Function: Authenticated Web Push Test Notification Sender
'use strict';

const { authenticateRequest } = require('../_lib/auth');
const {
  PUSH_SCHEMA_MISSING_CODE,
  PUSH_SCHEMA_MISSING_MESSAGE,
  isSchemaMissingError,
  getVapidConfig,
  buildNotificationPayload,
  sendPushToUser
} = require('../_lib/push');

const TEST_COOLDOWN_MS = 5000;
const MAX_COOLDOWN_ENTRIES = 1000;
const lastTestSentByUser = new Map();

function pruneCooldownMap(now) {
  if (lastTestSentByUser.size < MAX_COOLDOWN_ENTRIES) return;
  for (const entry of lastTestSentByUser.entries()) {
    if (now - entry[1] >= TEST_COOLDOWN_MS) {
      lastTestSentByUser.delete(entry[0]);
    }
  }
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const method = String((req && req.method) || '').toUpperCase();
  if (method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const env = (req && req._env) || process.env;
  const vapid = getVapidConfig(env);
  if (!vapid.configured) {
    return res.status(503).json({
      configured: false,
      error: 'Web Push is not configured on this server.'
    });
  }

  const fetchImpl = (req && typeof req._fetchImpl === 'function') ? req._fetchImpl : fetch;
  const auth = await authenticateRequest(req, {
    fetchImpl: fetchImpl,
    env: env
  });
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const now = (req && typeof req._now === 'number') ? req._now : Date.now();
  const lastSentAt = lastTestSentByUser.get(auth.user.id);
  if (typeof lastSentAt === 'number' && now >= lastSentAt && (now - lastSentAt) < TEST_COOLDOWN_MS) {
    const retryAfterSec = Math.max(1, Math.ceil((TEST_COOLDOWN_MS - (now - lastSentAt)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: 'Please wait a few seconds before sending another test notification.'
    });
  }

  pruneCooldownMap(now);
  lastTestSentByUser.set(auth.user.id, now);

  // D-09: Test sends intentionally bypass reminder type toggles and daily dedupe,
  // and emit a generic privacy-safe payload with no PII or financial balances.
  const payload = buildNotificationPayload({
    alertType: 'test',
    body: 'Luminosity notifications are working',
    url: '/luminosity/tracker',
    tag: 'luminosity-test',
    renotify: true
  });

  try {
    const result = await sendPushToUser({
      userId: auth.user.id,
      payload: payload,
      supabaseConfig: auth.supabaseConfig,
      env: env,
      fetchImpl: fetchImpl,
      webPushClient: req && req._webPushClient
    });

    if (!result || result.configured === false) {
      return res.status(503).json({
        configured: false,
        error: (result && result.error) || 'Web Push is not configured on this server.',
        sent: 0,
        total: 0,
        failed: 0,
        pruned: 0
      });
    }

    if (result.total === 0) {
      return res.status(404).json({
        error: 'No push notification devices are registered for this account.',
        sent: 0,
        total: 0,
        failed: 0,
        pruned: 0
      });
    }

    if (result.sent === 0) {
      return res.status(502).json({
        error: 'Unable to deliver test notification to any registered device.',
        sent: 0,
        total: result.total,
        failed: result.failed,
        pruned: result.pruned
      });
    }

    return res.status(200).json({
      sent: result.sent,
      total: result.total,
      failed: result.failed,
      pruned: result.pruned
    });
  } catch (err) {
    console.error('api/push/test error:', (err && err.code) || '', (err && err.message) || err);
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
}

handler.TEST_COOLDOWN_MS = TEST_COOLDOWN_MS;
handler._resetCooldowns = function () {
  lastTestSentByUser.clear();
};

module.exports = handler;
