import {test,expect} from '@playwright/test';
import {guard,setup,unlock} from './adminPrivacyFixture.js';
test('lock preserves the current POS draft and works while another dialog is open', async ({ page }) => {
  await setup(page); await page.goto('/admin/pos');
  await expect(page.getByRole('button', { name: /E2E Product E2E-001/ })).toBeDisabled();
  await page.getByRole('button', { name: /Add customer details/ }).click();
  await page.getByRole('dialog').getByLabel('Customer name *', { exact: true }).fill('Unfinished private customer');
  await page.keyboard.press('F1'); await expect(guard(page)).toBeVisible();
  await unlock(page); await expect(guard(page)).toHaveCount(0);
  await expect(page.getByRole('dialog').getByLabel('Customer name *', { exact: true })).toHaveValue('Unfinished private customer');
});
