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
const message = page => board(page).locator('.top-line-text').first();
const left = page => message(page).evaluate(node => node.getBoundingClientRect().x);
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('admin writes a plain message, saves it and it shows on the website', async ({ page }, testInfo) => {
  const state = await setup(page); await page.goto('/admin/cms/top-line');
  await expect(page.getByRole('heading', { name: 'Top Line', exact: true })).toBeVisible();
  // The preview tells the truth while the switch is off: customers see their welcome.
  await expect(message(page)).toHaveText('Welcome Customer Name');
  await expect(page.getByRole('tab', { name: 'Artwork' })).toHaveCount(0);
  await page.getByRole('switch', { name: 'Use custom top-line text' }).check();
  await expect(page.getByRole('button', { name: 'Save top line', exact: true })).toBeDisabled();
  await page.getByLabel('Top-line text', { exact: true }).fill('New cameras ₹100 🎉');
  await expect(message(page)).toHaveText('New cameras ₹100 🎉');
  await openTab(page, 'Motion'); await page.getByRole('radio', { name: 'Scroll sideways' }).check();
  await page.getByRole('radiogroup', { name: 'Text speed' }).getByRole('radio', { name: 'Slow' }).check();
  await expect(board(page)).toHaveAttribute('data-scrolling', 'true');
  await page.getByRole('button', { name: 'Save top line', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Top line saved.');
  expect(state.saved).toMatchObject({ enabled: true, text: 'New cameras ₹100 🎉', animation: 'scroll', textSpeed: 'slow' });
  await page.reload(); await expect(page.getByLabel('Top-line text', { exact: true })).toHaveValue(state.saved.text);
  await openTab(page, 'Text style'); await page.getByLabel('Text size', { exact: true }).fill('30');
  await expect(page.getByText('Unsaved changes')).toBeVisible(); await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page.getByLabel('Text size', { exact: true })).toHaveValue('16'); await expect(page.getByText('Unsaved changes')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Text style', exact: true }).focus(); await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Motion', exact: true })).toBeFocused();
  await page.goto('/'); await expect(message(page)).toHaveText('New cameras ₹100 🎉');
  await expect(board(page).locator('canvas, img, svg')).toHaveCount(0);
  await board(page).screenshot({ path: testInfo.outputPath('message.png') });
});

for (const width of [390, 1440]) test(`the bar is plain, slim and follows light and dark mode at ${width}px`, async ({ page }, testInfo) => {
  await setup(page, { saved: { ...defaults, enabled: true, text: 'Free delivery this week', textColor: '#000000' } });
  await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ colorScheme: 'light' }); await page.goto('/');
  await expect(message(page)).toHaveText('Free delivery this week');
  await expect(board(page)).toHaveCSS('background-image', 'none'); await expect(board(page)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(message(page)).toHaveCSS('color', 'rgb(0, 0, 0)'); await expect(board(page)).toHaveAttribute('data-scrolling', 'false');
  const box = await board(page).boundingBox(); expect(box).toMatchObject({ x: 0, y: 0, width, height: width < 1024 ? 36 : 40 });
  const text = await message(page).boundingBox(); expect(Math.abs(text.x + text.width / 2 - width / 2)).toBeLessThan(2);
  await page.screenshot({ path: testInfo.outputPath('light.png') });
  await page.getByRole('switch', { name: 'Dark mode' }).filter({ visible: true }).click(); await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(board(page)).toHaveCSS('background-color', 'rgb(28, 34, 48)');
  // Black would vanish on the dark bar, so it is lifted until it is readable.
  expect(await message(page).evaluate(node => Number(getComputedStyle(node).color.match(/\d+/)[0]))).toBeGreaterThan(110);
  await page.screenshot({ path: testInfo.outputPath('dark.png') });
});

test('a message wider than the screen scrolls, pauses on hover and wraps without motion', async ({ page }, testInfo) => {
  await setup(page, { saved: { ...defaults, enabled: true, text: 'Today’s offers ₹100 · '.repeat(15).trim() } });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 }); await page.goto('/');
    await expect(board(page)).toHaveAttribute('data-scrolling', 'true');
    const start = await left(page); await expect.poll(() => left(page)).toBeLessThan(start - 5); expect(await fits(page)).toBe(true);
    await board(page).hover(); const paused = await left(page); await page.waitForTimeout(250); expect(await left(page)).toBe(paused); await page.mouse.move(0, 500);
  }
  // The second copy follows directly behind the first, so the loop has no jump.
  const [first, second] = await board(page).locator('.top-line-copy').evaluateAll(copies => copies.map(copy => copy.getBoundingClientRect()).map(({ x, width }) => ({ x, width })));
  expect(Math.abs(first.x + first.width - second.x)).toBeLessThan(1); expect(Math.abs(first.width - second.width)).toBeLessThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' }); const still = await left(page); await page.waitForTimeout(250); expect(await left(page)).toBe(still);
  await expect(board(page).locator('.top-line-copy:visible')).toHaveCount(1); expect((await message(page).boundingBox()).width).toBeLessThanOrEqual(320); expect(await fits(page)).toBe(true);
  await board(page).screenshot({ path: testInfo.outputPath('wrapped.png') });
});

test('visitors who are not signed in are welcomed to the store; a saved message replaces it', async ({ page }) => {
  const state = await setup(page); await page.goto('/');
  await expect(message(page)).toHaveText('Welcome to VI Nexus'); await expect(board(page)).not.toHaveAttribute('data-clarity-mask', 'true');
  state.saved = { ...defaults, enabled: true, text: 'Festive sale' }; await page.reload(); await expect(message(page)).toHaveText('Festive sale');
  await expect(page.getByLabel('Login status', { exact: true })).toHaveCount(0);
  await page.getByText('Help', { exact: true }).click(); await expect(page.locator('.storefront-support a[href^="tel:"]')).toBeVisible();
});

