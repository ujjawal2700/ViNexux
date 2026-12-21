import {posInvoiceFixture} from '../helpers/posFixture.js';
import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
const id='507f1f77bcf86cd799439011',secondId='507f1f77bcf86cd799439012',cursor='000000000000000000000000';
async function setup(page, adminId = id) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  await page.addInitScript(adminId => {
    const user = JSON.parse(localStorage.getItem('vinexus_admin_user')); user._id = adminId; localStorage.setItem('vinexus_admin_user', JSON.stringify(user));
    window.rings = []; window.AudioContext = class { state = 'running'; currentTime = 0; destination = {};
      resume() { return Promise.resolve(); }
      createOscillator() { return { frequency: {}, connect() {}, start() {}, stop: time => window.rings.push(time), disconnect() {} }; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
    };
  }, adminId);
}
test('new POS order banner opens the saved invoice directly', async ({ page }) => {
  await setup(page);
  const sale = posInvoiceFixture();
  await page.route(`**/api/admin/pos/sales/${sale._id}`, route => route.fulfill({ json: { success: true, data: sale } }));
  await page.goto('/admin/products');
  await page.getByRole('button', { name: 'Enable alert sound' }).click();
  await page.evaluate(({ id, saleId }) => window.dispatchEvent(new CustomEvent('vinexus-push', { detail: { title: 'New order received', body: 'POS order', data: { type: 'admin-arrival', arrivalId: id, link: `/admin/pos?invoice=${saleId}` } } })), { id, saleId: sale._id });
  await page.getByRole('status', { name: 'New order or enquiry' }).getByRole('link').click();
  await expect(page.getByRole('dialog')).toContainText(sale.invoiceNumber);
  await expect(page.getByRole('dialog')).toContainText('Sample Customer');
});
