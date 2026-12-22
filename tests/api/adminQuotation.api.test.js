import { DealerProfile } from '../../backend/src/models/DealerProfile.js';
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { authorize } from '../../backend/src/middlewares/auth.middleware.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { AdminQuotation } from '../../backend/src/models/AdminQuotation.js';
import { CctvQuoteSettings } from '../../backend/src/models/CctvQuote.js';
import { Product } from '../../backend/src/models/Product.js';
import { User } from '../../backend/src/models/User.js';
import { pushService } from '../../backend/src/services/push/push.service.js';
import { quoteSettingsFixture } from '../fixtures/cctvQuote.js';
import { randomUUID } from 'node:crypto';
const adminId = '507f1f77bcf86cd799439011', customerId = '507f1f77bcf86cd799439012', otherId = '507f1f77bcf86cd799439013';
let rows, request;
const chain = value => ({ select() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => value?.map ? value.map(row => row.toObject ? row.toObject() : row) : value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) });
const field = (row, path) => path.split('.').reduce((value, key) => value?.[key], row);
const matches = (row, query) => Object.entries(query).every(([key, value]) => {
  if (key === '$or') return value.some(part => matches(row, part));
  const actual = field(row, key);
  if (value instanceof RegExp) return value.test(actual || '');
  if (value && typeof value === 'object' && '$ne' in value) return value.$ne === null ? actual != null : actual !== value.$ne;
  return String(actual) === String(value);
});
jest.unstable_mockModule('../../backend/src/middlewares/auth.middleware.js', () => ({ authorize, authenticate: (req, res, next) => {
  const role = req.headers['x-role'];
  if (!role) return res.sendStatus(401);
  req.user = { _id: req.headers['x-user'] || (role === 'admin' || role.startsWith('employee') ? adminId : customerId), role: role.startsWith('employee') ? 'admin' : role, isEmployee: role.startsWith('employee') };
  req.adminAccess = { isEmployee: true, accessRoleActive: true, permissions: { 'customer-quotations': { read: ['employee-read', 'employee-both'].includes(role), write: ['employee-write', 'employee-both'].includes(role) } } };
  next();
} }));
const { adminQuotationRoutes, receivedQuotationRoutes } = await import('../../backend/src/routes/adminQuotation.routes.js');
beforeEach(() => {
  rows = [];
  jest.spyOn(Product, 'find').mockReturnValue(chain([]));
  jest.spyOn(Product, 'aggregate').mockResolvedValue([{ products: [], total: [] }]);
  jest.spyOn(DealerProfile, 'find').mockReturnValue(chain([]));
  jest.spyOn(User, 'exists').mockResolvedValue({ _id: customerId });
  jest.spyOn(User, 'findById').mockReturnValue(chain({ _id: customerId, role: 'installer' }));
  jest.spyOn(CctvQuoteSettings, 'findOne').mockReturnValue(chain(quoteSettingsFixture));
  jest.spyOn(User, 'findOne').mockImplementation(query => chain(query._id === otherId ? null : { _id: customerId, fullName: 'Account Customer', email: '', phone: '9876543210', role: 'installer', address: 'Customer road' }));
  jest.spyOn(User, 'find').mockReturnValue(chain([{ _id: customerId, fullName: 'Account Customer', role: 'installer' }]));
  jest.spyOn(AdminQuotation, 'findById').mockImplementation(id => chain(rows.find(row => String(row._id) === String(id)) || null));
  jest.spyOn(AdminQuotation, 'findOne').mockImplementation(query => chain(rows.find(row => matches(row, query)) || null));
  jest.spyOn(AdminQuotation, 'find').mockImplementation(query => chain(rows.filter(row => matches(row, query))));
  jest.spyOn(AdminQuotation, 'countDocuments').mockImplementation(async query => rows.filter(row => matches(row, query)).length);
  jest.spyOn(AdminQuotation, 'create').mockImplementation(async data => {
    const row = new AdminQuotation({ ...data, createdAt: new Date(), __v: 0 });
    await row.validate(); rows.push(row); return row;
  });
  jest.spyOn(AdminQuotation.prototype, 'save').mockImplementation(async function () { await this.validate(); this.__v++; return this; });
  jest.spyOn(AdminQuotation, 'deleteOne').mockImplementation(async query => { const index = rows.findIndex(row => matches(row, query)); if (index < 0) return { deletedCount: 0 }; rows.splice(index, 1); return { deletedCount: 1 }; });
  jest.spyOn(pushService, 'sendToUser').mockResolvedValue({ success: true });
  const app = express(); app.use(express.json()); app.use('/api/admin/customer-quotations', adminQuotationRoutes); app.use('/api/received-quotations', receivedQuotationRoutes); app.use(errorHandler); request = supertest(app);
});
afterEach(() => jest.restoreAllMocks());
const data = () => ({ userId: customerId, requestId: randomUUID(), title: 'Warehouse option A', lines: [{ name: 'Camera', quantity: 2, unitPrice: 100 }], state: 'Rajasthan', gstRate: 18, validityDays: 7, terms: 'Prices valid seven days.', notes: 'Install at warehouse.', address: 'Warehouse road' });
const admin = (method, path = '') => request[method](`/api/admin/customer-quotations${path}`).set('x-role', 'admin');
const received = (path = '', userId = customerId) => request.get(`/api/received-quotations${path}`).set('x-role', 'installer').set('x-user', userId);
const create = async payload => { const result = await admin('post').send(payload || data()); expect(result.status).toBe(200); return result.body.data.quote; };

