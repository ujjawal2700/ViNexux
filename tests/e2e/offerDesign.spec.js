import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
const productId='507f1f77bcf86cd799439021', rewardId='507f1f77bcf86cd799439022';
const product={_id:productId,name:'Trueview Outdoor Camera',sku:'TV-100',stockQuantity:200,purchaseLimit:200,standardPrice:100,isActive:true,images:[]};
const reward={_id:rewardId,name:'Gold Coin',sku:'GOLD',stockQuantity:10,isActive:true,images:[],variants:[]};
const poster='https://assets.example.test/offer.svg';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200"><rect width="900" height="1200" fill="#ede4db"/><rect x="50" y="50" width="800" height="1100" rx="22" fill="#f8f1e6"/><text x="85" y="135" font-family="sans-serif" font-size="30" fill="#8c2745">VI NEXUS</text><text x="85" y="265" font-family="sans-serif" font-size="72" font-weight="bold" fill="#442536">More cameras.</text><text x="85" y="350" font-family="sans-serif" font-size="72" font-weight="bold" fill="#442536">A golden extra.</text><circle cx="450" cy="675" r="175" fill="#c39b5a"/><circle cx="450" cy="675" r="150" fill="none" stroke="#f8e3ab" stroke-width="5"/><text x="450" y="705" text-anchor="middle" font-family="serif" font-size="95" fill="#f8e3ab">VI</text><text x="85" y="1010" font-family="sans-serif" font-size="35" fill="#8c2745">100 CAMERAS. ONE FREE GOLD COIN.</text></svg>';
const base={name:'Trueview Gold Rewards',description:'A gold coin with your next camera project. Choose any combination of eligible Trueview cameras.',posterUrl:poster,rewardName:reward.name,isActive:true,eligibility:'products',productIds:[productId],brandId:null,categoryIds:[],rewardProductId:rewardId,rewardVariantId:null,minimumQuantity:100,rewardQuantity:1,repeatReward:false};
const fixture=Array.from({length:12},(_,index)=>({...base,_id:(index+100).toString(16).padStart(24,'0'),name:`Camera rewards ${String(index+1).padStart(2,'0')}`,isActive:index!==1,...(index===2?{startsAt:new Date(Date.now()+86400000).toISOString()}:{}),...(index===3?{endsAt:new Date(Date.now()-86400000).toISOString()}:{})}));
async function art(page){await page.route(poster,route=>route.fulfill({contentType:'image/svg+xml',body:svg}));}
for(const width of [1440,390]) {
 test(`campaign directory filters, paginates and previews offers at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:1000});await mockApi(page);await seedBrowserSession(page,'admin');await art(page);
  await page.route('**/api/admin/offers',route=>route.fulfill({json:{success:true,data:{offers:fixture}}}));
  await page.route('**/api/admin/offers/options',route=>route.fulfill({json:{success:true,data:{brands:[],categories:[]}}}));
  for(const item of [product,reward]) await page.route(`**/api/admin/products/${item._id}`,route=>route.fulfill({json:{success:true,data:item}}));
  await page.goto('/admin/offers');await expect(page.getByRole('button',{name:'Camera rewards 01',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Next campaigns',exact:true}).click();await expect(page.getByRole('button',{name:'Camera rewards 11',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Drafts',exact:true}).click();await expect(page.getByRole('button',{name:'Camera rewards 02',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Camera rewards 01',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'All offers',exact:true}).click();await page.getByLabel('Search offers',{exact:true}).fill('rewards 01');await expect(page.getByRole('button',{name:'Camera rewards 01',exact:true})).toBeVisible();
  await page.locator('.offers-admin').screenshot({path:test.info().outputPath('admin-directory.png')});
  await page.getByRole('button',{name:'Camera rewards 01',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Edit offer',exact:true});await expect(dialog.getByRole('complementary',{name:'Live offer preview'})).toContainText('Camera rewards 01');
  await dialog.getByLabel('Offer name',{exact:true}).fill('New Year Gold Rewards');await expect(dialog.getByRole('complementary',{name:'Live offer preview'})).toContainText('New Year Gold Rewards');
  await dialog.screenshot({path:test.info().outputPath('campaign-editor.png')});
  const save=dialog.getByRole('button',{name:'Save offer',exact:true});const name=dialog.getByLabel('Offer name',{exact:true});
  const bounds=await Promise.all([save.boundingBox(),name.boundingBox()]);expect(bounds[0].y).toBeGreaterThan(bounds[1].y+bounds[1].height);
  expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
 });
 test(`storefront posters and offer details stay balanced at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:1000});await mockApi(page);await seedBrowserSession(page,'account');await art(page);
  const offer={...base,_id:fixture[0]._id};
  await page.route('**/api/offers?*',route=>route.fulfill({json:{success:true,data:{offers:[offer]}}}));
  await page.route(`**/api/offers/${offer._id}/products*`,route=>route.fulfill({json:{success:true,data:{offer,products:[product],pagination:{total:1,totalPages:1}}}}));
  await page.goto('/offers');const card=page.getByRole('link',{name:/Trueview Gold Rewards/});await expect(card).toBeVisible();
  const artwork=await card.locator('.offer-art').boundingBox();expect(artwork.height).toBeLessThanOrEqual(325);expect((await card.locator('.offer-art img').boundingBox()).height).toBeLessThanOrEqual(artwork.height);
  await page.locator('.offers-store').screenshot({path:test.info().outputPath('storefront-offers.png')});await card.click();await expect(page.getByRole('heading',{name:'Eligible products',exact:true})).toBeVisible();
  await expect(page.locator('.offer-detail')).toContainText('Gold Coin');await page.getByText('Offer details & conditions',{exact:true}).click();await expect(page.getByText(/Reducing your quantity below/)).toBeVisible();
  const detailArt=await page.locator('.offer-detail>.offer-art').boundingBox();expect(detailArt.height).toBeLessThanOrEqual(360);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('.offers-store').screenshot({path:test.info().outputPath('storefront-detail.png')});
 });
}
