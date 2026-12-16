// Vercel Serverless Function: Admin-secret-gated Studio User Provisioning API
const crypto = require('crypto');

const STUDIO_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INTERNAL_EMAIL_DOMAIN = 'users.luminosity.internal';
const PASSWORD_MIN_LEN_ERROR = 'Password must be at least 8 characters. Enter a longer password and try again.';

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

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch (_) {
    return null;
  }
}

function duplicateErrorMessage(studioUserId) {
  return `Studio User ID "${studioUserId}" is already provisioned. Choose a different handle or reset that user's password in the table below.`;
}

function isConflictResponse(status, payload) {
  if (status === 409) return true;
  const text = JSON.stringify(payload || {}).toLowerCase();
  return (
    text.includes('23505') ||
    text.includes('duplicate') ||
    text.includes('already exists') ||
    text.includes('already been registered') ||
    text.includes('email_exists')
  );
}

function mapProfileRow(row, fallback) {
  const src = row && typeof row === 'object' ? row : {};
  const fb = fallback && typeof fallback === 'object' ? fallback : {};
  return {
    id: src.user_id || fb.id || '',
    studioUserId: src.studio_user_id || fb.studioUserId || '',
    displayName: typeof src.display_name === 'string' ? src.display_name : (fb.displayName || ''),
    isActive: src.is_active !== undefined ? src.is_active !== false : (fb.isActive !== false),
    createdAt: src.created_at || fb.createdAt || ''
  };
}

function serviceHeaders(serviceRoleKey, extra) {
  return Object.assign(
    {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`
    },
    extra || {}
  );
}

async function handleGet(res, supabaseUrl, serviceRoleKey) {
  const listRes = await fetch(
    `${supabaseUrl}/rest/v1/studio_profiles?select=user_id,studio_user_id,display_name,is_active,created_at&order=created_at.desc,studio_user_id.asc`,
    {
      method: 'GET',
      headers: serviceHeaders(serviceRoleKey)
    }
  );

  if (!listRes.ok) {
    return res.status(502).json({ error: 'Failed to load studio accounts from database.' });
  }

  const rows = await parseJsonSafe(listRes);
  const users = Array.isArray(rows) ? rows.map(function (row) { return mapProfileRow(row); }) : [];
  return res.status(200).json({ users });
}

async function handlePost(req, res, supabaseUrl, serviceRoleKey) {
  const body = await readJsonBody(req);
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const studioUserId = String(body.studioUserId || '').trim().toLowerCase();
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 120) : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!STUDIO_ID_RE.test(studioUserId)) {
    return res.status(400).json({
      error: 'Studio User ID must be 2-32 lowercase letters, numbers, hyphens, or underscores, starting with a letter or number.'
    });
  }

  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: PASSWORD_MIN_LEN_ERROR });
  }

  // Pre-check studio_profiles for an existing handle before creating an auth user
  const existingRes = await fetch(
    `${supabaseUrl}/rest/v1/studio_profiles?studio_user_id=eq.${encodeURIComponent(studioUserId)}&select=user_id,studio_user_id&limit=1`,
    {
      method: 'GET',
      headers: serviceHeaders(serviceRoleKey)
    }
  );

  if (existingRes.ok) {
    const existingRows = await parseJsonSafe(existingRes);
    const hasMatch = Array.isArray(existingRows) && existingRows.some(function (row) {
      return String(row && row.studio_user_id || '').toLowerCase() === studioUserId;
    });
    if (hasMatch) {
      return res.status(409).json({ error: duplicateErrorMessage(studioUserId) });
    }
  }

  const authCreateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: serviceHeaders(serviceRoleKey, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      email: `${studioUserId}@${INTERNAL_EMAIL_DOMAIN}`,
      password: password,
      email_confirm: true,
      user_metadata: {
        studio_user_id: studioUserId,
        display_name: displayName
      }
    })
  });

  const authData = await parseJsonSafe(authCreateRes);
  if (!authCreateRes.ok) {
    if (isConflictResponse(authCreateRes.status, authData)) {
      return res.status(409).json({ error: duplicateErrorMessage(studioUserId) });
    }
    return res.status(502).json({
      error: (authData && (authData.msg || authData.message || authData.error_description || authData.error)) ||
        'Failed to create studio authentication account.'
    });
  }

  const createdId = authData && (authData.id || (authData.user && authData.user.id));
  if (!createdId) {
    return res.status(502).json({ error: 'Authentication service returned an invalid user record.' });
  }

  const profileInsertRes = await fetch(`${supabaseUrl}/rest/v1/studio_profiles`, {
    method: 'POST',
    headers: serviceHeaders(serviceRoleKey, {
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    }),
    body: JSON.stringify({
      user_id: createdId,
      studio_user_id: studioUserId,
      display_name: displayName,
      is_active: true
    })
  });

  const profileData = await parseJsonSafe(profileInsertRes);
  if (!profileInsertRes.ok) {
    // Roll back the created auth.users record so concurrent or failed inserts leave zero orphan rows
    try {
      await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(createdId)}`, {
        method: 'DELETE',
        headers: serviceHeaders(serviceRoleKey)
      });
    } catch (_) {
      // Best-effort rollback
    }

    if (isConflictResponse(profileInsertRes.status, profileData)) {
      return res.status(409).json({ error: duplicateErrorMessage(studioUserId) });
    }
    return res.status(502).json({ error: 'Failed to create studio profile record.' });
  }

  const row = Array.isArray(profileData) ? profileData[0] : profileData;
  const user = mapProfileRow(row, {
    id: createdId,
    studioUserId: studioUserId,
    displayName: displayName,
    isActive: true,
    createdAt: authData.created_at || new Date().toISOString()
  });

  return res.status(201).json({ user });
}

