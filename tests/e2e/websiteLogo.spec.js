import { expect, test } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const art = (color, width = 900) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width / 4}" viewBox="0 0 900 225"><rect width="900" height="225" rx="40" fill="${color}"/><text x="450" y="150" text-anchor="middle" font-family="Arial" font-size="120" fill="#fff">VI Nexus</text></svg>`;
const newLogo = 'https://cdn.example.test/new-logo.svg';

async function setup(page, { url = '/logo.png', employee } = {}) {
  await mockApi(page);
  const state = { url, uploads: 0, fail: false };
  const settings = () => ({ success: true, data: { settings: { websiteName: 'VI Nexus', logo: { url: state.url }, topLine: { enabled: false } } } });
  await page.route('**/api/content/website-settings', route => route.fulfill({ json: settings() }));
  await page.route('**/api/admin/cms/website-settings', route => route.fulfill({ json: settings() }));
  await page.route('**/api/admin/cms/website-settings/logo/image', route => {
    if (state.fail) return route.fulfill({ status: 502, json: { success: false, message: 'Failed to upload file to storage.' } });
    state.uploads++; state.url = newLogo;
    return route.fulfill({ json: settings() });
  });
  await page.route(newLogo, route => route.fulfill({ contentType: 'image/svg+xml', body: art('#0a6b4f') }));
  if (employee) await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: employee } } } }));
  return state;
}
const choose = (page, name, body, mimeType = 'image/svg+xml') => page.getByLabel('Upload logo').setInputFiles({ name, mimeType, buffer: Buffer.from(body) });

test('admin previews and saves a new logo that replaces it across the website', async ({ page }, testInfo) => {
  const state = await setup(page); await seedBrowserSession(page, 'admin');
  await page.goto('/admin/cms/website-logo');
  await expect(page.getByRole('heading', { name: 'Website Logo', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Website Logo', exact: true })).toHaveAttribute('aria-current', 'page');
  const save = page.getByRole('button', { name: 'Save logo' });
  await expect(save).toBeDisabled();

  await choose(page, 'notes.txt', 'hello', 'text/plain');
  await expect(page.getByRole('alert')).toHaveText('Choose a PNG, JPG, WebP or SVG image.');
  await choose(page, 'broken.png', 'not a picture', 'image/png');
  await expect(page.getByRole('alert')).toContainText('could not be opened');
  await choose(page, 'small.svg', art('#123456', 200));
  await expect(page.getByText('may look blurry')).toBeVisible();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(save).toBeDisabled();

  await choose(page, 'new-logo.svg', art('#0a6b4f'));
  await expect(page.getByAltText('Computer header preview')).toHaveAttribute('src', /^blob:/);
  await expect(page.getByText('may look blurry')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('logo-page.png'), fullPage: true });
  state.fail = true; await save.click();
  await expect(page.getByRole('alert')).toHaveText('Failed to upload file to storage.');
  expect(state.uploads).toBe(0);
  state.fail = false; await save.click();
  await expect(page.getByAltText('Current logo')).toHaveAttribute('src', newLogo);
  expect(state.uploads).toBe(1);
  await expect(page.locator('.admin-sidebar img').first()).toHaveAttribute('src', newLogo);

  await page.goto('/');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const logo = page.getByRole('link', { name: 'VI Nexus home' }).filter({ visible: true }).getByRole('img');
    await expect(logo).toHaveAttribute('src', newLogo);
    expect(await logo.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`store-${width}.png`), clip: { x: 0, y: 0, width, height: 260 } });
  }
});

test('an open page picks up a replaced logo and survives one that cannot load', async ({ page }) => {
  await page.clock.install();
  const state = await setup(page, { url: 'https://cdn.example.test/deleted.webp' });
  await page.route('https://cdn.example.test/deleted.webp', route => route.fulfill({ status: 404 }));
  await page.goto('/login');
  const logo = page.locator('.auth-brand img');
  await expect(logo).toHaveAttribute('src', /^\/logo(-dark)?\.png$/);
  state.url = newLogo;
  await page.clock.runFor(16000);
  await expect(logo).toHaveAttribute('src', newLogo);
});

test('employees need the website settings permission', async ({ page }) => {
  await setup(page, { employee: { pages: { read: true, write: true } } }); await seedBrowserSession(page, 'admin');
  await page.goto('/admin/cms/website-logo');
  await expect(page.getByRole('button', { name: 'Save logo' })).toHaveCount(0);
});
