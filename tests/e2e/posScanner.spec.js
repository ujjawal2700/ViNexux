import { posInput } from '../helpers/posFixture.js';
import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const camera = { _id: '507f1f77bcf86cd799439081', name: 'Scan Camera', sku: 'CAM-001', modelNumber: 'MODEL-001', standardPrice: 120, dealerPrice: 100, stockQuantity: 3, specifications: [], images: [] };
const recorder = { ...camera, _id: '507f1f77bcf86cd799439082', name: 'Scan Recorder', sku: 'REC-001', modelNumber: 'MODEL-REC', stockQuantity: 5 };
async function setup(page, { lookup } = {}) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const scans = [], searches = [];
  await page.route('**/api/admin/pos/products**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/scan')) {
      const code = url.searchParams.get('code'); scans.push(code);
      if (lookup) return lookup(route, code);
      const product = [camera, recorder].find(product => [product.sku, product.modelNumber].includes(code));
      return route.fulfill({ status: product ? 200 : 404, json: product ? { success: true, data: { product } } : { success: false, message: 'No product matches this scanned code.' } });
    }
    searches.push(url.searchParams.get('search') || '');
    return route.fulfill({ json: { success: true, data: [camera, recorder] } });
  });
  const customer = posInput().customer;
  await page.route('**/api/admin/pos/customer?**', route => route.fulfill({ json: { success: true, data: { customer, found: true, needsVerification: false, pricing: {} } } }));
  await page.goto('/admin/pos');
  await page.getByRole('button', { name: 'Choose customer', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Phone *', { exact: true }).fill(customer.phone);
  await page.getByRole('dialog').getByRole('button', { name: 'Save details', exact: true }).click();

  await expect(page.getByRole('button', { name: /Scan Camera CAM-001/ })).toBeVisible();
  return { scans, searches, search: page.getByRole('textbox', { name: 'Search products or scan SKU' }) };
}
async function scan(page, code, terminator = 'Enter') {
  // Emit a keyboard-wedge burst in the browser. CDP round trips between
  // characters can pause for hundreds of milliseconds on a busy test host.
  await page.evaluate(({ code, terminator }) => {
    const target = document.activeElement;
    let timeStamp = performance.now();
    for (const key of [...code, ...(terminator ? [terminator] : [])]) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: timeStamp }); timeStamp += 5;
      const allowed = target.dispatchEvent(event);
      if (allowed && key.length === 1 && target.matches('input, textarea')) document.execCommand('insertText', false, key);
      target.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }
  }, { code, terminator });
}

test('scanner adds consecutive products and quantities without replacing the existing manual search', async ({ page }) => {
  const state = await setup(page);
  await state.search.fill('Camera');
  await scan(page, 'CAM-001');
  await expect.poll(() => state.scans).toEqual(['CAM-001']);
  await expect(page.getByLabel('Scan Camera quantity', { exact: true })).toHaveValue('1');
  await expect(state.search).toHaveValue('Camera');
  await scan(page, 'REC-001', 'Tab');
  await expect(page.getByLabel('Scan Recorder quantity', { exact: true })).toHaveValue('1');
  await expect(state.search).toHaveValue('Camera');
  await scan(page, 'CAM-001', null);
  await expect(page.getByLabel('Scan Camera quantity', { exact: true })).toHaveValue('2');
  expect(state.scans).toEqual(['CAM-001', 'REC-001', 'CAM-001']);
  expect(state.searches.some(value => /CAM-001|REC-001/.test(value))).toBe(false);
});

test('manual typing, Enter and pasted codes remain search-only; clicking a product still adds it', async ({ page }) => {
  const state = await setup(page);
  await state.search.pressSequentially('CAM-001', { delay: 90 });
  await state.search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Ready for the next customer' })).toBeVisible();
  await expect(state.search).toHaveValue('CAM-001');
  expect(state.scans).toHaveLength(0);
  await state.search.fill('MODEL-001'); await state.search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Ready for the next customer' })).toBeVisible();
  expect(state.scans).toHaveLength(0);
  await page.getByRole('button', { name: /Scan Camera CAM-001/ }).click();
  await expect(page.getByLabel('Scan Camera quantity', { exact: true })).toHaveValue('1');
  await expect(state.search).toHaveValue('MODEL-001');
});

test('scanner works outside search, queues slow lookups and enforces stock limits', async ({ page }) => {
  let pending = 0, maximumPending = 0;
  const state = await setup(page, { lookup: async (route, code) => {
    pending++; maximumPending = Math.max(maximumPending, pending);
    await new Promise(resolve => setTimeout(resolve, 200));
    pending--;
    return route.fulfill({ json: { success: true, data: { product: code === recorder.sku ? recorder : camera } } });
  } });
  await page.getByRole('heading', { name: 'Offline POS Billing' }).click();
  await scan(page, camera.sku); await scan(page, camera.sku); await scan(page, recorder.sku);
  await expect(page.getByLabel('Scan Camera quantity', { exact: true })).toHaveValue('2');
  await expect(page.getByLabel('Scan Recorder quantity', { exact: true })).toHaveValue('1');
  expect(maximumPending).toBe(1);
  await scan(page, camera.sku); await scan(page, camera.sku);
  await expect(page.getByRole('alert')).toContainText('only 3 in stock');
  await expect(page.getByLabel('Scan Camera quantity', { exact: true })).toHaveValue('3');
  expect(state.scans).toHaveLength(5);
});

test('unknown scans show an error and leave search and bill unchanged; the next valid scan works', async ({ page }) => {
  const state = await setup(page);
  await state.search.fill('Camera'); await scan(page, 'UNKNOWN-001');
  await expect(page.getByRole('alert')).toContainText('No product matches');
  await expect(state.search).toHaveValue('Camera');
  await expect(page.getByRole('heading', { name: 'Ready for the next customer' })).toBeVisible();
  await scan(page, camera.modelNumber);
  await expect(page.getByLabel('Scan Camera quantity', { exact: true })).toHaveValue('1');
});

test('scanner input does not hijack customer fields or run behind a dialog', async ({ page }) => {
  const state = await setup(page);
  await page.getByRole('button', { name: /Sample Customer/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Customer & delivery details' });
  await dialog.getByLabel('Phone *', { exact: true }).fill('');
  await dialog.getByLabel('Phone *', { exact: true }).focus();
  await scan(page, '9876543210', null);
  await expect(dialog.getByLabel('Phone *', { exact: true })).toHaveValue('9876543210');
  expect(state.scans).toHaveLength(0);
});
