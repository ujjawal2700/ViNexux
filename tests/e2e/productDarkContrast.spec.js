import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
const id='507f1f77bcf86cd799439011';
const product={_id:id,name:'Trueview Wi-Fi Camera',sku:'CAM-1',modelNumber:'TV-101',model:'Dome',standardPrice:1500,stockQuantity:20,isActive:true,brandId:{_id:'507f1f77bcf86cd799439022',name:'Trueview',slug:'trueview'},images:[],specifications:[{key:'HSN Code',value:'85258900'},{key:'Connectivity',value:'Wi-Fi and NVR'},{key:'Resolution',value:'3 MP'},{key:'Storage',value:'Micro SD'},{key:'Key Features',value:'Night vision\nTwo-way audio'}]};
for(const width of [390,1440])test(`product specification rows stay dark and readable at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:950});await page.emulateMedia({colorScheme:'dark'});await mockApi(page);await seedBrowserSession(page,'storefront');
 await page.route(`**/api/products/${id}`,route=>route.fulfill({json:{success:true,data:{product}}}));await page.goto(`/products/${id}`);
 const specs=page.getByRole('table',{name:'Product specifications',exact:true});await expect(specs).toContainText('Wi-Fi and NVR');
 const rows=specs.getByRole('row');expect(await rows.count()).toBeGreaterThan(4);
 for(const row of await rows.all()){
  const background=await row.evaluate(el=>(()=>{const color=getComputedStyle(el).backgroundColor;const values=color.match(/[\d.]+/g).slice(0,3).map(Number);return color.startsWith('color(srgb')?values.map(value=>value*255):values;})());expect(Math.max(...background)).toBeLessThan(70);
  await expect(row.getByRole('cell').last()).toHaveCSS('color','rgb(238, 241, 247)');await expect(row.getByRole('cell').first()).toHaveCSS('color','rgb(176, 186, 203)');
 }
 await expect(rows.first()).toContainText('Brand');await specs.scrollIntoViewIfNeeded();await page.screenshot({path:`/tmp/vinexus-dark-specifications-${width}.png`});
 await expect(page.getByRole('switch',{name:'Dark mode'}).filter({visible:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
