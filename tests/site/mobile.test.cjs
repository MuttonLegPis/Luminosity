'use strict';

// Guards the Phase 14 breakpoint & desktop-preservation contract:
//   - Every top-level block in luminosity/styles/mobile.css is either the single
//     `.m-only { display: none; }` hide rule or begins `@media screen and (max-width: 768px)`
//   - Every wired HTML page sets `viewport-fit=cover`, carries its page-* body
//     class, and loads `/luminosity/styles/mobile.css` after its desktop CSS
//     and after the last inline `</style>` block.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MOBILE_CSS, PORTAL_HTML, TRACKER_HTML, INVOICES_HTML, ADMIN_HTML } = require('../_paths.cjs');

const WIRED = [
  {
    name: 'luminosity/index.html',
    htmlPath: PORTAL_HTML,
    bodyClass: 'page-portal',
    desktopCss: null
  },
  {
    name: 'tracker.html',
    htmlPath: TRACKER_HTML,
    bodyClass: 'page-tracker',
    desktopCss: '/luminosity/styles/tracker.css'
  },
  {
    name: 'invoices.html',
    htmlPath: INVOICES_HTML,
    bodyClass: 'page-invoices',
    desktopCss: '/luminosity/styles/invoices.css'
  },
  {
    name: 'admin.html',
    htmlPath: ADMIN_HTML,
    bodyClass: 'page-admin',
    desktopCss: '/luminosity/styles/admin.css'
  }
];

function extractTopLevelBlocks(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = [];
  let depth = 0;
  let blockStart = -1;
  let headerStart = 0;

  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    if (ch === '{') {
      if (depth === 0) {
        blockStart = i;
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      assert.ok(depth >= 0, 'Unbalanced closing brace in mobile.css');
      if (depth === 0) {
        const prelude = stripped.slice(headerStart, blockStart).trim();
        const body = stripped.slice(blockStart + 1, i).trim();
        blocks.push({ prelude, body });
        headerStart = i + 1;
      }
    }
  }
  assert.equal(depth, 0, 'Unclosed brace in mobile.css');
  const trailing = stripped.slice(headerStart).trim();
  assert.equal(trailing, '', `Unexpected trailing tokens in mobile.css: ${trailing}`);
  return blocks;
}

test('mobile.css only has the .m-only hide rule outside @media screen and (max-width: 768px)', () => {
  const css = fs.readFileSync(MOBILE_CSS, 'utf8');
  const blocks = extractTopLevelBlocks(css);
  assert.ok(blocks.length >= 2, 'mobile.css should have at least .m-only and one @media block');

  let mOnlyCount = 0;
  for (const block of blocks) {
    if (block.prelude === '.m-only') {
      mOnlyCount++;
      assert.match(block.body, /^display\s*:\s*none\s*;?$/i, '.m-only outside @media may only set display: none');
    } else {
      assert.ok(
        block.prelude.startsWith('@media screen and (max-width: 768px)'),
        `Every non-.m-only top-level block must start with "@media screen and (max-width: 768px)", found: "${block.prelude}"`
      );
    }
  }
  assert.equal(mOnlyCount, 1, 'mobile.css must declare .m-only outside @media exactly once');
});

for (const page of WIRED) {
  test(`${page.name} wires viewport-fit=cover, ${page.bodyClass} body class, and mobile.css load order`, () => {
    const html = fs.readFileSync(page.htmlPath, 'utf8');

    const viewportMatch = html.match(/<meta\b[^>]*name\s*=\s*["']viewport["'][^>]*>/i);
    assert.ok(viewportMatch, `${page.name}: missing viewport meta tag`);
    assert.match(viewportMatch[0], /viewport-fit=cover/i, `${page.name}: viewport must include viewport-fit=cover`);

    const bodyMatch = html.match(/<body\b([^>]*)>/i);
    assert.ok(bodyMatch, `${page.name}: missing <body> tag`);
    const classMatch = bodyMatch[1].match(/\bclass\s*=\s*["']([^"']*)["']/i);
    assert.ok(classMatch, `${page.name}: <body> must carry a class attribute`);
    const bodyClasses = classMatch[1].split(/\s+/).filter(Boolean);
    assert.ok(bodyClasses.includes(page.bodyClass), `${page.name}: <body> must include class "${page.bodyClass}"`);

    const mobileCssIdx = html.indexOf('/luminosity/styles/mobile.css');
    assert.ok(mobileCssIdx > -1, `${page.name}: must link /luminosity/styles/mobile.css`);

    if (page.desktopCss) {
      const desktopCssIdx = html.indexOf(page.desktopCss);
      assert.ok(desktopCssIdx > -1, `${page.name}: missing desktop stylesheet ${page.desktopCss}`);
      assert.ok(
        mobileCssIdx > desktopCssIdx,
        `${page.name}: mobile.css must be linked after ${page.desktopCss}`
      );
    }

    const lastStyleCloseIdx = html.lastIndexOf('</style>');
    if (lastStyleCloseIdx > -1) {
      assert.ok(
        mobileCssIdx > lastStyleCloseIdx,
        `${page.name}: mobile.css must be linked after the last </style>`
      );
    }
  });
}

test('mobile.css page-invoices rules never target inside #sheet', () => {
  const css = fs.readFileSync(MOBILE_CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const forbidden = [
    '#sheet',
    '.sheet-body',
    '.sheet-header',
    '.items-table',
    '.parties',
    '.company-block',
    '.totals-row',
    '.notes-block'
  ];
  const selectorRe = /([^{}]+)\{/g;
  let match;
  while ((match = selectorRe.exec(css)) !== null) {
    const rawSelector = match[1].trim();
    if (!rawSelector.includes('page-invoices')) continue;
    for (const part of rawSelector.split(',')) {
      if (!part.includes('page-invoices')) continue;
      for (const token of forbidden) {
        const tokenRe = new RegExp(`(^|[\\s>+~])${token.replace(/[.#]/g, '\\$&')}(?=$|[\\s>+~:.[,\\]])`);
        assert.ok(
          !tokenRe.test(part),
          `mobile.css selector "${part.trim()}" must not target "${token}" (breaks PDF/print output)`
        );
      }
    }
  }
});

test('luminosity/index.html (Portal) has no mobileTabBar', () => {
  const html = fs.readFileSync(PORTAL_HTML, 'utf8');
  assert.ok(!/id\s*=\s*["']mobileTabBar["']/i.test(html), 'Portal must not contain id="mobileTabBar"');
});
