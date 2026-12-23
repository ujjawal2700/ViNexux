import { accountIdentity } from '../../../shared/accountIdentity.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { POS_ENABLED } from '../../../shared/operationsAvailability.js';
import { assertOrderInvoice, invoiceRequiredForStatus } from '../../../shared/orderDocuments.js';
import { SHIPPING_METHODS, PAYMENT_METHODS } from '../../../shared/checkoutOptions.js';
import { calculateOfferRewards } from './offer.service.js';
import { createProductEnquiry } from './enquirySubmission.service.js';
import { EnquiryCounter } from '../models/EnquiryCounter.js';
import { adminArrivalService } from './adminArrival.service.js';
import { resolveVariant, variantStockChange, productLineKey } from '../utils/productVariants.js';
import { stockUpdate } from '../utils/productStockUpdate.js';
import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { allowedAdminStatusTransitions, canonicalEnquiryStatus } from '../../../shared/enquiryStatuses.js';
import { Enquiry } from '../models/Enquiry.js';
import { Cart } from '../models/Cart.js';
import { User } from '../models/User.js';
import { calculateApplicablePrices, validateProductsAndCategoriesActive, assertQuantityAvailable, assertProductPurchaseLimit, getAvailableStock } from './cart.service.js';
import { AppError } from '../utils/AppError.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { googleSheetsService } from './googleSheets/googleSheets.service.js';
import { whatsAppService } from './whatsapp/whatsapp.service.js';
import { emailService } from './email/email.service.js';
import { pushService } from './push/push.service.js';
import { buildWhatsAppOrderLink } from '../../../shared/whatsappOrder.js';
import { FooterContent } from '../models/FooterContent.js';

