import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { createRequire } from 'node:module';
import { christmasLottie } from '../fixtures/lottie.js';
import { TOP_LINE_FONT_FAMILIES, DEFAULT_TOP_LINE } from '../../shared/topLine.js';
const defaults = DEFAULT_TOP_LINE;
async function setup(page, { saved = defaults, employee = null } = {}) {
  await mockApi(page); await seedBrowserSession(page, 'admin');
  const state = { saved: { ...saved }, writes: [], fail: false };
  if (employee) await page.route('**/api/admin/access/self', route => route.fulfill({ json: { success: true, data: { access: { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: employee } } } }));
  await page.route('**/api/admin/cms/top-line', route => {
    if (route.request().method() === 'PUT') {
      state.writes.push(route.request().postDataJSON());
      if (state.fail) return route.fulfill({ status: 500, json: { success: false, message: 'Could not save announcement' } });
      state.saved = route.request().postDataJSON();
    }
    return route.fulfill({ json: { success: true, data: { topLine: state.saved } } });
  });
  await page.route('**/api/content/website-settings', route => route.fulfill({ json: { success: true, data: { settings: { topLine: state.saved } } } }));
  return state;
}


const openTab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const board = page => page.getByRole('region', { name: 'Top line announcement', exact: true });
const litPixels = locator => locator.evaluate(canvas => {
 const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
 let count=0; for(let i=0;i<data.length;i+=4) if(data[i+3]>200) count++; // Resting dots are translucent; message dots are solid.
 return count;
});
test('admin saves a circular LED announcement and reloads its appearance settings', async ({page}, testInfo) => {
 const state=await setup(page); await page.goto('/admin/cms/top-line');
 await expect(page.getByRole('heading',{name:'Top Line',exact:true})).toBeVisible();
 await page.getByRole('switch',{name:'Use custom top-line text'}).check();
 await page.getByLabel('Top-line text',{exact:true}).fill('VI NEXUS · New cameras ₹100');
 await openTab(page,'Text style');await page.getByLabel('Text size',{exact:true}).fill('18');
 await openTab(page,'Motion');await page.getByRole('radio',{name:'Scroll sideways'}).check();
 await page.getByRole('radiogroup',{name:'Text speed'}).getByRole('radio',{name:'Slow'}).check();
 await expect(page.getByText('Unsaved changes')).toBeVisible();
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
 await expect(board(page).locator('canvas')).toHaveAttribute('data-scrolling','true');
 await board(page).screenshot({path:testInfo.outputPath('billboard-preview.png')});
 await page.getByRole('button',{name:'Save top line',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Top line saved.');
 expect(state.saved).toMatchObject({enabled:true,text:'VI NEXUS · New cameras ₹100',fontSize:18,textSpeed:'slow'});
 await page.reload(); await expect(page.getByLabel('Top-line text',{exact:true})).toHaveValue(state.saved.text);
 await openTab(page,'Text style');await expect(page.getByLabel('Text size',{exact:true})).toHaveValue('18');
 await page.getByLabel('Text size',{exact:true}).fill('30');await page.getByRole('button',{name:'Discard',exact:true}).click();await expect(page.getByLabel('Text size',{exact:true})).toHaveValue('18');await expect(page.getByText('Unsaved changes')).toHaveCount(0);
 // Tabs follow the arrow-key pattern.
 await page.getByRole('tab',{name:'Text style',exact:true}).focus();await page.keyboard.press('ArrowRight');await expect(page.getByRole('tab',{name:'Motion',exact:true})).toBeFocused();await expect(page.getByRole('tab',{name:'Motion',exact:true})).toHaveAttribute('aria-selected','true');
});
test('billboard replaces welcome for guests and accounts while preserving support actions',async({page})=>{
 await setup(page,{saved:{...defaults,enabled:true,text:'VI NEXUS · Cameras and more',animation:'scroll'}});
 await page.setViewportSize({width:1440,height:900});await page.goto('/');
 await expect(board(page)).toHaveText('VI NEXUS · Cameras and more');
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
 await expect(page.getByLabel('Login status',{exact:true})).toHaveCount(0);
 await page.getByText('Help',{exact:true}).click();
 const support=page.locator('.storefront-support');
 await expect(support.locator('a[href^="tel:"]')).toBeVisible();
 await expect(support.getByText('Visit our store')).toBeVisible();await expect(support.getByText('Chat with us')).toBeVisible();
 await expect(page.locator('.storefront-shopping').getByRole('switch',{name:'Dark mode'})).toBeVisible();
 await seedBrowserSession(page,'account');await page.reload();
 await expect(page.locator('.storefront-welcome')).toHaveCount(0);
 await expect(board(page)).toHaveText('VI NEXUS · Cameras and more');
});
test('long messages fit mobile and remain readable without motion; disabled board has no default greeting',async({page},testInfo)=>{
 const state=await setup(page,{saved:{...defaults,enabled:true,text:'Today’s offers ₹100 · '.repeat(15),animation:'scroll'}});
 for(const width of [1440,390,320]){
 await page.setViewportSize({width,height:844});await page.goto('/');
 await expect(board(page).locator('canvas')).toHaveAttribute('data-scrolling','true');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await board(page).screenshot({path:testInfo.outputPath(`billboard-${width}.png`)});
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(board(page).locator('.dot-billboard-message')).toBeVisible();
 await expect(board(page).locator('canvas')).toHaveAttribute('data-scrolling','false');
 state.saved={...defaults,enabled:false,text:'Hidden announcement'};await page.reload();
 await expect(board(page)).toHaveText('');expect(await litPixels(board(page).locator('canvas'))).toBe(0);
});
test('announcement input stays plain text and failed saves retain edits and permissions',async({page})=>{
 const state=await setup(page,{saved:{...defaults,enabled:true,text:'<img src=x onerror="window.topLineInjected=true">'}});await page.goto('/');
 await expect(board(page)).toHaveText(state.saved.text);await expect(board(page).locator('img')).toHaveCount(0);
 expect(await page.evaluate(()=>window.topLineInjected)).toBeUndefined();
 await page.goto('/admin/cms/top-line');await page.getByLabel('Top-line text',{exact:true}).fill('Keep my message');state.fail=true;
 await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('alert')).toHaveText('Could not save announcement');
 await expect(page.getByLabel('Top-line text',{exact:true})).toHaveValue('Keep my message');
 state.fail=false;await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('status')).toContainText('Top line saved.');
 await setup(page,{saved:state.saved,employee:{'top-line':{read:true,write:false}}});await page.reload();
 await expect(page.getByLabel('Top-line text',{exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Save top line',exact:true})).toBeDisabled();
});

for (const width of [390, 1440]) test(`legacy dark announcement colors stay illuminated in both themes at ${width}px`, async ({ page }, testInfo) => {
 const state = await setup(page, { saved: { ...defaults, enabled: true, text: 'Trueview IP Cameras (Ultra Series) Coming Soon...', textColor: '#000000', animation: 'scroll', fontWeight: 'bold' } });
 await page.setViewportSize({ width, height: 900 });
 await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
 await page.goto('/');
 const canvas = board(page).locator('canvas');
 await expect.poll(() => litPixels(canvas)).toBeGreaterThan(100);
 await expect(board(page)).toHaveCSS('border-radius', '0px');
 await expect(board(page)).toHaveCSS('margin-top', '0px');
 expect(Number(await canvas.getAttribute('data-dot-rows'))).toBeGreaterThanOrEqual(width < 1024 ? 14 : 16);
 await expect(page.locator('.storefront-utility')).toHaveCSS('background-color', 'rgb(246, 248, 251)');
 await board(page).screenshot({path: testInfo.outputPath('legacy-color-light.png')});
 await page.getByRole('switch', { name: 'Dark mode' }).filter({visible:true}).click();
 await expect(page.locator('html')).toHaveClass(/dark/);
 await expect(page.locator('.storefront-utility')).toHaveCSS('background-color', 'rgb(9, 14, 19)');
 await expect.poll(() => litPixels(canvas)).toBeGreaterThan(100);
 await board(page).screenshot({path: testInfo.outputPath('legacy-color-dark.png')});
 state.saved = { ...state.saved, textColor: '#123456' }; await page.reload();
 await expect.poll(() => litPixels(canvas)).toBeGreaterThan(100);
 await page.emulateMedia({ reducedMotion: 'reduce' });
 await expect(board(page).locator('.dot-billboard-message')).toBeVisible();
 await expect(board(page).locator('.dot-billboard-message')).not.toHaveCSS('color','rgb(18, 52, 86)');
 expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

test('admin crops an image into saved dots without any image-host upload',async({page},testInfo)=>{
 const state=await setup(page);let uploads=0;
 await page.route('**/*cloudinary*/**',route=>{uploads++;return route.abort();});
 await page.goto('/admin/cms/top-line');await page.getByRole('switch',{name:'Use custom top-line text'}).check();
 const data=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=120;canvas.height=60;const c=canvas.getContext('2d');c.fillStyle='#ff0000';c.fillRect(0,0,60,60);c.fillStyle='#00aaff';c.fillRect(60,0,60,60);return canvas.toDataURL('image/png').split(',')[1];});
 await openTab(page,'Artwork');await page.getByLabel('Upload billboard image',{exact:true}).setInputFiles({name:'local-art.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
 const crop=page.getByRole('dialog',{name:'Crop billboard artwork'});await expect(crop).toBeVisible();
 await crop.getByLabel('Crop width',{exact:true}).fill('80');await crop.getByRole('button',{name:'Apply crop',exact:true}).click();
 await expect(crop).toHaveCount(0);await page.getByLabel('Artwork description',{exact:true}).fill('Red and blue campaign artwork');
 await openTab(page,'Motion');await page.getByRole('button',{name:'Gather & form',exact:true}).click();
 await expect(board(page)).toBeInViewport({ratio:1});
 await expect(board(page).locator('canvas')).toHaveAttribute('data-preset','assemble');
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
 await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('status')).toContainText('Top line saved.');
 expect(state.saved.graphic.height).toBe(24);expect(state.saved.graphic.pixels.length).toBe(state.saved.graphic.width*24*2);
 expect(Object.keys(state.saved.graphic).sort()).toEqual(['height','palette','pixels','width']);expect(uploads).toBe(0);
 await page.reload();await openTab(page,'Artwork');await expect(page.getByLabel('Artwork description',{exact:true})).toHaveValue('Red and blue campaign artwork');
 await page.goto('/');await expect(board(page)).toHaveText('Red and blue campaign artwork');
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
 await page.waitForTimeout(1900);await board(page).hover();
 await board(page).screenshot({path:testInfo.outputPath('pixel-artwork.png')});
 await page.getByRole('switch',{name:'Dark mode'}).filter({visible:true}).click();
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
 await page.emulateMedia({reducedMotion:'reduce'});await expect(board(page).locator('canvas')).toBeVisible();
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
});

test('emojis retain colored dots, presets animate and reduced motion remains readable',async({page},testInfo)=>{
 const state=await setup(page,{saved:{...defaults,enabled:true,text:'New cameras 🎉 📷 ❤️',motionPreset:'wave'}});
 await page.goto('/');const canvas=board(page).locator('canvas');
 await expect(canvas).toHaveAttribute('data-preset','wave');
 const colored=()=>canvas.evaluate(el=>{const data=el.getContext('2d').getImageData(0,0,el.width,el.height).data;let colors=0;for(let i=0;i<data.length;i+=4)if(data[i+3]>150&&Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2])>25)colors++;return colors;});
 await expect.poll(colored).toBeGreaterThan(20);
 const frame=()=>canvas.evaluate(el=>el.toDataURL());const first=await frame();await expect.poll(frame).not.toBe(first);
 await board(page).hover();await page.waitForTimeout(900);const paused=await frame();await page.waitForTimeout(150);expect(await frame()).toBe(paused);
 await board(page).screenshot({path:testInfo.outputPath('emoji-wave.png')});
 for(const preset of ['assemble','ripple','shimmer']){state.saved={...state.saved,motionPreset:preset};await page.reload();await expect(canvas).toHaveAttribute('data-preset',preset);}
 await page.emulateMedia({reducedMotion:'reduce'});await expect(board(page).locator('.dot-billboard-message')).toBeVisible();await expect(board(page)).toContainText('🎉 📷 ❤️');
 await expect(canvas).toBeHidden();
});

test('idle grid drifts between small and medium dots and typing grows dots into words',async({page},testInfo)=>{
 await setup(page);await page.goto('/admin/cms/top-line');const canvas=board(page).locator('canvas');
 const frame=()=>canvas.evaluate(el=>el.toDataURL());
 const visible=()=>canvas.evaluate(el=>{const d=el.getContext('2d').getImageData(0,0,el.width,el.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>20)n++;return n;});
 expect(await visible()).toBeGreaterThan(5000);expect(await litPixels(canvas)).toBe(0);
 const idle=await frame();await expect.poll(frame).not.toBe(idle);
 await board(page).screenshot({path:testInfo.outputPath('idle.png')});
 // The preview responds even before the message is published.
 await page.getByLabel('Top-line text',{exact:true}).pressSequentially('HELLO',{delay:40});
 await page.waitForTimeout(800);const word=await litPixels(canvas);expect(word).toBeGreaterThan(400);
 await board(page).screenshot({path:testInfo.outputPath('hello.png')});
 await page.getByLabel('Top-line text',{exact:true}).fill('HELLO WORLD');await page.waitForTimeout(800);
 expect(await litPixels(canvas)).toBeGreaterThan(word*1.5);
 await page.getByLabel('Top-line text',{exact:true}).fill('');
 await expect.poll(()=>litPixels(canvas)).toBe(0);
});
test('reduced motion shows a still dot grid when there is no message',async({page})=>{
 await setup(page);await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 const canvas=board(page).locator('canvas');await expect(canvas).toBeVisible();
 const frame=()=>canvas.evaluate(el=>el.toDataURL());const first=await frame();await page.waitForTimeout(300);expect(await frame()).toBe(first);
 expect((await board(page).boundingBox()).height).toBe(40);
});

test('every font setting visibly changes the dots and is saved',async({page},testInfo)=>{
 test.setTimeout(60_000);
 const state=await setup(page,{saved:{...defaults,enabled:true,text:'Merry Sale 2026'}});await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/admin/cms/top-line');
 const canvas=board(page).locator('canvas');
 // Compare only solid message dots; the resting dots always drift.
 const shape=()=>canvas.evaluate(el=>{const d=el.getContext('2d').getImageData(0,0,el.width,el.height).data;let s='';for(let i=3;i<d.length;i+=4)s+=d[i]>200?1:0;return s;});
 const settled=async()=>{await page.waitForTimeout(1100);return shape();};
 await openTab(page,'Text style');const seen=new Set();
 for(const font of TOP_LINE_FONT_FAMILIES){
  await page.getByRole('group',{name:'Font family'}).getByRole('button',{name:font.label,exact:true}).click();
  seen.add(await settled());await board(page).screenshot({path:testInfo.outputPath(`font-${font.value}.png`)});
  if(font.value!=='theme')expect(await page.evaluate(css=>document.fonts.check(`500 20px ${css.split(',')[0]}`),font.css)).toBe(true);
 }
 expect(seen.size).toBe(TOP_LINE_FONT_FAMILIES.length);
 await page.getByRole('button',{name:'Modern',exact:true}).click();let previous=await settled();
 for(const label of ['Bold','Italic','Underline']){await page.getByRole('button',{name:label,exact:true}).click();const next=await settled();expect(next).not.toBe(previous);previous=next;}
 const lit=await litPixels(canvas);await page.getByLabel('Text size',{exact:true}).fill('32');await settled();expect(await litPixels(canvas)).toBeGreaterThan(lit*1.3);
 await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('status')).toContainText('Top line saved.');
 expect(state.saved).toMatchObject({fontFamily:'sans',fontWeight:'bold',fontStyle:'italic',underline:true,fontSize:32});
});

const { zipSync, strToU8 } = createRequire(new URL('../../frontend/package.json', import.meta.url))('fflate');
const strip=page=>page.locator('.top-line-animation');
async function animations(page){
 const files={};let count=0;
 await page.route('**/api/admin/cms/top-line/animations',route=>{const id=String(++count).repeat(64);files[id]=route.request().postData();return route.fulfill({status:201,json:{success:true,data:{animation:{id}}}});});
 await page.route('**/api/content/top-line-animations/*',route=>{const data=files[route.request().url().split('/').at(-1)];return data?route.fulfill({contentType:'application/json',body:data}):route.fulfill({status:404,json:{success:false,message:'Animation not found.'}});});
 return files;
}
test('admin uploads Lottie files that animate in a slim line on the website',async({page},testInfo)=>{
 const state=await setup(page),files=await animations(page);await page.goto('/admin/cms/top-line');await openTab(page,'Animation line');
 const input=page.getByLabel('Upload Lottie animations',{exact:true});
 await expect(strip(page)).toHaveCount(0);await expect(page.getByRole('switch',{name:'Show animation line'})).toBeDisabled();
 await input.setInputFiles({name:'notes.json',mimeType:'application/json',buffer:Buffer.from('{"hello":1}')});
 await expect(page.getByRole('alert')).toContainText('not a valid Lottie');expect(Object.keys(files)).toHaveLength(0);
 await input.setInputFiles([{name:'tree.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(christmasLottie()))},
  {name:'red tree.lottie',mimeType:'application/zip',buffer:Buffer.from(zipSync({'manifest.json':strToU8('{}'),'animations/red.json':strToU8(JSON.stringify(christmasLottie({color:[.8,.1,.15]})))}))}]);
 await expect(page.getByRole('list',{name:'Uploaded animations'}).getByRole('listitem')).toHaveCount(2);await expect(strip(page)).toHaveAttribute('data-ready','2');
 await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('status')).toContainText('Top line saved.');
 expect(state.saved.lottie).toMatchObject({enabled:true,height:24,layout:'repeat',animations:[{name:'tree'},{name:'red tree'}]});
 const drawn=()=>strip(page).locator('canvas').evaluate(el=>{const d=el.getContext('2d').getImageData(0,0,el.width,el.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>200)n++;return n;});
 const frame=()=>strip(page).locator('canvas').evaluate(el=>el.toDataURL());
 for(const [width,layout] of [[1440,'repeat'],[390,'repeat'],[1440,'travel-right'],[1440,'center']]){
  state.saved={...state.saved,lottie:{...state.saved.lottie,layout}};await page.setViewportSize({width,height:800});await page.goto('/');
  await expect(strip(page)).toHaveAttribute('data-ready','2');await expect.poll(drawn).toBeGreaterThan(100);
  const first=await frame();await expect.poll(frame).not.toBe(first);
  const row=await page.locator('.storefront-billboard-row').boundingBox();expect(row.height).toBeLessThanOrEqual(66);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.locator('.storefront-billboard-row').screenshot({path:testInfo.outputPath(`strip-${layout}-${width}.png`)});
 }
 await page.emulateMedia({reducedMotion:'reduce'});await page.reload();await expect(strip(page)).toHaveAttribute('data-ready','2');await expect.poll(drawn).toBeGreaterThan(100);
 const still=await frame();await page.waitForTimeout(300);expect(await frame()).toBe(still);
 for(const id of Object.keys(files))delete files[id];await page.reload();await expect(strip(page)).toBeHidden();
});
test('removing every animation hides the line and keeps the top line usable',async({page})=>{
 const state=await setup(page,{saved:{...defaults,lottie:{...defaults.lottie,enabled:true,animations:[{id:'a'.repeat(64),name:'tree'}]}}});const files=await animations(page);files['a'.repeat(64)]=JSON.stringify(christmasLottie());
 await page.goto('/admin/cms/top-line');await expect(strip(page)).toHaveAttribute('data-ready','1');await openTab(page,'Animation line');
 await page.getByRole('button',{name:'Remove tree',exact:true}).click();await expect(strip(page)).toHaveCount(0);
 await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('status')).toContainText('Top line saved.');
 expect(state.saved.lottie).toMatchObject({enabled:false,animations:[]});
});

for (const [role, extra, greeting] of [['customer', {}, 'Welcome Asha Rao'], ['installer', {}, 'Welcome Asha Rao'], ['dealer', { companyName: 'Shah Traders', dealerStatus: 'approved' }, 'Welcome Shah Traders - Asha Rao']]) test(`${role} is welcomed by name until the admin saves a message`, async ({ page }, testInfo) => {
  const state = await setup(page); await seedBrowserSession(page, 'account');
  const user = { _id: '507f1f77bcf86cd799439011', role, name: 'Asha Rao', fullName: 'Asha Rao', phone: '9876543210', email: 'asha@example.test', accountStatus: 'active', ...extra };
  await page.route('**/api/auth/refresh-token', route => route.fulfill({ json: { success: true, data: { accessToken: 'e2e-access', refreshToken: 'customer-refresh', user, session: { expiresAt: new Date(Date.now() + 86400000).toISOString() } } } }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: { success: true, data: { user } } }));
  await page.goto('/');
  await expect(board(page).locator('.dot-billboard-message')).toHaveText(greeting);
  await expect(board(page)).toHaveAttribute('data-clarity-mask', 'true');
  await expect.poll(() => litPixels(board(page).locator('canvas'))).toBeGreaterThan(20);
  await board(page).screenshot({ path: testInfo.outputPath('greeting.png') });
  state.saved = { ...defaults, enabled: true, text: 'Festive sale' }; await page.reload();
  await expect(board(page).locator('.dot-billboard-message')).toHaveText('Festive sale');
  await expect(board(page)).not.toHaveAttribute('data-clarity-mask', 'true');
});

