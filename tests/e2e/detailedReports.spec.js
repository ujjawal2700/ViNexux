import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { REPORT_DEFINITIONS } from '../../shared/reportDefinitions.js';
const productId = '507f1f77bcf86cd799439012';
test('reports expose relevant filters, preserve full-export queries and remain usable on mobile', async ({ page }, testInfo) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const queries = [], exports = [];
  await page.route('**/api/admin/reports/**', route => {
    const url = new URL(route.request().url()), q = Object.fromEntries(url.searchParams);
    if (url.pathname.endsWith('/options')) return route.fulfill({ json: { success: true, data: { categories: [{ _id: productId, name: 'Camera category' }], brands: [], admins: [], products: [{ _id: productId, name: 'Camera', sku: 'CAM-1' }] } } });
    if (url.pathname.endsWith('/export')) { exports.push(q); return route.fulfill({ body: Buffer.from(q.format === 'pdf' ? '%PDF-1.4 fixture' : 'PK fixture'), contentType: 'application/octet-stream' }); }
    queries.push(q);
    return route.fulfill({ json: { success: true, data: { type: q.type, rows: [{ _id: productId, number: 'B2B-000001', createdAt: '2026-11-29T00:15:00+05:30', name: 'Camera', amount: 118, channel: 'B2B', quantity: 3 }], total: 51, pages: 3, summary: { count: 51, amount: 6018, netSales: 6018 }, columns: REPORT_DEFINITIONS[q.type].columns } } });
  });
  await page.goto('/admin/reports');
  await expect(page.getByRole('heading', { name: 'Analytics & reports', exact: true })).toBeVisible();
  await page.getByLabel('Bill type', { exact: true }).selectOption('b2b');
  await page.getByLabel('From date (IST)', { exact: true }).fill('2026-11-29');
  await page.getByLabel('To date (IST)', { exact: true }).fill('2026-11-29');
  await page.getByLabel('Time from (IST)', { exact: true }).fill('23:00');
  await page.getByLabel('Time to (IST)', { exact: true }).fill('01:00');
  await expect.poll(() => queries.at(-1)?.endTime).toBe('01:00');
  await page.getByRole('button', { name: 'Next Page', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.page).toBe('2');
  for (const [format, label] of [['pdf', 'PDF'], ['xlsx', 'Excel']]) {
    const downloaded = page.waitForEvent('download'); await page.getByRole('button', { name: `Export ${label}`, exact: true }).click();
    expect((await downloaded).suggestedFilename()).toBe(`vinexus-sales-report.${format}`);
    expect(exports.at(-1)).toMatchObject({ type: 'sales', billType: 'b2b', from: '2026-11-29', to: '2026-11-29', startTime: '23:00', endTime: '01:00', format });
  }
  for (const type of Object.keys(REPORT_DEFINITIONS)) {
    await page.getByLabel('Report type', { exact: true }).selectOption(type);
    await expect.poll(() => ({ type: queries.at(-1)?.type, billType: queries.at(-1)?.billType })).toEqual({ type, billType: undefined });
    expect(queries.at(-1)?.billType).toBeUndefined();
  }
  await page.getByLabel('Report type', { exact: true }).selectOption('products');
  await expect(page.getByLabel('Stock', { exact: true })).toBeVisible(); await expect(page.getByLabel('Bill type', { exact: true })).toHaveCount(0);
  await page.getByLabel('Stock', { exact: true }).selectOption('out-of-stock');
  await page.getByLabel('Category', { exact: true }).selectOption(productId);
  await expect.poll(() => queries.at(-1)?.categoryId).toBe(productId);
  await page.screenshot({ path: testInfo.outputPath('reports-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath('reports-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.getByLabel('Stock', { exact: true })).toHaveValue('');
  await page.getByLabel('From date (IST)', { exact: true }).fill('2026-12-01');
  await page.getByLabel('To date (IST)', { exact: true }).fill('2026-11-01');
  await expect(page.getByRole('alert')).toContainText('From date'); await expect(page.getByRole('button', { name: 'Export PDF', exact: true })).toBeDisabled();
});
test('sale register passes B2B and B2C filters to listing and both exports', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin'); const queries = [], exports = [];
  await page.route('**/api/admin/pos/sales**', route => {
    const url = new URL(route.request().url()), q = Object.fromEntries(url.searchParams);
    if (url.pathname.includes('/export')) { exports.push(q); return route.fulfill({ body: 'fixture', contentType: 'application/octet-stream' }); }
    queries.push(q); return route.fulfill({ json: { success: true, data: { sales: [], total: 0, pages: 0, summary: {} } } });
  });
  await page.goto('/admin/pos?tab=sales');
  for (const billType of ['b2b', 'b2c']) {
    await page.getByLabel('Bill type', { exact: true }).selectOption(billType);
    await expect.poll(() => queries.at(-1)?.billType).toBe(billType);
    for (const label of ['Export Excel', 'Export PDF']) { const downloaded = page.waitForEvent('download'); await page.getByRole('button', { name: label, exact: true }).click(); await downloaded; expect(exports.at(-1).billType).toBe(billType); }
  }
});
