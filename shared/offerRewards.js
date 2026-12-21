import { productLineKey } from './productVariants.js';
// Pure eligibility calculation shared by the cart and submission service.
export const offerIsLive = (offer, now = Date.now()) => offer.isActive === true &&
  (!offer.startsAt || new Date(offer.startsAt).getTime() <= now) &&
  (!offer.endsAt || new Date(offer.endsAt).getTime() > now);
const idOf = value => String(value?._id || value);
export const offerProductEligible = (offer, product) => {
  if (!product || product.isActive === false || product.offerOnly === true || (offer.qualificationType !== 'value' && idOf(product) === idOf(offer.rewardProductId))) return false;
  const selected = (offer.productIds || []).some(id => idOf(id) === idOf(product));
  const brand = idOf(product.brandId) === idOf(offer.brandId);
  if (offer.eligibility === 'all') return true;
  if (offer.eligibility === 'brand-products') return brand && selected;
  if (offer.eligibility === 'brand') return brand && (!(offer.categoryIds || []).length ||
    [product.categoryId, ...(product.categoryIds || [])].some(category => offer.categoryIds.some(id => idOf(id) === idOf(category))));
  return selected;
};
const eligibleLines = (offer, lines, products) => lines.filter(line => { const product = products.get(idOf(line.productId)); return !line.isReward && product && offerProductEligible(offer, { ...product, _id:idOf(line.productId) }); });
export const eligibleOfferQuantity = (offer, lines, products) => eligibleLines(offer, lines, products).reduce((total,line) => total + Number(line.quantity || 0), 0);
// Prices must come from the server's current account pricing, never client totals.
export const eligibleOfferValue = (offer, lines, products, prices) => eligibleLines(offer, lines, products).reduce((cents,line) => {
  const price = prices.get(productLineKey(line.productId,line.variantId));
  return cents + (Number.isFinite(price) && price > 0 ? Math.round(price * 100) * Number(line.quantity || 0) : 0);
}, 0) / 100;
export const offerRewardQuantity = (offer, eligible) => {
  const valueBased = offer.qualificationType === 'value';
  const threshold = valueBased ? Math.round(Number(offer.minimumValue) * 100) : Number(offer.minimumQuantity);
  const total = valueBased ? Math.round(eligible * 100) : eligible;
  if (!Number.isFinite(threshold) || threshold <= 0 || !Number.isFinite(total) || total < threshold) return 0;
  return (offer.repeatReward ? Math.floor(total / threshold) : 1) * offer.rewardQuantity;
};
export const offerThresholdLabel = offer => offer.qualificationType === 'value'
  ? `₹${Number(offer.minimumValue || 0).toLocaleString('en-IN', { maximumFractionDigits:2 })}`
  : `${offer.minimumQuantity} units`;
