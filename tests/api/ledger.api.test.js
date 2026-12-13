import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { randomUUID } from 'node:crypto';
import { authorize } from '../../backend/src/middlewares/auth.middleware.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { AppError } from '../../backend/src/utils/AppError.js';
const id = '507f1f77bcf86cd799439011', actor = '507f1f77bcf86cd799439012';
const list = jest.fn(), details = jest.fn(), create = jest.fn(), bills = jest.fn();
jest.unstable_mockModule('../../backend/src/services/ledger.service.js', () => ({ listLedgerAccounts: list, getLedgerAccount: details, createLedgerEntry: create, listLedgerBills: bills }));
jest.unstable_mockModule('../../backend/src/middlewares/auth.middleware.js', () => ({ authorize, authenticate: (req, res, next) => {
  const role = req.headers['x-role']; if (!role) return res.sendStatus(401);
  req.user = { _id: actor, role: role.startsWith('employee') ? 'admin' : role, isEmployee: role.startsWith('employee') };
  req.adminAccess = { isEmployee: true, accessRoleActive: true, permissions: { ledger: { read: ['employee-read', 'employee-both'].includes(role), write: ['employee-write', 'employee-both'].includes(role) } } }; next();
} }));
const { default: routes } = await import('../../backend/src/routes/ledger.routes.js');
let request;
beforeEach(() => {
  bills.mockResolvedValue({ bills: [], total: 0, page: 1, pages: 1 });
  list.mockResolvedValue({ accounts: [{ name: 'Buyer', role: 'customer', balance: 100 }], total: 1, summary: { count: 1, outstanding: 100 } });
  details.mockResolvedValue({ user: { fullName: 'Buyer', phone: '9876543210' }, events: [{ description: 'Opening due', debit: 100, balance: 100 }], total: 1, balance: 100, statement: { openingBalance: 0, debit: 100, credit: 0, closingBalance: 100 } });
  create.mockResolvedValue({ resultingBalance: 50, reason: 'Received payment' });
  const app = express(); app.use(express.json()); app.use('/api/admin/ledger', routes); app.use(errorHandler); request = supertest(app);
});
afterEach(() => { jest.clearAllMocks(); });
const post = body => request.post(`/api/admin/ledger/accounts/${id}/entries`).send(body);
const input = () => ({ type: 'payment', amount: 50, method: 'cash', expectedBalance: 100, requestId: randomUUID(), reason: 'Received payment' });
const binary = (res, callback) => { const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => callback(null, Buffer.concat(chunks))); };
test('ledger reads, statements and exports require ledger read permission', async () => {
  for (const path of ['/accounts', '/accounts/export?format=pdf', `/accounts/${id}`, `/accounts/${id}/bills`, `/accounts/${id}/statement?format=xlsx`]) {
    expect((await request.get(`/api/admin/ledger${path}`)).status).toBe(401);
    for (const role of ['customer', 'dealer', 'employee-write', 'employee-denied']) expect((await request.get(`/api/admin/ledger${path}`).set('x-role', role)).status).toBe(403);
    const response = await request.get(`/api/admin/ledger${path}`).set('x-role', 'employee-read'); expect(response.status).toBe(200); expect(response.headers['cache-control']).toContain('no-store');
  }
});
test('writes require ledger write permission; write-only roles cannot read financial data in mutation responses', async () => {
  expect((await post(input())).status).toBe(401);
  for (const role of ['customer', 'dealer', 'employee-read']) expect((await post(input()).set('x-role', role)).status).toBe(403);
  const response = await post(input()).set('x-role', 'employee-write'); expect(response.status).toBe(200); expect(response.body.data).toEqual({ saved: true });
  const owner = await post(input()).set('x-role', 'admin'); expect(owner.body.data.resultingBalance).toBe(50);
  expect(create).toHaveBeenCalledWith(id, expect.objectContaining({ type: 'payment', amount: 50 }), actor);
});
test('validated filters reach list, full exports and statement queries consistently', async () => {
  await request.get('/api/admin/ledger/accounts').set('x-role', 'admin').query({ role: 'dealer', balance: 'overdue', search: 'Asha', page: 2 });
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'dealer', balance: 'overdue', search: 'Asha', page: 2 }));
  for (const format of ['pdf', 'xlsx']) {
    const response = await request.get(`/api/admin/ledger/accounts/${id}/statement`).set('x-role', 'admin').query({ from: '2026-11-01', to: '2026-11-29', format }).buffer(true).parse(binary);
    expect(response.status).toBe(200); expect(response.headers['content-disposition']).toContain(`.${format}`); expect(details).toHaveBeenLastCalledWith(id, expect.objectContaining({ from: '2026-11-01', to: '2026-11-29', format }), true);
    expect(response.body.subarray(0, format === 'pdf' ? 4 : 2).toString()).toBe(format === 'pdf' ? '%PDF' : 'PK');
  }
});
test('invalid monetary amounts, forged fields, IDs, dates and stale writes give useful errors', async () => {
  for (const body of [{ ...input(), amount: -1 }, { ...input(), amount: .001 }, { ...input(), reason: '' }, { ...input(), userId: actor }, { ...input(), expectedBalance: undefined }]) expect((await post(body).set('x-role', 'admin')).status).toBe(400);
  expect((await request.get('/api/admin/ledger/accounts/bad-id').set('x-role', 'admin')).status).toBe(400);
  expect((await request.get(`/api/admin/ledger/accounts/${id}?from=2026-12-01&to=2026-11-01`).set('x-role', 'admin')).status).toBe(400);
  create.mockRejectedValueOnce(new AppError('The balance changed. Refresh.', 409, 'LEDGER_CONFLICT'));
  const response = await post(input()).set('x-role', 'admin'); expect(response.status).toBe(409); expect(response.body.message).toContain('balance changed');
});

