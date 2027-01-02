import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="red"/></svg>');

const setup = async page => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const employee = { _id: '507f1f77bcf86cd799439011', role: 'admin', isEmployee: true, accessRoleActive: true, permissions: { brands: { read: true, write: true } } };
  await page.route('**/api/auth/refresh-token', route => route.fulfill({ json: { success: true, data: { user: employee, accessToken: 'brand-editor-token', refreshToken: 'employee-refresh' } } }));
  await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: employee } } }));
  let brands = [], payload, uploads = 0, uploadFails = false;
  await page.route('**/api/admin/upload/**', route => route.fulfill({ status: 403, json: { message: "You don't have write access to this section." } }));
  await page.route('**/api/admin/brands/logo', route => {
    expect(route.request().headers()['content-type']).toMatch(/^multipart\/form-data/);
    expect(route.request().postDataBuffer().toString()).toContain('name="file"');
    uploads++;
    return route.fulfill(uploadFails ? { status: 400, json: { message: 'Logo image could not be processed. Choose another image.' } } : { json: { success: true, data: { url: 'https://cdn.example.test/logo.webp', publicId: 'vinexus/brands/logo-test' } } });
  });
  await page.route('**/api/admin/brands', route => {
    if (route.request().method() === 'POST') {
      payload = route.request().postDataJSON(); brands.push({ ...payload, _id: '507f1f77bcf86cd799439012' });
      return route.fulfill({ status: 201, json: { success: true, data: { brand: brands[0] } } });
    }
    return route.fulfill({ json: { success: true, data: { brands } } });
  });
  await page.goto('/admin/brands'); await page.getByRole('button', { name: 'Add Brand', exact: true }).click();
  await page.getByPlaceholder('Enter brand name').fill('Camera Brand');
  return { payload: () => payload, uploads: () => uploads, failUpload: value => { uploadFails = value; } };
};

