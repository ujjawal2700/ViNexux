import { INDIA_GST_STATE_CODES } from '../../../shared/indiaGstStates.js';
import { z } from 'zod';
import { todayInIndia } from '../../../shared/posDates.js';

const text = (max = 200) => z.string().trim().max(max).default('');
const phone = z.string().trim().regex(/^\+?[\d\s()-]{10,20}$/, 'Enter a valid phone number with country code.');
const amount = z.number().finite().min(0).max(100000000).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001, 'Use at most two decimal places.');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Enter a valid calendar date.');
export const customerSchema = z.object({
  name: z.string().trim().min(2).max(100), phone, whatsappNumber: phone,
  email: z.union([z.string().trim().email().max(150), z.literal('')]).default(''),
  address: z.string().trim().min(3).max(500), city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100), stateCode: z.string().regex(/^\d{2}$/),
  pincode: z.string().trim().regex(/^$|^\d{6}$/).default(''), gstin: z.union([z.string().trim().toUpperCase().regex(/^\d{2}[A-Z0-9]{13}$/), z.literal('')]).default(''),
}).refine(value => INDIA_GST_STATE_CODES[value.state] === value.stateCode, { message: 'Choose a state from the list with its matching GST code.', path: ['state'] });
const deliverySchema = z.object(Object.fromEntries([
  'deliveryNote', 'paymentTerms', 'reference', 'otherReferences', 'dispatchDoc', 'deliveryNoteDate',
  'dispatchedThrough', 'destination', 'vesselFlight', 'receiptPlace', 'loadingPort', 'dischargePort', 'terms',
].map(key => [key, text(key === 'terms' ? 500 : 100)])));
export const paymentSchema = z.object({ method: z.enum(['cash', 'upi', 'bank']), amount: amount.refine(n => n > 0), reference: text(), requestId: z.string().uuid() });
export const billDiscountSchema = z.object({ type: z.enum(['amount', 'percent']).default('amount'), value: amount.default(0) }).refine(discount => discount.type !== 'percent' || discount.value <= 100, { message: 'Discount cannot exceed 100%.', path: ['value'] });
export const additionalChargesSchema = z.array(z.object({ label: z.string().trim().min(1).max(100), amount })).max(20);
export const freightSchema = z.object({ taxMode: z.enum(['exclusive', 'inclusive']).optional(), amount: amount.default(0), gstRate: z.number().finite().min(0).max(100).nullable().default(null) }).superRefine((freight, ctx) => {
  if (freight.amount > 0 && freight.gstRate === null) ctx.addIssue({ code: 'custom', path: ['gstRate'], message: 'Enter the GST rate for freight charges.' });
});
const salePaymentSchema = paymentSchema.extend({ method: z.enum(['pending', 'cash', 'upi', 'bank']), amount }).superRefine((payment, ctx) => {
  if (payment.method === 'pending' && payment.amount !== 0) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Pending payment must have zero received.' });
});
export const invoiceNumberSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9/-]{0,63}$/, 'Use 1 to 64 letters, numbers, slashes or hyphens for the invoice number.');
export const posSaleSchema = z.object({
  invoiceDate: date.default(todayInIndia),
  invoiceNumber: invoiceNumberSchema.optional(),
  documentType: z.enum(['invoice', 'delivery-note']).default('invoice'),
  dueDate: date.optional(),
  deliveryNoteDate: date.optional(),
  dispatchDetails: z.object({ date: date }).optional(),
  billType: z.enum(['b2b', 'b2c']).default('b2c'),
  sourceEnquiryId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  requestId: z.string().uuid(), customer: customerSchema, shipping: customerSchema.optional(),
  delivery: deliverySchema.default({}), notes: text(1000),
  additionalCharges: additionalChargesSchema.default([]), billDiscount: billDiscountSchema.default({}), showBillDiscountOnInvoice: z.boolean().default(false),
  freight: freightSchema.default({}),
  items: z.array(z.object({ productId: z.string().regex(/^[a-f\d]{24}$/i), variantId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(), quantity: z.number().int().min(1).max(10000),
    unitPrice: amount, discountPercent: z.number().finite().min(0).max(100).default(0),
    gstRate: z.number().finite().min(0).max(100), hsn: z.string().trim().regex(/^\d{4,8}$/, 'Enter a 4 to 8 digit HSN/SAC.'),
    unit: z.string().trim().min(1).max(10).default('NOS'), serialNumbers: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
  })).min(1).max(100),
  taxMode: z.enum(['inclusive', 'exclusive']).default('inclusive'), roundOff: z.boolean().default(true),
  payments: z.array(salePaymentSchema).min(1).max(20),
}).superRefine((sale, ctx) => {
  if (sale.payments.length > 1 && sale.payments.some(payment => payment.method === 'pending')) ctx.addIssue({ code: 'custom', path: ['payments'], message: 'Pending cannot be combined with received payments.' });
  if (new Set(sale.payments.map(payment => payment.requestId)).size !== sale.payments.length) ctx.addIssue({ code: 'custom', path: ['payments'], message: 'Payment request IDs must be unique.' });
  const ids = sale.items.map(item => `${item.productId}:${item.variantId || ''}`);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Combine duplicate products into one line.' });
  const serials = sale.items.flatMap(item => item.serialNumbers);
  if (new Set(serials).size !== serials.length || sale.items.some(item => item.serialNumbers.length > item.quantity)) {
    ctx.addIssue({ code: 'custom', path: ['items'], message: 'Serial numbers must be unique and cannot exceed the item quantity.' });
  }
});
export const posCreateSaleSchema = posSaleSchema.superRefine((sale, ctx) => {
  if (sale.documentType === 'invoice' && sale.billType === 'b2b' && !sale.invoiceNumber) ctx.addIssue({ code: 'custom', path: ['invoiceNumber'], message: 'Enter the dealer Tax Invoice number.' });
});
export const posSellerSchema = z.object({
  name: z.string().trim().min(2).max(150), address: z.string().trim().min(3).max(500),
  gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z0-9]{13}$/), state: z.string().trim().min(2).max(100),
  stateCode: z.string().regex(/^\d{2}$/), email: z.string().trim().email(), phone: text(20),
  invoicePrefix: z.string().trim().regex(/^[A-Z0-9-]{1,8}$/), accountHolder: text(), bankName: text(),
  accountNumber: text(50), branch: text(), ifsc: text(20), jurisdiction: text(100),
  declarations: z.array(z.string().trim().min(1).max(200)).max(6),
});
export const returnSchema = z.object({ refund: z.object({ method: z.enum(['cash', 'upi', 'bank']), reference: text() }).strict().optional(), requestId: z.string().uuid(), reason: z.string().trim().min(3).max(500),
  items: z.array(z.object({ productId: z.string().regex(/^[a-f\d]{24}$/i), variantId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(), quantity: z.number().int().min(1).max(10000) })).min(1).max(100),
});
export const posListSchema = z.object({
  billType: z.enum(['all', 'b2b', 'b2c']).default('all'),
  documentType: z.enum(['invoice', 'delivery-note']).default('invoice'),
  search: text(150), from: date.optional(), to: date.optional(),
  status: z.enum(['all', 'completed', 'voided']).default('all'), paymentStatus: z.enum(['all', 'paid', 'partial', 'unpaid']).default('all'),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
});


