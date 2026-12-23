import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { calculateManualQuotation } from '../../shared/adminQuotation.js';
import { generateAdminQuotationPdf } from '../../backend/src/services/adminQuotationPdf.service.js';
import { quoteSettingsFixture } from '../fixtures/cctvQuote.js';
const catalogId = '507f1f77bcf86cd799439021', catalogVariantId = '507f1f77bcf86cd799439022';
const catalogItem = { productId: catalogId, variantId: catalogVariantId, name: 'IP Camera — 4MP', sku: 'CAMERA-4MP', modelNumber: 'CAM-4MP', unitPrice: 150, stockQuantity: 5 };
const customerId = '507f1f77bcf86cd799439012', quoteId = '507f1f77bcf86cd799439014';
const account = { _id: customerId, fullName: 'Quotation Customer', email: 'buyer@example.test', phone: '9876543210', address: 'Warehouse, Kota', role: 'installer' };
const initial = () => ({ _id: quoteId, __v: 0, title: 'Warehouse Option A', quoteNumber: 'VNQ-TEST-001', userId: customerId, source: 'admin', status: 'open', sentAt: null,
  seller: quoteSettingsFixture.seller, selection: { state: 'Rajasthan' }, customer: { name: account.fullName, email: account.email, phone: account.phone, address: account.address, message: 'Warehouse installation' },
  pricing: calculateManualQuotation([{ name: 'Security camera', quantity: 2, unitPrice: 100 }], 18, 'Rajasthan', 'Rajasthan'), terms: 'Valid for seven days.', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 604800000).toISOString(), revisions: [], messages: [] });
async function setup(page, { received = false, readOnly = false } = {}) {
  await mockApi(page); await seedBrowserSession(page, received ? 'account' : 'admin');
  const state = { quote: initial(), published: null, creates: [], sends: 0, deleted: false, calls: [], searches: [], products: [catalogItem] };
  if (received) {
    state.published = structuredClone(state.quote); state.published.sentAt = new Date().toISOString(); state.published.status = 'sent';
    await page.route('**/api/auth/refresh-token', route => route.fulfill({ json: { success: true, data: { accessToken: 'quote-access', refreshToken: 'customer-refresh', user: { ...account, name: account.fullName } } } }));
    await page.route('**/api/auth/me', route => route.fulfill({ json: { success: true, data: { user: { ...account, name: account.fullName } } } }));
  }
  if (readOnly) await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: { 'customer-quotations': { read: true, write: false } } } } } }));
  await page.route(/\/api\/(?:admin\/customer-quotations|received-quotations)(?:[/?]|$)/, async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method(), path = url.pathname;
    state.calls.push({ method, path });
    const reply = data => route.fulfill({ json: { success: true, data } });
    if (path.endsWith('/defaults')) return reply({ seller: quoteSettingsFixture.seller, terms: 'Valid for seven days.', gstRate: 18, validityDays: 7 });
    if (path.endsWith('/products')) { state.searches.push(Object.fromEntries(url.searchParams)); return reply({ products: state.products, pagination: { total: state.products.length, page: 1, totalPages: 1 } }); }
    if (path.endsWith('/accounts')) return reply({ accounts: [account] });
    if (path.endsWith('/pdf')) return route.fulfill({ contentType: 'application/pdf', body: await generateAdminQuotationPdf(received ? state.published : state.quote), headers: { 'Content-Disposition': 'attachment; filename="quotation.pdf"' } });
    if (method === 'POST' && path.endsWith('/customer-quotations')) {
      const data = req.postDataJSON(); state.creates.push(data);
      state.quote = { ...initial(), title: data.title, userId: data.userId, customer: data.userId ? initial().customer : { name: 'Unassigned quotation', email: '', phone: '', message: data.notes }, pricing: calculateManualQuotation(data.lines, data.gstRate, 'Rajasthan', 'Rajasthan'), terms: data.terms };
      return reply({ quote: state.quote });
    }
    if (method === 'POST' && path.endsWith('/send')) {
      state.sends++; state.quote.sentAt = new Date().toISOString(); state.quote.status = 'sent'; state.quote.__v++;
      state.published = structuredClone(state.quote); return reply({ quote: state.quote });
    }
    if (method === 'PUT' && path.endsWith('/status')) { state.quote.status = req.postDataJSON().status; state.quote.__v++; return reply({ quote: state.quote }); }
    if (method === 'PUT' && path.endsWith('/details')) {
      const data = req.postDataJSON(); state.quote.revisions.push({ title: state.quote.title, pricing: state.quote.pricing, at: new Date().toISOString() });
      Object.assign(state.quote, { title: data.title, userId: data.userId, customer: data.userId ? initial().customer : { name: 'Unassigned quotation' }, terms: data.terms, pricing: calculateManualQuotation(data.lines, data.gstRate, 'Rajasthan', 'Rajasthan'), __v: state.quote.__v + 1 });
      return reply({ quote: state.quote });
    }
    if (method === 'DELETE') { state.deleted = true; return reply({ deleted: true }); }
    if (path.endsWith('/customer-quotations') || path.endsWith('/received-quotations')) return reply({ quotes: state.deleted ? [] : [received ? state.published : state.quote], pagination: { total: state.deleted ? 0 : 1, page: 1, totalPages: 1 } });
    return reply({ quote: received ? state.published : state.quote });
  });
  return state;
}

