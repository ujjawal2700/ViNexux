// Pure eligibility calculation shared by the cart and submission service.
export const offerIsLive = (offer, now = Date.now()) => offer.isActive === true &&
  (!offer.startsAt || new Date(offer.startsAt).getTime() <= now) &&
  (!offer.endsAt || new Date(offer.endsAt).getTime() > now);
export const eligibleOfferQuantity = (offer, lines, products) => lines.reduce((total, line) => {
  if (line.isReward) return total;
  const id = String(line.productId?._id || line.productId);
  const product = products.get(id);
  if (id === String(offer.rewardProductId) || !product || product.isActive === false || product.offerOnly === true) return total;
  const eligible = offer.eligibility === 'brand'
    ? String(product.brandId?._id || product.brandId) === String(offer.brandId) &&
      (!(offer.categoryIds || []).length || [product.categoryId, ...(product.categoryIds || [])].some(category => offer.categoryIds.some(id => String(id) === String(category?._id || category))))
    : (offer.productIds || []).some(value => String(value) === id);
  return eligible ? total + Number(line.quantity || 0) : total;
}, 0);
export const offerRewardQuantity = (offer, eligibleQuantity) => eligibleQuantity < offer.minimumQuantity ? 0 :
  (offer.repeatReward ? Math.floor(eligibleQuantity / offer.minimumQuantity) : 1) * offer.rewardQuantity;
