import { beforeEach, afterEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { User } from '../../backend/src/models/User.js';
import { OtpVerification } from '../../backend/src/models/OtpVerification.js';
import { sendOtp, signup } from '../../backend/src/controllers/auth.controller.js';
import { sendOtpSchema, signupSchema } from '../../backend/src/validators/auth.validator.js';
import { validate } from '../../backend/src/middlewares/validate.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';
import { authService, assertSignupContactsAvailable } from '../../backend/src/services/auth.service.js';

let request, exists, otpLookup;
beforeEach(() => {
  exists = jest.spyOn(User, 'exists').mockResolvedValue(null);
  otpLookup = jest.spyOn(OtpVerification, 'findOne');
  const app = express(); app.use(express.json());
  app.post('/send-otp', validate(sendOtpSchema), sendOtp);
  app.post('/signup', validate(signupSchema), signup);
  app.use(errorHandler); request = supertest(app);
});
afterEach(() => jest.restoreAllMocks());

test.each([['phone'], ['email'], ['phone', 'email']].map(fields => [fields]))('duplicate signup contacts %j stop before OTP generation or delivery', async taken => {
  exists.mockImplementation(filter => Promise.resolve(taken.includes(Object.keys(filter)[0]) ? { _id: 'existing-account' } : null));
  const response = await request.post('/send-otp').send({ purpose: 'signup', identifier: '9876543210', email: ' OWNER@EXAMPLE.COM ' });
  expect(response.status).toBe(409);
  expect(response.body.error.code).toBe('SIGNUP_CONTACT_EXISTS');
  expect(response.body.error.details.map(item => item.path).sort()).toEqual([...taken].sort());
  expect(exists).toHaveBeenCalledWith({ phone: '9876543210' });
  expect(exists).toHaveBeenCalledWith({ email: 'owner@example.com' });
  expect(otpLookup).not.toHaveBeenCalled();
});

test('available contacts pass the check without generating an OTP', async () => {
  await expect(assertSignupContactsAvailable('9876543210', 'owner@example.com')).resolves.toBeUndefined();
  expect(otpLookup).not.toHaveBeenCalled();
});

test('malformed registration email is rejected before any contact lookup or SMS work', async () => {
  expect((await request.post('/send-otp').send({ purpose: 'signup', identifier: '9876543210', email: 'bad-email' })).status).toBe(400);
  expect(exists).not.toHaveBeenCalled(); expect(otpLookup).not.toHaveBeenCalled();
});

test('signup rechecks contacts if another account took them after OTP was requested', async () => {
  exists.mockResolvedValue({ _id: 'new-account' });
  const response = await request.post('/signup').send({ fullName: 'New Buyer', phone: '9876543210', email: 'owner@example.com', password: 'Example123!', role: 'customer', acceptTerms: true, acceptPrivacyPolicy: true });
  expect(response.status).toBe(409);
  expect(response.body.error.details).toHaveLength(2);
  expect(otpLookup).not.toHaveBeenCalled();
});

test('an email collision discovered after the first lookup never converts an existing customer through signup', async () => {
  const existing = { role: 'customer', email: 'owner@example.com' };
  otpLookup.mockResolvedValue({ _id: 'verified', isVerified: true });
  jest.spyOn(User, 'findOne').mockResolvedValue(existing);
  const create = jest.spyOn(User, 'create');
  await expect(authService.signup({ fullName: 'New Dealer', phone: '9876543210', email: existing.email, password: 'Example123!', role: 'dealer', acceptTerms: true, acceptPrivacyPolicy: true })).rejects.toMatchObject({ statusCode: 409, details: [{ path: 'email', message: expect.any(String) }] });
  expect(existing.role).toBe('customer');
  expect(create).not.toHaveBeenCalled();
});

test('dealer signup cannot create an account or begin KYC without verified OTP', async () => {
  otpLookup.mockResolvedValue(null);
  const createUser = jest.spyOn(User, 'create');
  await expect(authService.signup({ fullName: 'Test Dealer', phone: '9876543210', email: 'dealer@example.test', password: 'Example123!', role: 'dealer', companyName: 'Security House', acceptTerms: true, acceptPrivacyPolicy: true })).rejects.toThrow('verify your phone number');
  expect(createUser).not.toHaveBeenCalled();
  expect(otpLookup).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'signup', isVerified: true }));
});
