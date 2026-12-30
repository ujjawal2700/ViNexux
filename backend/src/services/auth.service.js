import { MongoRateLimitStore } from '../utils/mongoRateLimitStore.js';
import { dealerAccessState } from '../../../shared/dealerKyc.js';
import { employeeWorkService } from './employeeWork.service.js';
import { optionalAdminLocation } from '../utils/adminLocation.util.js';
import { AccessRole } from '../models/AccessRole.js';
import mongoose from 'mongoose';
import { accessProfile } from './adminAccess.service.js';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { OtpVerification } from '../models/OtpVerification.js';
import { Session } from '../models/Session.js';
import { config } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { getOtpProvider } from '../integrations/otp/index.js';
import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  generateConflictTicket,
  verifyConflictTicket,
  generatePasswordResetTicket,
  verifyPasswordResetTicket,
} from '../utils/token.util.js';

import { normalizePhoneNumber, isValidIndianPhone } from '../utils/phone.util.js';
import { emailService } from './email/email.service.js';
import { LEGAL_DOCUMENT_VERSION } from '../constants/legal.js';
import { getEffectiveSessionExpiry, getSessionExpiryForRole, isSessionExpired } from '../utils/session.util.js';

const normalizeIdentifier = (identifier) => {
  if (!identifier) return '';
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  const normalizedPhone = normalizePhoneNumber(trimmed);
  return normalizedPhone || trimmed;
};

const hashOtp = (otp) => {
  return crypto.createHash('sha256').update(otp).digest('hex');
};

const generateOtp = () => {
  if (config.mockOtpEnabled) {
    return config.mockOtpCode;
  }
  return crypto.randomInt(100000, 999999).toString();
};

// Check both contacts before generating or delivering a registration OTP.
// Signup checks again to cover accounts created while the OTP was in flight.
async function dealerSessionIdentity(userId) {
  const profile = await DealerProfile.findOne({ userId });
  return { ...dealerAccessState(profile), companyName: profile?.companyName || '' };
}

export async function assertSignupContactsAvailable(phone, email) {
  const [phoneTaken, emailTaken] = await Promise.all([
    phone ? User.exists({ phone: normalizeIdentifier(phone) }) : false,
    email ? User.exists({ email: email.trim().toLowerCase() }) : false,
  ]);
  const details = [];
  if (phoneTaken) details.push({ path: 'phone', message: 'An account with this phone number already exists. Please sign in.' });
  if (emailTaken) details.push({ path: 'email', message: 'An account with this email address already exists. Please sign in.' });
  if (details.length) throw new AppError(details.map(item => item.message).join(' '), 409, 'SIGNUP_CONTACT_EXISTS', details);
}

const TEAM_LOGIN_MAX_ATTEMPTS = 5;
const teamLoginAttempts = new MongoRateLimitStore({ prefix: 'team-login' });
teamLoginAttempts.init({ windowMs: 15 * 60 * 1000 });

