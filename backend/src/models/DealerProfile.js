import { ORGANISATION_TYPES } from '../../../shared/dealerOrganisation.js';
import '../audit/audit.js';
import mongoose from 'mongoose';

const kycDocumentSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['gst', 'pan', 'aadhaar', 'msme'],
      required: [true, 'KYC document type is required'],
    },
    url: {
      type: String,
      required: [true, 'KYC document URL is required'],
      trim: true,
    },
    publicId: {
      type: String,
      trim: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const dealerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      unique: true,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: [150, 'Company name cannot exceed 150 characters'],
    },
    organisationType: {
      type: String,
      enum: ORGANISATION_TYPES,
      trim: true,
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      match: [
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
        'Please enter a valid GSTIN format',
      ],
    },
    pan: {
      type: String,
      trim: true,
      uppercase: true,
      match: [/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Please enter a valid PAN format'],
    },
    msmeNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [30, 'MSME number cannot exceed 30 characters'],
    },
    whatsappNumber: {
      type: String,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Please enter a valid 10-digit WhatsApp number'],
    },
    aadhaarNumber: {
      type: String,
      trim: true,
      match: [/^\d{12}$/, 'Please enter a valid 12-digit Aadhaar number'],
      select: false,
    },
    address: {
      type: String,
      trim: true,
      maxlength: [255, 'Address cannot exceed 255 characters'],
    },
    city: {
      type: String,
      trim: true,
      maxlength: [100, 'City cannot exceed 100 characters'],
    },
    state: {
      type: String,
      trim: true,
      maxlength: [100, 'State cannot exceed 100 characters'],
    },
    pincode: {
      type: String,
      trim: true,
      match: [/^\d{6}$/, 'Please enter a valid 6-digit pincode'],
    },
    officeLocation: {
      latitude: { type: Number, min: -90, max: 90 },
      longitude: { type: Number, min: -180, max: 180 },
      formattedAddress: { type: String, trim: true, maxlength: 500 },
    },
    kycDocuments: [kycDocumentSchema],
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      required: [true, 'KYC status is required'],
    },
    dealerDiscountPercent: { type: Number, min: 0, max: 100, select: false },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
    },
    applicationSource: { type: String, enum: ['registration', 'customer', 'admin'], default: 'registration' },
    applicationSubmittedAt: { type: Date, index: true },
    applicationState: { type: String, enum: ['draft', 'submitted'], default: 'submitted' },
    kycVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    kycVerifiedAt: { type: Date, default: null },
    kycReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    kycReviewedAt: {
      type: Date,
      default: null,
    },
    kycReviewAction: {
      type: String,
      enum: ['approved', 'rejected', 'revoked'],
      default: null,
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  }
);

// Index on status for administrative querying/filtering of dealer profiles
dealerProfileSchema.index({ status: 1 });

export const DealerProfile = mongoose.model('DealerProfile', dealerProfileSchema);
export default DealerProfile;
