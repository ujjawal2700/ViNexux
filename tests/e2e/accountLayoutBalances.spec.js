import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

async function setup(page, role = 'customer') {
  await mockApi(page); await seedBrowserSession(page, 'account');
  const user = { _id: '507f1f77bcf86cd799439011', fullName: 'Account Buyer', name: 'Account Buyer', email: 'buyer@example.test', phone: '9876543210', role, accountStatus: 'active' };
  await page.route('**/api/auth/me', route => route.fulfill({ json: { success: true, data: { user } } }));
  await page.route('**/api/auth/refresh-token', route => route.fulfill({ json: { success: true, data: { user, accessToken: 'account-access', refreshToken: 'customer-refresh' } } }));
  await page.route('**/api/pos/my-balance', route => route.fulfill({ json: { success: true, data: { closingBalance: 1250, outstanding: 1250, overdue: 250, creditBalance: 0 } } }));
}

test('quotations retain account navigation and dealer map stays within the account content', async ({ page }, testInfo) => {
  await setup(page); await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/account/quotations');
  const nav = page.getByRole('navigation', { name: 'Account sidebar' });
  await expect(nav).toBeVisible(); await expect(page.getByRole('heading', { name: 'My Quotations' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'My Quotations' })).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: testInfo.outputPath('quotations-sidebar.png') });
  await page.route('**/api/dealers/application**', route => route.fulfill({ json: { success: true, data: { profile: null } } }));
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await nav.getByRole('link', { name: 'Become a Dealer' }).click();
  await expect(page.getByRole('heading', { name: 'Become a Dealer' })).toBeVisible();
  await expect(nav).toBeVisible();
  const map = page.locator('[aria-label="Office location map"]'); await expect(map).toBeVisible();
  const picker = map.locator('xpath=../..'); await expect(picker).toHaveCSS('isolation', 'isolate');
  await map.scrollIntoViewIfNeeded();
  const mapBox = await map.boundingBox(), pane = await page.locator('main').last().boundingBox();
  expect(mapBox.x).toBeGreaterThanOrEqual(pane.x); expect(mapBox.x + mapBox.width).toBeLessThanOrEqual(pane.x + pane.width + 1);
  await page.screenshot({ path: testInfo.outputPath('dealer-map-contained.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await map.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('dealer-map-mobile.png') });
});

for (const role of ['customer', 'dealer']) test(`${role} profile shows summary balances without ledger history`, async ({ page }) => {
  await setup(page, role); await page.goto('/account/profile');
  const summary = page.getByRole('region', { name: 'Account balance summary' });
  await expect(summary).toContainText('₹1,250.00'); await expect(summary).toContainText('₹250.00');
  await expect(summary).toContainText('Payable by you');
  await expect(summary.getByRole('table')).toHaveCount(0);
  await expect(summary.getByRole('link')).toHaveCount(0);
  await page.route('**/api/pos/my-balance', route => route.fulfill({ json: { success: true, data: { closingBalance: -500, outstanding: 0, overdue: 0, creditBalance: 500 } } }));
  await page.evaluate(() => window.dispatchEvent(new Event('vinexus-push')));
  await expect(summary).toContainText('Credit in your favour'); await expect(summary).toContainText('₹500.00');
  await page.route('**/api/pos/my-balance', route => route.fulfill({ status: 503, json: { success: false } }));
  await page.evaluate(() => window.dispatchEvent(new Event('vinexus-push')));
  await expect(summary.getByRole('alert')).toContainText('Could not load your balance');
  await expect(summary.getByRole('definition')).toHaveCount(0);
});
