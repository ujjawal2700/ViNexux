import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
const id='507f1f77bcf86cd799439011';
for(const width of [320,390,1024,1440,1920])for(const name of ['UJJAWAL','A very long customer name that must stay aligned'])test(`welcome row stays aligned at ${width}px for ${name}`,async({page})=>{
 await page.setViewportSize({width,height:900});await mockApi(page);await seedBrowserSession(page,'account');
 const user={_id:id,fullName:name,email:'buyer@example.test',phone:'9876543210',role:'customer'};
 await page.route('**/api/auth/me',route=>route.fulfill({json:{success:true,data:{user}}}));
 await page.route('**/api/auth/refresh-token',route=>route.fulfill({json:{success:true,data:{user,accessToken:'e2e-access',refreshToken:'customer-refresh'}}}));
 await page.route('**/api/content/website-settings',route=>route.fulfill({json:{success:true,data:{settings:{topLine:{enabled:true,text:'New cameras available',animation:'static',effect:'none'}}}}}));
 await page.goto('/products');const row=page.locator('.storefront-welcome');await expect(row.locator('strong')).toHaveText(name);
 const boxes=await Promise.all([row.locator('.storefront-welcome-greeting'),row.locator('strong'),row.getByRole('button',{name:'Logout',exact:true})].map(locator=>locator.boundingBox()));
 const centers=boxes.map(box=>box.y+box.height/2);expect(Math.max(...centers)-Math.min(...centers)).toBeLessThan(1);
 await expect.poll(()=>row.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 if(name==='UJJAWAL'&&[390,1440].includes(width))await page.locator('header').first().screenshot({path:`/tmp/vinexus-welcome-aligned-${width}.png`});
});
for(const width of [320,390,768,1024,1280,1440])test(`larger cart typography stays compact at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await mockApi(page);await seedBrowserSession(page,'account');
 const product={_id:id,name:'Trueview 3MP 4G DOME CAMERA (T18185SF) with a long product name',standardPrice:8617,stockQuantity:20,purchaseLimit:2,isActive:true,images:[]};
 await page.route('**/api/cart',route=>route.fulfill({json:{success:true,data:{cart:{items:[{productId:product,quantity:2,priceSnapshot:8617}]}}}}));
 await page.goto('/cart');const row=page.locator('[data-cart-item]').first();await expect(row).toBeVisible();
 await expect(row.locator('.cart-row-name>a').first()).toHaveCSS('font-size',width<768?'14px':'15px');
 await expect(row.locator('.cart-row-quantity-input')).toHaveCSS('font-size','16px');
 await expect.poll(async()=>(await row.boundingBox()).height).toBeLessThan(width<768?150:100);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 if([390,1440].includes(width))await page.screenshot({path:`/tmp/vinexus-cart-larger-type-${width}.png`,fullPage:false});
});
