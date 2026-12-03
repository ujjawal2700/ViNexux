import { beforeEach, afterEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import routes from '../../backend/src/routes/adminCustomer.routes.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { User } from '../../backend/src/models/User.js';
import { Session } from '../../backend/src/models/Session.js';
import { generateAccessToken } from '../../backend/src/utils/token.util.js';

const adminId = '507f1f77bcf86cd799439024', customerId = '507f1f77bcf86cd799439025';
let request, update;
const token = role => generateAccessToken({ userId: role === 'admin' ? adminId : customerId, sessionId: `${role}-session`, role });
beforeEach(() => {
  const app = express(); app.use(express.json()); app.use('/api/admin/customers', routes); app.use(errorHandler); request = supertest(app);
  jest.spyOn(Session, 'findOne').mockResolvedValue({ isActive: true, lastActiveAt: new Date(), expiresAt: new Date(Date.now() + 86400000) });
  jest.spyOn(User, 'findById').mockImplementation(async id => ({ _id: id, role: id === adminId ? 'admin' : 'customer', accountStatus: 'active' }));
  update = jest.spyOn(User, 'findOneAndUpdate').mockImplementation((filter, changes) => ({ select() { return this; }, lean: async () => ({ _id: customerId, role: 'customer', ...changes.$set }) }));
});
afterEach(() => jest.restoreAllMocks());
const path = `/api/admin/customers/${customerId}/pricing`;

const mockCustomerList = () => {
  jest.spyOn(User, 'countDocuments').mockResolvedValue(0);
  const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => [] };
  jest.spyOn(User, 'find').mockReturnValue(chain);
};

test.each([
  ['true', true], ['false', { $ne: true }],
])('customer list preserves and applies dealer-price filter %s to rows and counts', async (value, expected) => {
  mockCustomerList();
  const result = await request.get('/api/admin/customers').auth(token('admin'), { type: 'bearer' }).query({ showDealerPrices: value, accountStatus: 'active', search: 'Customer', page: '2' });
  expect(result.status).toBe(200);
  const filter = expect.objectContaining({ role: 'customer', showDealerPrices: expected, $and: expect.any(Array) });
  expect(User.find).toHaveBeenCalledWith(filter);
  expect(User.countDocuments).toHaveBeenCalledWith(filter);
  expect(result.body.data.pagination.currentPage).toBe(2);
});

test('all price access omits the pricing filter and keeps the list restricted to customers', async () => {
  mockCustomerList();
  expect((await request.get('/api/admin/customers').auth(token('admin'), { type: 'bearer' })).status).toBe(200);
  expect(User.find).toHaveBeenCalledWith({ role: 'customer' });
});

test.each(['', 'yes', '1', 'FALSE'])('rejects invalid dealer-price filter %j', async value => {
  mockCustomerList();
  expect((await request.get('/api/admin/customers').auth(token('admin'), { type: 'bearer' }).query({ showDealerPrices: value })).status).toBe(400);
  expect(User.find).not.toHaveBeenCalled();
});

test('only admins can change dealer-price access', async () => {
  expect((await request.put(path).send({ showDealerPrices: true })).status).toBe(401);
  expect((await request.put(path).auth(token('customer'), { type: 'bearer' }).send({ showDealerPrices: true })).status).toBe(403);
  expect(update).not.toHaveBeenCalled();
});
test.each([true, false])('toggle %s updates only customer pricing and preserves customer role', async showDealerPrices => {
  const result = await request.put(path).auth(token('admin'), { type: 'bearer' }).send({ showDealerPrices });
  expect(result.status).toBe(200);
  expect(result.body.data.customer).toMatchObject({ role: 'customer', showDealerPrices });
  expect(update).toHaveBeenCalledWith({ _id: customerId, role: 'customer' }, { $set: { showDealerPrices } }, { new: true, runValidators: true });
});
test.each([{}, { showDealerPrices: 'true' }, { showDealerPrices: 1 }, { showDealerPrices: true, role: 'dealer' }])('rejects invalid toggle bodies %j', async body => {
  expect((await request.put(path).auth(token('admin'), { type: 'bearer' }).send(body)).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});
test('missing customers and dealer IDs cannot be updated through the customer toggle', async () => {
  update.mockReturnValue({ select() { return this; }, lean: async () => null });
  expect((await request.put(path).auth(token('admin'), { type: 'bearer' }).send({ showDealerPrices: true })).status).toBe(404);
});
