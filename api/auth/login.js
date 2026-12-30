// Vercel Serverless Function: Server-side Studio User ID + Password authentication
'use strict';

const lockout = require('../_lib/lockout');

const STUDIO_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const INTERNAL_EMAIL_DOMAIN = 'users.luminosity.internal';

async function readJsonBody(req) {
  if (req && req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch (_) {
        return null;
      }
    }
  }

  if (!req || typeof req.on !== 'function') {
    return {};
  }

  return new Promise(function (resolve) {
    let raw = '';
    req.on('data', function (chunk) {
      raw += chunk;
      if (raw.length > 65536) {
        resolve(null);
      }
    });
    req.on('end', function () {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        resolve(null);
      }
    });
    req.on('error', function () {
      resolve(null);
    });
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  if (!req || req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const body = await readJsonBody(req);
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const studioUserId = String(body.userId || body.studioUserId || '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!STUDIO_ID_RE.test(studioUserId) || !password) {
    return res.status(400).json({
      error: 'Invalid Studio User ID or password. Verify your credentials with a studio administrator and try again.'
    });
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = String(process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({
      error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
    });
  }

  const authEmail = `${studioUserId}@${INTERNAL_EMAIL_DOMAIN}`;
  const lockKey = lockout.buildLockKey('login', studioUserId, req);

  try {
    const attempt = serviceRoleKey
      ? await lockout.reserveAttempt(supabaseUrl, serviceRoleKey, lockKey)
      : { allowed: true, retryAfter: 0 };
    if (!attempt.allowed) {
      res.setHeader('Retry-After', String(attempt.retryAfter));
      return res.status(429).json({
        error: lockout.formatLockoutError(attempt.retryAfter),
        retryAfter: attempt.retryAfter
      });
    }

    const authRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: authEmail,
        password: password
      })
    });

    let authData = null;
    try {
      authData = await authRes.json();
    } catch (_) {
      authData = null;
    }

    if (!authRes.ok) {
      if (authRes.status === 400 || authRes.status === 401) {
        return res.status(401).json({
          error: 'Invalid Studio User ID or password. Verify your credentials with a studio administrator and try again.'
        });
      }
      return res.status(502).json({
        error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
      });
    }

    if (!authData || !authData.access_token || !authData.user || !authData.user.id) {
      return res.status(502).json({
        error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
      });
    }

    if (serviceRoleKey) {
      await lockout.clearLockout(supabaseUrl, serviceRoleKey, lockKey);
    }

    const userId = authData.user.id;
    const meta = authData.user.user_metadata || {};
    let resolvedStudioUserId = meta.studio_user_id || studioUserId;
    let resolvedDisplayName = meta.display_name || '';

    if (serviceRoleKey) {
      try {
        const profileRes = await fetch(
          `${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}&select=studio_user_id,display_name,is_active&limit=1`,
          {
            method: 'GET',
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`
            }
          }
        );

        if (profileRes.ok) {
          const rows = await profileRes.json();
          if (Array.isArray(rows) && rows.length > 0) {
            if (rows[0].is_active === false) {
              return res.status(403).json({
                error: 'Your studio account has been disabled. Contact a studio administrator.'
              });
            }
            if (rows[0].studio_user_id) resolvedStudioUserId = rows[0].studio_user_id;
            if (typeof rows[0].display_name === 'string') resolvedDisplayName = rows[0].display_name;
          }
        }
      } catch (_) {
        // Profile enrichment failure should not break authenticated sign-in unless explicitly disabled
      }
    }

    return res.status(200).json({
      access_token: authData.access_token,
      refresh_token: authData.refresh_token || '',
      expires_in: authData.expires_in || 3600,
      expires_at: authData.expires_at || null,
      token_type: authData.token_type || 'bearer',
      user: {
        id: userId,
        studioUserId: resolvedStudioUserId,
        displayName: resolvedDisplayName || resolvedStudioUserId
      }
    });
  } catch (_) {
    return res.status(502).json({
      error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
    });
  }
};
