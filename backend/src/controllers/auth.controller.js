import { readAuditLocation } from '../audit/audit.js';
import { authService } from '../services/auth.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { customerEmailService } from '../services/customerEmail.service.js';

export const sendCustomerEmailOtp = asyncHandler(async (req, res) => {
  return ApiResponse.success(res, 'Email verification code sent.', await customerEmailService.send(req.user, req.body.identifier));
});
export const verifyCustomerEmailOtp = asyncHandler(async (req, res) => {
  return ApiResponse.success(res, 'Email address verified.', await customerEmailService.verify(req.user, req.body.identifier, req.body.otp));
});

export const signup = asyncHandler(async (req, res) => {
  const {
    fullName,
    email,
    phone,
    password,
    dob,
    role,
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
    marketingEmailOptIn,
  } = req.body;

  const reqInfo = {
    location: readAuditLocation(req.headers),
    deviceInfo: {
      userAgent: req.headers['user-agent'] || 'Unknown',
      platform: req.headers['sec-ch-ua-platform'] || 'Unknown Platform',
      browser: req.headers['sec-ch-ua'] || 'Unknown Browser',
    },
    ipAddress: req.ip || req.connection.remoteAddress || '127.0.0.1',
  };

  const result = await authService.signup({
    fullName,
    email,
    phone,
    password,
    dob,
    role,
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
    marketingEmailOptIn,
    reqInfo,
  });

  return ApiResponse.success(
    res,
    result.message,
    result,
    HTTP_STATUS.CREATED
  );
});

export const googleLogin = asyncHandler(async (req, res) => {
  const { credential, email, name, googleId, acceptPrivacyPolicy, acceptTerms } = req.body;
  const reqInfo = {
    location: readAuditLocation(req.headers),
    deviceInfo: {
      userAgent: req.headers['user-agent'] || 'Unknown',
      platform: req.headers['sec-ch-ua-platform'] || 'Unknown Platform',
      browser: req.headers['sec-ch-ua'] || 'Unknown Browser',
    },
    ipAddress: req.ip || req.connection.remoteAddress || '127.0.0.1',
  };

  const result = await authService.googleLogin({
    credential,
    email,
    name,
    googleId,
    acceptPrivacyPolicy,
    acceptTerms,
    reqInfo,
  });

  return ApiResponse.success(
    res,
    'Google authentication successful',
    result,
    HTTP_STATUS.OK
  );
});

export const verifySignupOtp = asyncHandler(async (req, res) => {
  const { identifier, otp } = req.body;
  const result = await authService.verifySignupOtp({ identifier, otp });

  return ApiResponse.success(res, 'Contact verified successfully', result, HTTP_STATUS.OK);
});

export const sendOtp = asyncHandler(async (req, res) => {
  const { identifier, purpose, portal, password, email } = req.body;
  const reqInfo = {
    location: readAuditLocation(req.headers),
    deviceInfo: {
      userAgent: req.headers['user-agent'] || 'Unknown',
      platform: req.headers['sec-ch-ua-platform'] || 'Unknown Platform',
      browser: req.headers['sec-ch-ua'] || 'Unknown Browser',
    },
    ipAddress: req.ip || req.connection.remoteAddress || '127.0.0.1',
  };

  const result = await authService.sendOtp({ identifier, purpose, portal, password, email, reqInfo });

  return ApiResponse.success(
    res,
    result.sessionConflict ? 'Active session conflict detected' : result.accessToken ? 'Signed in successfully' : 'OTP sent successfully',
    result,
    HTTP_STATUS.OK
  );
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { identifier, otp, purpose, portal } = req.body;
  const reqInfo = {
    location: readAuditLocation(req.headers),
    deviceInfo: {
      userAgent: req.headers['user-agent'] || 'Unknown',
      platform: req.headers['sec-ch-ua-platform'] || 'Unknown Platform',
      browser: req.headers['sec-ch-ua'] || 'Unknown Browser',
    },
    ipAddress: req.ip || req.connection.remoteAddress || '127.0.0.1',
  };

  const result = await authService.verifyOtp({
    identifier,
    otp,
    purpose,
    portal,
    reqInfo,
  });

  return ApiResponse.success(
    res,
    result.sessionConflict ? 'Active session conflict detected' : 'OTP verified successfully',
    result,
    HTTP_STATUS.OK
  );
});

export const verifyResetOtp = asyncHandler(async (req, res) => {
  const { identifier, otp, portal } = req.body;
  const result = await authService.verifyResetOtp({ identifier, otp, portal });

  return ApiResponse.success(res, 'OTP verified successfully', result, HTTP_STATUS.OK);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { resetToken, newPassword } = req.body;
  const result = await authService.resetPassword({ resetToken, newPassword });

  return ApiResponse.success(res, 'Password reset successfully', result, HTTP_STATUS.OK);
});

export const forceLogin = asyncHandler(async (req, res) => {
  const { conflictTicket } = req.body;
  const reqInfo = {
    location: readAuditLocation(req.headers),
    deviceInfo: {
      userAgent: req.headers['user-agent'] || 'Unknown',
      platform: req.headers['sec-ch-ua-platform'] || 'Unknown Platform',
      browser: req.headers['sec-ch-ua'] || 'Unknown Browser',
    },
    ipAddress: req.ip || req.connection.remoteAddress || '127.0.0.1',
  };

  const result = await authService.forceLogin({
    conflictTicket,
    reqInfo,
  });

  return ApiResponse.success(
    res,
    'Previous session revoked and new session initialized successfully',
    result,
    HTTP_STATUS.OK
  );
});

export const refreshToken = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  const result = await authService.refreshToken({ refreshToken, location: readAuditLocation(req.headers) });

  return ApiResponse.success(
    res,
    'Access token refreshed successfully',
    result,
    HTTP_STATUS.OK
  );
});

export const logout = asyncHandler(async (req, res) => {
  const result = await authService.logout({
    userId: req.user._id,
    sessionId: req.session.sessionId,
  });

  return ApiResponse.success(
    res,
    'Logged out successfully',
    result,
    HTTP_STATUS.OK
  );
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  const result = await authService.getCurrentUser({
    userId: req.user._id,
    sessionId: req.session.sessionId,
  });

  return ApiResponse.success(
    res,
    'User profile retrieved successfully',
    result,
    HTTP_STATUS.OK
  );
});

export const updateProfile = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const result = await authService.updateProfile(userId, req.body);
  return ApiResponse.success(
    res,
    result.message || 'Profile updated successfully',
    result,
    HTTP_STATUS.OK
  );
});

export default {
  signup,
  googleLogin,
  sendOtp,
  verifyOtp,
  verifySignupOtp,
  verifyResetOtp,
  resetPassword,
  forceLogin,
  refreshToken,
  logout,
  getCurrentUser,
  updateProfile,
};
