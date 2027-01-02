import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { mockPopulatedAdmin } from './adminDarkFixture.js';
import { frontendRouteCases } from '../helpers/frontendRouteInventory.js';

const longName = 'FYBER 8 Port Gigabit PoE Switch with 2 Uplink Ports, Long Range Mode and Metal Body for CCTV Installations';
const photo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#357"/></svg>');
const products = Array.from({ length: 12 }, (_, i) => ({ _id: `507f1f77bcf86cd79943${String(i).padStart(4, '0')}`, name: i ? `Adapter ${i}` : longName, sku: `SKU-${i}-LONG-IDENTIFIER`, modelNumber: `MODEL-${i}`, isActive: true, standardPrice: 1000 + i, dealerPrice: 800, stockQuantity: 5, images: [{ url: photo }] }));

async function admin(page) { await mockApi(page); await mockPopulatedAdmin(page); await seedBrowserSession(page, 'admin'); }
async function catalog(page, width = 1440) {
  await admin(page);
  await page.route('**/api/admin/products?*', route => route.fulfill({ json: { success: true, data: { products, pagination: { total: products.length, totalPages: 1, page: 1, limit: 50 } } } }));
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/admin/products');
  await expect(page.getByText(longName)).toBeVisible();
  return page.locator('.admin-product-table');
}
const heading = (page, name) => page.getByRole('columnheader', { name, exact: true });
const names = table => table.locator('thead th').allTextContents();
const width = async locator => (await locator.boundingBox()).width;
async function dragEdge(page, name, distance, { release = true } = {}) {
  const box = await heading(page, name).boundingBox();
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 4 + distance / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(box.x + box.width - 4 + distance, box.y + box.height / 2, { steps: 4 });
  if (release) await page.mouse.up();
}
async function dragHeading(page, name, target, { release = true, side = .2 } = {}) {
  const from = await heading(page, name).boundingBox(), to = await heading(page, target).boundingBox();
  await page.mouse.move(from.x + 24, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + from.height / 2, { steps: 3 });
  await page.mouse.move(to.x + to.width * side, to.y + to.height / 2, { steps: 8 });
  if (release) await page.mouse.up();
}

test('dragging a heading edge resizes the column, shows more content and is remembered', async ({ page }, info) => {
  const table = await catalog(page);
  const image = heading(page, 'Image'), name = heading(page, 'SKU / Model Number / Name'), status = heading(page, 'Status');
  await page.screenshot({ path: info.outputPath('before.png') });
  const before = { image: await width(image), name: await width(name), status: await width(status) };
  await dragEdge(page, 'Image', 120);
  await expect.poll(() => width(image)).toBeCloseTo(before.image + 120, -1);
  await dragEdge(page, 'SKU / Model Number / Name', 260);
  await expect.poll(() => width(name)).toBeCloseTo(before.name + 260, -1);
  expect(Math.abs(await width(status) - before.status)).toBeLessThan(3);
  // Columns that were not touched keep their headings whole.
  expect(await table.locator('thead th').evaluateAll(cells => cells.filter(cell => cell.scrollWidth > cell.clientWidth + 1).map(cell => cell.textContent))).toEqual([]);
  expect(await width(table.locator('.admin-product-photo').first())).toBeGreaterThan(130);
  const text = table.locator('.admin-product-name').first();
  expect(await text.evaluate(e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1)).toBe(true);
  await page.screenshot({ path: info.outputPath('after.png') });
  await expect(page).toHaveURL('/admin/products');
  await page.reload();
  await expect.poll(() => width(name)).toBeCloseTo(before.name + 260, -1);
  // The other tables keep their own layout.
  await page.goto('/admin/orders');
  await expect(page.locator('.admin-columns table').first()).toBeVisible();
  await expect(page.locator('table[data-sized]')).toHaveCount(0);
});

