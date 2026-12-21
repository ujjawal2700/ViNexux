import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
const painted=canvas=>canvas.evaluate(element=>{
 const {width,height}=element;
 const pixels=element.getContext('2d').getImageData(0,0,width,height).data;
 let visible=0,ice=0;
 for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]>=96){visible++;if(pixels[i]>200 && pixels[i+1]>200)ice++;}}
 return {visible,ice};
});
for(const width of [390,1440])test(`snow is painted in both appearances without restarting the canvas at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.emulateMedia({colorScheme:'light',reducedMotion:'no-preference'});await mockApi(page);await seedBrowserSession(page,'storefront');await page.goto('/products');
 const overlay=page.locator('[data-storefront-snowfall]'),canvas=overlay.locator('canvas');
 await expect(canvas).toHaveCount(1);await expect.poll(async()=>(await painted(canvas)).visible).toBeGreaterThan(10);
 expect((await painted(canvas)).ice).toBe(0);await canvas.evaluate(el=>el.dataset.continuousSnow='yes');
 const toggle=page.getByRole('switch',{name:'Dark mode'}).filter({visible:true});await expect(toggle).toBeVisible();
 await page.screenshot({path:`/tmp/vinexus-snow-light-${width}.png`});await toggle.click();await expect(page.locator('html')).toHaveClass(/dark/);
 await expect(canvas).toHaveAttribute('data-continuous-snow','yes');await expect.poll(async()=>(await painted(canvas)).ice).toBeGreaterThan(10);
 await expect(overlay).toHaveCSS('pointer-events','none');await expect(overlay).toHaveCSS('z-index','60');
 await page.screenshot({path:`/tmp/vinexus-snow-dark-${width}.png`});await toggle.click();await expect.poll(async()=>(await painted(canvas)).ice).toBe(0);await expect.poll(async()=>(await painted(canvas)).visible).toBeGreaterThan(10);
 await page.goto('/admin/login');await expect(overlay).toHaveCount(0);await expect(page.getByRole('switch',{name:'Dark mode'})).toHaveCount(0);
});
