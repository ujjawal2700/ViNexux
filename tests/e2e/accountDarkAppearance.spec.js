import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
const id='507f1f77bcf86cd799439011';
const invoice={_id:'507f1f77bcf86cd799439098',invoiceNumber:'VI/26-27/000020',createdAt:'2026-12-01T09:00:00Z',status:'completed',total:7800,balanceDue:6800,items:[{productName:'Camera',quantity:1}]};
async function setup(page){
 await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});await mockApi(page);await seedBrowserSession(page,'account');
 await page.route('**/api/pos/my-balance',route=>route.fulfill({json:{success:true,data:{closingBalance:7800,outstanding:7800,overdue:0,creditBalance:0}}}));
 await page.route('**/api/pos/my-invoices**',route=>route.fulfill({json:{success:true,data:{invoices:[invoice],pages:1,total:1,page:1}}}));
 await page.route(/\/api\/enquiries(?:\?.*)?$/,route=>route.fulfill({json:{success:true,data:{enquiries:[{_id:id,enquiryNumber:'B2C-000008',status:'closed',createdAt:'2026-12-16T09:00:00Z',enquiryType:'out-of-stock',items:[{productId:id,productName:'Camera',quantity:1,priceShown:2700}]}],pagination:{totalPages:1,total:1,limit:10}}}}));
 await page.route('**/api/addresses',route=>route.fulfill({json:{success:true,data:{addresses:[{_id:id,label:'Home',line1:'10 Market Road',city:'Kota',state:'Rajasthan',pincode:'324001',isDefault:true}]}}}));
 await page.route('**/api/communications/preferences',route=>route.fulfill({json:{success:true,data:{preferences:{email:true,push:false}}}}));
}
// Measure text against its composited ancestor backgrounds, including translucent fills.
const contrast=locator=>locator.evaluate(el=>{
 const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
 const rgba=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
 let bg=[255,255,255];const chain=[];for(let node=el;node;node=node.parentElement)chain.push(node);
 for(const node of chain.reverse()){const p=rgba(getComputedStyle(node).backgroundColor);bg=bg.map((v,i)=>p[i]*p[3]/255+v*(1-p[3]/255));}
 const fg=rgba(getComputedStyle(el).color).slice(0,3);
 const lum=rgb=>rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 return (Math.max(lum(bg),lum(fg))+.05)/(Math.min(lum(bg),lum(fg))+.05);
});
const readable=async el=>expect(await contrast(el)).toBeGreaterThanOrEqual(4.5);
for(const width of [390,1440])test(`dark profile cards, active navigation and hover states remain readable at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:1000});await setup(page);await page.goto('/account/profile');
 await expect(page.locator('html')).toHaveClass(/dark/);
 const cards=page.locator('.account-personal-grid>div');await expect(cards).toHaveCount(4);
 for(const card of await cards.all()){await expect(card).toHaveCSS('background-color','rgb(18, 23, 34)');await readable(card.locator('span').last());await card.hover();await readable(card.locator('span').last());}
 await readable(page.getByRole('link',{name:'Edit Profile',exact:true}));
 if(width<768)await page.getByRole('button',{name:'Account menu',exact:true}).click();
 const nav=page.getByRole('navigation',{name:'Account sidebar'}),active=nav.getByRole('link',{name:'My Profile',exact:true});await expect(active).toHaveAttribute('aria-current','page');await readable(active);await active.hover();await readable(active);
 const quotes=nav.getByRole('link',{name:'My Quotations',exact:true});await quotes.hover();await readable(quotes);await expect(quotes).not.toHaveCSS('background-color','rgb(249, 250, 251)');
 await page.screenshot({path:testInfo.outputPath(`profile-dark-${width}.png`),fullPage:true});
 await quotes.click();await expect(page.getByRole('heading',{name:'My Quotations',exact:true})).toBeVisible();
 if(width<768)await page.getByRole('button',{name:'Account menu',exact:true}).click();
 await expect(quotes).toHaveAttribute('aria-current','page');await readable(quotes);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('dark enquiry heading, hovered rows, filters, invoices and forms have readable colors',async({page})=>{
 await setup(page);await page.goto('/account/enquiries');await readable(page.getByRole('heading',{name:'My Enquiries',exact:true}));
 const row=page.locator('.account-area tbody tr').first();await expect(row).toContainText('B2C-000008');await row.hover();await expect(row).not.toHaveCSS('background-color','rgb(248, 250, 252)');await readable(row.locator('td').nth(1));
 const select=page.getByRole('button',{name:'Filter enquiries by status'});await select.click();const selected=page.getByRole('menuitem',{name:'All Statuses',exact:true});await readable(selected);await selected.hover();await readable(selected);await page.keyboard.press('Escape');
 await page.goto('/account/invoices');const download=page.getByRole('button',{name:'Download PDF',exact:true});await readable(download);await download.hover();await readable(download);
 await page.goto('/account/profile/update');await expect(page.getByRole('heading',{name:'Update Profile',exact:true})).toBeVisible();
 const inputs=page.locator('.account-area input:not([type=hidden]):not([type=file])');for(const input of (await inputs.all()).slice(0,3)){await readable(input);await input.focus();await readable(input);}
 await page.goto('/account/notifications');await expect(page.getByRole('button',{name:'Save preferences',exact:true})).toBeVisible();await readable(page.getByRole('button',{name:'Save preferences',exact:true}));
});
for(const width of [390,1440])test(`dark account popup surfaces and hover colors stay readable at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:900});await setup(page);await page.goto('/account/profile');
 if(width<768)await page.getByRole('button',{name:'Account menu',exact:true}).click();
 await page.getByRole('button',{name:'Log Out',exact:true}).click();const logout=page.getByRole('dialog',{name:'Log out of your account?'});await expect(logout).toBeVisible();
 await expect(logout.locator('.ui-modal-footer')).toHaveCSS('background-color','rgb(37, 45, 61)');
 for(const button of await logout.getByRole('button').all()){await readable(button);await button.hover();await readable(button);}
 await page.screenshot({path:testInfo.outputPath(`logout-dark-${width}.png`)});await logout.getByRole('button',{name:'Stay logged in'}).click();
 if(width<768)await page.getByRole('button',{name:'Account menu',exact:true}).click();
 await page.getByRole('button',{name:'Delete Account',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Delete Account',exact:true});await expect(dialog).toBeVisible();
 for(const button of await dialog.getByRole('button').all()){await readable(button);await button.hover();await readable(button);}
 await page.keyboard.press('Escape');await expect(dialog).toBeHidden();
});

test('dark address and dealer forms keep readable fields, map controls and action buttons',async({page})=>{
 await setup(page);await page.goto('/account/profile');await page.getByRole('button',{name:'Edit address',exact:true}).click();
 const form=page.locator('.account-address-card');await expect(form.getByRole('button',{name:'Save Address',exact:true})).toBeVisible();
 await readable(form.getByRole('button',{name:'Save Address',exact:true}));await readable(form.getByRole('button',{name:'Cancel',exact:true}));
 await page.route('**/api/dealers/application**',route=>route.fulfill({json:{success:true,data:{profile:null}}}));
 await page.route('https://tile.openstreetmap.org/**',route=>route.abort());await page.goto('/account/become-dealer');
 await expect(page.getByRole('heading',{name:'Become a Dealer',exact:true})).toBeVisible();
 const save=page.getByRole('button',{name:'Save business details',exact:true});await readable(save);await save.hover();await readable(save);
 const map=page.locator('[aria-label="Office location map"]');await expect(map).toBeVisible();
 await readable(page.getByRole('button',{name:'Search',exact:true}).filter({visible:true}).last());
 const zoom=page.locator('.account-area .leaflet-control-zoom-in');await readable(zoom);await zoom.hover();await readable(zoom);
});
