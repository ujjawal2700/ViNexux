import { expect } from '@playwright/test';
import { posInput } from '../helpers/posFixture.js';

export async function choosePosTestCustomer(page, { phone = '9876543210', name = 'Sample Customer' } = {}) {
  if (name === 'Sample Customer') await page.route('**/api/admin/pos/customer?**', route => route.fulfill({ json: { success: true, data: { found: true, needsVerification: false, pricing: {}, customer: route.request().method() === 'PUT' ? route.request().postDataJSON() : { ...posInput().customer, phone, name } } } }));
  await page.getByRole('button', { name: 'Choose customer', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Customer & delivery details', exact: true });
  await dialog.getByLabel('Phone *', { exact: true }).fill(phone);
  await expect(dialog.getByLabel('Customer name *', { exact: true })).toHaveValue(name);
  await dialog.getByRole('button', { name: 'Save details', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
