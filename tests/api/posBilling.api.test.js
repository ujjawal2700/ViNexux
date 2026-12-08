import { beforeEach, afterEach, describe, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import posRoutes from '../../backend/src/routes/pos.routes.js';
import publicPosRoutes from '../../backend/src/routes/publicPos.routes.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { deliveryNoteService } from '../../backend/src/services/deliveryNote.service.js';
import { AccessRole } from '../../backend/src/models/AccessRole.js';
import { posService } from '../../backend/src/services/pos.service.js';
import { posCustomerService } from '../../backend/src/services/posCustomer.service.js';
import { customerInvoiceService } from '../../backend/src/services/customerInvoice.service.js';
import { AppError } from '../../backend/src/utils/AppError.js';
import { User } from '../../backend/src/models/User.js';
import { Session } from '../../backend/src/models/Session.js';
import { generateAccessToken } from '../../backend/src/utils/token.util.js';
import { posAdminId, posInput, posInvoiceFixture } from '../helpers/posFixture.js';

let request, adminToken, customerToken;
beforeEach(() => {
  const app = express(); app.use(express.json()); app.use('/api/admin/pos', posRoutes); app.use('/api/pos', publicPosRoutes); app.use(errorHandler);
  request = supertest(app);
  adminToken = generateAccessToken({ userId: posAdminId, sessionId: 'admin-session', role: 'admin' });
  customerToken = generateAccessToken({ userId: '507f1f77bcf86cd799439025', sessionId: 'customer-session', role: 'customer' });
  jest.spyOn(Session, 'findOne').mockImplementation(async query => ({ sessionId: query.sessionId, userType: 'admin', isActive: true, lastActiveAt: new Date(), expiresAt: new Date(Date.now() + 86400000) }));
  jest.spyOn(User, 'findById').mockImplementation(async id => ({ _id: id, role: id === posAdminId ? 'admin' : 'customer', accountStatus: 'active' }));
});
afterEach(() => jest.restoreAllMocks());

describe('POS API access and output contracts', () => {
  test('invoice preview is protected, validated and returns a PDF without creating a sale', async () => {
    const fixture = { ...posInvoiceFixture(), preview: true, invoiceNumber: 'Assigned on creation' };
    const preview = jest.spyOn(posService, 'previewSale').mockResolvedValue(fixture);
    const create = jest.spyOn(posService, 'createSale');
    const path = '/api/admin/pos/sales/preview';
    expect((await request.post(path).send(posInput())).status).toBe(401);
    expect((await request.post(path).auth(customerToken, { type: 'bearer' }).send(posInput())).status).toBe(403);
    expect((await request.post(path).auth(adminToken, { type: 'bearer' }).send({ ...posInput(), billType: 'b2b' })).status).toBe(400);
    for (const input of [posInput(), posInput({ billType: 'b2b', invoiceNumber: 'FIRM/001' })]) {
      const result = await request.post(path).auth(adminToken, { type: 'bearer' }).send(input);
      expect(result.status).toBe(200); expect(result.body.subarray(0, 5).toString()).toBe('%PDF-');
      expect(result.headers['cache-control']).toBe('private, no-store');
    }
    expect(preview).toHaveBeenCalledTimes(2); expect(create).not.toHaveBeenCalled();
  });
  test('customer history requires authentication and passes the server account to its ownership filter', async () => {
    const list = jest.spyOn(customerInvoiceService, 'list').mockResolvedValue({ invoices: [], total: 0, page: 1, pages: 0 });
    expect((await request.get('/api/pos/my-invoices')).status).toBe(401);
    expect((await request.get('/api/pos/my-invoices').auth(adminToken, { type: 'bearer' })).status).toBe(403);
    const result = await request.get('/api/pos/my-invoices?phone=another-customer&page=2').auth(customerToken, { type: 'bearer' });
    expect(result.status).toBe(200);
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ _id: '507f1f77bcf86cd799439025' }), { page: 2 });
  });
  test('customer PDF retrieval enforces ownership and returns a downloadable PDF', async () => {
    const fixture = posInvoiceFixture();
    const get = jest.spyOn(customerInvoiceService, 'get').mockRejectedValueOnce(new AppError('Invoice not found for your account.', 404));
    expect((await request.get(`/api/pos/my-invoices/${fixture._id}/pdf`)).status).toBe(401);
    expect((await request.get(`/api/pos/my-invoices/${fixture._id}/pdf`).auth(customerToken, { type: 'bearer' })).status).toBe(404);
    get.mockResolvedValueOnce(fixture);
    const result = await request.get(`/api/pos/my-invoices/${fixture._id}/pdf`).auth(customerToken, { type: 'bearer' });
    expect(result.status).toBe(200); expect(result.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(get).toHaveBeenCalledWith(expect.objectContaining({ _id: '507f1f77bcf86cd799439025' }), fixture._id);
  });
  test.each(['/settings', '/products', '/customers', '/customer?phone=9876543210', '/held', '/sales', '/sales/export'])('rejects anonymous and customer access to %s', async path => {
    expect((await request.get(`/api/admin/pos${path}`)).status).toBe(401);
    expect((await request.get(`/api/admin/pos${path}`).auth(customerToken, { type: 'bearer' })).status).toBe(403);
  });
  test('validates create-sale inputs and discards client-supplied totals and seller details', async () => {
    const create = jest.spyOn(posService, 'createSale').mockResolvedValue(posInvoiceFixture());
    const bad = posInput(); bad.items[0].quantity = -1;
    expect((await request.post('/api/admin/pos/sales').auth(adminToken, { type: 'bearer' }).send(bad)).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
    const valid = posInput();
    const result = await request.post('/api/admin/pos/sales').auth(adminToken, { type: 'bearer' }).send({ ...valid, total: 0.01, seller: { name: 'fake' } });
    expect(result.status).toBe(200);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ requestId: valid.requestId }), posAdminId);
    expect(create.mock.calls[0][0].total).toBeUndefined(); expect(create.mock.calls[0][0].seller).toBeUndefined();
  });
  test('dealer creation requires a custom number after preflight; retail numbering stays server managed', async () => {
    const create = jest.spyOn(posService, 'createSale').mockResolvedValue(posInvoiceFixture());
    const preflight = jest.spyOn(posService, 'validateSale').mockResolvedValue({ ready: true });
    const dealer = posInput({ billType: 'b2b' });
    const post = (path, body) => request.post(`/api/admin/pos/${path}`).auth(adminToken, { type: 'bearer' }).send(body);
    expect((await post('sales/validate', dealer)).status).toBe(200);
    expect(preflight).toHaveBeenCalled();
    for (const invoiceNumber of [undefined, '', '  ', 'BAD NUMBER', '../bad']) {
      expect((await post('sales', { ...dealer, invoiceNumber })).status).toBe(400);
    }
    expect(create).not.toHaveBeenCalled();
    expect((await post('sales', { ...dealer, invoiceNumber: ' dealer/26-001 ' })).status).toBe(200);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: 'DEALER/26-001' }), posAdminId);
    expect((await post('sales', posInput())).status).toBe(200);
    expect((await post('sales', { ...dealer, documentType: 'delivery-note' })).status).toBe(200);
  });
  test('rejects invalid calendar date filters before querying the sales register', async () => {
    const list = jest.spyOn(posService, 'listSales');
    const result = await request.get('/api/admin/pos/sales?from=2026-02-31').auth(adminToken, { type: 'bearer' });
    expect(result.status).toBe(400); expect(list).not.toHaveBeenCalled();
  });
  test('authenticated invoice endpoint returns a real PDF', async () => {
    const invoice = posInvoiceFixture(); jest.spyOn(posService, 'getSale').mockResolvedValue(invoice);
    const result = await request.get(`/api/admin/pos/sales/${invoice._id}/invoice`).auth(adminToken, { type: 'bearer' });
    expect(result.status).toBe(200); expect(result.headers['content-type']).toContain('application/pdf');
    expect(result.body.subarray(0, 5).toString()).toBe('%PDF-');
  });
  test('shared invoice links expose only the PDF and disable caching / indexing', async () => {
    const fixture = posInvoiceFixture();
    jest.spyOn(posService, 'getSharedSale').mockResolvedValue(fixture);
    const result = await request.get(`/api/pos/invoices/${'a'.repeat(64)}`);
    expect(result.status).toBe(200); expect(result.headers['content-type']).toContain('application/pdf');
    expect(result.headers['cache-control']).toBe('private, no-store'); expect(result.headers['x-robots-tag']).toContain('noindex');
  });
  test('malformed public invoice tokens fail without database access', async () => {
    expect((await request.get('/api/pos/invoices/guess')).status).toBe(404);
  });
  test('Excel export returns a downloadable XLSX for the requested filters', async () => {
    const exporter = jest.spyOn(posService, 'exportSales').mockResolvedValue([posInvoiceFixture()]);
    const result = await request.get('/api/admin/pos/sales/export?from=2026-10-01&to=2026-10-13').auth(adminToken, { type: 'bearer' });
    expect(result.status).toBe(200); expect(result.headers['content-type']).toContain('spreadsheetml');
    expect(result.headers['content-disposition']).toContain('vinexus-offline-sales.xlsx');
    expect(exporter).toHaveBeenCalledWith(expect.objectContaining({ from: '2026-10-01', to: '2026-10-13' }));
  });
  test('sales register PDF exports all filtered bills with authentication and no caching', async () => {
    const exporter = jest.spyOn(posService, 'exportSales').mockResolvedValue([posInvoiceFixture()]);
    const path = '/api/admin/pos/sales/export/pdf?from=2026-10-01&to=2026-10-13&search=Camera&status=completed&page=2';
    expect((await request.get(path)).status).toBe(401);
    expect((await request.get(path).auth(customerToken, { type: 'bearer' })).status).toBe(403);
    expect(exporter).not.toHaveBeenCalled();
    const result = await request.get(path).auth(adminToken, { type: 'bearer' });
    expect(result.status).toBe(200);
    expect(result.headers['content-type']).toContain('application/pdf');
    expect(result.headers['content-disposition']).toContain('vinexus-sales-register.pdf');
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(result.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(exporter).toHaveBeenCalledWith(expect.objectContaining({ documentType: 'invoice', from: '2026-10-01', to: '2026-10-13', search: 'Camera', status: 'completed' }));
    exporter.mockClear();
    expect((await request.get('/api/admin/pos/sales/export/pdf?from=2026-02-31').auth(adminToken, { type: 'bearer' })).status).toBe(400);
    expect(exporter).not.toHaveBeenCalled();
  });
  test('OTP endpoints require an admin and validate the verification code', async () => {
    const send = jest.spyOn(posCustomerService, 'sendOtp').mockResolvedValue({ phone: '9876543210' });
    const verify = jest.spyOn(posCustomerService, 'verifyOtp').mockResolvedValue({ verified: true });
    expect((await request.post('/api/admin/pos/customer/otp').send({ phone: '9876543210' })).status).toBe(401);
    expect((await request.post('/api/admin/pos/customer/otp').auth(customerToken, { type: 'bearer' }).send({ phone: '9876543210' })).status).toBe(403);
    expect((await request.post('/api/admin/pos/customer/otp').auth(adminToken, { type: 'bearer' }).send({ phone: '9876543210' })).status).toBe(200);
    expect(send).toHaveBeenCalledWith('9876543210', posAdminId, 'b2c');
    expect((await request.post('/api/admin/pos/customer/verify').auth(adminToken, { type: 'bearer' }).send({ phone: '9876543210', otp: 'bad' })).status).toBe(400);
    expect(verify).not.toHaveBeenCalled();
    expect((await request.post('/api/admin/pos/customer/verify').auth(adminToken, { type: 'bearer' }).send({ phone: '9876543210', otp: '123456' })).status).toBe(200);
    expect(verify).toHaveBeenCalledWith('9876543210', '123456', posAdminId);
  });
  test('customer persistence rejects unverified new phones and returns saved details for valid requests', async () => {
    const save = jest.spyOn(posCustomerService, 'save').mockRejectedValueOnce(new AppError('Verify the new customer phone number by OTP before saving.', 403));
    const input = posInput().customer;
    expect((await request.put('/api/admin/pos/customer').auth(adminToken, { type: 'bearer' }).send(input)).status).toBe(403);
    save.mockResolvedValueOnce({ customer: input, found: true, needsVerification: false });
    const result = await request.put('/api/admin/pos/customer').auth(adminToken, { type: 'bearer' }).send(input);
    expect(result.status).toBe(200); expect(result.body.data.customer).toMatchObject(input);
  });
});


