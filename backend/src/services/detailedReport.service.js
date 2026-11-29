import mongoose from 'mongoose';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { PosSale } from '../models/PosSale.js';
import { Enquiry } from '../models/Enquiry.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Brand } from '../models/Brand.js';
import { CctvQuote } from '../models/CctvQuote.js';
import { REPORT_DEFINITIONS, REPORT_FILTER_OPTIONS } from '../../../shared/reportDefinitions.js';
import { AppError } from '../utils/AppError.js';
const objectId = z.string().regex(/^[a-f\d]{24}$/i).optional();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, 'Invalid date').optional();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional();
const enums = Object.fromEntries(Object.entries(REPORT_FILTER_OPTIONS).map(([key, [, options]]) => [key, z.enum(options.map(([value]) => value)).optional()]));
export const detailedReportQuery = z.object({
  type: z.enum(Object.keys(REPORT_DEFINITIONS)).default('sales'),
  page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25),
  from: day, to: day, startTime: time, endTime: time, search: z.string().trim().max(150).default(''),
  ...enums, productId: objectId, categoryId: objectId, brandId: objectId, assignedTo: objectId,
  city: z.string().trim().max(100).optional(), state: z.string().trim().max(100).optional(),
  minAmount: z.coerce.number().finite().nonnegative().optional(), maxAmount: z.coerce.number().finite().nonnegative().optional(),
  sortBy: z.string().max(50).default('createdAt'), sortOrder: z.enum(['asc', 'desc']).default('desc'), format: z.enum(['pdf', 'xlsx']).optional(),
}).superRefine((q, ctx) => {
  if (q.from && q.to && q.from > q.to) ctx.addIssue({ code: 'custom', message: 'From date must be before the to date.', path: ['to'] });
  if (q.minAmount != null && q.maxAmount != null && q.minAmount > q.maxAmount) ctx.addIssue({ code: 'custom', message: 'Minimum amount exceeds maximum.', path: ['maxAmount'] });
  const columns = REPORT_DEFINITIONS[q.type].columns;
  if (!columns.some(c => c.key === q.sortBy)) ctx.addIssue({ code: 'custom', message: 'Invalid sort column for this report.', path: ['sortBy'] });
  const specific = new Set(REPORT_DEFINITIONS[q.type].filters);
  for (const key of [...Object.keys(enums), 'productId', 'categoryId', 'brandId', 'assignedTo', 'city', 'state', 'minAmount', 'maxAmount']) if (q[key] !== undefined && !specific.has(key)) ctx.addIssue({ code: 'custom', message: `Filter ${key} does not apply to this report.`, path: [key] });
});
const blank = (path, value = '') => ({ $ifNull: [path, value] });
const channel = { $cond: [{ $eq: ['$billType', 'b2b'] }, 'B2B', 'B2C'] };
const joinItems = field => ({ $reduce: { input: blank(field, []), initialValue: '', in: { $concat: ['$$value', { $cond: [{ $eq: ['$$value', ''] }, '', '; '] }, blank('$$this.productName'), ' [', blank('$$this.sku'), '] x', { $toString: blank('$$this.quantity', 0) }] } } });
const sumItems = field => ({ $sum: { $map: { input: blank('$items', []), as: 'i', in: blank(`$$i.${field}`, 0) } } });
const lookup = (from, localField, as) => ({ $lookup: { from, localField, foreignField: '_id', as } });
export function buildDetailedReportPipeline(q) {
  let model, stages = [], project;
  const native = {};
  const text = ['name', 'email', 'phone', 'number', 'items', 'product', 'sku', 'model', 'company', 'reason', 'message', 'category', 'brand', 'location', 'gstin', 'address'];
  if (['sales', 'sale-items', 'delivery-notes', 'returns'].includes(q.type)) {
    model = PosSale;
    native.documentType = q.type === 'delivery-notes' ? 'delivery-note' : { $ne: 'delivery-note' };
    if (q.billType) native.billType = q.billType === 'b2c' ? { $ne: 'b2b' } : 'b2b';
    if (q.saleStatus) native.status = q.saleStatus;
    if (q.paymentStatus) native.paymentStatus = q.paymentStatus;
    if (q.paymentMethod) native['payments.method'] = q.paymentMethod;
    project = { number: '$invoiceNumber', createdAt: 1, name: '$customer.name', email: '$customer.email', phone: '$customer.phone', gstin: '$customer.gstin', address: '$customer.address', channel, status: 1, paymentStatus: 1,
      quantity: '$totalQuantity', subtotal: 1, cgst: 1, sgst: 1, igst: 1, charges: '$additionalChargesTotal', discount: '$discountTotal', amount: '$total',
      returned: '$returnedAmount', netSales: { $cond: [{ $eq: ['$status', 'voided'] }, 0, { $subtract: [blank('$total', 0), blank('$returnedAmount', 0)] }] },
      paid: '$paidAmount', balance: '$balanceDue', refundDue: 1, paymentMethods: { $reduce: { input: { $setUnion: [blank('$payments.method', []), []] }, initialValue: '', in: { $concat: ['$$value', { $cond: [{ $eq: ['$$value', ''] }, '', ', '] }, '$$this'] } } }, items: joinItems('$items'), city: '$customer.city', state: '$customer.state', invoice: '$invoiceId' };
    if (q.type === 'sale-items') {
      stages.push({ $unwind: '$items' });
      if (q.productId) stages.push({ $match: { 'items.productId': new mongoose.Types.ObjectId(q.productId) } });
      project = { number: '$invoiceNumber', createdAt: 1, name: '$customer.name', channel, status: 1, product: '$items.productName', sku: '$items.sku', variant: '$items.variantName', quantity: '$items.quantity', returnedQuantity: '$items.returnedQuantity', unitPrice: '$items.unitPrice', discount: '$items.discountAmount', tax: { $add: [blank('$items.cgst', 0), blank('$items.sgst', 0), blank('$items.igst', 0)] }, amount: '$items.lineTotal', city: '$customer.city', state: '$customer.state' };
    }
    if (q.type === 'returns') {
      stages.push({ $unwind: '$returns' });
      if (q.productId) stages.push({ $match: { 'returns.items.productId': new mongoose.Types.ObjectId(q.productId) } });
      project = { number: '$invoiceNumber', createdAt: '$returns.createdAt', name: '$customer.name', phone: '$customer.phone', channel, reason: '$returns.reason', quantity: { $sum: '$returns.items.quantity' }, amount: '$returns.amount', items: { $reduce: { input: '$returns.items', initialValue: '', in: { $concat: ['$$value', { $cond: [{ $eq: ['$$value', ''] }, '', '; '] }, { $let: { vars: { line: { $arrayElemAt: [{ $filter: { input: '$items', as: 'line', cond: { $eq: ['$$line.productId', '$$this.productId'] } } }, 0] } }, in: blank('$$line.productName', 'Product') } }, ' x', { $toString: '$$this.quantity' }] } } }, city: '$customer.city', state: '$customer.state' };
    }
  } else if (q.type === 'enquiries' || q.type === 'whatsapp') {
    model = Enquiry;
    if (q.type === 'whatsapp') native.source = 'whatsapp';
    if (q.source) native.source = q.source;
    if (q.billType) native.userType = q.billType === 'b2b' ? 'dealer' : 'customer';
    if (q.leadStatus) native.status = q.leadStatus;
    if (q.enquiryType) native.enquiryType = q.enquiryType;
    if (q.productId) native['items.productId'] = new mongoose.Types.ObjectId(q.productId);
    if (q.assignedTo) native.assignedTo = new mongoose.Types.ObjectId(q.assignedTo);
    stages.push(lookup('users', 'assignedTo', 'assignee'));
    project = { number: '$enquiryNumber', createdAt: 1, name: '$contactName', email: '$contactEmail', phone: '$contactPhone', whatsappNumber: 1, channel: { $cond: [{ $eq: ['$userType', 'dealer'] }, 'B2B', 'B2C'] }, source: blank('$source', 'storefront'), status: 1, enquiryType: blank('$enquiryType', 'order'), quantity: sumItems('quantity'), amount: { $sum: { $map: { input: '$items', as: 'i', in: { $multiply: [blank('$$i.quantity', 0), blank('$$i.priceShown', 0)] } } } }, items: joinItems('$items'), message: 1, assigned: { $arrayElemAt: ['$assignee.fullName', 0] }, city: '$deliveryAddress.city', state: '$deliveryAddress.state', invoice: '$posSaleId' };
  } else if (q.type === 'products') {
    model = Product;
    if (q.active) native.isActive = q.active === 'true';
    if (q.onDemand) native.isOnDemand = q.onDemand === 'true' ? true : { $ne: true };
    if (q.categoryId) native.$or = [{ categoryId: new mongoose.Types.ObjectId(q.categoryId) }, { categoryIds: new mongoose.Types.ObjectId(q.categoryId) }];
    if (q.brandId) native.brandId = new mongoose.Types.ObjectId(q.brandId);
    stages.push(lookup('categories', 'categoryId', 'category'), lookup('brands', 'brandId', 'brand'));
    project = { name: 1, sku: 1, model: '$modelNumber', category: { $arrayElemAt: ['$category.name', 0] }, brand: { $arrayElemAt: ['$brand.name', 0] }, active: { $cond: ['$isActive', 'Yes', 'No'] }, onDemand: { $cond: ['$isOnDemand', 'Yes', 'No'] }, quantity: blank('$stockQuantity', 0), retailPrice: '$standardPrice', dealerPrice: '$dealerPrice', stockValue: { $cond: [{ $gt: [{ $size: blank('$variants', []) }, 0] }, { $sum: { $map: { input: '$variants', as: 'v', in: { $multiply: [blank('$$v.stockQuantity', 0), blank('$$v.standardPrice', 0)] } } } }, { $multiply: [blank('$stockQuantity', 0), blank('$standardPrice', 0)] }] }, createdAt: 1, updatedAt: 1 };
  } else if (q.type === 'dealers') {
    model = DealerProfile;
    if (q.dealerStatus) native.status = q.dealerStatus;
    stages.push(lookup('users', 'userId', 'user'));
    project = { name: { $arrayElemAt: ['$user.fullName', 0] }, email: { $arrayElemAt: ['$user.email', 0] }, phone: { $arrayElemAt: ['$user.phone', 0] }, company: '$companyName', status: 1, city: 1, state: 1, gst: '$gstin', createdAt: 1 };
  } else if (q.type === 'customers') {
    model = User; native.role = 'customer';
    if (q.accountStatus) native.accountStatus = q.accountStatus;
    stages.push({ $set: { reportAddress: { $ifNull: [{ $arrayElemAt: [{ $filter: { input: blank('$savedAddresses', []), as: 'address', cond: { $eq: ['$$address.isDefault', true] } } }, 0] }, { $arrayElemAt: ['$savedAddresses', 0] }] } } });
    project = { name: '$fullName', email: 1, phone: 1, status: '$accountStatus', city: blank('$posBillingProfile.city', '$reportAddress.city'), state: blank('$posBillingProfile.state', '$reportAddress.state'), verifiedPhone: { $cond: ['$isPhoneVerified', 'Yes', 'No'] }, verifiedEmail: { $cond: ['$isEmailVerified', 'Yes', 'No'] }, createdAt: 1 };
  } else if (q.type === 'quotations') {
    model = CctvQuote;
    if (q.quoteStatus) native.status = q.quoteStatus;
    project = { number: '$quoteNumber', createdAt: 1, name: '$customer.name', email: '$customer.email', phone: '$customer.phone', status: 1, amount: '$pricing.total', expiresAt: 1, location: '$customer.location', state: '$selection.state', systemType: '$selection.systemType', requirement: '$customer.requirementType', message: '$customer.message' };
  } else {
    model = q.type === 'categories' ? Category : Brand;
    if (q.active) native.isActive = q.active === 'true';
    if (q.type === 'categories') stages.push(lookup('categories', 'parentId', 'parent'));
    project = { name: 1, active: { $cond: ['$isActive', 'Yes', 'No'] }, createdAt: 1, ...(q.type === 'categories' ? { parent: { $arrayElemAt: ['$parent.name', 0] } } : {}) };
  }
  const filter = {};
  if (q.from || q.to) { filter.createdAt = {}; if (q.from) filter.createdAt.$gte = new Date(`${q.from}T00:00:00+05:30`); if (q.to) filter.createdAt.$lt = new Date(new Date(`${q.to}T00:00:00+05:30`).getTime() + 86400000); }
  if (q.startTime || q.endTime) {
    const clock = { $dateToString: { date: '$createdAt', format: '%H:%M', timezone: 'Asia/Kolkata' } };
    const tests = [...(q.startTime ? [{ $gte: [clock, q.startTime] }] : []), ...(q.endTime ? [{ $lte: [clock, q.endTime] }] : [])];
    filter.$expr = { [q.startTime && q.endTime && q.startTime > q.endTime ? '$or' : '$and']: tests };
  }
  const regex = value => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (q.search) filter.$or = text.map(key => ({ [key]: regex(q.search) }));
  for (const key of ['city', 'state']) if (q[key]) filter[key] = regex(q[key]);
  if (q.minAmount != null || q.maxAmount != null) filter.amount = { ...(q.minAmount != null ? { $gte: q.minAmount } : {}), ...(q.maxAmount != null ? { $lte: q.maxAmount } : {}) };
  if (q.stock) filter.quantity = q.stock === 'out-of-stock' ? { $lte: 0 } : q.stock === 'low-stock' ? { $gt: 0, $lte: 5 } : { $gt: 0 };
  return { model, pipeline: [{ $match: native }, ...stages, { $project: project }, { $match: filter }] };
}
export async function getDetailedReport(q, exporting = false) {
  const definition = REPORT_DEFINITIONS[q.type];
  const { model, pipeline } = buildDetailedReportPipeline(q);
  const totals = Object.fromEntries(definition.totals.map(key => [key, { $sum: `$${key}` }]));
  const group = { $group: { _id: null, count: { $sum: 1 }, ...totals } };
  const sort = { $sort: { [q.sortBy]: q.sortOrder === 'asc' ? 1 : -1, _id: -1 } };
  let rows, summary;
  if (exporting) {
    // Keep exported records as separate BSON documents. A facet containing
    // thousands of long descriptions can exceed MongoDB's 16 MB document cap.
    [summary = { count: 0 }] = await model.aggregate([...pipeline, group]).allowDiskUse(true);
    if (summary.count > 10000) throw new AppError('This export exceeds 10,000 rows. Narrow the date range or other filters.', 422, 'EXPORT_LIMIT');
    rows = await model.aggregate([...pipeline, sort, { $limit: 10001 }]).allowDiskUse(true);
    if (rows.length > 10000) throw new AppError('This export exceeds 10,000 rows. Narrow the date range or other filters.', 422, 'EXPORT_LIMIT');
  } else {
    const [result] = await model.aggregate([...pipeline, { $facet: {
      rows: [sort, { $skip: (q.page - 1) * q.limit }, { $limit: q.limit }], summary: [group],
    } }]).allowDiskUse(true);
    rows = result?.rows || []; summary = result?.summary?.[0] || { count: 0 };
  }
  return { type: q.type, title: definition.label, columns: definition.columns, rows, total: summary.count, pages: Math.max(1, Math.ceil(summary.count / q.limit)), page: q.page, summary: Object.fromEntries(Object.entries(summary).filter(([key]) => key !== '_id')), generatedAt: new Date().toISOString(), filters: q };
}
