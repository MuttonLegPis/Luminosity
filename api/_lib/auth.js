// Shared Vercel Serverless Authentication & Supabase PostgREST Helpers
'use strict';

const MAX_JSON_BODY_BYTES = 65536;

async function readJsonBody(req) {
  if (req && req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > MAX_JSON_BODY_BYTES) {
        return null;
      }
      try {
        return JSON.parse(req.body.toString('utf8'));
      } catch (_) {
        return null;
      }
    }
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_JSON_BODY_BYTES) {
        return null;
      }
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
    const chunks = [];
    let byteLength = 0;
    let settled = false;

    function finish(val) {
      if (settled) return;
      settled = true;
      resolve(val);
    }

    req.on('data', function (chunk) {
      if (settled) return;
      const chunkBuf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      byteLength += chunkBuf.length;
      if (byteLength > MAX_JSON_BODY_BYTES) {
        finish(null);
        return;
      }
      chunks.push(chunkBuf);
    });
    req.on('end', function () {
      if (settled) return;
      if (byteLength === 0) return finish({});
      try {
        finish(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (_) {
        finish(null);
      }
    });
    req.on('error', function () {
      finish(null);
    });
  });
}

function getBearerToken(req) {
  const headers = (req && req.headers) || {};
  const rawAuth = headers.authorization || headers.Authorization || '';
  if (typeof rawAuth !== 'string') return '';
  const match = rawAuth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch (_) {
    return null;
  }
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

function getSupabaseConfig(env) {
  const source = env || process.env;
  const supabaseUrl = String(source.SUPABASE_URL || source.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = String(source.SUPABASE_ANON_KEY || source.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = String(source.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  return {
    supabaseUrl: supabaseUrl,
    supabaseAnonKey: supabaseAnonKey,
    serviceRoleKey: serviceRoleKey
  };
}

async function checkProfileActive(supabaseUrl, serviceRoleKey, userId, fallbackMeta, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  let studioUserId = (fallbackMeta && fallbackMeta.studio_user_id) || '';
  let displayName = (fallbackMeta && fallbackMeta.display_name) || '';

  if (!serviceRoleKey || !userId) {
    return {
      ok: false,
      isActive: false,
      user: null
    };
  }

  let profileRes = null;
  try {
    profileRes = await doFetch(
      `${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}&select=studio_user_id,display_name,is_active&limit=1`,
      {
        method: 'GET',
        headers: serviceHeaders(serviceRoleKey)
      }
    );
  } catch (_) {
    return {
      ok: false,
      isActive: false,
      user: null
    };
  }

  if (!profileRes || !profileRes.ok) {
    return {
      ok: false,
      isActive: false,
      user: null
    };
  }

  const rows = await parseJsonSafe(profileRes);
  if (!Array.isArray(rows)) {
    return {
      ok: false,
      isActive: false,
      user: null
    };
  }

  let isActive = true;
  if (rows.length > 0) {
    isActive = rows[0].is_active !== false;
    if (rows[0].studio_user_id) studioUserId = rows[0].studio_user_id;
    if (typeof rows[0].display_name === 'string' && rows[0].display_name) {
      displayName = rows[0].display_name;
    }
  }

  return {
    ok: true,
    isActive: isActive,
    user: {
      id: userId,
      studioUserId: studioUserId,
      displayName: displayName || studioUserId
    }
  };
}

async function authenticateRequest(req, options) {
  const opts = options || {};
  const doFetch = opts.fetchImpl || fetch;
  const supabaseConfig = opts.supabaseConfig || getSupabaseConfig(opts.env);

  if (!supabaseConfig.supabaseUrl || !supabaseConfig.supabaseAnonKey || !supabaseConfig.serviceRoleKey) {
    return {
      ok: false,
      status: 500,
      error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
    };
  }

  const token = getBearerToken(req);
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication token required.'
    };
  }

  let userRes = null;
  try {
    userRes = await doFetch(`${supabaseConfig.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseConfig.supabaseAnonKey,
        Authorization: `Bearer ${token}`
      }
    });
  } catch (_) {
    return {
      ok: false,
      status: 502,
      error: 'Unable to reach studio authentication service. Refresh the page or try again.'
    };
  }

  const userData = await parseJsonSafe(userRes);
  if (!userRes || !userRes.ok || !userData || !userData.id) {
    return {
      ok: false,
      status: 401,
      error: 'Session expired or invalid.'
    };
  }

  const profile = await checkProfileActive(
    supabaseConfig.supabaseUrl,
    supabaseConfig.serviceRoleKey,
    userData.id,
    userData.user_metadata || {},
    doFetch
  );

  if (!profile.ok) {
    return {
      ok: false,
      status: 502,
      error: 'Unable to verify studio account status. Please try again.'
    };
  }

  const allowInactive = Boolean(opts.allowInactive);
  if (!profile.isActive && !allowInactive) {
    return {
      ok: false,
      status: 403,
      error: 'Your studio account has been disabled.'
    };
  }

  return {
    ok: true,
    token: token,
    user: profile.user,
    isActive: profile.isActive,
    supabaseConfig: supabaseConfig
  };
}

module.exports = {
  readJsonBody: readJsonBody,
  getBearerToken: getBearerToken,
  parseJsonSafe: parseJsonSafe,
  serviceHeaders: serviceHeaders,
  getSupabaseConfig: getSupabaseConfig,
  checkProfileActive: checkProfileActive,
  authenticateRequest: authenticateRequest
};
