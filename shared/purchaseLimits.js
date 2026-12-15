import { productLineKey } from './productVariants.js';
export const DEFAULT_PURCHASE_LIMIT = 30;
export const getPurchaseLimit = product => {
  const value = Number(product?.purchaseLimit);
  return Number.isSafeInteger(value) && value >= 1 && value <= 1000 ? value : DEFAULT_PURCHASE_LIMIT;
};
export const otherVariantQuantity = (product, items = [], variantId = product?._variantId || product?.variantId) => {
  const id = String(product?._id || product?.id || '');
  const key = productLineKey(id, variantId);
  return items.reduce((sum, item) => String(item.productId?._id || item.productId) === id && productLineKey(item.productId, item.variantId) !== key ? sum + Number(item.quantity || 0) : sum, 0);
};
