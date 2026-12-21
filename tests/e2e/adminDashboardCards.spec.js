import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

test('dashboard cards show separate orders and availability counts and link to the matching admin sections', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  await page.route('**/api/admin/dashboard', route => route.fulfill({ json: { success: true, data: {
    orders: { total: 3, new: 1 }, enquiries: { total: 9, new: 4, b2b: { total: 3, new: 1 }, b2c: { total: 6, new: 3 } },
    dealers: { pending: 2, total: 5, approved: 3 }, customers: { total: 12 },
    products: { total: 20, active: 18 }, categories: { active: 7 },
  } } }));
  const cards = [
    ['Enquiry', '/admin/enquiries', '9', 'Product availability requests'],
    ['Pending KYC Queue', '/admin/dealers?status=pending', '2', 'Awaiting your review'],
    ['Customer Accounts', '/admin/customers', '12', '5 Total B2B Dealer Accounts'],
    ['Product Catalog', '/admin/products', '20', '18 Active / 7 Categories'],
  ];
  for (const [title, destination, count, subtext] of cards) {
    await page.goto('/admin/dashboard');
    const card = page.getByRole('main').getByRole('link').filter({ has: page.getByText(title, { exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('href', destination);
    await expect(card.getByRole('heading')).toHaveText(count);
    await expect(card).toContainText(subtext);
    await card.focus(); await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${destination.replace(/[?]/g, '\\?')}$`));
  }
});

test('paused POS dashboard shortcut stays hidden while Bill setup remains accessible', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('main').getByRole('link').filter({has:page.getByText('POS Billing',{exact:true})})).toHaveCount(0);
  await page.getByRole('navigation',{name:'Admin sections'}).getByRole('link',{name:'Bill setup',exact:true}).click();
  await expect(page).toHaveURL('/admin/bill-setup');
  await expect(page.getByRole('heading',{name:'Bill setup',exact:true})).toBeVisible();
});

test('sidebar remembers its icon rail and expands on hover and keyboard focus', async ({ page }, testInfo) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  await page.goto('/admin/dashboard');
  const sidebar = page.getByRole('complementary', { name: 'Admin sidebar' });
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  await page.screenshot({ path: testInfo.outputPath('admin-collapsed-sidebar.png') });
  await sidebar.hover();
  await expect(sidebar).toHaveCSS('width', '256px');
  await page.getByRole('banner').hover();
  await expect(sidebar).toHaveCSS('width', '72px');
  // Any keyboard-focused link reveals all labels without changing the saved preference.
  await sidebar.getByRole('link', { name: 'Admin Dashboard', exact: true }).focus();
  await expect(sidebar).toHaveCSS('width', '256px');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible();
  await expect(sidebar).toHaveCSS('width', '72px');
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
  await expect(sidebar).toHaveCSS('width', '256px');
});

const dashboardSummary = { orders: { total: 34, whatsapp: 10, pos: 24, new: 2 }, enquiries: { b2b: { total: 3, new: 1 }, b2c: { total: 8, new: 3 } }, dealers: { pending: 1, total: 8, approved: 7 }, customers: { total: 15 }, products: { total: 132, active: 127 }, categories: { active: 93 } };
const stockId = '507f1f77bcf86cd799439021';
async function dashboardFixture(page) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  await page.route('**/api/admin/dashboard', route => route.fulfill({ json: { success: true, data: dashboardSummary } }));
  await page.route(/\/api\/admin\/enquiries(?:\?.*)?$/, route => route.fulfill({ json: { success: true, data: { enquiries: [{ _id: stockId, enquiryNumber: 'B2C-000008', contactName: 'Kuldeep Singh', userType: 'customer', status: 'new' }] } } }));
  await page.route(/\/api\/admin\/dealers(?:\?.*)?$/, route => route.fulfill({ json: { success: true, data: { dealers: [{ _id: stockId, companyName: 'Nexus Security', gstin: 'Documents submitted', status: 'pending' }] } } }));
}

for (const width of [1440, 390]) test(`dashboard stays compact and supports search and stock updates at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  await dashboardFixture(page);
  const searches = [], edits = [];
  let product = { _id: stockId, name: '4MP Solar Camera', modelNumber: 'SOLAR-4MP', sku: 'CAM-04', stockQuantity: 4, isActive: true, variants: [] };
  await page.route(/\/api\/admin\/products\/stock-search(?:\?.*)?$/, route => {
    const params = Object.fromEntries(new URL(route.request().url()).searchParams); searches.push(params);
    const products = params.search === 'missing' ? [] : [product];
    return route.fulfill({ json: { success: true, data: { products, pagination: { total: products.length, totalPages: 1 } } } });
  });
  await page.route(`**/api/admin/products/${stockId}`, route => route.fulfill({ json: { success: true, data: product } }));
  await page.route(`**/api/admin/products/${stockId}/stock`, route => {
    const data = route.request().postDataJSON(); edits.push(data);
    product = { ...product, stockQuantity: product.stockQuantity + data.quantity };
    return route.fulfill({ json: { success: true, data: product } });
  });
  await page.goto('/admin/dashboard');
  const stock = page.getByRole('region', { name: 'Quick stock update', exact: true });
  await expect(stock).toBeVisible();
  expect((await stock.boundingBox()).height).toBeLessThan(210);
  expect(searches).toHaveLength(0);
  await expect(page.getByRole('list', { name: 'Stock search results' })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath(`dashboard-${width}.png`), fullPage: true });
  await page.getByRole('button', { name: 'Update stock', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search products to update stock' });
  await expect(search).toBeFocused();
  await search.fill('solar');
  const results = page.getByRole('list', { name: 'Stock search results' });
  await expect(results).toContainText('4MP Solar Camera');
  expect(searches[0]).toMatchObject({ search: 'solar', limit: '5' });
  await results.getByRole('button', { name: 'Update stock for 4MP Solar Camera' }).click();
  const dialog = page.getByRole('dialog', { name: 'Update Stock', exact: true });
  await dialog.getByLabel('Units to add').fill('3');
  await expect(dialog.getByText('7', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Add Stock', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(edits).toEqual([{ quantity: 3, operation: 'add' }]);
  await expect(results.getByText('7', { exact: true })).toBeVisible();
  await expect(stock.getByRole('status')).toContainText(['stock updated to 7', '1 matching products']);
  await search.fill('missing');
  await expect(stock).toContainText('No products found.');
  await search.fill('');
  await expect(results).toHaveCount(0);
  expect((await stock.boundingBox()).height).toBeLessThan(210);
  await page.getByRole('button', { name: 'Dealer verification', exact: true }).click();
  await expect(page.getByRole('link').filter({ hasText: 'Nexus Security' })).toHaveAttribute('href', `/admin/dealers/${stockId}`);
  await page.getByText('All admin tools', { exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find an admin tool' }).fill('installer');
  await expect(page.getByRole('main').getByRole('link', { name: 'Installer Accounts', exact: true })).toHaveAttribute('href', '/admin/installers');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('stock search handles errors, retries and pagination within a bounded list', async ({ page }) => {
  await dashboardFixture(page);
  let fail = true;
  await page.route(/\/api\/admin\/products\/stock-search(?:\?.*)?$/, route => {
    if (fail) return route.fulfill({ status: 400, json: { success: false, message: 'Stock search unavailable.' } });
    const pageNumber = Number(new URL(route.request().url()).searchParams.get('page'));
    return route.fulfill({ json: { success: true, data: { products: Array.from({ length: 5 }, (_, index) => ({ _id: `${pageNumber}-${index}`, name: `Camera ${pageNumber}-${index}`, stockQuantity: index, isActive: true })), pagination: { total: 10, totalPages: 2 } } } });
  });
  await page.goto('/admin/dashboard');
  const stock = page.getByRole('region', { name: 'Quick stock update' });
  await page.getByRole('searchbox', { name: 'Search products to update stock' }).fill('camera');
  await expect(stock.getByRole('alert')).toContainText('Stock search unavailable.');
  fail = false; await stock.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(stock).toContainText('Page 1 of 2');
  expect((await page.getByRole('list', { name: 'Stock search results' }).boundingBox()).height).toBeLessThanOrEqual(258);
  await stock.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(stock).toContainText('Page 2 of 2');
  await expect(stock).toContainText('Camera 2-0');
});

test('dashboard keeps the overview usable when an activity request fails', async ({ page }) => {
  await dashboardFixture(page);
  await page.route(/\/api\/admin\/enquiries(?:\?.*)?$/, route => route.fulfill({ status: 400, json: { success: false, message: 'Unable to load enquiries.' } }));
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('heading', { name: 'Admin Dashboard', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Business overview' })).toContainText('132');
  await expect(page.getByRole('alert')).toContainText('Could not load this activity.');
  await expect(page.getByRole('searchbox', { name: 'Search products to update stock' })).toBeEnabled();
});

test('dashboard shortcuts and stock editor respect employee permissions', async ({ page }) => {
  await dashboardFixture(page);
  await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: { dashboard: { read: true }, products: { read: true }, 'customer-quotations': { read: true } } } } } }));
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('link', { name: /Product Catalog.*132/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Quick stock update' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Update stock', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /POS Billing/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /New quotation/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Admin-created quotations/ })).toBeVisible();
});
