import { ORGANISATION_TYPES } from '../../../shared/dealerOrganisation.js';
import { z } from 'zod';
import mongoose from 'mongoose';

const isValidObjectId = (val) => mongoose.Types.ObjectId.isValid(val);

const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const pincodeRegex = /^\d{6}$/;
const aadhaarRegex = /^\d{12}$/;
const phoneRegex = /^[6-9]\d{9}$/;
const msmeRegex = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
const organisationTypes = ORGANISATION_TYPES;

const officeLocationSchema = z.object({
  latitude: z.preprocess(value => value === null || (typeof value === 'string' && !value.trim()) ? undefined : value, z.coerce.number().min(-90).max(90)),
  longitude: z.preprocess(value => value === null || (typeof value === 'string' && !value.trim()) ? undefined : value, z.coerce.number().min(-180).max(180)),
  formattedAddress: z.string().trim().max(500).optional(),
});

const kycDocumentSchema = z.object({
  type: z.enum(['gst', 'pan', 'aadhaar', 'msme'], {
    required_error: 'KYC document type is required',
    invalid_type_error: 'KYC document type must be gst, pan, aadhaar, or msme',
  }),
  url: z
    .string({ required_error: 'KYC document URL is required' })
    .trim()
    .min(1, { message: 'KYC document URL cannot be empty' }),
  publicId: z.string().trim().optional(),
});

export const createDealerProfileSchema = {
  body: z.object({
    companyName: z
      .string({ required_error: 'Company name is required' })
      .trim()
      .min(2, { message: 'Company name must be at least 2 characters' })
      .max(150, { message: 'Company name cannot exceed 150 characters' }),
    organisationType: z.enum(organisationTypes).optional(),
    gstin: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => !val || gstinRegex.test(val), {
        message: 'Please enter a valid 15-character GSTIN format',
      })
      .optional(),
    pan: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => !val || panRegex.test(val), {
        message: 'Please enter a valid 10-character PAN format',
      })
      .optional(),
    msmeNumber: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => !val || msmeRegex.test(val), { message: 'Please enter a valid Udyam registration number' })
      .optional(),
    whatsappNumber: z.string().trim().regex(phoneRegex, { message: 'Please enter a valid 10-digit WhatsApp number' }).optional(),
    aadhaarNumber: z
      .string()
      .trim()
      .refine((val) => !val || aadhaarRegex.test(val), {
        message: 'Please enter a valid 12-digit Aadhaar number',
      })
      .optional(),
    address: z
      .string()
      .trim()
      .max(255, { message: 'Address cannot exceed 255 characters' })
      .optional(),
    city: z
      .string()
      .trim()
      .max(100, { message: 'City cannot exceed 100 characters' })
      .optional(),
    state: z
      .string()
      .trim()
      .max(100, { message: 'State cannot exceed 100 characters' })
      .optional(),
    pincode: z
      .string()
      .trim()
      .refine((val) => !val || pincodeRegex.test(val), {
        message: 'Please enter a valid 6-digit pincode',
      })
      .optional(),
    officeLocation: officeLocationSchema.optional(),
    kycDocuments: z.array(kycDocumentSchema).optional().default([]),
  }),
};

export const updateDealerProfileSchema = {
  body: z.object({
    companyName: z
      .string()
      .trim()
      .min(2, { message: 'Company name must be at least 2 characters' })
      .max(150, { message: 'Company name cannot exceed 150 characters' })
      .optional(),
    organisationType: z.enum(organisationTypes).optional(),
    gstin: z
      .string()
      .nullable()
      .optional()
      .transform((val) => (typeof val === 'string' ? val.trim().toUpperCase() : val))
      .refine((val) => val === undefined || val === null || val === '' || gstinRegex.test(val), {
        message: 'Please enter a valid 15-character GSTIN format',
      }),
    pan: z
      .string()
      .nullable()
      .optional()
      .transform((val) => (typeof val === 'string' ? val.trim().toUpperCase() : val))
      .refine((val) => val === undefined || val === null || val === '' || panRegex.test(val), {
        message: 'Please enter a valid 10-character PAN format',
      }),
    msmeNumber: z
      .string()
      .nullable()
      .optional()
      .transform((val) => (typeof val === 'string' ? val.trim().toUpperCase() : val))
      .refine((val) => val === undefined || val === null || val === '' || msmeRegex.test(val), {
        message: 'Please enter a valid Udyam registration number',
      }),
    whatsappNumber: z
      .string()
      .nullable()
      .optional()
      .refine((val) => val === undefined || val === null || val === '' || phoneRegex.test(val), {
        message: 'Please enter a valid 10-digit WhatsApp number',
      }),
    aadhaarNumber: z
      .string()
      .nullable()
      .optional()
      .transform((val) => (typeof val === 'string' ? val.trim() : val))
      .refine((val) => val === undefined || val === null || val === '' || aadhaarRegex.test(val), {
        message: 'Please enter a valid 12-digit Aadhaar number',
      }),
    address: z
      .string()
      .trim()
      .max(255, { message: 'Address cannot exceed 255 characters' })
      .optional(),
    city: z
      .string()
      .trim()
      .max(100, { message: 'City cannot exceed 100 characters' })
      .optional(),
    state: z
      .string()
      .trim()
      .max(100, { message: 'State cannot exceed 100 characters' })
      .optional(),
    pincode: z
      .string()
      .trim()
      .refine((val) => !val || pincodeRegex.test(val), {
        message: 'Please enter a valid 6-digit pincode',
      })
      .optional(),
    officeLocation: officeLocationSchema.optional(),
    kycDocuments: z.array(kycDocumentSchema).optional(),
  }),
};

