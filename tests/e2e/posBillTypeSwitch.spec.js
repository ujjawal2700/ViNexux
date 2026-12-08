import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { posInput } from '../helpers/posFixture.js';

const retail = { ...posInput().customer, name: 'Retail Buyer', phone: '9876543210' };
const dealer = { ...posInput().customer, name: 'Dealer Security Firm', phone: '9876543212' };
async function setup(page) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const state = { holds: [], failHold: false, searches: [] };
  await page.route('**/api/admin/pos/**', route => {
    const request = route.request(), url = new URL(request.url());
    const reply = data => route.fulfill({ json: { success: true, data } });
    if (url.pathname.endsWith('/customers')) {
      const type = url.searchParams.get('billType'), search = url.searchParams.get('search').toLowerCase();
      state.searches.push(type);
      return reply([type === 'b2b' ? dealer : retail].filter(customer => `${customer.name} ${customer.phone}`.toLowerCase().includes(search)));
    }
    if (url.pathname.endsWith('/customer')) {
      const type = url.searchParams.get('billType'), customer = type === 'b2b' ? dealer : retail;
      const phone = request.method() === 'PUT' ? request.postDataJSON().phone : url.searchParams.get('phone');
      if (phone !== customer.phone) return route.fulfill({ status: 409, json: { success: false, message: `This account does not belong to ${type.toUpperCase()} billing.` } });
      return reply({ customer, found: true, needsVerification: false, pricing: {} });
    }
    if (url.pathname.endsWith('/held')) {
      if (request.method() === 'POST') {
        if (state.failHold) return route.fulfill({ status: 503, json: { success: false, message: 'Hold could not be saved. Try again.' } });
        state.holds.push({ ...request.postDataJSON(), _id: String(state.holds.length + 1).padStart(24, '0'), updatedAt: new Date().toISOString() });
      }
      return reply(state.holds);
    }
    return route.fallback();
  });
  await page.goto('/admin/pos'); return state;
}
async function choose(page, name) {
  await page.getByRole('button', { name: 'Choose customer', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Customer name *', { exact: true }).fill(name);
  await dialog.getByRole('listbox', { name: 'Matching customers' }).getByRole('button').click();
  await dialog.getByRole('button', { name: 'Save details', exact: true }).click();
}
async function beginRetail(page) {
  await choose(page, 'Retail');
  await page.getByRole('button', { name: /E2E Product E2E-001/ }).click();
  await page.getByLabel('Bill notes', { exact: true }).fill('Keep retail notes');
}
const box = page => page.locator('section[aria-label="POS billing box"]');
const warning = page => page.getByRole('dialog', { name: 'B2C billing is already in progress', exact: true });

test('empty bills switch immediately; customer searches use only the active billing type', async ({ page }) => {
  const state = await setup(page);
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await expect(box(page)).toHaveAttribute('data-bill-type', 'b2b');
  await page.getByRole('button', { name: 'Choose customer', exact: true }).click();
  const dialog = page.getByRole('dialog'), input = dialog.getByLabel('Customer name *', { exact: true });
  await input.fill('Retail'); await expect(dialog.getByText('No saved customers found.', { exact: false })).toBeVisible();
  await input.fill('Dealer'); await expect(dialog.getByRole('listbox')).toContainText(dealer.name);
  expect(state.searches.every(type => type === 'b2b')).toBe(true);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
});
test('cancel preserves an ongoing bill and clear starts a completely empty bill of the new type', async ({ page }) => {
  await setup(page); await beginRetail(page);
  await page.getByLabel('Freight charges (before GST)', { exact: true }).fill('118');
  await page.getByLabel('Freight GST rate', { exact: true }).fill('18');
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await expect(warning(page)).toBeVisible(); await expect(box(page)).toHaveAttribute('data-bill-type', 'b2c');
  await warning(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByTestId('pos-line-item')).toHaveCount(1);
  await expect(page.getByLabel('Bill notes', { exact: true })).toHaveValue('Keep retail notes');
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await warning(page).getByRole('button', { name: 'Clear and start new', exact: true }).click();
  await expect(box(page)).toHaveAttribute('data-bill-type', 'b2b');
  await expect(page.getByTestId('pos-line-item')).toHaveCount(0);
  await expect(page.getByLabel('Freight charges (before GST)', { exact: true })).toHaveValue('0');
  await expect(page.getByLabel('Bill notes', { exact: true })).toHaveValue('');
  await expect(page.getByRole('button', { name: /E2E Product E2E-001/ })).toBeDisabled();
  await choose(page, 'Dealer');
  await expect(page.getByRole('button', { name: /Dealer Security Firm/ })).toBeVisible();
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2c');
  await page.getByRole('dialog', { name: 'B2B billing is already in progress', exact: true }).getByRole('button', { name: 'Clear and start new', exact: true }).click();
  await expect(box(page)).toHaveAttribute('data-bill-type', 'b2c');
  await expect(page.getByRole('button', { name: 'Choose customer', exact: true })).toBeVisible();
});
test('hold and start new preserves the original customer and products for later resuming', async ({ page }) => {
  const state = await setup(page); await beginRetail(page);
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Payment method', { exact: true }).selectOption('cash');
  await page.getByRole('dialog').getByLabel('Amount received now', { exact: true }).fill('40');
  await page.getByRole('dialog').getByRole('button', { name: 'Back to bill', exact: true }).click();
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await warning(page).getByRole('button', { name: 'Hold and start new', exact: true }).click();
  await expect(box(page)).toHaveAttribute('data-bill-type', 'b2b');
  expect(state.holds).toHaveLength(1);
  expect(state.holds[0].draft.pendingPayments).toEqual([expect.objectContaining({ method: 'cash', amount: 40 })]);
  expect(state.holds[0].draft).toMatchObject({ billType: 'b2c', customer: { name: retail.name, phone: retail.phone }, items: [expect.objectContaining({ quantity: 1 })], notes: 'Keep retail notes' });
  await expect(page.getByTestId('pos-line-item')).toHaveCount(0);
  await page.getByRole('button', { name: 'Held (1)', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(box(page)).toHaveAttribute('data-bill-type', 'b2c');
  await expect(page.getByTestId('pos-line-item')).toHaveCount(1);
  await expect(page.getByLabel('Bill notes', { exact: true })).toHaveValue('Keep retail notes');
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Payment method', { exact: true })).toHaveValue('cash');
  await expect(page.getByRole('dialog').getByLabel('Amount received now', { exact: true })).toHaveValue('40');
});
test('a failed hold leaves the original bill intact and keeps the switch decision open', async ({ page }) => {
  const state = await setup(page); state.failHold = true; await beginRetail(page);
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await warning(page).getByRole('button', { name: 'Hold and start new', exact: true }).click();
  await expect(warning(page).getByRole('alert')).toContainText('Hold could not be saved');
  await expect(box(page)).toHaveAttribute('data-bill-type', 'b2c');
  await expect(page.getByTestId('pos-line-item')).toHaveCount(1); expect(state.holds).toHaveLength(0);
});
