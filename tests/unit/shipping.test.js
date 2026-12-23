import {test,expect,jest,afterEach} from '@jest/globals';
import {canAdmin,sectionForAdminPath} from '../../shared/adminAccess.js';
import {trackingUrl,stateBasePrice} from '../../shared/shipping.js';
import {arrangeAdminNavigation,visibleAdminNavigation} from '../../shared/adminNavigation.js';
import {Enquiry} from '../../backend/src/models/Enquiry.js';
import {CourierPartner} from '../../backend/src/models/CourierPartner.js';
import {saveOrderDispatch} from '../../backend/src/services/orderDispatch.service.js';
afterEach(()=>jest.restoreAllMocks());
test('tracking templates encode carrier IDs and reject unsafe templates',()=>{
 expect(trackingUrl('https://courier.test/track?awb={trackingId}','AB /?&123')).toBe('https://courier.test/track?awb=AB%20%2F%3F%26123');
 expect(trackingUrl('https://courier.test/{trackingId}','')).toBe('');
 for(const template of ['javascript:alert({trackingId})','https://user:pass@courier.test/{trackingId}','https://{trackingId}.test/track','https://courier.test/track']) expect(()=>trackingUrl(template,'123')).toThrow();
 expect(stateBasePrice({statePrices:[{state:'Rajasthan',price:120}]},' rajasthan ')).toBe(120);
 expect(stateBasePrice({statePrices:[]},'Delhi')).toBeNull();
});
test('saved group and item order retains permission filtering and appends new sections',()=>{
 const access={role:'admin',isEmployee:true,accessRoleActive:true,permissions:{orders:{read:true},products:{read:true}}};
 const result=arrangeAdminNavigation(visibleAdminNavigation(access),[{label:'Sales & Enquiries',paths:['/admin/access','/admin/orders']}]);
 expect(result[0].label).toBe('Sales & Enquiries');
 expect(result[0].items.map(item=>item.path)).toEqual(['/admin/orders']);
 expect(result.flatMap(group=>group.items).some(item=>item.path==='/admin/access')).toBe(false);
 expect(result.some(group=>group.label==='Catalog & Inventory')).toBe(true);
});
test('dispatch snapshots server-managed courier, state rate and encoded tracking link',async()=>{
 jest.spyOn(Enquiry,'findOne').mockReturnValue({lean:async()=>({deliveryAddress:{state:'Rajasthan'}})});
 jest.spyOn(CourierPartner,'findById').mockReturnValue({lean:async()=>({name:'Courier A',isActive:true,trackingTemplate:'https://courier.test/{trackingId}',statePrices:[{state:'Rajasthan',price:100}]})});
 const update=jest.spyOn(Enquiry,'findOneAndUpdate').mockResolvedValue({});
 await saveOrderDispatch('order',{courierPartnerId:'partner',courier:'Spoofed',docketNumber:'AWB 1',boxes:2});
 expect(update.mock.calls[0][1].$set.dispatch).toMatchObject({courier:'Courier A',trackingUrl:'https://courier.test/AWB%201',basePrice:100,rateState:'Rajasthan'});
});
test('missing or inactive new couriers cannot be assigned',async()=>{
 jest.spyOn(Enquiry,'findOne').mockReturnValue({lean:async()=>({})});
 const partner=jest.spyOn(CourierPartner,'findById').mockReturnValue({lean:async()=>null});
 await expect(saveOrderDispatch('order',{courierPartnerId:'partner'})).rejects.toThrow('active courier');
 partner.mockReturnValue({lean:async()=>({isActive:false})});
 await expect(saveOrderDispatch('order',{courierPartnerId:'partner'})).rejects.toThrow('active courier');
});
test('deleted courier keeps its order snapshot and can regenerate tracking',async()=>{
 jest.spyOn(Enquiry,'findOne').mockReturnValue({lean:async()=>({dispatch:{courierPartnerId:'partner',courier:'Deleted courier',trackingTemplate:'https://courier.test/{trackingId}',basePrice:90}})});
 jest.spyOn(CourierPartner,'findById').mockReturnValue({lean:async()=>null});
 const update=jest.spyOn(Enquiry,'findOneAndUpdate').mockResolvedValue({});
 await saveOrderDispatch('order',{courierPartnerId:'partner',docketNumber:'new-awb'});
 expect(update.mock.calls[0][1].$set.dispatch).toMatchObject({courier:'Deleted courier',trackingUrl:'https://courier.test/new-awb',basePrice:90});
});

test('own sidebar preferences do not require or grant employee access-management permission',()=>{
 const employee={role:'admin',isEmployee:true,accessRoleActive:true,permissions:{}};
 expect(canAdmin(employee,sectionForAdminPath('/admin/access/self/sidebar'),'write')).toBe(true);
 expect(canAdmin(employee,sectionForAdminPath('/admin/access/roles'),'write')).toBe(false);
});
