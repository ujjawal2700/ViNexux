import {test,expect} from '@playwright/test';
import {mockApi,seedBrowserSession} from './mockApi.js';
import {POS_SELLER_DEFAULTS} from '../../shared/posBilling.js';
const id='507f1f77bcf86cd799439011',productId='507f1f77bcf86cd799439012';
const base={_id:id,enquiryNumber:'ORD-100',source:'storefront',enquiryType:'order',userType:'customer',status:'new',contactName:'Order Buyer',contactEmail:'buyer@example.test',contactPhone:'9876543210',createdAt:'2026-12-20T10:00:00Z',items:[{productId,productName:'Trueview camera',quantity:2,priceShown:150}],orderDocuments:[],dispatch:{invoiceNumber:'',courier:'',docketNumber:'',boxes:0}};
async function setup(page,portal='admin'){
 await mockApi(page);await seedBrowserSession(page,portal);const state={order:structuredClone(base),writes:0,uploads:0,reorders:0};
 const ok=(route,data)=>route.fulfill({json:{success:true,data}});
 await page.route('**/api/admin/orders?*',route=>ok(route,{enquiries:[state.order],pagination:{total:1,totalPages:1}}));
 await page.route('**/api/admin/enquiries/**',route=>{const url=new URL(route.request().url()),method=route.request().method();
  if(url.pathname.endsWith('/documents/invoice')){state.uploads++;state.order.orderDocuments.push({_id:'507f1f77bcf86cd799439019',kind:'invoice',name:'manual-invoice.pdf',format:'pdf',productIds:[]});return ok(route,{enquiry:state.order});}
  if(url.pathname.endsWith('/dispatch')){state.order.dispatch=route.request().postDataJSON();return ok(route,{enquiry:state.order});}
  if(method==='PUT'){state.writes++;state.order.status=route.request().postDataJSON().status;return ok(route,{enquiry:state.order});}
  return ok(route,{enquiry:state.order});
 });
 await page.route(/\/api\/enquiries(?:\?.*)?$/,route=>ok(route,{enquiries:[state.order],pagination:{total:1,totalPages:1}}));
 await page.route(`**/api/enquiries/${id}/reorder`,route=>{state.reorders++;return ok(route,{items:[]});});
 await page.route(`**/api/enquiries/${id}/documents/*`,route=>route.fulfill({body:Buffer.from('%PDF-1.4\nmock document'),contentType:'application/pdf'}));
 await page.route(`**/api/enquiries/${id}`,route=>ok(route,{enquiry:state.order}));
 return state;
}
test('POS and ledger entry points are paused, related links divert to documents, Bill setup stays usable',async({page})=>{
 const state=await setup(page);let setupSaves=0;
 await page.route('**/api/admin/pos/settings',route=>{if(route.request().method()==='PUT')setupSaves++;return route.fulfill({json:{success:true,data:POS_SELLER_DEFAULTS}});});
 await page.goto('/admin/orders');const nav=page.getByRole('navigation',{name:'Admin sections'});
 await expect(nav.getByRole('link',{name:'Account Ledger',exact:true})).toHaveCount(0);await expect(nav.getByRole('link',{name:'Offline POS Billing',exact:true})).toHaveCount(0);
 await page.goto('/admin/pos');await expect(page).toHaveURL('/admin/orders');await page.goto('/admin/ledger');await expect(page).toHaveURL('/admin/orders');
 await nav.getByRole('link',{name:'Bill setup',exact:true}).click();await expect(page.getByRole('heading',{name:'Bill setup',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Save invoice setup',exact:true}).click();await expect.poll(()=>setupSaves).toBe(1);
 await page.goto(`/admin/orders/${id}`);await expect(page.getByRole('button',{name:'Send to billing',exact:true})).toHaveCount(0);await page.getByRole('link',{name:'Order documents',exact:true}).click();await expect(page).toHaveURL(new RegExp(`#order-documents$`));await expect(page.getByRole('button',{name:'Manage order documents',exact:true})).toBeVisible();expect(state.writes).toBe(0);
});
test('order table offers documents on status change but requires an invoice only to close, cancels safely, and exempts spam',async({page})=>{
 const state=await setup(page);await page.goto('/admin/orders');const row=page.getByRole('row').filter({hasText:'ORD-100'});
 const dialog=page.getByRole('dialog',{name:'Documents & status update',exact:true});
 // Ordinary status changes still show the document popup, but an invoice is optional.
 await row.locator('select').selectOption('in-progress');await expect(dialog).toBeVisible();
 await expect(dialog).toContainText('Documents are optional for this status change');await expect(dialog).toContainText('Required only to close the order');
 await dialog.getByRole('button',{name:'Save documents & update status',exact:true}).click();await expect(dialog).toHaveCount(0);
 await expect.poll(()=>state.order.status).toBe('in-progress');expect(state.writes).toBe(1);expect(state.uploads).toBe(0);
 // Closing without an invoice is blocked; cancel keeps the previous status.
 await row.locator('select').selectOption('closed');await expect(dialog).toBeVisible();await expect(dialog).toContainText('Add an invoice before closing this order');
 await dialog.getByRole('button',{name:'Save documents & update status',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('invoice');expect(state.writes).toBe(1);
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await expect(dialog).toHaveCount(0);expect(state.order.status).toBe('in-progress');
 // Uploading an invoice in the popup allows the order to close.
 await row.locator('select').selectOption('closed');await expect(dialog).toBeVisible();
 await dialog.getByLabel('Upload invoice',{exact:true}).setInputFiles({name:'manual-invoice.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nmock')});
 await dialog.getByRole('button',{name:'Save documents & update status',exact:true}).click();await expect(dialog).toHaveCount(0);
 await expect.poll(()=>state.order.status).toBe('closed');expect(state.uploads).toBe(1);
 await row.locator('select').selectOption('spam');await expect.poll(()=>state.order.status).toBe('spam');await expect(dialog).toHaveCount(0);
});
for(const width of [390,1440])for(const mode of ['light','dark'])test(`order detail saves invoice and dispatch without optional builty at ${width}px in ${mode}`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:1000});await page.emulateMedia({colorScheme:mode});const state=await setup(page);await page.goto(`/admin/orders/${id}`);
 await page.getByRole('button',{name:'Manage order documents',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Order documents',exact:true});
 await dialog.getByLabel('Upload invoice',{exact:true}).setInputFiles({name:'manual-invoice.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nmock')});
 await dialog.getByLabel('Invoice number',{exact:true}).fill('INV-100');await dialog.getByLabel('Courier / transport',{exact:true}).fill('Kota transport');await dialog.getByLabel('Docket number',{exact:true}).fill('DKT-100');await dialog.getByLabel('Boxes',{exact:true}).fill('2');
 await page.screenshot({path:testInfo.outputPath(`manual-documents-${width}-${mode}.png`)});
 await dialog.getByRole('button',{name:'Save documents',exact:true}).click();await expect(dialog).toHaveCount(0);
 expect(state.uploads).toBe(1);expect(state.order.dispatch).toMatchObject({invoiceNumber:'INV-100',courier:'Kota transport',docketNumber:'DKT-100',boxes:2});expect(state.order.orderDocuments.some(doc=>doc.kind==='builty')).toBe(false);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
for(const width of [390,1440])for(const mode of ['light','dark'])test(`My Orders replaces invoices, downloads documents and reorders at ${width}px in ${mode}`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:1000});await page.emulateMedia({colorScheme:mode});const state=await setup(page,'account');state.order.orderDocuments=[{_id:'507f1f77bcf86cd799439019',kind:'invoice',format:'pdf',name:'Invoice 100'}];state.order.dispatch={invoiceNumber:'INV-100',courier:'Kota transport',docketNumber:'DKT-100',boxes:2};
 await page.goto('/account/invoices');await expect(page).toHaveURL('/account/orders');await expect(page.getByRole('heading',{name:'My Orders',exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'My Invoices',exact:true})).toHaveCount(0);await expect(page.getByRole('region',{name:'Account balance summary'})).toHaveCount(0);
 const row=page.getByRole('row').filter({hasText:'ORD-100'});await expect(row).toContainText('INV-100');await expect(row).toContainText('DKT-100');await expect(row.getByRole('button',{name:'Builty',exact:true})).toBeDisabled();
 await row.getByRole('button',{name:'Invoice',exact:true}).click();const modal=page.getByRole('dialog',{name:'Order invoices',exact:true});const download=page.waitForEvent('download');await modal.getByRole('button',{name:'Download',exact:true}).click();expect((await download).suggestedFilename()).toBe('invoice-ORD-100.pdf');await page.getByRole('button',{name:'Close modal',exact:true}).click();
 await page.screenshot({path:testInfo.outputPath(`orders-${width}-${mode}.png`)});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await row.getByRole('button',{name:'Reorder',exact:true}).click();await expect(page).toHaveURL('/cart');expect(state.reorders).toBe(1);
});

test('product-scoped paperwork cannot silently become a whole-order invoice when selection is empty',async({page})=>{
 const state=await setup(page);await page.goto(`/admin/orders/${id}`);await page.getByRole('button',{name:'Manage order documents',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Order documents',exact:true});
 await dialog.getByLabel('Document applies to',{exact:true}).selectOption('selected');const product=dialog.getByRole('checkbox',{name:'Trueview camera',exact:true});await product.uncheck();
 await dialog.getByLabel('Upload invoice',{exact:true}).setInputFiles({name:'invoice.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nmock')});
 await dialog.getByRole('button',{name:'Save documents',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Select at least one');expect(state.uploads).toBe(0);
 await product.check();await dialog.getByRole('button',{name:'Save documents',exact:true}).click();await expect(dialog).toHaveCount(0);expect(state.uploads).toBe(1);
});

for (const surface of ['list', 'detail']) for (const initialStatus of ['spam', 'closed']) test(`admin can reopen and freely change a ${initialStatus} order from ${surface}`, async ({ page }) => {
 const state = await setup(page);
 state.order.status = initialStatus;
 state.order.orderDocuments = [{ _id: '507f1f77bcf86cd799439019', kind: 'invoice', productIds: [], name: 'invoice.pdf' }];
 await page.goto(surface === 'list' ? '/admin/orders' : `/admin/orders/${id}`);
 const select = surface === 'list' ? page.getByRole('row').filter({ hasText: 'ORD-100' }).locator('select') : page.getByLabel('Change Status', { exact: true });
 for (const status of ['new', 'in-progress', 'completed', 'closed', 'spam', 'new']) {
   const labels = { new: 'New', 'in-progress': 'In Progress', completed: 'Completed', closed: 'Closed', spam: 'Spam' };
   if (surface === 'list') await select.selectOption(status);
   else { await select.click(); await page.getByRole('menuitem', { name: labels[status], exact: true }).click(); }
   if (status !== 'spam') {
     const dialog = page.getByRole('dialog', { name: 'Documents & status update', exact: true });
     await dialog.getByRole('button', { name: 'Save documents & update status', exact: true }).click();
     await expect(dialog).toHaveCount(0);
   }
   await expect.poll(() => state.order.status).toBe(status);
   if (surface === 'list') await expect(select).toHaveValue(status);
   else await expect(select).toHaveText(labels[status]);
 }
 expect(state.writes).toBe(6);
 await expect(page.getByRole('dialog')).toHaveCount(0);
});
