import { productLineKey } from '../../../shared/productVariants.js';
import { getProductHsnCode } from '../../../shared/productHsn.js';

// Both manual catalogue clicks and scanner results use the same stock checks.
export function addPosProduct(draft, product, unitPrice) {
  const key = productLineKey(product._id, product.variantId);
  const existing = draft.items.find(item => productLineKey(item.productId, item.variantId) === key);
  const quantity = Number(existing?.quantity || 0) + 1;
  if (quantity > product.stockQuantity) return { error: `${product.name}: only ${product.stockQuantity} in stock.` };
  if (existing) {
    return { draft: { ...draft, items: draft.items.map(item => productLineKey(item.productId, item.variantId) === key
      ? { ...item, quantity, stockQuantity: product.stockQuantity } : item) } };
  }
  const spec = pattern => product.specifications?.find(row => pattern.test(row.key))?.value || '';
  const gstRate = Number.parseFloat(spec(/^gst(?:\s*rate)?$/i));
  return { draft: { ...draft, items: [...draft.items, {
    productId: product._id, variantId: product.variantId || null, variantName: product.variant || '',
    productName: product.name, sku: product.sku, modelNumber: product.modelNumber,
    quantity: 1, unitPrice, standardPrice: product.standardPrice, dealerPrice: product.dealerPrice ?? product.standardPrice,
    stockQuantity: product.stockQuantity, discountPercent: 0, gstRate: Number.isFinite(gstRate) ? gstRate : 18,
    hsn: getProductHsnCode(product), unit: 'NOS', serialNumbers: [],
  }] } };
}
