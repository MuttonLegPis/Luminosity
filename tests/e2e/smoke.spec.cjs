'use strict';
// Desktop Chromium E2E smoke suite covering the studio critical path and secondary screens (E2ET-01, E2ET-02, D-04, D-05, D-06).

const fs = require('node:fs');
const { test, expect, allowExpected401 } = require('./fixtures.cjs');

test('full studio workflow: login -> tracker -> client -> official invoice handoff -> PDF export', async ({ page }) => {
  // 1. Login at /luminosity/login.
  await page.goto('/luminosity/login');
  await expect(page.locator('#loginForm')).toBeVisible();
  await expect(page.locator('#studioUserId')).toBeVisible();
  await expect(page.locator('#passKey')).toBeVisible();
  await expect(page.locator('#loginBtn')).toBeVisible();

  await page.locator('#studioUserId').fill('alex');
  await page.locator('#passKey').fill('e2e-demo-pass');
  await page.locator('#loginBtn').click();

  // 2. Wait for the 1280ms shutter redirect into Tracker.
  await page.waitForURL('**/luminosity/tracker*', { timeout: 10000 });

  // 3. Wait for Tracker initial hydration to settle and confirm seeded project renders.
  await expect(page.locator('#fabBtn')).toBeVisible();
  await expect(page.locator('#trackerProgressBar')).not.toHaveClass(/is-active/, { timeout: 15000 });
  await expect(page.locator('tr', { hasText: 'Autumn Campaign Film' })).toBeVisible({ timeout: 10000 });

  // 4. Create a new client via UI.
  await page.locator('#viewClientsBtn').click();
  await expect(page.locator('#clientsView')).toBeVisible();
  await page.locator('#addClientBtn').click();
  await expect(page.locator('#clientModalOverlay')).toHaveClass(/open/);

  await page.locator('#clientNameInput').fill('Jordan Blake');
  await page.locator('#clientCompanyInput').fill('Apex Cinema');
  await page.locator('#clientEmailInput').fill('jordan@apex.example');
  await page.locator('#clientPhoneInput').fill('+1 555 0199');
  await page.locator('#clientNotesInput').fill('E2E created client');
  await page.locator('#saveClientBtn').click();

  await expect(page.locator('#clientModalOverlay')).not.toHaveClass(/open/);
  await expect(page.locator('#clientsGrid')).toContainText('Jordan Blake');

  // 5. Switch back to the project log view and create a new project linked to Jordan Blake.
  await page.locator('#viewClientsBtn').click();
  await expect(page.locator('#clientsView')).toBeHidden();

  // #fabBtn runs an infinite dropletIdleFloat CSS transform animation; skip Playwright's stability wait.
  await page.locator('#fabBtn').click({ force: true });
  await expect(page.locator('#dropletOverlay')).toHaveClass(/open/);

  await page.locator('#projectClientSelect').selectOption({ label: 'Jordan Blake — Apex Cinema' });

  await page.locator('#titleInput').fill('Winter Launch Spot');
  await page.locator('#modalStartDate').fill('2027-02-01');
  await page.locator('#modalEndDate').fill('2027-02-15');
  await page.locator('#deliverablesInput').fill('Hero film + social reels');
  await page.locator('#paymentInput').fill('6200');
  await page.locator('.status-opt[data-status="ongoing"]').click();
  await page.locator('#modalSaveBtn').click();

  await expect(page.locator('#dropletOverlay')).not.toHaveClass(/open/);
  const projectRow = page.locator('tr', { hasText: 'Winter Launch Spot' });
  await expect(projectRow).toBeVisible();

  // 6. Trigger Official Invoice handoff to /luminosity/invoices.
  await projectRow.locator('[data-action="open-invoice-generator"]').click();
  await page.waitForURL('**/luminosity/invoices*', { timeout: 10000 });

  // 7. Wait for Invoice Studio hydration to complete.
  await expect(page.locator('#btnExportPdf')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#invoiceProgressBar')).not.toHaveClass(/is-active/, { timeout: 15000 });

  // 8. Verify Phase 15 autofill invariants (D-04).
  await expect(page.locator('#billName')).toHaveValue('Jordan Blake');
  await expect(page.locator('#billCompany')).toHaveValue('Apex Cinema');
  await expect(page.locator('#billEmail')).toHaveValue('jordan@apex.example');

  const projectDetailsValue = await page.locator('#projectDetails').inputValue();
  expect(
    projectDetailsValue.includes('Hero film + social reels') || projectDetailsValue.includes('Winter Launch Spot'),
    `Expected #projectDetails to contain project title or deliverables, got: ${projectDetailsValue}`
  ).toBe(true);

  await expect(page.locator('#invoiceDate')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);

  const itemRows = page.locator('#itemsContainer .item-row');
  expect(await itemRows.count()).toBeGreaterThanOrEqual(1);
  const firstPrice = await itemRows.first().locator('.item-price').inputValue();
  expect(firstPrice).toMatch(/6200/);

  // Verify zero literal 'undefined', 'null', or 'NaN' strings on #sheet and form inputs.
  const sheetText = (await page.locator('#sheet').textContent()) || '';
  expect(sheetText).not.toMatch(/\b(undefined|null|NaN)\b/i);

  const formValues = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('input, textarea, select')).map((el) => ({
      id: el.id || el.name || el.className,
      value: String(el.value || '')
    }));
  });
  for (const field of formValues) {
    expect(field.value, `Field ${field.id} contained bad literal`).not.toMatch(/\b(undefined|null|NaN)\b/i);
  }

  // 9. Trigger real PDF export through #btnExportPdf and verify %PDF- download > 1000 bytes.
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.locator('#btnExportPdf').click()
  ]);

  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  const filePath = await download.path();
  expect(filePath, 'Expected Playwright download path to exist').toBeTruthy();

  const bytes = fs.readFileSync(filePath);
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');

  await expect(page.locator('#btnExportPdf')).toBeEnabled({ timeout: 15000 });
});

