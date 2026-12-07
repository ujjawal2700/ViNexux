import { beforeEach, afterEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import posRoutes from '../../backend/src/routes/pos.routes.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { Product } from '../../backend/src/models/Product.js';
import { Session } from '../../backend/src/models/Session.js';
import { User } from '../../backend/src/models/User.js';
import { generateAccessToken } from '../../backend/src/utils/token.util.js';
import { posAdminId } from '../helpers/posFixture.js';

const camera = { _id: '507f1f77bcf86cd799439081', name: 'Camera', sku: 'CAM-001', modelNumber: 'MODEL-001', stockQuantity: 4, standardPrice: 120, dealerPrice: 100, isActive: true };
let request, adminToken, customerToken, records;
beforeEach(() => {
  records = [structuredClone(camera)];
  const app = express(); app.use(express.json()); app.use('/api/admin/pos', posRoutes); app.use(errorHandler); request = supertest(app);
  adminToken = generateAccessToken({ userId: posAdminId, sessionId: 'scan-admin', role: 'admin' });
  customerToken = generateAccessToken({ userId: camera._id, sessionId: 'scan-customer', role: 'customer' });
  jest.spyOn(Session, 'findOne').mockResolvedValue({ isActive: true, expiresAt: new Date(Date.now() + 86400000), lastActiveAt: new Date() });
  jest.spyOn(User, 'findById').mockImplementation(async id => ({ _id: id, role: id === posAdminId ? 'admin' : 'customer', accountStatus: 'active' }));
  jest.spyOn(Product, 'find').mockImplementation(filter => ({ select: () => ({ limit: limit => ({ lean: async () => records.filter(row => row.isActive && filter.$or.some(condition => {
    const [field, regex] = Object.entries(condition)[0];
    return field.startsWith('variants.') ? row.variants?.some(option => regex.test(option[field.slice(9)] || '')) : regex.test(row[field] || '');
  })).slice(0, limit) }) }) }));
});
afterEach(() => jest.restoreAllMocks());
const scan = code => request.get('/api/admin/pos/products/scan').query({ code }).auth(adminToken, { type: 'bearer' });

test('scan lookup is protected and rejects invalid codes before querying products', async () => {
  expect((await request.get('/api/admin/pos/products/scan?code=CAM-001')).status).toBe(401);
  expect((await request.get('/api/admin/pos/products/scan?code=CAM-001').auth(customerToken, { type: 'bearer' })).status).toBe(403);
  for (const code of ['', 'A'.repeat(151), 'CAM\n001']) expect((await scan(code)).status).toBe(400);
  expect(Product.find).not.toHaveBeenCalled();
});
test('exact SKU lookup returns full billing details without changing stock and prefers SKU over model matches', async () => {
  records.push({ ...camera, _id: 'other', sku: 'OTHER-001', modelNumber: camera.sku });
  const response = await scan(' cam-001 ');
  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toBe('private, no-store');
  expect(response.body.data.product).toMatchObject({ _id: camera._id, sku: camera.sku, stockQuantity: 4, standardPrice: 120 });
  expect(records[0].stockQuantity).toBe(4);
});
test('model matching must be exact and unambiguous', async () => {
  expect((await scan('MODEL-001')).body.data.product._id).toBe(camera._id);
  expect((await scan('MODEL')).status).toBe(404);
  expect((await scan('Camera')).status).toBe(404);
  records.push({ ...camera, _id: 'other', sku: 'OTHER-001' });
  const response = await scan('MODEL-001');
  expect(response.status).toBe(409); expect(response.body.message).toContain('more than one');
});
test('barcode punctuation is interpreted literally, not as a regular expression', async () => {
  records = [{ ...camera, sku: 'CAM[1].+*' }, { ...camera, _id: 'wrong', sku: 'CAM1abcdef' }];
  const response = await scan('CAM[1].+*');
  expect(response.status).toBe(200); expect(response.body.data.product._id).toBe(camera._id);
});
test('variant codes select the correct price and stock; parent codes cannot pick a variant arbitrarily', async () => {
  records[0].variants = [
    { _id: 'red', name: 'Red', sku: 'CAM-RED', modelNumber: 'MODEL-RED', standardPrice: 125, dealerPrice: 0, stockQuantity: 2, isActive: true },
    { _id: 'blue', name: 'Blue', sku: 'CAM-BLUE', standardPrice: 150, dealerPrice: 130, stockQuantity: 1, isActive: true },
  ];
  expect((await scan('CAM-RED')).body.data.product).toMatchObject({ variantId: 'red', standardPrice: 125, dealerPrice: 125, stockQuantity: 2 });
  expect((await scan('MODEL-RED')).body.data.product.variantId).toBe('red');
  records[0].variants.forEach(option => { option.sku = ''; });
  expect((await scan('CAM-001')).status).toBe(409);
});
test('inactive products and options are excluded and out-of-stock scans are rejected', async () => {
  records[0].stockQuantity = 0;
  expect((await scan(camera.sku)).status).toBe(409);
  records[0].isActive = false;
  expect((await scan(camera.sku)).status).toBe(404);
  records[0] = { ...camera, variants: [{ _id: 'old', name: 'Archived', sku: 'CAM-OLD', isActive: false, stockQuantity: 5, standardPrice: 100 }] };
  expect((await scan('CAM-OLD')).status).toBe(404);
});
