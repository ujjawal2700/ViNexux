import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { posInput, posInvoiceFixture } from '../helpers/posFixture.js';
import { calculatePosBill, POS_SELLER_DEFAULTS } from '../../shared/posBilling.js';
import { paymentReceived } from '../../shared/posPayments.js';
import { generatePosInvoice } from '../../backend/src/services/posInvoice.service.js';

async function setup(page, { billType = 'b2c' } = {}) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const customer = billType === 'b2b' ? { ...posInput().customer, name: 'Dealer Security Firm', phone: '9876543212' } : posInput().customer;
  const products = Array.from({ length: 7 }, (_, i) => ({ _id: String(i + 1).padStart(24, '0'), name: `Camera ${i + 1}`, sku: `CAM-${i + 1}`, standardPrice: 100, dealerPrice: 80, stockQuantity: 10, hsnCode: '85258900', images: [] }));
  const state = { created: [] };
  await page.route('**/api/admin/pos/**', async route => {
    const path = new URL(route.request().url()).pathname, method = route.request().method();
    const reply = data => route.fulfill({ json: { success: true, data } });
    if (path.endsWith('/customer')) return reply({ customer, found: true, needsVerification: false, pricing: {} });
    if (path.endsWith('/settings')) return reply(POS_SELLER_DEFAULTS);
    if (path.endsWith('/products')) return reply(products);
    if (path.endsWith('/held')) return reply([]);
    if (path.endsWith('/sales/validate')) return reply({ ready: true, seller: POS_SELLER_DEFAULTS });
    if (path.endsWith('/sales/preview')) return route.fulfill({ contentType: 'application/pdf', body: await generatePosInvoice(posInvoiceFixture()) });
    if (path.endsWith('/sales') && method === 'POST') {
      const input = route.request().postDataJSON(); state.created.push(input);
      const bill = calculatePosBill(input.items.map(item => ({ ...item, productName: products.find(product => product._id === item.productId).name, serialNumbers: item.serialNumbers || [], returnedQuantity: 0 })), input);
      const paidAmount = paymentReceived(input.payments);
      return reply({ ...input, ...bill, seller: POS_SELLER_DEFAULTS, _id: '507f1f77bcf86cd799439099', invoiceNumber: 'VI/26-27/000001', createdAt: new Date().toISOString(), paidAmount, balanceDue: bill.total - paidAmount, refundDue: 0, returnedAmount: 0, status: 'completed', paymentStatus: paidAmount === bill.total ? 'paid' : paidAmount ? 'partial' : 'unpaid', returns: [], refunds: [], payments: input.payments.filter(payment => payment.amount > 0) });
    }
    return reply({ sales: [], total: 0, pages: 1, summary: {} });
  });
  await page.goto('/admin/pos');
  if (billType === 'b2b') await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await page.getByRole('button', { name: 'Choose customer', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Phone *', { exact: true }).fill(customer.phone);
  await page.getByRole('dialog').getByRole('button', { name: 'Save details', exact: true }).click();
  return state;
}
async function collect(page) {
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment' }).click();
}
async function create(page) {
  await page.getByRole('dialog').getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  await page.getByRole('dialog', { name: 'Preview tax invoice', exact: true }).getByRole('button', { name: 'Create Tax Invoice', exact: true }).click();
}
test('pending is selected by default with zero received; invoice retains the outstanding balance', async ({ page }) => {
  const state = await setup(page); await page.getByRole('button', { name: /Camera 1 CAM-1/ }).click();
  await collect(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Payment method', { exact: true })).toHaveValue('pending');
  await expect(dialog.getByLabel('Amount received now', { exact: true })).toHaveValue('0');
  await expect(dialog.getByLabel('Amount received now', { exact: true })).toBeDisabled();
  await expect(dialog).toContainText('Outstanding after these payments: ₹100.00');
  await create(page);
  await expect.poll(() => state.created.length).toBe(1);
  expect(state.created[0].payments).toEqual([expect.objectContaining({ method: 'pending', amount: 0 })]);
  await expect(page.getByRole('dialog')).toContainText('Payment pending');
});
test('cash and UPI split receipts reconcile, block overpayment and create only after preview', async ({ page }) => {
  const state = await setup(page); await page.getByRole('button', { name: /Camera 1 CAM-1/ }).click(); await collect(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Payment method', { exact: true }).selectOption('cash');
  await dialog.getByLabel('Amount received now', { exact: true }).fill('40');
  await dialog.getByRole('button', { name: 'Add payment', exact: true }).click();
  await expect(dialog.getByLabel('Payment 2 method', { exact: true })).toHaveValue('upi');
  await expect(dialog.getByLabel('Payment 2 amount', { exact: true })).toHaveValue('60');
  await dialog.getByLabel('Payment 2 amount', { exact: true }).fill('61');
  await expect(dialog.getByRole('alert')).toContainText('cannot exceed');
  await expect(dialog.getByRole('button', { name: 'Preview tax invoice', exact: true })).toBeDisabled();
  await dialog.getByLabel('Payment 2 amount', { exact: true }).fill('35');
  await expect(dialog).toContainText('Outstanding after these payments: ₹25.00');
  await dialog.getByRole('button', { name: 'Back to bill', exact: true }).click();
  await collect(page);
  await expect(dialog.getByLabel('Amount received now', { exact: true })).toHaveValue('40');
  await expect(dialog.getByLabel('Payment 2 amount', { exact: true })).toHaveValue('35');
  await create(page); await expect.poll(() => state.created.length).toBe(1);
  expect(state.created[0].payments).toEqual([expect.objectContaining({ method: 'cash', amount: 40 }), expect.objectContaining({ method: 'upi', amount: 35 })]);
});
test('seven products have separate aligned cards, bill type colours and no per-product discount toggle', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1600, height: 1000 }); await setup(page);
  for (let i = 1; i <= 7; i++) await page.getByRole('button', { name: new RegExp(`Camera ${i} CAM-${i}`) }).click();
  const box = page.getByRole('region', { name: 'POS billing box', exact: true });
  await expect(box.getByTestId('pos-line-item')).toHaveCount(7);
  await expect(box).toHaveAttribute('data-bill-type', 'b2c');
  await expect(box.getByRole('group', { name: /Show discount on invoice for/ })).toHaveCount(0);
  const catalogue = page.getByRole('region', { name: 'Product catalogue', exact: true });
  expect(Math.abs((await catalogue.boundingBox()).height - (await box.boundingBox()).height)).toBeLessThan(3);
  const main = page.locator('main'), header = box.getByTestId('pos-products-header');
  await expect(header).toHaveCSS('position', 'sticky');
  await main.evaluate(element => { const header = element.querySelector('[data-testid="pos-products-header"]'); element.scrollTop += header.getBoundingClientRect().top - element.getBoundingClientRect().top + 120; });
  await expect.poll(async () => Math.abs((await header.boundingBox()).y - (await main.boundingBox()).y)).toBeLessThan(3);
  const pinnedY = (await header.boundingBox()).y;
  await page.screenshot({ path: testInfo.outputPath('pos-sticky-catalogue.png') });
  await main.evaluate(element => { element.scrollTop += 300; });
  await expect.poll(async () => Math.abs((await header.boundingBox()).y - pinnedY)).toBeLessThan(3);
  await box.getByTestId('pos-line-item').first().screenshot({ path: testInfo.outputPath('pos-product-row.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await box.getByTestId('pos-line-item').first().screenshot({ path: testInfo.outputPath('pos-product-row-mobile.png') });
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await page.getByRole('dialog', { name: 'B2C billing is already in progress', exact: true }).getByRole('button', { name: 'Clear and start new', exact: true }).click();
  await expect(box).toHaveAttribute('data-bill-type', 'b2b');
  await expect(box).toHaveCSS('background-color', 'rgb(237, 248, 241)');
  await expect(box.getByTestId('pos-line-item')).toHaveCount(0);
});

test('customer hover and keyboard selection are readable; clearing empties fields and Find a product opens customer entry', async ({ page }, testInfo) => {
  await setup(page);
  const search = page.getByRole('textbox', { name: 'Search products or scan SKU', exact: true });
  await page.getByRole('button', { name: 'Find a product', exact: true }).click();
  await expect(search).toBeFocused();
  const customer = posInput().customer;
  const results = [customer, { ...customer, name: 'Sample Customer Two', phone: '9876543212', address: 'Second Street' }];
  await page.route('**/api/admin/pos/customers?**', route => route.fulfill({ json: { success: true, data: results } }));
  await page.getByRole('button', { name: /Sample Customer/ }).click();
  const dialog = page.getByRole('dialog'), name = dialog.getByLabel('Customer name *', { exact: true });
  await name.fill('Sample');
  const choices = dialog.getByRole('listbox', { name: 'Matching customers' }).getByRole('button');
  await expect(choices).toHaveCount(2);
  await choices.nth(1).hover();
  await expect(choices.nth(1)).toHaveCSS('background-color', 'rgb(128, 0, 32)');
  await expect(choices.nth(1)).toHaveCSS('color', 'rgb(255, 255, 255)');
  for (const span of await choices.nth(1).locator('span').all()) await expect(span).toHaveCSS('color', 'rgb(255, 255, 255)');
  await name.press('ArrowDown');
  await expect(choices.nth(0)).toHaveAttribute('data-highlighted', 'true');
  await expect(choices.nth(0)).toHaveCSS('background-color', 'rgb(128, 0, 32)');
  await dialog.screenshot({ path: testInfo.outputPath('customer-highlight.png') });
  await dialog.getByRole('button', { name: 'Clear customer', exact: true }).click();
  for (const label of ['Customer name *', 'Phone *', 'WhatsApp number *', 'Full street address *', 'PIN code (optional)', 'GST state code *', 'Email (optional)', 'GSTIN (optional for B2C)']) {
    await expect(dialog.getByLabel(label, { exact: true })).toHaveValue('');
  }
  await expect(dialog.getByRole('combobox', { name: 'State / place of supply *', exact: true })).toHaveValue('');
  await expect(dialog.getByRole('button', { name: 'Save details', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(search).toBeDisabled();
  await page.getByRole('button', { name: 'Find a product', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Customer & delivery details', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel('Customer name *', { exact: true })).toHaveValue('');
});

test('B2B invoice date, custom number and payment instructions survive preview and Edit bill', async ({ page }) => {
  const state = await setup(page, { billType: 'b2b' });
  await page.getByRole('button', { name: /Camera 1 CAM-1/ }).click();
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  const dates = page.getByRole('dialog', { name: 'Choose invoice date', exact: true });
  await dates.getByLabel('Invoice date *', { exact: true }).fill('2025-04-02');
  await dates.getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  const number = page.getByRole('dialog', { name: 'Dealer Tax Invoice number', exact: true });
  await number.getByLabel('Invoice number *', { exact: true }).fill('FIRM/2025/009');
  await number.getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  await page.getByRole('dialog', { name: 'Preview tax invoice', exact: true }).getByRole('button', { name: 'Edit bill', exact: true }).click();
  await page.getByLabel('Camera 1 quantity', { exact: true }).fill('2');
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await expect(dates.getByLabel('Invoice date *', { exact: true })).toHaveValue('2025-04-02');
  await dates.getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  await expect(number.getByLabel('Invoice number *', { exact: true })).toHaveValue('FIRM/2025/009');
  await number.getByLabel('Invoice number *', { exact: true }).fill('');
  await number.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Back to bill', exact: true }).click();
  await collect(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  await expect(number.getByLabel('Invoice number *', { exact: true })).toHaveValue('');
  await number.getByLabel('Invoice number *', { exact: true }).fill('FIRM/2025/009');
  await number.getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  await page.getByRole('dialog', { name: 'Preview tax invoice', exact: true }).getByRole('button', { name: 'Create Tax Invoice', exact: true }).click();
  await expect.poll(() => state.created.length).toBe(1);
  expect(state.created[0]).toMatchObject({ invoiceNumber: 'FIRM/2025/009', invoiceDate: '2025-04-02', items: [expect.objectContaining({ quantity: 2 })] });
});
