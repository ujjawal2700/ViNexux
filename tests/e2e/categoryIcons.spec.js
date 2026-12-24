import {test,expect} from '@playwright/test';
import {auditDarkAppearance} from '../helpers/darkAudit.js';
import {mockApi,seedBrowserSession} from './mockApi.js';

test('admin previews an icon locally, saves it, and restores the default',async({page})=>{
 await mockApi(page);await seedBrowserSession(page,'admin');
 let rows=[];let uploads=0;const saved=[];
 await page.route('**/api/admin/categories**',async route=>{
  const request=route.request();const path=new URL(request.url()).pathname;
  if(path.endsWith('/image')){uploads++;return route.fulfill({json:{success:true,data:{url:'https://example.com/router.svg'}}});}
  if(request.method()==='GET')return route.fulfill({json:{success:true,data:{categories:rows}}});
  const body=request.postDataJSON();saved.push(body);rows=[{...body,_id:'507f1f77bcf86cd799439001'}];
  return route.fulfill({json:{success:true,data:{category:rows[0]}}});
 });
 await page.goto('/admin/categories/header');
 await page.getByRole('button',{name:'Add Header Department',exact:true}).click();
 await page.getByPlaceholder('e.g. Desktop Computers, Laptops, Security Systems').fill('Router');
 await page.getByLabel('Header category icon', {exact:true}).setInputFiles({name:'router.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>')});
 await expect(page.getByText('Selected: router.svg',{exact:true})).toBeVisible();expect(uploads).toBe(0);
 await page.getByRole('button',{name:'Create Header Category',exact:true}).click();
 await expect.poll(()=>saved.length).toBe(1);expect(uploads).toBe(1);expect(saved[0].icon).toBe('https://example.com/router.svg');
 await page.getByTitle('Edit Header Category',{exact:true}).click();
 await page.getByRole('button',{name:'Restore default icon',exact:true}).click();
 await page.getByRole('button',{name:'Save Changes',exact:true}).click();
 await expect.poll(()=>saved.length).toBe(2);expect(saved[1].icon).toBe('');expect(uploads).toBe(1);
});

const parent='507f1f77bcf86cd799439001',mainId='507f1f77bcf86cd799439002';
for(const [level,path,add,name,create,edit] of [['Main','main',/Add Main/,/Main Category Name/,/^Create Main/,/Edit Main/],['Sub','sub',/Add Sub/,/Subcategory Name/,/^Create Sub/,/Edit Sub/]])test(`admin uploads and restores a ${level.toLowerCase()} category icon`,async({page})=>{
 await mockApi(page);await seedBrowserSession(page,'admin');const saved=[],base=[{_id:parent,name:'Networking',slug:'networking',parentId:null,categoryType:'header',isActive:true},{_id:mainId,name:'Switches',slug:'switches',parentId:parent,categoryType:'main',isActive:true}];let rows=base,uploads=0;
 await page.route('**/api/admin/categories**',route=>{
  const request=route.request();if(new URL(request.url()).pathname.endsWith('/image')){uploads++;return route.fulfill({json:{success:true,data:{url:'/icon-test/new.svg'}}});}
  if(request.method()==='GET')return route.fulfill({json:{success:true,data:{categories:rows}}});
  const body=request.postDataJSON();saved.push(body);rows=[...base,{...body,_id:'507f1f77bcf86cd799439009',categoryType:path}];return route.fulfill({json:{success:true,data:{category:rows.at(-1)}}});
 });
 await page.route('**/icon-test/*',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>'}));
 await page.goto(`/admin/categories/${path}`);await page.getByRole('button',{name:add}).first().click();const dialog=page.getByRole('dialog');
 await dialog.getByRole('combobox').or(dialog.getByRole('button',{name:/select/i})).first().click();await page.getByRole('menuitem').or(page.getByRole('option')).filter({hasText:/Networking|Switches/}).first().click();
 await dialog.getByLabel(name).or(dialog.locator('input[type=text]').first()).first().fill('PoE Switch');
 await dialog.getByLabel(`${level} category icon`,{exact:true}).setInputFiles({name:'poe.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')});expect(uploads).toBe(0);
 await dialog.getByRole('button',{name:create}).click();await expect.poll(()=>saved.length).toBe(1);expect(saved[0]).toMatchObject({name:'PoE Switch',icon:'/icon-test/new.svg'});
 const row=page.locator('tbody tr').filter({hasText:'PoE Switch'});await expect(row.locator('img.header-category-icon')).toHaveAttribute('src','/icon-test/new.svg');
 await row.getByTitle(edit).click();await dialog.getByRole('button',{name:'Restore default icon',exact:true}).click();await dialog.getByRole('button',{name:/^Save/}).click();
 await expect.poll(()=>saved.length).toBe(2);expect(saved[1].icon).toBe('');expect(uploads).toBe(1);
});

