'use strict';

// D-10 / D-12: the ordered script lists in _paths.cjs are the single source of
// truth for which core/db, push and invoices scripts pages may load. Every
// listed file must appear exactly once per page, in list order, as a plain
// (no defer/async/type=module) root-absolute <script src>, and no page may
// load a sensitive-directory script outside those lists.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  ROOT,
  ROOT_INDEX_HTML,
  PORTAL_HTML,
  TRACKER_HTML,
  INVOICES_HTML,
  ADMIN_HTML,
  PUSH_CLIENT_SCRIPTS,
  DB_SCRIPTS,
  INVOICES_SCRIPTS,
  ADMIN_SCRIPTS
} = require('../_paths.cjs');

const SCRIPTS_PREFIX = 'luminosity/scripts/';

// A filesystem path under ROOT as a root-absolute URL, e.g. /luminosity/scripts/core/db.js.
function toRootUrl(file) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  assert.ok(!rel.startsWith('..'), `${file} must live under the repo root`);
  return '/' + rel;
}

// Every <script ... src="..."> tag in document order: { url, attrs, index }.
function scriptTags(html) {
  const tags = [];
  const tagRe = /<script\b([^>]*)>/gi;
  let match;
  while ((match = tagRe.exec(html)) !== null) {
    const src = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(match[1]);
    if (src) tags.push({ url: src[1] || src[2] || src[3], attrs: match[1], index: match.index });
  }
  return tags;
}

// The sensitive directories a page may only load from the pinned lists.
// push/tray-state.js is an explicit exception (not part of the push client list).
function isSensitiveScriptPath(url) {
  if (!url.startsWith('/')) return false;
  const scriptPath = url.slice(1);
  if (!scriptPath.startsWith(SCRIPTS_PREFIX)) return false;
  const rel = scriptPath.slice(SCRIPTS_PREFIX.length);
  if (rel === 'push/tray-state.js') return false;
  return rel.startsWith('core/db') || rel.startsWith('push/') || rel.startsWith('invoices/') || rel.startsWith('admin/');
}

function assertListedScriptsPlain(htmlPath, html, lists) {
  const tags = scriptTags(html);
  let lastIndex = -1;
  for (const list of lists) {
    for (const file of list) {
      const url = toRootUrl(file);
      assert.ok(url.startsWith('/'), `${htmlPath}: ${url} must be root-absolute`);
      const occurrences = tags.filter((t) => t.url === url);
      assert.equal(occurrences.length, 1, `${htmlPath}: ${url} must appear exactly once as a script src`);
      const tag = occurrences[0];
      assert.ok(tag.index > lastIndex, `${htmlPath}: ${url} must appear after the previous listed script (list order)`);
      lastIndex = tag.index;
      assert.ok(!/\bdefer\b/i.test(tag.attrs), `${htmlPath}: ${url} must not use defer`);
      assert.ok(!/\basync\b/i.test(tag.attrs), `${htmlPath}: ${url} must not use async`);
      assert.ok(!/type\s*=\s*(?:"module"|'module'|module)/i.test(tag.attrs), `${htmlPath}: ${url} must not use type="module"`);
    }
  }
}

function assertNoUnlistedSensitiveSrcs(htmlPath, html, lists) {
  const allowed = new Set();
  for (const list of lists) {
    for (const file of list) allowed.add(toRootUrl(file));
  }
  for (const tag of scriptTags(html)) {
    if (!isSensitiveScriptPath(tag.url)) continue;
    assert.ok(allowed.has(tag.url), `${htmlPath}: ${tag.url} is under a sensitive directory but not in the pinned script lists`);
  }
}

