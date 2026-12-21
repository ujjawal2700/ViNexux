import { calculateOfferRewards } from './offer.service.js';
import { getPurchaseLimit } from '../../../shared/purchaseLimits.js';
import { applyDealerDiscount } from '../../../shared/dealerDiscount.js';
import { applyInstallerPriceIncrease } from '../../../shared/installerPricing.js';
import { getInstallerPriceIncreasePercent } from './installerPricing.service.js';
import { hasVariants, resolveVariant, productLineKey } from '../utils/productVariants.js';
import { Cart } from '../models/Cart.js';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { User } from '../models/User.js';
import { DealerProfile } from '../models/DealerProfile.js';
import { DealerPricing } from '../models/DealerPricing.js';
import { AppError } from '../utils/AppError.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

const LOW_STOCK_MAX_ORDER = 5;

export const getAvailableStock = (product) => {
  if (product?.stockQuantity !== undefined && product?.stockQuantity !== null) {
    const parsed = Number(product.stockQuantity);
    if (Number.isFinite(parsed)) return Math.max(0, Math.floor(parsed));
  }
  const stockSpecification = product?.specifications?.find((specification) =>
    /^(stock|inventory)$/i.test(String(specification?.key || '').trim())
  );
  if (!stockSpecification) return null;
  const parsed = Number(stockSpecification.value);
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : null;
};

export const assertProductPurchaseLimit = (product, quantity) => {
  const limit = Math.min(getPurchaseLimit(product), product.isLowStock ? LOW_STOCK_MAX_ORDER : 1000);
  if (quantity > limit) throw new AppError(`Maximum ${limit} units of this product per enquiry, across all variants.`, 400, 'PURCHASE_LIMIT_EXCEEDED');
};

