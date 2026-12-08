import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const revoked = { _id: '507f1f77bcf86cd799439011', fullName: 'Revoked Dealer', role: 'dealer', dealerStatus: 'rejected', kycStatus: 'rejected', kycReviewAction: 'revoked', kycRejectionReason: 'Business documentation expired', kycReviewedAt: '2026-12-08T06:00:00Z' };

test('revoked dealer sees reason in top line, recurring reminder, and customer prices until re-approved', async ({ page }, testInfo) => {
  await page.clock.install(); await mockApi(page); await seedBrowserSession(page, 'account');
  let user = { ...revoked };
  for (const path of ['**/api/auth/refresh-token', '**/api/auth/me']) await page.route(path, route => route.fulfill({ json: { success: true, data: { accessToken: 'dealer-access', refreshToken: 'dealer-refresh', user } } }));
  await page.route(`**/api/products/${revoked._id}`, route => route.fulfill({ json: { success: true, data: { _id: revoked._id, name: 'Customer priced camera', sku: 'REVOKED-1', isActive: true, standardPrice: 150, applicablePrice: 150, stockQuantity: 10, images: [], specifications: [] } } }));
  await page.goto(`/products/${revoked._id}`);
  const dialog = page.getByRole('dialog', { name: 'Your dealer KYC has been revoked', exact: true });
  await expect(dialog).toContainText('Business documentation expired');
  await expect(dialog).not.toContainText(/customer pric|dealer prices|reminder repeats|Correct your business/i);
  await dialog.getByRole('button', { name: 'Understood', exact: true }).click();
  const notice = page.getByRole('status', { name: 'Dealer KYC revoked', exact: true });
  await expect(notice).not.toContainText(/customer pric|dealer prices/i); await expect(notice).toContainText('Business documentation expired');
  await expect(page.getByTestId('purchase-price')).toContainText('150');
  await expect(page.getByText('(Verified Dealer)', { exact: false })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('revoked-dealer-top-line.png') });
  await page.reload(); await expect(dialog).toHaveCount(0);
  await page.clock.fastForward(5 * 60 * 1000 + 15000);
  await expect(dialog).toBeVisible(); await expect(dialog).toContainText('Business documentation expired');
  user = { ...user, dealerStatus: 'approved', kycStatus: 'approved', kycReviewAction: 'approved', kycRejectionReason: '' };
  await page.evaluate(() => window.dispatchEvent(new Event('vinexus-push')));
  await expect(notice).toHaveCount(0); await expect(dialog).toHaveCount(0);
});

test('a rejected application is not shown as an admin revocation', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'account');
  const user = { ...revoked, kycReviewAction: 'rejected' };
  for (const path of ['**/api/auth/refresh-token', '**/api/auth/me']) await page.route(path, route => route.fulfill({ json: { success: true, data: { accessToken: 'dealer-access', user } } }));
  await page.goto('/account/profile');
  await expect(page.getByRole('heading', { name: 'Personal Information' })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Dealer KYC revoked' })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Your dealer KYC has been revoked' })).toHaveCount(0);
});
