import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id = '507f1f77bcf86cd799439011';
const oldImage = { url: 'https://example.com/old.webp', publicId: 'vinexus/products/old', altText: 'Old image', sortOrder: 0 };
const nextImage = { url: 'https://example.com/new.webp', publicId: 'vinexus/products/new', altText: 'New image', sortOrder: 1 };
const svg = { name: 'replacement.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>') };
async function setup(page, overrides = {}, failFirstUpload = false, onDelete = null) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const product = { _id: id, name: 'Legacy camera', sku: 'LEGACY-1', modelNumber: '', brandId: null,
    isActive: true, stockQuantity: 18, images: [oldImage], ...overrides };
  const updates = [], uploads = [], deletes = []; let attempts = 0;
  await page.route(`**/api/admin/products/${id}**`, async route => {
    const request = route.request();
    if (request.method() === 'DELETE') {
      const image = new URL(request.url()).searchParams.get('publicId'); deletes.push(image);
      const failure = await onDelete?.(product, image);
      if (failure) return route.fulfill(failure);
      product.images = product.images.filter(item => (item.publicId || item.url) !== image);
      return route.fulfill({ json: { success: true, data: product } });
    }
    if (request.method() === 'POST') {
      uploads.push({ type: request.headers()['content-type'], body: request.postDataBuffer().toString() }); attempts++;
      if (failFirstUpload && attempts === 1) return route.fulfill({ status: 400, json: { success: false, message: 'This image could not be processed.', details: [{ path: 'images', message: 'Choose a valid image.' }] } });
      product.images.push(nextImage);
      return route.fulfill({ json: { success: true, data: { ...product, uploadedImage: nextImage } } });
    }
    if (request.method() === 'PUT') { const body = request.postDataJSON(); updates.push(body); Object.assign(product, body); }
    return route.fulfill({ json: { success: true, data: product } });
  });
  await page.goto(`/admin/products/${id}`);
  await expect(page.getByRole('heading', { name: /Edit Product/ })).toBeVisible();
  return { product, updates, uploads, deletes };
}
const deleteDialog = page => page.getByRole('dialog', { name: 'Delete image permanently', exact: true });
async function deleteImage(page, position) {
  await page.getByRole('button', { name: `Delete product image ${position}`, exact: true }).click();
  await deleteDialog(page).getByRole('button', { name: 'Delete image', exact: true }).click();
}
async function stageReplacement(page) {
  await page.getByRole('button', { name: /^Pricing & Media/ }).click();
  await deleteImage(page, 1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#variant-file-input').setInputFiles(svg);
}
test('SVG image replacement on a legacy product sends multipart and preserves all unrelated fields', async ({ page }) => {
  const { product, updates, uploads } = await setup(page);
  await stageReplacement(page);
  await page.getByRole('button', { name: 'Save & Publish', exact: true }).click();
  await expect.poll(() => updates.length).toBe(1);
  expect(uploads[0].type).toMatch(/^multipart\/form-data; boundary=/);
  expect(uploads[0].body).toContain('filename="replacement.svg"');
  expect(updates[0]).toEqual({ images: [{ ...nextImage, sortOrder: 0 }], expectedImages: [nextImage.publicId] });
  expect(product.isActive).toBe(true); expect(product.stockQuantity).toBe(18);
  await page.reload();
  await page.getByRole('button', { name: /^Pricing & Media/ }).click();
  await expect(page.getByRole('img', { name: 'New image', exact: true })).toBeVisible();
});
test('failed upload keeps the replacement staged and saving again retries it', async ({ page }) => {
  const { product, updates, uploads } = await setup(page, {}, true);
  await stageReplacement(page);
  await page.getByRole('button', { name: 'Save & Publish', exact: true }).click();
  await expect(page.locator('#field-images').getByText('Choose a valid image.', { exact: true })).toBeVisible();
  expect(updates).toHaveLength(0); expect(product.images).toEqual([]);
  await page.getByRole('button', { name: 'Save & Publish', exact: true }).click();
  await expect.poll(() => updates.length).toBe(1); expect(uploads).toHaveLength(2);
});
test('editing an invalid mandatory field focuses it and prevents the update', async ({ page }) => {
  const { updates } = await setup(page, { modelNumber: 'CAM-1' });
  const title = page.locator('#field-name input');
  await title.fill('');
  await page.getByRole('button', { name: 'Save & Publish', exact: true }).click();
  await expect(page.locator('#field-name')).toContainText('Product Title is required.');
  await expect(title).toBeFocused(); expect(updates).toHaveLength(0);
});
test('server image URL errors focus the gallery rather than the product URL field', async ({ page }) => {
  await setup(page);
  await page.route(`**/api/admin/products/${id}`, route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 400, json: { message: 'Invalid image URL', details: [{ path: 'images.0.url', message: 'Image URL is invalid.' }] } }) : route.fallback());
  await page.getByRole('button', { name: 'Save & Publish', exact: true }).click();
  await expect(page.locator('#field-images')).toContainText('Image URL is invalid.');
  await expect(page.locator('#field-images')).toBeVisible();
});