test('POS customer save and invoice creation accept an omitted PIN and reject a malformed one', async () => {
  const save = jest.spyOn(posCustomerService, 'save').mockResolvedValue({ customer: { ...posInput().customer, pincode: '' } });
  const create = jest.spyOn(posService, 'createSale').mockResolvedValue(posInvoiceFixture());
  const customer = { ...posInput().customer }; delete customer.pincode;
  expect((await request.put('/api/admin/pos/customer').auth(adminToken, { type: 'bearer' }).send(customer)).status).toBe(200);
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ pincode: '' }), posAdminId, 'b2c');
  const input = posInput(); delete input.customer.pincode;
  expect((await request.post('/api/admin/pos/sales').auth(adminToken, { type: 'bearer' }).send(input)).status).toBe(200);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ customer: expect.objectContaining({ pincode: '' }) }), posAdminId);
  expect((await request.put('/api/admin/pos/customer').auth(adminToken, { type: 'bearer' }).send({ ...customer, pincode: '123' })).status).toBe(400);
});


test('super admin can record a return with refund method while customers and dealers cannot mutate it', async () => {
  const returns = jest.spyOn(posService, 'returnItems').mockResolvedValue(posInvoiceFixture());
  const refund = jest.spyOn(posService, 'addPayment').mockResolvedValue(posInvoiceFixture());
  const id = posInvoiceFixture()._id;
  const input = { requestId: '310d5563-49b4-4405-a44b-c350c2d07051', reason: 'Customer returned camera', items: [{ productId: posInput().items[0].productId, quantity: 1 }], refund: { method: 'upi', reference: 'UPI-123' } };
  expect((await request.post(`/api/admin/pos/sales/${id}/returns`).send(input)).status).toBe(401);
  expect((await request.post(`/api/admin/pos/sales/${id}/returns`).auth(customerToken, { type: 'bearer' }).send(input)).status).toBe(403);
  expect(returns).not.toHaveBeenCalled();
  expect((await request.post(`/api/admin/pos/sales/${id}/returns`).auth(adminToken, { type: 'bearer' }).send(input)).status).toBe(200);
  expect(returns).toHaveBeenCalledWith(id, input, posAdminId);
  for (const invalid of [{ method: 'card' }, { method: 'cash', amount: 99999 }]) expect((await request.post(`/api/admin/pos/sales/${id}/returns`).auth(adminToken, { type: 'bearer' }).send({ ...input, refund: invalid })).status).toBe(400);
  expect((await request.post(`/api/admin/pos/sales/${id}/refunds`).auth(customerToken, { type: 'bearer' }).send({ ...input.refund, amount: 3550, requestId: input.requestId })).status).toBe(403);
  expect(refund).not.toHaveBeenCalled();
});