test('dragging a heading name moves the whole column and its cells', async ({ page }, info) => {
  const table = await catalog(page);
  const original = await names(table);
  await dragHeading(page, 'Customer Price', 'Header Category', { release: false });
  await expect(page.locator('.column-drop-line')).toBeVisible();
  await expect(page.locator('.column-drag-label')).toHaveText('Customer Price');
  await page.screenshot({ path: info.outputPath('dragging.png') });
  await page.mouse.up();
  await expect(page.locator('.column-drop-line')).toHaveCount(0);
  await expect.poll(() => names(table)).toEqual([original[0], original[1], original[3], original[2], ...original.slice(4)]);
  await expect(table.locator('tbody tr').nth(3).locator('td').nth(2)).toHaveText('₹1,003');
  // Controls in a moved column still act on their own product.
  await page.getByRole('button', { name: 'Update customer price for Adapter 3', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Adapter 3');
  await page.reload();
  await expect.poll(async () => (await names(table))[2]).toBe('Customer Price');
});

test('Escape cancels a drag and double-clicking an edge fits the full content', async ({ page }) => {
  const table = await catalog(page);
  const original = await names(table), name = heading(page, 'SKU / Model Number / Name');
  await dragHeading(page, 'Stock', 'Image', { release: false });
  await page.keyboard.press('Escape'); await page.mouse.up();
  await expect(page.locator('.column-drop-line')).toHaveCount(0);
  expect(await names(table)).toEqual(original);
  const before = await width(name);
  await dragEdge(page, 'SKU / Model Number / Name', -90, { release: false });
  await page.keyboard.press('Escape'); await page.mouse.up();
  expect(await width(name)).toBeCloseTo(before, 0);
  const box = await name.boundingBox();
  await page.mouse.dblclick(box.x + box.width - 4, box.y + box.height / 2);
  await expect.poll(() => width(name)).toBeGreaterThan(before + 100);
  const text = table.locator('.admin-product-name').first();
  expect(await text.evaluate(e => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))).toBeLessThanOrEqual(1.1);
});

test('narrow columns wrap their content instead of covering the next column', async ({ page }, info) => {
  const table = await catalog(page);
  await dragEdge(page, 'Header Category', -400);
  await expect.poll(() => width(heading(page, 'Header Category'))).toBeCloseTo(56, 0);
  await dragEdge(page, 'Actions', -60).catch(() => {});
  expect(await table.locator('tbody tr').first().locator('td').evaluateAll(cells => cells.filter(cell => getComputedStyle(cell).overflowX !== 'clip').length)).toBe(0);
  await page.screenshot({ path: info.outputPath('narrow.png') });
});

test('the Columns button does everything by keyboard, and resets', async ({ page }, info) => {
  const table = await catalog(page);
  const original = await names(table), start = await width(heading(page, 'Status'));
  const button = page.getByRole('button', { name: 'Columns', exact: true });
  await button.focus(); await page.keyboard.press('Enter');
  const panel = page.getByRole('group', { name: 'Arrange columns' });
  await expect(panel).toBeInViewport({ ratio: 1 });
  await expect(panel.getByRole('button', { name: 'Move Image earlier' })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Reset columns' })).toBeDisabled();
  const earlier = panel.getByRole('button', { name: 'Move Stock earlier', exact: true });
  await earlier.focus(); await page.keyboard.press('Enter');
  await expect(earlier).toBeFocused(); await page.keyboard.press('Enter');
  await expect(panel.getByRole('status')).toHaveText('Stock is now column 9 of 13.');
  await expect.poll(async () => (await names(table)).indexOf('Stock')).toBe(8);
  await panel.getByRole('button', { name: 'Make Status wider' }).click();
  await expect.poll(() => width(heading(page, 'Status'))).toBeCloseTo(start + 24, 0);
  await panel.getByRole('button', { name: 'Make Status narrower' }).click();
  await expect.poll(() => width(heading(page, 'Status'))).toBeCloseTo(start, 0);
  await panel.getByRole('button', { name: 'Fit all columns' }).click();
  await page.screenshot({ path: info.outputPath('panel.png') });
  await panel.getByRole('button', { name: 'Reset columns' }).click();
  await expect.poll(() => names(table)).toEqual(original);
  await expect(table.locator('table')).not.toHaveAttribute('data-sized', '');
  await page.keyboard.press('Escape'); await expect(panel).toBeHidden();
  await button.click(); await expect(panel).toBeVisible();
  await page.mouse.click(300, 20); await expect(panel).toBeHidden();
});

test('phones keep the card layout, whatever was set on a computer', async ({ page }, info) => {
  const table = await catalog(page);
  await dragEdge(page, 'Image', 200);
  await dragHeading(page, 'Customer Price', 'Image');
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(table.locator('thead')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Columns', exact: true })).toHaveCount(0);
  await expect(table.locator('table[data-sized]')).toHaveCount(0);
  expect(await page.locator('.admin-panel main').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  const row = table.locator('tbody tr').nth(1);
  await expect(row.locator('td[data-label="Customer Price"]')).toContainText('₹1,001');
  await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath('phone.png') });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(table.locator('table[data-sized]')).toHaveCount(1);
});

test('the hover colour covers the fixed Actions cell in the dark theme too', async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const table = await catalog(page, 1280), row = table.locator('tbody tr').nth(1);
  await expect(page.locator('html')).toHaveClass(/dark/);
  await row.hover();
  await expect.poll(() => row.evaluate(e => getComputedStyle(e).backgroundColor === getComputedStyle(e.lastElementChild).backgroundColor)).toBe(true);
  await page.screenshot({ path: info.outputPath('hover.png') });
});

const routes = [...new Set(frontendRouteCases().filter(route => route.section === 'admin').map(route => route.path))];
const partner = { _id: '507f1f77bcf86cd799439011', name: 'Blue Dart Express', isActive: true, statePrices: [], trackingTemplate: 'https://courier.example/track?awb={trackingId}' };
const campaign = { _id: '507f1f77bcf86cd799439011', name: 'Festive cameras', channel: 'email', status: 'draft', createdAt: new Date(0).toISOString() };
const PARTS = 4;
for (let part = 0; part < PARTS; part++) test(`every table in the admin panel can be arranged, part ${part + 1}`, async ({ page }, info) => {
  test.setTimeout(120_000);
  await admin(page);
  await page.route('**/api/admin/shipping', route => route.fulfill({ json: { success: true, data: { partners: [partner] } } }));
  await page.route(url => url.pathname === '/api/admin/campaigns', route => route.fulfill({ json: { success: true, data: { campaigns: [campaign], pages: 1 } } }));
  await page.setViewportSize({ width: 1920, height: 1000 });
  let found = 0;
  for (const path of routes.filter((_, index) => index % PARTS === part)) {
    await page.goto(path); await page.locator('.admin-panel main').first().waitFor(); await page.waitForLoadState('networkidle');
    const tables = page.locator('.admin-panel main table');
    const count = await tables.count();
    for (let index = 0; index < count; index++) {
      const state = await tables.nth(index).evaluate(e => ({
        columns: e.tHead?.rows[0].cells.length, edges: e.querySelectorAll('thead .column-resize').length,
        // The button is offered wherever the headings are on show; narrow spaces show cards instead.
        controls: Boolean(e.closest('.admin-columns')?.querySelector('.column-tools-button')) === Boolean(e.tHead?.offsetHeight),
        cells: [...e.tBodies[0].rows].every(row => row.querySelector('[colspan]') || [...row.cells].every(cell => cell.dataset.column)),
      }));
      expect(state, path).toMatchObject({ controls: true, edges: state.columns, cells: true });
      found++;
    }
    if (count) await page.screenshot({ path: info.outputPath(`${path.replace(/\W+/g, '-')}.png`) });
  }
  expect(found).toBeGreaterThan(0);
});
