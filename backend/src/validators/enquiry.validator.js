import { z } from 'zod';
import mongoose from 'mongoose';
import { SHIPPING_METHODS, PAYMENT_METHODS } from '../../../shared/checkoutOptions.js';
import { ENQUIRY_STATUSES } from '../../../shared/enquiryStatuses.js';

const isValidObjectId = (val) => mongoose.Types.ObjectId.isValid(val);

export const createEnquirySchema = {
  body: z.object({
    shippingMethod: z.enum(Object.keys(SHIPPING_METHODS)).optional(),
    paymentMethod: z.enum(Object.keys(PAYMENT_METHODS)).optional(),
    paymentReference: z.string().trim().max(150).optional(),
    message: z
      .string()
      .trim()
      .max(1000, { message: 'Message cannot exceed 1000 characters' })
      .optional(),
    customerNote: z
      .string()
      .trim()
      .max(1000, { message: 'Customer note cannot exceed 1000 characters' })
      .optional(),
    // References a saved address in the submitting user's address book
    // (see address.service.js); the server looks it up and snapshots it
    // into Enquiry.deliveryAddress. Required - an enquiry must always carry
    // a real delivery address for the admin side to act on.
    addressId: z
      .string({ required_error: 'Please select or add a delivery address before submitting an enquiry' })
      .refine(isValidObjectId, { message: 'Invalid address ID format' }),
    contactName: z.string({ required_error: 'Please enter your full name' }).trim().min(2, 'Please enter at least 2 characters for your full name').max(100, 'Full name cannot exceed 100 characters'),
    contactEmail: z.string({ required_error: 'Please enter your email' }).trim().email('Please enter a valid email address').max(254),
    contactPhone: z.string({ required_error: 'Please enter your phone number' }).trim().regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number'),
    deliveryAddress: z.object({
      line1: z.string().trim().min(1, 'Please enter the delivery address').max(255, 'Delivery address cannot exceed 255 characters'),
      line2: z.string().trim().max(255).optional().default(''),
      city: z.string().trim().min(1, 'Please enter the delivery city').max(100),
      state: z.string().trim().min(1, 'Please enter the delivery state').max(100),
      pincode: z.string().trim().regex(/^\d{6}$/, 'Please enter a valid 6-digit pincode'),
    }),
    selectedProductIds: z.array(z.string().regex(/^[a-f\d]{24}(?::[a-f\d]{24})?$/i)).min(1),
    // The number admin should reach the submitter on via WhatsApp (wa.me
    // deep link - see admin enquiry pages). May differ from their account
    // phone, so it's collected explicitly rather than assumed.
    whatsappNumber: z
      .string({ required_error: 'Please enter a WhatsApp number' })
      .trim()
      .regex(/^[6-9]\d{9}$/, { message: 'Please enter a valid 10-digit Indian mobile number' }),
  }),
};

export const getEnquiryByIdSchema = {
  params: z.object({
    id: z
      .string({ required_error: 'Enquiry ID parameter is required' })
      .refine(isValidObjectId, { message: 'Invalid enquiry ID format. Must be a valid MongoDB ObjectId' }),
  }),
};

export const adminUpdateEnquiryStatusSchema = {
  params: z.object({
    id: z
      .string({ required_error: 'Enquiry ID parameter is required' })
      .refine(isValidObjectId, { message: 'Invalid enquiry ID format. Must be a valid MongoDB ObjectId' }),
  }),
  body: z.object({
    status: z
      .enum(ENQUIRY_STATUSES, {
        invalid_type_error: 'Status must be one of: new, in-progress, completed, closed, spam',
      })
      .optional(),
    note: z
      .string()
      .trim()
      .min(1, { message: 'Note text cannot be empty' })
      .max(1000, { message: 'Note text cannot exceed 1000 characters' })
      .optional(),
    adminNote: z
      .string()
      .trim()
      .min(1, { message: 'Admin note text cannot be empty' })
      .max(1000, { message: 'Admin note text cannot exceed 1000 characters' })
      .optional(),
    customerReply: z
      .string()
      .trim()
      .min(1, { message: 'Customer reply cannot be empty' })
      .max(1000, { message: 'Customer reply cannot exceed 1000 characters' })
      .optional(),
    assignedTo: z
      .string()
      .refine(isValidObjectId, { message: 'Invalid assignedTo admin ID format' })
      .optional(),
  }),
};

export const getEnquiriesQuerySchema = {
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
    status: z.enum(ENQUIRY_STATUSES).optional(),
    userType: z.enum(['customer', 'dealer', 'installer']).optional(),
    userId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid user ID format').optional(),
    source: z.enum(['storefront', 'whatsapp']).optional(),
    recordKind: z.enum(['order','availability']).optional(),
    search: z.string().trim().optional(),
    sortBy: z.enum(['createdAt', 'status', 'enquiryNumber']).optional().default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  }),
};


export const availabilityEnquirySchema = { body: z.object({
  productId: z.string().refine(isValidObjectId, 'Invalid product ID'),
  variantId: z.string().refine(isValidObjectId, 'Invalid variant ID').optional(),
  message: z.string().trim().min(1, 'Please enter a description').max(1000, 'Description cannot exceed 1000 characters'),
}).strict() };
export const customerEnquiryMessageSchema = { ...getEnquiryByIdSchema, body: z.object({ message: z.string().trim().min(1, 'Please enter a message').max(1000) }).strict() };
export const readEnquiryRepliesSchema = { ...getEnquiryByIdSchema, body: z.object({ replyCount: z.number().int().min(0) }).strict() };

export const whatsappOrderSchema = { body: createEnquirySchema.body.extend({ requestId: z.string().uuid() }).strict() };
