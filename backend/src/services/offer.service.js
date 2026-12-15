import { Offer } from '../models/Offer.js';
import { Product } from '../models/Product.js';
import { getPublicCategories } from './catalog.service.js';
import { offerIsLive, eligibleOfferQuantity, offerRewardQuantity } from '../../../shared/offerRewards.js';
import { resolveVariant, productLineKey } from '../utils/productVariants.js';
export const liveOfferFilter = (now = new Date()) => ({ isActive: true, $and: [
  { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
  { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
] });
export const offerProductFilter = offer => offer.eligibility === 'brand'
  ? { brandId: offer.brandId, ...((offer.categoryIds || []).length ? { $or: [{ categoryId: { $in: offer.categoryIds } }, { categoryIds: { $in: offer.categoryIds } }] } : {}) }
  : { _id: { $in: offer.productIds } };
// Rewards are derived, never trusted from client input or stored as editable cart lines.
export async function calculateOfferRewards(lines) {
  if (!lines.length) return [];
  const offers = await Offer.find(liveOfferFilter()).sort({ createdAt: 1, _id: 1 }).lean();
  if (!offers.length) return [];
  const products = await Product.find({ _id: { $in: [...lines.map(line => line.productId?._id || line.productId), ...offers.map(offer => offer.rewardProductId)] } }).lean();
  const byId = new Map(products.map(product => [String(product._id), product]));
  const activeCategories = new Set((await getPublicCategories()).map(row => String(row._id)));
  const paid = lines.filter(line => {
    const product = byId.get(String(line.productId?._id || line.productId));
    if (!product || !activeCategories.has(String(product.categoryId))) return false;
    try { const selected = resolveVariant(product, line.variantId); return selected.stockQuantity >= line.quantity && selected.stockStatus !== 'out-of-stock'; } catch { return false; }
  });
  const allocated = new Map();
  for (const line of lines) { const key = productLineKey(line.productId, line.variantId); allocated.set(key, (allocated.get(key) || 0) + line.quantity); }
  const rewards = [];
  for (const offer of offers) {
    if (!offerIsLive(offer)) continue;
    const quantity = offerRewardQuantity(offer, eligibleOfferQuantity(offer, paid, byId));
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
