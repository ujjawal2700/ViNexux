import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
import {mockPopulatedAdmin} from './adminDarkFixture.js';
import {frontendRouteCases} from '../helpers/frontendRouteInventory.js';
const WIDTHS=[320,360,390,430,600,768,820,1024,1180,1280,1440];
async function admin(page){await mockApi(page);await mockPopulatedAdmin(page);await seedBrowserSession(page,'admin');}
// Header controls must not touch each other, and nothing may stick out of the page.
const problems=()=>{
 const issues=[],visible=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.visibility!=='hidden'&&r.width>1&&r.height>1;};
 const main=document.querySelector('.admin-panel main');
 if(document.documentElement.scrollWidth>innerWidth)issues.push(`page is ${document.documentElement.scrollWidth}px wide`);
 if(main.scrollWidth>main.clientWidth+1)issues.push(`content is ${main.scrollWidth}px in ${main.clientWidth}px`);
 const items=[...document.querySelectorAll('.admin-header :is(button,a,img)')].filter(visible).filter(e=>!e.parentElement.closest('button,a'));
 const label=e=>e.getAttribute('aria-label')||e.alt||e.textContent.trim();
 items.forEach((a,i)=>{const p=a.getBoundingClientRect();
  if(p.left<0||p.right>innerWidth+.5)issues.push(`${label(a)} is off screen`);
  for(const b of items.slice(i+1)){const q=b.getBoundingClientRect();if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>1&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>1)issues.push(`${label(a)} overlaps ${label(b)}`);}
 });
 return issues;
};
const routes=[...new Set(frontendRouteCases().filter(route=>route.section==='admin').map(route=>route.path))];
for(const path of routes)test(`admin fits phones, tablets and laptops on ${path}`,async({page})=>{
 await admin(page);await page.setViewportSize({width:WIDTHS[0],height:800});await page.goto(path);await page.locator('.admin-panel main').first().waitFor();await page.waitForLoadState('networkidle');
 for(const width of WIDTHS){await page.setViewportSize({width,height:800});await expect.poll(()=>page.evaluate(problems),{message:`${width}px`}).toEqual([]);}
});
for(const width of [320,390])test(`phone header keeps extra controls in one menu at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:740});await admin(page);await page.goto('/admin/dashboard');
 const header=page.locator('.admin-header'),more=header.getByRole('button',{name:'More admin controls'});
 await expect(header.getByRole('button',{name:'Lock admin panel (F1)'})).toBeVisible();await expect(header.getByRole('button',{name:/alert sound/})).toBeVisible();
 await expect(header.getByRole('switch',{name:'Dark mode'})).toBeHidden();
 await more.click();await expect(more).toHaveAttribute('aria-expanded','true');
 for(const control of [header.getByRole('switch',{name:'Dark mode'}),header.getByRole('button',{name:'Arrange sidebar'}),header.getByRole('button',{name:'Refresh entire panel'}),header.getByRole('link',{name:/Super admin/})])await expect(control).toBeInViewport({ratio:1});
 await page.screenshot({path:info.outputPath(`menu-${width}.png`)});
 await page.keyboard.press('Escape');await expect(more).toHaveAttribute('aria-expanded','false');
 await more.click();await page.locator('.admin-panel main').click({position:{x:10,y:500}});await expect(more).toHaveAttribute('aria-expanded','false');
});
for(const width of [390,820])test(`sidebar is a drawer at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:800});await admin(page);await page.goto('/admin/dashboard');
 const sidebar=page.locator('aside[aria-label="Admin sidebar"]'),orders=sidebar.getByRole('link',{name:'Orders',exact:true});
 await expect(orders).toBeHidden();await page.getByRole('button',{name:'Open sidebar'}).click();await expect(orders).toBeInViewport();
 await page.waitForTimeout(350);await page.screenshot({path:info.outputPath(`drawer-${width}.png`)});
 await page.keyboard.press('Escape');await expect(orders).toBeHidden();
 await page.getByRole('button',{name:'Open sidebar'}).click();await orders.click();await expect(page).toHaveURL('/admin/orders');await expect(orders).toBeHidden();
});
test('order rows become labelled cards on phones and a table on laptops',async({page})=>{
 await page.setViewportSize({width:390,height:800});await admin(page);await page.goto('/admin/orders');
 const cell=page.locator('td[data-label="Workflow Status"]').first();await expect(cell).toBeVisible();
 await expect(page.locator('.admin-table-cards thead').first()).toBeHidden();
 expect(await cell.evaluate(e=>getComputedStyle(e,'::before').content)).toBe('"Workflow Status"');
 await cell.locator('select').scrollIntoViewIfNeeded();await expect(cell.locator('select')).toBeInViewport({ratio:1});
 await page.setViewportSize({width:1280,height:800});await expect(page.locator('.admin-table-cards thead').first()).toBeVisible();
});
test('a wide logo never covers the phone header buttons',async({page},info)=>{
 await admin(page);
 await page.route('**/wide-logo.svg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="200"><rect width="900" height="200" fill="#800020"/></svg>'}));
 await page.route('**/api/content/website-settings',route=>route.fulfill({json:{success:true,data:{settings:{logo:{url:'/wide-logo.svg'}}}}}));
 await page.setViewportSize({width:320,height:740});await page.goto('/admin/dashboard');
 await expect(page.locator('.admin-header img')).toHaveAttribute('src',/wide-logo/);
 for(const width of WIDTHS){await page.setViewportSize({width,height:740});await expect.poll(()=>page.evaluate(problems),{message:`${width}px`}).toEqual([]);if(width<=360)await page.screenshot({path:info.outputPath(`logo-${width}.png`)});}
});
test('couriers and campaigns show as cards on phones',async({page},info)=>{
 await admin(page);const id='507f1f77bcf86cd799439011';
 await page.route('**/api/admin/shipping',route=>route.fulfill({json:{success:true,data:{partners:[{_id:id,name:'Blue Dart Express',isActive:true,statePrices:[],trackingTemplate:'https://courier.example/track?awb={trackingId}'}]}}}));
 await page.route(url=>url.pathname==='/api/admin/campaigns',route=>route.fulfill({json:{success:true,data:{campaigns:[{_id:id,name:'Festive cameras',channel:'email',status:'draft',createdAt:new Date().toISOString()}],pages:1}}}));
 await page.setViewportSize({width:360,height:800});
 for(const [path,text] of [['/admin/shipping','Blue Dart Express'],['/admin/campaigns','Festive cameras']]){
  await page.goto(path);const table=page.locator('.admin-table-cards').filter({hasText:text}).first();await expect(table.locator('td[data-label]').first()).toBeVisible();
  expect(await table.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);await table.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath(`${path.split('/').at(-1)}.png`)});
 }
});
