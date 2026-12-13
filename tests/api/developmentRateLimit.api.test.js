import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { config } from '../../backend/src/config/env.js';
import { apiRateLimiter, authRateLimiter, otpRateLimiter, otpRequestRateLimiter, customerEmailRequestRateLimiter, resendRateLimiter } from '../../backend/src/middlewares/rateLimiter.js';
import { MongoRateLimitStore } from '../../backend/src/utils/mongoRateLimitStore.js';
let request, originalMode;
beforeEach(() => {
  originalMode = config.nodeEnv;
  apiRateLimiter.resetKey('127.0.0.1');
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { req.user = { _id: '507f1f77bcf86cd799439011' }; next(); });
  for (const [path, limiter] of Object.entries({ api: apiRateLimiter, auth: authRateLimiter, otp: otpRateLimiter, request: otpRequestRateLimiter, email: customerEmailRequestRateLimiter, resend: resendRateLimiter })) app.post(`/${path}`, limiter, (req, res) => res.json({ success: true }));
  request = supertest(app);
});
afterEach(() => { config.nodeEnv = originalMode; jest.restoreAllMocks(); });

test('development API requests bypass the IP limit even after 300 requests', async () => {
  config.nodeEnv = 'development';
  for (let index = 0; index < 305; index++) expect((await request.post('/api')).status).toBe(200);
});

test.each(['development', 'test'])('%s bypasses auth and OTP HTTP throttles without accessing their stores', async mode => {
  config.nodeEnv = mode;
  const increment = jest.spyOn(MongoRateLimitStore.prototype, 'increment').mockResolvedValue({ totalHits: 10000, resetTime: new Date(Date.now() + 60000) });
  for (const path of ['auth', 'otp', 'request', 'email', 'resend']) expect((await request.post(`/${path}`).send({ identifier: '9876543210' })).status).toBe(200);
  expect(increment).not.toHaveBeenCalled();
});

test('production still blocks the 301st general API request', async () => {
  config.nodeEnv = 'production';
  for (let index = 0; index < 300; index++) expect((await request.post('/api')).status).toBe(200);
  const blocked = await request.post('/api');
  expect(blocked.status).toBe(429);
  expect(blocked.body.message).toContain('15 minutes');
});

test('production retains account and authentication throttles', async () => {
  config.nodeEnv = 'production';
  const increment = jest.spyOn(MongoRateLimitStore.prototype, 'increment').mockResolvedValue({ totalHits: 10000, resetTime: new Date(Date.now() + 60000) });
  for (const path of ['auth', 'otp', 'request', 'email', 'resend']) expect((await request.post(`/${path}`).send({ identifier: '9876543210' })).status).toBe(429);
  expect(increment).toHaveBeenCalledTimes(5);
});