for (const mimeType of ['image/svg+xml', 'application/octet-stream']) test(`brand-only editor creates a brand with an SVG logo (${mimeType})`, async ({ page }) => {
  const state = await setup(page);
  await page.getByLabel('Brand logo image').setInputFiles({ name: 'brand.svg', mimeType, buffer: svg });
  await page.getByRole('button', { name: 'Create Brand', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Camera Brand' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('created successfully');
  expect(state.payload().logo).toEqual({ url: 'https://cdn.example.test/logo.webp', publicId: 'vinexus/brands/logo-test' });
  expect(state.uploads()).toBe(1);
});

test('failed logo uploads show the real error and keep the brand form available for retry', async ({ page }) => {
  const state = await setup(page); state.failUpload(true);
  await page.getByLabel('Brand logo image').setInputFiles({ name: 'brand.svg', mimeType: 'image/svg+xml', buffer: svg });
  await page.getByRole('button', { name: 'Create Brand', exact: true }).click();
  await expect(page.getByText('Logo image could not be processed. Choose another image.', { exact: true })).toBeVisible();
  expect(state.payload()).toBeUndefined();
  await expect(page.getByPlaceholder('Enter brand name')).toHaveValue('Camera Brand');
  state.failUpload(false); await page.getByRole('button', { name: 'Create Brand', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.uploads()).toBe(2);
});

test('storefront brand menu, homepage carousel and directory display brands A–Z', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'storefront');
  const brands = ['ZEBRONICS', 'trueview', 'BEETEL', 'acer', 'CP-PLUS'].map((name, index) => ({ _id: `brand-${index}`, name, count: index + 1, sortOrder: index }));
  await page.route('**/api/products/brands', route => route.fulfill({ json: { success: true, data: { brands } } }));
  const expected = ['acer', 'BEETEL', 'CP-PLUS', 'trueview', 'ZEBRONICS'];
  await page.goto('/');
  const carousel = page.locator('.brand-carousel-track');
  await expect(carousel.locator('a').first()).toContainText('acer');
  expect((await carousel.locator('a').allTextContents()).slice(0, expected.length).map(text => text.trim())).toEqual(expected);
  await page.getByRole('button', { name: 'Shop By Brand', exact: true }).click();
  const menu = page.locator('#catalog-brands');
  await expect(menu.locator('a[href^="/brands/"]')).toHaveCount(expected.length);
  const menuLabels = await menu.locator('a[href^="/brands/"] > strong').allTextContents();
  expect(menuLabels.map(text => text.trim())).toEqual(expected);
  await page.goto('/brands');
  const directory = page.locator('main a[href^="/brands/"]');
  await expect(directory).toHaveCount(expected.length);
  expect(await directory.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(expected.map(name => `/brands/${name.toLowerCase()}`));
  await page.getByPlaceholder('Search brands...').fill('e');
  await expect(directory).toHaveCount(4);
  expect(await directory.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(['/brands/acer', '/brands/beetel', '/brands/trueview', '/brands/zebronics']);
});


for (const width of [1440, 390]) test(`brand logo crop resizes the selection and exports a consistent frame at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  await setup(page);
  const logo = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="white"/><rect x="80" y="50" width="240" height="100" fill="red"/></svg>');
  let uploaded;
  await page.route('**/api/admin/brands/logo', route => {
    uploaded = route.request().postDataBuffer();
    return route.fulfill({ json: { success: true, data: { url: 'https://cdn.example.test/logo.png', publicId: 'vinexus/brands/cropped' } } });
  });
  await page.getByLabel('Brand logo image').setInputFiles({ name: 'original.svg', mimeType: 'image/svg+xml', buffer: logo });
  await page.getByRole('button', { name: 'Crop & resize', exact: true }).click();
  const crop = page.getByRole('dialog', { name: 'Crop & resize brand logo', exact: true });
  await expect(crop.getByRole('button', { name: 'Apply crop', exact: true })).toBeEnabled();
  const setRange = (name, value) => crop.getByRole('slider', { name, exact: true }).evaluate((input, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }, value);
  await setRange('Crop width', '60');
  await setRange('Crop height', '50');
  await setRange('Crop left', '20');
  await setRange('Crop top', '25');
  await setRange('Logo size', '1');
  await expect(crop.locator('[aria-label="Crop selection"]')).toHaveCSS('width', /./);
  const selection = await crop.locator('[aria-label="Crop selection"]').boundingBox();
  const handle = await crop.locator('[aria-label="Resize crop selection"]').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await page.mouse.down(); await page.mouse.move(handle.x - 10, handle.y - 10); await page.mouse.up();
  expect((await crop.locator('[aria-label="Crop selection"]').boundingBox()).width).toBeLessThan(selection.width);
  await page.screenshot({ path: testInfo.outputPath('brand-crop.png') });
  await crop.getByRole('button', { name: 'Apply crop', exact: true }).click();
  await expect(crop).toHaveCount(0);
  await expect(page.getByText('brand-logo.png', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create Brand', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const start = uploaded.indexOf(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(start).toBeGreaterThan(0);
  expect(uploaded.readUInt32BE(start + 16)).toBe(600); expect(uploaded.readUInt32BE(start + 20)).toBe(240);
});


for (const width of [1440, 390]) test(`logo size zooms past 100% and the store preview follows it at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  await setup(page);
  const logo = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240"><rect x="240" y="96" width="120" height="48" fill="red"/></svg>');
  let uploaded;
  await page.route('**/api/admin/brands/logo', route => { uploaded = route.request().postDataBuffer(); return route.fulfill({ json: { success: true, data: { url: 'https://cdn.example.test/logo.png', publicId: 'vinexus/brands/zoomed' } } }); });
  await page.getByLabel('Brand logo image').setInputFiles({ name: 'original.svg', mimeType: 'image/svg+xml', buffer: logo });
  await page.getByRole('button', { name: 'Crop & resize', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Crop & resize brand logo', exact: true });
  const store = dialog.getByRole('region', { name: 'Storefront preview', exact: true });
  for (const place of ['home page', 'brands page', 'product card', 'brand menu', 'product page']) await expect(store.getByRole('img', { name: `Camera Brand logo on the ${place}`, exact: true })).toBeVisible();
  const slider = dialog.getByRole('slider', { name: 'Logo size', exact: true });
  const setSize = value => slider.evaluate((input, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); }, value);
  // Red width measured in the image that the store preview actually shows.
  const redWidth = () => store.getByRole('img', { name: /home page/ }).evaluate(async img => {
    await img.decode();
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 240;
    const context = canvas.getContext('2d'); context.drawImage(img, 0, 0);
    const row = context.getImageData(0, 120, 600, 1).data;
    return Array.from({ length: 600 }, (_, x) => row[x * 4 + 3] > 128).filter(Boolean).length;
  });
  await setSize('1');
  await expect.poll(redWidth).toBeLessThan(120);
  await expect(dialog.getByText(/outer edges are cut off/)).toHaveCount(0);
  await setSize('3');
  await expect(slider).toHaveValue('3');
  await expect(dialog.getByText('Logo size (300%)')).toBeVisible();
  await expect.poll(redWidth).toBeGreaterThan(300);
  await expect(dialog.getByText(/outer edges are cut off/)).toBeVisible();
  if (width === 1440) for (const part of [slider, store]) await expect(part).toBeInViewport({ ratio: 1 });
  await store.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('light.png') });
  await store.getByRole('radio', { name: 'Dark', exact: true }).check();
  await page.screenshot({ path: testInfo.outputPath('dark.png') });
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: 'Apply crop', exact: true }).click();
  await page.getByRole('button', { name: 'Create Brand', exact: true }).click();
  await expect.poll(() => Boolean(uploaded)).toBe(true);
  const start = uploaded.indexOf(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(uploaded.readUInt32BE(start + 16)).toBe(600); expect(uploaded.readUInt32BE(start + 20)).toBe(240);
});
