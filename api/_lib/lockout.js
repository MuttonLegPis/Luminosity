// Shared Supabase-backed brute-force lockout throttling helper
'use strict';

const { serviceHeaders, parseJsonSafe } = require('./auth');

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 900;
const WINDOW_SECONDS = 900;
const STALE_LOCKOUT_SECONDS = 86400;

function getHeaderCaseInsensitive(headers, targetName) {
  if (!headers || typeof headers !== 'object') return '';
  const lowerTarget = String(targetName || '').toLowerCase();
  for (const key of Object.keys(headers)) {
    if (String(key).toLowerCase() === lowerTarget) {
      const val = headers[key];
      return Array.isArray(val) ? String(val[0] || '') : String(val || '');
    }
  }
  return '';
}

function bucketIpv6To64(ip) {
  const withoutZone = ip.split('%')[0];
  const halves = withoutZone.split('::');
  if (halves.length > 2) return ip.slice(0, 64);

  let groups;
  if (halves.length === 2) {
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves[1] ? halves[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 0) return ip.slice(0, 64);
    groups = left.concat(new Array(missing).fill('0'), right);
  } else {
    groups = withoutZone.split(':');
  }

  if (groups.length !== 8) return ip.slice(0, 64);
  for (let i = 0; i < groups.length; i += 1) {
    if (!/^[0-9a-f]{1,4}$/.test(groups[i])) return ip.slice(0, 64);
  }

  const prefix = groups
    .slice(0, 4)
    .map(function (h) { return parseInt(h, 16).toString(16); })
    .join(':');
  return `${prefix}::/64`;
}

function getClientIp(req) {
  const headers = (req && req.headers) || {};
  const raw =
    getHeaderCaseInsensitive(headers, 'x-vercel-forwarded-for') ||
    getHeaderCaseInsensitive(headers, 'x-forwarded-for') ||
    getHeaderCaseInsensitive(headers, 'x-real-ip') ||
    (req && req.socket && req.socket.remoteAddress) ||
    '';
  const first = String(raw).split(',')[0].trim().toLowerCase();
  const normalized = first.startsWith('::ffff:') ? first.slice(7) : first;
  if (!normalized) return 'unknown';
  const bucketed = normalized.includes(':') ? bucketIpv6To64(normalized) : normalized;
  return bucketed.slice(0, 64);
}

function buildLockKey(scope, identifier, req) {
  const normalizedScope = String(scope || '').trim().toLowerCase().slice(0, 64);
  const normalizedId = String(identifier || '').trim().toLowerCase().slice(0, 64);
  return `${normalizedScope}:${normalizedId}:${getClientIp(req)}`;
}

function formatLockoutError(retryAfterSeconds) {
  const mins = Math.max(1, Math.ceil((Number(retryAfterSeconds) || 60) / 60));
  return 'Too many failed attempts. Try again in ' + mins + (mins === 1 ? ' minute.' : ' minutes.');
}

async function checkLockout(supabaseUrl, serviceRoleKey, lockKey, fetchImpl) {
  if (!supabaseUrl || !serviceRoleKey || !lockKey) {
    console.warn('Lockout check skipped: missing Supabase credentials or lock key.');
    return { locked: false, retryAfter: 0 };
  }

  const doFetch = fetchImpl || fetch;
  let res = null;
  try {
    res = await doFetch(
      `${supabaseUrl}/rest/v1/auth_lockouts?lock_key=eq.${encodeURIComponent(lockKey)}&select=failed_attempts,locked_until&limit=1`,
      {
        method: 'GET',
        headers: serviceHeaders(serviceRoleKey)
      }
    );
  } catch (err) {
    console.error('Lockout check error:', err && err.message ? err.message : err);
    return { locked: false, retryAfter: 0 };
  }

  if (!res || !res.ok) {
    const errBody = res ? await parseJsonSafe(res) : null;
    console.error('Lockout check error:', res ? res.status : 'no response', errBody);
    return { locked: false, retryAfter: 0 };
  }

  const rows = await parseJsonSafe(res);
  if (Array.isArray(rows) && rows.length > 0 && rows[0] && rows[0].locked_until) {
    const lockedMs = Date.parse(rows[0].locked_until);
    const nowMs = Date.now();
    if (Number.isFinite(lockedMs) && lockedMs > nowMs) {
      return {
        locked: true,
        retryAfter: Math.max(1, Math.ceil((lockedMs - nowMs) / 1000))
      };
    }
  }

  return { locked: false, retryAfter: 0 };
}

async function recordFailure(supabaseUrl, serviceRoleKey, lockKey, options) {
  if (!supabaseUrl || !serviceRoleKey || !lockKey) {
    console.warn('Lockout record skipped: missing Supabase credentials or lock key.');
    return { recorded: false, locked: false, retryAfter: 0 };
  }

  const opts = typeof options === 'function' ? { fetchImpl: options } : (options || {});
  const doFetch = opts.fetchImpl || fetch;
  const maxAttempts = typeof opts.maxAttempts === 'number' ? opts.maxAttempts : MAX_FAILED_ATTEMPTS;
  const windowSeconds = typeof opts.windowSeconds === 'number' ? opts.windowSeconds : WINDOW_SECONDS;
  const lockoutSeconds = typeof opts.lockoutSeconds === 'number' ? opts.lockoutSeconds : LOCKOUT_SECONDS;

  let res = null;
  try {
    res = await doFetch(`${supabaseUrl}/rest/v1/rpc/record_auth_failure`, {
      method: 'POST',
      headers: serviceHeaders(serviceRoleKey, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        p_lock_key: lockKey,
        p_max_attempts: maxAttempts,
        p_window_seconds: windowSeconds,
        p_lockout_seconds: lockoutSeconds
      })
    });
  } catch (err) {
    console.error('Lockout record error:', err && err.message ? err.message : err);
    return { recorded: false, locked: false, retryAfter: 0 };
  }

  if (!res || !res.ok) {
    const errBody = res ? await parseJsonSafe(res) : null;
    console.error('Lockout record error:', res ? res.status : 'no response', errBody);
    return { recorded: false, locked: false, retryAfter: 0 };
  }

  const data = await parseJsonSafe(res);
  const row = Array.isArray(data) ? data[0] : data;
  const failedAttempts = Number(row && row.failed_attempts) || 0;
  const retryAfter = Math.max(0, Number(row && row.retry_after_seconds) || 0);

  return {
    recorded: true,
    failedAttempts: failedAttempts,
    locked: retryAfter > 0,
    retryAfter: retryAfter
  };
}

