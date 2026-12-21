import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const id='507f1f77bcf86cd799439011',productId='507f1f77bcf86cd799439012';
const product={_id:productId,name:'Trueview Outdoor Camera',stockQuantity:20,stockStatus:'in-stock',standardPrice:1500,isActive:true,images:[],specifications:[]};
const address={_id:id,isDefault:true,label:'Office',line1:'21 Main Road',city:'Kota',state:'Rajasthan',pincode:'324002'};
const bank={accountName:'VI Nexus',bankName:'Test Bank',accountNumber:'1234567890',ifscCode:'TEST0001234',upiId:'vinexus@testupi'};
async function setup(page){
 await mockApi(page);await seedBrowserSession(page,'account');
 await page.route('**/api/cart',route=>route.fulfill({json:{success:true,data:{cart:{items:[{productId:product,quantity:2,priceSnapshot:1500}]}}}}));
 await page.route('**/api/addresses',route=>route.fulfill({json:{success:true,data:{addresses:[address]}}}));
 await page.route('**/api/content/footer-content',route=>route.fulfill({json:{success:true,data:{footer:{bankAccounts:[bank]}}}}));
}
for(const width of [390,1440]) for(const method of ['bank','upi']) test(`two-step checkout records ${method} payment and shipping at ${width}px`,async({page,browser})=>{
 test.setTimeout(60000);
 await page.setViewportSize({width,height:950});await setup(page);let saved;let writes=0;
 await page.route('**/api/enquiries',route=>{writes++;const data=route.request().postDataJSON();saved={...data,_id:id,enquiryNumber:'VNX-TEST',userType:'customer',status:'new',createdAt:new Date().toISOString(),items:[{productId,productName:product.name,quantity:2,priceShown:1500}],paymentDestination:method==='upi'?{upiId:bank.upiId}:{...bank}};return route.fulfill({status:201,json:{success:true,data:{enquiry:saved}}});});
 await page.route(`**/api/enquiries/${id}`,route=>route.fulfill({json:{success:true,data:{enquiry:saved}}}));
 await page.goto('/cart');await expect(page.getByRole('heading',{name:'My Cart',exact:true})).toBeVisible();
 await expect(page.getByRole('group',{name:'Payment method'})).toHaveCount(0);
 await expect(page.getByRole('link',{name:product.name,exact:true}).first()).toBeVisible();
 const row=page.locator('[data-cart-item]').first();await expect.poll(async()=> (await row.boundingBox()).height).toBeLessThan(width>767 ? 100 : 150);
 await page.screenshot({path:`/tmp/vinexus-cart-${width}.png`,fullPage:false});
 await page.getByRole('button',{name:'Continue to checkout',exact:true}).first().click();await expect(page).toHaveURL('/account/checkout-enquiry');
 await expect(page.getByRole('navigation',{name:'Order progress'})).toBeVisible();
 await expect(page.getByLabel('Full Name',{exact:true})).toHaveCount(0);
 await expect(page.getByText('Deliver to Office',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Edit contact details',exact:true}).click();
 await page.getByLabel('Full Name',{exact:true}).fill('Checkout Customer');
 await page.locator('.checkout-contact-block').getByRole('button',{name:'Done',exact:true}).click();
 await expect(page.getByLabel('Full Name',{exact:true})).toHaveCount(0);

 await expect(page.getByRole('group',{name:'Shipping method'}).getByRole('radio')).toHaveCount(2);
 await expect(page.getByRole('group',{name:'Payment method'}).getByRole('radio')).toHaveCount(2);
 await expect(page.locator('.checkout-contact-summary p').first()).toHaveCSS('font-size','14px');
 await expect(page.getByRole('group',{name:'Payment method'}).locator('strong').first()).toHaveCSS('font-size','14px');
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'Please choose a shipping method.'}).first()).toBeVisible();expect(writes).toBe(0);
 await page.getByRole('radio',{name:method==='bank'?/By Courier Only/:/By Bus \/ Transport/}).check();
 await page.getByRole('radio',{name:method==='bank'?/Bank Transfer/:/Transfer to UPI/}).check();
 if(method==='upi') await expect(page.getByText(bank.upiId,{exact:true})).toBeVisible();else await expect(page.getByText(bank.accountNumber,{exact:true})).toBeVisible();
 await page.getByLabel('Transaction / UTR reference (optional)',{exact:true}).fill('UTR-54321');
 await expect(page.getByLabel('Transaction / UTR reference (optional)',{exact:true})).toHaveCSS('font-size','16px');
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.screenshot({path:`/tmp/vinexus-checkout-${width}-${method}.png`,fullPage:false});
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(`/account/enquiries/${id}`);
 expect(saved).toMatchObject({shippingMethod:method==='bank'?'courier':'transport',paymentMethod:method,paymentReference:'UTR-54321',selectedProductIds:[productId]});
 const preferences=page.getByRole('region',{name:'Shipping and payment'});await expect(preferences).toContainText('UTR-54321');
 const admin=await browser.newPage();await mockApi(admin);await seedBrowserSession(admin,'admin');await admin.route(`**/api/admin/enquiries/${id}`,route=>route.fulfill({json:{success:true,data:{enquiry:saved}}}));await admin.goto(`/admin/enquiries/${id}`);await expect(admin.getByRole('region',{name:'Shipping and payment'})).toContainText('UTR-54321');await expect(admin.getByRole('region',{name:'Shipping and payment'})).toContainText('payment verification');await admin.close();
});
test('added-to-cart notice is compact and links to the review step',async({page})=>{
 await setup(page);await page.goto('/products');
 await page.evaluate(({product})=>window.dispatchEvent(new CustomEvent('cart-updated',{detail:{cart:{items:[{productId:product,quantity:1,priceSnapshot:1500}]},addedProduct:product,quantity:1,price:1500}})),{product});
 // The global cart notification is fired by product add handlers.
 await page.evaluate(({product})=>window.dispatchEvent(new CustomEvent('cart-item-added',{detail:{product,quantity:1,price:1500}})),{product});
 const popup=page.locator('.cart-added');await expect(popup).toBeVisible();await expect(popup).toContainText(product.name);await expect.poll(async()=>{const b=await popup.boundingBox();return b.width<=380&&b.height<260;}).toBe(true);await popup.getByRole('link',{name:/View Cart/}).click();await expect(page).toHaveURL('/cart');
});
test('saved delivery summary edits the address and submits the updated snapshot',async({page})=>{
 await setup(page);let updated={...address};let captured;
 await page.route('**/api/addresses',route=>route.fulfill({json:{success:true,data:{addresses:[updated]}}}));
 await page.route(`**/api/addresses/${id}`,route=>{updated={...updated,...route.request().postDataJSON()};return route.fulfill({json:{success:true,data:{addresses:[updated]}}});});
 await page.route('**/api/enquiries',route=>{captured=route.request().postDataJSON();return route.fulfill({status:201,json:{success:true,data:{enquiry:{_id:id,enquiryNumber:'VNX-TEST'}}}});});
 await page.goto('/account/checkout-enquiry');await expect(page.getByText('Deliver to Office',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Add New Address',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Edit delivery address',exact:true}).click();
 await page.getByRole('button',{name:'Edit selected address',exact:true}).click();
 await page.getByLabel('Street Address / Line 1 *',{exact:true}).fill('42 Updated Road');
 await page.getByRole('button',{name:'Save Address',exact:true}).click();
 await expect(page.getByText(/42 Updated Road, Kota/)).toBeVisible();await expect(page.getByLabel('Street Address / Line 1 *',{exact:true})).toHaveCount(0);
 await page.getByRole('radio',{name:/By Courier Only/}).check();await page.getByRole('radio',{name:/Bank Transfer/}).check();
 await page.getByRole('button',{name:'Place order',exact:true}).click();await expect.poll(()=>captured?.deliveryAddress.line1).toBe('42 Updated Road');
});

