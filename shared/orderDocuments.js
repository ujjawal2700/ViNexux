// Manual fulfilment is independent of the preserved/paused POS system.
export const orderProductIds = order => [...new Set((order.items || []).filter(item => !item.isReward).map(item => String(item.productId?._id || item.productId)))];
export const assertOrderInvoice = order => {
  const invoices = (order.orderDocuments || []).filter(doc => doc.kind === 'invoice');
  if (invoices.some(doc => !doc.productIds?.length)) return '';
  const covered = new Set(invoices.flatMap(doc => (doc.productIds || []).map(String)));
  return orderProductIds(order).every(id => covered.has(id)) && invoices.length ? '' : 'Upload an invoice covering every ordered product before closing this order. Builty is optional.';
};
// Paperwork can be added at any stage, but an invoice is only mandatory when an
// order is closed. Every other status change (including reopening) is free.
export const invoiceRequiredForStatus = status => status === 'closed';
