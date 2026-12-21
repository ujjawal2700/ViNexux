// Keep public eligible-product listings consistent with reward qualification.
export const offerProductFilter = offer => {
  if (offer.eligibility === 'all') return {};
  if (offer.eligibility === 'products') return { _id: { $in: offer.productIds } };
  if (offer.eligibility === 'brand-products') return { brandId:offer.brandId, _id:{ $in:offer.productIds } };
  return { brandId:offer.brandId, ...(offer.categoryIds?.length ? { $or:[{categoryId:{$in:offer.categoryIds}},{categoryIds:{$in:offer.categoryIds}}] } : {}) };
};
