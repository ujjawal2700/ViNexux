import {test,expect} from '@playwright/test';
import {mockApi} from './mockApi.js';
const categories=[{_id:'507f1f77bcf86cd799439001',name:'All Products',slug:'products',parentId:null},{_id:'507f1f77bcf86cd799439002',name:'4G/Wifi/Solar Camera',slug:'cameras',parentId:null},{_id:'507f1f77bcf86cd799439003',name:'IP cameras',slug:'ip-cameras',parentId:'507f1f77bcf86cd799439002'},{_id:'507f1f77bcf86cd799439004',name:'Outdoor cameras',slug:'outdoor-cameras',parentId:'507f1f77bcf86cd799439003'},...['NVR/DVR','IP/HD Camera','Networking','Storage','Power Supply/UPS','Cables','Router','Accessories','Offers'].map((name,i)=>({_id:`507f1f77bcf86cd79943901${i}`,name,slug:name==='Offers'?'offers':`collection-${i}`,parentId:null}))];
const offer={_id:'507f1f77bcf86cd799439030',name:'Camera rewards',description:'Choose eligible cameras and enjoy a free SD card.',isActive:true,eligibility:'all',minimumQuantity:10,rewardQuantity:1,rewardName:'SanDisk SD card',repeatReward:false};
async function setup(page){
 await mockApi(page);
 await page.route('**/api/categories**',route=>route.fulfill({json:{success:true,data:{categories,categoryTree:categories}}}));
 await page.route('**/api/products/brands',route=>route.fulfill({json:{success:true,data:{brands:[{name:'Trueview',count:12,logo:{url:'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4MCIgaGVpZ2h0PSIyNCI+PHRleHQgeD0iMSIgeT0iMTgiIGZpbGw9InJlZCI+VHJ1ZXZpZXc8L3RleHQ+PC9zdmc+'}},{name:'CP Plus',count:8},{name:'SanDisk',count:5}]}}}));
 await page.route(/\/api\/offers(?:\?.*)?$/,route=>route.fulfill({json:{success:true,data:{offers:[offer]}}}));
 await page.route(`**/api/offers/${offer._id}/products*`,route=>route.fulfill({json:{success:true,data:{offer,products:[],pagination:{total:0,totalPages:1}}}}));
}
for(const width of [1024,1440,1920])test(`category navigation has accessible brand and category panels at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await setup(page);await page.goto('/products');
 const nav=page.getByRole('navigation',{name:'Product categories'});
 await expect(nav.getByRole('link',{name:'Offers',exact:true})).toHaveCount(0);
 const brand=nav.getByRole('button',{name:'Shop By Brand',exact:true});await brand.click();await expect(brand).toHaveAttribute('aria-expanded','true');
 await expect(nav.getByRole('searchbox',{name:'Find a brand',exact:true})).toBeFocused();
 await expect(nav.getByRole('heading',{name:'The brand directory',exact:true})).toBeVisible();
 await expect(nav.getByRole('link',{name:'Trueview',exact:true}).locator('img')).toBeVisible();
 if(width>=1440){await expect.poll(()=>nav.locator('.catalog-rail').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);}
 if(width===1440)await page.screenshot({path:'/tmp/vinexus-compact-brands.png'});
 const panel=page.locator('#catalog-brands');const box=await panel.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
 await brand.focus();await brand.press('ArrowDown');await expect(nav.getByRole('searchbox',{name:'Find a brand',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(brand).toBeFocused();await expect(brand).toHaveAttribute('aria-expanded','false');
 await brand.press('Enter');await expect(brand).toHaveAttribute('aria-expanded','true');await nav.getByRole('searchbox',{name:'Find a brand'}).fill('true');await expect(nav.locator('.catalog-brand-row')).toHaveCount(1);await nav.getByRole('link',{name:/Trueview/}).click();await expect(page).toHaveURL(/brands\/trueview/);await expect(page.getByRole('heading',{name:'TRUEVIEW',exact:true})).toBeVisible();
 const cameras=nav.getByRole('link',{name:'4G/Wifi/Solar Camera',exact:true});await cameras.hover();await expect(cameras).toHaveAttribute('aria-expanded','true');await expect(nav.getByRole('link',{name:'Outdoor cameras',exact:true})).toBeVisible();
 await expect(cameras).toHaveCSS('font-size',width>=1800?'16px':'15px');await expect(nav.getByRole('link',{name:'Outdoor cameras',exact:true})).toHaveCSS('font-size','15px');
 if(width===1440)await page.screenshot({path:'/tmp/vinexus-category-redesign.png'});
 await nav.getByRole('link',{name:'Outdoor cameras',exact:true}).click();await expect(page).toHaveURL('/cameras/ip-cameras/outdoor-cameras');await expect(page.locator('#catalog-category')).toHaveCount(0);
 await nav.getByRole('link',{name:'Trending',exact:true}).click();await expect(page).toHaveURL('/trending');await expect(nav.getByRole('link',{name:'Trending',exact:true})).toHaveAttribute('aria-current','page');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
for(const width of [390,1440])test(`offer pages keep rewards and conditions readable at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await setup(page);await page.goto('/offers');
 const main=page.locator('main.offers-store');await expect(main.locator('.offers-store-header p')).toHaveCSS('font-size','17px');await expect(main.locator('.offer-store-reward span')).toHaveCSS('font-size','16px');await expect(main.locator('.offer-how>div').first()).toHaveCSS('font-size','16px');
 await page.screenshot({path:`/tmp/vinexus-offers-readable-${width}.png`,fullPage:true});
 await main.getByRole('link',{name:/Camera rewards/}).click();await expect(main.locator('.offer-detail-copy>p').first()).toHaveCSS('font-size','17px');
 await main.getByText('Offer details & conditions',{exact:true}).click();await expect(main.locator('details p').first()).toBeVisible();await expect(main.locator('details')).toHaveCSS('font-size','17px');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('brand search, category browser and trending preview remain solid in dark mode',async({page})=>{
 await page.setViewportSize({width:1440,height:950});await page.emulateMedia({colorScheme:'dark'});await setup(page);await page.goto('/products');
 const nav=page.getByRole('navigation',{name:'Product categories'});await nav.getByRole('button',{name:'Shop By Brand'}).hover();
 await expect(page.locator('#catalog-brands')).toHaveCSS('background-color','rgb(28, 34, 48)');await expect(page.locator('#catalog-brands')).toHaveCSS('opacity','1');
 await page.screenshot({path:'/tmp/vinexus-catalog-brand-browser-dark.png'});
 await nav.getByRole('link',{name:'4G/Wifi/Solar Camera',exact:true}).hover();await expect(page.locator('#catalog-category')).toBeVisible();
 await expect(nav.getByRole('button',{name:'IP cameras',exact:true})).toHaveAttribute('aria-pressed','true');await expect(nav.getByRole('link',{name:'Outdoor cameras',exact:true})).toBeVisible();
 await page.screenshot({path:'/tmp/vinexus-catalog-category-browser-dark.png'});
 await nav.getByRole('link',{name:'Trending',exact:true}).hover();await expect(page.locator('#catalog-trending')).toBeVisible();await expect(page.locator('#catalog-trending').getByRole('link',{name:/E2E Product/})).toBeVisible();
 await page.screenshot({path:'/tmp/vinexus-catalog-trending-browser-dark.png'});
 await nav.getByRole('button',{name:'Close browse menu'}).click();await expect(page.locator('#catalog-trending')).toHaveCount(0);
});
test('category rail scrolls when there really are too many categories',async({page})=>{
 await page.setViewportSize({width:1440,height:950});await mockApi(page);
 const many=Array.from({length:24},(_,i)=>({_id:`many-${i}`,name:`Category ${i+1}`,slug:`many-${i}`,parentId:null}));
 await page.route('**/api/categories**',route=>route.fulfill({json:{success:true,data:{categories:many,categoryTree:many}}}));await page.goto('/products');
 const nav=page.getByRole('navigation',{name:'Product categories'});await expect(nav.getByRole('button',{name:'Scroll categories right'})).toBeVisible();await nav.getByRole('button',{name:'Scroll categories right'}).click();await expect.poll(()=>nav.locator('.catalog-rail').evaluate(el=>el.scrollLeft)).toBeGreaterThan(100);
 await expect(nav.getByRole('button',{name:'Scroll categories left'})).toBeVisible();
});

test('brand click focuses search even after hover opens it, while hover alone keeps typing focus',async({page})=>{
 await setup(page);await page.goto('/products');const nav=page.getByRole('navigation',{name:'Product categories'});
 const productSearch=page.getByRole('searchbox',{name:'Search products'}).filter({visible:true});await productSearch.focus();
 const brand=nav.getByRole('button',{name:'Shop By Brand',exact:true}),search=nav.getByRole('searchbox',{name:'Find a brand',exact:true});
 await brand.hover();await expect(search).toBeVisible();await expect(productSearch).toBeFocused();
 await brand.click();await expect(search).toBeFocused();await page.keyboard.type('true');await expect(search).toHaveValue('true');
 await expect(nav.locator('.catalog-brand-row')).toHaveCount(1);
 await page.keyboard.press('Escape');await expect(brand).toBeFocused();await brand.press('Enter');await expect(search).toBeFocused();
 await page.keyboard.type('sandisk');await expect(search).toHaveValue('sandisk');await expect(nav.locator('.catalog-brand-row')).toHaveCount(1);
});