async function handlePatch(req, res, supabaseUrl, serviceRoleKey) {
  const body = await readJsonBody(req);
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const userId = String(body.userId || '').trim();
  if (!userId) {
    return res.status(400).json({ error: 'Missing userId.' });
  }
  if (!UUID_RE.test(userId)) {
    return res.status(400).json({ error: 'Invalid userId format.' });
  }

  const hasPassword = body.password !== undefined;
  const hasIsActive = body.isActive !== undefined;
  const hasDisplayName = body.displayName !== undefined;

  if (!hasPassword && !hasIsActive && !hasDisplayName) {
    return res.status(400).json({ error: 'No fields to update.' });
  }

  if (hasPassword && (typeof body.password !== 'string' || body.password.length < 8)) {
    return res.status(400).json({ error: PASSWORD_MIN_LEN_ERROR });
  }

  if (hasIsActive && typeof body.isActive !== 'boolean') {
    return res.status(400).json({ error: 'isActive must be a boolean.' });
  }

  const [authLookupRes, profileLookupRes] = await Promise.all([
    fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'GET',
      headers: serviceHeaders(serviceRoleKey)
    }),
    fetch(
      `${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}&select=user_id,studio_user_id,display_name,is_active,created_at&limit=1`,
      {
        method: 'GET',
        headers: serviceHeaders(serviceRoleKey)
      }
    )
  ]);

  if (authLookupRes.status === 404) {
    return res.status(404).json({ error: 'Studio user not found.' });
  }
  if (!authLookupRes.ok) {
    return res.status(502).json({ error: 'Failed to load studio authentication record.' });
  }
  if (!profileLookupRes.ok) {
    return res.status(502).json({ error: 'Failed to load studio profile.' });
  }

  const authLookupData = await parseJsonSafe(authLookupRes);
  const existingAuthUser = (authLookupData && authLookupData.user) || authLookupData || {};
  const existingMeta = (existingAuthUser.user_metadata && typeof existingAuthUser.user_metadata === 'object')
    ? existingAuthUser.user_metadata
    : {};

  const profileLookupRows = await parseJsonSafe(profileLookupRes);
  const existingProfile = Array.isArray(profileLookupRows) && profileLookupRows.length > 0
    ? profileLookupRows[0]
    : null;

  if ((hasIsActive || hasDisplayName) && !existingProfile) {
    return res.status(404).json({ error: 'Studio profile not found.' });
  }

  const authPatch = {};
  const rollbackPatch = {};
  if (hasPassword) {
    authPatch.password = body.password;
  }
  if (hasIsActive) {
    authPatch.ban_duration = body.isActive === false ? '876000h' : 'none';
    rollbackPatch.ban_duration = existingProfile.is_active === false ? '876000h' : 'none';
  }
  if (hasDisplayName) {
    const nextDisplayName = String(body.displayName || '').trim().slice(0, 120);
    const preservedStudioId = existingMeta.studio_user_id || (existingProfile && existingProfile.studio_user_id) || '';
    const nextMeta = Object.assign({}, existingMeta, {
      display_name: nextDisplayName
    });
    if (preservedStudioId) {
      nextMeta.studio_user_id = preservedStudioId;
    }
    authPatch.user_metadata = nextMeta;
    rollbackPatch.user_metadata = Object.assign({}, existingMeta);
  }

  if (Object.keys(authPatch).length > 0) {
    const authUpdateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      headers: serviceHeaders(serviceRoleKey, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(authPatch)
    });

    if (!authUpdateRes.ok) {
      const errData = await parseJsonSafe(authUpdateRes);
      if (authUpdateRes.status === 404) {
        return res.status(404).json({ error: 'Studio user not found.' });
      }
      return res.status(502).json({
        error: (errData && (errData.msg || errData.message || errData.error)) || 'Failed to update studio authentication record.'
      });
    }
  }

  let updatedRow = existingProfile;
  if (hasIsActive || hasDisplayName) {
    const profilePatch = {};
    if (hasIsActive) profilePatch.is_active = body.isActive;
    if (hasDisplayName) profilePatch.display_name = String(body.displayName || '').trim().slice(0, 120);

    let profileRes = null;
    let profileRows = null;
    let profileFailed = false;
    try {
      profileRes = await fetch(
        `${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}`,
        {
          method: 'PATCH',
          headers: serviceHeaders(serviceRoleKey, {
            'Content-Type': 'application/json',
            Prefer: 'return=representation'
          }),
          body: JSON.stringify(profilePatch)
        }
      );
      if (profileRes.ok) {
        profileRows = await parseJsonSafe(profileRes);
      } else {
        profileFailed = true;
      }
    } catch (_) {
      profileFailed = true;
    }

    const row = Array.isArray(profileRows) ? profileRows[0] : profileRows;
    if (profileFailed || !row || !row.user_id) {
      if (Object.keys(rollbackPatch).length > 0) {
        try {
          await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
            method: 'PUT',
            headers: serviceHeaders(serviceRoleKey, { 'Content-Type': 'application/json' }),
            body: JSON.stringify(rollbackPatch)
          });
        } catch (_) {
          // Best-effort rollback
        }
      }
      if (!profileFailed && profileRes && profileRes.ok && (!row || !row.user_id)) {
        return res.status(404).json({ error: 'Studio profile not found.' });
      }
      return res.status(502).json({ error: 'Failed to update studio profile.' });
    }
    updatedRow = row;
  }

  return res.status(200).json({
    user: mapProfileRow(updatedRow, { id: userId })
  });
}

