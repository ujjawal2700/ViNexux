import { choosePosTestCustomer } from './posTestCustomer.js';
import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
test('POS displays the original subtotal and discount separately from GST and total', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin'); await page.goto('/admin/pos');
  await choosePosTestCustomer(page);
  await page.getByRole('button', { name: /E2E Product E2E-001/ }).click();
  await page.getByLabel('E2E Product quantity', { exact: true }).fill('2');
  await page.getByLabel('Unit price (₹)', { exact: true }).fill('2900');
  await page.getByLabel('Discount (%)', { exact: true }).fill('20');
  const breakdown = page.locator('dl').first();
  await expect(breakdown).toContainText('Item subtotal (incl. GST)₹5,800.00');
  await expect(breakdown).toContainText('Discount−₹1,160.00');
  await expect(breakdown).toContainText('Taxable amount after discount₹3,932.20');
  await expect(breakdown).toContainText('Total₹4,640.00');
});