const legacyImage = { url: 'https://example.com/legacy.webp?v=1&size=big', altText: 'Legacy image', sortOrder: 1 };
for (const width of [1440, 390]) test(`each image has a visible delete button that deletes only after confirmation at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  const { updates, deletes } = await setup(page, { images: [oldImage, legacyImage] });
  await page.locator('#field-name input').fill('Unsaved new title');
  await page.getByRole('button', { name: /^Pricing & Media/ }).click();
  await page.locator('#variant-file-input').setInputFiles(svg);
  await page.mouse.move(0, 0);
  for (const position of [1, 2, 3]) {
    const button = page.getByRole('button', { name: `Delete product image ${position}`, exact: true });
    await button.scrollIntoViewIfNeeded();
    await expect(button).toHaveCSS('opacity', '1');
    const box = await button.boundingBox();
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'), [box.x + box.width / 2, box.y + box.height / 2])).toBe(`Delete product image ${position}`);
  }
  const [badge, firstDelete] = await Promise.all([page.getByTitle('Primary image', { exact: true }).boundingBox(), page.getByRole('button', { name: 'Delete product image 1', exact: true }).boundingBox()]);
  expect(badge.x + badge.width).toBeLessThanOrEqual(firstDelete.x);
  await page.locator('#field-images').screenshot({ path: testInfo.outputPath('gallery.png') });
  await page.getByRole('button', { name: 'Delete product image 1', exact: true }).click();
  await expect(deleteDialog(page)).toContainText('Cloudinary and the database');
  await expect(deleteDialog(page)).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('confirm.png'), animations: 'disabled' });
  await deleteDialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(deletes).toEqual([]);
  await expect(page.getByRole('img', { name: 'Old image', exact: true })).toBeVisible();

  await deleteImage(page, 1);
  await expect(page.getByRole('img', { name: 'Old image', exact: true })).toHaveCount(0);
  await expect(page.getByText('Image deleted permanently.', { exact: true })).toBeVisible();
  await deleteImage(page, 1);
  await expect(page.getByRole('img', { name: 'Legacy image', exact: true })).toHaveCount(0);
  expect(deletes).toEqual([oldImage.publicId, legacyImage.url]);
  // The waiting upload and other unsaved edits survive, and Save still works.
  expect(updates).toEqual([]);
  await expect(page.getByRole('button', { name: 'Delete product image 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save & Publish', exact: true }).first().click();
  await expect.poll(() => updates.length).toBe(1);
  expect(updates[0]).toMatchObject({ name: 'Unsaved new title', expectedImages: [nextImage.publicId] });
  expect(updates[0].images.map(image => image.publicId)).toEqual([nextImage.publicId]);
});
test('a failed image delete keeps the image and can be retried', async ({ page }) => {
  let fail = true;
  const { deletes } = await setup(page, {}, false, () => fail && { status: 500, json: { success: false, message: 'Image storage is unavailable.' } });
  await page.getByRole('button', { name: /^Pricing & Media/ }).click();
  await deleteImage(page, 1);
  await expect(page.getByText('Image storage is unavailable.', { exact: true })).toBeVisible();
  await expect(page.locator('img[alt="Old image"]')).toBeVisible();
  fail = false;
  await deleteDialog(page).getByRole('button', { name: 'Delete image', exact: true }).click();
  await expect(page.locator('img[alt="Old image"]')).toHaveCount(0);
  expect(deletes).toHaveLength(2);
});
test('an image that left the product but not storage is taken off the page with an explanation', async ({ page }) => {
  await setup(page, {}, false, product => { product.images = []; return { status: 502, json: { success: false, message: 'cleanup failed' } }; });
  await page.getByRole('button', { name: /^Pricing & Media/ }).click();
  await deleteImage(page, 1);
  await expect(page.getByText(/Storage cleanup will be retried automatically/)).toBeVisible();
  await expect(page.locator('img[alt="Old image"]')).toHaveCount(0);
});