for (const included of [true, false]) test(`animations appear promptly on the homepage when the page ${included ? 'includes' : 'omits'} the top line, without waiting for a slow file`, async ({ page }) => {
  const [quick, slow] = ['a'.repeat(64), 'b'.repeat(64)];
  const topLine = { ...defaults, lottie: { ...defaults.lottie, enabled: true, animations: [{ id: slow, name: 'slow' }, { id: quick, name: 'quick' }] } };
  await setup(page, { saved: topLine }); const files = await animations(page); files[quick] = files[slow] = JSON.stringify(christmasLottie());
  let release; const held = new Promise(resolve => { release = resolve; });
  await page.route(`**/api/content/top-line-animations/${slow}`, async route => { await held; await route.fallback(); });
  await page.route(url => url.pathname === '/', async route => {
    const response = await route.fetch(), startup = { version: 1, createdAt: Date.now(), settings: { websiteName: 'VI Nexus', ...(included ? { topLine } : {}) }, theme: null, grid: null };
    await route.fulfill({ response, body: (await response.text()).replace('</head>', `<script id="storefront-startup" type="application/json">${JSON.stringify(startup)}</script></head>`) });
  });
  await page.goto('/');
  await expect(strip(page)).toHaveAttribute('data-ready', '1', { timeout: 7000 });
  release(); await expect(strip(page)).toHaveAttribute('data-ready', '2');
});
