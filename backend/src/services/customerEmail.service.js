import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { OtpVerification } from '../models/OtpVerification.js';
import { AppError } from '../utils/AppError.js';
import { emailService } from './email/email.service.js';

const purpose = 'email-link';
const hashOtp = value => crypto.createHash('sha256').update(value).digest('hex');
const eligible = user => {
  if (user.role !== 'customer' || !user.isPhoneVerified) throw new AppError('Sign in with your verified customer phone number first.', 403, 'FORBIDDEN');
  if (user.email) throw new AppError('This account already has an email address.', 409, 'CONFLICT');
};
const pendingError = () => new AppError('The code is invalid, expired or has reached its attempt limit. Request a new email code.', 400, 'INVALID_OTP');

export const customerEmailService = {
  async send(user, email) {
    eligible(user);
    if (await User.exists({ email })) throw new AppError('This email address is already associated with another account.', 409, 'CONFLICT');
    const cooldown = config.mockOtpEnabled ? 0 : config.otpResendCooldownSeconds;
    const otp = config.mockOtpEnabled ? config.mockOtpCode : crypto.randomInt(100000, 1000000).toString();
    let pending;
    try {
      pending = await OtpVerification.findOneAndUpdate({
        userId: user._id, purpose,
        $or: [{ updatedAt: { $lte: new Date(Date.now() - cooldown * 1000) } }, { updatedAt: { $exists: false } }],
      }, { $set: { identifier: email, otpHash: hashOtp(otp), expiresAt: new Date(Date.now() + config.otpExpiryMinutes * 60000), attempts: 0, isVerified: false } },
      { upsert: true, new: true, runValidators: true });
    } catch (error) {
      if (error.code === 11000) throw new AppError(`Please wait ${cooldown || 1} seconds before requesting another email code.`, 429, 'TOO_MANY_REQUESTS');
      throw error;
    }
    try {
      if (!config.mockOtpEnabled) await emailService.sendOtpEmail({ email, otp, purpose });
    } catch (error) {
      await OtpVerification.deleteOne({ _id: pending._id, updatedAt: pending.updatedAt });
      throw error;
    }
    return { email, expiresAt: pending.expiresAt, resendAvailableInSeconds: cooldown, mockOtpEnabled: config.mockOtpEnabled, ...(config.mockOtpEnabled ? { mockOtp: otp } : {}) };
  },

  async verify(user, email, otp) {
    eligible(user);
    // Reserve an attempt atomically so simultaneous guesses share the limit.
    const pending = await OtpVerification.findOneAndUpdate({
      userId: user._id, purpose, identifier: email, isVerified: false,
      expiresAt: { $gt: new Date() }, attempts: { $lt: config.otpMaxAttempts },
    }, { $inc: { attempts: 1 } }, { new: true });
    if (!pending || pending.otpHash !== hashOtp(otp)) throw pendingError();
    const session = await mongoose.startSession();
    let updated;
    try {
      await session.withTransaction(async () => {
        const consumed = await OtpVerification.findOneAndUpdate({
          _id: pending._id, otpHash: pending.otpHash, identifier: email, isVerified: false, expiresAt: { $gt: new Date() },
        }, { $set: { isVerified: true } }, { session, new: true });
        if (!consumed) throw pendingError();
        updated = await User.findOneAndUpdate({ _id: user._id, role: 'customer', isPhoneVerified: true, email: { $in: [null, ''] } },
          { $set: { email, isEmailVerified: true } }, { session, new: true, runValidators: true });
        if (!updated) throw new AppError('Your account has changed. Refresh the page and try again.', 409, 'CONFLICT');
      });
    } catch (error) {
      if (error.code === 11000) throw new AppError('This email address is already associated with another account.', 409, 'CONFLICT');
      throw error;
    } finally { await session.endSession(); }
    return { user: { email: updated.email, isEmailVerified: true } };
  },
};
