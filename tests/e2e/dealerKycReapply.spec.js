import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id = '507f1f77bcf86cd799439011';
test('revoked dealer opens KYC form from reminder, corrects documents and submits for review', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'account');
  const user = { _id: id, role: 'dealer', fullName: 'Reapplying Dealer', dealerStatus: 'rejected', kycStatus: 'rejected', kycReviewAction: 'revoked', kycRejectionReason: 'Replace expired GST', kycReviewedAt: '2026-12-08T04:00:00Z' };
  for (const path of ['**/api/auth/refresh-token', '**/api/auth/me']) await page.route(path, route => route.fulfill({ json: { success: true, data: { accessToken: 'dealer-token', refreshToken: 'dealer-refresh', user } } }));
  let profile = { _id: id, companyName: 'Test Firm', status: 'rejected', kycReviewAction: 'revoked', kycRevocationReason: 'Replace expired GST', applicationState: 'submitted', kycReviewedAt: user.kycReviewedAt, applicationSubmittedAt: '2026-12-01T04:00:00Z', kycDocuments: ['aadhaar-front', 'aadhaar-back'].map(type => ({ type, url: 'https://files.example/old.pdf' })) };
  let submissions = 0;
  await page.route('**/api/dealers/profile', route => route.fulfill({ json: { success: true, data: { profile } } }));
  await page.route('**/api/dealers/kyc/documents', route => {
    profile = { ...profile, status: 'pending', kycDocuments: [...profile.kycDocuments, { type: 'gst', url: 'https://files.example/new-gst.pdf' }] };
    return route.fulfill({ json: { success: true, data: { profile } } });
  });
  await page.route('**/api/dealers/kyc/resubmit', route => {
    submissions++; profile = { ...profile, status: 'pending', applicationSubmittedAt: new Date().toISOString() };
    return route.fulfill({ json: { success: true, data: { profile } } });
  });
  await page.goto('/account/profile');
  await page.getByRole('dialog', { name: 'Your dealer KYC has been revoked' }).getByRole('link', { name: 'Reapply for KYC' }).click();
  await expect(page).toHaveURL('/account/kyc');
  await expect(page.getByRole('navigation', { name: 'Account sidebar' })).toBeVisible();
  const section = page.getByRole('region', { name: 'KYC resubmission' });
  await expect(section).toContainText('Replace expired GST');
  await expect(section.getByRole('button', { name: 'Submit KYC for review' })).toBeDisabled();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload GST Certificate', exact: true }).click();
  await (await chooser).setFiles({ name: 'updated-gst.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 updated fixture') });
  await expect(section.getByRole('button', { name: 'Submit KYC for review' })).toBeEnabled();
  await section.getByRole('button', { name: 'Submit KYC for review' }).click();
  await expect(section.getByRole('heading', { name: 'KYC application under review' })).toBeVisible();
  await expect(section).toContainText('Customer prices continue until the admin approves');
  expect(submissions).toBe(1); await expect(section.getByRole('button', { name: 'Submit KYC for review' })).toHaveCount(0);
});