test('landing page loads cleanly with Studio Portal link and no admin link', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();
  await expect(page).toHaveTitle(/Luminav Films/i);
  await expect(page.locator('h1')).toContainText('Luminav Films');

  const portalLink = page.locator('a[href="/luminosity"], a[href="/luminosity/login"]');
  await expect(portalLink.first()).toBeVisible();

  const adminLinks = page.locator('a[href*="/admin"]');
  await expect(adminLinks).toHaveCount(0);
});

test('admin console shows lock screen on 401 and unlocks cleanly with mocked session', async ({ page }) => {
  allowExpected401(page, '/api/admin/users');
  await page.goto('/admin');

  await expect(page.locator('#adminGateView')).toBeVisible();
  await expect(page.locator('#adminConsoleView')).toBeHidden();
  await expect(page.locator('#adminProgressBar')).not.toHaveClass(/is-active/, { timeout: 15000 });

  await page.locator('#adminSecretInput').fill('e2e-admin-secret');
  await page.locator('#adminGateForm button[type="submit"]').click();

  await expect(page.locator('#adminConsoleView')).toBeVisible();
  await expect(page.locator('#adminGateView')).toBeHidden();
  await expect(page.locator('#adminProgressBar')).not.toHaveClass(/is-active/, { timeout: 15000 });

  const userRows = page.locator('#usersTableBody tr:not(.skeleton-row)');
  await expect(userRows).toHaveCount(1);
  await expect(userRows.first()).toContainText('alex');
  await expect(userRows.first()).toContainText('Alex Rivera');
  await expect(page.locator('#adminUserCountPill')).toBeVisible();
  await expect(page.locator('#adminUserCountPill')).toContainText('1');

  await page.locator('#lockConsoleBtn').click();
  await expect(page.locator('#adminGateView')).toBeVisible();
  await expect(page.locator('#adminConsoleView')).toBeHidden();
});