// Root-absolute or page-relative local assets (scripts + stylesheets) must exist.
function assertLocalAssetsResolve(htmlPath, html) {
  const dir = path.dirname(htmlPath);
  const isExternal = (raw) => /^(https?:)?\/\//i.test(raw) || /^(data:|mailto:|javascript:|#)/i.test(raw);

  const check = (raw, kind) => {
    if (isExternal(raw)) return;
    const clean = raw.split(/[?#]/)[0];
    if (!clean) return;
    const target = clean.startsWith('/') ? path.join(ROOT, clean.slice(1)) : path.resolve(dir, clean);
    assert.ok(fs.existsSync(target), `${htmlPath}: local ${kind} ${raw} does not resolve to an existing file`);
  };

  const attrRe = (name) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');

  const scriptRe = /<script\b[^>]*>/gi;
  let match;
  while ((match = scriptRe.exec(html)) !== null) {
    const src = attrRe('src').exec(match[0]);
    if (src) check(src[1] || src[2] || src[3], 'script src');
  }

  const linkRe = /<link\b[^>]*>/gi;
  while ((match = linkRe.exec(html)) !== null) {
    if (!/rel\s*=\s*["']?stylesheet/i.test(match[0])) continue;
    const href = attrRe('href').exec(match[0]);
    if (href) check(href[1] || href[2] || href[3], 'stylesheet href');
  }
}

const adminJsEntries = ADMIN_SCRIPTS.filter((f) => f.toLowerCase().endsWith('.js'));

test('tracker.html loads the pinned push client and db scripts exactly once, in order, as plain tags', () => {
  const html = fs.readFileSync(TRACKER_HTML, 'utf8');
  assertListedScriptsPlain(TRACKER_HTML, html, [PUSH_CLIENT_SCRIPTS, DB_SCRIPTS]);
});

test('invoices.html loads the pinned push client, db and invoices scripts exactly once, in order, as plain tags', () => {
  const html = fs.readFileSync(INVOICES_HTML, 'utf8');
  assertListedScriptsPlain(INVOICES_HTML, html, [PUSH_CLIENT_SCRIPTS, DB_SCRIPTS, INVOICES_SCRIPTS]);
});

test('admin.html loads the pinned admin .js entries as plain tags', () => {
  const html = fs.readFileSync(ADMIN_HTML, 'utf8');
  assertListedScriptsPlain(ADMIN_HTML, html, [adminJsEntries]);
});

test('admin.html carries no inline style, script content, style attributes or event handlers', () => {
  const html = fs.readFileSync(ADMIN_HTML, 'utf8');
  assert.ok(!/<style\b/i.test(html), 'admin.html must not contain a <style> element');
  const scriptTagRe = /<script\b[^>]*>/gi;
  let match;
  while ((match = scriptTagRe.exec(html)) !== null) {
    assert.ok(/\bsrc\s*=/i.test(match[0]), `admin.html scripts must load via src only, found: ${match[0]}`);
  }
  assert.ok(!/\sstyle\s*=/i.test(html), 'admin.html must not contain style="..." attributes');
  assert.ok(!/\son[a-z]+\s*=/i.test(html), 'admin.html must not contain inline event handler attributes');
});

test('no page loads a core/db, push/ (except tray-state.js), invoices/ or admin/ script outside the pinned lists', () => {
  const pages = [
    [ROOT_INDEX_HTML, []],
    [PORTAL_HTML, []],
    [TRACKER_HTML, [PUSH_CLIENT_SCRIPTS, DB_SCRIPTS]],
    [INVOICES_HTML, [PUSH_CLIENT_SCRIPTS, DB_SCRIPTS, INVOICES_SCRIPTS]],
    [ADMIN_HTML, [adminJsEntries]]
  ];
  for (const [htmlPath, lists] of pages) {
    assertNoUnlistedSensitiveSrcs(htmlPath, fs.readFileSync(htmlPath, 'utf8'), lists);
  }
});

test('every local script src and stylesheet href in the five pages resolves to an existing file', () => {
  for (const htmlPath of [ROOT_INDEX_HTML, PORTAL_HTML, TRACKER_HTML, INVOICES_HTML, ADMIN_HTML]) {
    assertLocalAssetsResolve(htmlPath, fs.readFileSync(htmlPath, 'utf8'));
  }
});