// Shared Web Push VAPID Config, Privacy-Safe Payload Builder, and Fan-Out Delivery Service
'use strict';

const net = require('node:net');

const {
  parseJsonSafe,
  serviceHeaders,
  getSupabaseConfig
} = require('./auth');

const DEFAULT_PUSH_TTL_SECONDS = 86400;
const MAX_PUSH_PAYLOAD_BYTES = 4096;
const MAX_PLAINTEXT_PAYLOAD_BYTES = 3850;
const MAX_SUBSCRIPTIONS_PER_USER = 20;
const MAX_ENDPOINT_LENGTH = 2048;
const BASE64URL_RE = /^[A-Za-z0-9_-]+={0,2}$/;
const PRIVATE_HOST_SUFFIX_RE = /\.(localhost|local|internal|home\.arpa)$/i;
const PUSH_SCHEMA_MISSING_CODE = 'PUSH_SCHEMA_MISSING';
const PUSH_SCHEMA_MISSING_MESSAGE = 'Push notifications database table (push_subscriptions) is missing. Run the database/schema.sql migration.';
const SCHEMA_MISSING_MESSAGE_RE = /push_subscriptions.*schema cache|relation.*push_subscriptions.*does not exist/i;

function isSchemaMissingError(input) {
  if (!input || typeof input !== 'object') return false;
  if (input.isSchemaMissing === true) return true;
  const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
  if (code === 'PGRST205' || code === '42P01') return true;
  const message = typeof input.message === 'string' ? input.message : '';
  return SCHEMA_MISSING_MESSAGE_RE.test(message);
}

function createSupabaseError(operation, res, parsedBody) {
  const status = res && typeof res.status === 'number' ? res.status : 0;
  const code = parsedBody && typeof parsedBody.code === 'string' ? parsedBody.code.trim() : '';
  const message = parsedBody && typeof parsedBody.message === 'string'
    ? parsedBody.message.trim()
    : (parsedBody && typeof parsedBody.error === 'string' ? parsedBody.error.trim() : '');

  console.error('Supabase ' + operation + ' error:', status, code, message);

  const err = new Error('Supabase ' + operation + ' failed (' + (status || 'network error') + ').');
  err.statusCode = status;
  err.code = code;
  err.isSchemaMissing = isSchemaMissingError({
    statusCode: status,
    code: code,
    message: message
  });
  return err;
}

const ALERT_TITLES = {
  shoot: 'Shoot Reminder',
  payment: 'Payment Due',
  test: 'Test Notification'
};