const editableBill = posSaleSchema.innerType().shape;
export const invoiceEditSchema = z.object({
  dueDate: date.nullable().optional(), deliveryNoteDate: date.optional(),
  expectedUpdatedAt: z.string().datetime(), editRequestId: z.string().uuid().optional(),
  customer: customerSchema, shipping: customerSchema.optional(), notes: text(1000),
  additionalCharges: additionalChargesSchema.optional(), billDiscount: billDiscountSchema.optional(), showBillDiscountOnInvoice: z.boolean().optional(),
  freight: freightSchema.optional(),
  items: editableBill.items.optional(), taxMode: editableBill.taxMode.optional(), roundOff: z.boolean().optional(),
  billType: z.enum(['b2b', 'b2c']).optional(), delivery: deliverySchema.optional(),
  settlement: z.object({ method: z.enum(['cash', 'upi', 'bank']), reference: text() }).strict().optional(),
}).strict().superRefine((edit, ctx) => {
  if (edit.items) {
    if (!edit.editRequestId) ctx.addIssue({ code: 'custom', path: ['editRequestId'], message: 'An edit request ID is required.' });
    const ids = edit.items.map(item => `${item.productId}:${item.variantId || ''}`);
    const serials = edit.items.flatMap(item => item.serialNumbers);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Combine duplicate products into one line.' });
    if (new Set(serials).size !== serials.length || edit.items.some(item => item.serialNumbers.length > item.quantity)) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Serial numbers must be unique and cannot exceed quantity.' });
  } else if (edit.settlement || edit.taxMode !== undefined || edit.roundOff !== undefined || edit.billType !== undefined || edit.freight !== undefined || edit.additionalCharges !== undefined || edit.billDiscount !== undefined || edit.showBillDiscountOnInvoice !== undefined) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Include the complete bill to update financial details.' });
});

export const deliveryNoteInvoiceSchema = z.object({ requestId: z.string().uuid(),
  invoiceNumber: invoiceNumberSchema.optional(),
  noteIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(50).refine(ids => new Set(ids).size === ids.length, 'Duplicate delivery note.'),
  dueDate: date.optional(),
});
