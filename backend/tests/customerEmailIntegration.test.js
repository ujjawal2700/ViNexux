import test, { before, after, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import supertest from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { OtpVerification } from '../src/models/OtpVerification.js';
import { saveAccount } from '../src/services/adminAccount.service.js';
import { authService } from '../src/services/auth.service.js';
import { customerEmailService } from '../src/services/customerEmail.service.js';
import { emailService } from '../src/services/email/email.service.js';
import { config } from '../src/config/env.js';

const request = supertest(app);
let sequence = 0, admin, adminToken;
const signup = { fullName: 'Self Signup', phone: '9888800000', password: 'Password123!', acceptPrivacyPolicy: true, acceptTerms: true };
before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([User.init(), OtpVerification.init()]);
  admin = await User.create({ fullName: 'Super Admin', email: 'admin@example.test', role: 'admin', accountStatus: 'active', status: 'active' });
  adminToken = (await authService.createSessionAndIssueTokens(admin, {})).accessToken;
});
after(async () => { await mongoose.disconnect(); });
afterEach(() => { mock.restoreAll(); config.mockOtpEnabled = true; });
const phoneCustomer = async () => {
  const result = await saveAccount({ role: 'customer', actorId: admin._id, data: { fullName: 'Phone Customer', phone: `98765${String(++sequence).padStart(5, '0')}`, address: '', accountStatus: 'active' } });
  return User.findById(result._id);
};
const login = async user => {
  const sent = await request.post('/api/auth/send-otp').send({ identifier: user.phone, portal: 'customer' });
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  const verified = await request.post('/api/auth/verify-otp').send({ identifier: user.phone, otp: '123456', portal: 'customer' });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  assert.ok(verified.body.data.accessToken);
  return verified.body.data.accessToken;
};
const send = (token, email) => request.post('/api/auth/email/send-otp').auth(token, { type: 'bearer' }).send({ identifier: email });
const verify = (token, email, otp = '123456') => request.post('/api/auth/email/verify-otp').auth(token, { type: 'bearer' }).send({ identifier: email, otp });

