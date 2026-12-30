import test from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/env.js';
import { emailService } from '../src/services/email/email.service.js';

test('OTP emails state the configured lifetime', async (t) => {
  const sent = t.mock.method(emailService, 'sendEmail', async () => ({ success: true }));
  await emailService.sendOtpEmail({ email: 'customer@example.test', otp: '123456', purpose: 'login' });
  const { text, html } = sent.mock.calls[0].arguments[0];
  for (const body of [text, html]) assert.match(body, new RegExp(`valid for ${config.otpExpiryMinutes} minutes`));
});
