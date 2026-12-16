import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';

const products=Array.from({length:10},(_,i)=>({_id:String(i+1).padStart(24,'0'),name:`Outdoor Camera ${i+1}`,modelNumber:'CAM-123',model:'Outdoor',warranty:'Two years',standardPrice:2500,stockQuantity:20,isActive:true,images:[],specifications:[{key:'Resolution',value:'4 megapixels'},{key:'Key Features',value:'Clear night vision\nWeather resistant housing'}]}));
async function setup(page){
 await mockApi(page);await seedBrowserSession(page,'storefront');
 const categories=[{_id:'507f1f77bcf86cd799439099',name:'Security',slug:'security',parentId:null}];
 await page.route('**/api/categories**',route=>route.fulfill({json:{success:true,data:{categories,categoryTree:categories}}}));
 await page.route('**/api/products?*',route=>route.fulfill({json:{success:true,data:{products,pagination:{total:10,totalPages:1}}}}));
 await page.route(`**/api/products/${products[0]._id}`,route=>route.fulfill({json:{success:true,data:products[0]}}));
}
for(const width of [390,1440,1920,2560])test(`full-width product rows and readable storefront at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});await setup(page);await page.goto('/');
 for(const name of ['Trending products','New arrival products']){
  const section=page.getByRole('region',{name,exact:true}),track=section.locator('.trending-track');
  await expect(track).toBeVisible();
  const box=await track.boundingBox();expect(box.x).toBeCloseTo(0,0);expect(box.width).toBeCloseTo(width,0);
  const card=section.locator('.trending-group').first().locator(name==='Trending products'?'.trending-card':'.product-carousel-item').first();
  const expectedColumns=width>=1800?7:width>=1024?6:2;
  const gap=await track.evaluate(el=>parseFloat(getComputedStyle(el).getPropertyValue('--trending-gap')));
  expect((await card.boundingBox()).width).toBeCloseTo((width-(expectedColumns-1)*gap)/expectedColumns,0);
 }
 const search=page.locator('input[aria-label="Search products"]:visible').first();await expect(search).toHaveCSS('font-size','16px');
 if(width>=1024){await expect(page.locator('.storefront-action').first()).toHaveCSS('font-size','14px');await expect(page.locator('.storefront-category-link').first()).toHaveCSS('font-size','15px');}
 await page.screenshot({path:`/tmp/vinexus-storefront-sizing-${width}.png`,fullPage:false});
 await page.goto(`/products/${products[0]._id}`);
 const details=page.getByRole('table',{name:'Product details',exact:true}),specs=page.getByRole('table',{name:'Product specifications',exact:true});
 await expect(details).toContainText('CAM-123');await expect(specs).toContainText('Clear night vision');
 const expectedSize=width>=1024?'17px':'16px';
 await expect(details.getByRole('cell').first()).toHaveCSS('font-size',expectedSize);
 await expect(specs.getByRole('cell').first()).toHaveCSS('font-size',expectedSize);
 await expect(specs.getByRole('cell').filter({hasText:'Clear night vision'})).toHaveCSS('font-size',expectedSize);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await details.scrollIntoViewIfNeeded();await page.screenshot({path:`/tmp/vinexus-product-sizing-${width}.png`});
});

test('temporary snowfall follows routes, allows clicks and respects reduced motion',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'no-preference'});await setup(page);await page.goto('/');
 const overlay=page.locator('[data-temporary-snowfall]');
 await expect(overlay.locator('canvas')).toHaveCount(1);await expect(overlay).toHaveAttribute('aria-hidden','true');await expect(overlay).toHaveCSS('pointer-events','none');
 await page.locator('.storefront-action').filter({hasText:'Offers'}).click();await expect(page).toHaveURL('/offers');await expect(overlay.locator('canvas')).toHaveCount(1);
 await page.goto('/login');await expect(overlay.locator('canvas')).toHaveCount(1);
 await page.goto('/admin/login');await expect(page.getByLabel('Administrator Email / Phone')).toBeVisible();await expect(overlay).toHaveCount(0);
 await seedBrowserSession(page,'admin');await page.goto('/admin');await expect(page).toHaveURL(/\/admin(?:\/dashboard)?$/);await expect(overlay).toHaveCount(0);
 await page.goto('/products');await expect(page.locator('.storefront-header')).toBeVisible();await expect(overlay.locator('canvas')).toHaveCount(1);
 await page.emulateMedia({reducedMotion:'reduce'});await expect(overlay).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'no-preference'});await expect(overlay.locator('canvas')).toHaveCount(1);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
