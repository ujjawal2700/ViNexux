import {beforeEach,afterEach,test,expect,jest} from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import {CourierPartner} from '../../backend/src/models/CourierPartner.js';
import {User} from '../../backend/src/models/User.js';
import {errorHandler} from '../../backend/src/middlewares/errorHandler.js';
import {canAdmin,sectionForAdminPath} from '../../shared/adminAccess.js';
jest.unstable_mockModule('../../backend/src/middlewares/auth.middleware.js',()=>({
 authenticate:(req,res,next)=>{const role=req.headers['x-role'];if(!role)return res.sendStatus(401);req.user={_id:'507f1f77bcf86cd799439011',role:role==='employee'?'admin':role,isEmployee:role==='employee',accessRoleActive:true,permissions:{orders:{read:true,write:true}}};next();},
 authorize:()=> (req,res,next)=>canAdmin(req.user,sectionForAdminPath(req.originalUrl),req.method==='GET'?'read':'write')?next():res.sendStatus(403)
}));
const {default:router}=await import('../../backend/src/routes/shipping.routes.js');
const {default:accessRouter}=await import('../../backend/src/routes/adminAccess.routes.js');
const id='507f1f77bcf86cd799439021',body={name:'Courier',trackingTemplate:'https://courier.example/track?awb={trackingId}',statePrices:[{state:'Rajasthan',price:120}],isActive:true};
let request;
beforeEach(()=>{jest.spyOn(CourierPartner,'find').mockReturnValue({sort:()=>({lean:async()=>[body]})});jest.spyOn(CourierPartner,'create').mockResolvedValue({_id:id,...body});jest.spyOn(CourierPartner,'findByIdAndUpdate').mockResolvedValue({_id:id,...body});jest.spyOn(CourierPartner,'findByIdAndDelete').mockResolvedValue({_id:id});jest.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1});const app=express();app.use(express.json());app.use('/api/admin/shipping',router);app.use('/api/admin/access',accessRouter);app.use(errorHandler);request=supertest(app);});
afterEach(()=>jest.restoreAllMocks());
test('admin can list, create, update and delete courier configuration',async()=>{
 expect((await request.get('/api/admin/shipping').set('x-role','admin')).body.data.partners).toEqual([body]);
 expect((await request.post('/api/admin/shipping').set('x-role','admin').send(body)).status).toBe(200);
 expect((await request.put(`/api/admin/shipping/${id}`).set('x-role','admin').send(body)).status).toBe(200);
 expect((await request.delete(`/api/admin/shipping/${id}`).set('x-role','admin')).status).toBe(200);
});
test('unsafe templates, negative rates, repeated states and malformed IDs are rejected before writes',async()=>{
 for(const invalid of [{...body,trackingTemplate:'javascript:{trackingId}'},{...body,trackingTemplate:'https://{trackingId}.example/'},{...body,statePrices:[{state:'Delhi',price:-1}]},{...body,statePrices:[{state:'Delhi',price:1},{state:'delhi',price:2}]}])expect((await request.post('/api/admin/shipping').set('x-role','admin').send(invalid)).status).toBe(400);
 expect((await request.delete('/api/admin/shipping/invalid').set('x-role','admin')).status).toBe(400);expect(CourierPartner.create).not.toHaveBeenCalled();expect(CourierPartner.findByIdAndDelete).not.toHaveBeenCalled();
});
test('courier management requires admin shipping permission; order access alone is insufficient',async()=>{
 expect((await request.get('/api/admin/shipping')).status).toBe(401);
 for(const role of ['customer','dealer','employee'])expect((await request.post('/api/admin/shipping').set('x-role',role).send(body)).status).toBe(403);
 expect(CourierPartner.create).not.toHaveBeenCalled();
});
test('sidebar preference saves only to the signed-in admin and accepts employees without access-management privileges',async()=>{
 const order=[{label:'Overview',paths:['/admin/dashboard']}];
 expect((await request.put('/api/admin/access/self/sidebar').set('x-role','employee').send({order})).status).toBe(200);
 expect(User.updateOne).toHaveBeenCalledWith({_id:'507f1f77bcf86cd799439011'},{$set:{sidebarOrder:order}});
 expect((await request.put('/api/admin/access/self/sidebar').set('x-role','customer').send({order})).status).toBe(403);
 expect((await request.put('/api/admin/access/self/sidebar').set('x-role','admin').send({order,permissions:{}})).status).toBe(400);
});
