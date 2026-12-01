import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const id = '507f1f77bcf86cd799439025';
test('customer profile saves dealer-price access on and off without changing the customer role', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  let customer = { _id: id, fullName: 'Special Customer', email: 'special@example.test', phone: '9876543210', role: 'customer', accountStatus: 'active', createdAt: new Date().toISOString(), showDealerPrices: false };
  const updates = [];
  await page.route(`**/api/admin/customers/${id}**`, async route => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON(); updates.push(body); customer = { ...customer, ...body };
    }
    return route.fulfill({ json: { success: true, data: { customer } } });
  });
  await page.goto(`/admin/customers/${id}`);
  const toggle = page.getByRole('switch', { name: 'Show dealer prices', exact: true });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(toggle).toBeChecked();
  await expect(page.getByText(/Their account and bills remain B2C/)).toBeVisible();
  await expect(toggle).toBeEnabled();
  await page.reload();
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeEnabled();
  expect(updates).toEqual([{ showDealerPrices: true }, { showDealerPrices: false }]);
  expect(customer.role).toBe('customer');
});