function getVapidConfig(env) {
  const source = env || process.env;
  const publicKey = String(source.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(source.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(source.VAPID_SUBJECT || '').trim();
  const configured = Boolean(publicKey && privateKey && subject);

  return {
    publicKey: publicKey,
    privateKey: privateKey,
    subject: subject,
    configured: configured
  };
}

function validateSubscriptionInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid push subscription payload.' };
  }

  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
  const keys = body.keys && typeof body.keys === 'object' ? body.keys : null;
  const p256dh = typeof (keys ? keys.p256dh : body.p256dh) === 'string'
    ? String(keys ? keys.p256dh : body.p256dh).trim()
    : '';
  const auth = typeof (keys ? keys.auth : body.auth) === 'string'
    ? String(keys ? keys.auth : body.auth).trim()
    : '';

  if (
    !endpoint ||
    endpoint.length > MAX_ENDPOINT_LENGTH ||
    /[\u0000-\u001f\u007f\s]/.test(endpoint) ||
    !/^https:\/\//.test(endpoint)
  ) {
    return { valid: false, error: 'Push subscription endpoint must be a valid HTTPS URL.' };
  }

  const rawAuthority = endpoint.slice('https://'.length).split(/[/?#]/)[0];
  if (!rawAuthority || rawAuthority.includes('@')) {
    return { valid: false, error: 'Push subscription endpoint must be a valid public HTTPS push service URL.' };
  }

  let parsedUrl = null;
  try {
    parsedUrl = new URL(endpoint);
  } catch (_) {
    parsedUrl = null;
  }

  if (!parsedUrl || parsedUrl.protocol !== 'https:' || !parsedUrl.hostname) {
    return { valid: false, error: 'Push subscription endpoint must use HTTPS.' };
  }

  if (
    parsedUrl.username ||
    parsedUrl.password ||
    (parsedUrl.port && parsedUrl.port !== '443')
  ) {
    return { valid: false, error: 'Push subscription endpoint must be a valid public HTTPS push service URL.' };
  }

  const rawHost = parsedUrl.hostname.toLowerCase();
  const strippedBrackets = rawHost.startsWith('[') && rawHost.endsWith(']')
    ? rawHost.slice(1, -1)
    : rawHost;
  const host = strippedBrackets.endsWith('.') ? strippedBrackets.slice(0, -1) : strippedBrackets;
  const hostLabels = host.split('.');

  if (
    !host ||
    net.isIP(strippedBrackets) !== 0 ||
    net.isIP(host) !== 0 ||
    hostLabels.length < 2 ||
    hostLabels.some(function (label) { return !label; }) ||
    host === 'localhost' ||
    PRIVATE_HOST_SUFFIX_RE.test(host)
  ) {
    return { valid: false, error: 'Push subscription endpoint must be a valid public HTTPS push service URL.' };
  }

  if (p256dh.length < 16 || p256dh.length > 256 || !BASE64URL_RE.test(p256dh)) {
    return { valid: false, error: 'Invalid push subscription p256dh key.' };
  }

  if (auth.length < 8 || auth.length > 128 || !BASE64URL_RE.test(auth)) {
    return { valid: false, error: 'Invalid push subscription auth key.' };
  }

  return {
    valid: true,
    subscription: {
      endpoint: endpoint,
      p256dh: p256dh,
      auth: auth
    }
  };
}

function sanitizeRelativeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/luminosity/tracker';
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.startsWith('/') || /^\/[\/\\]/.test(trimmed)) {
    return '/luminosity/tracker';
  }
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) {
    return '/luminosity/tracker';
  }
  try {
    const sentinel = 'https://luminosity.local';
    const parsed = new URL(trimmed, sentinel);
    if (parsed.origin !== sentinel || !parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
      return '/luminosity/tracker';
    }
    const normalized = (parsed.pathname + parsed.search + parsed.hash).slice(0, 512);
    if (normalized.startsWith('//') || new URL(normalized, sentinel).origin !== sentinel) {
      return '/luminosity/tracker';
    }
    return normalized;
  } catch (_) {
    return '/luminosity/tracker';
  }
}

function truncateStringToFit(payload, field, maxBytes) {
  const original = String(payload[field] || '');
  if (!original) return;

  const chars = Array.from(original);
  let low = 0;
  let high = chars.length;

  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    payload[field] = mid === chars.length ? original : `${chars.slice(0, mid).join('')}…`;
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') <= maxBytes) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  if (low === 0) {
    payload[field] = '';
  } else {
    payload[field] = low === chars.length ? original : `${chars.slice(0, low).join('')}…`;
  }
}

function buildNotificationPayload(input) {
  const src = input && typeof input === 'object' ? input : {};
  const rawType = typeof src.alertType === 'string' ? src.alertType.trim().toLowerCase() : '';
  const alertType = Object.prototype.hasOwnProperty.call(ALERT_TITLES, rawType) ? rawType : 'general';

  const defaultTitle = ALERT_TITLES[alertType] || 'Luminosity';
  const explicitTitle = typeof src.title === 'string' ? src.title.trim() : '';
  const title = explicitTitle ? explicitTitle.slice(0, 120) : defaultTitle;

  const projectTitle = typeof src.projectTitle === 'string' ? src.projectTitle.trim() : '';
  const statusText = typeof src.statusText === 'string' ? src.statusText.trim() : '';
  const explicitBody = typeof src.body === 'string' ? src.body.trim() : '';

  let body = '';
  if (projectTitle && statusText) {
    body = `${projectTitle} — ${statusText}`;
  } else if (projectTitle) {
    body = projectTitle;
  } else if (explicitBody) {
    body = explicitBody;
  } else if (alertType === 'test') {
    body = 'Device notifications are working';
  } else {
    body = 'You have a studio reminder';
  }

  const tag = typeof src.tag === 'string' && src.tag.trim()
    ? src.tag.trim().slice(0, 120)
    : `luminosity-${alertType}`;
  const projectId = src.projectId !== undefined && src.projectId !== null
    ? String(src.projectId).trim().slice(0, 128)
    : '';
  const safeUrl = sanitizeRelativeUrl(src.url);

  const payload = {
    title: title,
    body: body,
    icon: '/luminosity/images/icons/icon-192.png',
    badge: '/luminosity/images/icons/badge-72.png',
    tag: tag,
    renotify: Boolean(src.renotify),
    data: {
      url: safeUrl,
      projectId: projectId,
      alertType: alertType
    }
  };

  let serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PLAINTEXT_PAYLOAD_BYTES) {
    truncateStringToFit(payload, 'body', MAX_PLAINTEXT_PAYLOAD_BYTES);
    serialized = JSON.stringify(payload);
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PLAINTEXT_PAYLOAD_BYTES) {
    truncateStringToFit(payload, 'title', MAX_PLAINTEXT_PAYLOAD_BYTES);
    serialized = JSON.stringify(payload);
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PLAINTEXT_PAYLOAD_BYTES) {
    truncateStringToFit(payload, 'tag', MAX_PLAINTEXT_PAYLOAD_BYTES);
    serialized = JSON.stringify(payload);
  }

  return {
    payload: payload,
    serialized: serialized,
    byteLength: Buffer.byteLength(serialized, 'utf8')
  };
}