export const assertQuantityAvailable = (product, quantity) => {
  const availableStock = getAvailableStock(product);
  if (product?.stockStatus === 'out-of-stock' || availableStock === 0) {
    throw new AppError('This product is out of stock. Send an availability enquiry instead.', HTTP_STATUS.CONFLICT, ERROR_CODES.BAD_REQUEST);
  }
  if (availableStock !== null) {
    if (quantity > availableStock) {
      throw new AppError(
        'The requested quantity cannot be added to this enquiry.',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }
  }
  if (product.isLowStock === true && quantity > LOW_STOCK_MAX_ORDER) {
    throw new AppError(
      'Low-stock products are limited to 5 units per enquiry.',
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.BAD_REQUEST
    );
  }
  assertProductPurchaseLimit(product, quantity);
};

/**
 * Validate that product exists, is active, and belongs to an active category
 */
export const validateProductAndCategoryActive = async (productId) => {
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  if (product.isActive === false || product.offerOnly === true) {
    throw new AppError(
      'Product is currently inactive and cannot be added to cart',
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.BAD_REQUEST
    );
  }

  const category = await Category.findById(product.categoryId);
  if (!category || category.isActive === false) {
    throw new AppError(
      'Product belongs to an inactive category and cannot be added to cart',
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.BAD_REQUEST
    );
  }

  return product;
};

/**
 * Batch form of validateProductAndCategoryActive: same checks and messages,
 * reported for the first failing id in order. Returns products keyed by id.
 */
export const validateProductsAndCategoriesActive = async (productIds) => {
  const products = await Product.find({ _id: { $in: productIds } });
  const productById = new Map(products.map((product) => [String(product._id), product]));
  const categories = await Category.find({ _id: { $in: products.map((product) => product.categoryId).filter(Boolean) } })
    .select('isActive')
    .lean();
  const categoryById = new Map(categories.map((category) => [String(category._id), category]));

  for (const productId of productIds) {
    const product = productById.get(String(productId));
    if (!product) {
      throw new AppError('Product not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
    }
    if (product.isActive === false || product.offerOnly === true) {
      throw new AppError(
        'Product is currently inactive and cannot be added to cart',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }
    const category = categoryById.get(String(product.categoryId));
    if (!category || category.isActive === false) {
      throw new AppError(
        'Product belongs to an inactive category and cannot be added to cart',
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.BAD_REQUEST
      );
    }
  }
  return productById;
};

/**
 * Calculate applicable price based on user role and approval status:
 * - Approved dealer -> DealerPricing or product.dealerPrice (fallback to standardPrice)
 * - Selected customer -> product.dealerPrice (fallback to standardPrice)
 * - Other customers / Pending Dealer / Rejected Dealer -> product.standardPrice
 * Customer discounts apply to the selected customer base price.
 */
export const calculateApplicablePrices = async (userId, products) => {
  const prices = new Map();
  const fallbackPrice = (product) => product.standardPrice || 0;
  if (!products.length) return prices;

  const user = await User.findById(userId).select('role showDealerPrices +customerDiscountPercent').lean();
  let dealerProfile = null;
  if (user?.role === 'dealer') {
    dealerProfile = await DealerProfile.findOne({ userId }).select('_id status organisationType +dealerDiscountPercent').lean();
  }

  prices.installer = user?.role === 'installer';
  if (prices.installer) {
    for (const product of products) prices.set(productLineKey(product._id, product._variantId), product.installerPrice > 0 ? product.installerPrice : fallbackPrice(product));
    return prices;
  }
  prices.customerDiscountPercent = user?.role === 'customer' ? user.customerDiscountPercent || 0 : 0;
  prices.approvedDealer = dealerProfile?.status === 'approved';
  prices.customerDealerPrices = user?.role === 'customer' && user.showDealerPrices === true;
  if (dealerProfile?.status !== 'approved') {
    for (const product of products) prices.set(productLineKey(product._id, product._variantId), applyDealerDiscount(prices.customerDealerPrices && product.dealerPrice > 0 ? product.dealerPrice : fallbackPrice(product), prices.customerDiscountPercent));
    return prices;
  }

  const installerPercent = dealerProfile.organisationType === 'Installer' ? await getInstallerPriceIncreasePercent() : 0;
  prices.installerPriceIncreasePercent = installerPercent;
  prices.dealerDiscountPercent = dealerProfile.dealerDiscountPercent || 0;
  const customPricing = await DealerPricing.find({
    dealerId: dealerProfile._id,
    productId: { $in: products.map((product) => product._id) },
    isActive: true,
  }).select('productId price').lean();
  const customPriceByProduct = new Map(customPricing.map((row) => [String(row.productId), row.price]));

  for (const product of products) {
    const customPrice = product._variantId ? undefined : customPriceByProduct.get(String(product._id));
    if (customPrice !== undefined && customPrice !== null) prices.set(productLineKey(product._id, product._variantId), customPrice);
    else if (product.dealerPrice !== undefined && product.dealerPrice > 0) prices.set(productLineKey(product._id, product._variantId), product.dealerPrice);
    else prices.set(productLineKey(product._id, product._variantId), applyDealerDiscount(fallbackPrice(product), prices.customerDiscountPercent));
  }
  for (const [key, price] of prices) prices.set(key, applyDealerDiscount(applyInstallerPriceIncrease(price, installerPercent), prices.dealerDiscountPercent));
  return prices;
};

export const calculateApplicablePrice = async (userId, product) => {
  const prices = await calculateApplicablePrices(userId, [product]);
  return prices.get(productLineKey(product._id, product._variantId));
};

/**
 * Helper to populate and format cart response object with priceSnapshot
 */
const formatPopulatedCart = async (cart, userId) => {
  if (!cart) {
    return {
      _id: null,
      userId,
      items: [],
      itemCount: 0,
      totalQuantity: 0,
    };
  }

  // Always refresh stored prices from current database state. A dealer
  // approval/rejection/revocation or an admin price edit therefore applies
  // on the next cart read without trusting an older snapshot.
  let pricingChanged = false;
  const products = await Product.find({ _id: { $in: (cart.items || []).map((item) => item.productId) } })
    .select('standardPrice dealerPrice installerPrice variants')
    .lean();
  const selectedProducts = (cart.items || []).flatMap(item => {
    const product = products.find(row => String(row._id) === String(item.productId));
    if (!product) return [];
    try { return [resolveVariant(product, item.variantId, { includeInactive: true })]; } catch { return []; }
  });
  const currentPrices = await calculateApplicablePrices(userId, selectedProducts);
  for (const item of cart.items || []) {
    const currentPrice = currentPrices.get(productLineKey(item.productId, item.variantId));
    if (currentPrice === undefined) continue;
    if (item.priceSnapshot !== currentPrice) {
      item.priceSnapshot = currentPrice;
      pricingChanged = true;
    }
  }
  if (pricingChanged) await cart.save();

  await cart.populate({
    path: 'items.productId',
    select: 'sku name categoryId brandId description images specifications isFeatured isActive standardPrice dealerPrice installerPrice stockQuantity stockStatus isLowStock purchaseLimit modelNumber variants',
    populate: [
      {
        path: 'categoryId',
        select: 'name slug parentId isActive',
      },
      {
        path: 'brandId',
        select: 'name slug logo',
      },
    ],
  });

  // Filter valid items where the product actually exists in database
  const validItems = (cart.items || []).filter(
    (item) => item.productId && item.productId._id
  );

  // If orphan items existed (e.g. deleted products), clean them from DB
  if (validItems.length !== (cart.items || []).length) {
    cart.items = validItems;
    await cart.save();
  }

  const items = validItems.map(item => {
    const row = item.toObject ? item.toObject() : item;
    if (!row.variantId) return row;
    try { return { ...row, variantName: resolveVariant(row.productId, row.variantId, { includeInactive: true }).variant, productId: resolveVariant(row.productId, row.variantId, { includeInactive: true }) }; }
    catch { return { ...row, unavailable: true }; }
  });
  if (currentPrices.approvedDealer) for (const item of items) {
    const percent = currentPrices.installerPriceIncreasePercent;
    const price = currentPrices.get(productLineKey(item.productId, item.variantId));
    item.productId.dealerPrice = price;
    item.productId.applicablePrice = price;
    if (Array.isArray(item.productId.variants)) item.productId.variants = item.productId.variants.map(option => {
      const markedUp = applyDealerDiscount(applyInstallerPriceIncrease(option.dealerPrice > 0 ? option.dealerPrice : option.standardPrice, percent), currentPrices.dealerDiscountPercent);
      return { ...option, dealerPrice: markedUp, applicablePrice: markedUp };
    });
  }
  if (!currentPrices.approvedDealer) for (const item of items) {
    item.productId.applicablePrice = currentPrices.get(productLineKey(item.productId, item.variantId));
    delete item.productId.dealerPrice;
    if (Array.isArray(item.productId.variants)) item.productId.variants = item.productId.variants.map(({ dealerPrice: _private, ...option }) => ({ ...option, applicablePrice: currentPrices.installer ? (option.installerPrice > 0 ? option.installerPrice : option.standardPrice) : applyDealerDiscount(currentPrices.customerDealerPrices && _private > 0 ? _private : option.standardPrice, currentPrices.customerDiscountPercent) }));
  }
  if (!currentPrices.installer) for (const item of items) {
    delete item.productId.installerPrice;
    for (const option of item.productId.variants || []) delete option.installerPrice;
  }
  const rewards = await calculateOfferRewards(cart.items, userId, currentPrices);
  const itemCount = items.length;
  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const subtotal = items.reduce((sum, item) => {
    const price =
      item.priceSnapshot !== undefined
        ? item.priceSnapshot
        : (item.productId?.standardPrice || 0);
    return sum + price * (item.quantity || 1);
  }, 0);

  return {
    _id: cart._id,
    userId: cart.userId,
    items,
    rewards,
    itemCount,
    totalQuantity,
    subtotal,
    updatedAt: cart.updatedAt,
  };
};

/**
 * Add item to authenticated user's cart with priceSnapshot
 */
export const addToCart = async (userId, productId, quantity = 1, variantId) => {
  const product = resolveVariant(await validateProductAndCategoryActive(productId), variantId);
  assertQuantityAvailable(product, quantity);
  const priceSnapshot = await calculateApplicablePrice(userId, product);

  let cart = await Cart.findOne({ userId });
  if (!cart) {
    cart = new Cart({ userId, items: [] });
  }

  const totalForProduct = cart.items.filter(item => String(item.productId?._id || item.productId) === String(productId)).reduce((sum, item) => sum + item.quantity, 0);
  assertProductPurchaseLimit(product, totalForProduct + quantity);

  const existingItemIndex = cart.items.findIndex(
    (item) => productLineKey(item.productId, item.variantId) === productLineKey(productId, variantId)
  );

  if (existingItemIndex > -1) {
    const newQty = cart.items[existingItemIndex].quantity + quantity;
    assertQuantityAvailable(product, newQty);
    cart.items[existingItemIndex].quantity = Math.min(1000, newQty);
    cart.items[existingItemIndex].priceSnapshot = priceSnapshot;
  } else {
    assertQuantityAvailable(product, quantity);
    cart.items.push({
      productId,
      variantId: variantId || null,
      quantity: Math.min(1000, quantity),
      priceSnapshot,
    });
  }

  await cart.save();
  return await formatPopulatedCart(cart, userId);
};

/**
 * Get authenticated user's cart
 */
export const getCart = async (userId) => {
  const cart = await Cart.findOne({ userId });
  return await formatPopulatedCart(cart, userId);
};

/**
 * Update quantity for a specific product in user's cart
 */
export const updateCartItem = async (userId, productId, quantity, variantId) => {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    throw new AppError('Cart not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  const itemIndex = cart.items.findIndex(
    (item) => productLineKey(item.productId, item.variantId) === productLineKey(productId, variantId)
  );

  if (itemIndex === -1) {
    throw new AppError(
      'Product not found in user cart',
      HTTP_STATUS.NOT_FOUND,
      ERROR_CODES.NOT_FOUND
    );
  }

  const product = resolveVariant(await validateProductAndCategoryActive(productId), variantId);
  assertQuantityAvailable(product, quantity);

  const otherQuantity = cart.items.reduce((sum, item, index) => index !== itemIndex && String(item.productId?._id || item.productId) === String(productId) ? sum + item.quantity : sum, 0);
  assertProductPurchaseLimit(product, otherQuantity + quantity);
  cart.items[itemIndex].quantity = quantity;
  await cart.save();

  return await formatPopulatedCart(cart, userId);
};

/**
 * Remove specific product from user's cart
 */
export const removeCartItem = async (userId, productId, variantId) => {
  const cart = await Cart.findOne({ userId });
  if (!cart) {
    throw new AppError('Cart not found', HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  const itemIndex = cart.items.findIndex(
    (item) => productLineKey(item.productId, item.variantId) === productLineKey(productId, variantId)
  );

  if (itemIndex === -1) {
    throw new AppError(
      'Product not found in user cart',
      HTTP_STATUS.NOT_FOUND,
      ERROR_CODES.NOT_FOUND
    );
  }

  cart.items.splice(itemIndex, 1);
  await cart.save();

  return await formatPopulatedCart(cart, userId);
};

/**
 * Clear all items from user's cart
 */
export const clearCart = async (userId) => {
  const cart = await Cart.findOne({ userId });
  if (cart) {
    cart.items = [];
    await cart.save();
  }

  return await formatPopulatedCart(cart, userId);
};
