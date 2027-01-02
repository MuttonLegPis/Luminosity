'use strict';
// Shared Playwright test fixture with automatic offline mocks and console/pageerror/CSP error gate (E2ET-01, E2ET-02, D-06).

const { test: base, expect } = require('@playwright/test');
const { installE2EMocks, buildMockSession, MOCK_USER } = require('./mocks.cjs');

const CSP_ERROR_RE = /Content Security Policy|Refused to/i;
const installedContexts = new WeakMap();

async function ensureMocks(context) {
  if (!installedContexts.has(context)) {
    const installed = await installE2EMocks(context);
    installedContexts.set(context, installed);
  }
  return installedContexts.get(context);
}

async function seedAuthenticatedSession(page, options) {
  const session = buildMockSession(options);
  const currentUrl = page.url();
  const isHttpOrigin = /^https?:\/\//i.test(currentUrl);

  if (isHttpOrigin) {
    await page.evaluate((sess) => {
      sessionStorage.setItem('luminosity:auth_session', JSON.stringify(sess));
      localStorage.setItem('luminosity:active_user_id', sess.user.id);
    }, session);
  } else {
    await page.addInitScript((sess) => {
      try {
        sessionStorage.setItem('luminosity:auth_session', JSON.stringify(sess));
        localStorage.setItem('luminosity:active_user_id', sess.user.id);
      } catch {
        // Ignore non-origin documents such as about:blank.
      }
    }, session);
  }

  return session;
}

const test = base.extend({
  mockState: async ({ context }, use) => {
    const installed = await ensureMocks(context);
    await use(installed);
  },

  page: async ({ context, page }, use) => {
    await ensureMocks(context);

    const consoleErrors = [];
    const pageErrors = [];
    const cspViolations = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    page.on('pageerror', (err) => {
      pageErrors.push(err && err.stack ? err.stack : String(err));
    });

    await page.exposeBinding('__e2eRecordCspViolation', (_source, detail) => {
      cspViolations.push(detail);
    });

    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        if (typeof window.__e2eRecordCspViolation === 'function') {
          window.__e2eRecordCspViolation({
            violatedDirective: e.violatedDirective,
            effectiveDirective: e.effectiveDirective,
            blockedURI: e.blockedURI,
            sourceFile: e.sourceFile,
            lineNumber: e.lineNumber
          });
        }
      });
    });

    await use(page);

    const cspConsoleErrors = consoleErrors.filter((text) => CSP_ERROR_RE.test(text));
    const allCsp = [
      ...cspViolations.map((v) => JSON.stringify(v)),
      ...cspConsoleErrors
    ];

    expect(allCsp, `Unexpected CSP violation(s):\n${allCsp.join('\n')}`).toEqual([]);
    expect(pageErrors, `Unexpected uncaught pageerror(s):\n${pageErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Unexpected console error(s):\n${consoleErrors.join('\n')}`).toEqual([]);
  }
});

module.exports = {
  test,
  expect,
  seedAuthenticatedSession,
  buildMockSession,
  MOCK_USER
};
