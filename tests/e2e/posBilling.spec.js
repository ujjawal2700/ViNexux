import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { calculatePosBill, POS_SELLER_DEFAULTS } from '../../shared/posBilling.js';
import { generatePosInvoice } from '../../backend/src/services/posInvoice.service.js';
import { generatePosExport } from '../../backend/src/services/posExport.service.js';
import { posInvoiceFixture } from '../helpers/posFixture.js';

const configure = async page => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  let saved = null, holds = [], saleRequests = 0, otpRequests = 0;
  const customers = new Map(), dealerCustomers = new Set();
  await page.route('**/api/admin/pos/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    const response = data => route.fulfill({ json: { success: true, data } });
    if (path.endsWith('/customer')) {
      if (request.method() === 'PUT') { const customer = request.postDataJSON(); customers.set(customer.phone, customer); return response({ customer, customerId: '507f1f77bcf86cd799439025', pricing: { showDealerPrices: dealerCustomers.has(customer.phone) }, found: true, needsVerification: false }); }
      const phone = new URL(request.url()).searchParams.get('phone'), customer = customers.get(phone);
      return response({ found: !!customer, customer: customer || null, pricing: { showDealerPrices: dealerCustomers.has(phone) }, needsVerification: !customer });
    }
    if (path.endsWith('/customer/otp')) { otpRequests++; return response({ mockOtp: '123456', resendAvailableInSeconds: 0 }); }
    if (path.endsWith('/customer/verify')) return response({ verified: true });
    if (path.endsWith('/sales/preview')) return route.fulfill({ contentType: 'application/pdf', body: await generatePosInvoice({ ...posInvoiceFixture(), preview: true }) });
    if (path.endsWith('/sales/validate')) { const body = request.postDataJSON(); return response({ ready: true, seller: POS_SELLER_DEFAULTS, ...calculatePosBill(body.items, body) }); }
    if (path.endsWith('/settings')) return response(POS_SELLER_DEFAULTS);
    if (path.endsWith('/products')) return response([{ _id: '507f1f77bcf86cd799439022', name: 'TRUEVIEW 3MP 4G Camera', sku: 'CAM-001', modelNumber: 'T-18120', stockQuantity: 8,
      standardPrice: 3550, dealerPrice: 3000, images: [], specifications: [{ key: 'HSN', value: '85258900' }] }]);
    if (path.endsWith('/customers')) return response([]);
    if (path.endsWith('/held')) {
      if (request.method() === 'POST') { const data = request.postDataJSON(); holds.push({ ...data, _id: '507f1f77bcf86cd799439023', updatedAt: new Date().toISOString() }); }
      return response(holds);
    }
    if (path.endsWith('/invoice')) return route.fulfill({ contentType: 'application/pdf', body: await generatePosInvoice(saved || posInvoiceFixture()) });
    if (path.endsWith('/export')) return route.fulfill({ contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: Buffer.from(await generatePosExport(saved ? [saved] : [])) });
    if (path.endsWith('/sales') && request.method() === 'POST') {
      const data = request.postDataJSON(); saleRequests++;
      saved = { ...data, ...calculatePosBill(data.items.map(item => ({ ...item, productName: 'TRUEVIEW 3MP 4G Camera', sku: 'CAM-001', returnedQuantity: 0 })), data),
        _id: '507f1f77bcf86cd799439099', invoiceNumber: data.invoiceNumber || 'VI/26-27/000001', seller: POS_SELLER_DEFAULTS, shipping: data.customer,
        shareToken: 'a'.repeat(64), status: 'completed', createdAt: new Date().toISOString(), returnedAmount: 0,
        paidAmount: data.payments.reduce((sum, p) => sum + p.amount, 0), balanceDue: 0, refundDue: 0, paymentStatus: 'paid', returns: [], refunds: [],
        payments: data.payments.map(p => ({ ...p, createdAt: new Date().toISOString() })) };
      return response(saved);
    }
    if (path.endsWith('/sales')) return response({ sales: saved ? [saved] : [], total: saved ? 1 : 0, pages: saved ? 1 : 0, summary: { netSales: saved?.total || 0, collected: saved?.paidAmount || 0, balance: 0, refundsDue: 0 } });
    return response(saved);
  });
  await page.goto('/admin/pos');
  return { sale: () => saved, saleRequests: () => saleRequests, customers: () => customers, dealerCustomers, otpRequests: () => otpRequests, holds: () => holds };
};