export const getDealerByIdSchema = {
  params: z.object({
    id: z
      .string()
      .refine(isValidObjectId, { message: 'Invalid dealer profile ID format. Must be a valid MongoDB ObjectId' }),
  }),
};

export const adminApproveKycSchema = {
  body: z.object({ dealerDiscountPercent: z.number().finite().min(0).max(100).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-7, 'Use at most two decimal places').optional() }).strict().default({}),
  params: z.object({
    id: z
      .string()
      .refine(isValidObjectId, { message: 'Invalid dealer profile ID format. Must be a valid MongoDB ObjectId' }),
  }),
};

export const adminRejectKycSchema = {
  params: z.object({
    id: z
      .string()
      .refine(isValidObjectId, { message: 'Invalid dealer profile ID format. Must be a valid MongoDB ObjectId' }),
  }),
  body: z.object({
    rejectionReason: z
      .string({ required_error: 'Rejection reason is required' })
      .trim()
      .min(1, { message: 'Rejection reason is required' })
      .max(500, { message: 'Rejection reason cannot exceed 500 characters' }),
  }),
};

export const adminRevokeDealerSchema = {
  params: z.object({
    id: z
      .string()
      .refine(isValidObjectId, { message: 'Invalid dealer profile ID format. Must be a valid MongoDB ObjectId' }),
  }),
  body: z
    .object({
      reason: z
        .string()
        .trim()
        .max(500, { message: 'Revocation reason cannot exceed 500 characters' })
        .optional(),
      rejectionReason: z
        .string()
        .trim()
        .max(500, { message: 'Revocation reason cannot exceed 500 characters' })
        .optional(),
    })
    .optional(),
};

const filterDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => { const date = new Date(value + 'T00:00:00Z'); return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value; }, 'Enter a valid date.');
export const getDealersQuerySchema = {
  query: z.object({
    page: z
      .string()
      .optional()
      .transform((val) => (val ? parseInt(val, 10) : 1))
      .refine((val) => !isNaN(val) && val >= 1, { message: 'Page must be a positive integer >= 1' }),
    limit: z
      .string()
      .optional()
      .transform((val) => (val ? parseInt(val, 10) : 20))
      .refine((val) => !isNaN(val) && val >= 1 && val <= 100, { message: 'Limit must be between 1 and 100' }),
    from: filterDate.optional(), to: filterDate.optional(),
    status: z.enum(['pending', 'approved', 'rejected']).optional(),
    city: z.string().trim().optional(),
    state: z.string().trim().optional(),
    search: z.string().trim().optional(),
    sortBy: z.enum(['createdAt', 'companyName', 'status']).optional().default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  }).refine(query => !query.from || !query.to || query.from <= query.to, { message: 'From date must be on or before To date.', path: ['to'] }),
};

// Customer applications accept business details only. Documents must be uploaded
// through the authenticated KYC endpoint; role and review fields are never input.
export const dealerApplicationSchema = { body: createDealerProfileSchema.body.omit({ kycDocuments: true }).extend({
  organisationType: z.enum(organisationTypes),
  gstin: z.string().trim().toUpperCase().regex(gstinRegex),
  pan: z.string().trim().toUpperCase().regex(panRegex),
  aadhaarNumber: z.string().trim().regex(aadhaarRegex),
  whatsappNumber: z.string().trim().regex(phoneRegex),
  address: z.string().trim().min(1).max(255), city: z.string().trim().min(1).max(100), state: z.string().trim().min(1).max(100),
  pincode: z.string().trim().regex(pincodeRegex), officeLocation: officeLocationSchema,
}).strict() };
