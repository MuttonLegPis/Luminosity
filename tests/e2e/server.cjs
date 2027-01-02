'use strict';
// Zero-dependency local HTTP server mirroring vercel.json routes and CSP headers (E2ET-01, E2ET-02, D-07).

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, VERCEL_JSON } = require('../_paths.cjs');

const HOST = process.env.E2E_HOST || '127.0.0.1';
const PORT = Number(process.env.E2E_PORT || 4173);

const vercelConfig = JSON.parse(fs.readFileSync(VERCEL_JSON, 'utf8'));
const redirects = Array.isArray(vercelConfig.redirects) ? vercelConfig.redirects : [];
const rewrites = Array.isArray(vercelConfig.rewrites) ? vercelConfig.rewrites : [];
const headerRules = Array.isArray(vercelConfig.headers) ? vercelConfig.headers : [];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

const OFFLINE_CONFIG_RESPONSE = JSON.stringify({
  supabaseUrl: 'https://e2e-mock.supabase.co',
  supabaseAnonKey: 'e2e-mock-anon-key',
  configured: true,
  vapidPublicKey: '',
  pushConfigured: false
});

function sourcePatternToRegex(source) {
  if (typeof source !== 'string') return null;
  if (source === '/(.*)') return /^\/.*$/;
  const escaped = source
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\(\\\.\\\*\\\)/g, '(.*)')
    .replace(/:path\\\*/g, '(.*)');
  return new RegExp(`^${escaped}$`);
}

function applyMatchingHeaders(res, pathname) {
  for (const rule of headerRules) {
    if (!rule || !rule.source || !Array.isArray(rule.headers)) continue;
    // Skip external proxy rewrite headers in offline mode.
    if (rule.source.startsWith('/special/')) continue;
    const pattern = rule.source === '/(.*)'
      ? /^\/.*$/
      : (rule.source === pathname ? null : sourcePatternToRegex(rule.source));
    const matches = rule.source === pathname || (pattern ? pattern.test(pathname) : false);
    if (!matches) continue;
    for (const h of rule.headers) {
      if (h && h.key && typeof h.value === 'string') {
        res.setHeader(h.key, h.value);
      }
    }
  }
}

function findRedirect(pathname) {
  for (const rule of redirects) {
    if (rule && rule.source === pathname && rule.destination) {
      return rule;
    }
  }
  return null;
}

function resolveRewrite(pathname) {
  for (const rule of rewrites) {
    if (!rule || !rule.source || !rule.destination) continue;
    if (rule.destination.startsWith('http://') || rule.destination.startsWith('https://')) {
      continue;
    }
    if (rule.source === pathname) {
      return rule.destination;
    }
  }
  return pathname;
}

function isInsideRoot(resolvedPath) {
  return resolvedPath === ROOT || resolvedPath.startsWith(ROOT + path.sep);
}

const server = http.createServer(function handleRequest(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Bad Request');
    return;
  }
  if (pathname.includes('\0')) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Bad Request');
    return;
  }

  // 1. Apply redirects from vercel.json
  const redirect = findRedirect(pathname);
  if (redirect) {
    res.statusCode = redirect.permanent ? 308 : 307;
    res.setHeader('Location', redirect.destination);
    res.end();
    return;
  }

  // 2. Apply matching security/CSP/SW/manifest headers from vercel.json
  applyMatchingHeaders(res, pathname);

  // 3. Offline fallback for GET /api/config
  if (pathname === '/api/config' && (method === 'GET' || method === 'HEAD')) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (method === 'HEAD') {
      res.end();
    } else {
      res.end(OFFLINE_CONFIG_RESPONSE);
    }
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Method Not Allowed');
    return;
  }

  // 4. Apply local rewrites from vercel.json
  const mappedPath = resolveRewrite(pathname);

  // 5. Resolve file strictly inside ROOT (blocks path traversal)
  const safeRelative = mappedPath.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT, safeRelative);
  if (!isInsideRoot(resolved)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, function onStat(err, stat) {
    if (err || !stat.isFile()) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Not Found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    // Preserve header rule Content-Type (e.g., manifest.webmanifest) if already set.
    if (!res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    }
    res.setHeader('Content-Length', stat.size);
    res.statusCode = 200;

    if (method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(resolved);
    stream.on('error', function onStreamErr() {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Internal Server Error');
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
});

function shutdown() {
  const timer = setTimeout(function onTimeout() {
    process.exit(0);
  }, 2000);
  timer.unref();
  server.close(function onClosed() {
    clearTimeout(timer);
    process.exit(0);
  });
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, function onListen() {
  console.log(`E2E static server listening on http://${HOST}:${PORT}`);
});
