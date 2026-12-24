import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
import {mockPopulatedStore} from './storefrontFixture.js';
import {frontendRouteCases} from '../helpers/frontendRouteInventory.js';
import {auditDarkAppearance} from '../helpers/darkAudit.js';
// Every storefront, account and sign-in page, filled with realistic content,
// from small phones to laptops: nothing cut off, readable in both appearances.
const SKIP=['/theme-preview','/ui-preview'],WIDTHS={light:[320,390,600,768,1024,1440],dark:[320,430,820,1280]};
// Intentionally light: the QR code, the pink quote button and the street map.
const LIGHT=['.footer-qr','.leaflet-container'];
const seen=new Set(),routes=frontendRouteCases().filter(({section,path})=>!['admin','legacy-redirect'].includes(section)&&!SKIP.includes(path)&&!seen.has(path)&&seen.add(path));
const cutOff=()=>{
 const width=document.documentElement.clientWidth,issues=[];if(document.documentElement.scrollWidth>width+1)issues.push(`page is ${document.documentElement.scrollWidth}px wide`);
 for(const el of document.querySelectorAll('#root :is(main,section,article,form,table,h1,h2,h3,p,button,a,input,select,textarea,img)')){
  const box=el.getBoundingClientRect();if(box.right<=width+2||box.width<2||!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||el.closest('[aria-hidden=true]'))continue;
  let scrolls=false;for(let parent=el.parentElement;parent&&!scrolls;parent=parent.parentElement){const style=getComputedStyle(parent);scrolls=/auto|scroll/.test(style.overflowX)||/track|carousel/.test(parent.className);}
  if(!scrolls)issues.push(`${el.tagName} ${String(el.className).slice(0,60)} ends at ${Math.round(box.right)}`);
 }
 return issues.slice(0,5);
};
for(const {path,section} of routes)for(const mode of ['light','dark'])test(`${path} fits every screen and stays readable in ${mode}`,async({page})=>{
 test.setTimeout(60000);await page.emulateMedia({colorScheme:mode,reducedMotion:'reduce'});await mockApi(page);await mockPopulatedStore(page);await seedBrowserSession(page,section==='account'?'account':'storefront');
 await page.setViewportSize({width:WIDTHS[mode][0],height:800});await page.goto(path);await page.waitForLoadState('networkidle');
 for(const width of WIDTHS[mode]){
  await page.setViewportSize({width,height:800});await page.waitForTimeout(200);
  expect(await page.evaluate(cutOff),`${width}px`).toEqual([]);
  const issues=(await page.evaluate(auditDarkAppearance,LIGHT)).filter(issue=>issue.type==='contrast'||(mode==='dark'&&!issue.el.includes('quick-quote-tab')));
  expect(issues,`${width}px`).toEqual([]);
 }
});
