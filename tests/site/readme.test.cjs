'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, VERCEL_JSON } = require('../_paths.cjs');

const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

const API_SOURCE = walk(path.join(ROOT, 'api')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');

function apiEnvNames() {
  const names = new Set();
  const re = /\b(?:process\.env|env|source)\.([A-Z][A-Z0-9_]+)/g;
  let m;
  while ((m = re.exec(API_SOURCE))) names.add(m[1]);
  const re2 = /\b(VAPID_[A-Z_]+|CRON_SECRET|ADMIN_SECRET_KEY|SUPABASE_[A-Z_]+|NEXT_PUBLIC_[A-Z_]+)\b/g;
  while ((m = re2.exec(API_SOURCE))) names.add(m[1]);
  return names;
}

test('README documents required topics', () => {
  const terms = ['/luminosity', '/admin', 'database/schema.sql', 'replace_invoice_kv',
    'Vercel Cron', 'npm test', 'npm run test:push', '/api/push/dispatch'];
  for (const t of terms) assert.ok(README.includes(t), `README missing term: ${t}`);
  assert.ok(/Row Level Security|RLS/.test(README), 'README missing RLS mention');
});

test('every env var read in api/ is documented in README', () => {
  const names = apiEnvNames();
  assert.ok(names.size >= 8, 'expected to discover env vars in api/');
  for (const n of names) {
    assert.ok(new RegExp(`\\b${n}\\b`).test(README), `README missing env var: ${n}`);
  }
});

test('README env var table contains no invented variables', () => {
  const m = README.match(/## Environment Variables([\s\S]*?)(?=\n## |$)/);
  assert.ok(m, 'README missing "## Environment Variables" section');
  const rows = m[1].split('\n').filter((l) => l.trim().startsWith('|'));
  assert.ok(rows.length > 2, 'env table has no rows');
  const valid = apiEnvNames();
  for (const row of rows) {
    const tokens = row.match(/`([A-Z][A-Z0-9_]+)`/g) || [];
    for (const raw of tokens) {
      const tok = raw.slice(1, -1);
      assert.ok(valid.has(tok), `README env var not read in api/: ${tok}`);
    }
  }
});

test('every backticked repo path in README exists', () => {
  const prefixes = /^(api\/|luminosity\/|database\/|tests\/|admin\.html|index\.html|vercel\.json|package\.json)/;
  const tokens = README.match(/`[^`\n]+`/g) || [];
  let checked = 0;
  for (const raw of tokens) {
    let t = raw.slice(1, -1).trim();
    if (!prefixes.test(t) || /[*<{\s]/.test(t)) continue;
    t = t.replace(/\/+$/, '');
    checked++;
    assert.ok(fs.existsSync(path.join(ROOT, t)), `README references missing path: ${t}`);
  }
  assert.ok(checked > 10, 'expected many path references');
});

test('README contains no secret values', () => {
  assert.ok(!/eyJ[A-Za-z0-9_-]{10,}/.test(README), 'JWT-like string in README');
  assert.ok(!/sb_secret_/.test(README), 'sb_secret_ in README');
  assert.ok(!/service_role[^\n]*=\s*\S{20,}/i.test(README), 'service_role value in README');
});

test('README cron matches vercel.json', () => {
  const cron = JSON.parse(fs.readFileSync(VERCEL_JSON, 'utf8')).crons[0];
  assert.equal(cron.path, '/api/push/dispatch');
  assert.ok(README.includes(cron.schedule), `README missing cron schedule ${cron.schedule}`);
});

test('README has no stale passcode or builds/ instructions', () => {
  assert.ok(!/passcode/i.test(README), 'README mentions passcode');
  assert.ok(!/builds\//.test(README), 'README mentions builds/');
});

test('README does not claim /admin is linked from the landing page', () => {
  const landing = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!/admin/i.test(landing), 'index.html must not reference admin');
  for (const line of README.split('\n').filter((l) => l.includes('/admin'))) {
    if (/linked from/i.test(line)) {
      assert.ok(/not linked|never linked/i.test(line), `affirmative /admin link claim: ${line}`);
    }
  }
});