// Wide, tall, solid black, missing and absent icons must all keep names aligned.
const c=(n,name,parentId,icon)=>({_id:`60f1f77bcf86cd7994390${String(n).padStart(3,'0')}`,name,slug:name.toLowerCase().replace(/\W+/g,'-'),parentId,isActive:true,icon});
const net=c(1,'Networking',null),sw=c(2,'Network Switches',net._id,'/icon-test/wide.svg'),ap=c(3,'Access Points',net._id),cable=c(4,'Structured Cabling and Fibre Accessories',net._id,'/icon-test/tall.svg');
const tree=[net,sw,ap,cable,c(5,'PoE Switches',sw._id,'/icon-test/black.svg'),c(6,'Managed Gigabit Switches with Fibre Uplink Ports',sw._id),c(7,'Desktop Switches',sw._id,'/icon-test/missing.svg'),c(8,'Indoor',ap._id),c(9,'Outdoor',ap._id),c(10,'Patch Panels',net._id,'/icon-test/wide.svg'),c(11,'Racks',net._id),c(12,'Storage',null,'/icon-test/black.svg'),c(13,'Hard Disks',cable._id)];
async function store(page,scheme,width){
 await page.emulateMedia({colorScheme:scheme,reducedMotion:'reduce'});await page.setViewportSize({width,height:850});await mockApi(page);await seedBrowserSession(page,'storefront');
 await page.route('**/api/categories**',route=>route.fulfill({json:{success:true,data:{categories:tree,categoryTree:tree}}}));
 const shapes={wide:[300,60],tall:[60,300],black:[100,100]};
 await page.route('**/icon-test/*',route=>{const [w,h]=shapes[route.request().url().split('/').at(-1).replace('.svg','')]||[];return w?route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="10"/></svg>`}):route.fulfill({status:404,body:''});});
 await page.goto('/products');
}
for(const [scheme,width] of [['light',1440],['dark',1440],['light',1024]])test(`popup icons and names stay aligned in ${scheme} at ${width}px`,async({page},info)=>{
 await store(page,scheme,width);const nav=page.getByRole('navigation',{name:'Product categories'});
 const style=await nav.evaluate(el=>['.catalog-category','.catalog-trending','.catalog-brand-trigger'].map(q=>{const s=getComputedStyle(el.querySelector(q));return [s.fontWeight,s.fontSize,s.letterSpacing,s.color].join();}));
 expect(new Set(style).size).toBe(1);expect(style[0]).toMatch(/^400,/);
 await nav.getByRole('link',{name:'Networking',exact:true}).hover();const popup=page.locator('.catalog-popup');await expect(popup).toBeVisible();await expect(popup.locator('img')).toHaveCount(4);
 await expect(popup.locator('.catalog-group').filter({hasText:'Indoor'}).locator('li .catalog-mark')).toHaveCount(0);
 const rows=await popup.locator('.catalog-group-title, li>a, .catalog-tile').evaluateAll(els=>els.filter(el=>el.querySelector('.catalog-mark,.catalog-tile-icon')).map(el=>{const box=el.getBoundingClientRect(),mark=el.querySelector('.catalog-mark,.catalog-tile-icon').getBoundingClientRect(),text=el.querySelector('span:not(.catalog-mark):not(.catalog-tile-icon),strong').getBoundingClientRect(),art=el.querySelector('svg,img').getBoundingClientRect();return {kind:el.tagName+el.className+(el.closest('li')?'sub':''),gap:Math.round(text.left-mark.left),square:Math.round(mark.width-mark.height),centre:Math.abs((mark.top+mark.height/2)-(text.top+text.height/2)),inside:art.left>=mark.left-1&&art.right<=mark.right+1&&art.top>=mark.top-1&&art.bottom<=mark.bottom+1,fits:text.right<=box.right+1};}));
 expect(rows.length).toBe(8);for(const row of rows){expect(row).toMatchObject({square:0,inside:true,fits:true});expect(row.centre).toBeLessThan(2);}
 for(const kind of new Set(rows.map(row=>row.kind)))expect(new Set(rows.filter(row=>row.kind===kind).map(row=>row.gap)).size).toBe(1);
 if(scheme==='dark')expect((await page.evaluate(auditDarkAppearance,['.header-category-icon-upload'])).filter(issue=>issue.type==='contrast')).toEqual([]);
 await page.screenshot({path:info.outputPath('popup.png')});if(process.env.AUDIT_OUT)await page.screenshot({path:`${process.env.AUDIT_OUT}/pop_${scheme}_${width}.png`});
});
test('phone menu shows the category icons beside aligned names',async({page})=>{
 await store(page,'dark',360);await page.getByRole('button',{name:/menu/i}).first().click();const drawer=page.locator('body');await drawer.locator('summary').filter({hasText:'Networking'}).click();
 const link=drawer.getByRole('link',{name:'PoE Switches',exact:true});await expect(link.locator('img')).toBeVisible();const xs=await drawer.locator('a:has(.catalog-mark) > span:last-child').evaluateAll(els=>els.map(el=>el.getBoundingClientRect()).map(box=>[Math.round(box.left),box.right<=innerWidth]));
 expect(xs.every(([,fits])=>fits)).toBe(true);expect(new Set(xs.map(([x])=>x)).size).toBe(2);if(process.env.AUDIT_OUT)await page.screenshot({path:`${process.env.AUDIT_OUT}/pop_phone.png`});
});
