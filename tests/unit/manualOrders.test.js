import {test,expect} from '@jest/globals';
import {assertOrderInvoice,invoiceRequiredForStatus} from '../../shared/orderDocuments.js';
import {visibleAdminNavigation} from '../../shared/adminNavigation.js';
import {canVisitAdmin} from '../../shared/adminAccess.js';
const items=[{productId:'a'},{productId:{_id:'b'}},{productId:'gift',isReward:true}];
test('manual status gate requires whole-order or complete per-product invoices; builty is optional',()=>{
 expect(assertOrderInvoice({items})).toMatch(/invoice/);
 expect(assertOrderInvoice({items,orderDocuments:[{kind:'builty'}]})).toMatch(/invoice/);
 expect(assertOrderInvoice({items,orderDocuments:[{kind:'invoice',productIds:['a']}]})).toMatch(/invoice/);
 expect(assertOrderInvoice({items,orderDocuments:[{kind:'invoice',productIds:['a']},{kind:'invoice',productIds:['b']}]})).toBe('');
 expect(assertOrderInvoice({items,orderDocuments:[{kind:'invoice',productIds:[]}]})).toBe('');
});
test('paused systems remain absent from navigation and direct permissions while Bill setup stays available',()=>{
 const admin={role:'admin'};
 const paths=visibleAdminNavigation(admin).flatMap(group=>group.items).map(item=>item.path);
 expect(paths).not.toContain('/admin/pos');expect(paths).not.toContain('/admin/ledger');expect(paths).toContain('/admin/bill-setup');
 expect(canVisitAdmin(admin,'/admin/pos?invoice=old')).toBe(false);expect(canVisitAdmin(admin,'/admin/ledger/old')).toBe(false);
 expect(canVisitAdmin(admin,'/admin/bill-setup')).toBe(true);
});

test('order paperwork uses authenticated Cloudinary upload and download namespaces',async()=>{
 const {CloudinaryStorageProvider}=await import('../../backend/src/integrations/storage/CloudinaryStorageProvider.js');
 const provider=new CloudinaryStorageProvider({cloudName:'test',apiKey:'test',apiSecret:'test'});
 let options,destroy;
 provider.getClient=async()=>({uploader:{upload_stream:(value,done)=>{options=value;return{end:buffer=>done(null,{secure_url:'https://test.invalid/authenticated/doc.pdf',public_id:'vinexus/order-documents/order/doc.pdf',resource_type:'raw',bytes:buffer.length})};},destroy:async(id,value)=>{destroy=value;return{result:'ok'};}}});
 await provider.uploadFile({buffer:Buffer.from('test'),originalname:'invoice.pdf',mimetype:'application/pdf',folder:'vinexus/order-documents/order',category:'order-document'});
 expect(options.type).toBe('authenticated');expect(options.resource_type).toBe('raw');
 await provider.deleteFile('vinexus/order-documents/order/doc.pdf');expect(destroy.type).toBe('authenticated');
});
test('invoice is mandatory only when closing an order',()=>{
 expect(invoiceRequiredForStatus('closed')).toBe(true);
 for(const status of ['new','in-progress','completed','spam',null,undefined])expect(invoiceRequiredForStatus(status)).toBe(false);
});