const escapeRegex = (string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// Atomic, independent business/customer counters. Legacy lead references stay intact.
export const generateUniqueEnquiryNumber = async (userType = 'customer') => {
  const prefix = userType === 'dealer' ? 'B2B' : 'B2C';
  for (let attempt = 0; ; attempt++) {
    try {
      const counter = await EnquiryCounter.findOneAndUpdate({ _id: prefix }, { $inc: { sequence: 1 } }, { upsert: true, new: true });
      return `${prefix}-${String(counter.sequence).padStart(6, '0')}`;
    } catch (error) {
      // Concurrent first inserts can race on the counter's unique _id.
      if (error.code !== 11000 || attempt >= 4) throw error;
    }
  }
};

/**
 * Create a complete PRD-aligned Enquiry snapshot from user's cart
 */
export const createEnquiryFromCart = async (userId, payload = {}, options = {}) => {
  const whatsapp = options.source === 'whatsapp';
  if (whatsapp) {
    const existing = await Enquiry.findOne({ userId, requestId: payload.requestId });
    if (existing) return existing;
  }
  // 1. Load authenticated user profile
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User account not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  // 2. Fetch user's cart
  const cart = await Cart.findOne({ userId });
  if (!cart || !Array.isArray(cart.items) || cart.items.length === 0) {
    throw new AppError(
      'Cannot create enquiry because cart is empty',
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.BAD_REQUEST
    );
  }

  const selectedIds = new Set(payload.selectedProductIds || []);
  const matchingItems = cart.items.filter((item) => selectedIds.size === 0 || (selectedIds.has(productLineKey(item.productId, item.variantId)) || selectedIds.has(String(item.productId))));
  // Older carts may contain repeated lines for the same product. Keep a single
  // enquiry line with the combined quantity so the saved record matches the UI.
  const selectedItems = [...matchingItems.reduce((byProduct, item) => {
    const key = productLineKey(item.productId, item.variantId);
    const existing = byProduct.get(key);
    if (existing) existing.quantity += item.quantity;
    else byProduct.set(key, { productId: item.productId, variantId: item.variantId || null, quantity: item.quantity });
    return byProduct;
  }, new Map()).values()];
  if (!selectedItems.length) {
    throw new AppError('No selected cart products were found', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
  }

  // 3. Validate selected products against the live catalog.
  const productById = await validateProductsAndCategoriesActive(selectedItems.map((item) => item.productId));

  const totalsByProduct = selectedItems.reduce((totals, item) => totals.set(String(item.productId), (totals.get(String(item.productId)) || 0) + item.quantity), new Map());
  for (const [id, total] of totalsByProduct) assertProductPurchaseLimit(productById.get(id), total);

  for (const item of selectedItems) assertQuantityAvailable(resolveVariant(productById.get(String(item.productId)), item.variantId), item.quantity);

  // 4. Build Contact Snapshot
  const companyName = user.role === 'dealer' ? (await DealerProfile.findOne({ userId: user._id }))?.companyName || '' : '';
  const contactName = payload.contactName || user.fullName || user.name || 'VI Nexus Customer';
  const contactEmail = payload.contactEmail || user.email;
  const contactPhone = payload.contactPhone || user.phone;
  const userType = user.role === 'dealer' ? 'dealer' : user.role === 'installer' ? 'installer' : 'customer';

  // 5. Build Delivery Address Snapshot - resolved from the user's saved
  // address book (payload.addressId), not typed in ad hoc. Required by the
  // validator, so an enquiry always carries a real, selected address.
  const savedAddress = user.savedAddresses.id(payload.addressId);
  if (!savedAddress) {
    throw new AppError(
      'Selected delivery address not found. Please select or add a valid address.',
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.BAD_REQUEST
    );
  }
  const deliveryAddress = payload.deliveryAddress || {
    line1: savedAddress.line1,
    line2: savedAddress.line2 || '',
    city: savedAddress.city,
    state: savedAddress.state,
    pincode: savedAddress.pincode,
  };

  // 5b. WhatsApp number the submitter wants to be reached on - required by
  // the validator (10-digit Indian mobile), used to build the admin's
  // wa.me deep link rather than any Business API integration.
  const whatsappNumber = payload.whatsappNumber;

  // 6. Build Message Snapshot
  const rawMessage = payload.message || payload.customerNote || '';
  const message = rawMessage ? rawMessage.trim() : undefined;

  // 7. Build Enquiry Items Snapshot (productName & priceShown snapshots)
  const enquiryItems = [];
  const pricesByProduct = await calculateApplicablePrices(userId, selectedItems.map(item => resolveVariant(productById.get(String(item.productId)), item.variantId)));
  for (const item of selectedItems) {
    const product = resolveVariant(productById.get(String(item.productId)), item.variantId);
    const productName = product ? product.name : 'VI Nexus Product';
    const priceShown = product ? pricesByProduct.get(productLineKey(product._id, item.variantId)) : 0;

    enquiryItems.push({
      productId: item.productId,
      variantId: item.variantId || null,
      variantName: product.variant || '',
      productName,
      sku: product?.sku || '',
      modelNumber: product?.modelNumber || '',
      modelName: product?.model || '',
      productImageUrl: product?.images?.[0]?.url || '',
      quantity: item.quantity,
      priceShown,
    });
  }

  // Recompute gifts for submitted lines only; deselected products never qualify.
  const rewards = await calculateOfferRewards(selectedItems, userId, pricesByProduct);
  for (const reward of rewards) enquiryItems.push({ productId: reward.productId._id, variantId: reward.variantId, variantName: reward.variantName, productName: `${reward.productId.name} (Free reward · ${reward.offerName})`, sku: reward.productId.sku, productImageUrl: reward.productId.images?.[0]?.url || '', quantity: reward.quantity, priceShown: 0, isReward: true, offerId: reward.offerId, offerName: reward.offerName });

  // Snapshot the store's configured destination, never a client-supplied payee.
  let paymentDestination;
  if (payload.paymentMethod) {
    const settings = await FooterContent.findOne({ isActive: true }).lean();
    const account = (settings?.bankAccounts || []).find(row => payload.paymentMethod === 'upi' ? row.upiId : row.accountNumber);
    if (account) paymentDestination = payload.paymentMethod === 'upi' ? { upiId: account.upiId, accountName: account.accountName } : { accountName: account.accountName, bankName: account.bankName, accountNumber: account.accountNumber, ifscCode: account.ifscCode };
  }

  // 8. Generate unique enquiryNumber
  const enquiryNumber = await generateUniqueEnquiryNumber(userType);

  // 9. Create Enquiry record with initial status 'new'
  let enquiry;
  try { const submission = await createProductEnquiry({
    source: whatsapp ? 'whatsapp' : 'storefront',
    ...(whatsapp ? { requestId: payload.requestId } : {}),
    enquiryNumber,
    userId,
    contactName,
    companyName,
    contactEmail,
    contactPhone,
    whatsappNumber,
    deliveryAddress,
    shippingMethod: payload.shippingMethod,
    paymentMethod: payload.paymentMethod,
    paymentReference: payload.paymentReference,
    paymentDestination,
    userType,
    items: enquiryItems,
    message,
    status: 'new',
    notes: [],
    notifiedViaEmail: false,
    syncedToGoogleSheet: false,
  });
    enquiry = submission.enquiry;
    if (!submission.created) return enquiry;

  } catch (error) {
    if (whatsapp && error.code === 11000) {
      const existing = await Enquiry.findOne({ userId, requestId: payload.requestId });
      if (existing) return existing;
    }
    throw error;
  }
  await adminArrivalService.publish(enquiry);
  // WhatsApp leads are persisted before the chat opens; the cart remains intact.
  if (whatsapp) return enquiry;

  const footer = await FooterContent.findOne({ isActive: true }).lean();
  const addressText = [deliveryAddress.line1, deliveryAddress.line2, deliveryAddress.city, deliveryAddress.state, deliveryAddress.pincode].filter(Boolean).join(', ');
  const itemsText = enquiryItems
    .map((item) => `${item.productName} — Qty ${item.quantity} × ₹${item.priceShown} = ₹${item.quantity * item.priceShown}`)
    .join('\n');
  const adminText = `Enquiry: ${enquiryNumber}\nName: ${accountIdentity(enquiry).label}\nEmail: ${contactEmail}\nPhone: ${contactPhone}\nAddress: ${addressText}\nShipping: ${SHIPPING_METHODS[enquiry.shippingMethod] || "Not specified"}\nPayment method: ${PAYMENT_METHODS[enquiry.paymentMethod] || "Not specified"}\nPayment reference: ${enquiry.paymentReference || "Not supplied"} (unverified)\n\nProducts:\n${itemsText}\n\nMessage: ${message || '-'}`;
  const emailJobs = [];
  if (footer?.email) {
    emailJobs.push(emailService.sendEmail({ to: footer.email, subject: `New enquiry ${enquiryNumber}`, text: adminText }));
  }
  if (contactEmail) {
    emailJobs.push(emailService.sendEmail({
      to: contactEmail,
      subject: `We received your enquiry ${enquiryNumber}`,
      text: `Hello ${accountIdentity(enquiry).label},\n\nYour enquiry has been received. Our team will contact you shortly.\n\n${itemsText}`,
    }));
  }
  if (emailJobs.length) {
    const results = await Promise.allSettled(emailJobs);
    enquiry.notifiedViaEmail = results.some((result) => result.status === 'fulfilled');
    await enquiry.save();
    results.filter((result) => result.status === 'rejected').forEach((result) => {
      console.error('[EnquiryService] Email notification failed silently:', result.reason?.message || result.reason);
    });
  }

  // 10. Remove only the submitted products; unselected cart items stay available.
  cart.items = cart.items.filter((item) => !(selectedIds.has(productLineKey(item.productId, item.variantId)) || selectedIds.has(String(item.productId))));
  await cart.save();

  // 11. Attempt Google Sheets Sync (Isolated operation; does not throw or break enquiry creation if sync fails)
  await googleSheetsService.syncEnquiryToSheet(enquiry);

  // 12. Populate and return enquiry record

  return await enquiry.populate([
    { path: 'userId', select: 'fullName email phone role accountStatus dealerProfileId', populate: { path: 'dealerProfileId', select: 'companyName' } },
    { path: 'assignedTo', select: 'fullName email phone role' },
    { path: 'notes.adminId', select: 'fullName email phone role' },
    { path: 'customerReplies.adminId', select: 'fullName email role' },
    {
      path: 'items.productId',
      select: 'sku name categoryId description images specifications isFeatured isActive standardPrice',
      populate: { path: 'categoryId', select: 'name slug isActive' },
    },
  ]);
};

/**
 * Get paginated list of enquiries for authenticated customer/dealer
 */
export const getMyEnquiries = async (userId, query = {}) => {
  const { page = 1, limit = 20, status, userType, search, sortBy = 'createdAt', sortOrder = 'desc' } = query;

  const filter = { userId };
  if (query.recordKind) filter.enquiryType = query.recordKind === 'order' ? {$nin:['out-of-stock','on-demand']} : {$in:['out-of-stock','on-demand']};
  if (status) {
    filter.status = status;
  }
  if (userType) {
    filter.userType = userType;
  }
  if (search) {
    filter.$or = ['enquiryNumber','dispatch.invoiceNumber','dispatch.docketNumber'].map(field=>({[field]:new RegExp(escapeRegex(search),'i')}));
  }

  const skip = (page - 1) * limit;

  const totalItems = await Enquiry.countDocuments(filter);
  const enquiries = await Enquiry.find(filter)
    .select('-notes')
    .populate([
      { path: 'userId', select: 'fullName email phone role accountStatus dealerProfileId', populate: { path: 'dealerProfileId', select: 'companyName' } },
      { path: 'assignedTo', select: 'fullName email phone role' },
      { path: 'customerReplies.adminId', select: 'fullName email role' },
      {
        path: 'items.productId',
        select: 'sku name categoryId description images specifications isFeatured isActive standardPrice',
        populate: { path: 'categoryId', select: 'name slug isActive' },
      },
    ])
    .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return {
    enquiries,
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
 * Get single enquiry owned by authenticated user
 */
export const getMyEnquiryById = async (userId, enquiryId) => {
  const enquiry = await Enquiry.findById(enquiryId).select('-notes').populate([
    { path: 'userId', select: 'fullName email phone role accountStatus dealerProfileId', populate: { path: 'dealerProfileId', select: 'companyName' } },
    { path: 'assignedTo', select: 'fullName email phone role' },
    { path: 'customerReplies.adminId', select: 'fullName email role' },
    {
      path: 'items.productId',
      select: 'sku name categoryId description images specifications isFeatured isActive standardPrice',
      populate: { path: 'categoryId', select: 'name slug isActive' },
    },
  ]);

  if (!enquiry) {
    throw new AppError('Enquiry not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  if (enquiry.userId._id.toString() !== userId.toString()) {
    throw new AppError('Enquiry not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  return enquiry;
};

/**
 * List all enquiries across all users (Admin only)
 */
export const listAllEnquiries = async (query = {}) => {
  const { page = 1, limit = 20, status, userType, search, userId, sortBy = 'createdAt', sortOrder = 'desc' } = query;

  const filter = {};
  if (query.recordKind === 'order') filter.enquiryType = { $nin:['out-of-stock','on-demand'] };
  if (query.recordKind === 'availability') filter.enquiryType = { $in:['out-of-stock','on-demand'] };
  if (query.allowedUserTypes) filter.userType = { $in:query.allowedUserTypes };
  if (query.source) filter.source = query.source === 'storefront' ? { $ne: 'whatsapp' } : 'whatsapp';
  if (status) {
    filter.status = status;
  }
  if (userType) filter.userType = query.allowedUserTypes && !query.allowedUserTypes.includes(userType) ? { $in:[] } : userType;
  if (userId) {
    filter.userId = userId;
  }

  if (search) {
    const safeSearch = escapeRegex(search);
    const firms = await DealerProfile.find({ companyName: new RegExp(safeSearch, 'i') }).select('userId').lean();
    const matchingUsers = await User.find({
      $or: [
        { _id: { $in: firms.map(firm => firm.userId) }, role: 'dealer' },
        { fullName: new RegExp(safeSearch, 'i') },
        { name: new RegExp(safeSearch, 'i') },
        { email: new RegExp(safeSearch, 'i') },
        { phone: new RegExp(safeSearch, 'i') },
      ],
    }).select('_id').lean();

    const searchOr = [
      { enquiryNumber: new RegExp(safeSearch, 'i') },
      { contactName: new RegExp(safeSearch, 'i') },
      { companyName: new RegExp(safeSearch, 'i') },
      { contactEmail: new RegExp(safeSearch, 'i') },
      { contactPhone: new RegExp(safeSearch, 'i') },
      { whatsappNumber: new RegExp(safeSearch, 'i') },
      { message: new RegExp(safeSearch, 'i') },
      { 'items.productName': new RegExp(safeSearch, 'i') },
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

  const totalItems = await Enquiry.countDocuments(filter);
  const enquiries = await Enquiry.find(filter)
    .populate([
      { path: 'userId', select: 'fullName email phone role accountStatus dealerProfileId', populate: { path: 'dealerProfileId', select: 'companyName' } },
      { path: 'assignedTo', select: 'fullName email phone role' },
      { path: 'notes.adminId', select: 'fullName email phone role' },
      { path: 'customerReplies.adminId', select: 'fullName email role' },
      {
        path: 'items.productId',
        select: 'sku name categoryId description images specifications isFeatured isActive standardPrice',
        populate: { path: 'categoryId', select: 'name slug isActive' },
      },
    ])
    .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  return {
    enquiries,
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
 * Get any enquiry by ID (Admin only)
 */
export const getEnquiryById = async (enquiryId) => {
  const enquiry = await Enquiry.findById(enquiryId).populate([
    { path: 'userId', select: 'fullName email phone role accountStatus dealerProfileId', populate: { path: 'dealerProfileId', select: 'companyName' } },
    { path: 'assignedTo', select: 'fullName email phone role' },
    { path: 'notes.adminId', select: 'fullName email phone role' },
    { path: 'customerReplies.adminId', select: 'fullName email role' },
    {
      path: 'items.productId',
      select: 'sku name categoryId description images specifications isFeatured isActive standardPrice',
      populate: { path: 'categoryId', select: 'name slug isActive' },
    },
  ]);

  if (!enquiry) {
    throw new AppError('Enquiry not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  return enquiry;
};

/**
 * Update enquiry status, append internal note history, or assign owner (Admin only)
 */
export const updateEnquiryStatus = async (enquiryId, updateData = {}, adminUserId) => {
  const { status, note, adminNote, customerReply, assignedTo } = updateData;
  let enquiry;
  let oldStatus;
  const session = await mongoose.startSession();
  try {
    // Status, stock quantities and the deduction marker commit together. MongoDB
    // retries concurrent writes against fresh records, avoiding double deduction.
    await session.withTransaction(async () => {
      enquiry = await Enquiry.findById(enquiryId).session(session);
      if (!enquiry) throw new AppError('Enquiry not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
      oldStatus = canonicalEnquiryStatus(enquiry.status);
      enquiry.status = oldStatus;
      if (status && status !== oldStatus) {
        if (!POS_ENABLED && !['out-of-stock','on-demand'].includes(enquiry.enquiryType) && invoiceRequiredForStatus(status)) {
          const missing = assertOrderInvoice(enquiry);
          if (missing) throw new AppError(missing, 400, 'INVOICE_REQUIRED');
        }
        const allowed = allowedAdminStatusTransitions(enquiry);
        if (!allowed.includes(status)) {
          throw new AppError(`Invalid status transition from '${oldStatus}' to '${status}'`, HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
        }
        enquiry.status = status;
      }

      if (POS_ENABLED && status === 'completed' && enquiry.deliveryNoteIds?.length && oldStatus !== 'completed') {
        const { PosSale } = await import('../models/PosSale.js');
        const notes = await PosSale.find({ sourceEnquiryId: enquiry._id, documentType: 'delivery-note', status: 'completed' }).session(session).lean();
        const sent = new Map();
        for (const doc of notes) for (const item of doc.items) { const key = productLineKey(item.productId, item.variantId); sent.set(key, (sent.get(key) || 0) + item.quantity - (item.returnedQuantity || 0)); }
        const ordered = enquiry.items.reduce((totals,item) => { const key=productLineKey(item.productId,item.variantId); totals.set(key,(totals.get(key)||0)+item.quantity); return totals; }, new Map());
        if ([...ordered].some(([key,quantity]) => (sent.get(key) || 0) < quantity)) throw new AppError('Dispatch the remaining ordered items before completing this order.', 409, 'PARTIAL_DELIVERY');
      }
      const noteText = note || adminNote;
      if (noteText?.trim()) {
        enquiry.notes.push({ adminId: adminUserId, note: noteText.trim(), createdAt: new Date() });
      }
      if (customerReply?.trim()) {
        enquiry.customerReplies.push({ adminId: adminUserId, message: customerReply.trim(), createdAt: new Date() });
      }
      if (assignedTo) {
        const adminUser = await User.findById(assignedTo).session(session);
        if (!adminUser || adminUser.role !== 'admin') {
          throw new AppError('Please assign an existing admin user.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
        }
        enquiry.assignedTo = assignedTo;
      }

      // Only a new transition into Completed fulfils the order. Historical
      // completed enquiries are never deducted retrospectively.
      if (status === 'completed' && oldStatus !== 'completed' && !enquiry.stockDeductedAt && !['out-of-stock', 'on-demand'].includes(enquiry.enquiryType)) {
        const quantities = new Map();
        for (const item of enquiry.items) {
          const productId = String(item.productId);
          const key = productLineKey(productId, item.variantId);
          const quantity = (quantities.get(key)?.quantity || 0) + item.quantity;
          if (!Number.isSafeInteger(quantity) || quantity <= 0) {
            throw new AppError('Cannot complete an enquiry with invalid item quantities.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR);
          }
          quantities.set(key, { productId, variantId: item.variantId, quantity, name: item.productName });
        }
        if (!quantities.size) throw new AppError('No product items to complete.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST);
        const deductedAt = new Date();
        for (const item of quantities.values()) {
          const productId = item.productId;
          const change = item.variantId ? variantStockChange(productId, item.variantId, -item.quantity) : {
            filter: { _id: productId, 'variants.0': { $exists: false }, stockQuantity: { $gte: item.quantity } }, update: stockUpdate(-item.quantity, deductedAt),
          };
          const product = await Product.findOneAndUpdate(change.filter, change.update, { new: true, runValidators: true, session });
          if (!product) {
            const existing = await Product.findById(productId).session(session);
            const message = existing
              ? `Cannot complete: ${item.name} needs ${item.quantity} units; current stock is ${existing.stockQuantity || 0}. Restock the product first.`
              : `Cannot complete: ${item.name} has been removed from the catalog.`;
            throw new AppError(message, HTTP_STATUS.CONFLICT, ERROR_CODES.BAD_REQUEST);
          }
        }
        enquiry.stockDeductedAt = deductedAt;
      }
      await enquiry.save({ session });
    });
  } finally {
    await session.endSession();
  }
  enquiry.$session(null);

  if (customerReply?.trim()) {
    try {
      await pushService.sendToUser(enquiry.userId, { title: 'New response to your enquiry', body: `Our team replied to ${enquiry.enquiryNumber}. Tap to view the response.`,
        data: { type: 'enquiry-reply', enquiryId: String(enquiry._id), replyCount: String(enquiry.customerReplies.length), link: `/account/enquiries/${enquiry._id}`, sound: 'default' } });
    } catch (error) { console.error('[EnquiryService] Reply push failed:', error.message); }
  }

  // 4. Attempt WhatsApp status update notification (Isolated operation; does not throw if fails)
  if (status && oldStatus !== status) {
    try {
      await whatsAppService.sendEnquiryStatusUpdatedNotification(enquiry, oldStatus, status);
    } catch (err) {
      console.error('[EnquiryService] WhatsApp status update notification failed silently:', err.message);
    }
  }

  return await enquiry.populate([

    { path: 'userId', select: 'fullName email phone role accountStatus dealerProfileId', populate: { path: 'dealerProfileId', select: 'companyName' } },
    { path: 'assignedTo', select: 'fullName email phone role' },
    { path: 'notes.adminId', select: 'fullName email phone role' },
    { path: 'customerReplies.adminId', select: 'fullName email role' },
    {
      path: 'items.productId',
      select: 'sku name categoryId description images specifications isFeatured isActive standardPrice',
      populate: { path: 'categoryId', select: 'name slug isActive' },
    },
  ]);
};


export const createAvailabilityEnquiry = async (userId, { productId, variantId, message }) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError('User account not found', 404, ERROR_CODES.NOT_FOUND);
  const products = await validateProductsAndCategoriesActive([productId]);
  const baseProduct = products.get(String(productId));
  const onDemand = baseProduct.isOnDemand === true;
  const product = onDemand && !variantId ? baseProduct : resolveVariant(baseProduct, variantId);
  if (!onDemand && product.stockStatus !== 'out-of-stock' && getAvailableStock(product) !== 0) throw new AppError('This product is available. Add it to your cart for an order enquiry.', 409, ERROR_CODES.CONFLICT);
  const { enquiry, created } = await createProductEnquiry({
    enquiryType: onDemand ? 'on-demand' : 'out-of-stock', enquiryNumber: await generateUniqueEnquiryNumber(user.role === 'dealer' ? 'dealer' : 'customer'), userId,
    companyName: user.role === 'dealer' ? (await DealerProfile.findOne({ userId: user._id }))?.companyName || '' : '',
    contactName: user.fullName || user.name || 'Customer', contactEmail: user.email || '', contactPhone: user.phone || '', whatsappNumber: '',
    userType: user.role === 'dealer' ? 'dealer' : user.role === 'installer' ? 'installer' : 'customer', message: message.trim(), status: 'new',
    items: [{ productId, variantId: variantId || null, variantName: product.variant || '', productName: product.name, sku: product.sku || '',
      productImageUrl: product.images?.[0]?.url || '', modelNumber: product.modelNumber || '', quantity: 1, priceShown: 0 }],
  });
  if (created) await adminArrivalService.publish(enquiry);
  return enquiry;
};

export const addCustomerEnquiryMessage = async (userId, enquiryId, message) => {
  const enquiry = await Enquiry.findOneAndUpdate({ _id: enquiryId, userId }, { $push: { customerMessages: { message: message.trim(), createdAt: new Date() } } }, { new: true, runValidators: true }).select('-notes');
  if (!enquiry) throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
  return enquiry;
};

export const markEnquiryRepliesRead = async (userId, enquiryId, replyCount) => {
  const enquiry = await Enquiry.findOne({ _id: enquiryId, userId }).select('customerReplies');
  if (!enquiry) throw new AppError('Enquiry not found', 404, ERROR_CODES.NOT_FOUND);
  const count = Math.min(replyCount, enquiry.customerReplies?.length || 0);
  await Enquiry.updateOne({ _id: enquiryId, userId }, { $max: { lastReadReplyCount: count } });
  return { readReplyCount: count };
};

export const createWhatsAppOrderLead = async (userId, payload) => {
  const enquiry = await createEnquiryFromCart(userId, payload, { source: 'whatsapp' });
  const footer = await FooterContent.findOne({ isActive: true }).lean();
  return { enquiry, whatsappUrl: buildWhatsAppOrderLink(enquiry, footer?.whatsappNumbers?.[0]?.number || footer?.whatsappNumber || '8769959424') };
};

// Reorder adds current purchasable lines atomically, preserving the existing cart.
// Prices, stock, variants and per-product limits are rechecked; gifts are recalculated.
export const reorderOwnOrder = async(userId,id) => {
  const order=await Enquiry.findOne({_id:id,userId,enquiryType:{$nin:['out-of-stock','on-demand']}}).lean();
  if(!order)throw new AppError('Order not found.',404,'NOT_FOUND');
  const session=await mongoose.startSession();
  try {await session.withTransaction(async()=>{
    let cart=await Cart.findOne({userId}).session(session);
    if(!cart)cart=new Cart({userId,items:[]});
    for(const item of order.items.filter(item=>!item.isReward)){
      const base=await validateProductsAndCategoriesActive([item.productId]);
      const product=resolveVariant(base.get(String(item.productId)),item.variantId);
      const total=cart.items.filter(line=>String(line.productId)===String(item.productId)).reduce((sum,line)=>sum+line.quantity,0)+item.quantity;
      assertProductPurchaseLimit(product,total);
      const line=cart.items.find(line=>productLineKey(line.productId,line.variantId)===productLineKey(item.productId,item.variantId));
      const quantity=(line?.quantity||0)+item.quantity;
      assertQuantityAvailable(product,quantity);
      if(quantity>1000)throw new AppError('Reorder exceeds the maximum cart quantity.',400,'VALIDATION_ERROR');
      // Use the same single-product price resolver as regular add-to-cart.
      const {calculateApplicablePrice}=await import('./cart.service.js');
      const price=await calculateApplicablePrice(userId,product);
      if(line){line.quantity=quantity;line.priceSnapshot=price;}
      else cart.items.push({productId:item.productId,variantId:item.variantId,quantity,priceSnapshot:price});
    }
    await cart.save({session});
  });}finally{await session.endSession();}
  const {getCart}=await import('./cart.service.js');return getCart(userId);
};