test('admins create multiple named quotations for one account and retries do not duplicate them', async () => {
  const input = data(); const first = await create(input); const retry = await create(input);
  const second = await create({ ...data(), title: 'Warehouse option B' });
  expect(first._id).toBe(retry._id); expect(second._id).not.toBe(first._id); expect(rows).toHaveLength(2);
  expect(first).toMatchObject({ title: 'Warehouse option A', status: 'open', sentAt: null, customer: { name: 'Account Customer' }, pricing: { subtotal: 200, total: 236 } });
  expect(pushService.sendToUser).not.toHaveBeenCalled();
});

test('drafts and another account’s quotations are never exposed to recipients', async () => {
  const quote = await create();
  expect((await received()).body.data.quotes).toEqual([]);
  for (const path of [`/${quote._id}`, `/${quote._id}/pdf`]) expect((await received(path)).status).toBe(404);
  expect((await admin('get', `/${quote._id}/pdf`)).status).toBe(200);
  expect((await admin('post', `/${quote._id}/send`).send({ expectedVersion: 0 })).status).toBe(200);
  expect((await received()).body.data.quotes).toHaveLength(1);
  for (const path of [`/${quote._id}`, `/${quote._id}/pdf`]) expect((await received(path, otherId)).status).toBe(404);
  expect((await received('', otherId)).body.data.quotes).toEqual([]);
});

test('sent snapshots stay stable until resent; open/close and delete remain admin-only', async () => {
  const quote = await create();
  await admin('post', `/${quote._id}/send`).send({ expectedVersion: 0 });
  const edited = await admin('put', `/${quote._id}/details`).send({ ...Object.fromEntries(Object.entries(data()).filter(([key]) => !['userId', 'requestId'].includes(key))), title: 'Warehouse revised', lines: [{ name: 'New service', quantity: 1, unitPrice: 500 }], expectedVersion: 1 });
  expect(edited.status).toBe(200);
  expect(edited.body.data.quote.revisions).toHaveLength(1);
  expect((await received(`/${quote._id}`)).body.data.quote).toMatchObject({ title: 'Warehouse option A', pricing: { total: 236 } });
  expect((await admin('post', `/${quote._id}/send`).send({ expectedVersion: 2 })).status).toBe(200);
  expect((await received(`/${quote._id}`)).body.data.quote).toMatchObject({ title: 'Warehouse revised', pricing: { total: 590 } });
  expect((await admin('put', `/${quote._id}/status`).send({ status: 'closed', expectedVersion: 3 })).status).toBe(200);
  expect((await received(`/${quote._id}`)).body.data.quote.status).toBe('closed');
  expect((await admin('put', `/${quote._id}/status`).send({ status: 'open', expectedVersion: 4 })).status).toBe(200);
  expect((await admin('delete', `/${quote._id}`).send({ expectedVersion: 5 })).status).toBe(200);
  expect((await received(`/${quote._id}`)).status).toBe(404);
});

