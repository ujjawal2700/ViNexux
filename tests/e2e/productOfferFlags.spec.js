import {test,expect} from '@playwright/test';
import {mockApi} from './mockApi.js';
const product={_id:'507f1f77bcf86cd799439021',name:'Scheme Camera',sku:'CAM',standardPrice:1000,isActive:true,stockQuantity:20,images:[],specifications:[]};
const offer={_id:'507f1f77bcf86cd799439023',name:'Spend and win',isActive:true,eligibility:'products',productIds:[product._id],qualificationType:'value',minimumValue:50000,rewardProductId:'507f1f77bcf86cd799439022',rewardQuantity:1};
test('live eligible offers flag catalog, trending and details but paused schemes do not',async({page})=>{
 await mockApi(page);let live=true;
 await page.route(/\/api\/offers(?:\?.*)?$/,route=>route.fulfill({json:{success:true,data:{offers:live?[offer]:[]}}}));
 await page.route('**/api/products?*',route=>route.fulfill({json:{success:true,data:{products:[product],pagination:{total:1,totalPages:1}}}}));
 await page.route(`**/api/products/${product._id}`,route=>route.fulfill({json:{success:true,data:product}}));
 await page.goto('/products');await expect(page.locator('.theme-product-card [data-product-offer-flag]').first()).toHaveText('Offer');
 await page.goto('/');await expect(page.locator('.trending-card [data-product-offer-flag]').first()).toBeVisible();
 await page.goto(`/products/${product._id}`);await expect(page.getByRole('region',{name:'Available product offers'}).getByRole('link',{name:/Spend and win/})).toHaveAttribute('href',`/offers/${offer._id}`);
 live=false;await page.reload();await expect(page.getByRole('region',{name:'Available product offers'})).toHaveCount(0);
});
