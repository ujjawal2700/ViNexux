import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { DEFAULT_TOP_LINE } from '../../shared/topLine.js';
const categories = ['All Products', '4G/Wifi/Solar Camera', 'NVR/DVR', 'IP/HD Camera', 'Networking', 'Storage', 'Power Supply/UPS', 'Cables', 'Router', 'Accessories'].map((name, i) => ({ _id: String(i+1).padStart(24,'0'), name, slug: `category-${i}`, parentId: null }));
for (const width of [320, 390, 768, 1024, 1440, 1920]) test(`storefront header keeps search and navigation accessible at ${width}px`, async ({page}) => {
  await page.setViewportSize({width,height:900}); await mockApi(page);
  await page.route('**/api/categories**', route=>route.fulfill({json:{success:true,data:{categories,categoryTree:categories}}}));
  await page.route('**/api/content/website-settings', route=>route.fulfill({json:{success:true,data:{settings:{websiteName:'VI Nexus',topLine:{...DEFAULT_TOP_LINE,enabled:true,text:'Trueview IP Cameras Coming Soon…',effect:'none'}}}}}));
  await page.goto('/products');
  const header=page.locator('header').first(); const search=header.getByRole('searchbox',{name:'Search products'}).filter({visible:true});
  await expect(search).toBeVisible();
  await expect(header.getByRole('link',{name:'Vinexus home'}).filter({visible:true})).toBeVisible();
  await expect.poll(()=>header.evaluate(el=>el.scrollWidth<=window.innerWidth+1)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  if(width>=1024){
    await expect(header.getByRole('link',{name:'Wishlist',exact:true})).toBeVisible();
    await expect(header.getByRole('link',{name:/^Cart,/})).toBeVisible();
    await header.getByRole('link',{name:/^Cart,/}).focus();
    await expect(header.getByText('Login to view prices and access your cart.')).toBeVisible();
    await header.getByRole('button',{name:'Offers',exact:true}).click();
  } else {
    await header.getByRole('button',{name:'Open menu',exact:true}).click();
    await page.getByRole('link',{name:'Offers',exact:true}).click();
  }
  await expect(page).toHaveURL(/\/offers$/);
  await expect(page.getByRole('heading',{name:'Offers & Rewards',exact:true})).toBeVisible();
  await search.fill('Trueview');await expect(search).toHaveValue('Trueview');await search.press('Enter');
  await expect(page).toHaveURL(/search=Trueview/); await expect(search).toHaveValue('Trueview');
  if([390,1440].includes(width)) await header.screenshot({path:`/tmp/vinexus-header-${width}.png`});
});
test('authenticated header shows cart totals and keeps its support links configurable',async({page})=>{
  await mockApi(page);await seedBrowserSession(page,'account');
  await page.route('**/api/cart',route=>route.fulfill({json:{success:true,data:{cart:{items:[{productId:{_id:'507f1f77bcf86cd799439011',name:'Camera',standardPrice:500},quantity:3,priceSnapshot:500}],itemCount:1,subtotal:1500,total:1500}}}}));
  await page.goto('/products');
  const header=page.locator('header').first();
  await expect(header.getByRole('link',{name:'Account',exact:true}).filter({visible:true})).toBeVisible();
  await expect(header.getByRole('link',{name:/Cart, 1 item, ₹1,500/})).toBeVisible();
  await expect(header.locator('.storefront-support a').first()).toHaveAttribute('href',/^tel:/);
  await expect(header.locator('.storefront-support a').nth(1)).toHaveAttribute('rel','noopener noreferrer');
  await expect(header.locator('.storefront-support a').last()).toHaveAttribute('href',/^https:\/\/wa.me\//);
});
test('category hover menus still open and navigate beneath the new header',async({page})=>{
  await mockApi(page);
  const rows=[...categories,{_id:'507f1f77bcf86cd799439022',name:'Indoor cameras',slug:'indoor-cameras',parentId:categories[0]._id}];
  await page.route('**/api/categories**',route=>route.fulfill({json:{success:true,data:{categories:rows,categoryTree:rows}}}));
  await page.goto('/products');
  const navigation=page.getByRole('navigation',{name:'Product categories'});
  await navigation.getByRole('link',{name:'All Products',exact:true}).hover();
  const child=navigation.getByRole('link',{name:/Indoor cameras/});await expect(child).toBeVisible();await child.click();
  await expect(page).toHaveURL(/category-0\/indoor-cameras/);
});
