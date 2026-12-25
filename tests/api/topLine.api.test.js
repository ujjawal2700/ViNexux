import { beforeEach, afterEach, describe, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { authorize } from '../../backend/src/middlewares/auth.middleware.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { WebsiteSettings } from '../../backend/src/models/WebsiteSettings.js';
import { DEFAULT_TOP_LINE } from '../../shared/topLine.js';
import { christmasLottie } from '../fixtures/lottie.js';
import SeasonalTheme from '../../backend/src/models/SeasonalTheme.js';
import { TopLineAnimation } from '../../backend/src/models/TopLineAnimation.js';
import { LOTTIE_CONTENT_TYPE } from '../../shared/topLineAnimation.js';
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
const message = { ...DEFAULT_TOP_LINE, textColor: '#224466', textIntensity: 65, fontSize: 18, fontWeight: 'bold', fontStyle: 'italic', fontFamily: 'serif', underline: true, enabled: true, effect: 'rain', effectSpeed: 'fast', effectDensity: 'dense', textSpeed: 'slow', text: 'Welcome to VI Nexus — New offers ₹100', animation: 'scroll' };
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

describe('Lottie animation line', () => {
  const themed = 'a'.repeat(64);
  let files;
  beforeEach(() => {
    files = new Map();
    jest.spyOn(TopLineAnimation, 'updateOne').mockImplementation(async (filter, update) => { files.set(filter._id, update.$set.data); });
    jest.spyOn(TopLineAnimation, 'deleteMany').mockResolvedValue({});
    jest.spyOn(SeasonalTheme, 'distinct').mockImplementation(async path => path === 'published.items.value' ? ['🎄', themed] : []);
    jest.spyOn(TopLineAnimation, 'countDocuments').mockImplementation(async filter => filter._id.$in.filter(id => files.has(id)).length);
    jest.spyOn(TopLineAnimation, 'findById').mockImplementation(id => ({ select() { return this; }, lean: async () => files.has(id) ? { data: files.get(id) } : null }));
  });
  const upload = (body, role = 'admin') => request.post(`${path}/animations`).set('x-role', role).set('Content-Type', LOTTIE_CONTENT_TYPE).send(typeof body === 'string' ? body : JSON.stringify(body));
  test('an upload is cleaned, saved with the top line and served publicly', async () => {
    const source = christmasLottie(); source.layers[0].ks.o.x = 'fetch("https://evil.test")'; source.fonts = { list: [{ fName: 'A', fFamily: 'A', fPath: 'https://evil.test/font.js', fOrigin: 't' }] };
    const response = await upload(source); expect(response.status).toBe(201);
    const { id } = response.body.data.animation; expect(id).toMatch(/^[a-f0-9]{64}$/);
    expect(TopLineAnimation.deleteMany.mock.calls[0][0]._id.$nin).toEqual([themed, id]);
    const saved = await request.put(path).set('x-role', 'admin').send({ ...message, lottie: { enabled: true, animations: [{ id, name: 'Tree' }], height: 32, layout: 'travel-right', speed: 'slow' } });
    expect(saved.status).toBe(200); expect(saved.body.data.topLine.lottie).toEqual({ enabled: true, animations: [{ id, name: 'Tree' }], height: 32, layout: 'travel-right', speed: 'slow' });
    const file = await request.get(`/api/content/top-line-animations/${id}`);
    expect(file.status).toBe(200); expect(file.headers['cache-control']).toContain('immutable'); expect(file.body.layers).toHaveLength(1);
    expect(JSON.stringify(file.body)).not.toContain('evil.test');
    expect(TopLineAnimation.deleteMany.mock.calls[0][0]._id.$nin).toContain(id);
  });
  test('invalid, oversized, remote-image and unauthorized uploads are rejected', async () => {
    const remote = christmasLottie(); remote.assets = [{ id: 'image', w: 10, h: 10, u: 'https://evil.test/', p: 'x.png' }];
    for (const body of ['not json', '{}', { ...christmasLottie(), w: 0 }, { ...christmasLottie(), layers: [] }, remote, `"${'x'.repeat(2.1 * 1024 * 1024)}"`]) {
      const response = await upload(body); expect(response.status).toBe(400); expect(response.body.message).toMatch(/Lottie|2 MB|images/);
    }
    expect((await upload(christmasLottie(), 'employee-read')).status).toBe(403); expect((await upload(christmasLottie(), 'customer')).status).toBe(403);
    expect(files.size).toBe(0);
  });
  test('unknown animations and invalid line settings cannot be saved', async () => {
    const id = 'a'.repeat(64);
    for (const lottie of [{ enabled: true, animations: [] }, { enabled: true, animations: [{ id, name: '' }] }, { animations: [{ id: '../secret', name: '' }] }, { height: 400 }, { layout: 'spin' }, { url: 'https://evil.test' }]) {
      expect((await request.put(path).set('x-role', 'admin').send({ ...message, lottie })).status).toBe(400);
    }
    expect(WebsiteSettings.findOneAndUpdate).not.toHaveBeenCalled();
    for (const missing of [id, 'bad']) expect((await request.get(`/api/content/top-line-animations/${missing}`)).status).toBe(404);
  });
});
