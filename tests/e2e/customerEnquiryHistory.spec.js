import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const ownerId = '507f1f77bcf86cd799439021';
const newId = '507f1f77bcf86cd799439022';
const customers = [
  { _id: ownerId, fullName: 'Existing Customer', email: 'existing@example.test' },
  { _id: newId, fullName: 'New Customer', email: 'new@example.test' },
].map(customer => ({ ...customer, role: 'customer', accountStatus: 'active', createdAt: '2026-01-01T00:00:00Z' }));
const ownerEnquiry = { _id: '507f1f77bcf86cd799439023', userId: ownerId, enquiryNumber: 'ENQ-EXISTING-ONLY', status: 'new', items: [], createdAt: '2026-01-01T00:00:00Z' };

async function setup(page) {
  await mockApi(page);
  await seedBrowserSession(page, 'admin');
  await page.route('**/api/admin/customers**', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    const customer = customers.find(value => value._id === id);
    return route.fulfill({ json: { success: true, data: customer ? { customer } : { customers, pagination: { totalItems: 2, totalPages: 1 } } } });
  });
  const state = { queries: [], fail: false };
  await page.route('**/api/admin/enquiries?**', route => {
    const query = new URL(route.request().url()).searchParams;
    // Sidebar notification polling is separate from profile history requests.
    if (query.get('limit') === '1') return route.fulfill({ json: { success: true, data: { enquiries: [], pagination: { totalItems: 0 } } } });
    state.queries.push(Object.fromEntries(query));
    if (state.fail) return route.fulfill({ status: 500, json: { success: false, message: 'History temporarily unavailable' } });
    // Unscoped/email searches deliberately return unrelated enquiries.
    const enquiries = query.get('userId') === newId ? [] : [ownerEnquiry];
    return route.fulfill({ json: { success: true, data: { enquiries } } });
  });
  return state;
}

test('a new customer shows empty history without falling back to a broad email search', async ({ page }) => {
  const state = await setup(page);
  await page.goto(`/admin/customers/${newId}`);
  await expect(page.getByRole('heading', { name: 'New Customer', exact: true })).toBeVisible();
  await expect(page.getByText('No product enquiries submitted by this customer yet.')).toBeVisible();
  await expect(page.getByText('ENQ-EXISTING-ONLY', { exact: true })).toHaveCount(0);
  expect(state.queries).toEqual([{ userId: newId, limit: '50' }]);
});

test('moving from an existing customer to a new customer clears the previous history', async ({ page }) => {
  const state = await setup(page);
  await page.goto(`/admin/customers/${ownerId}`);
  await expect(page.getByText('ENQ-EXISTING-ONLY', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Customer Accounts' }).click();
  await page.getByRole('row').filter({ hasText: 'New Customer' }).getByRole('button', { name: 'View', exact: true }).click();
  await expect(page.getByText('No product enquiries submitted by this customer yet.')).toBeVisible();
  await expect(page.getByText('ENQ-EXISTING-ONLY', { exact: true })).toHaveCount(0);
  expect(state.queries.every(query => query.userId && !query.search)).toBe(true);
});

test('failed history loads show an error and allow a scoped retry', async ({ page }) => {
  const state = await setup(page);
  state.fail = true;
  await page.goto(`/admin/customers/${newId}`);
  await expect(page.getByText('Unable to load enquiry history', { exact: true })).toBeVisible();
  await expect(page.getByText('No product enquiries submitted by this customer yet.')).toHaveCount(0);
  state.fail = false;
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(page.getByText('No product enquiries submitted by this customer yet.')).toBeVisible();
  expect(state.queries.every(query => query.userId === newId && !query.search)).toBe(true);
});
