import { productLineKey } from '../../../shared/productVariants.js';
import { withoutStorefrontPrices } from '../../../shared/storefrontPricing';
import { getMaximumCartLineQuantity, getAvailableStock } from '../utils/inventory';

const STORAGE_KEY = 'vinexus_guest_cart';

const read = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    const items = Array.isArray(parsed) ? parsed.map(({ priceSnapshot: _price, price: _legacyPrice, ...item }) => ({
      ...item,
      productId: item.productId && typeof item.productId === 'object'
        ? withoutStorefrontPrices(item.productId) : item.productId,
    })) : [];
    if (JSON.stringify(items) !== JSON.stringify(parsed)) localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return items;
  } catch {
    return [];
  }
};

const write = (items) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  const cart = { items, itemCount: items.length, totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0) };
  window.dispatchEvent(new CustomEvent('cart-updated', { detail: { cart } }));
  return cart;
};

export const guestCartService = {
  getCart: () => ({ items: read() }),
  getItems: read,
  addItem(product, quantity = 1) {
    const productId = String(product?._id || product?.id || '');
    if (!productId) return this.getCart();
    if (product.offerOnly) throw new Error('This product is available only as an offer reward.');
    if (product?.stockStatus === 'out-of-stock' || getAvailableStock(product) === 0) throw new Error('Out-of-stock products cannot be added to the cart.');
    const items = read();
    const existing = items.find((item) => productLineKey(item.productId, item.variantId) === productLineKey(productId, product._variantId));
    const maximum = getMaximumCartLineQuantity(product, items);
    if (maximum < 1) throw new Error('The purchase limit for this product has been reached.');
    if (existing) existing.quantity = Math.min(maximum, existing.quantity + quantity);
    else items.push({ variantId: product._variantId || null, productId: withoutStorefrontPrices(product), quantity: Math.min(maximum, quantity) });
    return write(items);
  },
  updateItem(productId, quantity) {
    const items = read();
    return write(items.map(item => {
      if (productLineKey(item.productId, item.variantId) !== String(productId)) return item;
      const maximum = getMaximumCartLineQuantity(item.productId, items, item.variantId);
      if (maximum < 1) throw new Error('The purchase limit for this product has been reached.');
      return { ...item, quantity: Math.min(maximum, Math.max(1, quantity)) };
    }));
  },
  removeItem(productId) {
    return write(read().filter((item) => productLineKey(item.productId, item.variantId) !== String(productId)));
  },
  clear: () => write([]),
};

export default guestCartService;