async function listUserSubscriptions(userId, options) {
  const opts = options || {};
  const doFetch = opts.fetchImpl || fetch;
  const cfg = opts.supabaseConfig || getSupabaseConfig(opts.env);

  if (!cfg.supabaseUrl || !cfg.serviceRoleKey) {
    throw new Error('Supabase service configuration is missing.');
  }
  if (!userId) {
    return [];
  }

  const res = await doFetch(
    `${cfg.supabaseUrl}/rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=user_id,endpoint,p256dh,auth,created_at,updated_at&order=created_at.asc,endpoint.asc`,
    {
      method: 'GET',
      headers: serviceHeaders(cfg.serviceRoleKey)
    }
  );

  if (!res || !res.ok) {
    const errBody = res ? await parseJsonSafe(res) : null;
    throw createSupabaseError('listUserSubscriptions', res, errBody);
  }

  const rows = await parseJsonSafe(res);
  return Array.isArray(rows) ? rows : [];
}

async function pruneSubscription(userId, endpoint, options) {
  const opts = options || {};
  const doFetch = opts.fetchImpl || fetch;
  const cfg = opts.supabaseConfig || getSupabaseConfig(opts.env);

  if (!cfg.supabaseUrl || !cfg.serviceRoleKey || !userId || !endpoint) {
    return false;
  }

  const res = await doFetch(
    `${cfg.supabaseUrl}/rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(userId)}&endpoint=eq.${encodeURIComponent(endpoint)}`,
    {
      method: 'DELETE',
      headers: serviceHeaders(cfg.serviceRoleKey)
    }
  );

  return Boolean(res && res.ok);
}

