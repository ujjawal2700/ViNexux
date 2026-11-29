import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

test('admin catalogue separates category levels and sends multiple selections together', async ({ page }) => {
  await mockApi(page);
  await seedBrowserSession(page, 'admin');
  const ids = ['11', '12', '13', '14'].map(suffix => `507f1f77bcf86cd7994390${suffix}`);
  const categories = [
    { _id: ids[0], name: 'Hardware', parentId: null },
    { _id: ids[1], name: 'Security', parentId: null },
    { _id: ids[2], name: 'Cameras', parentId: ids[1] },
    { _id: ids[3], name: 'IP Cameras', parentId: { _id: ids[2] } },
  ];
  await page.route('**/api/admin/categories**', route => route.fulfill({ json: { success: true, data: { categories } } }));
  let query;
  await page.route('**/api/admin/products?**', route => {
    query = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { success: true, data: { products: [], pagination: { total: 0 } } } });
  });
  await page.goto('/admin/products');
  await page.getByLabel('Header categories', { exact: true }).first().click();
  const headers = page.getByRole('group', { name: 'Header categories', exact: true });
  await expect(headers.getByRole('checkbox')).toHaveCount(2);
  await headers.getByLabel('Hardware').check();
  await headers.getByLabel('Security').check();
  await expect.poll(() => query?.get('headerCategoryIds')).toBe(ids.slice(0, 2).join(','));
  await page.getByLabel('Header categories', { exact: true }).first().click();
  await page.getByLabel('Main categories', { exact: true }).first().click();
  const mains = page.getByRole('group', { name: 'Main categories', exact: true });
  await expect(mains.getByRole('checkbox')).toHaveCount(1);
  await mains.getByLabel('Cameras', { exact: true }).check();
  await expect.poll(() => query?.get('mainCategoryIds')).toBe(ids[2]);
  expect(query.get('headerCategoryIds')).toBe(ids.slice(0, 2).join(','));
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect.poll(() => query?.has('headerCategoryIds') || query?.has('mainCategoryIds')).toBe(false);
});

for (const width of [1440, 390]) test(`catalogue category menus dismiss outside and keep selections at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const categories = [
    { _id: '507f1f77bcf86cd799439011', name: 'Security', parentId: null },
    { _id: '507f1f77bcf86cd799439012', name: 'Cameras', parentId: '507f1f77bcf86cd799439011' },
    { _id: '507f1f77bcf86cd799439013', name: 'IP Cameras', parentId: '507f1f77bcf86cd799439012' },
  ];
  await page.route('**/api/admin/categories**', route => route.fulfill({ json: { success: true, data: { categories } } }));
  await page.goto('/admin/products');
  const heading = page.getByRole('heading', { name: /Product Catalog/i }).first();
  for (const [label, choice] of [['Header categories', 'Security'], ['Main categories', 'Cameras'], ['Subcategories', 'IP Cameras']]) {
    const trigger = page.getByLabel(label, { exact: true }).first();
    const options = page.getByRole('group', { name: label, exact: true });
    await trigger.click();
    await options.getByRole('checkbox', { name: choice, exact: true }).check();
    await expect(options).toBeVisible();
    await heading.click();
    await expect(options).toBeHidden();
    await trigger.click();
    await expect(options.getByRole('checkbox', { name: choice, exact: true })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(options).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  await page.getByLabel('Header categories', { exact: true }).first().click();
  const mainTrigger = page.getByLabel('Main categories', { exact: true }).first();
  // On narrow layouts the open menu overlays the next row's trigger.
  // Keyboard focus must dismiss it before the next trigger can be clicked.
  if (width < 640) await mainTrigger.focus();
  await mainTrigger.click();
  await expect(page.getByRole('group', { name: 'Header categories', exact: true })).toBeHidden();
  await expect(page.getByRole('group', { name: 'Main categories', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).focus();
  await expect(page.getByRole('group', { name: 'Main categories', exact: true })).toBeHidden();
});