for (const width of [1440, 390]) test(`admin creates, names, sends, edits and deletes a quotation at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  const state = await setup(page);
  await page.goto('/admin/customer-quotations');
  await page.getByRole('button', { name: 'Create quotation', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Search customer account').fill('Quotation');
  await dialog.getByRole('button', { name: /Quotation Customer/ }).click();
  await dialog.getByLabel('Quotation name', { exact: true }).fill('Warehouse premium option');
  await dialog.getByLabel('Item name', { exact: true }).fill('Security package');
  await dialog.getByLabel('Quantity', { exact: true }).fill('2');
  await dialog.getByLabel('Unit price (₹)', { exact: true }).fill('1000');
  await dialog.getByRole('button', { name: 'Create quotation', exact: true }).click();
  await expect(page).toHaveURL(`/admin/customer-quotations/${quoteId}`);
  await expect(page.getByRole('heading', { name: 'Warehouse premium option', exact: true })).toBeVisible();
  expect(state.creates[0]).toMatchObject({ userId: customerId, title: 'Warehouse premium option', lines: [{ name: 'Security package', quantity: 2, unitPrice: 1000 }] });
  await expect(page.getByText('Not sent to account. Only admins can see this quotation.')).toBeVisible();
  await page.getByRole('button', { name: 'Send to account', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('sent to the customer account');
  expect(state.sends).toBe(1);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await page.getByRole('button', { name: 'Edit quotation', exact: true }).click();
  await dialog.getByLabel('Quotation name', { exact: true }).fill('Warehouse revised option');
  await dialog.getByRole('button', { name: 'Save quotation', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Warehouse revised option', exact: true })).toBeVisible();
  expect(state.published.title).toBe('Warehouse premium option');
  await page.getByRole('button', { name: 'Close quotation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reopen quotation', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reopen quotation', exact: true }).click();
  await page.getByRole('button', { name: 'Send again to account', exact: true }).click();
  expect(state.published.title).toBe('Warehouse revised option');
  expect(await page.locator('main').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('admin-named-quotation.png'), fullPage: true });
  await page.getByRole('button', { name: 'Delete quotation', exact: true }).click();
  await page.getByRole('button', { name: 'Delete quotation permanently', exact: true }).click();
  await expect(page).toHaveURL('/admin/customer-quotations');
  await expect(page.getByText('No quotations found.', { exact: true })).toBeVisible();
});

test('recipients can read/download sent quotations but have no management controls', async ({ page }) => {
  const state = await setup(page, { received: true });
  await page.goto('/account/received-quotations');
  await page.getByRole('link', { name: 'Warehouse Option A', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Warehouse Option A', exact: true })).toBeVisible();
  for (const name of ['Create quotation', 'Edit quotation', 'Send to account', 'Close quotation', 'Delete quotation']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download PDF', exact: true }).click(); await download;
  expect(state.calls.every(call => call.method === 'GET')).toBe(true);
});

test('read-only admins can inspect and download quotations without editing or deleting', async ({ page }) => {
  await setup(page, { readOnly: true });
  await page.goto(`/admin/customer-quotations/${quoteId}`);
  await expect(page.getByRole('button', { name: 'Download PDF', exact: true })).toBeVisible();
  for (const name of ['Create quotation', 'Edit quotation', 'Send to account', 'Close quotation', 'Delete quotation']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
});

test('admin PDF sharing downloads a branded attachment when native file sharing is unavailable', async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }); });
  await page.goto(`/admin/customer-quotations/${quoteId}`);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Share PDF', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/^VI-Nexus-.*\.pdf$/);
  await expect(page.getByRole('status')).toContainText('Attach it to WhatsApp, email');
});

test('account profile shortcuts create a quotation preassigned to that customer', async ({ page }) => {
  await setup(page);
  await page.route(`**/api/admin/customers/${customerId}`, route => route.fulfill({ json: { success: true, data: { customer: { ...account, role: 'customer', createdAt: new Date().toISOString() } } } }));
  await page.goto(`/admin/customers/${customerId}`);
  await page.getByRole('link', { name: 'Create quotation', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Create quotation', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Quotation recipient' })).toContainText('Quotation Customer');
});

test('CCTV admin creation stays in the admin panel and exposes quotation management', async ({ page }) => {
  await setup(page);
  await page.goto('/admin/quotations');
  await expect(page.getByRole('heading', { name: 'Quotations', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New CCTV Quote', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Admin-created', exact: true })).toHaveAttribute('href', '/admin/customer-quotations');
  await page.getByRole('link', { name: 'Create quotation', exact: true }).click();
  await expect(page).toHaveURL('/admin/customer-quotations?create=1');
  await expect(page.getByRole('dialog', { name: 'Create quotation', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel('Search customer account')).toBeVisible();
});

test('storefront customers keep their existing CCTV quote creation link', async ({ page }) => {
  await setup(page, { received: true });
  await page.goto('/account/quotations');
  await expect(page.getByRole('link', { name: 'New CCTV Quote', exact: true })).toHaveAttribute('href', '/cctv-quote');
  await expect(page.getByRole('link', { name: 'Manage quotations', exact: true })).toHaveCount(0);
});


for (const width of [1440, 390]) test(`admin searches and selects linked catalog products at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  const state = await setup(page);
  await page.goto(`/admin/customer-quotations?customer=${customerId}&create=1`);
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Quotation name', { exact: true }).fill('Catalog equipment quotation');
  await dialog.getByLabel('Search products', { exact: true }).fill('Camera');
  const results = dialog.getByRole('list', { name: 'Matching quotation products', exact: true });
  await results.getByRole('button', { name: 'Add IP Camera — 4MP to quotation', exact: true }).click();
  await expect(dialog.getByLabel('Search products', { exact: true })).toHaveValue('');
  await expect(results).toHaveCount(0);
  await expect(dialog.getByLabel('Item name', { exact: true })).toHaveValue('IP Camera — 4MP');
  await expect(dialog.getByLabel('Item name', { exact: true })).toHaveAttribute('readonly', '');
  await expect(dialog.getByLabel('Unit price (₹)', { exact: true })).toHaveValue('150');
  await expect(dialog.getByRole('link', { name: 'View selected product', exact: true })).toHaveAttribute('href', `/products/${catalogId}?variant=${catalogVariantId}`);
  await dialog.getByLabel('Quantity', { exact: true }).fill('2');
  await dialog.getByRole('button', { name: 'Add Item', exact: true }).click();
  await dialog.getByLabel('Item name', { exact: true }).nth(1).fill('Custom installation service');
  await dialog.getByLabel('Unit price (₹)', { exact: true }).nth(1).fill('25');
  await dialog.getByRole('button', { name: 'Create quotation', exact: true }).click();
  await expect(page).toHaveURL(`/admin/customer-quotations/${quoteId}`);
  expect(state.searches[0]).toMatchObject({ search: 'Camera', userId: customerId });
  expect(state.creates[0].lines[0]).toMatchObject({ productId: catalogId, variantId: catalogVariantId, quantity: 2, unitPrice: 150 });
  const link = page.getByRole('link', { name: 'IP Camera — 4MP', exact: true });
  await expect(link).toHaveAttribute('href', `/products/${catalogId}?variant=${catalogVariantId}`);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(page.getByText('Model: CAM-4MP', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Custom installation service', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Send to account', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('sent to the customer account');
  expect(state.published.pricing.lines[0].productId).toBe(catalogId);
  await page.getByRole('button', { name: 'Edit quotation', exact: true }).click();
  await expect(dialog.getByRole('link', { name: 'View selected product', exact: true })).toHaveAttribute('href', `/products/${catalogId}?variant=${catalogVariantId}`);
  await dialog.getByLabel('Quantity', { exact: true }).first().fill('3');
  await dialog.getByRole('button', { name: 'Save quotation', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.quote.pricing.lines[0]).toMatchObject({ productId: catalogId, variantId: catalogVariantId, quantity: 3 });
  await page.screenshot({ path: testInfo.outputPath('linked-quotation-products.png'), fullPage: true });
});

test('recipient sent-copy product names link to their individual catalog pages', async ({ page }) => {
  const state = await setup(page, { received: true });
  state.published.pricing = calculateManualQuotation([{ ...catalogItem, quantity: 1 }], 18, 'Rajasthan', 'Rajasthan');
  await page.goto(`/account/received-quotations/${quoteId}`);
  await expect(page.getByRole('link', { name: 'IP Camera — 4MP', exact: true })).toHaveAttribute('href', `/products/${catalogId}?variant=${catalogVariantId}`);
  await expect(page.getByRole('button', { name: 'Edit quotation', exact: true })).toHaveCount(0);
});

test('product search handles an empty result without blocking custom service entry', async ({ page }) => {
  const state = await setup(page); state.products = [];
  await page.goto('/admin/customer-quotations?create=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Search products', { exact: true }).fill('Unknown product');
  await expect(dialog.getByText('No matching products. Try another name, model or SKU.')).toBeVisible();
  await dialog.getByLabel('Item name', { exact: true }).fill('Custom service');
  await expect(dialog.getByLabel('Item name', { exact: true })).toHaveValue('Custom service');
});


for (const width of [1440, 390]) test(`unified quotation directory and unassigned creation at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  const state = await setup(page);
  await page.goto('/admin/customer-quotations');
  const sidebar = page.getByRole('navigation', { name: 'Admin sections' });
  if (width >= 1024) await expect(sidebar.getByRole('link', { name: 'Quotations', exact: true })).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Quotation sections' }).getByRole('link')).toHaveCount(2);
  await page.getByRole('row', { name: 'Open quotation Warehouse Option A' }).getByText('Not sent to account', { exact: true }).click();
  await expect(page).toHaveURL(`/admin/customer-quotations/${quoteId}`);
  await page.goto('/admin/customer-quotations?create=1');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Customer account (optional)', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Site / billing address')).toHaveCount(0);
  await expect(dialog.getByLabel('Customer state')).toHaveCount(0);
  await dialog.getByLabel('Quotation name', { exact: true }).fill('Reusable office option');
  await dialog.getByLabel('Item name', { exact: true }).fill('Installation package');
  await dialog.getByLabel('Unit price (₹)', { exact: true }).fill('1500');
  await dialog.getByRole('button', { name: 'Create quotation', exact: true }).click();
  await expect.poll(() => state.creates.length).toBe(1);
  expect(state.creates[0].userId).toBeNull();
  expect(state.creates[0].address).toBeUndefined(); expect(state.creates[0].state).toBeUndefined();
  await expect(page.getByRole('button', { name: 'Send to account', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Download PDF', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Edit quotation', exact: true }).click();
  await dialog.getByLabel('Search customer account').fill('Quotation');
  await dialog.getByRole('button', { name: /Quotation Customer.*installer/ }).click();
  await dialog.getByRole('button', { name: 'Save quotation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Send to account', exact: true })).toBeEnabled();
  await page.goto('/admin/customer-quotations');
  await expect(page.getByRole('row', { name: 'Open quotation Reusable office option' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('quotation-directory.png'), fullPage: true });
});


test('user-created directory shows creator roles and opens the whole row with keyboard', async ({ page }, testInfo) => {
  await setup(page);
  const rows = ['customer', 'dealer', 'installer'].map((role, index) => ({ ...initial(), _id: `507f1f77bcf86cd79943903${index}`, title: undefined, creatorRole: role, quoteNumber: `USER-${index + 1}`, status: 'new', selection: { systemType: 'IP' } }));
  await page.route(/\/api\/admin\/quotations(?:\?.*)?$/, route => route.fulfill({ json: { success: true, data: { quotes: rows, pagination: { total: rows.length, page: 1, totalPages: 1 } } } }));
  await page.goto('/admin/customer-quotations');
  await page.getByRole('navigation', { name: 'Quotation sections' }).getByRole('link', { name: 'User-created', exact: true }).click();
  await expect(page).toHaveURL('/admin/quotations');
  for (const [index, role] of ['customer', 'dealer', 'installer'].entries()) await expect(page.getByRole('row', { name: `Open quotation USER-${index + 1}` }).getByText(role, { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('user-quotation-directory.png'), fullPage: true });
  await page.getByRole('row', { name: 'Open quotation USER-3' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/admin/quotations/${rows[2]._id}`);
});

test('dashboard quotation cards link to both sections and admin creation', async ({ page }) => {
  await setup(page);
  await page.goto('/admin/dashboard');
  const shortcuts = page.getByLabel('Quotation shortcuts');
  for (const [name, path] of [['Admin-created quotations', '/admin/customer-quotations'], ['User-created quotations', '/admin/quotations'], ['New quotation', '/admin/customer-quotations?create=1']]) {
    await expect(shortcuts.getByRole('link').filter({ hasText: name })).toHaveAttribute('href', path);
  }
  await shortcuts.getByRole('link').filter({ hasText: 'New quotation' }).click();
  await expect(page.getByRole('dialog', { name: 'Create quotation', exact: true })).toBeVisible();
});