test('account bill search passes scoped, validated filters and pagination to the service', async () => {
  const response = await request.get(`/api/admin/ledger/accounts/${id}/bills`).set('x-role', 'employee-read').query({ search: 'Camera 02/12/2026', date: '2026-12-02', page: 2 });
  expect(response.status).toBe(200);
  expect(bills).toHaveBeenCalledWith(id, { search: 'Camera 02/12/2026', date: '2026-12-02', page: 2, limit: 20 });
  expect((await request.get(`/api/admin/ledger/accounts/${id}/bills?date=2026-02-30`).set('x-role', 'admin')).status).toBe(400);
});
test('selected and unallocated receipts are optional while inconsistent bill metadata is rejected', async () => {
  expect((await post({ ...input(), allocationMode: 'bill', billId: actor }).set('x-role', 'admin')).status).toBe(200);
  expect(create).toHaveBeenLastCalledWith(id, expect.objectContaining({ allocationMode: 'bill', billId: actor }), actor);
  expect((await post({ ...input(), allocationMode: 'account' }).set('x-role', 'admin')).status).toBe(200);
  expect((await post(input()).set('x-role', 'admin')).status).toBe(200);
  for (const body of [{ ...input(), allocationMode: 'bill' }, { ...input(), allocationMode: 'account', billId: actor }, { ...input(), billId: actor }, { ...input(), allocationMode: 'bill', billId: 'wrong-id' }, { ...input(), type: 'credit', allocationMode: 'bill', billId: actor }]) expect((await post(body).set('x-role', 'admin')).status).toBe(400);
});


test('installer account filter is accepted for ledger listing and exports', async () => {
  for (const path of ['/accounts', '/accounts/export?format=xlsx']) {
    const response = await request.get(`/api/admin/ledger${path}`).set('x-role', 'admin').query({ role: 'installer' });
    expect(response.status).toBe(200);
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'installer' }), ...(path.includes('export') ? [true] : []));
  }
});
