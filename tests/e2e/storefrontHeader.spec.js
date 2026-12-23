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
  const billboard=page.getByRole('region',{name:'Top line announcement',exact:true});
  const boardBounds=await billboard.boundingBox();
  expect(boardBounds.x).toBeLessThanOrEqual(1);expect(Math.abs(boardBounds.width-width)).toBeLessThanOrEqual(1);
  await expect(header.locator('.storefront-utility .storefront-support')).toHaveCount(0);
  if(width>=1024){
    const main=header.locator('.storefront-main');expect((await main.boundingBox()).height).toBeLessThanOrEqual(110);
    const help=header.locator('.storefront-help summary');await expect(help).toBeVisible();
    await expect(header.locator('.storefront-help-popover')).toBeHidden();await help.click();
    await expect(header.locator('.storefront-support').getByText('Visit our store')).toBeVisible();
    expect((await main.boundingBox()).height).toBeLessThanOrEqual(110);
    await page.keyboard.press('Escape');await expect(header.locator('.storefront-help-popover')).toBeHidden();
    await expect(header.locator('.storefront-shopping').getByRole('switch',{name:'Dark mode'})).toBeVisible();
  }

  await expect(header.getByRole('link',{name:'VI Nexus home'}).filter({visible:true})).toBeVisible();
  await expect.poll(()=>header.evaluate(el=>el.scrollWidth<=window.innerWidth+1)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  if(width>=1024){
    await expect(header.getByRole('link',{name:'Wishlist',exact:true})).toBeVisible();
    await expect(header.getByRole('link',{name:/^Cart,/})).toBeVisible();
    await header.getByRole('link',{name:/^Cart,/}).focus();
    await expect(header.getByText('Login to view prices and access your cart.')).toBeVisible();
    await header.getByRole('button',{name:'Scheme & Offers',exact:true}).click();
  } else {
    await header.getByRole('button',{name:'Open menu',exact:true}).click();
    await page.getByRole('link',{name:'Scheme & Offers',exact:true}).click();
  }
  await expect(page).toHaveURL(/\/offers$/);
  await expect(page.getByRole('heading',{name:'Scheme & Offers',exact:true})).toBeVisible();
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


test('Help closes on outside pointer clicks, including non-focusable content, while inside clicks keep it open', async ({page}) => {
  await mockApi(page); await page.goto('/products');
  const help=page.locator('.storefront-help'), popup=page.locator('.storefront-help-popover');
  await help.locator('summary').click(); await expect(popup).toBeVisible();
  await popup.getByText('How can we help?',{exact:true}).click(); await expect(popup).toBeVisible();
  await page.locator('.dot-billboard canvas').click({position:{x:20,y:20}}); await expect(popup).toBeHidden();
  await help.locator('summary').click(); await expect(popup).toBeVisible();
  await page.getByRole('switch',{name:'Dark mode'}).filter({visible:true}).click(); await expect(popup).toBeHidden();
  await help.locator('summary').click(); await page.keyboard.press('Escape'); await expect(popup).toBeHidden();
});

for(const width of [390,1440])test(`billboard scrolls away while the main header and categories remain pinned at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:800});await mockApi(page);
 await page.route('**/api/categories**',route=>route.fulfill({json:{success:true,data:{categories,categoryTree:categories}}}));
 await page.goto('/products');
 // Give the mocked empty catalogue enough document height to test real scrolling.
 // Size the outer page main; the loaded catalogue also contains an inner main.
 await page.locator('main').first().evaluate(el=>el.style.minHeight='2400px');
 const header=page.locator('.storefront-header'),board=page.locator('.storefront-billboard-row');
 const before=await header.boundingBox();expect(before.y).toBeGreaterThanOrEqual(36);expect(before.y).toBeLessThan(45);
 const boardHeight=(await board.boundingBox()).height;
 await page.evaluate(()=>window.scrollTo(0,350));
 await expect.poll(async()=>Math.abs((await header.boundingBox()).y)).toBeLessThan(1);
 expect((await board.boundingBox()).y+boardHeight).toBeLessThan(0);
 const search=header.getByRole('searchbox',{name:'Search products'}).filter({visible:true});await expect(search).toBeInViewport();
 if(width>=1024){const navigation=header.getByRole('navigation',{name:'Product categories'});await expect(navigation).toBeInViewport();}
 await page.evaluate(()=>window.scrollTo(0,0));await expect.poll(async()=>(await header.boundingBox()).y).toBeGreaterThanOrEqual(36);
});