test('settings saved by the old dot-grid line still show and can be saved again', async ({ page }) => {
  const old = { enabled: true, text: 'Old message', animation: 'static', textSpeed: 'normal', textColor: '', textIntensity: 100, fontSize: 12, fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false,
    effect: 'rain', effectSpeed: 'fast', effectDensity: 'dense', motionPreset: 'wave', graphicLabel: 'Art', graphic: { width: 1, height: 1, palette: ['#ff0000'], pixels: '00' }, lottie: defaults.lottie };
  const state = await setup(page, { saved: old }); await page.goto('/');
  await expect(message(page)).toHaveText('Old message'); await expect(message(page)).toHaveCSS('font-size', '16px');
  await page.goto('/admin/cms/top-line'); await page.getByLabel('Top-line text', { exact: true }).fill('Updated'); await page.getByRole('button', { name: 'Save top line', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Top line saved.'); expect(Object.keys(state.writes[0]).sort()).toEqual(Object.keys(defaults).sort());
});

test('announcement input stays plain text and failed saves retain edits and permissions',async({page})=>{
 const state=await setup(page,{saved:{...defaults,enabled:true,text:'<img src=x onerror="window.topLineInjected=true">'}});await page.goto('/');
 await expect(message(page)).toHaveText(state.saved.text);await expect(board(page).locator('img')).toHaveCount(0);
 expect(await page.evaluate(()=>window.topLineInjected)).toBeUndefined();
 await page.goto('/admin/cms/top-line');await page.getByLabel('Top-line text',{exact:true}).fill('Keep my message');state.fail=true;
 await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('alert')).toHaveText('Could not save announcement');
 await expect(page.getByLabel('Top-line text',{exact:true})).toHaveValue('Keep my message');
 state.fail=false;await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('status')).toContainText('Top line saved.');
 await setup(page,{saved:state.saved,employee:{'top-line':{read:true,write:false}}});await page.reload();
 await expect(page.getByLabel('Top-line text',{exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Save top line',exact:true})).toBeDisabled();
});

test('every typeface loads and every text style shows in the preview and is saved', async ({ page }, testInfo) => {
  const state = await setup(page, { saved: { ...defaults, enabled: true, text: 'Merry Sale 2026' } }); await page.goto('/admin/cms/top-line'); await openTab(page, 'Text style');
  await page.locator('#top-line-panel-style').screenshot({ path: testInfo.outputPath('fonts.png') });
  for (const font of TOP_LINE_FONT_FAMILIES) {
    await page.getByRole('group', { name: 'Font family' }).getByRole('button', { name: font.label, exact: true }).click();
    if (font.value === 'theme') continue;
    const family = font.css.split(',')[0]; await expect.poll(() => message(page).evaluate(node => getComputedStyle(node).fontFamily.replaceAll('"', ''))).toBe(font.css.replaceAll('"', ''));
    for (const weight of [font.regular, font.bold]) expect(await page.evaluate(([face, sample]) => document.fonts.load(face, sample).then(loaded => loaded.length), [`${weight} 20px ${family}`, 'Sale']), font.label).toBeGreaterThan(0);
  }
  for (const family of ['Baloo 2', 'Tiro Devanagari Hindi']) expect(await page.evaluate(name => document.fonts.load(`500 20px "${name}"`, 'सेल').then(loaded => loaded.length), family)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Modern', exact: true }).click();
  for (const label of ['Bold', 'Italic', 'Underline', 'Capital letters']) await page.getByRole('button', { name: label, exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Letter spacing' }).getByRole('radio', { name: 'Extra wide' }).check();
  await page.getByLabel('Text size', { exact: true }).fill('20'); await page.getByLabel('Announcement text color', { exact: true }).fill('#1144aa');
  for (const [property, value] of Object.entries({ 'font-weight': '800', 'font-style': 'italic', 'text-transform': 'uppercase', 'letter-spacing': '2.8px', 'text-decoration-line': 'underline', 'font-size': '20px', color: 'rgb(17, 68, 170)' })) await expect(message(page)).toHaveCSS(property, value);
  await page.getByRole('button', { name: 'Save top line', exact: true }).click(); await expect(page.getByRole('status')).toContainText('Top line saved.');
  expect(state.saved).toMatchObject({ fontFamily: 'sans', fontWeight: 'bold', fontStyle: 'italic', underline: true, uppercase: true, letterSpacing: 'wider', fontSize: 20, textColor: '#1144aa' });
  for (const width of [1440, 390]) { await page.setViewportSize({ width, height: 900 }); expect(await fits(page)).toBe(true); await page.screenshot({ path: testInfo.outputPath(`editor-${width}.png`) }); }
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
  const row=await page.locator('.storefront-top-line').boundingBox();expect(row.height).toBeLessThanOrEqual(66);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.locator('.storefront-top-line').screenshot({path:testInfo.outputPath(`strip-${layout}-${width}.png`)});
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
  await expect(message(page)).toHaveText(greeting);
  await expect(board(page)).toHaveAttribute('data-clarity-mask', 'true');
  await board(page).screenshot({ path: testInfo.outputPath('greeting.png') });
  state.saved = { ...defaults, enabled: true, text: 'Festive sale' }; await page.reload();
  await expect(message(page)).toHaveText('Festive sale');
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
