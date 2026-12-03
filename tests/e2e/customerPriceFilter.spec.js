import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const customers = Array.from({ length: 45 }, (_, index) => ({
  _id: (index + 100).toString(16).padStart(24, '0'), fullName: `Pricing Customer ${String(index + 1).padStart(2, '0')}`,
  role: 'customer', accountStatus: index === 4 ? 'blocked' : 'active', createdAt: '2026-01-01T00:00:00Z',
  ...(index % 2 === 0 ? { showDealerPrices: true } : index === 1 ? {} : { showDealerPrices: false }),
}));
async function setup(page) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const queries = [];
  await page.route('**/api/admin/customers?**', route => {
    const query = Object.fromEntries(new URL(route.request().url()).searchParams);
    queries.push(query);
    const filtered = customers.filter(customer =>
      (!query.showDealerPrices || (customer.showDealerPrices === true) === (query.showDealerPrices === 'true')) &&
      (!query.accountStatus || customer.accountStatus === query.accountStatus) &&
      (!query.search || customer.fullName.toLowerCase().includes(query.search.toLowerCase())));
    const pageNumber = Number(query.page || 1), limit = Number(query.limit || 20);
    return route.fulfill({ json: { success: true, data: { customers: filtered.slice((pageNumber - 1) * limit, pageNumber * limit), pagination: { total: filtered.length, totalPages: Math.ceil(filtered.length / limit) || 1, page: pageNumber, limit } } } });
  });
  await page.goto('/admin/customers');
  await expect(page.getByText('45 Registered Customers', { exact: true })).toBeVisible();
  return queries;
}
async function prices(page, option) {
  await page.getByRole('button', { name: 'Dealer price access', exact: true }).click();
  await page.getByRole('menuitem', { name: option, exact: true }).click();
}

test('pricing access filters the whole directory, resets pagination and stays applied on later pages', async ({ page }) => {
  await page.clock.install();
  const queries = await setup(page);
  await page.getByRole('button', { name: 'Next Page', exact: true }).click();
  // The initial empty search must not reset a quick page change after debounce.
  await page.clock.runFor(400);
  await expect(page.getByText('Pricing Customer 21', { exact: true })).toBeVisible();
  await prices(page, 'Dealer Prices Enabled');
  await expect(page.getByText('23 Registered Customers', { exact: true })).toBeVisible();
  await expect(page.getByText('Pricing Customer 01', { exact: true })).toBeVisible();
  await expect(page.getByText('Pricing Customer 02', { exact: true })).toHaveCount(0);
  expect(queries.at(-1)).toMatchObject({ showDealerPrices: 'true', page: '1' });
  await expect(page.getByText('Dealer prices enabled', { exact: true })).toHaveCount(20);
  await page.getByRole('button', { name: 'Next Page', exact: true }).click();
  await expect(page.getByText('Pricing Customer 45', { exact: true })).toBeVisible();
  expect(queries.at(-1)).toMatchObject({ showDealerPrices: 'true', page: '2' });
  await prices(page, 'Customer Prices Only');
  await expect(page.getByText('22 Registered Customers', { exact: true })).toBeVisible();
  await expect(page.getByText('Pricing Customer 02', { exact: true })).toBeVisible();
  await expect(page.getByText('Dealer prices enabled', { exact: true })).toHaveCount(0);
  expect(queries.at(-1)).toMatchObject({ showDealerPrices: 'false', page: '1' });
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByText('45 Registered Customers', { exact: true })).toBeVisible();
  expect(queries.at(-1)).not.toHaveProperty('showDealerPrices');
});

test('pricing access combines with account status and search and can produce an empty result', async ({ page }) => {
  const queries = await setup(page);
  await prices(page, 'Dealer Prices Enabled');
  await page.getByRole('button', { name: 'All Account Statuses', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Blocked Accounts Only', exact: true }).click();
  await page.getByPlaceholder('Search customer by name, email, or phone...').fill('Pricing Customer 05');
  await expect.poll(() => queries.at(-1)).toMatchObject({ showDealerPrices: 'true', accountStatus: 'blocked', search: 'Pricing Customer 05' });
  await expect(page.getByText('Pricing Customer 05', { exact: true })).toBeVisible();
  await expect(page.getByText('1 Registered Customers', { exact: true })).toBeVisible();
  await prices(page, 'Customer Prices Only');
  await expect(page.getByText('No customer accounts found', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByText('45 Registered Customers', { exact: true })).toBeVisible();
  expect(queries.at(-1)).not.toHaveProperty('search');
  expect(queries.at(-1)).not.toHaveProperty('accountStatus');
});