test('dealer accounts read only their own return and refund records through the same invoice owner filter', async () => {
  User.findById.mockImplementation(async id => ({ _id: id, role: id === posAdminId ? 'admin' : 'dealer', accountStatus: 'active' }));
  const list = jest.spyOn(customerInvoiceService, 'list').mockResolvedValue({ invoices: [], total: 0, page: 1, pages: 0 });
  const result = await request.get('/api/pos/my-invoices').auth(customerToken, { type: 'bearer' });
  expect(result.status).toBe(200);
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ role: 'dealer', _id: '507f1f77bcf86cd799439025' }), expect.anything());
});


test('invoice contact edit is restricted and rejects changes to financial records', async () => {
  const update = jest.spyOn(posService, 'editSale').mockResolvedValue(posInvoiceFixture());
  const id = posInvoiceFixture()._id;
  const body = { expectedUpdatedAt: '2026-11-24T10:00:00.000Z', customer: posInput().customer, notes: 'Delivery note' };
  expect((await request.put(`/api/admin/pos/sales/${id}`).send(body)).status).toBe(401);
  expect((await request.put(`/api/admin/pos/sales/${id}`).auth(customerToken, { type: 'bearer' }).send(body)).status).toBe(403);
  expect(update).not.toHaveBeenCalled();
  expect((await request.put(`/api/admin/pos/sales/${id}`).auth(adminToken, { type: 'bearer' }).send(body)).status).toBe(200);
  expect(update).toHaveBeenCalledWith(id, body, posAdminId);
  for (const injected of [{ total: 1 }, { items: [] }, { payments: [] }, { customerId: posAdminId }]) expect((await request.put(`/api/admin/pos/sales/${id}`).auth(adminToken, { type: 'bearer' }).send({ ...body, ...injected })).status).toBe(400);
});


