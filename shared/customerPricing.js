import { applyDealerDiscount } from './dealerDiscount.js';

// This controls rates only. Never derive a user role or bill type from it.
export const customerPricing = user => ({
  showDealerPrices: user?.role === 'customer' && user.showDealerPrices === true,
  customerDiscountPercent: user?.role === 'customer' && user.showDealerPrices === true ? user.customerDiscountPercent || 0 : 0,
});

export const posProductPrice = (product, billType = 'b2c', pricing = {}) => {
  const dealerRate = product.dealerPrice > 0 ? product.dealerPrice : product.standardPrice;
  if (billType === 'b2b') return dealerRate;
  return pricing.showDealerPrices === true
    ? applyDealerDiscount(dealerRate, pricing.customerDiscountPercent || 0)
    : product.standardPrice;
};
