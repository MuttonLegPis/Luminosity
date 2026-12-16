// Vercel Serverless Function: Verify Bearer JWT session and rotate refresh tokens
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

function getBearerToken(req) {
  const headers = (req && req.headers) || {};
  const rawAuth = headers.authorization || headers.Authorization || '';
  if (typeof rawAuth !== 'string') return '';
  const match = rawAuth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

async function checkProfileActive(supabaseUrl, serviceRoleKey, userId, fallbackMeta) {
  let studioUserId = (fallbackMeta && fallbackMeta.studio_user_id) || '';
  let displayName = (fallbackMeta && fallbackMeta.display_name) || '';
  let isActive = true;

  if (serviceRoleKey && userId) {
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
          isActive = rows[0].is_active !== false;
          if (rows[0].studio_user_id) studioUserId = rows[0].studio_user_id;
          if (typeof rows[0].display_name === 'string' && rows[0].display_name) {
            displayName = rows[0].display_name;
          }
        }
      }
    } catch (_) {
      // Ignore profile enrichment failures when network/service query errors
    }
  }

  return {
    isActive: isActive,
    user: {
      id: userId,
      studioUserId: studioUserId,
      displayName: displayName || studioUserId
    }
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const method = req && req.method ? req.method.toUpperCase() : 'GET';
  if (method !== 'GET' && method !== 'POST') {
    return res.status(405).json({ valid: false, error: 'Method not allowed.' });
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = String(process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({
      valid: false,
      error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
    });
  }

  try {
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const refreshToken = body && typeof body.refresh_token === 'string' ? body.refresh_token.trim() : '';

      if (refreshToken) {
        const refreshRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ refresh_token: refreshToken })
        });

        let refreshData = null;
        try {
          refreshData = await refreshRes.json();
        } catch (_) {
          refreshData = null;
        }

        if (!refreshRes.ok || !refreshData || !refreshData.access_token || !refreshData.user || !refreshData.user.id) {
          return res.status(401).json({ valid: false, error: 'Session expired or invalid.' });
        }

        const profile = await checkProfileActive(
          supabaseUrl,
          serviceRoleKey,
          refreshData.user.id,
          refreshData.user.user_metadata || {}
        );
        if (!profile.isActive) {
          return res.status(403).json({ valid: false, error: 'Your studio account has been disabled.' });
        }

        return res.status(200).json({
          valid: true,
          access_token: refreshData.access_token,
          refresh_token: refreshData.refresh_token || refreshToken,
          expires_in: refreshData.expires_in || 3600,
          expires_at: refreshData.expires_at || null,
          user: profile.user
        });
      }
    }

    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ valid: false, error: 'Authentication token required.' });
    }

    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`
      }
    });

    let userData = null;
    try {
      userData = await userRes.json();
    } catch (_) {
      userData = null;
    }

    if (!userRes.ok || !userData || !userData.id) {
      return res.status(401).json({ valid: false, error: 'Session expired or invalid.' });
    }

    const profile = await checkProfileActive(
      supabaseUrl,
      serviceRoleKey,
      userData.id,
      userData.user_metadata || {}
    );
    if (!profile.isActive) {
      return res.status(403).json({ valid: false, error: 'Your studio account has been disabled.' });
    }

    return res.status(200).json({
      valid: true,
      user: profile.user
    });
  } catch (_) {
    return res.status(502).json({
      valid: false,
      error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
    });
  }
};