test('full invoice edit validates line quantities/prices and accepts a settlement method without client totals', async () => {
  const update = jest.spyOn(posService, 'editSale').mockResolvedValue(posInvoiceFixture());
  const body = { expectedUpdatedAt: '2026-11-24T10:00:00.000Z', editRequestId: '310d5563-49b4-4405-a44b-c350c2d07051', customer: posInput().customer, items: posInput().items, taxMode: 'inclusive', roundOff: true, billType: 'b2c', settlement: { method: 'upi', reference: 'COLLECTED' } };
  const path = `/api/admin/pos/sales/${posInvoiceFixture()._id}`;
  const result = await request.put(path).auth(adminToken, { type: 'bearer' }).send(body);
  expect(result.status).toBe(200); expect(update).toHaveBeenCalledWith(posInvoiceFixture()._id, expect.objectContaining({ items: body.items, settlement: body.settlement }), posAdminId);
  for (const items of [[], [{ ...body.items[0], quantity: 0 }], [{ ...body.items[0], unitPrice: -1 }], [body.items[0], body.items[0]]]) expect((await request.put(path).auth(adminToken, { type: 'bearer' }).send({ ...body, items })).status).toBe(400);
  expect((await request.put(path).auth(adminToken, { type: 'bearer' }).send({ ...body, total: 1 })).status).toBe(400);
});