test('admin can create multiple email-less customers; public registration still requires email', async () => {
  for (const email of [undefined, '', '   ']) {
    const response = await request.post('/api/admin/customers').auth(adminToken, { type: 'bearer' }).send({ fullName: 'Created by admin', phone: `98888${String(++sequence).padStart(5, '0')}`, email });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    const stored = await User.findById(response.body.data.user._id);
    assert.equal(stored.email, undefined); assert.equal(stored.createdVia, 'admin');
  }
  for (const email of [undefined, '']) assert.equal((await request.post('/api/auth/signup').send({ ...signup, email })).status, 400);
});
test('phone login, email code, verification and subsequent email login work end to end', async () => {
  const user = await phoneCustomer(), token = await login(user);
  const sent = await send(token, ' Buyer@Example.test ');
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  assert.equal((await User.findById(user._id)).email, undefined, 'Sending a code must not attach an unverified address');
  assert.equal((await verify(token, 'buyer@example.test', '000000')).status, 400);
  const completed = await verify(token, 'buyer@example.test');
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  assert.deepEqual(completed.body.data.user, { email: 'buyer@example.test', isEmailVerified: true });
  const me = await request.get('/api/auth/me').auth(token, { type: 'bearer' });
  assert.equal(me.body.data.user.email, 'buyer@example.test'); assert.equal(me.body.data.user.isEmailVerified, true);
  const session = await authService.createSessionAndIssueTokens(await User.findById(user._id), {});
  const refreshed = await authService.refreshToken({ refreshToken: session.refreshToken });
  assert.equal(refreshed.user.isEmailVerified, true, 'Session restoration retains email verification');
  assert.equal((await verify(token, 'buyer@example.test')).status, 409, 'Verified codes cannot be replayed');
  assert.equal((await request.post('/api/auth/send-otp').send({ identifier: 'buyer@example.test', portal: 'customer' })).status, 200);
});
test('email linking requires authentication and phone ownership; profile edits cannot bypass verification', async () => {
  for (const path of ['send-otp', 'verify-otp']) assert.equal((await request.post(`/api/auth/email/${path}`).send({ identifier: 'new@example.test', otp: '123456' })).status, 401);
  const user = await phoneCustomer();
  const token = (await authService.createSessionAndIssueTokens(user, {})).accessToken;
  assert.equal((await send(token, 'new@example.test')).status, 403);
  assert.equal((await request.put('/api/auth/profile').auth(token, { type: 'bearer' }).send({ email: 'new@example.test' })).status, 403);
  assert.equal((await send(adminToken, 'new@example.test')).status, 403);
});
test('codes are bound to one customer and the latest requested email', async () => {
  const first = await phoneCustomer(), second = await phoneCustomer();
  const firstToken = await login(first), secondToken = await login(second);
  assert.equal((await send(firstToken, 'first@example.test')).status, 200);
  assert.equal((await verify(secondToken, 'first@example.test')).status, 400);
  assert.equal((await send(firstToken, 'replacement@example.test')).status, 200);
  assert.equal((await verify(firstToken, 'first@example.test')).status, 400);
  assert.equal((await verify(firstToken, 'replacement@example.test')).status, 200);
});
test('expired codes and exhausted attempt limits cannot link an email', async () => {
  const user = await phoneCustomer(), token = await login(user), email = 'limits@example.test';
  await send(token, email);
  await OtpVerification.updateOne({ userId: user._id, purpose: 'email-link' }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await verify(token, email)).status, 400);
  await send(token, email);
  await Promise.all(Array.from({ length: config.otpMaxAttempts + 2 }, () => verify(token, email, '000000')));
  assert.equal((await verify(token, email)).status, 400);
  assert.equal((await User.findById(user._id)).email, undefined);
  await send(token, email);
  assert.equal((await verify(token, email)).status, 200);
});
test('duplicate emails are rejected and concurrent claims cannot overwrite another account', async () => {
  const first = await phoneCustomer(), second = await phoneCustomer();
  const tokens = await Promise.all([login(first), login(second)]);
  assert.equal((await send(tokens[0], admin.email)).status, 409);
  const email = 'same@example.test';
  for (const token of tokens) assert.equal((await send(token, email)).status, 200);
  const results = await Promise.all(tokens.map(token => verify(token, email)));
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  assert.equal(await User.countDocuments({ email }), 1);
});
test('real email dispatch uses a random code, enforces resend cooldown and hides the code', async () => {
  const user = await phoneCustomer(); user.isPhoneVerified = true; await user.save();
  config.mockOtpEnabled = false;
  let delivered;
  mock.method(emailService, 'sendOtpEmail', async message => { delivered = message; });
  const result = await customerEmailService.send(user, 'delivery@example.test');
  assert.equal(result.mockOtp, undefined); assert.equal(result.mockOtpEnabled, false);
  assert.equal(delivered.email, 'delivery@example.test'); assert.match(delivered.otp, /^\d{6}$/);
  assert.equal(delivered.purpose, 'email-link');
  const concurrent = await Promise.allSettled([customerEmailService.send(user, 'changed@example.test'), customerEmailService.send(user, 'delivery@example.test')]);
  assert.ok(concurrent.every(result => result.status === 'rejected' && result.reason.statusCode === 429));
  await customerEmailService.verify(user, delivered.email, delivered.otp);
  assert.equal((await User.findById(user._id)).isEmailVerified, true);
});
test('email delivery failures leave the account unchanged and permit a retry', async () => {
  const user = await phoneCustomer(); user.isPhoneVerified = true; await user.save();
  config.mockOtpEnabled = false;
  mock.method(emailService, 'sendOtpEmail', async () => { throw new Error('Provider unavailable'); });
  await assert.rejects(customerEmailService.send(user, 'retry@example.test'), /Provider unavailable/);
  assert.equal(await OtpVerification.countDocuments({ userId: user._id, purpose: 'email-link' }), 0);
  assert.equal((await User.findById(user._id)).email, undefined);
  mock.restoreAll(); mock.method(emailService, 'sendOtpEmail', async () => ({}));
  await customerEmailService.send(user, 'retry@example.test');
});
