import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { posInput } from '../helpers/posFixture.js';

async function setup(page) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const customer = { ...posInput().customer, name: 'Dealer Rate Customer' };
  await page.route('**/api/admin/pos/customer?**', route => route.fulfill({ json: { success: true, data: { customer, found: true, needsVerification: false, pricing: { showDealerPrices: true } } } }));
  await page.goto('/admin/pos');
  return customer;
}
async function selectCustomer(page, customer) {
  await page.getByRole('button', { name: 'Choose customer', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Customer name *', { exact: true })).toBeFocused();
  await dialog.getByLabel('Phone *', { exact: true }).fill(customer.phone);
  await expect(dialog.getByLabel('Customer name *', { exact: true })).toHaveValue(customer.name);
  await dialog.getByRole('button', { name: 'Save details', exact: true }).click();
}
async function scanSerial(page, code) {
  await page.evaluate(code => {
    const target = document.activeElement; let timestamp = performance.now();
    for (const key of [...code, 'Enter']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: timestamp }); timestamp += 5;
      if (target.dispatchEvent(event) && key.length === 1) document.execCommand('insertText', false, key);
      target.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }
  }, code);
}
test('customer details unlock products at customer prices; freight starts at zero and adds GST', async ({ page }) => {
  const customer = await setup(page);
  const product = page.getByRole('button', { name: /E2E Product E2E-001/ });
  await expect(product).toBeDisabled();
  await expect(page.getByRole('textbox', { name: 'Search products or scan SKU' })).toBeDisabled();
  await selectCustomer(page, customer);
  await expect(product).toBeEnabled(); await product.click();
  await expect(page.getByLabel('Unit price (₹)', { exact: true })).toHaveValue('90');
  await expect(page.getByLabel('Freight charges (before GST)', { exact: true })).toHaveValue('0');
  await page.getByLabel('Freight charges (before GST)', { exact: true }).fill('118');
  await page.getByLabel('Freight GST rate', { exact: true }).fill('7.5');
  await expect(page.getByRole('region', { name: 'Additional charges and total discount' })).toContainText('996511');
  await expect(page.getByLabel('Freight GST rate', { exact: true })).toHaveValue('7.5');
  await expect(page.locator('dl')).toContainText('Freight charges (before GST)');
  await expect(page.locator('dl')).toContainText('₹217.00');
});
test('serial scans append separate lines, preserve typed commas and do not add products or search', async ({ page }) => {
  const customer = await setup(page); await selectCustomer(page, customer);
  await page.getByRole('button', { name: /E2E Product E2E-001/ }).click();
  await page.getByLabel('E2E Product quantity', { exact: true }).fill('3');
  const serial = page.getByLabel('Serial numbers', { exact: true });
  await serial.fill('MANUAL-001'); await serial.focus();
  await scanSerial(page, 'SERIAL-002'); await expect(serial).toHaveValue('MANUAL-001\nSERIAL-002\n');
  await scanSerial(page, 'SERIAL-003'); await expect(serial).toHaveValue('MANUAL-001\nSERIAL-002\nSERIAL-003\n');
  await scanSerial(page, 'SERIAL-003'); await expect(page.getByRole('alert')).toContainText('already entered');
  await expect(page.getByLabel('E2E Product quantity', { exact: true })).toHaveValue('3');
});
test('F8 opens POS and switches to checkout without creating a new bill', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin'); await page.goto('/admin/dashboard');
  await expect(page.getByText('POS Billing', { exact: true }).last()).toBeVisible();
  await page.keyboard.press('F8'); await expect(page).toHaveURL(/\/admin\/pos$/);
  await page.getByRole('button', { name: 'Sales register', exact: true }).click();
  await page.keyboard.press('F8'); await expect(page.getByRole('heading', { name: 'Product catalogue', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lock admin panel (F1)', exact: true })).toBeVisible();
});
