import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import supertest from '../../node_modules/supertest/index.js';
import app from '../src/app.js';
import {User} from '../src/models/User.js';
import {Session} from '../src/models/Session.js';
import {AccessRole} from '../src/models/AccessRole.js';
import {Enquiry} from '../src/models/Enquiry.js';
import {AdminArrival} from '../src/models/AdminArrival.js';
import {adminArrivalService} from '../src/services/adminArrival.service.js';
import {generateAccessToken} from '../src/utils/token.util.js';
try {
 await mongoose.connect(process.env.MONGODB_URI);await Promise.all(Object.values(mongoose.models).map(model=>model.init()));
 const request=supertest(app);
 const account=async(name,extra={})=>{
  const user=await User.create({fullName:name,email:`${name}@example.test`,phone:`98765${String(Math.floor(Math.random()*100000)).padStart(5,'0')}`,role:'admin',accountStatus:'active',status:'active',...extra});
  const session=await Session.create({userId:user._id,userType:user.role,sessionId:randomUUID(),expiresAt:new Date(Date.now()+3600000)});
  return {user,token:generateAccessToken({userId:user._id,role:user.role,sessionId:session.sessionId})};
 };
 const owner=await account('owner');const records=[];
 for(const userType of ['customer','dealer','installer'])for(const type of ['order','out-of-stock','whatsapp']){
  const record=await Enquiry.create({enquiryNumber:`${userType}-${type}`,userId:owner.user._id,userType,contactName:`Buyer ${userType}`,contactEmail:'buyer@example.test',contactPhone:'9876543210',whatsappNumber:'9876543210',message:'Please process this request.',enquiryType:type==='whatsapp'?'order':type,source:type==='whatsapp'?'whatsapp':'storefront',deliveryAddress:{line1:'Test road',city:'Kota',state:'Rajasthan',pincode:'324001'},items:[{productId:new mongoose.Types.ObjectId(),productName:"Test Camera",sku:"TEST",quantity:1,priceShown:100}]});records.push(record);
 }
 const get=(path,who=owner)=>request.get(`/api/admin${path}`).auth(who.token,{type:'bearer'});
 const data=res=>{assert.equal(res.status,200,JSON.stringify(res.body));return res.body.data;};
 const enquiries=data(await get('/enquiries')).enquiries;assert.equal(enquiries.length,3);assert.ok(enquiries.every(row=>row.enquiryType==='out-of-stock'));
 const orders=data(await get('/orders')).enquiries;assert.equal(orders.length,3);assert.ok(orders.every(row=>row.enquiryType==='order'&&row.source!=='whatsapp'));
 assert.equal(data(await get('/enquiries?source=whatsapp')).enquiries.length,3);
 assert.equal(data(await get('/orders?source=whatsapp')).enquiries.length,3);
 assert.equal(data(await get('/orders?userType=installer')).enquiries.length,1);
 const availability=records.find(row=>row.enquiryType==='out-of-stock');assert.equal((await get(`/orders/${availability._id}`)).status,404);
 const role=await AccessRole.create({name:'Legacy customer only',permissions:{'enquiries-customers':{read:true,write:false}}});
 const legacy=await account('legacy',{isEmployee:true,accessRoleId:role._id});
 const scoped=data(await get('/orders',legacy)).enquiries;assert.equal(scoped.length,1);assert.equal(scoped[0].userType,'customer');
 assert.equal((await get('/orders?userType=dealer',legacy)).status,403);
 assert.equal((await get(`/orders/${orders.find(row=>row.userType==='dealer')._id}`,legacy)).status,403);
 const ordersRole=await AccessRole.create({name:'Orders only',permissions:{orders:{read:true,write:false}}});const employee=await account('orderemployee',{isEmployee:true,accessRoleId:ordersRole._id});
 assert.equal(data(await get('/orders',employee)).enquiries.length,3);assert.equal((await get('/enquiries',employee)).status,403);assert.equal((await get('/enquiries?source=whatsapp',employee)).status,403);
 const installer=records.find(row=>row.userType==='installer'&&row.source!=='whatsapp'&&row.enquiryType==='order');
 await adminArrivalService.publish(installer);const alert=await AdminArrival.findOne({eventKey:`enquiry:${installer._id}`}).lean();
 assert.equal(alert.link,`/admin/orders/${installer._id}`);assert.equal(alert.customerName,'Buyer installer');assert.equal(alert.customerType,'installer');assert.equal(alert.orderNumber,installer.enquiryNumber);
 console.log('Orders/availability/WhatsApp separation, installer filter, legacy scope safety, orders-only access and arrival metadata passed.');
}finally{await mongoose.disconnect();}
