import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id = '507f1f77bcf86cd799439011';
const product = { _id: id, name: 'Special-order camera', sku: 'DEMAND-1', modelNumber: 'DEMAND-1', isActive: true, isOnDemand: true, stockQuantity: 0, standardPrice: 100, images: [], specifications: [] };

for (const card of [true, false]) test(`on-demand enquiry from ${card ? 'product card' : 'product detail'} asks for requirements without using the cart`, async ({ page }, testInfo) => {
  await mockApi(page); await seedBrowserSession(page, 'account');
  let submitted, cartWrites = 0;
  await page.route('**/api/products?*', route => route.fulfill({ json: { success: true, data: { products: [product], pagination: { total: 1, totalPages: 1, page: 1 } } } }));
  await page.route(`**/api/products/${id}`, route => route.fulfill({ json: { success: true, data: { product } } }));
  await page.route('**/api/cart/items', route => { cartWrites++; return route.fulfill({ json: { success: true } }); });
  await page.route('**/api/enquiries/availability', route => {
    submitted = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { success: true, data: { enquiry: { _id: id, enquiryType: 'on-demand' } } } });
  });
  await page.goto(card ? '/products' : `/products/${id}`);
  await expect(page.getByText(/^on demand delivery$/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'On demand delivery', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'On-demand delivery enquiry' });
  await dialog.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  expect(submitted).toBeUndefined();
  await dialog.getByLabel('Description *', { exact: true }).fill('Please arrange 10 cameras for delivery next Friday.');
  await page.screenshot({ path: testInfo.outputPath('on-demand-enquiry.png') });
  await dialog.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Your enquiry has been sent');
  expect(submitted).toEqual({ productId: id, message: 'Please arrange 10 cameras for delivery next Friday.' });
  expect(cartWrites).toBe(0);
});

test('admin toggles on-demand delivery and the setting survives a reload', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const row = { ...product, isOnDemand: false }; let updated;
  await page.route(`**/api/admin/products/${id}`, route => {
    if (route.request().method() === 'PUT') { updated = route.request().postDataJSON(); Object.assign(row, updated); }
    return route.fulfill({ json: { success: true, data: row } });
  });
  await page.goto(`/admin/products/${id}`);
  await page.getByLabel('On demand delivery', { exact: true }).check();
  await page.getByRole('button', { name: 'Save & Publish', exact: true }).click();
  await expect.poll(() => updated?.isOnDemand).toBe(true);
  await page.reload();
  await expect(page.getByLabel('On demand delivery', { exact: true })).toBeChecked();
});

test('registration presents separate required Aadhaar front and back uploads', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto('/register');
  await page.getByRole('button', { name: 'Dealer / B2B', exact: true }).click();
  for (const label of ['Aadhaar front photo', 'Aadhaar back photo']) {
    const input = page.getByLabel(new RegExp(label));
    await expect(input).toHaveCount(1);
    await input.setInputFiles({ name: `${label}.png`, mimeType: 'image/png', buffer: Buffer.from('photo fixture') });
    await expect(page.getByText(`${label}.png`, { exact: true })).toBeVisible();
  }
});

test('normal-user on-demand requests appear in B2C enquiries with an On demand flag', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin'); let userType;
  const enquiry = { _id: id, enquiryNumber: 'VNX-ON-DEMAND', enquiryType: 'on-demand', userType: 'customer', status: 'new', message: 'Please arrange delivery next week.', createdAt: new Date().toISOString(), contactName: 'Retail Customer', contactEmail: 'retail@example.test', contactPhone: '9876543210', userId: { fullName: 'Retail Customer', email: 'retail@example.test' }, items: [{ productId: product, productName: product.name, quantity: 1, priceShown: 0 }] };
  await page.route('**/api/admin/enquiries?*', route => {
    userType = new URL(route.request().url()).searchParams.get('userType');
    return route.fulfill({ json: { success: true, data: { enquiries: [enquiry], pagination: { total: 1, totalPages: 1 } } } });
  });
  await page.goto('/admin/enquiries/customers');
  const row = page.getByRole('row').filter({ hasText: 'VNX-ON-DEMAND' });
  await expect(row.getByText('On demand', { exact: true })).toBeVisible();
  await expect(row).toContainText('Please arrange delivery next week.');
  expect(userType).toBe('customer');
});
