'use strict';

const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const LUMINOSITY_DIR = path.join(ROOT, 'luminosity');

module.exports = {
  ROOT,
  LUMINOSITY_DIR,
  ROOT_INDEX_HTML: path.join(ROOT, 'index.html'),
  ADMIN_HTML: path.join(ROOT, 'admin.html'),
  PORTAL_HTML: path.join(LUMINOSITY_DIR, 'index.html'),
  TRACKER_HTML: path.join(LUMINOSITY_DIR, 'tracker.html'),
  INVOICES_HTML: path.join(LUMINOSITY_DIR, 'invoices.html'),
  MANIFEST_PATH: path.join(LUMINOSITY_DIR, 'manifest.webmanifest'),
  SW_PATH: path.join(LUMINOSITY_DIR, 'sw.js'),
  ICONS_DIR: path.join(LUMINOSITY_DIR, 'images', 'icons'),
  SCHEMA_SQL: path.join(ROOT, 'database', 'schema.sql'),
  VERCEL_JSON: path.join(ROOT, 'vercel.json'),
  VERCELIGNORE: path.join(ROOT, '.vercelignore'),
  AUTH_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'auth.js'),
  DB_JS: path.join(LUMINOSITY_DIR, 'scripts', 'core', 'db.js'),
  PUSH_CLIENT_JS: path.join(LUMINOSITY_DIR, 'scripts', 'push', 'client.js'),
  PUSH_TRAY_STATE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'push', 'tray-state.js'),
  TRACKER_STATE_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'state.js'),
  TRACKER_REMINDERS_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'reminders.js'),
  TRACKER_APP_JS: path.join(LUMINOSITY_DIR, 'scripts', 'tracker', 'app.js'),
  INVOICES_APP_JS: path.join(LUMINOSITY_DIR, 'scripts', 'invoices', 'app.js')
};
