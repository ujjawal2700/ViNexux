import { DealerProfile } from '../models/DealerProfile.js';
import { searchQuotationProducts } from '../services/adminQuotationProducts.service.js';
import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { AdminQuotation } from '../models/AdminQuotation.js';
import { User } from '../models/User.js';
import { getCctvQuoteSettings } from '../services/cctvQuote.service.js';
import * as service from '../services/adminQuotation.service.js';
import { generateAdminQuotationPdf } from '../services/adminQuotationPdf.service.js';
import { adminCreateQuotationSchema, adminEditQuotationSchema, adminQuotationIdSchema, adminQuotationListSchema, adminQuotationStatusSchema, quoteVersionSchema, quoteAccountsSchema, quoteProductSearchSchema } from '../validators/adminQuotation.validator.js';
const reply = (res, data, message = 'Quotation retrieved.') => ApiResponse.success(res, message, data);
const literalRegex = value => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const noStore = (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
const pdf = received => asyncHandler(async (req, res) => {
  const quote = received ? await service.findReceivedQuotation(req.params.id, req.user._id) : await service.findAdminQuotation(req.params.id);
  const buffer = await generateAdminQuotationPdf(quote);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${quote.quoteNumber}.pdf"` }).send(buffer);
});
export const adminQuotationRoutes = Router();
adminQuotationRoutes.use(authenticate, authorize('admin'), noStore);
adminQuotationRoutes.get('/defaults', asyncHandler(async (req, res) => {
  const { seller, terms, gstRate, validityDays } = await getCctvQuoteSettings();
  reply(res, { seller, terms, gstRate, validityDays });
}));
adminQuotationRoutes.get('/products', validate(quoteProductSearchSchema), asyncHandler(async (req, res) => reply(res, await searchQuotationProducts(req.query))));
adminQuotationRoutes.get('/accounts', validate(quoteAccountsSchema), asyncHandler(async (req, res) => {
  const filter = { role: { $in: ['customer', 'dealer', 'installer'] } };
  if (req.query.id) filter._id = req.query.id;
  if (req.query.search) {
    const firms = await DealerProfile.find({ companyName: literalRegex(req.query.search) }).select('userId').lean();
    filter.$or = [...['fullName', 'email', 'phone'].map(key => ({ [key]: literalRegex(req.query.search) })), { _id: { $in: firms.map(firm => firm.userId) }, role: 'dealer' }];
  }
  const accounts = await User.find(filter).select('fullName email phone address role').sort({ fullName: 1, _id: 1 }).limit(20).lean();
  const dealerIds = accounts.filter(account => account.role === 'dealer').map(account => account._id);
  const firms = dealerIds.length ? await DealerProfile.find({ userId: { $in: dealerIds } }).select('userId companyName').lean() : [];
  for (const account of accounts) if (account.role === 'dealer') account.companyName = firms.find(firm => String(firm.userId) === String(account._id))?.companyName || '';
  reply(res, { accounts });
}));
adminQuotationRoutes.get('/', validate(adminQuotationListSchema), asyncHandler(async (req, res) => {
  const { page, status, userId, search } = req.query;
  const filter = { ...(status ? { status } : {}), ...(userId ? { userId } : {}) };
  if (search) filter.$or = ['title', 'quoteNumber', 'customer.name'].map(key => ({ [key]: literalRegex(search) }));
  const [quotes, total] = await Promise.all([
    AdminQuotation.find(filter).select('title quoteNumber userId customer.name customer.email customer.phone pricing.total status sentAt createdAt expiresAt').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).lean(),
    AdminQuotation.countDocuments(filter),
  ]);
  reply(res, { quotes, pagination: { page, total, totalPages: Math.max(1, Math.ceil(total / 20)) } });
}));
adminQuotationRoutes.post('/', validate(adminCreateQuotationSchema), asyncHandler(async (req, res) => reply(res, { quote: await service.createAdminQuotation(req.user, req.body) }, 'Quotation created.')));
adminQuotationRoutes.get('/:id/pdf', validate(adminQuotationIdSchema), pdf(false));
adminQuotationRoutes.get('/:id', validate(adminQuotationIdSchema), asyncHandler(async (req, res) => reply(res, { quote: await service.findAdminQuotation(req.params.id) })));
adminQuotationRoutes.put('/:id/details', validate({ ...adminQuotationIdSchema, ...adminEditQuotationSchema }), asyncHandler(async (req, res) => reply(res, { quote: await service.editAdminQuotation(await service.findAdminQuotation(req.params.id), req.body, req.user) })));
adminQuotationRoutes.put('/:id/status', validate(adminQuotationStatusSchema), asyncHandler(async (req, res) => reply(res, { quote: await service.changeAdminQuotationStatus(await service.findAdminQuotation(req.params.id), req.body.status, req.body.expectedVersion) })));
adminQuotationRoutes.post('/:id/send', validate(quoteVersionSchema), asyncHandler(async (req, res) => reply(res, { quote: await service.sendAdminQuotation(await service.findAdminQuotation(req.params.id), req.body.expectedVersion) }, 'Quotation sent to customer account.')));
adminQuotationRoutes.delete('/:id', validate(quoteVersionSchema), asyncHandler(async (req, res) => {
  await service.deleteAdminQuotation(await service.findAdminQuotation(req.params.id), req.body.expectedVersion);
  reply(res, { deleted: true }, 'Quotation deleted.');
}));

// Recipient routes deliberately offer only reads and downloads of the last sent snapshot.
export const receivedQuotationRoutes = Router();
receivedQuotationRoutes.use(authenticate, authorize('customer', 'dealer', 'installer'), noStore);
receivedQuotationRoutes.get('/', validate({ query: adminQuotationListSchema.query.omit({ userId: true }) }), asyncHandler(async (req, res) => {
  const { page, status, search } = req.query;
  const filter = { userId: req.user._id, sentAt: { $ne: null }, ...(status ? { status } : {}) };
  if (search) filter.$or = ['sharedSnapshot.title', 'sharedSnapshot.quoteNumber'].map(key => ({ [key]: literalRegex(search) }));
  const [rows, total] = await Promise.all([
    AdminQuotation.find(filter).select('+sharedSnapshot status sentAt').sort({ sentAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).lean(),
    AdminQuotation.countDocuments(filter),
  ]);
  const quotes = rows.filter(row => row.sharedSnapshot).map(row => ({ _id: row._id, title: row.sharedSnapshot.title, quoteNumber: row.sharedSnapshot.quoteNumber,
    customer: { name: row.sharedSnapshot.customer.name }, pricing: { total: row.sharedSnapshot.pricing.total },
    createdAt: row.sharedSnapshot.createdAt, expiresAt: row.sharedSnapshot.expiresAt, status: row.status, sentAt: row.sentAt }));
  reply(res, { quotes, pagination: { page, total, totalPages: Math.max(1, Math.ceil(total / 20)) } });
}));
receivedQuotationRoutes.get('/:id/pdf', validate(adminQuotationIdSchema), pdf(true));
receivedQuotationRoutes.get('/:id', validate(adminQuotationIdSchema), asyncHandler(async (req, res) => reply(res, { quote: await service.findReceivedQuotation(req.params.id, req.user._id) })));