test('POS passes B2B context through dealer lookup and billing detail saving', async () => {
  const input = posInput().customer;
  const lookup = jest.spyOn(posCustomerService, 'lookup').mockResolvedValue({ found: true, customer: input, needsVerification: false });
  const save = jest.spyOn(posCustomerService, 'save').mockResolvedValue({ found: true, customer: input });
  expect((await request.get('/api/admin/pos/customer').query({ phone: input.phone, billType: 'b2b' }).auth(adminToken, { type: 'bearer' })).status).toBe(200);
  expect(lookup).toHaveBeenCalledWith(input.phone, posAdminId, 'b2b');
  expect((await request.put('/api/admin/pos/customer').query({ billType: 'b2b' }).auth(adminToken, { type: 'bearer' }).send(input)).status).toBe(200);
  expect(save).toHaveBeenCalledWith(input, posAdminId, 'b2b');
  expect((await request.get('/api/admin/pos/customer').query({ phone: input.phone, billType: 'invalid' }).auth(adminToken, { type: 'bearer' })).status).toBe(400);
});


test('delivery notes accept zero or partial receipts with validated dispatch and due dates', async () => {
  const create = jest.spyOn(posService, 'createSale').mockResolvedValue({ ...posInvoiceFixture(), documentType: 'delivery-note' });
  const body = { ...posInput(), documentType: 'delivery-note', dispatchDetails: { date: '2026-11-25', vehicleNumber: 'RJ20-1234' }, dueDate: '2026-12-05', payments: [{ method: 'cash', amount: 0, requestId: posInput().requestId }] };
  expect((await request.post('/api/admin/pos/sales').auth(adminToken, { type: 'bearer' }).send(body)).status).toBe(200);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ documentType: 'delivery-note', dueDate: '2026-12-05', payments: [expect.objectContaining({ amount: 0 })] }), posAdminId);
  for (const change of [{ dueDate: '2026-02-31' }, { dispatchDetails: { date: 'bad' } }]) expect((await request.post('/api/admin/pos/sales').auth(adminToken, { type: 'bearer' }).send({ ...body, ...change })).status).toBe(400);
});
test('account balances and delivery note invoicing require super admin access', async () => {
  const id = posInvoiceFixture()._id;
  const balance = jest.spyOn(deliveryNoteService, 'balance').mockResolvedValue({ balanceDue: 100, documents: [] });
  const invoice = jest.spyOn(deliveryNoteService, 'invoice').mockResolvedValue(posInvoiceFixture());
  const body = { requestId: posInput().requestId, noteIds: [id] };
  expect((await request.get(`/api/admin/pos/account-balances/${id}`)).status).toBe(401);
  const result = await request.get(`/api/admin/pos/account-balances/${id}`).auth(adminToken, { type: 'bearer' });
  expect(result.status).toBe(200); expect(result.headers['cache-control']).toBe('private, no-store'); expect(balance).toHaveBeenCalledWith(id);
  expect((await request.post('/api/admin/pos/delivery-notes/invoice').auth(adminToken, { type: 'bearer' }).send({ ...body, noteIds: [id, id] })).status).toBe(400);
  expect((await request.post('/api/admin/pos/delivery-notes/invoice').auth(adminToken, { type: 'bearer' }).send(body)).status).toBe(200);
  expect(invoice).toHaveBeenCalledWith(body, posAdminId);
  User.findById.mockImplementation(async userId => ({ _id: userId, role: 'admin', isEmployee: true, accessRoleId: id }));
  jest.spyOn(AccessRole, 'findById').mockReturnValue({ lean: async () => ({ isActive: true, permissions: { pos: { read: true, write: true } } }) });
  expect((await request.get(`/api/admin/pos/account-balances/${id}`).auth(adminToken, { type: 'bearer' })).status).toBe(403);
  expect((await request.post('/api/admin/pos/delivery-notes/invoice').auth(adminToken, { type: 'bearer' }).send(body)).status).toBe(403);
});


test('balance endpoint is private, own-account only, and contains no ledger history', async () => {
  const aggregate = jest.spyOn(User, 'aggregate').mockResolvedValue([{ balance: 125, overdue: 50, email: 'private@example.test', docs: [{ secret: true }] }]);
  expect((await request.get('/api/pos/my-balance')).status).toBe(401);
  expect((await request.get('/api/pos/my-balance').set('Authorization', `Bearer ${adminToken}`)).status).toBe(403);
  const response = await request.get(`/api/pos/my-balance?userId=${posAdminId}`).set('Authorization', `Bearer ${customerToken}`);
  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toContain('no-store');
  expect(response.body.data).toEqual({ closingBalance: 125, outstanding: 125, creditBalance: 0, overdue: 50 });
  expect(String(aggregate.mock.calls[0][0][0].$match._id)).toBe('507f1f77bcf86cd799439025');
});
