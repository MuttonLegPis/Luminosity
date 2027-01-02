'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const LOADING_CSS_PATH = path.join(ROOT, 'luminosity/styles/loading.css');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function assertNoInlineScriptsOrHandlers(html, label) {
  const scriptTags = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const tag of scriptTags) {
    assert.match(tag, /<script\b[^>]*\bsrc="\/luminosity\/scripts\//i, `${label}: script tag must load local /luminosity/scripts/ src`);
    const inner = tag.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    assert.equal(inner, '', `${label}: inline script body is forbidden`);
  }
  const inlineHandlers = html.match(/\son[a-z]+\s*=/gi) || [];
  assert.deepEqual(inlineHandlers, [], `${label}: inline event handlers are forbidden`);
}

test('loading.css defines surface-aware tokens, skeletons, progress bar, spinners, and reduced-motion fallbacks', () => {
  assert.equal(fs.existsSync(LOADING_CSS_PATH), true, 'luminosity/styles/loading.css must exist');
  const css = fs.readFileSync(LOADING_CSS_PATH, 'utf8');

  assert.doesNotMatch(css, /javascript:/i, 'loading.css must not contain javascript:');
  assert.doesNotMatch(css, /expression\s*\(/i, 'loading.css must not contain expression(');
  assert.doesNotMatch(css, /url\s*\(\s*['"]?https?:/i, 'loading.css must not load external URLs');
  assert.doesNotMatch(css, /@import\b/i, 'loading.css must not use @import');

  for (const token of [
    '--loading-track',
    '--loading-accent',
    '--loading-skeleton-base',
    '--loading-skeleton-shimmer',
    '--loading-skeleton-border',
    '--loading-spinner-track',
    '--loading-spinner-head',
    '--loading-spinner-ink',
    '.loading-surface-light',
    '.skeleton',
    '.skeleton-line',
    '.skeleton-line--sm',
    '.skeleton-line--md',
    '.skeleton-line--lg',
    '.skeleton-row',
    '.skeleton-card',
    '.loading-progress-bar',
    '.btn.is-loading',
    '.portal-btn.is-loading',
    'prefers-reduced-motion: reduce',
    'animation: none'
  ]) {
    assert.ok(css.includes(token), `loading.css must include ${token}`);
  }
});

test('Portal, Tracker, and Invoices link loading.css and maintain strict CSP hygiene', () => {
  const pages = [
    'luminosity/index.html',
    'luminosity/tracker.html',
    'luminosity/invoices.html'
  ];

  for (const rel of pages) {
    const html = read(rel);
    assert.match(
      html,
      /<link\s+rel="stylesheet"\s+href="\/luminosity\/styles\/loading\.css">/i,
      `${rel} must link /luminosity/styles/loading.css`
    );
    assertNoInlineScriptsOrHandlers(html, rel);
  }
});

test('Tracker and Invoices render top .loading-progress-bar with role="progressbar"', () => {
  const trackerHtml = read('luminosity/tracker.html');
  assert.match(
    trackerHtml,
    /<div\b[^>]*class="loading-progress-bar"[^>]*role="progressbar"[^>]*>/i,
    'tracker.html must include .loading-progress-bar with role="progressbar"'
  );

  const invoicesHtml = read('luminosity/invoices.html');
  assert.match(
    invoicesHtml,
    /<div\b[^>]*class="loading-progress-bar"[^>]*role="progressbar"[^>]*>/i,
    'invoices.html must include .loading-progress-bar with role="progressbar"'
  );
});

test('Portal, Tracker, and Invoice scripts wire deterministic loading states and PDF ignoreElements', () => {
  const portalJs = read('luminosity/scripts/portal/app.js');
  assert.ok(portalJs.includes("classList.toggle('is-loading', active)"), 'portal/app.js must toggle .is-loading');
  assert.ok(portalJs.includes("setAttribute('aria-busy', 'true')"), 'portal/app.js must set aria-busy');
  assert.ok(portalJs.includes("removeAttribute('aria-busy')"), 'portal/app.js must clear aria-busy');

  const trackerJs = read('luminosity/scripts/tracker/app.js');
  assert.ok(trackerJs.includes('function setTrackerLoading(active)'), 'tracker/app.js must define setTrackerLoading');
  assert.ok(trackerJs.includes('renderTrackerTableSkeletons'), 'tracker/app.js must render table skeletons when no optimistic cache');
  assert.ok(trackerJs.includes("saveBtn.classList.add('is-loading')"), 'tracker/app.js must toggle #modalSaveBtn.is-loading');
  assert.ok(trackerJs.includes("saveBtn.classList.remove('is-loading')"), 'tracker/app.js must clear #modalSaveBtn.is-loading');
  assert.match(trackerJs, /finally\s*\{[\s\S]*?setTrackerLoading\(false\)/, 'tracker/app.js must clear loading in finally');

  const exportJs = read('luminosity/scripts/invoices/export.js');
  assert.match(
    exportJs,
    /ignoreElements[\s\S]*?loading-progress-bar/,
    'invoices/export.js must exclude .loading-progress-bar in html2canvas ignoreElements'
  );
  assert.ok(exportJs.includes("btnEl.classList.add('is-loading')"), 'invoices/export.js must toggle .is-loading');
  assert.ok(exportJs.includes("btnEl.classList.remove('is-loading')"), 'invoices/export.js must remove .is-loading in finally');

  const formJs = read('luminosity/scripts/invoices/form.js');
  assert.ok(formJs.includes("btn.classList.add('is-loading')"), 'invoices/form.js must toggle #btnSaveInvoice.is-loading');
  assert.ok(formJs.includes("btn.classList.remove('is-loading')"), 'invoices/form.js must clear #btnSaveInvoice.is-loading in finally');

  const dataJs = read('luminosity/scripts/invoices/data.js');
  assert.ok(dataJs.includes('skeleton-row'), 'invoices/data.js must render .skeleton-row placeholders in renderDatabaseView');
  assert.match(dataJs, /try\s*\{[\s\S]*?getHistoryIndex\(\)[\s\S]*?\}\s*catch/, 'invoices/data.js must catch getHistoryIndex errors cleanly');
});
