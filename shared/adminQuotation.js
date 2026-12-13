export const ADMIN_QUOTATION_STATUSES = ['open', 'sent', 'closed'];
export function calculateManualQuotation(items, gstRate, state, sellerState) {
  const lines = items.map((line, index) => ({ ...line, key: `manual-${index}`,
    amount: Math.round(line.unitPrice * 100) * line.quantity / 100 }));
  const subtotalPaise = lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  const taxPaise = lines.reduce((sum, line) => sum + Math.round(Math.round(line.amount * 100) * gstRate / 100), 0);
  const totalPaise = Math.round((subtotalPaise + taxPaise) / 100) * 100;
  if (!Number.isSafeInteger(totalPaise) || totalPaise > 10000000000) throw new Error('Quotation total cannot exceed ₹10,00,00,000.');
  const interstate = String(state).toLowerCase() !== String(sellerState).toLowerCase();
  return { manual: true, lines, count: lines.reduce((sum, line) => sum + line.quantity, 0), priced: true, reasons: [], issues: [], gstRate,
    subtotal: subtotalPaise / 100, cgst: interstate ? 0 : Math.round(taxPaise / 2) / 100,
    sgst: interstate ? 0 : (taxPaise - Math.round(taxPaise / 2)) / 100, igst: interstate ? taxPaise / 100 : 0,
    roundOff: (totalPaise - subtotalPaise - taxPaise) / 100, total: totalPaise / 100 };
}


// Build links from product identities; quotations never accept arbitrary destination URLs.
export function quotationProductPath(line) {
  const productId = String(line?.productId?._id || line?.productId || '');
  if (!/^[a-f\d]{24}$/i.test(productId)) return '';
  const variantId = String(line?.variantId || '');
  return `/products/${productId}${/^[a-f\d]{24}$/i.test(variantId) ? `?variant=${variantId}` : ''}`;
}