test('server rejects stale edits, forged totals, invalid recipients and direct sent-state bypass', async () => {
  const quote = await create();
  expect((await admin('post').send({ ...data(), total: 1 })).status).toBe(400);
  expect((await admin('post').send({ ...data(), userId: otherId })).status).toBe(404);
  expect((await admin('put', `/${quote._id}/status`).send({ status: 'sent', expectedVersion: 0 })).status).toBe(400);
  expect((await admin('delete', `/${quote._id}`).send({ expectedVersion: 9 })).status).toBe(409);
  expect((await admin('post', `/${quote._id}/send`).send({ expectedVersion: 9 })).status).toBe(409);
});

test('permission boundaries protect admin CRUD while recipients have only read/download routes', async () => {
  const quote = await create();
  for (const role of ['customer', 'dealer', 'installer', 'employee-read']) {
    expect((await request.post('/api/admin/customer-quotations').set('x-role', role).send(data())).status).toBe(403);
    expect((await request.delete(`/api/admin/customer-quotations/${quote._id}`).set('x-role', role).send({ expectedVersion: 0 })).status).toBe(403);
  }
  expect((await request.get('/api/admin/customer-quotations').set('x-role', 'employee-read')).status).toBe(200);
  expect((await request.get('/api/admin/customer-quotations').set('x-role', 'employee-write')).status).toBe(403);
  expect((await request.put(`/api/received-quotations/${quote._id}`).set('x-role', 'installer').send({ title: 'Forged' })).status).toBe(404);
  expect((await request.get('/api/admin/customer-quotations')).status).toBe(401);
});


const catalogId = '507f1f77bcf86cd799439021', variantId = '507f1f77bcf86cd799439022';
const catalogProduct = () => ({ _id: catalogId, name: 'IP Camera', isActive: true, sku: 'CAMERA', modelNumber: 'CAM-1', standardPrice: 100, installerPrice: 80, variants: [] });
test('quotation product search uses quotation permission, recipient prices, escaped search and variant-aware pagination', async () => {
  Product.aggregate.mockResolvedValue([{ products: [{ ...catalogProduct(), option: { _id: variantId, name: '4MP', sku: 'CAMERA-4MP', modelNumber: 'CAM-4', standardPrice: 200, installerPrice: 150, stockQuantity: 5 } }], total: [{ count: 25 }] }]);
  const result = await admin('get', '/products').query({ search: 'Camera.*', userId: customerId, page: 2 });
  expect(result.status).toBe(200);
  expect(result.body.data.products[0]).toMatchObject({ productId: catalogId, variantId, name: 'IP Camera — 4MP', unitPrice: 150, productPath: `/products/${catalogId}?variant=${variantId}` });
  expect(result.body.data.pagination).toMatchObject({ total: 25, page: 2, totalPages: 2 });
  const pipeline = Product.aggregate.mock.calls[0][0];
  expect(pipeline[0]).toEqual({ $match: { isActive: true } });
  const search = pipeline.find(stage => stage.$match?.$and).$match.$and[0].$or[0].name;
  expect(search.test('Camera.*')).toBe(true); expect(search.test('Camera Other')).toBe(false);
  expect((await request.get('/api/admin/customer-quotations/products?search=Camera').set('x-role', 'installer')).status).toBe(403);
});

