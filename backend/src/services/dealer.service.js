import { isDealerKycResubmitted } from '../../../shared/dealerKyc.js';
import { DEALER_DOCUMENT_TYPES, hasRequiredDealerDocuments } from '../../../shared/dealerDocuments.js';
import mongoose from 'mongoose';
import { dealerApplicationSchema } from '../validators/dealer.validator.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { storageService } from './storage/storage.service.js';
import { whatsAppService } from './whatsapp/whatsapp.service.js';
import { emailService } from './email/email.service.js';
import { pushService } from './push/push.service.js';
import { AppError } from '../utils/AppError.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

const prepareRevokedKycCorrection = profile => {
  if (profile.kycReviewAction !== 'revoked') return;
  if (isDealerKycResubmitted(profile)) throw new AppError('Your KYC is awaiting admin review. Wait for a decision before changing it.', 409, ERROR_CODES.CONFLICT);
  if (!profile.kycRevocationReason) profile.kycRevocationReason = profile.rejectionReason;
  profile.applicationState = 'draft';
};

const escapeRegex = (string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Create dealer profile for authenticated dealer user
 */
export const createDealerProfile = async (userId, profileData) => {
  // 1. Ensure user exists and is a dealer
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  if (user.role !== 'dealer') {
    throw new AppError(
      'Only users registered with dealer role can create a dealer profile',
      HTTP_STATUS.FORBIDDEN,
      ERROR_CODES.FORBIDDEN
    );
  }

  // 2. Prevent duplicate profile creation for same user
  const existingProfile = await DealerProfile.findOne({ userId });
  if (existingProfile) {
    throw new AppError(
      'Dealer profile already exists for this account',
      HTTP_STATUS.CONFLICT,
      ERROR_CODES.CONFLICT
    );
  }

  // 3. Ensure GSTIN uniqueness if provided
  if (profileData.gstin) {
    const gstinMatch = await DealerProfile.findOne({ gstin: profileData.gstin });
    if (gstinMatch) {
      throw new AppError(
        'GSTIN is already registered to another dealer profile',
        HTTP_STATUS.CONFLICT,
        ERROR_CODES.CONFLICT
      );
    }
  }

  // 4. Ensure PAN uniqueness if provided
  if (profileData.pan) {
    const panMatch = await DealerProfile.findOne({ pan: profileData.pan });
    if (panMatch) {
      throw new AppError(
        'PAN is already registered to another dealer profile',
        HTTP_STATUS.CONFLICT,
        ERROR_CODES.CONFLICT
      );
    }
  }

  // 5. Create dealer profile with initial status 'pending'
  const profile = await DealerProfile.create({
    ...profileData,
    userId,
    status: 'pending',
  });

  // 6. Keep User.dealerProfileId synchronized
  user.dealerProfileId = profile._id;
  await user.save();

  return await profile.populate('userId', 'fullName email phone role accountStatus isPhoneVerified isEmailVerified');
};

/**
 * Get dealer profile for authenticated user
 */
export const getDealerProfileByUserId = async (userId) => {
  const profile = await DealerProfile.findOne({ userId }).populate(
    'userId',
    'fullName email phone role accountStatus isPhoneVerified isEmailVerified'
  );

  if (!profile) {
    throw new AppError(
      'Dealer profile not found for this account. Please create a profile first.',
      HTTP_STATUS.NOT_FOUND,
      ERROR_CODES.NOT_FOUND
    );
  }

  return profile;
};

/**
 * Update dealer profile for authenticated user
 */
export const updateDealerProfileByUserId = async (userId, updateData) => {
  const profile = await DealerProfile.findOne({ userId });
  if (!profile) {
    throw new AppError(
      'Dealer profile not found for this account',
      HTTP_STATUS.NOT_FOUND,
      ERROR_CODES.NOT_FOUND
    );
  }

  prepareRevokedKycCorrection(profile);

  if (profile.status === 'approved' && updateData.organisationType !== undefined && updateData.organisationType !== profile.organisationType && [profile.organisationType, updateData.organisationType].includes('Installer')) {
    throw new AppError('Ask an admin to change your Installer organisation type.', 403, ERROR_CODES.FORBIDDEN);
  }

  // Check GSTIN uniqueness if provided, non-empty, and changed
  if (
    updateData.gstin !== undefined &&
    updateData.gstin !== null &&
    updateData.gstin !== '' &&
    updateData.gstin !== profile.gstin
  ) {
    const gstinMatch = await DealerProfile.findOne({
      gstin: updateData.gstin,
      _id: { $ne: profile._id },
    });
    if (gstinMatch) {
      throw new AppError(
        'GSTIN is already registered to another dealer profile',
        HTTP_STATUS.CONFLICT,
        ERROR_CODES.CONFLICT
      );
    }
  }

  // Check PAN uniqueness if provided, non-empty, and changed
  if (
    updateData.pan !== undefined &&
    updateData.pan !== null &&
    updateData.pan !== '' &&
    updateData.pan !== profile.pan
  ) {
    const panMatch = await DealerProfile.findOne({
      pan: updateData.pan,
      _id: { $ne: profile._id },
    });
    if (panMatch) {
      throw new AppError(
        'PAN is already registered to another dealer profile',
        HTTP_STATUS.CONFLICT,
        ERROR_CODES.CONFLICT
      );
    }
  }

  // Detect critical KYC changes (registration numbers or supporting documents).
  const currentGstin = profile.gstin || '';
  const newGstin = updateData.gstin !== undefined ? updateData.gstin || '' : undefined;
  const isGstinChanged = newGstin !== undefined && newGstin !== currentGstin;

  const currentPan = profile.pan || '';
  const newPan = updateData.pan !== undefined ? updateData.pan || '' : undefined;
  const isPanChanged = newPan !== undefined && newPan !== currentPan;

  const currentMsmeNumber = profile.msmeNumber || '';
  const newMsmeNumber = updateData.msmeNumber !== undefined ? updateData.msmeNumber || '' : undefined;
  const isMsmeNumberChanged = newMsmeNumber !== undefined && newMsmeNumber !== currentMsmeNumber;

  const isKycDocsChanged = updateData.kycDocuments !== undefined;

  const isUpdatingCriticalKyc = isGstinChanged || isPanChanged || isMsmeNumberChanged || isKycDocsChanged;

  // Status transition logic:
  // 1. If currently rejected, any resubmission resets status to 'pending' and clears rejectionReason.
  // 2. If currently approved and critical KYC info changes/clears, reset status to 'pending' and clear rejectionReason.
  if (profile.status === 'rejected') {
    profile.status = 'pending';
    profile.rejectionReason = undefined;
  } else if (profile.status === 'approved' && isUpdatingCriticalKyc) {
    profile.status = 'pending';
    profile.rejectionReason = undefined;
  }

  // Apply update fields
  Object.keys(updateData).filter(key => key !== 'dealerDiscountPercent').forEach((key) => {
    if (updateData[key] !== undefined) {
      profile[key] = updateData[key];
    }
  });

  await profile.save();

  return await profile.populate('userId', 'fullName email phone role accountStatus isPhoneVerified isEmailVerified');
};

/**
 * List all dealer profiles (Admin only)
 */
export const listDealers = async (query = {}) => {
  const {
    page = 1,
    limit = 20,
    status,
    city,
    state,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = query;

  const filter = { applicationState: { $ne: 'draft' } };
  if (query.from || query.to) {
    const range = {};
    if (query.from) range.$gte = new Date(`${query.from}T00:00:00+05:30`);
    if (query.to) range.$lt = new Date(new Date(`${query.to}T00:00:00+05:30`).getTime() + 86400000);
    filter.$and = [{ $or: [{ applicationSubmittedAt: range }, { applicationSubmittedAt: null, createdAt: range }] }];
  }
  if (query.scope === 'verification') filter.status = status === 'rejected' ? 'rejected' : status === 'pending' ? 'pending' : { $in: ['pending', 'rejected'] };
  else if (status) filter.status = status;

  if (city) {
    filter.city = new RegExp(escapeRegex(city), 'i');
  }

  if (state) {
    filter.state = new RegExp(escapeRegex(state), 'i');
  }

  if (search) {
    const safeSearch = escapeRegex(search);
    const matchingUsers = await User.find({
      $or: [
        { fullName: new RegExp(safeSearch, 'i') },
        { name: new RegExp(safeSearch, 'i') },
        { email: new RegExp(safeSearch, 'i') },
        { phone: new RegExp(safeSearch, 'i') },
      ],
    }).select('_id').lean();

    const searchOr = [
      { companyName: new RegExp(safeSearch, 'i') },
      { gstin: new RegExp(safeSearch, 'i') },
      { pan: new RegExp(safeSearch, 'i') },
      { msmeNumber: new RegExp(safeSearch, 'i') },
      { whatsappNumber: new RegExp(safeSearch, 'i') },
      { organisationType: new RegExp(safeSearch, 'i') },
    ];

    if (matchingUsers.length > 0) {
      searchOr.push({ userId: { $in: matchingUsers.map((u) => u._id) } });
    }

    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
      delete filter.$or;
    } else {
      filter.$or = searchOr;
    }
  }

  const skip = (page - 1) * limit;

  const totalItems = await DealerProfile.countDocuments(filter);
  const dealers = await DealerProfile.find(filter)
    .select(query.includePrivatePricing ? '+dealerDiscountPercent' : '')
    .populate('userId', 'fullName email phone role accountStatus isPhoneVerified isEmailVerified')
    .populate('kycReviewedBy', 'fullName email role isEmployee')
    .populate('kycVerifiedBy', 'fullName email role isEmployee')
    .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return {
    dealers,
    pagination: {
      total: totalItems,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1,
      currentPage: page,
      page,
      limit,
    },
  };
};

/**
 * Get single dealer profile by ID (Admin only)
 */
export const getDealerById = async (dealerId, includePrivatePricing = false) => {
  const profile = await DealerProfile.findById(dealerId)
    .select(includePrivatePricing ? '+dealerDiscountPercent' : '')
    .populate('userId', 'fullName email phone role accountStatus isPhoneVerified isEmailVerified')
    .populate('kycReviewedBy', 'fullName email role isEmployee')
    .populate('kycVerifiedBy', 'fullName email role isEmployee');

  if (!profile) {
    throw new AppError('Dealer profile not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  return profile;
};

/**
 * Approve dealer KYC (Admin only)
 */
export const approveDealerKyc = async (dealerId, adminId = null, dealerDiscountPercent) => {
  let profile;
  await mongoose.connection.transaction(async session => {
    profile = await DealerProfile.findById(dealerId).select('+aadhaarNumber').session(session);
    if (!profile) throw new AppError('Dealer profile not found', 404, ERROR_CODES.NOT_FOUND);
    if (profile.status === 'approved') throw new AppError('This dealer is already approved.', 409, ERROR_CODES.CONFLICT);
    const user = await User.findById(profile.userId).session(session);
    if (!user || !['customer', 'dealer'].includes(user.role)) throw new AppError('Dealer account not found.', 404, ERROR_CODES.NOT_FOUND);
    if (user.accountStatus === 'blocked' || user.status === 'blocked') throw new AppError('Unblock this account before approving its application.', 409, ERROR_CODES.CONFLICT);
    const reverifyRevoked = Boolean(adminId) && profile.kycReviewAction === 'revoked' && user.role === 'dealer';
    if (profile.applicationSource === 'customer') {
      if (!reverifyRevoked && (profile.applicationState !== 'submitted' || profile.status !== 'pending')) throw new AppError('This application has not been submitted for review.', 409, ERROR_CODES.CONFLICT);
      const data = profile.toObject(); delete data.kycDocuments;
      const fields = Object.keys(dealerApplicationSchema.body.shape);
      dealerApplicationSchema.body.parse(Object.fromEntries(fields.map(key => [key, data[key]])));

    }
    if (!reverifyRevoked && !hasRequiredDealerDocuments(profile.kycDocuments)) throw new AppError('GST certificate, Aadhaar front photo and Aadhaar back photo are required before approval.', 400, ERROR_CODES.VALIDATION_ERROR);
    profile.status = 'approved'; profile.rejectionReason = undefined; profile.kycRevocationReason = undefined;
    if (dealerDiscountPercent !== undefined) profile.dealerDiscountPercent = dealerDiscountPercent;
    if (adminId) {
      profile.kycReviewedBy = adminId; profile.kycReviewedAt = new Date(); profile.kycReviewAction = 'approved';
      profile.kycVerifiedBy = adminId; profile.kycVerifiedAt = profile.kycReviewedAt;
    }
    await profile.save({ session });
    user.role = 'dealer'; user.dealerProfileId = profile._id; user.accountStatus = 'active'; user.status = 'active';
    await user.save({ session });
    await Session.updateMany({ userId: user._id, isActive: true }, { $set: { userType: 'dealer' } }, { session });
  });
  profile.$session(null);
  // Aadhaar is needed to validate an application, but never returned by review APIs.
  profile.set('aadhaarNumber', undefined);
  const updatedProfile = await profile.populate([
    { path: 'userId', select: 'fullName email phone role accountStatus isPhoneVerified isEmailVerified' },
    { path: 'kycReviewedBy', select: 'fullName email role isEmployee' },
    { path: 'kycVerifiedBy', select: 'fullName email role isEmployee' },
  ]);

  // Dispatch only after the approval transaction commits. One failed channel
  // must not prevent the others or roll back the approved account.
  const dealerUser = updatedProfile.userId;
  await Promise.all([
    ['WhatsApp', () => whatsAppService.sendDealerKycApprovedNotification(updatedProfile)],
    ...(dealerUser?.email ? [['Email', () => emailService.sendDealerApprovedEmail({ email: dealerUser.email, companyName: updatedProfile.companyName })]] : []),
    ...(dealerUser?._id ? [['Push', () => pushService.sendToUser(dealerUser._id, {
      title: 'Welcome aboard! Dealer account approved',
      body: 'Your dealer account is verified. Sign in to access dealer pricing and start placing enquiries.',
      data: { type: 'dealer_approved', link: '/account/profile' },
    })]] : []),
  ].map(async ([channel, send]) => {
    try {
      const result = await send();
      if (result?.success === false) console.error(`[DealerService] ${channel} approval notification was not delivered.`);
    } catch (error) { console.error(`[DealerService] ${channel} approval notification failed:`, error.message); }
  }));

  return updatedProfile;
};

/**
 * Reject dealer KYC (Admin only)
 */
export const rejectDealerKyc = async (dealerId, rejectionReason, adminId = null) => {
  const profile = await DealerProfile.findById(dealerId);

  if (!profile) {
    throw new AppError('Dealer profile not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  if (profile.status === 'approved' || profile.applicationState === 'draft') throw new AppError('This application is no longer awaiting a review decision.', 409, ERROR_CODES.CONFLICT);

  profile.status = 'rejected';
  profile.rejectionReason = rejectionReason && rejectionReason.trim() ? rejectionReason.trim() : undefined;
  if (adminId) {
    profile.kycReviewedBy = adminId;
    profile.kycReviewedAt = new Date();
    profile.kycReviewAction = 'rejected';
  }
  await profile.save();

  const updatedProfile = await profile.populate([
    { path: 'userId', select: 'fullName email phone role accountStatus isPhoneVerified isEmailVerified' },
    { path: 'kycReviewedBy', select: 'fullName email role isEmployee' },
    { path: 'kycVerifiedBy', select: 'fullName email role isEmployee' },
  ]);

  // Attempt WhatsApp notification (Isolated operation; does not throw if fails)
  try {
    await whatsAppService.sendDealerKycRejectedNotification(updatedProfile, profile.rejectionReason);
  } catch (err) {
    console.error('[DealerService] WhatsApp KYC rejected notification failed silently:', err.message);
  }

  // Attempt email notification (Isolated operation; does not throw if fails)
  const dealerUser = updatedProfile.userId;
  if (dealerUser?.email) {
    try {
      await emailService.sendDealerKycRejectedEmail({
        email: dealerUser.email,
        companyName: updatedProfile.companyName,
        rejectionReason: updatedProfile.rejectionReason,
      });
    } catch (err) {
      console.error('[DealerService] Email KYC rejected notification failed silently:', err.message);
    }
  }

  // Attempt push notification (Isolated operation; does not throw if fails)
  if (dealerUser?._id) {
    try {
      await pushService.sendToUser(dealerUser._id, {
        title: 'Vinexus KYC Rejected',
        body: updatedProfile.rejectionReason
          ? `Your dealer KYC was rejected: ${updatedProfile.rejectionReason}`
          : 'Your dealer KYC was rejected. Tap to resubmit your documents.',
        data: { type: 'kyc_rejected', link: '/dealer/kyc' },
      });
    } catch (err) {
      console.error('[DealerService] Push KYC rejected notification failed silently:', err.message);
    }
  }

  return updatedProfile;
};


/**
 * Revoke approved dealer status (Admin only)
 * Reverts dealer status to 'rejected' / non-approved so pricing falls back to standardPrice.
 * Preserves User.accountStatus = 'active' and keeps DealerPricing records intact.
 */
export const revokeDealerStatus = async (dealerId, reason, adminId = null) => {
  const profile = await DealerProfile.findById(dealerId);

  if (!profile) {
    throw new AppError('Dealer profile not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  if (profile.status !== 'approved') throw new AppError('Only an approved dealer can have KYC access revoked.', 409, ERROR_CODES.CONFLICT);
  profile.status = 'rejected';
  profile.kycReviewAction = 'revoked';
  profile.kycReviewedAt = new Date();
  profile.rejectionReason = reason && reason.trim() ? reason.trim() : 'Dealer status revoked by admin';
  profile.kycRevocationReason = profile.rejectionReason;
  if (adminId) {
    profile.kycReviewedBy = adminId;
    profile.kycReviewedAt = new Date();
    profile.kycReviewAction = 'revoked';
  }
  await profile.save();

  // Invalidate all active sessions for this dealer account so they are immediately logged out
  await Session.updateMany(
    { userId: profile.userId, isActive: true },
    { isActive: false, revokedAt: new Date() }
  );

  return await profile.populate([
    { path: 'userId', select: 'fullName email phone role accountStatus isPhoneVerified isEmailVerified' },
    { path: 'kycReviewedBy', select: 'fullName email role isEmployee' },
    { path: 'kycVerifiedBy', select: 'fullName email role isEmployee' },
  ]);
};

/**
 * Upload or replace a KYC document for authenticated dealer
 */
export const uploadKycDocument = async (userId, { type, file }) => {
  const allowedTypes = DEALER_DOCUMENT_TYPES;
  if (!allowedTypes.includes(type)) {
    throw new AppError(
      `Invalid KYC document type '${type}'. Allowed types: ${allowedTypes.join(', ')}`,
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const profile = await DealerProfile.findOne({ userId });
  if (!profile) {
    throw new AppError('Dealer profile not found for this account. Please create a dealer profile first.', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  prepareRevokedKycCorrection(profile);

  const existingDocIndex = (profile.kycDocuments || []).findIndex((doc) => doc.type === type);
  let oldPublicId = null;
  if (existingDocIndex >= 0) {
    oldPublicId = profile.kycDocuments[existingDocIndex].publicId;
  }

  const folder = `vinexus/kyc/${profile._id}`;
  const uploaded = await storageService.uploadFile({
    buffer: file.buffer,
    originalname: file.originalname,
    mimetype: file.mimetype,
    folder,
    category: 'kyc',
  });

  const docData = {
    type,
    url: uploaded.url,
    publicId: uploaded.publicId,
    uploadedAt: new Date(),
  };

  if (existingDocIndex >= 0) {
    profile.kycDocuments[existingDocIndex] = docData;
  } else {
    if (!Array.isArray(profile.kycDocuments)) {
      profile.kycDocuments = [];
    }
    profile.kycDocuments.push(docData);
  }

  if (profile.status === 'rejected' || profile.status === 'approved') {
    profile.status = 'pending';
    profile.rejectionReason = undefined;
  }

  try {
    await profile.save();
  } catch (error) {
    if (uploaded.publicId) await storageService.deleteFile(uploaded.publicId).catch(() => {});
    throw error;
  }
  // Retain the old file until its replacement is durably saved.
  if (oldPublicId && oldPublicId !== uploaded.publicId) await storageService.deleteFile(oldPublicId).catch(() => {});
  return await profile.populate('userId', 'fullName email phone role accountStatus isPhoneVerified isEmailVerified');
};

/**
 * Delete a KYC document from profile and storage for authenticated dealer
 */
export const deleteKycDocument = async (userId, type) => {
  const profile = await DealerProfile.findOne({ userId });
  if (!profile) {
    throw new AppError('Dealer profile not found for this account', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  prepareRevokedKycCorrection(profile);

  const existingDocIndex = (profile.kycDocuments || []).findIndex((doc) => doc.type === type);
  if (existingDocIndex === -1) {
    throw new AppError(`KYC document of type '${type}' not found on dealer profile`, HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  const docToDelete = profile.kycDocuments[existingDocIndex];
  profile.kycDocuments.splice(existingDocIndex, 1);

  if (profile.status === 'approved' || profile.status === 'rejected') {
    profile.status = 'pending';
    profile.rejectionReason = undefined;
  }

  await profile.save();
  if (docToDelete.publicId) await storageService.deleteFile(docToDelete.publicId).catch(() => {});
  return await profile.populate('userId', 'fullName email phone role accountStatus isPhoneVerified isEmailVerified');
};

// Resubmission keeps the same dealer account and requires a fresh admin decision.
export const resubmitDealerKyc = async userId => {
  let profile;
  await mongoose.connection.transaction(async session => {
    const user = await User.findOne({ _id: userId, role: 'dealer', accountStatus: { $ne: 'blocked' }, status: { $ne: 'blocked' } }).session(session);
    if (!user) throw new AppError('An active dealer account is required.', 403, ERROR_CODES.FORBIDDEN);
    profile = await DealerProfile.findOne({ userId }).session(session);
    if (!profile) throw new AppError('Dealer profile not found.', 404, ERROR_CODES.NOT_FOUND);
    if (profile.status === 'approved' || !(profile.status === 'rejected' || ['revoked', 'rejected'].includes(profile.kycReviewAction))) throw new AppError('This KYC application is not awaiting resubmission.', 409, ERROR_CODES.CONFLICT);
    if (isDealerKycResubmitted(profile)) throw new AppError('Your KYC has already been submitted and is awaiting admin review.', 409, ERROR_CODES.CONFLICT);
    if (!hasRequiredDealerDocuments(profile.kycDocuments)) throw new AppError('Upload your GST certificate, Aadhaar front photo and Aadhaar back photo before submitting.', 400, ERROR_CODES.VALIDATION_ERROR);
    if (profile.kycReviewAction === 'revoked' && !profile.kycRevocationReason) profile.kycRevocationReason = profile.rejectionReason;
    profile.status = 'pending';
    profile.applicationState = 'submitted';
    profile.applicationSubmittedAt = new Date();
    await profile.save({ session });
  });
  profile.$session(null);
  return profile;
};