export const authService = {
  /**
   * Registers a new user account (Customer or Dealer) with password hashing.
   * Account status remains 'pending' until phone OTP verification.
   */
  async signup({
    fullName,
    email,
    phone,
    password,
    dob,
    role = 'customer',
    companyName,
    organisationType,
    gstin,
    pan,
    msmeNumber,
    whatsappNumber,
    aadhaarNumber,
    address,
    city,
    state,
    pincode,
    officeLocation,
    acceptPrivacyPolicy,
    acceptTerms,
    marketingEmailOptIn = false,
    reqInfo,
  }) {
    if (acceptPrivacyPolicy !== true || acceptTerms !== true) {
      throw new AppError('Accept the Privacy Policy and Terms & Conditions to register.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
    }
    const legalConsent = {
      privacyPolicyVersion: LEGAL_DOCUMENT_VERSION,
      termsVersion: LEGAL_DOCUMENT_VERSION,
      acceptedAt: new Date(),
    };
    if (role === 'admin') {
      throw new AppError('This is Not Admin Portal', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone ? phone.trim() : '';
    const isDealer = role === 'dealer';
    await assertSignupContactsAvailable(normalizedPhone, normalizedEmail);

    // Every customer and dealer must verify the submitted mobile number
    // before an account can be created.
    const otpIdentifier = normalizedPhone;
    const normalizedOtpIdentifier = normalizeIdentifier(otpIdentifier);
    const verifiedOtp = await OtpVerification.findOne({
      identifier: normalizedOtpIdentifier,
      purpose: 'signup',
      isVerified: true,
    });
    if (!verifiedOtp) {
      throw new AppError(
        'Please verify your phone number via OTP before completing registration.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    // Consumed only once account creation actually succeeds below (not here) -
    // so a duplicate-email/phone rejection doesn't burn a valid verified OTP.

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Check for duplicate registered email
    let user = await User.findOne({ email: normalizedEmail });

    if (user) {
      throw new AppError('An account with this email address already exists. Please sign in.', 409, 'SIGNUP_CONTACT_EXISTS', [{ path: 'email', message: 'An account with this email address already exists. Please sign in.' }]);
    }

    // Check if phone number is taken by another account
    if (normalizedPhone) {
      const existingPhone = await User.findOne({ phone: normalizedPhone });
      if (existingPhone) {
        throw new AppError(
          'An account with this phone number already exists.',
          409,
          'SIGNUP_CONTACT_EXISTS',
          [{ path: 'phone', message: 'An account with this phone number already exists. Please sign in.' }]
        );
      }
    }

    // Create new user account
    user = await User.create({
      fullName: fullName.trim(),
      name: fullName.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      dob: dob ? new Date(dob) : undefined,
      passwordHash,
      role: isDealer ? 'dealer' : 'customer',
      isPhoneVerified: true,
      isEmailVerified: false,
      accountStatus: 'active',
      status: 'active',
      legalConsent,
      marketingPreferences: { email: marketingEmailOptIn === true, push: false, updatedAt: new Date() },
    });

    let dealerProfile = null;

    // If registering as a Dealer, create DealerProfile with 'pending' status
    if (isDealer) {
      dealerProfile = await DealerProfile.create({
        userId: user._id,
        companyName: companyName ? companyName.trim() : `${fullName.trim()} Enterprise`,
        organisationType,
        gstin: gstin ? gstin.trim().toUpperCase() : undefined,
        pan: pan ? pan.trim().toUpperCase() : undefined,
        msmeNumber: msmeNumber ? msmeNumber.trim().toUpperCase() : undefined,
        whatsappNumber: whatsappNumber ? whatsappNumber.trim() : undefined,
        aadhaarNumber: aadhaarNumber ? aadhaarNumber.trim() : undefined,
        address: address ? address.trim() : undefined,
        city: city ? city.trim() : undefined,
        state: state ? state.trim() : undefined,
        pincode: pincode ? pincode.trim() : undefined,
        officeLocation,
        status: 'pending',
      });

      user.dealerProfileId = dealerProfile._id;
      await user.save();
    }

    await OtpVerification.deleteOne({ _id: verifiedOtp._id });

    // Create session and issue tokens for immediate login
    const sessionData = await this.createSessionAndIssueTokens(user, reqInfo);

    return {
      message: isDealer
        ? 'Dealer registration submitted! Your account is in Pending Review. You can browse catalog items with customer pricing while Admin reviews your KYC.'
        : 'Account created successfully! Welcome to VI Nexus.',
      ...sessionData,
    };
  },

  /**
   * Log in or Register user using Google Auth credentials.
   */
  async googleLogin({ credential, email, name, googleId, acceptPrivacyPolicy, acceptTerms, reqInfo }) {
    let userEmail = email;
    let userName = name;
    let userGoogleId = googleId;

    // If credential (JWT Token from Google Identity Services) is provided, decode payload
    if (credential) {
      try {
        const parts = credential.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
          userEmail = payload.email || userEmail;
          userName = payload.name || payload.given_name || userName;
          userGoogleId = payload.sub || userGoogleId;
        }
      } catch (err) {
        console.warn('Google credential parsing warning:', err);
      }
    }

    if (!userEmail) {
      throw new AppError('Google login failed: Email not provided', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    const normalizedEmail = userEmail.trim().toLowerCase();

    // Check if user already exists
    let user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      if (acceptPrivacyPolicy !== true || acceptTerms !== true) {
        throw new AppError('Accept the Privacy Policy and Terms & Conditions to create an account.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
      }
      // Register new customer account automatically
      const displayName = (userName && userName.trim()) || normalizedEmail.split('@')[0];
      user = await User.create({
        fullName: displayName,
        name: displayName,
        email: normalizedEmail,
        googleId: userGoogleId || `google_${Date.now()}`,
        role: 'customer',
        isEmailVerified: true,
        isPhoneVerified: true,
        accountStatus: 'active',
        status: 'active',
        legalConsent: {
          privacyPolicyVersion: LEGAL_DOCUMENT_VERSION,
          termsVersion: LEGAL_DOCUMENT_VERSION,
          acceptedAt: new Date(),
        },
      });
    } else {
      if (user.role === 'admin') {
        throw new AppError('This is Not Admin Portal', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
      }

      if (user.accountStatus === 'blocked' || user.status === 'blocked') {
        throw new AppError('Your account has been blocked. Please contact support.', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
      }

      if (!user.googleId && userGoogleId) {
        user.googleId = userGoogleId;
        await user.save();
      }
    }

    // Create session & issue tokens
    return await this.createSessionAndIssueTokens(user, reqInfo);
  },

  /**
   * Password-only sign-in for team members. Wrong guesses are counted per
   * account across every IP address, because daily passwords have six digits.
   */
  async signInEmployee(user, password, reqInfo) {
    const key = String(user._id);
    // Counting before checking keeps simultaneous guesses inside the limit.
    const { totalHits, resetTime } = await teamLoginAttempts.increment(key);
    if (totalHits > TEAM_LOGIN_MAX_ATTEMPTS) {
      const retryAfterSeconds = Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000));
      const error = new AppError(`Too many wrong passwords. Try again in ${Math.ceil(retryAfterSeconds / 60)} minutes.`, HTTP_STATUS.TOO_MANY_REQUESTS, ERROR_CODES.TOO_MANY_REQUESTS);
      error.retryAfterSeconds = retryAfterSeconds;
      throw error;
    }
    let matches;
    try { matches = await employeeWorkService.verifyPassword(user, password); }
    catch (error) { await teamLoginAttempts.decrement(key); throw error; } // Outside working hours is not a wrong guess.
    if (!matches) throw new AppError('Invalid administrator credentials.', HTTP_STATUS.UNAUTHORIZED, ERROR_CODES.UNAUTHORIZED);
    await teamLoginAttempts.resetKey(key);
    return this.createSessionAndIssueTokens(user, reqInfo);
  },

  /**
   * Generates and dispatches an OTP for signup, login, or phone-change.
   */
  async sendOtp({ identifier, purpose = 'login', portal, password, email, reqInfo }) {
    const normalized = normalizeIdentifier(identifier);
    let smsRecipient = null;
    if (!normalized) {
      throw new AppError('Identifier is required', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
    }

    if (purpose === 'signup') await assertSignupContactsAvailable(normalized, email);

    // For login and password-reset purposes: ensure user exists
    if (purpose === 'login' || purpose === 'password-reset') {
      const isEmail = normalized.includes('@');
      // +passwordHash: needed below for the admin-portal password check.
      // Harmless for every other branch - this user document is never
      // returned to the caller, only used internally to build the response.
      const user = await User.findOne(isEmail ? { email: normalized } : { phone: normalized }).select('+passwordHash');
      if (!user) {
        throw new AppError(
          purpose === 'password-reset'
            ? 'No registered user account found with this email or phone number.'
            : 'No registered user account found with this email or phone number. Please signup first.',
          HTTP_STATUS.NOT_FOUND,
          ERROR_CODES.NOT_FOUND
        );
      }
      if (user.accountStatus === 'blocked' || user.status === 'blocked') {
        throw new AppError(
          'Your account has been blocked. Please contact support.',
          HTTP_STATUS.FORBIDDEN,
          ERROR_CODES.FORBIDDEN
        );
      }

      if (purpose === 'password-reset') {
        if (user.isEmployee && (await AccessRole.findById(user.accessRoleId).lean())?.workSchedule?.enabled) throw new AppError('Your daily password is managed by your super admin. Contact them for today’s password.', 403, 'DAILY_PASSWORD_MANAGED');
        if (portal === 'admin' && user.role !== 'admin') {
          throw new AppError(
            'This password reset page is reserved for administrator accounts.',
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.FORBIDDEN
          );
        }
        if (portal !== 'admin' && user.role === 'admin') {
          throw new AppError(
            'Please use the administrator password reset page.',
            HTTP_STATUS.FORBIDDEN,
            ERROR_CODES.FORBIDDEN
          );
        }
      }

      // Admin login additionally requires the current password before an OTP
      // is issued. Password-reset portal separation is enforced above.
      if (purpose === 'login') {
        // Dedicated admin login surface (/admin/login): reject non-admin accounts
        if (portal === 'admin') {
          if (user.role !== 'admin') {
            throw new AppError(
              'This portal is strictly reserved for system administrators. Non-admin accounts cannot sign in here.',
              HTTP_STATUS.FORBIDDEN,
              ERROR_CODES.FORBIDDEN
            );
          }

          // Team members use their password only; administrators also need an OTP.
          if (user.isEmployee) return this.signInEmployee(user, password, reqInfo);

          // Two-factor admin sign-in: password is verified BEFORE an OTP is
          // ever generated/sent. No passwordHash set at all (e.g. a freshly
          // seeded admin who hasn't used /forgot-password yet) is treated
          // as a hard failure, not an open door.
          const passwordMatches = await employeeWorkService.verifyPassword(user, password);
          if (!passwordMatches) {
            throw new AppError(
              'Invalid administrator credentials.',
              HTTP_STATUS.UNAUTHORIZED,
              ERROR_CODES.UNAUTHORIZED
            );
          }
        } else {
          // Standard customer/dealer login surface (/login): reject admin accounts
          if (user.role === 'admin') {
            throw new AppError(
              'This is Not Admin Portal',
              HTTP_STATUS.FORBIDDEN,
              ERROR_CODES.FORBIDDEN
            );
          }
          // STORE_LOGIN_OTP=false (shared/storeLogin.js): a registered mobile number is enough.
          // The number is not proven, so it is never marked verified here.
          if (!config.storeLoginOtpRequired && !isEmail && user.accountStatus !== 'pending') {
            return this.startStoreSession(user, reqInfo);
          }
        }
      }
      // Keep the original identifier for verification, but deliver admin codes
      // only to the phone stored on the authenticated/resolved admin account.
      if (portal === 'admin') {
        if (!isValidIndianPhone(user.phone)) {
          throw new AppError(
            'Your administrator account needs a valid registered mobile number to receive OTP SMS. Please contact support.',
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
          );
        }
        smsRecipient = normalizePhoneNumber(user.phone);
      }
    }

    const existingOtp = await OtpVerification.findOne({ identifier: normalized, purpose });
    if (!config.mockOtpEnabled && existingOtp?.updatedAt) {
      const elapsedMs = Date.now() - existingOtp.updatedAt.getTime();
      const cooldownMs = config.otpResendCooldownSeconds * 1000;
      if (elapsedMs < cooldownMs) {
        const retryAfterSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
        const error = new AppError(
          `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
          HTTP_STATUS.TOO_MANY_REQUESTS,
          ERROR_CODES.TOO_MANY_REQUESTS
        );
        error.retryAfterSeconds = retryAfterSeconds;
        throw error;
      }
    }

    const otp = generateOtp();
    const otpHash = hashOtp(otp);
    const expiresAt = new Date(Date.now() + config.otpExpiryMinutes * 60 * 1000);

    await OtpVerification.findOneAndUpdate(
      { identifier: normalized, purpose },
      {
        identifier: normalized,
        purpose,
        otpHash,
        expiresAt,
        attempts: 0,
        isVerified: false,
      },
      { upsert: true, new: true, runValidators: true }
    );

    try {
      if (config.mockOtpEnabled) {
        // Fixed mock code is returned below for local/test UI use. No message
        // provider is contacted while mock mode is enabled.
      } else if (smsRecipient) {
        const provider = getOtpProvider();
        await provider.sendOtp({ identifier: smsRecipient, otp, purpose });
      } else if (normalized.includes('@')) {
        await emailService.sendOtpEmail({ email: normalized, otp, purpose });
      } else {
        const provider = getOtpProvider();
        await provider.sendOtp({ identifier: normalized, otp, purpose });
      }
    } catch (dispatchErr) {
      throw dispatchErr;
    }

    // Expose the fixed code only when mock mode is explicitly enabled.
    return {
      identifier: normalized,
      purpose,
      expiresAt,
      mockOtpEnabled: config.mockOtpEnabled,
      resendAvailableInSeconds: config.mockOtpEnabled ? null : config.otpResendCooldownSeconds,
      ...(config.mockOtpEnabled ? { mockOtp: otp } : {}),
    };
  },

  /**
   * Verifies OTP. Handles session creation or single active session conflict.
   */
  async verifyOtp({ identifier, otp, purpose = 'login', portal, reqInfo }) {
    const normalized = normalizeIdentifier(identifier);
    if (!normalized || !otp) {
      throw new AppError('Identifier and OTP are required', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
    }

    const otpRecord = await OtpVerification.findOne({ identifier: normalized, purpose });
    if (!otpRecord || otpRecord.isVerified) {
      throw new AppError(
        'No pending OTP request found for this identifier. Please request a new OTP.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }

    if (otpRecord.expiresAt < new Date()) {
      throw new AppError(
        'OTP has expired. Please request a new OTP.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }

    if (otpRecord.attempts >= config.otpMaxAttempts) {
      throw new AppError(
        'Maximum verification attempts exceeded. Please request a new OTP.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }

    const computedHash = hashOtp(otp);
    if (otpRecord.otpHash !== computedHash) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      throw new AppError(
        'Invalid OTP. Please check and try again.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.INVALID_CREDENTIALS
      );
    }

    // Mark OTP as verified
    otpRecord.isVerified = true;
    await otpRecord.save();

    // Retrieve User
    const isEmail = normalized.includes('@');
    const user = await User.findOne(isEmail ? { email: normalized } : { phone: normalized });

    if (!user) {
      throw new AppError('User not found. Please signup first.', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
    }

    if (user.accountStatus === 'blocked' || user.status === 'blocked') {
      throw new AppError('Your account has been blocked. Please contact support.', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
    }

    // Dedicated admin login surface (/admin/login): reject non-admin accounts
    if (portal === 'admin') {
      if (user.role !== 'admin') {
        throw new AppError(
          'This portal is strictly reserved for system administrators. Non-admin accounts cannot sign in here.',
          HTTP_STATUS.FORBIDDEN,
          ERROR_CODES.FORBIDDEN
        );
      }
    } else {
      // Standard customer/dealer login surface (/login): reject admin accounts
      if (user.role === 'admin') {
        throw new AppError(
          'This is Not Admin Portal',
          HTTP_STATUS.FORBIDDEN,
          ERROR_CODES.FORBIDDEN
        );
      }
    }

    // Only a login OTP is issued after the password check, so no other code may sign an admin in.
    if (user.role === 'admin' && (user.isEmployee || purpose !== 'login')) {
      throw new AppError('Sign in with your password on the administrator login page.', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
    }

    // A successful mobile OTP proves ownership of the current login number.
    // Signup/pending accounts are activated at the same time.
    const verifiedByPhone = !isEmail;
    if (verifiedByPhone || purpose === 'signup' || user.accountStatus === 'pending') {
      if (verifiedByPhone) user.isPhoneVerified = true;
      if (purpose === 'signup' || user.accountStatus === 'pending') {
        user.accountStatus = 'active';
        user.status = 'active';
      }
      await user.save();
    }

    // TEMPORARY TESTING: admin single-device enforcement is disabled.
    // Comment out this bypass to restore the session-conflict restriction for admins.
    // Each device still gets its own authenticated, expiring session.
    if (user.role === 'admin') {
      return await this.createSessionAndIssueTokens(user, reqInfo);
    }

    return this.startStoreSession(user, reqInfo);
  },

  /**
   * Signs a store account in, or reports the device it is already active on.
   */
  async startStoreSession(user, reqInfo) {
    // Check for existing active session (Single Active Session Enforcement)
    const existingSession = await Session.findOne({ userId: user._id, isActive: true });

    if (existingSession && !isSessionExpired(existingSession)) {
      // Session conflict detected! Generate a secure short-lived conflict ticket bound to existingSessionId
      const conflictTicket = generateConflictTicket({
        userId: user._id,
        existingSessionId: existingSession.sessionId,
      });

      return {
        sessionConflict: true,
        conflictTicket,
        userId: user._id,
        existingSession: {
          deviceInfo: existingSession.deviceInfo,
          lastActiveAt: existingSession.lastActiveAt,
        },
      };
    }

    if (existingSession) {
      existingSession.isActive = false;
      existingSession.revokedAt = new Date();
      await existingSession.save();
    }

    // No existing active session -> create brand new session & issue tokens
    return await this.createSessionAndIssueTokens(user, reqInfo);
  },

  /**
   * Verifies a pre-account "signup" OTP (email for customers, phone for
   * dealers) so the multi-step signup wizard can confirm contact ownership
   * BEFORE the account exists. Unlike verifyOtp(), this never requires (or
   * touches) a User record and never issues session tokens - it only marks
   * the OtpVerification record verified so authService.signup() can check
   * for it. The actual account is created by a separate /auth/signup call
   * right after this succeeds.
   */
  async verifySignupOtp({ identifier, otp }) {
    const normalized = normalizeIdentifier(identifier);
    if (!normalized || !otp) {
      throw new AppError('Identifier and OTP are required', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
    }

    const otpRecord = await OtpVerification.findOne({ identifier: normalized, purpose: 'signup' });
    if (!otpRecord || otpRecord.isVerified) {
      throw new AppError(
        'No pending OTP request found for this identifier. Please request a new OTP.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }

    if (otpRecord.expiresAt < new Date()) {
      throw new AppError('OTP has expired. Please request a new OTP.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    if (otpRecord.attempts >= config.otpMaxAttempts) {
      throw new AppError(
        'Maximum verification attempts exceeded. Please request a new OTP.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }

    const computedHash = hashOtp(otp);
    if (otpRecord.otpHash !== computedHash) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      throw new AppError('Invalid OTP. Please check and try again.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.INVALID_CREDENTIALS);
    }

    otpRecord.isVerified = true;
    await otpRecord.save();

    return { verified: true, identifier: normalized };
  },

  /**
   * Verifies a "forgot password" OTP for an existing account and, on
   * success, issues a short-lived single-purpose reset ticket. The ticket
   * (not the OTP again) is what authorizes the actual password change in
   * resetPassword() below - this keeps the OTP itself single-use.
   */
  async verifyResetOtp({ identifier, otp, portal }) {
    const normalized = normalizeIdentifier(identifier);
    if (!normalized || !otp) {
      throw new AppError('Identifier and OTP are required', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
    }

    const otpRecord = await OtpVerification.findOne({ identifier: normalized, purpose: 'password-reset' });
    if (!otpRecord || otpRecord.isVerified) {
      throw new AppError(
        'No pending OTP request found for this identifier. Please request a new OTP.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }

    if (otpRecord.expiresAt < new Date()) {
      throw new AppError('OTP has expired. Please request a new OTP.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    if (otpRecord.attempts >= config.otpMaxAttempts) {
      throw new AppError(
        'Maximum verification attempts exceeded. Please request a new OTP.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }

    const computedHash = hashOtp(otp);
    if (otpRecord.otpHash !== computedHash) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      throw new AppError('Invalid OTP. Please check and try again.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.INVALID_CREDENTIALS);
    }

    const isEmail = normalized.includes('@');
    const user = await User.findOne(isEmail ? { email: normalized } : { phone: normalized });
    if (!user) {
      throw new AppError('No registered user account found with this email or phone number.', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
    }

    if (portal === 'admin' && user.role !== 'admin') {
      throw new AppError(
        'This password reset page is reserved for administrator accounts.',
        HTTP_STATUS.FORBIDDEN,
        ERROR_CODES.FORBIDDEN
      );
    }
    if (portal !== 'admin' && user.role === 'admin') {
      throw new AppError(
        'Please use the administrator password reset page.',
        HTTP_STATUS.FORBIDDEN,
        ERROR_CODES.FORBIDDEN
      );
    }

    otpRecord.isVerified = true;
    await otpRecord.save();

    const resetToken = generatePasswordResetTicket({ userId: user._id, identifier: normalized });

    return { verified: true, identifier: normalized, resetToken };
  },

  /**
   * Completes a password reset: verifies the single-purpose reset ticket
   * issued by verifyResetOtp(), sets the new password, and revokes every
   * currently active session for the account so a stolen device is logged
   * out the moment the password changes.
   */
  async resetPassword({ resetToken, newPassword }) {
    if (!resetToken || !newPassword) {
      throw new AppError('Reset token and new password are required', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
    }

    let decoded;
    try {
      decoded = verifyPasswordResetTicket(resetToken);
    } catch (err) {
      throw new AppError('Invalid or expired reset session. Please start over.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      throw new AppError('User not found.', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
    }
    if (user.accountStatus === 'blocked' || user.status === 'blocked') {
      throw new AppError('Your account has been blocked. Please contact support.', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
    }

    // The signed JWT alone is stateless and would remain valid (and
    // replayable) for its whole 10-minute window even after being used
    // once. Tie it to the specific verified OTP record it was issued for
    // and consume that record here, so the same resetToken cannot reset
    // the password a second time.
    const otpRecord = await OtpVerification.findOne({
      identifier: decoded.identifier,
      purpose: 'password-reset',
      isVerified: true,
    });
    if (!otpRecord) {
      throw new AppError('Invalid or expired reset session. Please start over.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    if (user.isEmployee && (await AccessRole.findById(user.accessRoleId).lean())?.workSchedule?.enabled) throw new AppError('Daily employee passwords are managed by the super admin.', 403, 'DAILY_PASSWORD_MANAGED');
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    // Consume the OTP record so this resetToken can't be replayed.
    await OtpVerification.deleteOne({ _id: otpRecord._id });

    // Log every active session out - the password just changed.
    await Session.updateMany(
      { userId: user._id, isActive: true },
      { isActive: false, revokedAt: new Date() }
    );

    return { success: true };
  },

  /**
   * Helper to create session and issue Access Token + Refresh Token.
   */
  async createSessionAndIssueTokens(user, reqInfo, databaseSession = null) {
    const sessionId = crypto.randomUUID();
    const refreshToken = generateRefreshToken();
    const refreshTokenHash = hashToken(refreshToken);
    const issuedAt = new Date();
    let sessionExpiresAt = getSessionExpiryForRole(user.role, issuedAt);
    const loginLocation = user.role === 'admin' ? optionalAdminLocation(reqInfo?.location, issuedAt) : undefined;
    const work = user.role === 'admin' ? await employeeWorkService.loginWindow(user, issuedAt) : null;
    if (work) sessionExpiresAt = new Date(Math.min(sessionExpiresAt.getTime(), new Date(work.expiresAt).getTime()));

    const sessionFields = {
      userId: user._id,
      userType: user.role,
      ...(loginLocation ? { loginLocation } : {}),
      ...(work ? { employeeWorkDate: work.workDate, employeeCredentialId: work.credentialId, employeeScheduleRevision: work.revision } : {}),
      sessionId,
      refreshTokenHash,
      deviceInfo: reqInfo?.deviceInfo || {},
      ipAddress: reqInfo?.ipAddress || '127.0.0.1',
      isActive: true,
      issuedAt,
      lastActiveAt: issuedAt,
      expiresAt: sessionExpiresAt,
    };
    const session = databaseSession
      ? (await Session.create([sessionFields], { session: databaseSession }))[0]
      : await Session.create(sessionFields);

    // Update user's currentSessionId
    user.currentSessionId = sessionId;
    if (databaseSession) await user.save({ session: databaseSession });
    else await user.save();

    const accessToken = generateAccessToken({
      userId: user._id,
      sessionId: session.sessionId,
      role: user.role,
    });

    // Check dealer status if role is dealer
    let dealerStatus = null;
    let dealerAccess = {};
    if (user.role === 'dealer') {
      const dp = await DealerProfile.findOne({ userId: user._id });
      dealerAccess = { ...dealerAccessState(dp), companyName: dp?.companyName || '' };
      dealerStatus = dealerAccess.dealerStatus;
    }

    return {
      sessionConflict: false,
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        fullName: user.fullName || user.name,
        email: user.email,
        phone: user.phone,
        address: user.address || '',
        role: user.role,
        ...await accessProfile(user),
        isPhoneVerified: user.isPhoneVerified,
        isEmailVerified: user.isEmailVerified,
        accountStatus: user.accountStatus,
        dealerStatus,
        kycStatus: dealerStatus,
        ...dealerAccess,
      },
      session: {
        sessionId: session.sessionId,
        expiresAt: session.expiresAt,
      },
    };
  },

  /**
   * Force login when user confirms session conflict popup.
   * Validates conflict ticket, revokes existing conflicting session, and creates new session.
   */
  async forceLogin({ conflictTicket, reqInfo }) {
    let decoded;
    try {
      decoded = verifyConflictTicket(conflictTicket);
    } catch (err) {
      throw new AppError('Invalid or expired conflict ticket. Please log in again.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    return mongoose.connection.transaction(async session => {
      const user = await User.findById(decoded.userId).session(session);
      if (!user || user.accountStatus === 'blocked' || user.status === 'blocked') {
        throw new AppError('Account not active or authorized.', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
      }
      // Consume the exact conflicting active session atomically. A replay or
      // concurrent takeover must never revoke the new replacement session.
      const consumed = decoded.existingSessionId && await Session.findOneAndUpdate(
        { sessionId: decoded.existingSessionId, userId: user._id, isActive: true },
        { $set: { isActive: false, revokedAt: new Date() } }, { session }
      );
      if (!consumed) throw new AppError('This login conflict has already been resolved. Please sign in again.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
      await Session.updateMany({ userId: user._id, isActive: true }, { $set: { isActive: false, revokedAt: new Date() } }, { session });
      return this.createSessionAndIssueTokens(user, reqInfo, session);
    });
  },

  /**
   * Refreshes access token and rotates refresh token.
   */
  async refreshToken({ refreshToken }) {
    if (!refreshToken) {
      throw new AppError('Refresh token is required', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    const incomingHash = hashToken(refreshToken);

    // Find active, non-expired session matching refresh token hash
    const session = await Session.findOne({
      refreshTokenHash: incomingHash,
      isActive: true,
    }).select('+refreshTokenHash');

    if (!session || isSessionExpired(session)) {
      if (session) {
        session.isActive = false;
        await session.save();
      }
      throw new AppError(
        'Invalid, expired, or revoked refresh token. Please log in again.',
        HTTP_STATUS.UNAUTHORIZED,
        ERROR_CODES.UNAUTHORIZED
      );
    }

    const user = await User.findById(session.userId);
    if (!user || user.accountStatus === 'blocked' || user.status === 'blocked') {
      session.isActive = false;
      await session.save();
      throw new AppError('User account is blocked or no longer exists.', HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
    }

    if (user.role === 'admin') {
      await employeeWorkService.checkSession(user, session, await accessProfile(user));
    }

    // Refresh Token Rotation: generate new refresh token and update hash
    const newRefreshToken = generateRefreshToken();
    session.refreshTokenHash = hashToken(newRefreshToken);
    session.lastActiveAt = new Date();
    await session.save();

    // Issue new JWT access token
    const accessToken = generateAccessToken({
      userId: user._id,
      sessionId: session.sessionId,
      role: user.role,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: {
        id: user._id,
        _id: user._id,
        fullName: user.fullName || user.name,
        name: user.name || user.fullName,
        email: user.email,
        phone: user.phone,
        address: user.address || '',
        role: user.role,
        ...await accessProfile(user),
        accountStatus: user.accountStatus,
        status: user.status,
        isPhoneVerified: user.isPhoneVerified,
        isEmailVerified: user.isEmailVerified,
        ...(user.role === 'dealer' ? await dealerSessionIdentity(user._id) : { dealerStatus: null, kycStatus: null }),
        dealerProfileId: user.dealerProfileId,
      },
      session: {
        sessionId: session.sessionId,
        expiresAt: getEffectiveSessionExpiry(session),
      },
    };
  },

  /**
   * Revokes active session and clears user's currentSessionId.
   */
  async logout({ userId, sessionId }) {
    if (!sessionId) {
      throw new AppError('Session ID is required for logout', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
    }

    await Session.findOneAndUpdate(
      { sessionId, isActive: true },
      { isActive: false, revokedAt: new Date() }
    );

    const user = await User.findById(userId);
    if (user && user.currentSessionId === sessionId) {
      user.currentSessionId = null;
      await user.save();
    }

    return { message: 'Logged out successfully' };
  },

  /**
   * Retrieves authenticated user details.
   */
  async getCurrentUser({ userId, sessionId }) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
    }

    let dealerStatus = null;
    let dealerAccess = {};
    if (user.role === 'dealer') {
      const dp = await DealerProfile.findOne({ userId: user._id });
      dealerAccess = { ...dealerAccessState(dp), companyName: dp?.companyName || '' };
      dealerStatus = dealerAccess.dealerStatus;
    }

    return {
      user: {
        id: user._id,
        fullName: user.fullName || user.name,
        email: user.email,
        phone: user.phone,
        address: user.address || '',
        role: user.role,
        ...await accessProfile(user),
        isPhoneVerified: user.isPhoneVerified,
        isEmailVerified: user.isEmailVerified,
        accountStatus: user.accountStatus,
        dealerStatus,
        kycStatus: dealerStatus,
        ...dealerAccess,
        createdAt: user.createdAt,
      },
      sessionId,
    };
  },

  /**
   * Updates user profile details. Storefront authentication is OTP-based,
   * so password updates are intentionally not accepted here.
   */
  async updateProfile(userId, data) {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw new AppError('User not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
    }

    const {
      fullName,
      email,
      phone,
      dob,
      address,
      companyName,
      gstin,
      pan,
      city,
      state,
      pincode,
      currentPassword,
      newPassword,
    } = data;

    // Update Name
    if (fullName && fullName.trim()) {
      user.fullName = fullName.trim();
      user.name = fullName.trim();
    }

    // Update Email (check for duplicates if changed)
    if (email && email.trim().toLowerCase() !== user.email) {
      if (user.role === 'customer' && !user.email) {
        throw new AppError('Verify your email address using the email verification prompt first.', 403, 'EMAIL_VERIFICATION_REQUIRED');
      }
      const normalizedEmail = email.trim().toLowerCase();
      const existingUser = await User.findOne({ email: normalizedEmail, _id: { $ne: userId } });
      if (existingUser) {
        throw new AppError('Email address is already in use by another account', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
      }
      user.email = normalizedEmail;
      user.isEmailVerified = false;
    }

    // Update Phone (check for duplicates if changed)
    if (phone && phone.trim() !== (user.phone || '')) {
      const normalizedPhone = phone.trim();
      const existingUser = await User.findOne({ phone: normalizedPhone, _id: { $ne: userId } });
      if (existingUser) {
        throw new AppError('Phone number is already in use by another account', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
      }
      user.phone = normalizedPhone;
      user.isPhoneVerified = false;
    }

    if (dob) {
      user.dob = new Date(dob);
    }

    if (address) {
      user.address = address.trim();
    }

    // Password credentials are used only by the administrator portal.
    if (user.role === 'admin' && newPassword) {
      const isMatch = user.passwordHash && currentPassword
        ? await bcrypt.compare(currentPassword, user.passwordHash)
        : false;
      if (!isMatch) {
        throw new AppError('Current password is incorrect', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
      }
      if (user.isEmployee && (await AccessRole.findById(user.accessRoleId).lean())?.workSchedule?.enabled) throw new AppError('Daily employee passwords are managed by the super admin.', 403, 'DAILY_PASSWORD_MANAGED');
      user.passwordHash = await bcrypt.hash(newPassword, 10);
    }

    await user.save();

    // If user is a dealer, update DealerProfile details
    let dealerProfile = null;
    let dealerStatus = null;
    let dealerAccess = {};
    if (user.role === 'dealer') {
      dealerProfile = await DealerProfile.findOne({ userId: user._id });
      if (dealerProfile) {
        if (companyName) dealerProfile.companyName = companyName.trim();
        if (gstin !== undefined) dealerProfile.gstin = gstin ? gstin.trim().toUpperCase() : '';
        if (pan !== undefined) dealerProfile.pan = pan ? pan.trim().toUpperCase() : '';
        if (address) dealerProfile.address = address.trim();
        if (city) dealerProfile.city = city.trim();
        if (state) dealerProfile.state = state.trim();
        if (pincode) dealerProfile.pincode = pincode.trim();
        await dealerProfile.save();
        dealerStatus = dealerProfile.status;
        dealerAccess = { ...dealerAccessState(dealerProfile), companyName: dealerProfile.companyName || '' };
      }
    }

    return {
      user: {
        id: user._id,
        fullName: user.fullName || user.name,
        email: user.email,
        phone: user.phone,
        address: user.address || '',
        role: user.role,
        ...await accessProfile(user),
        isPhoneVerified: user.isPhoneVerified,
        isEmailVerified: user.isEmailVerified,
        accountStatus: user.accountStatus,
        dealerStatus,
        kycStatus: dealerStatus,
        ...dealerAccess,
        address: user.address,
        dob: user.dob,
        dealerProfile,
        createdAt: user.createdAt,
      },
      message: 'Profile updated successfully',
    };
  },
};

export default authService;
