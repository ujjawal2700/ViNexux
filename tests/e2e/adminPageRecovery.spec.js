import {test, expect} from '@playwright/test';
import {mockApi, seedBrowserSession} from './mockApi.js';

// Exercise lazy route transitions and the common dropdown, not only empty pages.
for (const theme of ['light', 'dark']) test(`admin catalog and sales routes render and dropdowns work in ${theme}`, async ({page}) => {
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error' && /Invalid hook|Page rendering failed|Application route failed/.test(message.text())) errors.push(message.text());});
  await mockApi(page); await seedBrowserSession(page,'admin');
  await page.emulateMedia({colorScheme:theme});
  await page.addInitScript(value=>localStorage.setItem('vinexus-color-mode',value),theme);
  await page.route('**/api/admin/brands**',route=>route.fulfill({json:{success:true,data:{brands:[{_id:'507f1f77bcf86cd799439022',name:'Recovery Brand',slug:'recovery-brand',isActive:true,sortOrder:0}]}}}));
  await page.goto('/admin/dashboard');
  for (const [link,heading] of [['Product Catalog','Product Catalog Management'],['Brand Management','Brand Management'],['Orders','Orders'],['Enquiry','Enquiry'],['Order on WhatsApp','Order on WhatsApp']]) {
    await page.getByRole('navigation',{name:'Admin sections'}).getByRole('link',{name:link,exact:true}).click();
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(page.getByText('This page ran into a problem',{exact:true})).toHaveCount(0);
    const dropdown=page.locator('main button[aria-haspopup="menu"]').first();
    await dropdown.click(); await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape'); await expect(page.getByRole('menu')).toHaveCount(0);
    await page.reload(); await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
  }
  await page.getByRole('navigation',{name:'Admin sections'}).getByRole('link',{name:'Category Management',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Category Hierarchy Viewer'})).toBeVisible();
  await expect(page.locator('.admin-category-hierarchy')).toBeVisible();
  const header=page.getByRole('heading',{name:'Header Category',exact:true});
  await expect(header).toBeVisible();
  const background=await header.evaluate(node=>getComputedStyle(node.closest('.bg-muted')).backgroundColor);
  expect(background).not.toBe('rgb(255, 255, 255)');
  await expect(page.locator('.admin-category-hierarchy [class*="bg-gradient"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
