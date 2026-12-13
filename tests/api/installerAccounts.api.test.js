import { beforeEach, afterEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import routes from '../../backend/src/routes/adminInstaller.routes.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { User } from '../../backend/src/models/User.js';
import { Session } from '../../backend/src/models/Session.js';
import { generateAccessToken } from '../../backend/src/utils/token.util.js';

const adminId = '507f1f77bcf86cd799439024';
const id = '507f1f77bcf86cd799439025';
const installer = { _id: id, fullName: 'Installer Person', role: 'installer', phone: '9876543210', accountStatus: 'active' };
const token = role => generateAccessToken({ userId: role === 'admin' ? adminId : id, sessionId: `${role}-session`, role });
let request, chain;
beforeEach(() => {
  const app = express();
  app.use(express.json());
  app.use('/api/admin/installers', routes);
  app.use(errorHandler);
  request = supertest(app);
  jest.spyOn(Session, 'findOne').mockResolvedValue({ isActive: true, lastActiveAt: new Date(), expiresAt: new Date(Date.now() + 86400000) });
  jest.spyOn(User, 'findById').mockImplementation(async userId => ({ _id: userId, role: userId === adminId ? 'admin' : 'installer', accountStatus: 'active' }));
  chain = { select: jest.fn(() => chain), sort: jest.fn(() => chain), skip: jest.fn(() => chain), limit: jest.fn(() => chain), lean: async () => [installer] };
  jest.spyOn(User, 'find').mockReturnValue(chain);
  jest.spyOn(User, 'countDocuments').mockResolvedValue(21);
});
afterEach(() => jest.restoreAllMocks());

test('installer directory applies status, escaped search, sorting and pagination to installer records only', async () => {
  const result = await request.get('/api/admin/installers').auth(token('admin'), { type: 'bearer' }).query({ search: 'A.*', accountStatus: 'blocked', sortBy: 'fullName', sortOrder: 'asc', page: 2, limit: 20 });
  expect(result.status).toBe(200);
  const filter = User.find.mock.calls[0][0];
  expect(filter.role).toBe('installer');
  expect(filter.$and[0]).toEqual({ $or: [{ accountStatus: 'blocked' }, { status: 'blocked' }] });
  expect(filter.$and[1].$or[0].fullName.test('A.*')).toBe(true);
  expect(filter.$and[1].$or[0].fullName.test('Another')).toBe(false);
  expect(User.countDocuments).toHaveBeenCalledWith(filter);
  expect(chain.sort).toHaveBeenCalledWith({ fullName: 1 });
  expect(chain.skip).toHaveBeenCalledWith(20);
  expect(result.body.data.installers[0].role).toBe('installer');
  expect(result.body.data.pagination).toMatchObject({ total: 21, totalPages: 2, page: 2, limit: 20 });
});

test('installer profiles return stored Aadhaar documents for viewing and editing', async () => {
  const user = { ...installer, installerDocuments: [{ type: 'aadhaar-front', url: 'https://storage.example/front.pdf' }] };
  jest.spyOn(User, 'findOne').mockReturnValue({ select() { return this; }, lean: async () => user });
  const result = await request.get(`/api/admin/installers/${id}`).auth(token('admin'), { type: 'bearer' });
  expect(result.status).toBe(200);
  expect(User.findOne).toHaveBeenCalledWith({ _id: id, role: 'installer' });
  expect(result.body.data.user.installerDocuments).toEqual(user.installerDocuments);
});

test('installer blocking revokes sessions and unblocking preserves the installer role', async () => {
  const update = jest.spyOn(User, 'findOneAndUpdate').mockImplementation(async (filter, changes) => ({ ...installer, ...changes.$set }));
  const revoke = jest.spyOn(Session, 'updateMany').mockResolvedValue({ modifiedCount: 1 });
  for (const accountStatus of ['blocked', 'active']) {
    const result = await request.put(`/api/admin/installers/${id}/status`).auth(token('admin'), { type: 'bearer' }).send({ accountStatus });
    expect(result.status).toBe(200);
    expect(result.body.data.user.role).toBe('installer');
    expect(update).toHaveBeenLastCalledWith({ _id: id, role: 'installer' }, { $set: { accountStatus, status: accountStatus } }, { new: true });
  }
  expect(revoke).toHaveBeenCalledTimes(1);
});

test('installer directory rejects invalid filters and access by storefront accounts', async () => {
  for (const query of [{ sortBy: '$where' }, { sortOrder: 'invalid' }, { accountStatus: 'unknown' }, { limit: '101' }]) {
    expect((await request.get('/api/admin/installers').auth(token('admin'), { type: 'bearer' }).query(query)).status).toBe(400);
  }
  expect((await request.get('/api/admin/installers').auth(token('installer'), { type: 'bearer' })).status).toBe(403);
  expect(User.find).not.toHaveBeenCalled();
});
