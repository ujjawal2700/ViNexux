import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
import {presetConfig} from '../../shared/seasonalThemes.js';
const toggle=page=>page.getByRole('switch',{name:'Dark mode',exact:true}).filter({visible:true}).first();
async function setup(page){await mockApi(page);await seedBrowserSession(page,'storefront');await page.emulateMedia({colorScheme:'light'});}
for(const width of [320,390,1440])test(`storefront appearance is accessible and persists at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await setup(page);
 await page.route('**/api/content/theme',route=>route.fulfill({json:{success:true,data:{theme:{id:'festival',config:presetConfig('diwali')}}}}));
 await page.goto('/products');await expect(toggle(page)).toBeVisible();await expect(toggle(page)).toHaveAttribute('aria-checked','false');
 await expect(page.locator('.theme-announcement,.theme-decoration,[data-temporary-snowfall]')).toHaveCount(0);
 await toggle(page).click();await expect(page.locator('html')).toHaveClass(/dark/);await expect(toggle(page)).toHaveAttribute('aria-checked','true');
 await expect(page.locator('.storefront-header')).toHaveCSS('background-color','rgb(28, 34, 48)');await expect(page.locator('.storefront-theme').first()).toHaveCSS('color','rgb(238, 241, 247)');
 await page.reload();await expect(toggle(page)).toHaveAttribute('aria-checked','true');
 await page.goto('/login');await expect(page.locator('.auth-frame')).toHaveCSS('background-color','rgb(28, 34, 48)');await expect(page.locator('.auth-fields input').first()).toHaveCSS('color','rgb(238, 241, 247)');
 await page.screenshot({path:`/tmp/vinexus-dark-login-${width}.png`});
 await toggle(page).click();await expect(page.locator('html')).not.toHaveClass(/dark/);await expect(page.locator('.auth-frame')).toHaveCSS('background-color','rgb(255, 255, 255)');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('admin and storefront share the explicit appearance choice',async({page})=>{
 await setup(page);await seedBrowserSession(page,'admin');await page.goto('/products');await toggle(page).click();
 await seedBrowserSession(page,'admin');await page.goto('/admin/dashboard');await expect(toggle(page)).toHaveAttribute('aria-checked','true');
 await expect(page.locator('.admin-panel')).toHaveCSS('background-color','rgb(18, 23, 34)');await expect(page.getByRole('complementary',{name:'Admin sidebar'})).toHaveCSS('background-color','rgb(28, 34, 48)');
 await page.screenshot({path:'/tmp/vinexus-dark-admin.png'});await toggle(page).focus();await page.keyboard.press('Space');await expect(page.locator('html')).not.toHaveClass(/dark/);
 await page.goto('/offers');await expect(toggle(page)).toHaveAttribute('aria-checked','false');
});
test('system preference applies until overridden and reduced motion skips animation',async({page})=>{
 await mockApi(page);await seedBrowserSession(page,'admin');await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});await page.goto('/products');await expect(toggle(page)).toHaveAttribute('aria-checked','true');
 await expect(toggle(page).locator('.appearance-orb')).toHaveCSS('transition-duration','0s');
 expect(await page.evaluate(()=>localStorage.getItem('vinexus-color-mode'))).toBeNull();
 await page.emulateMedia({colorScheme:'light'});await expect(toggle(page)).toHaveAttribute('aria-checked','false');
 await page.emulateMedia({colorScheme:'dark'});await expect(toggle(page)).toHaveAttribute('aria-checked','true');
 expect(await page.evaluate(()=>localStorage.getItem('vinexus-color-mode'))).toBeNull();
 await toggle(page).click();await page.emulateMedia({colorScheme:'light'});await page.emulateMedia({colorScheme:'dark'});await expect(toggle(page)).toHaveAttribute('aria-checked','false');await page.reload();await expect(toggle(page)).toHaveAttribute('aria-checked','false');
});
test('storefront customers can switch appearance while logged-out admin sign-in has no toggle',async({page})=>{
 await mockApi(page);await seedBrowserSession(page,'account');await page.emulateMedia({colorScheme:'dark'});
 await page.goto('/products');await expect(toggle(page)).toBeVisible();await toggle(page).click();await expect(page.locator('html')).not.toHaveClass(/dark/);await toggle(page).click();
 await page.goto('/admin/login');await expect(page.getByRole('switch',{name:'Dark mode'})).toHaveCount(0);
 await expect(page.locator('.auth-scene')).toHaveCSS('background-color','rgb(18, 23, 34)');await expect(page.getByLabel('Administrator Password',{exact:true})).toHaveCSS('color','rgb(238, 241, 247)');
});
for(const width of [390,1440])test(`dark offers, cart and checkout keep readable surfaces at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:950});await setup(page);await seedBrowserSession(page,'account');
 const id='507f1f77bcf86cd799439011',product={_id:id,name:'Outdoor Camera',standardPrice:1500,stockQuantity:20,isActive:true,images:[]};
 await page.route('**/api/cart',route=>route.fulfill({json:{success:true,data:{cart:{items:[{productId:product,quantity:2,priceSnapshot:1500}]}}}}));
 await page.route('**/api/addresses',route=>route.fulfill({json:{success:true,data:{addresses:[{_id:id,label:'Office',isDefault:true,line1:'21 Main Road',city:'Kota',state:'Rajasthan',pincode:'324002'}]}}}));
 await page.goto('/offers');await toggle(page).click();await expect(page.getByRole('heading',{name:'Scheme & Offers',exact:true})).toHaveCSS('color','rgb(238, 241, 247)');
 await page.goto('/cart');await expect(page.locator('[data-cart-item]').first()).toHaveCSS('background-color','rgb(28, 34, 48)');
 await page.getByRole('button',{name:'Continue to checkout',exact:true}).first().click();await expect(page).toHaveURL('/account/checkout-enquiry');
 const action=page.getByRole('region',{name:'Order actions'});await expect(action).toHaveCSS('background-color','rgb(28, 34, 48)');await expect(page.getByRole('button',{name:'Place order',exact:true})).toHaveCSS('color','rgb(39, 18, 27)');
 await page.getByRole('radio',{name:/By Courier Only/}).check();await page.getByRole('radio',{name:/Bank Transfer/}).check();await expect(page.locator('.checkout-choice.is-selected')).toHaveCount(2);
 await page.screenshot({path:`/tmp/vinexus-dark-checkout-${width}.png`,fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
