import { beforeEach, afterEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { authorize } from '../../backend/src/middlewares/auth.middleware.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { WebsiteSettings } from '../../backend/src/models/WebsiteSettings.js';
import { DEFAULT_TOP_LINE } from '../../shared/topLine.js';
const actor = '507f1f77bcf86cd799439011';
jest.unstable_mockModule('../../backend/src/middlewares/auth.middleware.js', () => ({ authorize, authenticate: (req, res, next) => {
  const role = req.headers['x-role']; if (!role) return res.sendStatus(401);
  const employee = role.startsWith('employee');
  req.user = { _id: actor, role: employee ? 'admin' : role, isEmployee: employee };
  req.adminAccess = { isEmployee: true, accessRoleActive: true, permissions: { 'top-line': { read: ['employee-read', 'employee-both'].includes(role), write: ['employee-write', 'employee-both'].includes(role) }, 'website-settings': { read: role === 'employee-site', write: role === 'employee-site' } } }; next();
} }));
const { default: adminRoutes } = await import('../../backend/src/routes/adminCms.routes.js');
const { default: publicRoutes } = await import('../../backend/src/routes/publicCms.routes.js');
let request, stored;
beforeEach(() => {
  stored = null;
  jest.spyOn(WebsiteSettings, 'findOne').mockImplementation(() => ({ select() { return this; }, lean: async () => stored }));
  jest.spyOn(WebsiteSettings, 'findOneAndUpdate').mockImplementation((_filter, update) => ({ select() { return this; }, then(resolve, reject) { stored = { ...new WebsiteSettings().toObject(), ...stored, ...update.$set }; return Promise.resolve(new WebsiteSettings(stored)).then(resolve, reject); } }));
  const app = express(); app.use(express.json()); app.use('/api/admin/cms', adminRoutes); app.use('/api/content', publicRoutes); app.use(errorHandler); request = supertest(app);
});
afterEach(() => jest.restoreAllMocks());
const path = '/api/admin/cms/top-line';
const message = { ...DEFAULT_TOP_LINE, textColor: '#224466', textIntensity: 65, fontSize: 18, fontWeight: 'bold', fontStyle: 'italic', fontFamily: 'serif', underline: true, enabled: true, effect: 'rain', effectSpeed: 'fast', effectDensity: 'dense', textSpeed: 'slow', text: 'Welcome to ViNexus — New offers ₹100', animation: 'scroll' };
test('admins save a dedicated top line without modifying other website settings', async () => {
  expect((await request.get(path).set('x-role', 'admin')).body.data.topLine).toEqual(DEFAULT_TOP_LINE);
  stored = { websiteName: 'Existing store', metaTitle: 'Existing SEO' };
  const response = await request.put(path).set('x-role', 'admin').send(message);
  expect(response.status).toBe(200); expect(response.body.data.topLine).toEqual(message);
  expect(stored.websiteName).toBe('Existing store'); expect(stored.metaTitle).toBe('Existing SEO'); expect(String(stored.updatedBy)).toBe(actor);
  expect((await request.get(path).set('x-role', 'admin')).body.data.topLine).toEqual(message);
});
test('top-line authorization is distinct from other CMS sections and respects read/write roles', async () => {
  expect((await request.get(path)).status).toBe(401);
  for (const role of ['customer', 'dealer', 'employee-site']) {
    expect((await request.get(path).set('x-role', role)).status).toBe(403);
    expect((await request.put(path).set('x-role', role).send(message)).status).toBe(403);
  }
  expect((await request.get(path).set('x-role', 'employee-read')).status).toBe(200);
  expect((await request.put(path).set('x-role', 'employee-read').send(message)).status).toBe(403);
  expect((await request.get(path).set('x-role', 'employee-write')).status).toBe(403);
  expect((await request.put(path).set('x-role', 'employee-write').send(message)).body.data).toEqual({ saved: true });
  expect((await request.put('/api/admin/cms/website-settings').set('x-role', 'employee-both').send({ websiteName: 'Forged name' })).status).toBe(403);
});
test('invalid fields or empty enabled announcements cannot change the saved settings', async () => {
  for (const body of [{ ...message, text: '   ' }, { ...message, animation: 'blink' }, { ...message, text: 'x'.repeat(501) }, { ...message, enabled: 1 }, { ...message, metaTitle: 'Forged title' }, { ...message, effect: 'rainbow' }, { ...message, effectSpeed: 'lightning' }, { ...message, effectDensity: 'unlimited' }, { ...message, dotColor: '#ff0000' }, { ...message, textColor: 'red' }, { ...message, textIntensity: -1 }, { ...message, textIntensity: 101 }, { ...message, textIntensity: '50' }, { ...message, fontSize: 9 }, { ...message, fontSize: 33 }, { ...message, fontSize: '18' }, { ...message, fontWeight: 700 }, { ...message, fontStyle: 'blink' }, { ...message, fontFamily: 'remote-font' }, { ...message, underline: 'true' }]) expect((await request.put(path).set('x-role', 'admin').send(body)).status).toBe(400);
  expect(WebsiteSettings.findOneAndUpdate).not.toHaveBeenCalled();
});
test('public settings include current announcement text and bypass stale public caches', async () => {
  await request.put(path).set('x-role', 'admin').send(message);
  const response = await request.get('/api/content/website-settings');
  expect(response.status).toBe(200); expect(response.headers['cache-control']).toBe('no-store');
  expect(response.body.data.settings.topLine).toEqual(message); expect(response.body.data.settings.updatedBy).toBeUndefined();
});

test('pixel artwork and motion presets persist publicly without storing an image upload', async () => {
 const graphic={width:2,height:2,palette:['#ff0000','#00ff00'],pixels:'0001ff00'};
 const artwork={...DEFAULT_TOP_LINE,enabled:true,text:'',graphic,graphicLabel:'Camera artwork',motionPreset:'assemble'};
 const response=await request.put(path).set('x-role','admin').send(artwork);
 expect(response.status).toBe(200);expect(response.body.data.topLine).toEqual(artwork);
 const settings=await request.get('/api/content/website-settings');expect(settings.body.data.settings.topLine).toEqual(artwork);
 expect(JSON.stringify(stored.topLine)).not.toContain('cloudinary');expect(stored.topLine.graphic).toEqual(graphic);
});
test('invalid pixel palette references and image URLs cannot be saved', async () => {
 const graphic={width:2,height:1,palette:['#ff0000'],pixels:'0001'};
 for(const value of [graphic,{...graphic,pixels:'00ff',url:'https://example.test/upload.png'}]){
 const result=await request.put(path).set('x-role','admin').send({...message,graphic:value});expect(result.status).toBe(400);
 }
 expect(WebsiteSettings.findOneAndUpdate).not.toHaveBeenCalled();
});