test('POS completes a counter sale with customer details, serials, invoice and Excel export', async ({ page }) => {
  const state = await configure(page);
  await expect(page.getByRole('heading', { name: 'Offline POS Billing' })).toBeVisible();
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  await page.getByRole('button', { name: /Add customer details/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Customer name *', { exact: true }).fill('Retail Customer');
  await dialog.getByLabel('Phone *', { exact: true }).fill('9876543210');
  await dialog.getByRole('button', { name: 'Use phone number for WhatsApp' }).click();
  await dialog.getByLabel('Full street address *').fill('116, Main Road');
  await dialog.getByRole('combobox', { name: 'City *', exact: true }).selectOption('Kota');
  await expect(dialog.getByLabel('PIN code (optional)')).not.toHaveAttribute('required', '');
  await dialog.getByRole('button', { name: 'Send OTP', exact: true }).click();
  await dialog.getByLabel('Verification code', { exact: true }).fill('123456');
  await dialog.getByRole('button', { name: 'Verify OTP', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save details' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Serial numbers (comma separated)').fill('CAM-SERIAL-001');
  await page.screenshot({ path: '/private/tmp/vinexus-pos-checkout.png', fullPage: true });
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await expect(dialog.getByText('₹3,550.00', { exact: true }).first()).toBeVisible();
  await dialog.getByRole('button', { name: /Preview tax invoice/ }).click();
  await page.getByRole('dialog', { name: 'Preview tax invoice', exact: true }).getByRole('button', { name: 'Create Tax Invoice', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'VI/26-27/000001' })).toBeVisible();
  expect(state.saleRequests()).toBe(1);
  expect(state.customers().get('9876543210').name).toBe('Retail Customer');
  expect(state.otpRequests()).toBe(1);
  expect(state.sale().customer.pincode).toBe('');
  expect(state.sale().items[0].serialNumbers).toEqual(['CAM-SERIAL-001']);
  await expect(dialog.getByRole('button', { name: 'Share invoice', exact: true })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Send to WhatsApp' })).toHaveCount(0);
  const pdfDownload = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download PDF' }).click();
  expect((await pdfDownload).suggestedFilename()).toBe('VI-26-27-000001.pdf');
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
  await page.getByRole('button', { name: 'Sales register', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Retail Customer 9876543210' })).toBeVisible();
  const excelDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Excel' }).click();
  expect((await excelDownload).suggestedFilename()).toBe('vinexus-offline-sales.xlsx');
  await page.getByRole('button', { name: 'New sale', exact: true }).click();
  await page.getByRole('button', { name: /Add customer details/ }).click();
  await dialog.getByLabel('Phone *', { exact: true }).fill('9876543210');
  await expect(dialog.getByLabel('Customer name *', { exact: true })).toHaveValue('Retail Customer');
  await expect(dialog.getByLabel('Full street address *')).toHaveValue('116, Main Road');
  await expect(dialog.getByRole('button', { name: 'Send OTP', exact: true })).toHaveCount(0);
  expect(state.otpRequests()).toBe(1);
  expect(state.sale().customer.pincode).toBe('');
  await expect(dialog.getByRole('button', { name: 'Delivery references', exact: true })).toHaveCount(0);
});

test('POS holds a bill and restores it without issuing an invoice', async ({ page }) => {
  const state = await configure(page);
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  await page.getByRole('button', { name: 'Hold bill', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ready for the next customer' })).toBeVisible();
  expect(state.holds()).toHaveLength(1); expect(state.saleRequests()).toBe(0);
  await page.getByRole('button', { name: 'Held (1)', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByText('Resumed held bill', { exact: false })).toBeVisible();
  await expect(page.getByLabel('TRUEVIEW 3MP 4G Camera quantity', { exact: true })).toHaveValue('1');
});

test('POS stays usable on narrow screens and surfaces checkout errors inside the dialog', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await configure(page);
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await expect(page.getByRole('dialog').getByRole('alert').first()).toContainText('Customer → Name');
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(width.scroll).toBeLessThanOrEqual(width.viewport);
});


test('POS switches retail and dealer prices for existing items and preserves B2B on hold', async ({ page }) => {
  const state = await configure(page);
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  const price = page.getByLabel('Unit price (₹)', { exact: true });
  await expect(price).toHaveValue('3550');
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await expect(price).toHaveValue('3000');
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  await expect(page.getByLabel('TRUEVIEW 3MP 4G Camera quantity', { exact: true })).toHaveValue('2');
  await expect(price).toHaveValue('3000');
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2c');
  await expect(price).toHaveValue('3550');
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await page.getByRole('button', { name: 'Hold bill', exact: true }).click();
  await expect.poll(() => state.holds()[0]?.draft.billType).toBe('b2b');
  await expect.poll(() => state.holds()[0]?.draft.items[0].unitPrice).toBe(3000);
  await page.getByRole('button', { name: 'Held (1)', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByLabel('Bill type', { exact: true })).toHaveValue('b2b');
  await expect(price).toHaveValue('3000');
  await page.reload();
  await expect(page.getByLabel('Bill type', { exact: true })).toHaveValue('b2b');
  await expect(price).toHaveValue('3000');
});

test('POS state and city are list-only and changing state clears the city and fills its code', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await configure(page);
  await page.getByRole('button', { name: /Add customer details/ }).click();
  const dialog = page.getByRole('dialog');
  const state = dialog.getByRole('combobox', { name: 'State / place of supply *', exact: true });
  const city = dialog.getByRole('combobox', { name: 'City *', exact: true });
  await city.selectOption('Kota');
  await state.selectOption('Maharashtra');
  await expect(city).toHaveValue('');
  await expect(dialog.getByLabel('GST state code *', { exact: true })).toHaveValue('27');
  await expect(dialog.getByLabel('GST state code *', { exact: true })).toHaveAttribute('readonly', '');
  await city.selectOption('Pune');
  await expect(city).toHaveValue('Pune');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('pos-mobile-address-dropdowns.png') });
  await expect(city.locator('option[value="Kota"]')).toHaveCount(0);
});

test('B2B dealer phone autofills business details and completes billing without customer OTP', async ({ page }) => {
  const state = await configure(page);
  const dealer = { name: 'Dealer Company', phone: '9876543210', whatsappNumber: '8769959424', email: 'dealer@example.test', address: 'Dealer Street', city: 'Kota', state: 'Rajasthan', stateCode: '08', pincode: '324005', gstin: '08ABCDE1234F1Z5' };
  let saved = false;
  await page.route('**/api/admin/pos/customer**', async route => {
    const request = route.request(), url = new URL(request.url());
    if (!url.pathname.endsWith('/customer')) return route.fallback();
    expect(url.searchParams.get('billType')).toBe('b2b');
    if (request.method() === 'PUT') { expect(request.postDataJSON()).toMatchObject(dealer); saved = true; }
    else expect(url.searchParams.get('phone')).toBe(dealer.phone);
    return route.fulfill({ json: { success: true, data: { found: true, needsVerification: false, customer: dealer } } });
  });
  await page.getByRole('combobox', { name: 'Bill type', exact: true }).selectOption('b2b');
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  await page.getByRole('button', { name: /Add customer details/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Phone *', { exact: true }).fill(dealer.phone);
  await expect(dialog.getByLabel('Customer name *', { exact: true })).toHaveValue(dealer.name);
  await expect(dialog.getByLabel('Full street address *')).toHaveValue(dealer.address);
  await expect(dialog.getByRole('combobox', { name: 'City *', exact: true })).toHaveValue('Kota');
  await expect(dialog.getByRole('button', { name: 'Send OTP', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Save details' }).click();
  await expect(dialog).toHaveCount(0); expect(saved).toBe(true);
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await dialog.getByRole('button', { name: /Preview tax invoice/ }).click();
  const numbering = page.getByRole('dialog', { name: 'Dealer Tax Invoice number', exact: true });
  await expect(numbering).toBeVisible();
  expect(state.saleRequests()).toBe(0);
  await expect(numbering.getByRole('button', { name: 'Preview tax invoice', exact: true })).toBeDisabled();
  await numbering.getByLabel('Invoice number *', { exact: true }).fill('dealer/2026/001');
  await numbering.getByRole('button', { name: 'Back', exact: true }).click();
  expect(state.saleRequests()).toBe(0);
  await dialog.getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  await numbering.getByLabel('Invoice number *', { exact: true }).fill('dealer/2026/001');
  await numbering.getByRole('button', { name: 'Preview tax invoice', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Preview tax invoice', exact: true });
  await expect(preview.getByTitle('Tax invoice PDF preview')).toBeVisible();
  expect(state.saleRequests()).toBe(0);
  await preview.getByRole('button', { name: 'Create Tax Invoice', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'DEALER/2026/001' })).toBeVisible();
  expect(state.sale()).toMatchObject({ billType: 'b2b', invoiceNumber: 'DEALER/2026/001', customer: dealer });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Sales register', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'DEALER/2026/001' })).toContainText('Tax Invoice');
  expect(state.otpRequests()).toBe(0);
});

test('POS charges and total discounts update totals, survive holding, and persist on the invoice', async ({ page }, testInfo) => {
  const state = await configure(page);
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  const controls = page.getByRole('region', { name: 'Additional charges and total discount' });
  await controls.getByRole('button', { name: 'Add charge', exact: true }).click();
  await page.getByLabel('Charge 1 name', { exact: true }).fill('Installation');
  await page.getByLabel('Charge 1 amount', { exact: true }).fill('300');
  await controls.getByRole('button', { name: 'Add charge', exact: true }).click();
  await page.getByLabel('Charge 2 name', { exact: true }).fill('Delivery');
  await page.getByLabel('Charge 2 amount', { exact: true }).fill('50');
  await page.getByLabel('Total discount type', { exact: true }).selectOption('percent');
  await page.getByLabel('Total discount', { exact: true }).fill('10');
  await expect(page.locator('dl').filter({ hasText: 'Taxable amount after discount' })).toContainText('₹3,510.00');
  await expect(page.getByRole('group', { name: 'Show total discount on invoice', exact: true }).getByLabel('No', { exact: true })).toBeChecked();
  await page.getByRole('group', { name: 'Show total discount on invoice', exact: true }).getByLabel('Yes', { exact: true }).check();
  await page.getByRole('group', { name: 'Show discount on invoice for TRUEVIEW 3MP 4G Camera', exact: true }).getByLabel('Yes', { exact: true }).check();
  await page.screenshot({ path: testInfo.outputPath('pos-charges-discount.png'), fullPage: true });
  await page.getByRole('button', { name: 'Hold bill', exact: true }).click();
  await expect.poll(() => state.holds().length).toBe(1);
  expect(state.holds()[0].draft).toMatchObject({ additionalCharges: [{ label: 'Installation', amount: 300 }, { label: 'Delivery', amount: 50 }], billDiscount: { type: 'percent', value: 10 }, showBillDiscountOnInvoice: true });
  expect(state.holds()[0].draft.items[0].showDiscountOnInvoice).toBe(true);
  await page.getByRole('button', { name: 'Held (1)', exact: false }).click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByLabel('Charge 1 name', { exact: true })).toHaveValue('Installation');
  await page.getByLabel('Total discount type', { exact: true }).selectOption('amount');
  await page.getByLabel('Total discount', { exact: true }).fill('100');
  await expect(page.locator('dl').filter({ hasText: 'Taxable amount after discount' })).toContainText('₹3,800.00');
  await page.getByRole('button', { name: /Add customer details/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Customer name *', { exact: true }).fill('Retail Customer');
  await dialog.getByLabel('Phone *', { exact: true }).fill('9876543210');
  await dialog.getByRole('button', { name: 'Use phone number for WhatsApp' }).click();
  await dialog.getByLabel('Full street address *').fill('116, Main Road');
  await dialog.getByRole('combobox', { name: 'City *', exact: true }).selectOption('Kota');
  await dialog.getByRole('button', { name: 'Send OTP', exact: true }).click();
  await dialog.getByLabel('Verification code', { exact: true }).fill('123456');
  await dialog.getByRole('button', { name: 'Verify OTP', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save details' }).click();
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await dialog.getByRole('button', { name: /Preview tax invoice/ }).click();
  await page.getByRole('dialog', { name: 'Preview tax invoice', exact: true }).getByRole('button', { name: 'Create Tax Invoice', exact: true }).click();
  await expect.poll(() => state.sale()?.total).toBe(3800);
  expect(state.sale().additionalCharges).toHaveLength(2);
  expect(state.sale().billDiscountAmount).toBe(100);
  expect(state.sale().showBillDiscountOnInvoice).toBe(true);
});

test('POS charge and total-discount inputs allow deleting zero and typing decimals', async ({ page }) => {
  await configure(page);
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  const controls = page.getByRole('region', { name: 'Additional charges and total discount' });
  await controls.getByRole('button', { name: 'Add charge', exact: true }).click();
  const amount = page.getByLabel('Charge 1 amount', { exact: true });
  await amount.click();
  await expect(amount).toHaveValue('');
  await amount.pressSequentially('0');
  await amount.press('Backspace');
  await expect(amount).toHaveValue('');
  await amount.pressSequentially('12.50');
  await expect(amount).toHaveValue('12.50');
  await amount.blur();
  await expect(amount).toHaveValue('12.5');
  await amount.fill('');
  await expect(amount).toHaveValue('');
  await amount.blur();
  await expect(amount).toHaveValue('0');
  const discount = page.getByLabel('Total discount', { exact: true });
  for (const type of ['amount', 'percent']) {
    await page.getByLabel('Total discount type', { exact: true }).selectOption(type);
    await discount.click();
    await expect(discount).toHaveValue('');
    await discount.pressSequentially('0');
    await discount.press('Backspace');
    await expect(discount).toHaveValue('');
    await discount.pressSequentially('0.5');
    await expect(discount).toHaveValue('0.5');
    await discount.blur();
    await expect(discount).toHaveValue('0.5');
    await discount.fill('');
    await expect(discount).toHaveValue('');
    await discount.blur();
    await expect(discount).toHaveValue('0');
  }
});


test('selected customers get dealer rates for existing and new POS lines while bills remain B2C', async ({ page }) => {
  const state = await configure(page);
  const customer = { name: 'Special Customer', phone: '9876543210', whatsappNumber: '9876543210', address: 'Main Road', city: 'Kota', state: 'Rajasthan', stateCode: '08', pincode: '324001', email: '', gstin: '' };
  state.customers().set(customer.phone, customer);
  state.dealerCustomers.add(customer.phone);
  const product = page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ });
  await product.click();
  await expect(page.getByLabel('Unit price (₹)', { exact: true })).toHaveValue('3550');
  await page.getByRole('button', { name: /Add customer details/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Phone *', { exact: true }).fill(customer.phone);
  await expect(dialog.getByText('Dealer prices enabled for this customer. Billing remains B2C.')).toBeVisible();
  await expect(dialog.getByLabel('Customer name *', { exact: true })).toHaveValue(customer.name);
  await dialog.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByLabel('Unit price (₹)', { exact: true })).toHaveValue('3000');
  await expect(page.getByLabel('Bill type', { exact: true })).toHaveValue('b2c');
  await page.getByRole('button', { name: /Remove TRUEVIEW/ }).click();
  await product.click();
  await expect(page.getByLabel('Unit price (₹)', { exact: true })).toHaveValue('3000');
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await dialog.getByRole('button', { name: /Preview tax invoice/ }).click();
  await page.getByRole('dialog', { name: 'Preview tax invoice', exact: true }).getByRole('button', { name: 'Create Tax Invoice', exact: true }).click();
  await expect.poll(() => state.sale()?.billType).toBe('b2c');
  expect(state.sale().items[0].unitPrice).toBe(3000);
  expect(state.sale().invoiceNumber).toBe('VI/26-27/000001');
});

test('POS refreshes revoked dealer-price access and restores retail rates without changing B2C', async ({ page }) => {
  const state = await configure(page);
  const customer = { name: 'Special Customer', phone: '9876543210', whatsappNumber: '9876543210', address: 'Main Road', city: 'Kota', state: 'Rajasthan', stateCode: '08', pincode: '324001', email: '', gstin: '' };
  state.customers().set(customer.phone, customer); state.dealerCustomers.add(customer.phone);
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  await page.getByRole('button', { name: /Add customer details/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Phone *', { exact: true }).fill(customer.phone);
  await expect(dialog.getByText('Dealer prices enabled for this customer. Billing remains B2C.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByLabel('Unit price (₹)', { exact: true })).toHaveValue('3000');
  state.dealerCustomers.delete(customer.phone);
  await page.getByRole('button', { name: /Special Customer 9876543210/ }).click();
  await expect(dialog.getByText('Dealer prices enabled for this customer. Billing remains B2C.')).not.toBeVisible();
  await dialog.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByLabel('Unit price (₹)', { exact: true })).toHaveValue('3550');
  await expect(page.getByLabel('Bill type', { exact: true })).toHaveValue('b2c');
});

test('saving a known customer keeps checkout ready when a later lookup would be slow', async ({ page }) => {
  await configure(page);
  const customer = { name: 'Ready Customer', phone: '9876543210', whatsappNumber: '9876543210', address: 'Main Road', city: 'Kota', state: 'Rajasthan', stateCode: '08', pincode: '324001', email: '', gstin: '' };
  let lookups = 0;
  await page.route('**/api/admin/pos/customer?**', async route => {
    if (route.request().method() !== 'GET') return route.fallback();
    lookups++;
    if (lookups > 1) return; // Keep a redundant lookup pending to exercise checkout readiness.
    return route.fulfill({ json: { success: true, data: { found: true, customer, pricing: { showDealerPrices: true }, needsVerification: false } } });
  });
  await page.getByRole('button', { name: /TRUEVIEW 3MP 4G Camera CAM-001/ }).click();
  await page.getByRole('button', { name: /Add customer details/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Phone *', { exact: true }).fill(customer.phone);
  await expect(dialog.getByLabel('Customer name *', { exact: true })).toHaveValue(customer.name);
  await page.clock.install();
  await dialog.getByRole('button', { name: 'Save details' }).click();
  await expect(dialog).toHaveCount(0);
  await page.clock.runFor(500);
  await page.getByRole('button', { name: /Proceed to payment/ }).click();
  await page.getByRole('dialog', { name: 'Choose invoice date', exact: true }).getByRole('button', { name: 'Continue to payment', exact: true }).click();
  await expect(dialog.getByLabel('Amount received now', { exact: true })).toBeVisible();
  expect(lookups).toBe(1);
});
