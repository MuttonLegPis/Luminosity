// Vercel Serverless Function: Unified Admin Session Endpoint (POST login, GET verify, DELETE logout)
'use strict';

const { readJsonBody } = require('../_lib/auth');
const lockout = require('../_lib/lockout');
const adminSession = require('../_lib/admin-session');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const method = String((req && req.method) || '').toUpperCase();

  if (method === 'DELETE') {
    // Stateless cookie clear only; does not revoke the signed token server-side
    // before its 30-minute TTL expires (unless ADMIN_SECRET_KEY is rotated).
    res.setHeader('Set-Cookie', adminSession.buildClearCookieHeader(req));
    return res.status(200).json({ authenticated: false });
  }

  const adminSecretKey = String(process.env.ADMIN_SECRET_KEY || '');
  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (method === 'GET') {
    if (!adminSecretKey) {
      return res.status(500).json({
        error: 'Admin server environment variables are not configured.'
      });
    }
    const check = adminSession.verifyAdminSessionCookie(req, adminSecretKey);
    if (!check.valid) {
      return res.status(401).json({
        authenticated: false,
        error: 'Admin session expired or invalid. Unlock the admin console and try again.'
      });
    }
    return res.status(200).json({
      authenticated: true,
      expiresAt: check.expiresAt
    });
  }

  if (method === 'POST') {
    if (!adminSecretKey || !supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({
        error: 'Admin server environment variables are not configured.'
      });
    }

    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }

    const lockKey = lockout.buildLockKey('admin', 'admin', req);
    const attempt = await lockout.reserveAttempt(supabaseUrl, serviceRoleKey, lockKey);
    if (!attempt.allowed) {
      res.setHeader('Retry-After', String(attempt.retryAfter));
      return res.status(429).json({
        error: lockout.formatLockoutError(attempt.retryAfter),
        retryAfter: attempt.retryAfter
      });
    }

    if (!adminSession.isValidAdminSecret(body.secret, adminSecretKey)) {
      return res.status(401).json({
        error: 'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.'
      });
    }

    await lockout.clearLockout(supabaseUrl, serviceRoleKey, lockKey);
    const minted = adminSession.createAdminToken(adminSecretKey);
    res.setHeader('Set-Cookie', adminSession.buildSessionCookieHeader(minted.token, minted.ttlSec, req));
    return res.status(200).json({
      authenticated: true,
      expiresAt: minted.expiresAt
    });
  }

  return res.status(405).json({ error: 'Method not allowed.' });
};
