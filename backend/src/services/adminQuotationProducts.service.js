import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { calculateApplicablePrices } from './cart.service.js';
import { productLineKey, selectedVariantProduct } from '../../../shared/productVariants.js';
import { quotationProductPath } from '../../../shared/adminQuotation.js';
const literalRegex = value => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const identity = line => productLineKey(line.productId, line.variantId);

export async function searchQuotationProducts({ search, page = 1, limit = 20, userId }) {
  if (userId && !await User.exists({ _id: userId, role: { $in: ['customer', 'dealer', 'installer'] } })) throw new AppError('Customer account not found.', 404, 'NOT_FOUND');
  const fields = ['name', 'sku', 'modelNumber', 'model', 'option.name', 'option.sku', 'option.modelNumber', 'option.model'];
  const [result] = await Product.aggregate([
    { $match: { isActive: true } },
    { $set: { option: { $cond: [{ $gt: [{ $size: { $ifNull: ['$variants', []] } }, 0] }, '$variants', [null]] } } },
    { $unwind: { path: '$option', preserveNullAndEmptyArrays: true } },
    { $match: { 'option.isActive': { $ne: false }, $and: search.trim().split(/\s+/).slice(0, 10).map(word => ({ $or: fields.map(field => ({ [field]: literalRegex(word) })) })) } },
    { $sort: { name: 1, 'option.name': 1, _id: 1 } },
    { $facet: {
      total: [{ $count: 'count' }],
      products: [{ $skip: (page - 1) * limit }, { $limit: limit }, { $project: { name: 1, sku: 1, modelNumber: 1, model: 1, standardPrice: 1, dealerPrice: 1, installerPrice: 1, stockQuantity: 1, option: 1 } }],
    } },
  ]);
  const selected = (result?.products || []).map(({ option, ...product }) => option ? {
    ...product, _variantId: String(option._id), name: `${product.name} — ${option.name}`,
    sku: option.sku || product.sku, modelNumber: option.modelNumber || product.modelNumber,
    standardPrice: option.standardPrice, dealerPrice: option.dealerPrice, installerPrice: option.installerPrice, stockQuantity: option.stockQuantity,
  } : product);
  const prices = userId ? await calculateApplicablePrices(userId, selected) : null;
  const products = selected.map(product => {
    const line = { productId: String(product._id), variantId: product._variantId || null, name: product.name.slice(0, 250), sku: product.sku || '', modelNumber: product.modelNumber || '',
      stockQuantity: product.stockQuantity || 0, unitPrice: prices?.get(productLineKey(product._id, product._variantId)) ?? product.standardPrice ?? 0 };
    return { ...line, productPath: quotationProductPath(line) };
  });
  const total = result?.total?.[0]?.count || 0;
  return { products, pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export async function resolveQuotationProductLines(lines, previous = []) {
  const ids = [...new Set(lines.map(line => line.productId).filter(Boolean))];
  if (!ids.length) return lines.map(({ name, quantity, unitPrice }) => ({ name, quantity, unitPrice }));
  const products = await Product.find({ _id: { $in: ids } }).select('name sku modelNumber model isActive variants standardPrice').lean();
  const byId = new Map(products.map(product => [String(product._id), product]));
  const oldLines = new Map(previous.filter(line => line.productId).map(line => [identity(line), line]));
  return lines.map(line => {
    if (!line.productId) return { name: line.name, quantity: line.quantity, unitPrice: line.unitPrice };
    const product = byId.get(String(line.productId));
    const selected = product?.isActive !== false && product ? selectedVariantProduct(product, line.variantId) : null;
    const old = oldLines.get(identity(line));
    if (!selected && !old) throw new AppError('A selected product or variant is no longer available. Search and select it again, or use a custom item.', 400, 'VALIDATION_ERROR');
    // Existing quoted items retain their identity if later archived or deleted.
    const source = selected || old;
    return { name: source.name.slice(0, 250), quantity: line.quantity, unitPrice: line.unitPrice,
      productId: String(line.productId), variantId: line.variantId || null, sku: source.sku || '', modelNumber: source.modelNumber || '' };
  });
}