async function reserveAttempt(supabaseUrl, serviceRoleKey, lockKey, options) {
  if (!supabaseUrl || !serviceRoleKey || !lockKey) {
    console.warn('Lockout reserve skipped: missing Supabase credentials or lock key.');
    return { reserved: false, allowed: true, failedAttempts: 0, locked: false, retryAfter: 0 };
  }

  const opts = typeof options === 'function' ? { fetchImpl: options } : (options || {});
  const doFetch = opts.fetchImpl || fetch;
  const maxAttempts = typeof opts.maxAttempts === 'number' ? opts.maxAttempts : MAX_FAILED_ATTEMPTS;
  const windowSeconds = typeof opts.windowSeconds === 'number' ? opts.windowSeconds : WINDOW_SECONDS;
  const lockoutSeconds = typeof opts.lockoutSeconds === 'number' ? opts.lockoutSeconds : LOCKOUT_SECONDS;

  let res = null;
  try {
    res = await doFetch(`${supabaseUrl}/rest/v1/rpc/reserve_auth_attempt`, {
      method: 'POST',
      headers: serviceHeaders(serviceRoleKey, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        p_lock_key: lockKey,
        p_max_attempts: maxAttempts,
        p_window_seconds: windowSeconds,
        p_lockout_seconds: lockoutSeconds
      })
    });
  } catch (err) {
    console.error('Lockout reserve error:', err && err.message ? err.message : err);
    return { reserved: false, allowed: true, failedAttempts: 0, locked: false, retryAfter: 0 };
  }

  if (!res || !res.ok) {
    const errBody = res ? await parseJsonSafe(res) : null;
    console.error('Lockout reserve error:', res ? res.status : 'no response', errBody);
    return { reserved: false, allowed: true, failedAttempts: 0, locked: false, retryAfter: 0 };
  }

  const data = await parseJsonSafe(res);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    return { reserved: false, allowed: true, failedAttempts: 0, locked: false, retryAfter: 0 };
  }

  const failedAttempts = Number(row.failed_attempts) || 0;
  const retryAfter = Math.max(0, Number(row.retry_after_seconds) || 0);
  const allowed = row.allowed !== false;

  return {
    reserved: true,
    allowed: allowed,
    failedAttempts: failedAttempts,
    locked: !allowed,
    retryAfter: allowed ? 0 : (retryAfter || 1)
  };
}

async function pruneStaleLockouts(supabaseUrl, serviceRoleKey, options) {
  if (!supabaseUrl || !serviceRoleKey) {
    console.warn('Lockout prune skipped: missing Supabase credentials.');
    return 0;
  }

  const opts = typeof options === 'function' ? { fetchImpl: options } : (options || {});
  const doFetch = opts.fetchImpl || fetch;
  const maxAgeSeconds = typeof opts.maxAgeSeconds === 'number' ? opts.maxAgeSeconds : STALE_LOCKOUT_SECONDS;

  try {
    const res = await doFetch(`${supabaseUrl}/rest/v1/rpc/prune_stale_auth_lockouts`, {
      method: 'POST',
      headers: serviceHeaders(serviceRoleKey, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        p_max_age_seconds: maxAgeSeconds
      })
    });
    if (!res || !res.ok) {
      const errBody = res ? await parseJsonSafe(res) : null;
      console.error('Lockout prune error:', res ? res.status : 'no response', errBody);
      return 0;
    }
    const data = await parseJsonSafe(res);
    return Number(data) || 0;
  } catch (err) {
    console.error('Lockout prune error:', err && err.message ? err.message : err);
    return 0;
  }
}

async function clearLockout(supabaseUrl, serviceRoleKey, lockKey, fetchImpl) {
  if (!supabaseUrl || !serviceRoleKey || !lockKey) {
    return false;
  }

  const doFetch = fetchImpl || fetch;
  try {
    const res = await doFetch(
      `${supabaseUrl}/rest/v1/auth_lockouts?lock_key=eq.${encodeURIComponent(lockKey)}`,
      {
        method: 'DELETE',
        headers: serviceHeaders(serviceRoleKey)
      }
    );
    if (!res || !res.ok) {
      const errBody = res ? await parseJsonSafe(res) : null;
      console.error('Lockout clear error:', res ? res.status : 'no response', errBody);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Lockout clear error:', err && err.message ? err.message : err);
    return false;
  }
}

module.exports = {
  MAX_FAILED_ATTEMPTS: MAX_FAILED_ATTEMPTS,
  LOCKOUT_SECONDS: LOCKOUT_SECONDS,
  STALE_LOCKOUT_SECONDS: STALE_LOCKOUT_SECONDS,
  getClientIp: getClientIp,
  buildLockKey: buildLockKey,
  formatLockoutError: formatLockoutError,
  checkLockout: checkLockout,
  recordFailure: recordFailure,
  reserveAttempt: reserveAttempt,
  pruneStaleLockouts: pruneStaleLockouts,
  clearLockout: clearLockout
};
