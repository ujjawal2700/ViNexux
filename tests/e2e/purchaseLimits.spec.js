import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id = '507f1f77bcf86cd799439021';
const product = { _id: id, name: 'Limited Camera', sku: 'LIMIT-1', modelNumber: 'LIMIT-1', isActive: true, stockQuantity: 100, purchaseLimit: 20, standardPrice: 100, images: [], variants: [] };
test('admin saves a different purchase limit for an individual product', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const updates = [];
  let current = { ...product };
  await page.route(`**/api/admin/products/${id}`, route => {
    if (route.request().method() === 'PUT') { const body = route.request().postDataJSON(); updates.push(body); current = { ...current, ...body }; }
    return route.fulfill({ json: { success: true, data: current } });
  });
  await page.goto(`/admin/products/${id}`);
  const limit = page.getByRole('spinbutton', { name: 'Purchase limit', exact: true });
  await expect(limit).toHaveValue('20');
  await limit.fill('7');
  await page.getByRole('button', { name: 'Save Draft', exact: true }).first().click();
  await expect.poll(() => updates.length).toBeGreaterThan(0);
  expect(updates[0].purchaseLimit).toBe(7);
  await page.reload(); await expect(limit).toHaveValue('7');
});
for (const width of [1440, 390]) test(`cart enforces a product purchase cap despite abundant stock at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  await mockApi(page); await seedBrowserSession(page, 'account');
  let cart = { items: [{ productId: product, quantity: 12, priceSnapshot: 100 }] };
  const updates = [];
  await page.route('**/api/cart', route => route.fulfill({ json: { success: true, data: { cart } } }));
  await page.route(`**/api/cart/items/${id}`, route => { const body = route.request().postDataJSON(); updates.push(body); cart = { items: [{ ...cart.items[0], quantity: body.quantity }] }; return route.fulfill({ json: { success: true, data: { cart } } }); });
  await page.goto('/cart');
  await expect(page.getByText('Orders placed before 5:00 pm IST are dispatched the same day. Orders placed at or after 5:00 pm IST are dispatched the next day only for out of kota addresses.', { exact: true })).toBeVisible();
  const quantity = page.getByRole('spinbutton', { name: 'Quantity for Limited Camera' });
  await expect(quantity).toHaveAttribute('max', '20');
  await quantity.fill('21'); await quantity.press('Enter'); await expect(quantity).toHaveValue('12');
  expect(updates).toHaveLength(0);
  await quantity.fill('20'); await quantity.press('Enter'); await expect(quantity).toHaveValue('20');
  expect(updates[0].quantity).toBe(20);
});
test('storefront specifications always place Brand before HSN and technical fields', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'account');
  await page.route(`**/api/products/${id}`, route => route.fulfill({ json: { success: true, data: { ...product, hsnCode: '850440', brandId: { _id: '507f1f77bcf86cd799439022', name: 'FYBER', slug: 'fyber', isActive: true }, specifications: [{ key: 'HSN Code', value: '850440' }, { key: 'Ports', value: '8' }, { key: 'Brand', value: 'FYBER' }] } } }));
  await page.goto(`/products/${id}`);
  const specs = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Specifications', exact: true }) });
  await expect(specs.locator('tbody tr').first()).toContainText('Brand');
  await expect(specs.locator('tbody tr').first()).toContainText('FYBER');
  await expect(specs.locator('tbody tr td:first-child')).toHaveText(['Brand', 'HSN Code', 'Ports']);
  await expect(page.getByText('Purchase limit: 20 units per order across all variants.', { exact: true })).toBeVisible();
});
