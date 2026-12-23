import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

test('footer follows the requested order and copies every bank account', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockApi(page);
  await seedBrowserSession(page, 'public');
  const bank = { accountName: 'VI NEXUS', accountNumber: '50200121980367', ifscCode: 'HDFC0000167', bankName: 'HDFC', branch: 'KOTA-RAJASTHAN', accountType: 'Current Account', upiId: '8003923316@hdfc' };
  await page.route('**/api/content/footer-content', route => route.fulfill({ json: { success: true, data: { footer: {
    isActive: true, companyName: 'VI Nexus', contactHeading: 'Contact Us', address: 'Kota',
    bankAccounts: [bank, { accountName: 'Second account', upiId: 'second@hdfc' }],
    whatsappNumber: '8003923316',
  } } } }));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const footer = page.locator('.store-footer');
  await expect(footer.locator('h4')).toHaveText(['Contact Us', 'About', 'Information', 'Bank Details', 'Sales & Support']);
  await footer.getByRole('button', { name: 'Copy all bank details' }).click();
  await expect(page.getByRole('alert')).toHaveText('Bank details successfully copied.');
  await expect(footer.getByText('Bank details successfully copied.')).toHaveCount(0);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Name: VI NEXUS\nA/c Number: 50200121980367\nIFSC: HDFC0000167\nBank: HDFC\nBranch: KOTA-RAJASTHAN\nType: Current Account\nUPI ID: 8003923316@hdfc\n\nName: Second account\nUPI ID: second@hdfc'
  );
  const columns = await footer.locator('.store-footer-grid > div').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().x));
  expect(columns.every((x, i) => i === 0 || x > columns[i - 1])).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('footer contact and support icons stay readable in light and dark appearance', async ({ page }, testInfo) => {
  await mockApi(page); await seedBrowserSession(page, 'public');
  const { presetConfig } = await import('../../shared/seasonalThemes.js');
  const theme = presetConfig();
  await page.route('**/api/content/theme', route => route.fulfill({ json: { success: true, data: { theme: { id: null, config: theme } } } }));
  await page.route('**/api/content/footer-content', route => route.fulfill({ json: { success: true, data: { footer: {
    isActive: true, companyName: 'VI Nexus', address: 'Kota', phoneNumbers: [{ number: '9876543210' }], emails: [{ email: 'help@example.test' }],
    whatsappNumbers: [{ number: '9876543210', label: 'Support', type: 'whatsapp' }], whatsappNumber: '9876543210',
  } } } }));
  for (const [colorScheme, background, expected] of [['light', 'rgb(25, 30, 41)', 'rgb(241, 243, 248)'], ['dark', 'rgb(14, 19, 29)', 'rgb(223, 229, 240)']]) {
    await page.emulateMedia({ colorScheme }); await page.goto('/');
    const footer = page.locator('.store-footer');
    await expect(footer.locator('.footer-contact svg')).toHaveCount(3);
    await expect(footer).toHaveCSS('background-color', background);
    await footer.scrollIntoViewIfNeeded();
    for (const icon of await footer.locator('svg').all()) await expect(icon).toHaveCSS('color', expected);
    if (colorScheme === 'dark') await footer.screenshot({ path: testInfo.outputPath('footer-inverse-icons.png') });
  }
});
