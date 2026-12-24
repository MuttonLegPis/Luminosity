'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../_paths.cjs');

const html = fs.readFileSync(P.ROOT_INDEX_HTML, 'utf8');
const vercel = JSON.parse(fs.readFileSync(P.VERCEL_JSON, 'utf8'));

test('landing: brand, palette, fonts, copy', () => {
  for (const s of ['#12100e', '#d9a463', 'Plus Jakarta Sans', 'JetBrains Mono', 'Coming Soon',
    'Luminav Films', '/luminosity/images/logo-dark.png', 'prefers-reduced-motion', '<meta name="viewport"']) {
    assert.ok(html.includes(s), 'missing: ' + s);
  }
});

test('landing: no scripts, manifest, or app includes', () => {
  assert.ok(!/<script/i.test(html), 'script tag present');
  assert.ok(!/rel=["']manifest["']/i.test(html));
  for (const s of ['auth.js', 'db.js', 'sw.js', 'serviceWorker']) {
    assert.ok(!html.includes(s), 'forbidden reference: ' + s);
  }
});

test('landing: portal link, no admin disclosure', () => {
  assert.ok(html.includes('href="/luminosity"'));
  assert.ok(!/admin/i.test(html), 'admin mentioned');
});

test('landing: CSP-clean origins and no inline handlers', () => {
  const urls = html.match(/https?:\/\/[^\s"'<>)]+/g) || [];
  for (const u of urls) {
    const host = new URL(u).hostname;
    assert.ok(['fonts.googleapis.com', 'fonts.gstatic.com'].includes(host), 'disallowed origin: ' + host);
  }
  assert.ok(!/\son[a-z]+\s*=/i.test(html), 'inline event handler present');
});

test('landing: logo file exists', () => {
  assert.ok(fs.existsSync(path.join(P.ROOT, 'luminosity', 'images', 'logo-dark.png')));
});

test('landing: vercel rewrites / to /index.html', () => {
  assert.ok(vercel.rewrites.some((r) => r.source === '/' && r.destination === '/index.html'));
});

test('landing: accessibility details', () => {
  assert.ok(html.includes(':focus-visible'));
  const rule = html.match(/\.portal-link\s*\{[^}]*\}/);
  assert.ok(rule, '.portal-link rule missing');
  const m = rule[0].match(/min-height:\s*(\d+)px/);
  assert.ok(m && Number(m[1]) >= 44, 'portal-link min-height >= 44px required');
  const anchors = html.match(/<a\b[^>]*>/gi) || [];
  for (const a of anchors) {
    if (/target=["']_blank["']/i.test(a)) assert.ok(/rel=["'][^"']*noopener/i.test(a), 'target=_blank without noopener');
  }
  assert.match(html, /<title>[^<]*Coming Soon[^<]*<\/title>/);
  assert.match(html, /<meta name="description"/);
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<meta name="theme-color" content="#12100e"/);
});