async function sendPushToUser(params) {
  const opts = params || {};
  const userId = opts.userId;
  const vapid = getVapidConfig(opts.env);

  if (!vapid.configured) {
    return {
      configured: false,
      total: 0,
      sent: 0,
      failed: 0,
      pruned: 0,
      results: [],
      error: 'Web Push is not configured on this server.'
    };
  }

  const webPush = opts.webPushClient || require('web-push');
  const rawTtl = Number(opts.ttlSeconds);
  const ttl = Number.isFinite(rawTtl) && rawTtl > 0
    ? Math.floor(rawTtl)
    : DEFAULT_PUSH_TTL_SECONDS;

  let serializedPayload = '';
  if (
    opts.payload &&
    typeof opts.payload === 'object' &&
    typeof opts.payload.serialized === 'string' &&
    Buffer.byteLength(opts.payload.serialized, 'utf8') <= MAX_PLAINTEXT_PAYLOAD_BYTES
  ) {
    serializedPayload = opts.payload.serialized;
  } else {
    serializedPayload = buildNotificationPayload(opts.payload || {}).serialized;
  }

  const subscriptions = await listUserSubscriptions(userId, {
    supabaseConfig: opts.supabaseConfig,
    env: opts.env,
    fetchImpl: opts.fetchImpl
  });

  if (subscriptions.length === 0) {
    return {
      configured: true,
      total: 0,
      sent: 0,
      failed: 0,
      pruned: 0,
      results: []
    };
  }

  const sendOptions = {
    TTL: ttl,
    vapidDetails: {
      subject: vapid.subject,
      publicKey: vapid.publicKey,
      privateKey: vapid.privateKey
    }
  };

  const settled = await Promise.allSettled(
    subscriptions.map(async function (row) {
      const rowCheck = validateSubscriptionInput({
        endpoint: row.endpoint,
        p256dh: row.p256dh,
        auth: row.auth
      });
      if (!rowCheck.valid) {
        console.warn('Web Push skipped invalid subscription endpoint from database.');
        return {
          endpoint: row.endpoint,
          status: 'failed',
          statusCode: 0,
          pruned: false,
          error: 'invalid_endpoint'
        };
      }

      const pushSubscription = {
        endpoint: rowCheck.subscription.endpoint,
        keys: {
          p256dh: rowCheck.subscription.p256dh,
          auth: rowCheck.subscription.auth
        }
      };

      try {
        const delivery = await webPush.sendNotification(
          pushSubscription,
          serializedPayload,
          sendOptions
        );
        return {
          endpoint: row.endpoint,
          status: 'sent',
          statusCode: (delivery && delivery.statusCode) || 201
        };
      } catch (err) {
        const statusCode = Number(err && err.statusCode) || 0;
        if (statusCode === 404 || statusCode === 410) {
          let prunedOk = false;
          try {
            prunedOk = await pruneSubscription(userId, row.endpoint, {
              supabaseConfig: opts.supabaseConfig,
              env: opts.env,
              fetchImpl: opts.fetchImpl
            });
          } catch (_) {
            prunedOk = false;
          }
          if (prunedOk) {
            return {
              endpoint: row.endpoint,
              status: 'pruned',
              statusCode: statusCode,
              pruned: true
            };
          }
          console.warn('Web Push stale endpoint prune failed:', statusCode);
          return {
            endpoint: row.endpoint,
            status: 'failed',
            statusCode: statusCode,
            pruned: false,
            pruneFailed: true
          };
        }

        console.warn(
          'Web Push sendNotification error:',
          statusCode,
          err && err.message ? err.message : 'unknown'
        );
        return {
          endpoint: row.endpoint,
          status: 'failed',
          statusCode: statusCode,
          pruned: false
        };
      }
    })
  );

  let sent = 0;
  let failed = 0;
  let pruned = 0;
  const results = settled.map(function (entry, idx) {
    if (entry.status === 'fulfilled' && entry.value) {
      const item = entry.value;
      if (item.status === 'sent') sent += 1;
      else if (item.status === 'pruned') pruned += 1;
      else failed += 1;
      return item;
    }

    failed += 1;
    return {
      endpoint: subscriptions[idx] ? subscriptions[idx].endpoint : '',
      status: 'failed',
      statusCode: 0,
      pruned: false
    };
  });

  return {
    configured: true,
    total: subscriptions.length,
    sent: sent,
    failed: failed,
    pruned: pruned,
    results: results
  };
}

module.exports = {
  DEFAULT_PUSH_TTL_SECONDS: DEFAULT_PUSH_TTL_SECONDS,
  MAX_PUSH_PAYLOAD_BYTES: MAX_PUSH_PAYLOAD_BYTES,
  MAX_PLAINTEXT_PAYLOAD_BYTES: MAX_PLAINTEXT_PAYLOAD_BYTES,
  MAX_SUBSCRIPTIONS_PER_USER: MAX_SUBSCRIPTIONS_PER_USER,
  PUSH_SCHEMA_MISSING_CODE: PUSH_SCHEMA_MISSING_CODE,
  PUSH_SCHEMA_MISSING_MESSAGE: PUSH_SCHEMA_MISSING_MESSAGE,
  isSchemaMissingError: isSchemaMissingError,
  createSupabaseError: createSupabaseError,
  getVapidConfig: getVapidConfig,
  validateSubscriptionInput: validateSubscriptionInput,
  sanitizeRelativeUrl: sanitizeRelativeUrl,
  buildNotificationPayload: buildNotificationPayload,
  listUserSubscriptions: listUserSubscriptions,
  pruneSubscription: pruneSubscription,
  sendPushToUser: sendPushToUser
};
