import { test, expect } from '@playwright/test';
import { mockApi, seedBrowserSession } from './mockApi.js';
import { presetConfig } from '../../shared/seasonalThemes.js';
const id='507f1f77bcf86cd799439011', otherId='507f1f77bcf86cd799439022';
for(const width of [1440,390]) test(`theme studio groups design controls, expands previews and schedules in India time at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await mockApi(page);await seedBrowserSession(page,'admin');
 let current={_id:id,name:'Winter storefront',preset:'christmas',draft:presetConfig('christmas'),schedule:{enabled:false,startAt:null,endAt:null,priority:0},revision:0,history:[]};
 const other={_id:otherId,name:'Eid storefront',preset:'eid',draft:presetConfig('eid'),revision:0,history:[]};
 const writes=[],actions=[];
 const active={id:null,name:'Store default',config:presetConfig()};
 await page.route('**/api/content/theme',route=>route.fulfill({json:{success:true,data:{theme:active}}}));
 await page.route('**/api/admin/cms/themes**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname;let data;
  if(path.endsWith('/themes'))data={themes:[current,other],active};
  else if(path.endsWith('/publish')){actions.push('publish');current={...current,published:structuredClone(current.draft),revision:current.revision+1};data={theme:current};}
  else if(path.endsWith('/reset')){actions.push(request.postDataJSON());data={active};}
  else {if(request.method()==='PUT'){const body=request.postDataJSON();writes.push(body);current={...current,...body,revision:current.revision+1};}data={theme:current};}
  return route.fulfill({json:{success:true,data}});
 });
 await page.goto(`/admin/cms/themes/${id}`);await expect(page.getByRole('button',{name:'Use Christmas theme',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByLabel('Announcement',{exact:true}).fill('Year-end rewards are here');
 await page.locator('.theme-studio').screenshot({path:test.info().outputPath('theme-workspace.png')});
 await page.getByRole('navigation',{name:'Theme editor sections'}).getByRole('button',{name:'Design',exact:true}).click();
 await expect(page.getByLabel('Font family',{exact:true})).toBeVisible();
 await page.getByLabel('Font family',{exact:true}).selectOption('serif');
 await page.getByRole('tab',{name:'Background',exact:true}).click();await expect(page.getByLabel('Font family',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Pattern spacing',{exact:true})).toBeDisabled();
 await page.getByLabel('Uploaded background display',{exact:true}).selectOption('cover');await expect(page.getByLabel('Background tile size',{exact:true})).toBeDisabled();
 await page.getByRole('tab',{name:'Header & footer',exact:true}).click();await page.getByLabel('Announcement style',{exact:true}).selectOption('outline');
 const preview=page.frameLocator('iframe[title="Seasonal theme storefront preview"]');await expect(preview.locator('.storefront-theme[data-theme]')).toHaveAttribute('data-style-font','serif');await expect(preview.locator('.theme-announcement')).toHaveText('Year-end rewards are here');
 await page.getByRole('navigation',{name:'Theme editor sections'}).getByRole('button',{name:'Preview',exact:true}).click();
 await page.getByRole('button',{name:'Mobile',exact:true}).click();await expect(page.locator('iframe[title="Seasonal theme storefront preview"]')).toHaveCSS('width','390px');
 await page.getByRole('button',{name:'Expand',exact:true}).click();const expanded=page.getByRole('dialog',{name:'Expanded theme preview',exact:true});await expect(expanded).toBeVisible();
 const fullPreview=page.frameLocator('iframe[title="Expanded seasonal theme preview"]');await expect(fullPreview.locator('.theme-announcement')).toHaveText('Year-end rewards are here');await expect(fullPreview.locator('.storefront-theme[data-theme]')).toHaveAttribute('data-style-font','serif');
 await expanded.screenshot({path:test.info().outputPath('expanded-preview.png')});await expanded.getByTitle('Close modal',{exact:true}).click();
 await page.getByRole('navigation',{name:'Theme editor sections'}).getByRole('button',{name:'Saved themes',exact:true}).click();await page.getByLabel('Search saved themes',{exact:true}).fill('Eid');await expect(page.getByRole('button',{name:/Eid storefront/})).toBeVisible();await expect(page.getByRole('button',{name:/Winter storefront/})).toHaveCount(0);
 await page.getByRole('button',{name:/Eid storefront/}).click();await expect(page.getByRole('dialog',{name:'Discard unsaved changes?',exact:true})).toBeVisible();await page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();
 await page.getByRole('navigation',{name:'Theme editor sections'}).getByRole('button',{name:'Schedule',exact:true}).click();await page.getByLabel('Schedule this campaign',{exact:true}).check();
 await page.getByLabel('Start (India time)',{exact:true}).fill('2026-12-25T09:00');await page.getByLabel('End (India time)',{exact:true}).fill('2026-12-31T21:00');
 await page.getByRole('button',{name:'Save schedule',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Save schedule',exact:true}).click();
 await expect.poll(()=>writes.length).toBe(1);expect(writes[0].schedule.startAt).toBe('2026-12-25T03:30:00.000Z');expect(writes[0].schedule.endAt).toBe('2026-12-31T15:30:00.000Z');expect(writes[0].draft.styles.font).toBe('serif');expect(writes[0].draft.styles.announcement).toBe('outline');
 await expect.poll(()=>actions).toContain('publish');
 await page.getByRole('button',{name:'Resume schedules',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Resume schedules',exact:true}).click();await expect.poll(()=>actions).toContainEqual({resumeSchedules:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
for(const width of [1440,390]) test(`draft deletion, typography and header-aligned action bar at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await mockApi(page);await seedBrowserSession(page,'admin');
 const draft={_id:id,name:'Disposable draft',preset:'diwali',draft:presetConfig('diwali'),schedule:{enabled:false,startAt:null,endAt:null,priority:0},revision:0,history:[]};
 const published={...draft,_id:otherId,name:'Published theme',published:presetConfig('diwali'),publishedAt:new Date().toISOString()};
 let themes=[draft,published],deletion;
 await page.route('**/api/admin/cms/themes**',route=>{const request=route.request(),path=new URL(request.url()).pathname;let data;if(request.method()==='DELETE'){deletion=request.postDataJSON();themes=themes.filter(theme=>!path.endsWith(theme._id));data={deleted:true};}else data=path.endsWith('/themes')?{themes,active:{id:otherId,name:'Published theme'}}:{theme:draft};return route.fulfill({json:{success:true,data}});});
 await page.goto(`/admin/cms/themes/${id}`);await expect(page.getByLabel('Storefront font',{exact:true})).toBeVisible();await page.getByLabel('Storefront font',{exact:true}).selectOption('verdana');
 await page.locator('.admin-panel main').first().evaluate(element=>{element.scrollTop=600;});
 await expect.poll(async()=>{const header=await page.locator('.admin-panel header').first().boundingBox();const bar=await page.locator('.theme-actionbar').boundingBox();return Math.abs(bar.y-(header.y+header.height));}).toBeLessThanOrEqual(2);
 await page.getByRole('navigation',{name:'Theme editor sections'}).getByRole('button',{name:'Design',exact:true}).click();await page.getByLabel('Heading font',{exact:true}).selectOption('palatino');await page.getByLabel('Heading weight',{exact:true}).selectOption('bold');await page.getByLabel('Heading letter spacing',{exact:true}).selectOption('wide');
 const preview=page.frameLocator('iframe[title="Seasonal theme storefront preview"]');await expect(preview.locator('.storefront-theme[data-theme]')).toHaveCSS('font-family',/Verdana/);await expect(preview.locator('main h2').first()).toHaveCSS('font-family',/Palatino/);await expect(preview.locator('main h2').first()).toHaveCSS('font-weight','700');
 await page.getByRole('navigation',{name:'Theme editor sections'}).getByRole('button',{name:'Saved themes',exact:true}).click();
 await expect(page.getByRole('article',{name:'Published theme',exact:true}).getByRole('button',{name:'Delete draft',exact:true})).toHaveCount(0);
 await page.getByRole('article',{name:'Disposable draft',exact:true}).getByRole('button',{name:'Delete draft',exact:true}).click();await page.getByRole('dialog',{name:'Delete draft theme?',exact:true}).getByRole('button',{name:'Delete draft',exact:true}).click();
 await expect(page).toHaveURL('/admin/cms/themes/new');expect(deletion).toEqual({revision:0});await page.getByRole('navigation',{name:'Theme editor sections'}).getByRole('button',{name:'Saved themes',exact:true}).click();await expect(page.getByRole('article',{name:'Disposable draft',exact:true})).toHaveCount(0);
});
