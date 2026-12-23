import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

test('processing a new enquiry clears its sidebar badge immediately', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const enquiry = { _id: '507f1f77bcf86cd799439011', enquiryNumber: 'ENQ-QUEUE-1', contactName: 'Queue Customer', userType: 'customer', status: 'new', items: [], createdAt: new Date().toISOString() };
  await page.route('**/api/admin/dashboard', route => route.fulfill({ json: { success: true, data: { enquiries: { b2c: { new: enquiry.status === 'new' ? 1 : 0 } } } } }));
  await page.route('**/api/admin/enquiries?*', route => route.fulfill({ json: { success: true, data: { enquiries: [enquiry], pagination: { total: enquiry.status === 'new' ? 1 : 0, page: 1, totalPages: 1 } } } }));
  await page.route(`**/api/admin/enquiries/${enquiry._id}`, async route => {
    enquiry.status = route.request().postDataJSON().status;
    await route.fulfill({ json: { success: true, data: { enquiry } } });
  });
  await page.goto('/admin/enquiries');
  const link = page.getByRole('navigation', { name: 'Admin sections' }).locator('a[href="/admin/enquiries"]');
  await expect(link.getByLabel('1 new enquiries')).toHaveText('1 New');
  await page.getByRole('row').filter({ hasText: 'ENQ-QUEUE-1' }).getByRole('combobox').selectOption('in-progress');
  await expect(link.locator('span[aria-label]')).toHaveCount(0);
});

test('sidebar shows actionable queue counts, refreshes and hides cleared badges', async ({ page }, testInfo) => {
  await page.clock.install(); await mockApi(page); await seedBrowserSession(page, 'admin');
  let counts = { dealers: 3, b2b: 2, b2c: 5 };
  await page.route('**/api/admin/dashboard', route => route.fulfill({ json: { success: true, data: {
    dealers: { pending: counts.dealers }, enquiries: { b2b: { total: 20, new: counts.b2b }, b2c: { total: 30, new: counts.b2c } },
  } } }));
  await page.route('**/api/admin/dealers?*', route => route.fulfill({ json: { success: true, data: { dealers: [], pagination: { total: counts.dealers } } } }));
  await page.route('**/api/admin/orders?*', route => route.fulfill({ json: { success: true, data: { enquiries: [], pagination: { total: counts.b2b } } } }));
  await page.route('**/api/admin/enquiries?*', route => route.fulfill({ json: { success: true, data: { enquiries: [], pagination: { total: new URL(route.request().url()).searchParams.get('source') === 'whatsapp' ? 0 : counts.b2c } } } }));
  await page.goto('/admin/dashboard');
  const nav = page.getByRole('navigation', { name: 'Admin sections' });
  const dealers = nav.locator('a[href="/admin/dealers"]');
  const b2b = nav.locator('a[href="/admin/orders"]');
  const b2c = nav.locator('a[href="/admin/enquiries"]');
  await expect(dealers.getByLabel('3 pending dealer verifications')).toHaveText('3');
  await expect(b2b.getByLabel('2 new orders')).toHaveText('2 New');
  await expect(b2c.getByLabel('5 new enquiries')).toHaveText('5 New');
  await expect(dealers.getByLabel('3 pending dealer verifications')).toHaveClass(/bg-primary.*text-primary-foreground/);
  await page.locator('aside').screenshot({ path: testInfo.outputPath('sidebar-queue-badges.png') });
  counts = { dealers: 0, b2b: 4, b2c: 0 };
  await page.clock.runFor(60000);
  await expect(b2b.getByLabel('4 new orders')).toHaveText('4 New');
  await expect(dealers.locator('span[aria-label]')).toHaveCount(0);
  await expect(b2c.locator('span[aria-label]')).toHaveCount(0);
  counts.b2c = 125;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(b2c.getByLabel('125 new enquiries')).toHaveText('125 New');
});

test('employee badges use only permitted queues without requiring dashboard access', async ({ page }) => {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const employee = { id: '507f1f77bcf86cd799439022', role: 'admin', isEmployee: true, accessRoleActive: true,
    fullName: 'Enquiry reviewer', permissions: { 'enquiries-customers': { read: true, write: false } } };
  await page.route('**/api/auth/refresh-token', route => route.fulfill({ json: { success: true, data: { accessToken: 'employee-token', user: employee } } }));
  await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: employee } } }));
  const requests = [];
  await page.route('**/api/admin/enquiries?*', route => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(Object.fromEntries(params));
    return route.fulfill({ json: { success: true, data: { enquiries: [], pagination: { total: 8, page: 1, totalPages: 1 } } } });
  });
  await page.goto('/admin/enquiries');
  const nav = page.getByRole('navigation', { name: 'Admin sections' });
  await expect(nav.locator('a[href="/admin/enquiries"]').getByLabel('8 new enquiries')).toHaveText('8 New');
  await expect(nav.locator('a[href="/admin/orders"]')).toHaveCount(1);
  await expect(nav.locator('a[href="/admin/dealers"]')).toHaveCount(0);
  expect(requests.some(params => params.status === 'new' && params.limit === '1')).toBe(true);
});

test('sidebar sections are separate titled cards that collapse and keep links readable',async({page},testInfo)=>{
  await page.setViewportSize({width:1280,height:1500});await mockApi(page);await seedBrowserSession(page,'admin');await page.goto('/admin/products');
  const nav=page.getByRole('navigation',{name:'Admin sections'}),cards=nav.locator('.admin-sidebar-section');await expect(cards.nth(5)).toBeVisible();
  const colors=await cards.evaluateAll(items=>items.map(item=>getComputedStyle(item.querySelector('.admin-sidebar-group-icon')).backgroundColor));expect(new Set(colors).size).toBe(colors.length);
  const boxes=await cards.evaluateAll(items=>items.map(item=>{const box=item.getBoundingClientRect();return[box.top,box.bottom];}));for(let i=1;i<boxes.length;i++)expect(boxes[i][0]-boxes[i-1][1]).toBeGreaterThanOrEqual(8);
  expect(await nav.locator('.admin-sidebar-label').evaluateAll(items=>items.filter(item=>item.scrollWidth>item.clientWidth+1).map(item=>item.textContent))).toEqual([]);
  await page.locator('.admin-sidebar').screenshot({path:testInfo.outputPath('sidebar-light.png')});
  for(const name of ['Overview','Catalog & Inventory','Sales & Enquiries','People & Access']){const heading=nav.getByRole('button',{name,exact:true});await heading.click();await expect(heading).toHaveAttribute('aria-expanded','false');}
  await expect(nav.getByRole('link',{name:'Orders',exact:true})).toHaveCount(0);await page.locator('.admin-sidebar').screenshot({path:testInfo.outputPath('sidebar-closed.png')});
  await page.locator('header').getByRole('switch').first().click();await page.waitForTimeout(500);await page.locator('.admin-sidebar').screenshot({path:testInfo.outputPath('sidebar-dark.png')});
});