async function handleDelete(req, res, supabaseUrl, serviceRoleKey) {
  let userId = req && req.query && req.query.userId ? String(req.query.userId).trim() : '';

  if (!userId && req && req.url && req.url.includes('?')) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      userId = String(parsed.searchParams.get('userId') || '').trim();
    } catch (_) {
      userId = '';
    }
  }

  if (!userId) {
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    userId = String(body.userId || '').trim();
  }

  if (!userId) {
    return res.status(400).json({ error: 'Missing userId.' });
  }
  if (!UUID_RE.test(userId)) {
    return res.status(400).json({ error: 'Invalid userId format.' });
  }

  const deleteRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: serviceHeaders(serviceRoleKey)
  });

  if (!deleteRes.ok) {
    if (deleteRes.status === 404) {
      return res.status(404).json({ error: 'Studio user not found.' });
    }
    return res.status(502).json({ error: 'Failed to delete studio user.' });
  }

  return res.status(200).json({
    success: true,
    deletedUserId: userId
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const adminSecretKey = String(process.env.ADMIN_SECRET_KEY || '');
  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!adminSecretKey || !supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({
      error: 'Admin server environment variables are not configured.'
    });
  }

  const providedSecret = getHeader(req, 'x-admin-secret');
  if (!isValidAdminSecret(providedSecret, adminSecretKey)) {
    return res.status(401).json({
      error: 'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.'
    });
  }

  const method = String(req && req.method || '').toUpperCase();

  try {
    if (method === 'GET') {
      return await handleGet(res, supabaseUrl, serviceRoleKey);
    }
    if (method === 'POST') {
      return await handlePost(req, res, supabaseUrl, serviceRoleKey);
    }
    if (method === 'PATCH') {
      return await handlePatch(req, res, supabaseUrl, serviceRoleKey);
    }
    if (method === 'DELETE') {
      return await handleDelete(req, res, supabaseUrl, serviceRoleKey);
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (_) {
    return res.status(502).json({
      error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
    });
  }
};
