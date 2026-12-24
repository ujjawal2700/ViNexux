import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
import {auditDarkAppearance} from '../helpers/darkAudit.js';
const qrPath=`/content/footer-image/${'a'.repeat(64)}`;
const footer={isActive:true,companyName:'VI Nexus',companyDescription:'We offer networking and CCTV related products.',address:'1162, Dadwara, Kota, Rajasthan 324002',phoneNumbers:[{number:'9530033299'},{number:'8003923316'}],emails:[{email:'store@example.test'}],whatsappNumbers:[{label:'Call',number:'9530033299',type:'call'},{label:'WhatsApp',number:'8003923316',type:'whatsapp'}],socialLinks:[{label:'Instagram',url:'https://example.test'}],quickLinks:[{label:'Location',url:'/location'}],sectionOrder:['contact','about','information','support','bank'],bankAccounts:[{accountName:'VI NEXUS',accountNumber:'50200121980367',ifscCode:'HDFC0000167',bankName:'HDFC',branch:'KOTA-RAJASTHAN',accountType:'Current Account',upiId:'store@example',qrCodeUrl:qrPath}]};
const cells=Array.from({length:21*21},(_,i)=>(i*7919%5<2?`<rect x="${i%21}" y="${Math.floor(i/21)}" width="1" height="1"/>`:'')).join('');
async function setup(page,scheme,width){
 await page.emulateMedia({colorScheme:scheme,reducedMotion:'reduce'});await page.setViewportSize({width,height:844});await mockApi(page);await seedBrowserSession(page,'storefront');
 await page.route('**/api/content/footer-content',r=>r.fulfill({json:{success:true,data:{footer}}}));
 await page.route(`**/api${qrPath}`,r=>r.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/>${cells}</svg>`}));
 await page.goto('/privacy');await expect(page.locator('.store-footer .footer-bank')).toBeVisible();
}
for(const scheme of ['light','dark'])for(const width of [320,390,430])test(`phone footer keeps its content in readable cards at ${width}px in ${scheme}`,async({page},info)=>{
 await setup(page,scheme,width);const store=page.locator('.store-footer');
 await expect(store.locator('h4')).toHaveText(['Contact Us','About','Information','Bank Details','Sales & Support']);
 for(const text of [footer.address,footer.companyDescription,'Location','Shipping Policy','Privacy Policy','Terms & Conditions','Storage choices','50200121980367','HDFC0000167','KOTA-RAJASTHAN','Current Account','store@example','Scan & Pay'])await expect(store.getByText(text,{exact:true}).first()).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
 for(const link of await store.locator('.store-footer-grid :is(a,button)').all())expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(40);
 const phones=await store.locator('.footer-contact a[href^="tel:"]').evaluateAll(els=>els.map(el=>({y:el.getBoundingClientRect().y,fits:el.scrollWidth<=el.clientWidth})));// Side by side, except on the narrowest phones where a number would wrap.
 if(width<360)expect(phones[1].y).toBeGreaterThan(phones[0].y);else expect(phones[0].y).toBe(phones[1].y);
 expect(phones.every(phone=>phone.fits)).toBe(true);
 if(scheme==='dark')expect((await page.evaluate(auditDarkAppearance,['.footer-qr'])).filter(issue=>issue.type==='contrast'&&/store-footer|footer|quick-quote|Quick CCTV/.test(issue.el))).toEqual([]);
 // The floating quote button must not cover the copyright line at the end of the page.
 await expect.poll(async()=>{await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));const last=await store.locator('> p').boundingBox(),button=await page.locator('.quick-quote-tab').boundingBox();return last.y+last.height-button.y;}).toBeLessThanOrEqual(1);
 await store.screenshot({path:info.outputPath('footer.png')});if(process.env.AUDIT_OUT)await store.screenshot({path:`${process.env.AUDIT_OUT}/footer_${scheme}_${width}.png`});
});
for(const width of [390,1280])test(`payment QR opens in a popup and closes on an outside tap at ${width}px`,async({page,context})=>{
 await setup(page,'light',width);const open=page.getByRole('button',{name:'Open payment QR code'}),dialog=page.getByRole('dialog',{name:'Scan & Pay'}),address=page.url();
 await open.scrollIntoViewIfNeeded();await expect(page.getByLabel('Quick CCTV quotation suggestion')).toHaveCount(0);
 await open.click();await expect(dialog).toBeVisible();const image=dialog.getByAltText('Payment QR Code');await expect(image).toBeVisible();expect((await image.boundingBox()).width).toBeGreaterThan(200);
 if(process.env.AUDIT_OUT)await page.screenshot({path:`${process.env.AUDIT_OUT}/qr_${width}.png`});
 await page.mouse.click(8,8);await expect(dialog).toBeHidden();
 await open.click();await expect(dialog).toBeVisible();await page.keyboard.press('Escape');await expect(dialog).toBeHidden();
 expect(page.url()).toBe(address);expect(context.pages()).toHaveLength(1);await expect(page.locator('.footer-bank a')).toHaveCount(0);
});
