// Shared HMAC-SHA256 signed HttpOnly admin session cookie helpers
'use strict';

const crypto = require('node:crypto');

const COOKIE_NAME = 'luminosity_admin_session';
const DEFAULT_TTL_SECONDS = 1800; // 30 minutes
const CLOCK_SKEW_SECONDS = 60;
const HKDF_INFO = 'luminosity:admin-session:v1';

function getHeader(req, targetName) {
  const headers = (req && req.headers) || {};
  const lowerTarget = String(targetName || '').toLowerCase();
  for (const key of Object.keys(headers)) {
    if (String(key).toLowerCase() === lowerTarget) {
      const val = headers[key];
      return Array.isArray(val) ? String(val[0] || '') : String(val || '');
    }
  }
  return '';
}

function sha256Digest(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function isValidAdminSecret(provided, expected) {
  if (typeof provided !== 'string' || !provided || typeof expected !== 'string' || !expected) {
    return false;
  }
  return crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(expected));
}

function deriveSigningKey(adminSecretKey) {
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(String(adminSecretKey), 'utf8'),
      Buffer.alloc(0),
      Buffer.from(HKDF_INFO, 'utf8'),
      32
    )
  );
}

// Admin sessions are intentionally stateless: jti is a unique identifier reserved for
// future logging/revocation. Logout only clears the client cookie (Max-Age=0), so any
// copied token remains valid until its 30-minute exp TTL or ADMIN_SECRET_KEY rotation.
function createAdminToken(adminSecretKey, options) {
  const opts = options || {};
  const nowSec = typeof opts.nowSec === 'number' && Number.isFinite(opts.nowSec)
    ? Math.floor(opts.nowSec)
    : Math.floor(Date.now() / 1000);
  const ttlSec = typeof opts.ttlSec === 'number' && Number.isFinite(opts.ttlSec) && opts.ttlSec > 0
    ? Math.floor(opts.ttlSec)
    : DEFAULT_TTL_SECONDS;
  const exp = nowSec + ttlSec;
  const payload = {
    v: 1,
    iat: nowSec,
    exp: exp,
    jti: crypto.randomBytes(16).toString('hex')
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', deriveSigningKey(adminSecretKey))
    .update(payloadB64)
    .digest('base64url');

  return {
    token: payloadB64 + '.' + sigB64,
    expiresAt: exp,
    ttlSec: ttlSec
  };
}

function verifyAdminToken(token, adminSecretKey, options) {
  if (typeof token !== 'string' || !token || typeof adminSecretKey !== 'string' || !adminSecretKey) {
    return { valid: false };
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false };
  }

  const expectedSig = crypto
    .createHmac('sha256', deriveSigningKey(adminSecretKey))
    .update(parts[0])
    .digest();

  let providedSig;
  try {
    providedSig = Buffer.from(parts[1], 'base64url');
  } catch (_) {
    return { valid: false };
  }

  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return { valid: false };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch (_) {
    return { valid: false };
  }

  const opts = options || {};
  const nowSec = typeof opts.nowSec === 'number' && Number.isFinite(opts.nowSec)
    ? Math.floor(opts.nowSec)
    : Math.floor(Date.now() / 1000);

  if (
    !payload ||
    typeof payload !== 'object' ||
    payload.v !== 1 ||
    !Number.isFinite(payload.iat) ||
    !Number.isFinite(payload.exp)
  ) {
    return { valid: false };
  }

  if (nowSec >= payload.exp || payload.iat > nowSec + CLOCK_SKEW_SECONDS) {
    return { valid: false };
  }

  return {
    valid: true,
    expiresAt: payload.exp,
    iat: payload.iat
  };
}

function parseCookies(req) {
  const headers = (req && req.headers) || {};
  let raw = '';
  for (const key of Object.keys(headers)) {
    if (String(key).toLowerCase() === 'cookie') {
      const val = headers[key];
      raw = Array.isArray(val) ? val.join('; ') : String(val || '');
      break;
    }
  }
  const map = Object.create(null);
  if (!raw) return map;

  const pairs = raw.split(';');
  for (let i = 0; i < pairs.length; i += 1) {
    const part = pairs[i];
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const name = part.slice(0, eqIdx).trim();
    if (!name || name in map) continue;
    map[name] = part.slice(eqIdx + 1).trim();
  }
  return map;
}

function verifyAdminSessionCookie(req, adminSecretKey, options) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  return verifyAdminToken(rawToken, adminSecretKey, options);
}

function isLocalPlainHttp(req) {
  const proto = getHeader(req, 'x-forwarded-proto').split(',')[0].trim().toLowerCase();
  if (proto !== 'http') return false;
  const host = getHeader(req, 'host').trim().toLowerCase();
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}

function buildSessionCookieHeader(token, ttlSec, req) {
  const maxAge = typeof ttlSec === 'number' && Number.isFinite(ttlSec) && ttlSec > 0
    ? Math.floor(ttlSec)
    : DEFAULT_TTL_SECONDS;
  let header = `${COOKIE_NAME}=${token}; Path=/api/admin; Max-Age=${maxAge}; HttpOnly; SameSite=Strict`;
  if (!isLocalPlainHttp(req)) {
    header += '; Secure';
  }
  return header;
}

function buildClearCookieHeader(req) {
  let header = `${COOKIE_NAME}=; Path=/api/admin; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Strict`;
  if (!isLocalPlainHttp(req)) {
    header += '; Secure';
  }
  return header;
}

module.exports = {
  COOKIE_NAME: COOKIE_NAME,
  DEFAULT_TTL_SECONDS: DEFAULT_TTL_SECONDS,
  getHeader: getHeader,
  isValidAdminSecret: isValidAdminSecret,
  parseCookies: parseCookies,
  createAdminToken: createAdminToken,
  verifyAdminToken: verifyAdminToken,
  verifyAdminSessionCookie: verifyAdminSessionCookie,
  buildSessionCookieHeader: buildSessionCookieHeader,
  buildClearCookieHeader: buildClearCookieHeader
};
