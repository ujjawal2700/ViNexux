import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { authorize } from '../../backend/src/middlewares/auth.middleware.js';
import { Product } from '../../backend/src/models/Product.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
jest.unstable_mockModule('../../backend/src/middlewares/auth.middleware.js', () => ({ authorize, authenticate: (req, res, next) => {
  const role = req.headers['x-role']; if (!role) return res.sendStatus(401);
  req.user = { role: role.startsWith('employee') ? 'admin' : role, isEmployee: role.startsWith('employee') };
  req.adminAccess = { isEmployee: true, accessRoleActive: true, permissions: role === 'employee-read' ? { reports: { read: true, write: false } } : {} }; next();
} }));
const { default: router } = await import('../../backend/src/routes/adminReport.routes.js');
let request, pipeline, count;
beforeEach(() => {
  count = 1;
  jest.spyOn(Product, 'aggregate').mockImplementation(stages => {
    pipeline = stages;
    const rows = [{ name: '=literal, not a formula', quantity: 5, retailPrice: 200, createdAt: new Date('2026-11-29T00:00:00+05:30') }], summary = [{ count, quantity: 5 }];
    return { allowDiskUse: async () => stages.at(-1).$facet ? [{ rows, summary }] : stages.at(-1).$group ? summary : rows };
  });
  const app = express(); app.use('/api/admin/reports', router); app.use(errorHandler); request = supertest(app);
});
afterEach(() => jest.restoreAllMocks());
const binary = (res, callback) => { const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => callback(null, Buffer.concat(chunks))); };
test('reports and exports require administrator report-read permission', async () => {
  for (const endpoint of ['/detailed', '/detailed/export', '/options']) {
    expect((await request.get(`/api/admin/reports${endpoint}`)).status).toBe(401);
    for (const role of ['customer', 'dealer', 'employee-denied']) expect((await request.get(`/api/admin/reports${endpoint}`).set('x-role', role)).status).toBe(403);
  }
  expect((await request.get('/api/admin/reports/detailed').query({ type: 'products' }).set('x-role', 'employee-read')).status).toBe(200);
});
test('listing and exports share validated filters; both file formats have the right headers and no-store', async () => {
  const query = { type: 'products', from: '2026-11-29', to: '2026-11-29', stock: 'in-stock', startTime: '00:00', endTime: '01:00' };
  const listed = await request.get('/api/admin/reports/detailed').query(query).set('x-role', 'admin'); expect(listed.status).toBe(200);
  const filterStages = pipeline.slice(0, -1);
  for (const format of ['pdf', 'xlsx']) {
    const response = await request.get('/api/admin/reports/detailed/export').query({ ...query, format }).set('x-role', 'admin').buffer(true).parse(binary);
    expect(response.status).toBe(200); expect(response.headers['cache-control']).toBe('no-store'); expect(response.headers['content-disposition']).toContain(`.${format}`); expect(pipeline.slice(0, -2)).toEqual(filterStages);
    expect(response.body.subarray(0, format === 'pdf' ? 4 : 2).toString()).toBe(format === 'pdf' ? '%PDF' : 'PK');
  }
});
test('invalid filters are rejected and oversized exports fail explicitly without a partial file', async () => {
  for (const query of [{ type: 'missing' }, { type: 'products', from: '2026-02-30' }, { type: 'products', billType: 'b2b' }, { type: 'sales', sortBy: 'secret' }]) expect((await request.get('/api/admin/reports/detailed').set('x-role', 'admin').query(query)).status).toBe(400);
  count = 10001; const response = await request.get('/api/admin/reports/detailed/export').set('x-role', 'admin').query({ type: 'products', format: 'pdf' }); expect(response.status).toBe(422); expect(response.body.message).toContain('10,000');
});
