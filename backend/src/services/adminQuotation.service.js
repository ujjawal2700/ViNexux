import { accountIdentity } from '../../../shared/accountIdentity.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { resolveQuotationProductLines } from './adminQuotationProducts.service.js';
import { randomBytes } from 'node:crypto';
import { User } from '../models/User.js';
import { AdminQuotation } from '../models/AdminQuotation.js';
import { getCctvQuoteSettings } from './cctvQuote.service.js';
import { calculateManualQuotation } from '../../../shared/adminQuotation.js';
import { pushService } from './push/push.service.js';
import { AppError } from '../utils/AppError.js';

const publishedSnapshot = quote => Object.fromEntries(['title', 'quoteNumber', 'source', 'customer', 'pricing', 'seller', 'terms', 'selection', 'createdAt', 'expiresAt'].map(key => [key, quote.toObject ? quote.toObject()[key] : quote[key]]));
export async function findAdminQuotation(id) {
  const quote = await AdminQuotation.findById(id);
  if (!quote) throw new AppError('Quotation not found.', 404, 'NOT_FOUND');
  return quote;
}
export async function findReceivedQuotation(id, userId) {
  const quote = await AdminQuotation.findOne({ _id: id, userId, sentAt: { $ne: null } }).select('+sharedSnapshot status sentAt').lean();
  if (!quote?.sharedSnapshot) throw new AppError('Quotation not found.', 404, 'NOT_FOUND');
  return { ...quote.sharedSnapshot, _id: quote._id, status: quote.status, sentAt: quote.sentAt };
}
async function quotationRecipient(id) {
  const user = await User.findOne({ _id: id, role: { $in: ['customer', 'dealer', 'installer'] } }).select('fullName email phone address role accountStatus status').lean();
  if (!user) throw new AppError('Customer account not found.', 404, 'NOT_FOUND');
  if (user.role === 'dealer') user.companyName = (await DealerProfile.findOne({ userId: user._id }))?.companyName || '';
  return user;
}
function recipientSnapshot(user, notes) {
  return { name: user ? accountIdentity(user).label : 'Unassigned quotation', companyName: user?.companyName || '', contactName: user?.fullName || '', email: user?.email || '', phone: user?.phone || '', role: user?.role || null, message: notes || '', hasGst: false, preferredContact: 'call' };
}
async function manualPrice(data, seller, previous = []) {
  const lines = await resolveQuotationProductLines(data.lines, previous);
  try { return calculateManualQuotation(lines, data.gstRate, seller.state, seller.state); }
  catch (error) { throw new AppError(error.message, 400, 'VALIDATION_ERROR'); }
}
export async function createAdminQuotation(admin, data) {
  const existing = await AdminQuotation.findOne({ createdBy: admin._id, requestId: data.requestId });
  if (existing) return existing;
  const [user, settings] = await Promise.all([data.userId ? quotationRecipient(data.userId) : null, getCctvQuoteSettings()]);
  const pricing = await manualPrice(data, settings.seller);
  const input = {
    quoteNumber: `VNQ-${new Date().getFullYear()}-${randomBytes(6).toString('hex').toUpperCase()}`,
    userId: user?._id || null, createdBy: admin._id, source: 'admin', title: data.title, status: 'open',
    requestId: data.requestId, pricing, seller: settings.seller, terms: data.terms,
    selection: { systemType: 'Custom quotation', area: '', propertyType: '', mobileView: false },
    customer: recipientSnapshot(user, data.notes),
    expiresAt: new Date(Date.now() + data.validityDays * 86400000),
  };
  try { return await AdminQuotation.create(input); }
  catch (error) {
    if (error.code === 11000) { const saved = await AdminQuotation.findOne({ createdBy: admin._id, requestId: data.requestId }); if (saved) return saved; }
    throw error;
  }
}
function assertVersion(quote, expectedVersion) {
  if ((quote.__v || 0) !== expectedVersion) throw new AppError('Quotation changed. Reload before saving.', 409, 'CONFLICT');
}
export async function editAdminQuotation(quote, data, admin) {
  assertVersion(quote, data.expectedVersion);
  const changingRecipient = data.userId !== undefined && String(data.userId || '') !== String(quote.userId || '');
  if (changingRecipient && quote.sentAt) throw new AppError('The recipient cannot be changed after sending a quotation.', 400, 'VALIDATION_ERROR');
  const recipient = changingRecipient && data.userId ? await quotationRecipient(data.userId) : null;
  const pricing = await manualPrice(data, quote.seller, quote.pricing.lines);
  if (quote.revisions.length >= 50 || quote.messages.length >= 200) throw new AppError('Conversation / revision limit reached.', 400, 'VALIDATION_ERROR');
  quote.revisions.push({ pricing: quote.pricing, title: quote.title, terms: quote.terms, customer: quote.customer,
    selection: quote.selection, expiresAt: quote.expiresAt, at: new Date(), adminId: admin._id });
  Object.assign(quote, { title: data.title, pricing, terms: data.terms,
    selection: { systemType: 'Custom quotation' }, customer: changingRecipient ? recipientSnapshot(recipient, data.notes) : { ...quote.customer, address: undefined, message: data.notes },
    expiresAt: new Date(Date.now() + data.validityDays * 86400000) });
  if (changingRecipient) quote.userId = recipient?._id || null;
  if (data.response) quote.messages.push({ from: 'admin', text: data.response, at: new Date() });
  await quote.save();
  return quote;
}
export async function sendAdminQuotation(quote, expectedVersion) {
  assertVersion(quote, expectedVersion);
  if (!quote.userId) throw new AppError('Select an account before sending the quotation.', 400, 'VALIDATION_ERROR');
  await quotationRecipient(quote.userId);
  quote.sentAt = new Date();
  quote.sharedSnapshot = publishedSnapshot(quote);
  quote.status = 'sent';
  await quote.save();
  await pushService.sendToUser(quote.userId, { title: 'VI Nexus sent you a quotation', body: quote.title || quote.quoteNumber,
    data: { type: 'admin-quotation', quotationId: String(quote._id), link: `/account/received-quotations/${quote._id}` } }).catch(() => {});
  return quote;
}
export async function deleteAdminQuotation(quote, expectedVersion) {
  assertVersion(quote, expectedVersion);
  const result = await AdminQuotation.deleteOne({ _id: quote._id, __v: expectedVersion });
  if (!result.deletedCount) throw new AppError('Quotation changed. Reload before deleting.', 409, 'CONFLICT');
}

export async function changeAdminQuotationStatus(quote, status, expectedVersion) {
  assertVersion(quote, expectedVersion);
  quote.status = status;
  await quote.save();
  return quote;
}
