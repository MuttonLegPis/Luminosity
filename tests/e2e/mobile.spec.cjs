'use strict';
// Mobile viewport (390x844) E2E smoke suite across all 5 routes (E2ET-02, D-03, D-05, D-06).

const { test, expect, seedAuthenticatedSession, allowExpected401 } = require('./fixtures.cjs');

async function assertNoHorizontalOverflow(page, routeLabel) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));

  expect(
    scrollWidth,
    `Horizontal overflow on ${routeLabel}: scrollWidth=${scrollWidth}px > clientWidth=${clientWidth}px`
  ).toBeLessThanOrEqual(clientWidth + 1);
}

test('landing page (/) renders cleanly on mobile with no overflow', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });

  await expect(page.getByRole('link', { name: 'Studio Portal' })).toBeVisible();
  await assertNoHorizontalOverflow(page, '/');
});

test('portal login (/luminosity/login) renders cleanly on mobile with no overflow', async ({ page }) => {
  await page.goto('/luminosity/login', { waitUntil: 'networkidle' });

  await expect(page.locator('#loginForm')).toBeVisible();
  await expect(page.locator('#loginBtn')).toBeVisible();
  await assertNoHorizontalOverflow(page, '/luminosity/login');
});

test('tracker (/luminosity/tracker) renders cleanly on mobile with no overflow', async ({ page }) => {
  await seedAuthenticatedSession(page);
  await page.goto('/luminosity/tracker', { waitUntil: 'networkidle' });

  await expect(page.locator('#trackerProgressBar')).not.toHaveClass(/\bis-active\b/);
  await expect(page.locator('#fabBtn')).toBeVisible();
  await expect(page.getByText('Autumn Campaign Film')).toBeVisible();
  await assertNoHorizontalOverflow(page, '/luminosity/tracker');
});

test('invoice studio (/luminosity/invoices) renders cleanly on mobile with no overflow', async ({ page }) => {
  await seedAuthenticatedSession(page);
  await page.goto('/luminosity/invoices', { waitUntil: 'networkidle' });

  await expect(page.locator('#invoiceProgressBar')).not.toHaveClass(/\bis-active\b/);
  await expect(page.locator('#mobileTabBar')).toBeVisible();
  await expect(page.locator('#mobileTabBar [data-mobile-tab="edit"]')).toBeVisible();
  await expect(page.locator('#mobileTabBar [data-mobile-tab="preview"]')).toBeVisible();
  await expect(page.locator('#mobilePreviewBtn')).toBeVisible();
  await expect(page.locator('#btnExportPdf')).toBeEnabled();
  await assertNoHorizontalOverflow(page, '/luminosity/invoices');

  await page.locator('#mobileTabBar [data-mobile-tab="preview"]').click();
  await expect(page.locator('#mobileExportBtn')).toBeVisible();
  await expect(page.locator('#mobileExportBtn')).toBeEnabled();
  await assertNoHorizontalOverflow(page, '/luminosity/invoices (preview)');
});

test('admin console (/admin) lock screen and unlocked view render cleanly on mobile with no overflow', async ({ page }) => {
  allowExpected401(page, '/api/admin/users');
  await page.goto('/admin', { waitUntil: 'networkidle' });

  await expect(page.locator('#adminGateView')).toBeVisible();
  await assertNoHorizontalOverflow(page, '/admin (locked)');

  await page.locator('#adminSecretInput').fill('e2e-admin-secret');
  await page.locator('#adminGateForm button[type="submit"]').click();

  await expect(page.locator('#adminConsoleView')).toBeVisible();
  await expect(page.locator('#adminProgressBar')).not.toHaveClass(/\bis-active\b/);
  await expect(page.locator('#usersTableBody tr').first()).toBeVisible();
  await assertNoHorizontalOverflow(page, '/admin (unlocked)');
});