test('linked products keep canonical identity and clickable references through edits and sending', async () => {
  Product.find.mockReturnValue(chain([catalogProduct()]));
  const quote = await create({ ...data(), lines: [{ productId: catalogId, name: 'Forged label', sku: 'FORGED', quantity: 2, unitPrice: 95 }] });
  expect(quote.pricing.lines[0]).toMatchObject({ productId: catalogId, variantId: null, name: 'IP Camera', sku: 'CAMERA', modelNumber: 'CAM-1', quantity: 2, unitPrice: 95 });
  await admin('post', `/${quote._id}/send`).send({ expectedVersion: 0 });
  expect((await received(`/${quote._id}`)).body.data.quote.pricing.lines[0].productId).toBe(catalogId);
  // A later catalog removal does not prevent editing the existing quotation snapshot.
  Product.find.mockReturnValue(chain([]));
  const payload = { ...Object.fromEntries(Object.entries(data()).filter(([key]) => !['userId', 'requestId'].includes(key))), lines: [{ productId: catalogId, name: 'IP Camera', quantity: 3, unitPrice: 95 }], expectedVersion: 1 };
  const edited = await admin('put', `/${quote._id}/details`).send(payload);
  expect(edited.status).toBe(200); expect(edited.body.data.quote.pricing.lines[0]).toMatchObject({ productId: catalogId, sku: 'CAMERA', quantity: 3 });
  expect((await received(`/${quote._id}`)).body.data.quote.pricing.lines[0].quantity).toBe(2);
});

test('new nonexistent products, invalid variants and injected URLs cannot become quotation links', async () => {
  Product.find.mockReturnValue(chain([catalogProduct()]));
  for (const changes of [{ productId: otherId }, { productId: catalogId, variantId }, { productId: catalogId, productUrl: 'javascript:alert(1)' }, { variantId }]) {
    const result = await admin('post').send({ ...data(), lines: [{ name: 'Camera', quantity: 1, unitPrice: 100, ...changes }] });
    expect(result.status).toBe(400);
  }
});


test('unassigned quotations support independent drafts, CRUD and PDF, then can be assigned and sent', async () => {
  const input = data(); delete input.userId; delete input.state; delete input.address;
  const first = await create(input);
  expect(first.userId).toBeNull(); expect(first.customer.name).toBe('Unassigned quotation');
  expect(first.customer.address).toBeUndefined(); expect(first.selection.state).toBeUndefined();
  expect((await create(input))._id).toBe(first._id);
  const second = await create({ ...input, userId: null, requestId: randomUUID(), title: 'Reusable option B' });
  expect(second._id).not.toBe(first._id);
  expect((await admin('get')).body.data.quotes).toHaveLength(2);
  expect((await received()).body.data.quotes).toHaveLength(0);
  expect((await admin('get', `/${first._id}/pdf`)).status).toBe(200);
  expect((await admin('post', `/${first._id}/send`).send({ expectedVersion: 0 })).status).toBe(400);
  expect(pushService.sendToUser).not.toHaveBeenCalled();
  const { requestId, ...fields } = input;
  const assigned = await admin('put', `/${first._id}/details`).send({ ...fields, userId: customerId, expectedVersion: 0 });
  expect(assigned.status).toBe(200); expect(assigned.body.data.quote.userId).toBe(customerId);
  expect((await admin('post', `/${first._id}/send`).send({ expectedVersion: 1 })).status).toBe(200);
  expect((await received()).body.data.quotes).toHaveLength(1);
  expect((await admin('put', `/${first._id}/details`).send({ ...fields, userId: null, expectedVersion: 2 })).status).toBe(400);
  expect((await admin('delete', `/${second._id}`).send({ expectedVersion: 0 })).status).toBe(200);
});

 test('dealer quotations retain firm-first identity and a separate contact name', async () => {
  User.findOne.mockReturnValue(chain({ _id: customerId, fullName: 'Amit', role: 'dealer', phone: '9876543210' }));
  jest.spyOn(DealerProfile, 'findOne').mockReturnValue(chain({ companyName: 'Security House' }));
  const quote = await create();
  expect(quote.customer).toMatchObject({ name: 'Security House · Amit', companyName: 'Security House', contactName: 'Amit' });
});
