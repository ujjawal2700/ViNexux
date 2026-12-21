import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { DEFAULT_TOP_LINE } from '../../shared/topLine.js';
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


const board = page => page.getByRole('region', { name: 'Top line announcement', exact: true });
const litPixels = locator => locator.evaluate(canvas => {
 const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
 let count=0; for(let i=0;i<data.length;i+=4) if(data[i+3]>100) count++;
 return count;
});
test('admin saves a circular LED announcement and reloads its appearance settings', async ({page}, testInfo) => {
 const state=await setup(page); await page.goto('/admin/cms/top-line');
 await expect(page.getByRole('heading',{name:'Dot-Matrix Billboard'})).toBeVisible();
 await page.getByRole('switch',{name:'Use custom top-line text'}).check();
 await page.getByLabel('Top-line text',{exact:true}).fill('VI NEXUS · New cameras ₹100');
 await page.getByLabel('Text movement',{exact:true}).selectOption('scroll');
 await page.getByLabel('Font size (px)',{exact:true}).selectOption('18');
 await page.getByLabel('Text speed',{exact:true}).selectOption('slow');
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
 await expect(board(page).locator('canvas')).toHaveAttribute('data-scrolling','true');
 await board(page).screenshot({path:testInfo.outputPath('billboard-preview.png')});
 await page.getByRole('button',{name:'Save top line',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Top line saved.');
 expect(state.saved).toMatchObject({enabled:true,text:'VI NEXUS · New cameras ₹100',fontSize:18,textSpeed:'slow'});
 await page.reload(); await expect(page.getByLabel('Top-line text',{exact:true})).toHaveValue(state.saved.text);
 await expect(page.getByLabel('Font size (px)',{exact:true})).toHaveValue('18');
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
 expect(Number(await canvas.getAttribute('data-dot-pitch'))).toBeGreaterThan(3.3);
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
 await page.getByLabel('Upload billboard image',{exact:true}).setInputFiles({name:'local-art.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
 const crop=page.getByRole('dialog',{name:'Crop billboard artwork'});await expect(crop).toBeVisible();
 await crop.getByLabel('Crop width',{exact:true}).fill('80');await crop.getByRole('button',{name:'Apply crop',exact:true}).click();
 await expect(crop).toHaveCount(0);await page.getByLabel('Artwork description',{exact:true}).fill('Red and blue campaign artwork');
 await page.getByRole('button',{name:'Gather & form',exact:true}).click();
 await expect(board(page).locator('canvas')).toHaveAttribute('data-preset','assemble');
 await expect.poll(()=>litPixels(board(page).locator('canvas'))).toBeGreaterThan(100);
 await page.getByRole('button',{name:'Save top line',exact:true}).click();await expect(page.getByRole('status')).toContainText('Top line saved.');
 expect(state.saved.graphic.height).toBe(24);expect(state.saved.graphic.pixels.length).toBe(state.saved.graphic.width*24*2);
 expect(Object.keys(state.saved.graphic).sort()).toEqual(['height','palette','pixels','width']);expect(uploads).toBe(0);
 await page.reload();await expect(page.getByLabel('Artwork description',{exact:true})).toHaveValue('Red and blue campaign artwork');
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
 await board(page).hover();const paused=await frame();await page.waitForTimeout(150);expect(await frame()).toBe(paused);
 await board(page).screenshot({path:testInfo.outputPath('emoji-wave.png')});
 for(const preset of ['assemble','ripple','shimmer']){state.saved={...state.saved,motionPreset:preset};await page.reload();await expect(canvas).toHaveAttribute('data-preset',preset);}
 await page.emulateMedia({reducedMotion:'reduce'});await expect(board(page).locator('.dot-billboard-message')).toBeVisible();await expect(board(page)).toContainText('🎉 📷 ❤️');
 await expect(canvas).toBeHidden();
});
