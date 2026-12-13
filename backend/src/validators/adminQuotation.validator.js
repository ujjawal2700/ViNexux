import { z } from 'zod';
import { QUOTE_STATES } from '../../../shared/cctvQuote.js';
import { ADMIN_QUOTATION_STATUSES } from '../../../shared/adminQuotation.js';
const id = z.string().regex(/^[a-f\d]{24}$/i);
const amount = z.number().finite().min(0).max(10000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < .00001, 'Use at most two decimal places.');
export const adminQuotationIdSchema = { params: z.object({ id }) };
const quotationLines = z.array(z.object({ name: z.string().trim().min(1).max(250), quantity: z.number().int().min(1).max(1000), unitPrice: amount, productId: id.optional(), variantId: id.nullable().optional(), sku: z.string().trim().max(50).optional(), modelNumber: z.string().trim().max(100).optional() }).strict().refine(line => !line.variantId || !!line.productId, 'Choose a product for the selected variant.')).min(1).max(100);
const manualFields = {
  title: z.string().trim().min(2).max(150), lines: quotationLines,
  gstRate: z.number().finite().min(0).max(28), state: z.enum(QUOTE_STATES).optional(),
  address: z.string().trim().max(500).default(''), notes: z.string().trim().max(3000).default(''),
  terms: z.string().trim().min(1).max(3000), validityDays: z.number().int().min(1).max(90),
};
export const adminCreateQuotationSchema = { body: z.object({ ...manualFields, userId: id.nullable().optional(), requestId: z.string().uuid() }).strict() };
export const adminEditQuotationSchema = { body: z.object({ ...manualFields, userId: id.nullable().optional(), expectedVersion: z.number().int().min(0), response: z.string().trim().max(3000).default('Quotation details updated.') }).strict() };
export const quoteVersionSchema = { ...adminQuotationIdSchema, body: z.object({ expectedVersion: z.number().int().min(0) }).strict() };
export const quoteAccountsSchema = { query: z.object({ search: z.string().trim().max(100).default(''), id: id.optional() }) };

export const adminQuotationListSchema = { query: z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), status: z.enum(ADMIN_QUOTATION_STATUSES).optional(), userId: id.optional(), search: z.string().trim().max(100).default('') }) };
export const adminQuotationStatusSchema = { ...adminQuotationIdSchema, body: z.object({ expectedVersion: z.number().int().min(0), status: z.enum(['open', 'closed']) }).strict() };

export const quoteProductSearchSchema = { query: z.object({ search: z.string().trim().min(2).max(100), page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(50).default(20), userId: id.optional() }) };
