import { Offer } from '../models/Offer.js';
import { Product } from '../models/Product.js';
import { getPublicCategories } from './catalog.service.js';
import { offerIsLive, eligibleOfferQuantity, eligibleOfferValue, offerRewardQuantity } from '../../../shared/offerRewards.js';
import { resolveVariant, productLineKey } from '../utils/productVariants.js';
import { getPurchaseLimit } from '../../../shared/purchaseLimits.js';
export const liveOfferFilter = (now = new Date()) => ({ isActive: true, $and: [
  { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
  { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
] });
export { offerProductFilter } from '../utils/offerEligibility.js';
// Rewards are derived, never trusted from client input or stored as editable cart lines.
export async function calculateOfferRewards(lines, userId, applicablePrices) {
  if (!lines.length) return [];
  const offers = await Offer.find(liveOfferFilter()).sort({ createdAt: 1, _id: 1 }).lean();
  if (!offers.length) return [];
  const products = await Product.find({ _id: { $in: [...lines.map(line => line.productId?._id || line.productId), ...offers.map(offer => offer.rewardProductId)] } }).lean();
  const byId = new Map(products.map(product => [String(product._id), product]));
  const grouped = new Map();
  const productQuantities = new Map();
  for (const line of lines.filter(line => !line.isReward)) {
    const id = String(line.productId?._id || line.productId), key = productLineKey(line.productId,line.variantId);
    productQuantities.set(id,(productQuantities.get(id) || 0) + line.quantity);
    grouped.set(key,{productId:line.productId,variantId:line.variantId,quantity:(grouped.get(key)?.quantity || 0) + line.quantity});
  }
  const activeCategories = new Set((await getPublicCategories()).map(row => String(row._id)));
  const paid = [...grouped.values()].filter(line => {
    const product = byId.get(String(line.productId?._id || line.productId));
    if (!product || !activeCategories.has(String(product.categoryId))) return false;
    if (productQuantities.get(String(product._id)) > Math.min(getPurchaseLimit(product),product.isLowStock ? 5 : 1000)) return false;
    try { const selected = resolveVariant(product, line.variantId); return selected.stockQuantity >= line.quantity && selected.stockStatus !== 'out-of-stock'; } catch { return false; }
  });
  const allocated = new Map();
  let prices = applicablePrices || new Map();
  if (userId && !applicablePrices && offers.some(offer => offer.qualificationType === 'value')) {
    const { calculateApplicablePrices } = await import('./cart.service.js');
    prices = await calculateApplicablePrices(userId, paid.map(line => resolveVariant(byId.get(String(line.productId?._id || line.productId)), line.variantId)));
  }
  for (const line of lines) { const key = productLineKey(line.productId, line.variantId); allocated.set(key, (allocated.get(key) || 0) + line.quantity); }
  const rewards = [];
  for (const offer of offers) {
    if (!offerIsLive(offer)) continue;
    const qualifying = offer.qualificationType === 'value' ? (userId ? eligibleOfferValue(offer, paid, byId, prices) : 0) : eligibleOfferQuantity(offer, paid, byId);
    const quantity = offerRewardQuantity(offer, qualifying);
    if (!quantity) continue;
    const product = byId.get(String(offer.rewardProductId));
    if (!product || !product.isActive || !activeCategories.has(String(product.categoryId))) continue;
    let reward; try { reward = resolveVariant(product, offer.rewardVariantId); } catch { continue; }
    const key = productLineKey(product._id, offer.rewardVariantId);
    if (reward.stockStatus === 'out-of-stock' || reward.stockQuantity < (allocated.get(key) || 0) + quantity) continue;
    allocated.set(key, (allocated.get(key) || 0) + quantity);
    rewards.push({ offerId: String(offer._id), offerName: offer.name, isReward: true, productId: { _id: product._id, name: reward.name, images: reward.images, sku: reward.sku }, variantId: offer.rewardVariantId || null, variantName: reward.variant || '', quantity, priceSnapshot: 0 });
  }
  return rewards;
}
