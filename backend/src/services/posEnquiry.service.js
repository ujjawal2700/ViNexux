import { posProductPrice } from '../../../shared/customerPricing.js';
import { getProductHsnCode } from '../../../shared/productHsn.js';
import { Enquiry } from '../models/Enquiry.js';
import { PosSale } from '../models/PosSale.js';
import { Product } from '../models/Product.js';
import { posCustomerService } from './posCustomer.service.js';
import { resolveVariant } from '../utils/productVariants.js';
import { productLineKey } from '../../../shared/productVariants.js';
import { INDIA_GST_STATE_CODES } from '../../../shared/indiaGstStates.js';
import { normalizePhoneNumber } from '../utils/phone.util.js';
import { AppError } from '../utils/AppError.js';

// Read-only handoff: preparing a bill never changes the order or reserves stock.
export async function prepareEnquiryBill(id, adminId) {
  const order = await Enquiry.findById(id).lean();
  if (!order || !['whatsapp', 'storefront', undefined].includes(order.source)) throw new AppError('Order not found.', 404, 'NOT_FOUND');
  if (['out-of-stock', 'on-demand'].includes(order.enquiryType)) throw new AppError('Availability enquiries cannot be sent to billing.', 400, 'VALIDATION_ERROR');
  if (order.posSaleId) return { orderId: String(order._id), orderNumber: order.enquiryNumber, invoiceId: String(order.posSaleId) };
  if ((order.stockDeductedAt || order.status === 'completed') && !order.deliveryNoteIds?.length) throw new AppError('This order has already been fulfilled. Use its existing invoice or create a separate sale.', 409, 'ORDER_FULFILLED');
  if (!order.items?.length) throw new AppError('This order has no products to bill.', 400, 'VALIDATION_ERROR');
  const dispatched = new Map();
  if (order.deliveryNoteIds?.length) {
    const notes = await PosSale.find({ sourceEnquiryId: order._id, documentType: 'delivery-note', status: 'completed' }).lean();
    for (const note of notes) for (const item of note.items) { const key = productLineKey(item.productId, item.variantId); dispatched.set(key, (dispatched.get(key) || 0) + item.quantity - (item.returnedQuantity || 0)); }
  }
  const billType = order.userType === 'dealer' ? 'b2b' : 'b2c';
  const lookup = await posCustomerService.lookup(order.contactPhone, adminId, billType);
  const saved = lookup.customer || {};
  const address = order.deliveryAddress || {};
  const state = address.state || saved.state || '';
  const customer = { ...saved, name: order.contactName || saved.name || '', phone: normalizePhoneNumber(order.contactPhone),
    whatsappNumber: normalizePhoneNumber(order.whatsappNumber || saved.whatsappNumber || order.contactPhone),
    email: order.contactEmail || saved.email || '', address: [address.line1, address.line2].filter(Boolean).join(', ') || saved.address || '',
    city: address.city || saved.city || '', state, stateCode: INDIA_GST_STATE_CODES[state] || '', pincode: address.pincode || saved.pincode || '', gstin: saved.gstin || '' };
  const products = await Product.find({ _id: { $in: order.items.map(item => item.productId) }, isActive: true }).lean();
  const byId = new Map(products.map(product => [String(product._id), product]));
  const lines = new Map();
  // Billing uses one stock line per product/variant. Fold the free quantity into
  // a proportional discount, preserving the exact paid total and total stock.
  const grouped = new Map();
  for (const item of order.items) {
    const original=byId.get(String(item.productId));
    if (!original) throw new AppError(`${item.productName || 'An ordered product'} is unavailable. Restore it before sending this order to billing.`,409,'PRODUCT_UNAVAILABLE');
    const price=Number.isFinite(item.priceShown)?item.priceShown:posProductPrice(resolveVariant(original,item.variantId),billType,lookup.pricing);
    const key=productLineKey(item.productId,item.variantId);
    const group=grouped.get(key) || { ...item, quantity:0, freeQuantity:0, paidTotal:0, paidPrice:null };
    if (!item.isReward && group.paidPrice !== null && group.paidPrice !== price) throw new AppError('This order has conflicting prices for the same product. Review the order before billing.',409,'PRICE_CONFLICT');
    if (!item.isReward) group.paidPrice=price;
    group.quantity+=item.quantity;
    group.freeQuantity+=item.isReward?item.quantity:0;
    group.paidTotal+=item.quantity*price;
    grouped.set(key,group);
  }
  for (const [key, originalItem] of grouped) {
    const quantity=originalItem.quantity-(dispatched.get(key)||0);
    if(quantity<=0) continue;
    const original=byId.get(String(originalItem.productId));
    if(!original) throw new AppError(`${originalItem.productName || 'An ordered product'} is unavailable. Restore it before sending this order to billing.`,409,'PRODUCT_UNAVAILABLE');
    const product=resolveVariant(original,originalItem.variantId);
    const unitPrice=originalItem.paidPrice ?? 0;
    const discountPercent=unitPrice>0 ? Math.max(0,Math.min(100,(1-originalItem.paidTotal/(originalItem.quantity*unitPrice))*100)) : 0;
    lines.set(key,{ productId:String(original._id),variantId:originalItem.variantId?String(originalItem.variantId):null,variantName:product.variant || originalItem.variantName || '',
      productName:product.name+(originalItem.freeQuantity?` (${originalItem.freeQuantity} free reward units in original order)`:''),sku:product.sku,modelNumber:product.modelNumber || '',quantity,unitPrice,discountPercent,
      standardPrice:product.standardPrice,dealerPrice:product.dealerPrice ?? product.standardPrice,stockQuantity:product.stockQuantity,gstRate:18,hsn:getProductHsnCode(product),unit:'NOS',serialNumbers:[],serialInput:'' });
  }
  if (!lines.size && order.deliveryNoteIds?.length) return { orderId: String(order._id), orderNumber: order.enquiryNumber, deliveryNoteId: String(order.deliveryNoteIds[0]) };
  return { orderId: String(order._id), orderNumber: order.enquiryNumber,
    draft: { ...(order.deliveryNoteIds?.length ? { documentType: 'delivery-note' } : {}), sourceEnquiryId: String(order._id), billType, customer, pricing: lookup.pricing, items: [...lines.values()], delivery: {}, taxMode: 'inclusive', roundOff: true, notes: `${order.source === 'whatsapp' ? 'WhatsApp order' : 'Enquiry'} ${order.enquiryNumber}` },
    customerKnown: lookup.found || lookup.verified || false };
}
