import { LedgerEntry } from '../../backend/src/models/LedgerEntry.js';
import { PosSale } from '../../backend/src/models/PosSale.js';
import { beforeEach, afterEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import mongoose from '../../backend/node_modules/mongoose/index.js';
import { User } from '../../backend/src/models/User.js';
import { DealerProfile } from '../../backend/src/models/DealerProfile.js';
import { Session } from '../../backend/src/models/Session.js';
import { Cart } from '../../backend/src/models/Cart.js';
import { PushDevice } from '../../backend/src/models/PushDevice.js';
import { OtpVerification } from '../../backend/src/models/OtpVerification.js';
import { DealerPricing } from '../../backend/src/models/DealerPricing.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import storageService from '../../backend/src/services/storage/storage.service.js';
import { mountAccountCrud } from '../../backend/src/services/adminAccount.service.js';

const actorId = '507f1f77bcf86cd799439011';
const userId = '507f1f77bcf86cd799439012';
const profileId = '507f1f77bcf86cd799439013';
const input = { fullName: 'Dealer Owner', email: 'owner@example.com', phone: '9876543210', companyName: 'Cable Company' };
const details = { ...input, organisationType: 'Proprietorship', gstin: '08ABCDE1234F1Z5', pan: 'ABCDE1234F', aadhaarNumber: '123456789012', whatsappNumber: '9876543210', address: 'Business road', city: 'Kota', state: 'Rajasthan', pincode: '324001', officeLocation: { latitude: 25.18, longitude: 75.85 }, msmeNumber: '' };
const businessDetails = () => Object.fromEntries(Object.entries(details).filter(([key]) => !['fullName', 'email', 'phone'].includes(key)));
const enroll = (body = details, { path = '/dealer', role = 'admin', documents = ['gst', 'aadhaar-front', 'aadhaar-back'] } = {}) => {
  let req = request.post(path).set('x-role', role).field('details', JSON.stringify(body));
  for (const type of documents) req = req.attach(type, Buffer.from('%PDF-1.4 fixture'), { filename: `${type}.pdf`, contentType: 'application/pdf' });
  return req;
};
let request, users, profiles, session, lookup;
beforeEach(() => {
  jest.spyOn(LedgerEntry, 'exists').mockReturnValue({ select() { return this; }, session: async () => null });
  jest.spyOn(PosSale, 'exists').mockReturnValue({ select() { return this; }, session: async () => null });
  users = []; profiles = [];
  jest.spyOn(storageService, 'uploadFile').mockImplementation(async file => ({ url: `https://storage.example/${file.originalname}`, publicId: `kyc/${file.originalname}` }));
  jest.spyOn(storageService, 'deleteFile').mockResolvedValue({});
  jest.spyOn(DealerProfile, 'exists').mockReturnValue({ select() { return this; }, session: async () => null });
  session = { withTransaction: jest.fn(async fn => fn()), endSession: jest.fn() };
  jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
  jest.spyOn(User.prototype, 'save').mockImplementation(async function () { await this.validate(); users.push(this); return this; });
  jest.spyOn(DealerProfile.prototype, 'save').mockImplementation(async function () { await this.validate(); profiles.push(this); return this; });
  lookup = jest.spyOn(User, 'findOne').mockImplementation(() => ({ select() { return this; }, session: async () => null }));
  jest.spyOn(DealerProfile, 'findOne').mockImplementation(() => ({ select() { return this; }, session: async () => null }));
  jest.spyOn(DealerProfile, 'findById').mockImplementation(() => ({ select() { return this; }, session: async () => null }));
  for (const [model, method] of [[User, 'deleteOne'], [DealerProfile, 'deleteOne'], [DealerPricing, 'deleteMany'], [Cart, 'deleteMany'], [PushDevice, 'deleteMany'], [OtpVerification, 'deleteMany'], [Session, 'deleteMany'], [Session, 'updateMany']]) jest.spyOn(model, method).mockResolvedValue({ deletedCount: 1 });
  const app = express(); app.use(express.json());
  app.use((req, res, next) => {
    const role = req.headers['x-role'];
    if (!role) return res.sendStatus(401);
    req.user = { _id: actorId, role: role === 'employee' ? 'admin' : role, isEmployee: role === 'employee' }; next();
  });
  for (const role of ['customer', 'dealer', 'installer']) { const router = express.Router(); mountAccountCrud(router, role); app.use(`/${role}`, router); }
  app.use(errorHandler); request = supertest(app);
});
afterEach(() => jest.restoreAllMocks());

test('super admin creates an instantly approved dealer with server-owned verifier attribution', async () => {
  const res = await enroll();
  expect(res.status).toBe(201);
  expect(profiles).toHaveLength(1);
  expect(profiles[0].status).toBe('approved');
  expect(profiles[0].applicationSource).toBe('admin');
  expect(profiles[0].aadhaarNumber).toBe(details.aadhaarNumber);
  expect(profiles[0].officeLocation.latitude).toBe(25.18);
  expect(profiles[0].kycDocuments.map(doc => doc.type)).toEqual(['gst', 'aadhaar-front', 'aadhaar-back']);
  expect(String(profiles[0].kycVerifiedBy)).toBe(actorId);
  expect(profiles[0].kycVerifiedAt).toBeInstanceOf(Date);
  expect(users[0].isPhoneVerified).toBe(false);
  expect(users[0].passwordHash).toBeTruthy();
  expect(res.body.data.user.passwordHash).toBeUndefined();
  expect(session.withTransaction).toHaveBeenCalledTimes(1);
  expect(session.endSession).toHaveBeenCalledTimes(1);
});
test('customer creation uses the customer role and has no dealer approval', async () => {
  const { companyName, ...body } = input;
  const res = await request.post('/customer').set('x-role', 'admin').send(body);
  expect(res.status).toBe(201); expect(users[0].role).toBe('customer'); expect(profiles).toHaveLength(0);
});
test.each([undefined, '', '   '])('admin creates a customer without email (%s)', async email => {
  const res = await request.post('/customer').set('x-role', 'admin').send({ fullName: 'Phone Customer', phone: '9876543210', email });
  expect(res.status).toBe(201);
  expect(users[0]).toMatchObject({ role: 'customer', createdVia: 'admin', isEmailVerified: false });
  expect(users[0].email).toBeUndefined();
});
test('invalid optional email is rejected rather than discarded', async () => {
  expect((await request.post('/customer').set('x-role', 'admin').send({ fullName: 'Phone Customer', phone: '9876543210', email: 'bad' })).status).toBe(400);
});
test('employees and ordinary users cannot mutate accounts, even with write access elsewhere', async () => {
  for (const role of ['employee', 'customer', 'dealer']) {
    for (const method of ['post', 'put', 'delete']) {
      const res = await request[method](`/dealer${method === 'post' ? '' : `/${userId}`}`).set('x-role', role).send(input);
      expect(res.status).toBe(403);
    }
  }
  expect(mongoose.startSession).not.toHaveBeenCalled();
});
test('rejects role injection, forged approval metadata, invalid contacts and malformed IDs', async () => {
  for (const body of [{ ...input, role: 'admin' }, { ...input, kycVerifiedBy: userId }, { ...input, phone: '123' }]) {
    expect((await enroll({ ...details, ...body })).status).toBe(400);
  }
  expect((await request.delete('/dealer/bad').set('x-role', 'admin')).status).toBe(400);
  expect(mongoose.startSession).not.toHaveBeenCalled();
});
test('contact edits reset verification, unlink Google sign-in and revoke sessions without approving pending dealers', async () => {
  const user = new User({ _id: userId, fullName: 'Old Name', email: 'old@example.com', phone: '9876543211', role: 'dealer', isPhoneVerified: true, isEmailVerified: true, googleId: 'old-google' });
  const profile = new DealerProfile({ _id: profileId, userId, companyName: 'Old Company', status: 'pending' });
  lookup.mockReturnValue({ select() { return this; }, session: async () => user });
  DealerProfile.findOne.mockReturnValue({ select() { return this; }, session: async () => profile });
  const res = await request.put(`/dealer/${userId}`).set('x-role', 'admin').send(input);
  expect(res.status).toBe(200); expect(user.fullName).toBe(input.fullName);
  expect(user.isEmailVerified).toBe(false); expect(user.isPhoneVerified).toBe(false); expect(user.googleId).toBeUndefined();
  expect(Session.updateMany).toHaveBeenCalled();
  expect(OtpVerification.deleteMany).toHaveBeenCalledWith({ identifier: { $in: ['old@example.com', '9876543211'] } }, { session });
  expect(profile.status).toBe('pending');
});
test('deletes only customer/dealer accounts, related sessions/cart/pricing, and keeps transaction history', async () => {
  lookup.mockReturnValue({ select() { return this; }, session: async () => new User({ _id: userId, fullName: 'Owner', email: input.email, role: 'dealer' }) });
  DealerProfile.findOne.mockReturnValue({ select() { return this; }, session: async () => ({ _id: profileId }) });
  const res = await request.delete(`/dealer/${userId}`).set('x-role', 'admin');
  expect(res.status).toBe(200);
  expect(User.deleteOne).toHaveBeenCalledWith({ _id: expect.anything(), role: 'dealer' }, { session });
  expect(Session.deleteMany).toHaveBeenCalled(); expect(Cart.deleteMany).toHaveBeenCalled();
  expect(DealerPricing.deleteMany).toHaveBeenCalledWith({ dealerId: profileId }, { session });
});
test('missing or wrong-role account cannot be deleted; database errors release the transaction session', async () => {
  expect((await request.delete(`/customer/${userId}`).set('x-role', 'admin')).status).toBe(404);
  expect(User.deleteOne).not.toHaveBeenCalled(); expect(session.endSession).toHaveBeenCalled();
});
test('duplicate email or phone returns a useful conflict and ends the transaction', async () => {
  User.prototype.save.mockRejectedValue(Object.assign(new Error('duplicate'), { code: 11000 }));
  const res = await enroll();
  expect(res.status).toBe(409); expect(profiles).toHaveLength(0); expect(session.endSession).toHaveBeenCalled();
});

test('dealer profile IDs resolve to the role-checked user for editing', async () => {
  const user = new User({ _id: userId, fullName: input.fullName, email: input.email, phone: input.phone, role: 'dealer' });
  const profile = new DealerProfile({ _id: profileId, userId, companyName: 'Old Company', status: 'approved', kycVerifiedBy: actorId });
  lookup.mockReturnValueOnce({ select() { return this; }, session: async () => null }).mockReturnValue({ select() { return this; }, session: async () => user });
  DealerProfile.findById.mockReturnValue({ select() { return this; }, session: async () => profile });
  DealerProfile.findOne.mockReturnValue({ select() { return this; }, session: async () => profile });
  const res = await request.put(`/dealer/${profileId}`).set('x-role', 'admin').send({ ...input, organisationType: 'Private Limited Company' });
  expect(res.status).toBe(200); expect(profile.organisationType).toBe('Private Limited Company');
  expect(String(profile.kycVerifiedBy)).toBe(actorId);
  expect(lookup).toHaveBeenLastCalledWith({ _id: profile.userId, role: 'dealer' });
});


test('admin dealer creation requires both Aadhaar sides while keeping other documents optional', async () => {
  const body = { ...input, organisationType: '', gstin: details.gstin, pan: '', aadhaarNumber: '', whatsappNumber: '', msmeNumber: '', city: '', state: '', pincode: '' };
  for (const documents of [[], ['aadhaar-front'], ['aadhaar-back'], ['aadhaar']]) {
    expect((await enroll(body, { documents })).status).toBe(400);
    expect(users).toHaveLength(0);
    expect(storageService.uploadFile).not.toHaveBeenCalled();
  }
  expect((await enroll(body, { documents: ['aadhaar-front', 'aadhaar-back'] })).status).toBe(201);
  expect(profiles[0].kycDocuments).toHaveLength(2);
  expect(profiles[0].status).toBe('approved');
});

test('provided business fields and coordinates are validated, and document URLs cannot be forged', async () => {
  for (const officeLocation of [{ latitude: '', longitude: '' }, { latitude: 100, longitude: 75 }, { latitude: null, longitude: 75 }]) {
    expect((await enroll({ ...details, officeLocation })).status).toBe(400);
  }
  expect((await enroll({ ...details, kycDocuments: [{ type: 'aadhaar', url: 'https://forged.example/doc' }] })).status).toBe(400);
  expect((await enroll({ ...input, gstin: 'invalid' }, { documents: [] })).status).toBe(400);
  expect(storageService.uploadFile).not.toHaveBeenCalled();
  expect(mongoose.startSession).not.toHaveBeenCalled();
});

test('converts the existing customer atomically, preserves identity and history, and revokes old sessions', async () => {
  const user = new User({ _id: userId, fullName: 'Existing Customer', email: 'customer@example.com', phone: '9888888888', role: 'customer', accountStatus: 'active', isEmailVerified: true, googleId: 'keep-google', currentSessionId: 'old-session' });
  lookup.mockReturnValue({ select() { return this; }, session: async () => user });
  const existing = new DealerProfile({ _id: profileId, userId, companyName: 'Old application', applicationSource: 'customer', applicationState: 'draft', status: 'pending' });
  DealerProfile.findOne.mockReturnValue({ select() { return this; }, session: async () => existing });
  const res = await enroll(businessDetails(), { path: `/customer/${userId}/convert-to-dealer` });
  expect(res.status).toBe(200);
  expect(res.body.data.user._id).toBe(userId);
  expect(res.body.data.user.dealerProfileId).toBe(profileId);
  expect(user.role).toBe('dealer'); expect(user.email).toBe('customer@example.com'); expect(user.phone).toBe('9888888888');
  expect(user.isEmailVerified).toBe(true); expect(user.googleId).toBe('keep-google'); expect(user.currentSessionId).toBeUndefined();
  expect(existing.status).toBe('approved'); expect(String(existing.kycVerifiedBy)).toBe(actorId);
  expect(existing.kycDocuments).toHaveLength(3);
  expect(Session.updateMany).toHaveBeenCalledWith({ userId: user._id, isActive: true }, expect.anything(), { session });
  expect(Cart.deleteMany).not.toHaveBeenCalled(); expect(User.deleteOne).not.toHaveBeenCalled();
  expect(res.body.data.user.aadhaarNumber).toBeUndefined();
});

test('conversion rejects employees, wrong-role/missing users, blocked customers, forged roles and malformed IDs', async () => {
  const path = `/customer/${userId}/convert-to-dealer`;
  expect((await enroll(businessDetails(), { path, role: 'employee' })).status).toBe(403);
  expect((await enroll(businessDetails(), { path })).status).toBe(404);
  lookup.mockReturnValue({ select() { return this; }, session: async () => new User({ _id: userId, fullName: 'Blocked Customer', email: 'blocked@example.com', role: 'customer', accountStatus: 'blocked' }) });
  expect((await enroll(businessDetails(), { path })).status).toBe(409);
  expect((await enroll({ ...businessDetails(), role: 'admin' }, { path })).status).toBe(400);
  expect((await enroll(businessDetails(), { path: '/customer/invalid/convert-to-dealer' })).status).toBe(400);
  expect(profiles).toHaveLength(0);
});

test('duplicate business identifiers and failed uploads clean up files without granting dealer access', async () => {
  DealerProfile.exists.mockReturnValue({ select() { return this; }, session: async () => ({ _id: profileId }) });
  expect((await enroll()).status).toBe(409);
  expect(storageService.deleteFile).toHaveBeenCalledTimes(3);
  expect(profiles).toHaveLength(0);
  storageService.deleteFile.mockClear();
  storageService.uploadFile.mockReset().mockResolvedValueOnce({ url: 'https://storage.example/gst.pdf', publicId: 'first-upload' }).mockRejectedValueOnce(new Error('Storage unavailable'));
  expect((await enroll()).status).toBe(500);
  expect(storageService.deleteFile).toHaveBeenCalledWith('first-upload');
});


test('dealer enrollment rejects executable files, unknown document fields and oversized uploads', async () => {
  const badType = await request.post('/dealer').set('x-role', 'admin').field('details', JSON.stringify(details))
    .attach('gst', Buffer.from('script'), { filename: 'script.js', contentType: 'application/javascript' });
  expect(badType.status).toBe(400);
  expect((await enroll(details, { documents: ['unknown'] })).status).toBe(400);
  const tooLarge = await request.post('/dealer').set('x-role', 'admin').field('details', JSON.stringify(details))
    .attach('gst', Buffer.alloc(5 * 1024 * 1024 + 1), { filename: 'gst.pdf', contentType: 'application/pdf' });
  expect(tooLarge.status).toBe(400);
  expect(storageService.uploadFile).not.toHaveBeenCalled();
  expect(mongoose.startSession).not.toHaveBeenCalled();
});


test('conversion requires both Aadhaar photos and retains the legacy document', async () => {
  const user = new User({ _id: userId, fullName: 'Existing Customer', email: 'customer@example.com', phone: '9888888888', role: 'customer', accountStatus: 'active' });
  lookup.mockReturnValue({ select() { return this; }, session: async () => user });
  const existing = new DealerProfile({ _id: profileId, userId, companyName: 'Old application', gstin: details.gstin, kycDocuments: [{ type: 'aadhaar', url: 'https://storage.example/original.pdf' }] });
  DealerProfile.findOne.mockReturnValue({ select() { return this; }, session: async () => existing });
  const res = await enroll({ companyName: 'Updated company', gstin: details.gstin }, { path: `/customer/${userId}/convert-to-dealer`, documents: ['aadhaar-front', 'aadhaar-back'] });
  expect(res.status).toBe(200); expect(user.role).toBe('dealer');
  expect(existing.kycDocuments[0].url).toBe('https://storage.example/original.pdf');
  expect(existing.gstin).toBe(details.gstin);
  expect(existing.kycDocuments.map(doc => doc.type)).toEqual(['aadhaar', 'aadhaar-front', 'aadhaar-back']);
});

const existingDealer = () => {
  const user = new User({ _id: userId, fullName: input.fullName, email: input.email, phone: input.phone, role: 'dealer', accountStatus: 'active' });
  const profile = new DealerProfile({ _id: profileId, userId, companyName: input.companyName, status: 'approved', kycVerifiedBy: actorId, kycDocuments: [{ type: 'gst', url: 'https://storage.example/old.pdf', publicId: 'kyc/old' }, { type: 'aadhaar', url: 'https://storage.example/aadhaar.pdf', publicId: 'kyc/aadhaar' }] });
  lookup.mockImplementation(filter => ({ select() { return this; }, session: async () => String(filter._id) === userId ? user : null }));
  DealerProfile.findById.mockReturnValue({ select() { return this; }, session: async () => profile });
  DealerProfile.findOne.mockReturnValue({ select() { return this; }, session: async () => profile });
  return { user, profile };
};
const editWithFile = (body = input, type = 'gst') => request.put(`/dealer/${profileId}`).set('x-role', 'admin').field('details', JSON.stringify(body)).attach(type, Buffer.from('%PDF-1.4 fixture'), { filename: `${type}-replacement.pdf`, contentType: 'application/pdf' });

test('admin edit uploads missing documents and replaces selected documents after committing the profile', async () => {
  const { profile } = existingDealer();
  storageService.deleteFile.mockImplementation(async publicId => {
    expect(profiles).toHaveLength(1);
    expect(profile.kycDocuments.find(document => document.type === 'gst').publicId).toBe('kyc/gst-replacement.pdf');
    return { success: true };
  });
  const response = await editWithFile().attach('pan', Buffer.from('png fixture'), { filename: 'pan.png', contentType: 'image/png' });
  expect(response.status).toBe(200);
  expect(profile.status).toBe('approved');
  expect(String(profile.kycVerifiedBy)).toBe(actorId);
  expect(profile.kycDocuments.map(document => document.type).sort()).toEqual(['aadhaar', 'gst', 'pan']);
  expect(profile.kycDocuments.find(document => document.type === 'aadhaar').publicId).toBe('kyc/aadhaar');
  expect(storageService.deleteFile.mock.calls).toEqual([['kyc/old']]);
});
test('failed admin edit removes only newly uploaded files and keeps previous storage', async () => {
  existingDealer();
  session.withTransaction.mockRejectedValue(new Error('Transaction failed'));
  expect((await editWithFile()).status).toBe(500);
  expect(storageService.deleteFile.mock.calls).toEqual([['kyc/gst-replacement.pdf']]);
});
test('dealer account edits keep document uploads optional and retain existing files', async () => {
  const { profile } = existingDealer();
  const response = await request.put(`/dealer/${profileId}`).set('x-role', 'admin').field('details', JSON.stringify(input));
  expect(response.status).toBe(200);
  expect(profile.kycDocuments).toHaveLength(2);
  expect(storageService.uploadFile).not.toHaveBeenCalled();
  expect(storageService.deleteFile).not.toHaveBeenCalled();
});
test('admin edit rejects unexpected document fields, forged metadata and invalid IDs before storage upload', async () => {
  existingDealer();
  expect((await editWithFile(input, 'unknown')).status).toBe(400);
  expect((await editWithFile({ ...input, kycVerifiedBy: userId })).status).toBe(400);
  expect((await request.put('/dealer/bad').set('x-role', 'admin').field('details', JSON.stringify(input)).attach('gst', Buffer.from('fixture'), { filename: 'gst.pdf', contentType: 'application/pdf' })).status).toBe(400);
  expect(storageService.uploadFile).not.toHaveBeenCalled();
});


test('only super admins can edit the private dealer discount and old edit clients preserve it', async () => {
  const user = new User({ _id: userId, fullName: input.fullName, email: input.email, phone: input.phone, role: 'dealer' });
  const profile = new DealerProfile({ _id: profileId, userId, companyName: input.companyName, status: 'approved', dealerDiscountPercent: 3 });
  lookup.mockReturnValue({ select() { return this; }, session: async () => user });
  DealerProfile.findOne.mockReturnValue({ select() { return this; }, session: async () => profile });
  for (const dealerDiscountPercent of [-101, 101, 3.123, '3']) {
    expect((await request.put(`/dealer/${userId}`).set('x-role', 'admin').send({ ...input, dealerDiscountPercent })).status).toBe(400);
  }
  expect((await request.put(`/dealer/${userId}`).set('x-role', 'employee').send({ ...input, dealerDiscountPercent: 99 })).status).toBe(403);
  expect(profile.dealerDiscountPercent).toBe(3);
  expect((await request.put(`/dealer/${userId}`).set('x-role', 'admin').send(input)).status).toBe(200);
  expect(profile.dealerDiscountPercent).toBe(3);
  for (const dealerDiscountPercent of [-2, 5, 0]) {
    expect((await request.put(`/dealer/${userId}`).set('x-role', 'admin').send({ ...input, dealerDiscountPercent })).status).toBe(200);
    expect(profile.dealerDiscountPercent).toBe(dealerDiscountPercent);
  }
});

test('admin dealer enrollment requires GSTIN even without documents', async () => {
  for (const gstin of [undefined, '', 'invalid']) expect((await enroll({ ...input, gstin }, { documents: [] })).status).toBe(400);
  expect(users).toHaveLength(0); expect(profiles).toHaveLength(0);
});

test('customer discount is validated and saved only by a super admin', async () => {
  const { companyName, ...body } = input;
  for (const customerDiscountPercent of [-1, 101, 3.123, '5']) expect((await request.post('/customer').set('x-role', 'admin').send({ ...body, customerDiscountPercent })).status).toBe(400);
  expect((await request.post('/customer').set('x-role', 'employee').send({ ...body, customerDiscountPercent: 5 })).status).toBe(403);
  expect((await request.post('/customer').set('x-role', 'admin').send({ ...body, customerDiscountPercent: 5 })).status).toBe(201);
  expect(users[0].customerDiscountPercent).toBe(5);
});


test.each([[], ['aadhaar-front'], ['aadhaar-back'], ['aadhaar']].map(documents => [documents]))('conversion rejects missing Aadhaar sides before uploading documents: %j', async documents => {
  const response = await enroll(businessDetails(), { path: `/customer/${userId}/convert-to-dealer`, documents });
  expect(response.status).toBe(400);
  expect(storageService.uploadFile).not.toHaveBeenCalled();
  expect(session.withTransaction).not.toHaveBeenCalled();
});

test('accounts with ledger history or unpaid bills cannot be deleted', async () => {
  lookup.mockReturnValue({ select() { return this; }, session: async () => new User({ _id: userId, fullName: 'Owner', email: input.email, role: 'customer' }) });
  for (const model of [LedgerEntry, PosSale]) {
    model.exists.mockReturnValueOnce({ select() { return this; }, session: async () => ({ _id: userId }) });
    const result = await request.delete(`/customer/${userId}`).set('x-role', 'admin');
    expect(result.status).toBe(409); expect(result.body.message).toContain('Block the account');
    expect(User.deleteOne).not.toHaveBeenCalled();
  }
});


test.each([[], ['aadhaar-front'], ['aadhaar-front', 'aadhaar-back']].map(documents => [documents]))('installer creation accepts optional Aadhaar documents %j', async documents => {
  let req = request.post('/installer').set('x-role', 'admin').field('details', JSON.stringify({ fullName: 'Installer Person', phone: '9876543210', address: 'Main road' }));
  for (const type of documents) req = req.attach(type, Buffer.from('%PDF-1.4 fixture'), { filename: `${type}.pdf`, contentType: 'application/pdf' });
  const result = await req;
  expect(result.status).toBe(201);
  expect(users[0].role).toBe('installer');
  expect(users[0].installerDocuments.map(doc => doc.type)).toEqual(documents);
  expect(profiles).toHaveLength(0);
});

test.each([['customer', 'dealer'], ['customer', 'installer'], ['dealer', 'customer'], ['dealer', 'installer'], ['installer', 'customer'], ['installer', 'dealer']])('admin converts %s to %s without enrollment requirements', async (source, target) => {
  const user = new User({ _id: userId, fullName: 'Account Owner', phone: '9876543210', email: 'owner@example.com', role: source, accountStatus: 'blocked', status: 'blocked', showDealerPrices: true });
  const chain = { select() { return this; }, session: async () => user };
  lookup.mockReturnValue(chain);
  const result = await request.put(`/${source}/${userId}/role`).set('x-role', 'admin').send({ role: target });
  expect(result.status).toBe(200);
  expect(user.role).toBe(target);
  expect(user.accountStatus).toBe('blocked');
  expect(user.showDealerPrices).toBe(false);
  expect(String(user._id)).toBe(userId);
  expect(Session.updateMany).toHaveBeenCalled();
  if (target === 'dealer') { expect(profiles[0].status).toBe('approved'); expect(profiles[0].kycDocuments).toHaveLength(0); }
});

test('direct role changes reject public users, admin-role escalation and forged requirements', async () => {
  expect((await request.put(`/customer/${userId}/role`).set('x-role', 'customer').send({ role: 'installer' })).status).toBe(403);
  for (const body of [{ role: 'admin' }, { role: 'installer', accountStatus: 'active' }]) expect((await request.put(`/customer/${userId}/role`).set('x-role', 'admin').send(body)).status).toBe(400);
});


test('phone-only customer converted to dealer remains valid for subsequent login saves', async () => {
  const user = new User({ _id: userId, fullName: 'Phone Only', phone: '9876543210', role: 'customer', createdVia: 'admin', accountStatus: 'active' });
  lookup.mockReturnValue({ select() { return this; }, session: async () => user });
  const result = await request.put(`/customer/${userId}/role`).set('x-role', 'admin').send({ role: 'dealer' });
  expect(result.status).toBe(200);
  user.isPhoneVerified = true;
  expect(user.validateSync()).toBeFalsy();
});

test('admin edits and deletes an installer account using the same account controls', async () => {
  const user = new User({ _id: userId, fullName: 'Original Installer', phone: '9876543210', role: 'installer', createdVia: 'admin', accountStatus: 'active', status: 'active' });
  lookup.mockReturnValue({ select() { return this; }, session: async () => user });
  const edited = await request.put(`/installer/${userId}`).set('x-role', 'admin').send({ fullName: 'Updated Installer', phone: '9876543210', address: 'Installer road', accountStatus: 'active' });
  expect(edited.status).toBe(200);
  expect(user.fullName).toBe('Updated Installer');
  expect(user.address).toBe('Installer road');
  expect(user.role).toBe('installer');
  const deleted = await request.delete(`/installer/${userId}`).set('x-role', 'admin');
  expect(deleted.status).toBe(200);
  expect(User.deleteOne).toHaveBeenCalledWith({ _id: user._id, role: 'installer' }, { session });
});
