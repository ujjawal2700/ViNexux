import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id='507f1f77bcf86cd799439011';
const user={_id:id,fullName:'Account Buyer',email:'a-long-customer-email-for-mobile@example.test',phone:'9876543210',role:'customer',accountStatus:'active'};
async function setup(page){
 await mockApi(page);await seedBrowserSession(page,'account');
 await page.route('**/api/auth/me',route=>route.fulfill({json:{success:true,data:{user}}}));
 await page.route('**/api/auth/refresh-token',route=>route.fulfill({json:{success:true,data:{user,accessToken:'readable-account',refreshToken:'customer-refresh'}}}));
 await page.route('**/api/pos/my-balance',route=>route.fulfill({json:{success:true,data:{closingBalance:1250,outstanding:1250,overdue:250,creditBalance:0}}}));
}
for(const width of [320,390,768,1440])test(`readable centered welcome and mobile account controls at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});await setup(page);await page.goto('/account/profile');
 const status=page.locator('.storefront-header .top-line-announcement__status');
 await expect(status).toHaveCSS('text-align','center');await expect(status).toHaveCSS('font-size','15px');
 await expect(page.getByRole('heading',{name:'My Profile',exact:true})).toBeVisible();
 if(width<768){
   const menu=page.getByRole('button',{name:'Account menu',exact:true});await expect(menu).toHaveAttribute('aria-expanded','false');
   await expect(page.getByRole('navigation',{name:'Account sidebar'})).toBeHidden();
   const heading=await page.getByRole('heading',{name:'My Profile',exact:true}).boundingBox();expect(heading.y).toBeLessThan(400);
   const summary=page.getByRole('region',{name:'Account balance summary'});await expect(summary).toContainText('₹1,250.00');
   await expect(summary.locator('dl')).toHaveCSS('grid-template-columns',/\d+.* \d+/);
   await expect(page.getByText(user.email,{exact:true})).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
   await menu.click();const navigation=page.getByRole('navigation',{name:'Account sidebar'});await expect(navigation).toBeVisible();
   await navigation.getByRole('link',{name:'My Quotations',exact:true}).click();await expect(page).toHaveURL('/account/quotations');
   await expect(page.getByRole('button',{name:'Account menu',exact:true})).toHaveAttribute('aria-expanded','false');
   await page.goto('/account/profile');await expect(page.getByRole('region',{name:'Account balance summary'})).toContainText('₹1,250.00');await expect(page.getByText(user.email,{exact:true})).toBeVisible();await page.screenshot({path:`/tmp/vinexus-profile-${width}.png`,fullPage:false});
 } else {
   await expect(page.getByRole('navigation',{name:'Account sidebar'})).toBeVisible();
   if(width>=1024){const support=page.locator('.storefront-support');await expect(support).toHaveCSS('font-size','15px');await expect(support.locator('a>svg').first()).toHaveCSS('width','20px');}
 }
});
