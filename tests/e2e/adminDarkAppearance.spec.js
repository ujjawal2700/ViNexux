import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
import {mockPopulatedAdmin} from './adminDarkFixture.js';
import {frontendRouteCases} from '../helpers/frontendRouteInventory.js';
import {auditDarkAppearance} from '../helpers/darkAudit.js';

// Previews that deliberately render the light storefront or an email as recipients see it.
const exempt=['[data-testid="bento-artwork-preview"]','.campaign-preview-panel iframe','.theme-preview-canvas','.theme-preset','.theme-look'];
async function darkAdmin(page){
 await mockApi(page);await mockPopulatedAdmin(page);await seedBrowserSession(page,'admin');
 await page.addInitScript(()=>localStorage.setItem('vinexus-color-mode','dark'));await page.emulateMedia({colorScheme:'dark'});
}
const expectReadable=async page=>{
 await expect(page.locator('html')).toHaveClass(/dark/);
 const issues=await page.evaluate(auditDarkAppearance,exempt);
 expect(issues,JSON.stringify(issues,null,1)).toEqual([]);
};
const routes=[...new Set(frontendRouteCases().filter(route=>route.section==='admin').map(route=>route.path))];
for(const path of routes)test(`admin dark appearance is readable on ${path}`,async({page})=>{
 // A page that falls back to its error screen would hide its real content from the audit.
 const crashes=[];page.on('console',message=>{if(message.type()==='error'&&/rendering failed/i.test(message.text()))crashes.push(message.text());});
 await darkAdmin(page);await page.goto(path);await page.waitForLoadState('networkidle');
 await expect(page.locator('.admin-panel')).toBeVisible();expect(crashes).toEqual([]);await expectReadable(page);
});
const dialogs=[
 ['order status documents','/admin/orders',page=>page.getByRole('row').filter({hasText:'ORD-106'}).locator('select').selectOption('in-progress')],
 ['order documents','/admin/orders/507f1f77bcf86cd799439011',page=>page.getByRole('button',{name:'Manage order documents'}).click()],
 ['offer editor','/admin/offers',page=>page.getByRole('button',{name:'Create offer'}).first().click()],
 ['dealer approval','/admin/dealers',page=>page.getByRole('button',{name:/approve/i}).first().click()],
 ['sign-out confirmation','/admin/dashboard',page=>page.getByRole('button',{name:'Admin Sign Out'}).click()],
];
for(const [name,path,open] of dialogs)test(`admin dark appearance is readable in the ${name} dialog`,async({page})=>{
 await darkAdmin(page);await page.goto(path);await page.waitForLoadState('networkidle');
 await open(page);await expect(page.getByRole('dialog').or(page.getByRole('alertdialog')).first()).toBeVisible();await expectReadable(page);
});
