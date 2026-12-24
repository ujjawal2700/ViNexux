import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
const id=n=>String(n).padStart(24,'0'),soon=new Date(Date.now()+864e5).toISOString(),now=new Date().toISOString();
// Session types are stale on purpose: the account's current role must win.
const accounts=[['Installer Person',{role:'installer'},'Installer'],['Dealer Person',{role:'dealer'},'Dealer'],['Customer Person',{role:'customer'},'Customer'],['Team Person',{role:'admin',isEmployee:true},'Employee'],['Owner Person',{role:'admin'},'Super admin']];
test('sessions show the current account role and can be filtered by installers',async({page})=>{
 await mockApi(page);await seedBrowserSession(page,'admin');const asked=[];
 await page.route(/\/api\/admin\/sessions(\?.*)?$/,route=>{asked.push(new URL(route.request().url()).searchParams.get('userType'));return route.fulfill({json:{success:true,data:{sessions:accounts.map(([fullName,user],i)=>({_id:id(i+1),sessionId:`session-${i}`,userType:'customer',userId:{_id:id(i+50),fullName,...user},isActive:true,expiresAt:soon,createdAt:now})),pagination:{page:1,limit:20,total:5,totalPages:1}}}});});
 await page.goto('/admin/sessions');
 for(const [name,,label] of accounts)await expect(page.locator('tbody tr').filter({hasText:name}).getByText(label,{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'Installer Person'})).toHaveAttribute('href',`/admin/installers/${id(50)}`);
 await page.getByRole('button',{name:/All User Roles/}).or(page.getByRole('combobox').filter({hasText:'All User Roles'})).first().click();
 await page.getByRole('menuitem',{name:'Installers',exact:true}).or(page.getByRole('option',{name:'Installers',exact:true})).first().click();
 await expect.poll(()=>asked.at(-1)).toBe('installer');
});