for (const viewport of [{width:320,height:568},{width:390,height:844},{width:768,height:600},{width:1440,height:900}]) test(`checkout action stays reachable with a long order at ${viewport.width}px`,async({page})=>{
 await page.setViewportSize(viewport);await setup(page);
 const items=Array.from({length:12},(_,index)=>({productId:{...product,_id:`507f1f77bcf86cd7994390${String(index+20).padStart(2,'0')}`,name:`Outdoor security camera with extended product description ${index+1}`},quantity:2,priceSnapshot:1500}));
 await page.route('**/api/cart',route=>route.fulfill({json:{success:true,data:{cart:{items}}}}));
 await page.goto('/account/checkout-enquiry');
 const actions=page.getByRole('region',{name:'Order actions'}),submit=actions.getByRole('button',{name:'Place order',exact:true});
 await expect(submit).toBeVisible();await expect(actions).toContainText('36,000.00');
 const checkReachable=async()=>{
  await expect.poll(()=>submit.evaluate(element=>{
   const rect=element.getBoundingClientRect();
   return rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth&&element.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2));
  })).toBe(true);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 };
 // Check the first screen without letting Playwright scroll to the button.
 expect(await page.evaluate(()=>scrollY)).toBe(0);await checkReachable();
 await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight/2));await checkReachable();
 await page.getByLabel('Order notes (optional)',{exact:true}).scrollIntoViewIfNeeded();
 await expect.poll(async()=>{
  const field=await page.getByLabel('Order notes (optional)',{exact:true}).boundingBox(),bar=await actions.boundingBox();
  return field.y+field.height<=bar.y;
 }).toBe(true);
 await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await checkReachable();
 await page.screenshot({path:`/tmp/vinexus-checkout-fixed-action-${viewport.width}.png`});
 // The pinned action still submits the existing form and focuses missing details.
 await submit.click();await expect(page.getByRole('alert').filter({hasText:'Please choose a shipping method.'}).first()).toBeVisible();
 await checkReachable();
});
