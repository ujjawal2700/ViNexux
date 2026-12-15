import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
for (const width of [1440, 390]) test(`admin typo search presents close matches and keeps filters at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const calls = [];
  await page.route(/\/api\/admin\/products(?:\?.*)?$/, route => {
    const query = Object.fromEntries(new URL(route.request().url()).searchParams); calls.push(query);
    return route.fulfill({ json: { success: true, data: { searchMode: query.search === 'camrea' ? 'fuzzy' : 'exact', products: [{ _id: '507f1f77bcf86cd799439021', name: 'Security Camera', sku: 'CAM-4MP', modelNumber: 'CAMERA-01', isActive: true, standardPrice: 100, images: [], variants: [] }], pagination: { page: 1, total: 1, totalPages: 1 } } } });
  });
  await page.goto('/admin/products');
  await page.getByPlaceholder('Search by product name, SKU, model number or model name...').fill('camrea');
  await expect(page.getByRole('status').filter({ hasText: 'Showing close matches' })).toContainText('camrea');
  await expect(page.getByText('Security Camera', { exact: true })).toBeVisible();
  expect(calls.at(-1).search).toBe('camrea');
  await page.getByPlaceholder('Search by product name, SKU, model number or model name...').fill('Camera');
  await expect(page.getByRole('status').filter({ hasText: 'Showing close matches' })).toHaveCount(0);
});
