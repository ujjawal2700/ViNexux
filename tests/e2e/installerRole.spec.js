import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id = '507f1f77bcf86cd799439011';
const installer = { _id: id, fullName: 'Test Installer', name: 'Test Installer', email: 'installer@example.com', phone: '9876543210', role: 'installer', accountStatus: 'active', installerDocuments: [] };

test('admin creates installer with basic contacts and optional Aadhaar files', async ({ page }) => {
  await mockApi(page);
  await seedBrowserSession(page, 'admin');
  let submitted;
  await page.route('**/api/admin/installers', route => {
    if (route.request().method() === 'POST') submitted = route.request().postDataJSON();
    return route.fulfill({ json: { success: true, data: { installers: [], pagination: { page: 1, totalPages: 1 }, user: installer } } });
  });
  await page.goto('/admin/installers');
  await page.getByRole('button', { name: 'Create Installer', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Upload Aadhaar front photo (optional)')).toBeVisible();
  await expect(dialog.getByLabel('Upload Aadhaar back photo (optional)')).toBeVisible();
  await dialog.getByLabel('Full name').fill('Test Installer');
  await dialog.getByLabel('Mobile number').fill('9876543210');
  await dialog.getByRole('button', { name: 'Create Installer', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(submitted.fullName).toBe('Test Installer');
  expect(submitted.phone).toBe('9876543210');
  expect(submitted).not.toHaveProperty('showDealerPrices');
});

test('installer profile offers direct dealer and customer conversion without enrollment', async ({ page }) => {
  await mockApi(page);
  await seedBrowserSession(page, 'admin');
  let changed;
  await page.route(`**/api/admin/installers/${id}**`, route => {
    if (route.request().method() === 'PUT') changed = route.request().postDataJSON();
    return route.fulfill({ json: { success: true, data: { user: route.request().method() === 'PUT' ? { ...installer, role: 'customer' } : installer } } });
  });
  await page.goto(`/admin/installers/${id}`);
  await page.getByRole('button', { name: 'Convert to customer', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('without requiring documents or business details');
  await page.getByRole('button', { name: 'Change role', exact: true }).click();
  await expect(page).toHaveURL(`/admin/customers/${id}`);
  expect(changed).toEqual({ role: 'customer' });
});

test('existing installer session opens storefront account without dealer enrollment', async ({ page }) => {
  await mockApi(page);
  await seedBrowserSession(page, 'account');
  await page.route('**/api/auth/refresh-token', route => route.fulfill({ json: { success: true, data: { accessToken: 'installer-access', refreshToken: 'installer-refresh', user: installer } } }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: { success: true, data: { user: installer } } }));
  await page.goto('/account/profile');
  await expect(page).toHaveURL('/account/profile');
  await expect(page.getByRole('link', { name: 'Become a Dealer', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'My Invoices', exact: true })).toBeVisible();
});

test('admin edits installer product price from the catalog', async ({ page }) => {
  await mockApi(page);
  await seedBrowserSession(page, 'admin');
  const product = { _id: id, name: 'Installer Camera', sku: 'CAMERA', modelNumber: 'CAM-1', standardPrice: 100, dealerPrice: 70, installerPrice: 80, images: [], variants: [], isActive: true };
  let changed;
  await page.route('**/api/admin/products**', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === `/api/admin/products/${id}`) {
      if (route.request().method() === 'PUT') changed = route.request().postDataJSON();
      return route.fulfill({ json: { success: true, data: { ...product, ...changed } } });
    }
    return route.fulfill({ json: { success: true, data: { products: [product], pagination: { total: 1, totalPages: 1, page: 1 } } } });
  });
  await page.goto('/admin/products');
  await page.getByRole('button', { name: 'Update installer price for Installer Camera' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('New installer price (₹)').fill('85');
  await dialog.getByRole('button', { name: 'Save Price', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(changed).toEqual({ installerPrice: 85 });
});

async function installerDirectory(page) {
  await mockApi(page);
  await seedBrowserSession(page, 'admin');
  const state = { user: { ...installer, address: 'Installer road', createdAt: '2026-12-01T05:00:00Z', installerDocuments: [{ type: 'aadhaar-front', url: 'https://storage.example/front.pdf' }] }, deleted: false, queries: [], updates: [], deletes: 0 };
  await page.route('**/api/admin/installers**', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'DELETE') { state.deleted = true; state.deletes++; }
    if (request.method() === 'PUT') {
      const changes = request.postDataJSON(); state.updates.push(changes);
      Object.assign(state.user, changes);
    }
    if (url.pathname === '/api/admin/installers') {
      state.queries.push(Object.fromEntries(url.searchParams));
      return route.fulfill({ json: { success: true, data: { installers: state.deleted ? [] : [state.user], pagination: { total: state.deleted ? 0 : 1, totalPages: 1, page: 1, limit: 20 } } } });
    }
    return route.fulfill({ json: { success: true, data: { user: state.user } } });
  });
  return state;
}

for (const width of [1440, 390]) test(`installer directory uses shared account layout and row actions at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  const state = await installerDirectory(page);
  await page.goto('/admin/installers');
  const directory = page.locator('.installer-directory');
  for (const action of ['View', 'Edit', 'Delete', 'Block']) await expect(directory.getByRole('button', { name: action, exact: true })).toBeVisible();
  expect(await page.locator('main').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('installer-directory.png'), fullPage: true });
  await page.getByPlaceholder('Search installer by name, email, or phone...').fill('Test');
  await expect.poll(() => state.queries.at(-1)?.search).toBe('Test');
  await directory.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('link', { name: 'View current Aadhaar front photo' })).toBeVisible();
  await dialog.getByLabel('Full name').fill('Updated Installer');
  await dialog.getByRole('button', { name: 'Save Account', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(directory).toContainText('Updated Installer');
  await directory.getByRole('button', { name: 'View', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Updated Installer', exact: true })).toBeVisible();
  await expect(page.getByText('Basic Account Details', { exact: true })).toBeVisible();
  await expect(page.getByText('Installer Enquiry History', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Installer documents', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View aadhaar front', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('installer-profile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Address (optional)', { exact: true }).fill('Updated installer address');
  await page.getByRole('button', { name: 'Save Account', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(`/admin/installers/${id}`);
  await expect(page.getByText('Updated installer address', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Account', exact: true }).click();
  await expect(page).toHaveURL('/admin/installers');
  await expect(page.getByText('No installer accounts found', { exact: true })).toBeVisible();
  expect(state.deletes).toBe(1);
});
