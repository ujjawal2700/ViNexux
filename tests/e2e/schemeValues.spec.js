import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const brand={_id:'507f1f77bcf86cd799439031',name:'Trueview',isActive:true};
const camera={_id:'507f1f77bcf86cd799439021',name:'Trueview Camera',brandId:brand._id,sku:'TV-1',standardPrice:1000,stockQuantity:200,purchaseLimit:200,isActive:true,images:[]};
const gift={_id:'507f1f77bcf86cd799439022',name:'Gold Coin',sku:'GOLD',stockQuantity:20,isActive:true,offerOnly:true,images:[],variants:[]};
const id='507f1f77bcf86cd799439023';
for(const width of [390,1440])for(const scope of ['all','brand','brand-products','products'])test(`admin creates a value scheme for ${scope} at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await mockApi(page);await seedBrowserSession(page,'admin');let offers=[],saved,brandSearch;
 await page.route('**/api/admin/offers',route=>{if(route.request().method()==='POST'){saved=route.request().postDataJSON();offers=[{...saved,_id:id}];return route.fulfill({json:{success:true,data:{offer:offers[0]}}});}return route.fulfill({json:{success:true,data:{offers}}});});
 await page.route('**/api/admin/offers/options',route=>route.fulfill({json:{success:true,data:{brands:[brand],categories:[]}}}));
 await page.route('**/api/admin/products/stock-search*',route=>{const query=new URL(route.request().url()).searchParams;if(query.get('search')==='camera')brandSearch=query.get('brandId');return route.fulfill({json:{success:true,data:{products:query.get('search')==='coin'?[gift]:[camera]}}});});
 for(const product of [camera,gift])await page.route(`**/api/admin/products/${product._id}`,route=>route.fulfill({json:{success:true,data:product}}));
 await page.goto('/admin/offers');await expect(page.getByRole('heading',{name:'Scheme & Offers',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Create offer',exact:true}).click();const dialog=page.getByRole('dialog');
 await dialog.getByLabel('Offer name',{exact:true}).fill(`Spend and win ${scope}`);await dialog.getByLabel('Poster URL').fill('https://example.test/value.png');
 await dialog.getByLabel('Qualification method',{exact:true}).selectOption('value');await dialog.getByLabel('Choose how products qualify',{exact:true}).selectOption(scope);
 await dialog.getByLabel('Qualifying cart value (₹)',{exact:true}).fill('50000');
 if(['brand','brand-products'].includes(scope))await dialog.getByLabel('Brand',{exact:true}).selectOption(brand._id);
 if(['products','brand-products'].includes(scope)){
  const search=dialog.getByRole('textbox',{name:'Search eligible products',exact:true});await search.fill('camera');await dialog.getByRole('button',{name:/Trueview Camera/}).click();await expect(search).toHaveValue('');expect(brandSearch).toBe(scope==='brand-products'?brand._id:null);
 }
 await dialog.getByRole('textbox',{name:'Search reward product',exact:true}).fill('coin');await dialog.getByRole('button',{name:/Gold Coin/}).click();
 await expect(dialog.getByRole('complementary',{name:'Live offer preview'})).toContainText('₹50,000');
 await dialog.getByRole('button',{name:'Save offer',exact:true}).click();await expect(dialog).toHaveCount(0);
 expect(saved).toMatchObject({eligibility:scope,qualificationType:'value',minimumValue:50000,rewardProductId:gift._id});
 const row=page.getByRole('row').filter({hasText:`Spend and win ${scope}`});await expect(row).toContainText('Spend ₹50,000');
 await page.getByRole('button',{name:`Spend and win ${scope}`,exact:true}).click();await expect(page.getByLabel('Qualifying cart value (₹)',{exact:true})).toHaveValue('50000');
 await expect.poll(()=>page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await page.getByRole('dialog').screenshot({path:`/tmp/vinexus-value-scheme-${scope}-${width}.png`});
});
for(const width of [390,1440])test(`value scheme explains spend and cart reward follows 49000/50000/49000 at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await mockApi(page);await seedBrowserSession(page,'account');
 const offer={_id:id,name:'Shop 50000 and win',posterUrl:'https://example.test/value.png',isActive:true,qualificationType:'value',minimumValue:50000,eligibility:'all',productIds:[],rewardProductId:gift._id,rewardName:gift.name,rewardQuantity:1,repeatReward:false};
 await page.route('**/api/offers?*',route=>route.fulfill({json:{success:true,data:{offers:[offer]}}}));
 await page.route(`**/api/offers/${id}/products*`,route=>route.fulfill({json:{success:true,data:{offer,products:[camera],pagination:{totalPages:1}}}}));
 let quantity=49;
 const cart=()=>({items:[{productId:camera,quantity,priceSnapshot:1000}]});
 await page.route('**/api/cart',route=>route.fulfill({json:{success:true,data:cart()}}));
 await page.route(`**/api/cart/items/${camera._id}`,route=>{quantity=route.request().postDataJSON().quantity;return route.fulfill({json:{success:true,data:cart()}});});
 await page.route('**/api/offers/preview',route=>route.fulfill({json:{success:true,data:{rewards:route.request().postDataJSON().items.reduce((sum,item)=>sum+item.quantity*1000,0)>=50000?[{offerId:id,offerName:offer.name,productId:gift,quantity:1,priceSnapshot:0}]:[]}}}));
 await page.goto('/offers');await expect(page.getByRole('heading',{name:'Scheme & Offers',exact:true})).toBeVisible();await expect(page.getByText(/Free when you spend/)).toContainText('₹50,000');
 await page.getByRole('link',{name:/Shop 50000 and win/}).click();await expect(page.getByText(/Mix and match/)).toContainText('₹50,000');
 await page.getByRole('link',{name:'View cart',exact:true}).click();const rewards=page.getByRole('region',{name:'Free offer rewards'});await expect(rewards).toHaveCount(0);
 const input=page.getByRole('spinbutton',{name:'Quantity for Trueview Camera'});await input.fill('50');await input.press('Enter');await expect(rewards).toContainText('Gold Coin');
 await page.getByRole('checkbox',{name:'Select Trueview Camera',exact:true}).uncheck();await expect(rewards).toHaveCount(0);await page.getByRole('checkbox',{name:'Select Trueview Camera',exact:true}).check();await expect(rewards).toContainText('Gold Coin');
 await input.fill('49');await input.press('Enter');await expect(rewards).toHaveCount(0);
});
