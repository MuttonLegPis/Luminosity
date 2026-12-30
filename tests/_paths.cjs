'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const LUMINOSITY_DIR = path.join(ROOT, 'luminosity');

const paths = {
  ROOT,
  LUMINOSITY_DIR,
  ROOT_INDEX_HTML: path.join(ROOT, 'index.html'),
  ADMIN_HTML: path.join(ROOT, 'admin.html'),
  PORTAL_HTML: path.join(LUMINOSITY_DIR, 'index.html'),
  TRACKER_HTML: path.join(LUMINOSITY_DIR, 'tracker.html'),
  INVOICES_HTML: path.join(LUMINOSITY_DIR, 'invoices.html'),
  MOBILE_CSS: path.join(LUMINOSITY_DIR, 'styles', 'mobile.css'),
  MANIFEST_PATH: path.join(LUMINOSITY_DIR, 'manifest.webmanifest'),
  SW_PATH: path.join(LUMINOSITY_DIR, 'sw.js'),
  ICONS_DIR: path.join(LUMINOSITY_DIR, 'images', 'icons'),
  SCHEMA_SQL: path.join(ROOT, 'database', 'schema.sql'),
  VERCEL_JSON: path.join(ROOT, 'vercel.json'),
  VERCELIGNORE: path.join(ROOT, '.vercelignore'),
  AUTH_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'auth.js'),
  CLEAR_SESSION_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'clear-session.js'),
  REQUIRE_SESSION_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'require-session.js'),
  PORTAL_APP_JS: path.join(LUMINOSITY_DIR, 'scripts', 'portal', 'app.js'),
  SUPABASE_VENDOR_JS: path.join(LUMINOSITY_DIR, 'scripts', 'vendor', 'supabase.min.js'),
  DB_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'db.js'),
  DB_STATE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'db', 'state.js'),
  DB_PROJECTS_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'db', 'projects.js'),
  DB_CLIENTS_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'db', 'clients.js'),
  DB_KV_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'db', 'kv.js'),
  PUSH_PLATFORM_JS: path.join(LUMINOSITY_DIR, 'scripts', 'push', 'platform.js'),
  PUSH_SERVER_JS: path.join(LUMINOSITY_DIR, 'scripts', 'push', 'server.js'),
  PUSH_SUBSCRIPTION_JS: path.join(LUMINOSITY_DIR, 'scripts', 'push', 'subscription.js'),
  PUSH_CLIENT_JS: path.join(LUMINOSITY_DIR, 'scripts', 'push', 'client.js'),
  PUSH_TRAY_STATE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'push', 'tray-state.js'),
  TRACKER_STATE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'state.js'),
  TRACKER_RENDER_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'render.js'),
  TRACKER_MODALS_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'modals.js'),
  TRACKER_REMINDERS_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'reminders.js'),
  TRACKER_APP_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'app.js'),
  TRACKER_MOBILE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'mobile.js'),
  INVOICES_STATE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'invoices', 'state.js'),
  INVOICES_FORM_JS: path.join(LUMINOSITY_DIR, 'scripts', 'invoices', 'form.js'),
  INVOICES_DATA_JS: path.join(LUMINOSITY_DIR, 'scripts', 'invoices', 'data.js'),
  INVOICES_EXPORT_JS: path.join(LUMINOSITY_DIR, 'scripts', 'invoices', 'export.js'),
  INVOICES_MOBILE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'invoices', 'mobile.js'),
  INVOICES_APP_JS: path.join(LUMINOSITY_DIR, 'scripts', 'invoices', 'app.js'),
  ADMIN_STATE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'admin', 'state.js'),
  ADMIN_USERS_JS: path.join(LUMINOSITY_DIR, 'scripts', 'admin', 'users.js'),
  ADMIN_MOBILE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'admin', 'mobile.js'),
  ADMIN_APP_JS: path.join(LUMINOSITY_DIR, 'scripts', 'admin', 'app.js')
};

// Per-domain load order (D-12): today's entry files only. Later split plans add
// entries here and every test follows automatically.
const DB_SCRIPTS = [paths.DB_STATE_JS, paths.DB_PROJECTS_JS, paths.DB_CLIENTS_JS, paths.DB_KV_JS, paths.DB_JS];
const INVOICES_SCRIPTS = [paths.INVOICES_STATE_JS, paths.INVOICES_FORM_JS, paths.INVOICES_DATA_JS, paths.INVOICES_EXPORT_JS, paths.INVOICES_MOBILE_JS, paths.INVOICES_APP_JS];
const PUSH_CLIENT_SCRIPTS = [paths.PUSH_PLATFORM_JS, paths.PUSH_SERVER_JS, paths.PUSH_SUBSCRIPTION_JS, paths.PUSH_CLIENT_JS];
const ADMIN_SCRIPTS = [paths.ADMIN_STATE_JS, paths.ADMIN_USERS_JS, paths.ADMIN_MOBILE_JS, paths.ADMIN_APP_JS];

// Inline <script> content of an HTML page (tags without src), in document order.
function inlineScriptSources(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const sources = [];
  const tagRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = tagRe.exec(html)) !== null) {
    if (!/\bsrc\s*=/i.test(match[1])) sources.push(match[2]);
  }
  return sources;
}

function sourceFor(file) {
  return file.toLowerCase().endsWith('.html')
    ? inlineScriptSources(file).join('\n')
    : fs.readFileSync(file, 'utf8');
}

function readScripts(files) {
  return files.map(sourceFor).join('\n');
}

function runScripts(context, files) {
  for (const file of files) {
    vm.runInContext(sourceFor(file), context, { filename: file });
  }
}

module.exports = {
  ...paths,
  DB_SCRIPTS,
  INVOICES_SCRIPTS,
  PUSH_CLIENT_SCRIPTS,
  ADMIN_SCRIPTS,
  readScripts,
  runScripts
};
