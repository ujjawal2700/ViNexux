import { money } from '../../../shared/posBilling.js';
import { posDocumentDate } from '../../../shared/posDates.js';
import { productLineKey } from '../../../shared/productVariants.js';
import { refundMethodLabel } from '../../../shared/posReturns.js';

const refundDetails = entries => entries.length ? entries.map(entry => `${refundMethodLabel(entry.method)} | INR ${Number(entry.amount).toFixed(2)} | ${new Date(entry.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST${entry.reference ? ` | Ref: ${entry.reference}` : ''}`).join('\n') : 'None recorded';
export const returnReportRows = sale => (sale.returns || []).map(entry => {
  const refunds = sale.refunds || [];
  const linked = refunds.filter(refund => refund.creditNoteNumber === entry.creditNoteNumber || refund.requestId === entry.requestId);
  const other = refunds.filter(refund => !refund.creditNoteNumber && !(sale.returns || []).some(returned => returned.requestId === refund.requestId));
  const earlier = (sale.returns || []).slice(0, (sale.returns || []).indexOf(entry));
  const lines = entry.items.map(item => {
    const original = sale.items.find(line => productLineKey(line.productId, line.variantId) === productLineKey(item.productId, item.variantId));
    const previousQuantity = earlier.reduce((sum, returned) => sum + returned.items.filter(prior => productLineKey(prior.productId, prior.variantId) === productLineKey(item.productId, item.variantId)).reduce((n, prior) => n + prior.quantity, 0), 0);
    const quantity = original?.quantity || 1;
    const financial = Object.fromEntries(['taxable', 'cgst', 'sgst', 'igst', 'lineTotal', 'discountAmount', 'billDiscountAmount'].map(key => [key, money(money((original?.[key] || 0) * (previousQuantity + item.quantity) / quantity) - money((original?.[key] || 0) * previousQuantity / quantity))]));
    // Absorb component rounding into taxable so each return line reconciles.
    financial.taxable = money(financial.lineTotal - financial.cgst - financial.sgst - financial.igst);
    return { ...original, ...financial, quantity: item.quantity, serials: (item.serialNumbers || []).join(', ') };
  });
  const sum = field => money(lines.reduce((total, line) => total + (line[field] || 0), 0));
  return {
    invoiceDate: posDocumentDate(sale), billType: sale.billType || 'b2c', status: sale.status,
    email: sale.customer.email || '', whatsappNumber: sale.customer.whatsappNumber || '',
    address: sale.customer.address || '', city: sale.customer.city || '', state: sale.customer.state || '', pincode: sale.customer.pincode || '',
    taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), igst: sum('igst'), quantity: sum('quantity'),
    goodsTotal: sum('lineTotal'), adjustment: money(entry.amount - sum('lineTotal')), lines,
    invoiceTotal: sale.total, paidAmount: sale.paidAmount, balanceDue: sale.balanceDue,
    invoiceNumber: sale.invoiceNumber, creditNoteNumber: entry.creditNoteNumber, createdAt: entry.createdAt,
    customerName: sale.customer.name, phone: sale.customer.phone, gstin: sale.customer.gstin || '',
    amount: entry.amount, reason: entry.reason,
    items: entry.items.map(item => {
      const line = sale.items.find(product => productLineKey(product.productId, product.variantId) === productLineKey(item.productId, item.variantId));
      return `${line?.productName || item.productId}${line?.variantName ? ` (${line.variantName})` : ''} | SKU: ${line?.sku || '-'} | Model: ${line?.modelNumber || line?.model || '-'} | Qty: ${item.quantity}`;
    }).join('\n'),
    linkedRefunds: refundDetails(linked), otherRefunds: refundDetails(other),
    invoiceRefunded: Math.round(refunds.reduce((total, refund) => total + refund.amount, 0) * 100) / 100,
    refundDue: sale.refundDue || 0,
    refundStatus: sale.refundDue > 0 ? 'Refund pending on invoice' : refunds.length ? 'Invoice refund settled' : 'No cash refund due; credit adjusted',
  };
});
