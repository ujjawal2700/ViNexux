import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const header = { _id: '507f1f77bcf86cd799439021', name: 'Networking', slug: 'networking', parentId: null, isActive: true };
const main = { _id: '507f1f77bcf86cd799439022', name: 'Cables', slug: 'cables', parentId: header._id, isActive: true };

async function setup(page) { await mockApi(page); await seedBrowserSession(page, 'admin'); }

test('hierarchy buttons create categories inside the selected header or main, including a direct subcategory', async ({ page }) => {
  await setup(page);
  const categories = [header, main], creations = [];
  await page.route('**/api/admin/categories**', async route => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON(); creations.push(body);
      const created = { ...body, _id: `507f1f77bcf86cd7994390${30 + creations.length}`, slug: body.name.toLowerCase().replaceAll(' ', '-'), isActive: true };
      categories.push(created); return route.fulfill({ status: 201, json: { success: true, data: created } });
    }
    return route.fulfill({ json: { success: true, data: { categories } } });
  });
  await page.goto('/admin/categories');
  await expect(page.getByRole('button', { name: 'Add Header Category', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add Main Category', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add Sub-Category', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Networking', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add Main Category', exact: true })).toBeVisible();
  const create = async (button, name) => {
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.getByRole('dialog').getByLabel('Category name', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Create category', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  };
  await create('Add Sub-Category', 'Direct adapters');
  expect(creations.at(-1)).toMatchObject({ categoryType: 'sub', parentId: header._id });
  await page.getByRole('button', { name: 'Cables', exact: true }).click();
  await create('Add Sub-Category', 'Patch cables');
  expect(creations.at(-1)).toMatchObject({ categoryType: 'sub', parentId: main._id });
  await create('Add Main Category', 'Switches');
  expect(creations.at(-1)).toMatchObject({ categoryType: 'main', parentId: header._id });
  await create('Add Header Category', 'Storage');
  expect(creations.at(-1)).toMatchObject({ categoryType: 'header', parentId: null });
});

test('catalog headings remain visible during table scrolling and Duplicate creates an inactive copy immediately', async ({ page }, testInfo) => {
  await setup(page);
  const products = Array.from({ length: 35 }, (_, i) => ({ _id: `507f1f77bcf86cd79943${String(i).padStart(4, '0')}`, name: `Adapter ${i}`, sku: `SKU-${i}`, modelNumber: `MODEL-${i}`, isActive: true, standardPrice: 1000, dealerPrice: 800, stockQuantity: 5 }));
  let duplicates = 0;
  await page.route('**/api/admin/products?*', route => route.fulfill({ json: { success: true, data: { products, pagination: { total: products.length, totalPages: 1, page: 1, limit: 50 } } } }));
  await page.route('**/api/admin/products/*/duplicate', route => {
    duplicates++;
    const copy = { ...products[0], _id: '507f1f77bcf86cd799439099', sku: 'SKU-0-COPY', isActive: false };
    products.unshift(copy);
    return route.fulfill({ status: 201, json: { success: true, message: 'Product duplicated as an inactive draft.', data: copy } });
  });
  await page.goto('/admin/products');
  const table = page.locator('.admin-table-scroll').filter({ has: page.getByRole('columnheader', { name: 'SKU / Model Number / Name', exact: true }) });
  await table.scrollIntoViewIfNeeded();
  const headings = table.locator('thead');
  const before = await headings.boundingBox();
  await table.evaluate(element => { element.scrollTop = 350; element.scrollLeft = 150; });
  await expect.poll(() => table.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  const after = await headings.boundingBox();
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  await expect(headings).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('catalog-sticky-headings.png') });
  await table.evaluate(element => { element.scrollTop = 0; });
  await page.getByRole('button', { name: 'Duplicate Adapter 0', exact: true }).click();
  await expect.poll(() => duplicates).toBe(1);
  await expect(page.getByRole('row').filter({ hasText: 'SKU-0-COPY' })).toContainText(/draft/i);
});

test('the add-product action header stays visible while scrolling the editor', async ({ page }) => {
  await setup(page); await page.goto('/admin/products/new');
  const header = page.locator('[data-product-editor-header]');
  await expect(header).toBeVisible();
  const scroll = page.locator('.admin-panel main');
  await scroll.evaluate(element => { element.scrollTop = 800; });
  await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  const headerBox = await header.boundingBox(), mainBox = await scroll.boundingBox();
  expect(headerBox.y).toBeGreaterThanOrEqual(mainBox.y);
  const paddingTop = await scroll.evaluate(element => parseFloat(getComputedStyle(element).paddingTop));
  expect(Math.abs(headerBox.y - mainBox.y - paddingTop)).toBeLessThan(2);
});


test('direct subcategories remain separate from main categories and save correctly in the product editor', async ({ page }) => {
  await setup(page);
  const direct = { _id: '507f1f77bcf86cd799439023', name: 'Direct adapters', slug: 'direct-adapters', parentId: header._id, categoryType: 'sub', isActive: true };
  const product = { _id: '507f1f77bcf86cd799439024', name: 'Draft adapter', sku: 'DRAFT-ADAPTER', modelNumber: 'DRAFT-ADAPTER', isActive: false, categoryId: direct._id, categoryIds: [header._id, direct._id] };
  let saved;
  await page.route('**/api/admin/categories**', route => route.fulfill({ json: { success: true, data: { categories: [header, main, direct] } } }));
  await page.route(`**/api/admin/products/${product._id}`, route => {
    if (route.request().method() === 'PUT') { saved = route.request().postDataJSON(); Object.assign(product, saved); }
    return route.fulfill({ json: { success: true, data: product } });
  });
  await page.goto(`/admin/products/${product._id}`);
  await page.getByRole('button', { name: /^Groups Main & sub category hierarchy/ }).click();
  const selectedSub = page.getByRole('button', { name: /Direct adapters/ });
  await expect(selectedSub).toHaveClass(/bg-\[#800020\]/);
  await expect(page.getByRole('button', { name: /^Cables/ })).toBeVisible();
  await selectedSub.click();
  await page.getByRole('button', { name: 'Save Draft', exact: true }).first().click();
  await expect.poll(() => saved?.categoryIds).toEqual([header._id]);
  await page.getByRole('button', { name: /Direct adapters/ }).click();
  await page.getByRole('button', { name: 'Save Draft', exact: true }).first().click();
  await expect.poll(() => saved?.categoryIds).toEqual([header._id, direct._id]);
  expect(saved.categoryId).toBe(direct._id);
});
