export const POS_SELLER_DEFAULTS = {
  name: 'VI NEXUS', address: '1162, Dadwara, Kota Rajasthan', gstin: '08CQQPM3652N1Z1',
  state: 'Rajasthan', stateCode: '08', email: 'vinexus2024@gmail.com', phone: '',
  invoicePrefix: 'VI', accountHolder: 'VI NEXUS', bankName: 'BOB BANK CURRENT A/C (832)',
  accountNumber: '42660200000832', branch: 'STATION ROAD KOTA RAJ.', ifsc: 'BARB0STAKOT',
  jurisdiction: 'KOTA', declarations: [
    'Goods once sold will not be taken back',
    "Warranty is subject to manufacture's term & conditions.",
    'No warranty on burn & broken.',
    'If Payment will not be made, then Interest @18%p.a will be Charged.',
  ],
};

export const money = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
export const toPaise = value => Math.round((Number(value) + Number.EPSILON) * 100);

// All amounts cross the rounding boundary in integer paise. The server
// recalculates this from validated inputs; browser totals are previews only.
export function calculatePosBill(items, { taxMode = 'inclusive', interstate = false, roundOff = true, additionalCharges = [], freight = { amount: 0, gstRate: null }, billDiscount = { type: 'amount', value: 0 }, showBillDiscountOnInvoice = false } = {}) {
  let lines = items.map(item => {
    const originalAmount = toPaise(item.unitPrice) * item.quantity;
    const gross = Math.round(originalAmount * (1 - item.discountPercent / 100));
    const taxable = taxMode === 'inclusive' ? Math.round(gross / (1 + item.gstRate / 100)) : gross;
    const tax = taxMode === 'inclusive' ? gross - taxable : Math.round(taxable * item.gstRate / 100);
    const cgst = interstate ? 0 : taxMode === 'exclusive' ? Math.round(taxable * item.gstRate / 200) : Math.round(tax / 2);
    const sgst = interstate ? 0 : taxMode === 'exclusive' ? cgst : tax - cgst;
    const finalTax = interstate ? tax : cgst + sgst;
    return { ...item, originalAmount: originalAmount / 100, discountAmount: (originalAmount - gross) / 100,
      taxable: taxable / 100, cgst: cgst / 100, sgst: sgst / 100,
      igst: interstate ? tax / 100 : 0, lineTotal: (taxable + finalTax) / 100,
      taxableUnitRate: taxMode === 'inclusive' ? item.unitPrice / (1 + item.gstRate / 100) : item.unitPrice };
  });
  const base = field => lines.reduce((total, line) => total + toPaise(line[field]), 0);
  const freightRate = Number(freight.gstRate) || 0;
  // Stored invoices without a mode were GST-inclusive. Keep their snapshots stable.
  const freightMode = freight.taxMode || (freight.netAmount !== undefined ? 'inclusive' : 'exclusive');
  const freightBase = toPaise(freight.amount || 0);
  const freightGross = freightMode === 'inclusive' ? freightBase : freightBase + Math.round(freightBase * freightRate / 100);
  const freightTax = gross => {
    const taxable = Math.round(gross / (1 + freightRate / 100)), tax = gross - taxable;
    const cgst = interstate ? 0 : Math.round(tax / 2);
    return { taxable: taxable / 100, cgst: cgst / 100, sgst: interstate ? 0 : (tax - cgst) / 100, igst: interstate ? tax / 100 : 0 };
  };
  const freightBefore = freightTax(freightGross);
  const beforeBillDiscount = { subtotal: money(base('taxable') / 100 + freightBefore.taxable), cgst: money(base('cgst') / 100 + freightBefore.cgst), sgst: money(base('sgst') / 100 + freightBefore.sgst), igst: money(base('igst') / 100 + freightBefore.igst) };
  const charges = additionalCharges.map(charge => ({ label: String(charge.label || '').trim(), amount: money(Number(charge.amount) || 0) }));
  const weights = [...lines.map(line => toPaise(line.lineTotal)), ...charges.map(charge => toPaise(charge.amount)), freightGross];
  const grossTotal = weights.reduce((sum, value) => sum + value, 0);
  const requestedDiscount = billDiscount.type === 'percent' ? Math.round(grossTotal * (Number(billDiscount.value) || 0) / 100) : toPaise(Number(billDiscount.value) || 0);
  const discount = Math.max(0, Math.min(grossTotal, requestedDiscount));
  // Largest-remainder allocation preserves every paise across tax rates and
  // untaxed charges. Returns use the final discounted value of each item.
  const shares = weights.map(weight => grossTotal ? Number(BigInt(discount) * BigInt(weight) / BigInt(grossTotal)) : 0);
  const remainder = discount - shares.reduce((sum, value) => sum + value, 0);
  weights.map((weight, index) => ({ index, fraction: grossTotal ? Number(BigInt(discount) * BigInt(weight) % BigInt(grossTotal)) : 0 }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index).slice(0, remainder).forEach(({ index }) => shares[index]++);
  lines = lines.map((line, index) => {
    const allocated = shares[index];
    if (!allocated) return { ...line, billDiscountAmount: 0 };
    const net = toPaise(line.lineTotal) - allocated;
    const taxable = Math.round(net / (1 + line.gstRate / 100)), tax = net - taxable;
    const cgst = interstate ? 0 : Math.round(tax / 2), sgst = interstate ? 0 : tax - cgst;
    return { ...line, billDiscountAmount: allocated / 100, taxable: taxable / 100, cgst: cgst / 100,
      sgst: sgst / 100, igst: interstate ? tax / 100 : 0, lineTotal: net / 100 };
  });
  const finalCharges = charges.map((charge, index) => ({ ...charge, billDiscountAmount: shares[lines.length + index] / 100, netAmount: (toPaise(charge.amount) - shares[lines.length + index]) / 100 }));
  const sum = key => lines.reduce((total, line) => total + toPaise(line[key]), 0);
  const freightDiscount = shares[lines.length + charges.length] || 0;
  const finalFreight = { amount: freightBase / 100, taxMode: freightMode, grossAmount: freightGross / 100, gstRate: freight.gstRate ?? null, hsn: '996511', billDiscountAmount: freightDiscount / 100, netAmount: (freightGross - freightDiscount) / 100, ...freightTax(freightGross - freightDiscount) };
  const subtotal = sum('taxable') + toPaise(finalFreight.taxable), cgst = sum('cgst') + toPaise(finalFreight.cgst), sgst = sum('sgst') + toPaise(finalFreight.sgst), igst = sum('igst') + toPaise(finalFreight.igst);
  const chargesTotal = finalCharges.reduce((sum, charge) => sum + toPaise(charge.netAmount), 0);
  const beforeRounding = subtotal + cgst + sgst + igst + chargesTotal;
  const total = roundOff ? Math.round(beforeRounding / 100) * 100 : beforeRounding;
  const groups = new Map();
  for (const line of [...lines, ...(freightGross ? [finalFreight] : [])]) {
    const key = `${line.hsn}|${line.gstRate}`;
    const group = groups.get(key) || { hsn: line.hsn, gstRate: line.gstRate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    for (const field of ['taxable', 'cgst', 'sgst', 'igst']) group[field] = money(group[field] + line[field]);
    groups.set(key, group);
  }
  return { freight: finalFreight, additionalCharges: finalCharges, additionalChargesTotal: chargesTotal / 100, billDiscount, billDiscountAmount: discount / 100,
    showBillDiscountOnInvoice, beforeBillDiscount, totalBeforeBillDiscount: grossTotal / 100,
    items: lines, taxGroups: [...groups.values()], itemsTotal: sum('originalAmount') / 100,
    discountTotal: sum('discountAmount') / 100, subtotal: subtotal / 100, cgst: cgst / 100,
    sgst: sgst / 100, igst: igst / 100, taxTotal: (cgst + sgst + igst) / 100,
    roundOffAmount: (total - beforeRounding) / 100, total: total / 100,
    totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0) };
}

const small = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function words(n) {
  if (n < 20) return small[n];
  if (n < 100) return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${small[n % 10]}` : ''}`;
  for (const [value, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']]) {
    if (n >= value) return `${words(Math.floor(n / value))} ${label}${n % value ? ` ${words(n % value)}` : ''}`;
  }
  return '';
}
export function amountInWords(value) {
  const paise = toPaise(Math.abs(value));
  return `INR ${words(Math.floor(paise / 100))}${paise % 100 ? ` and ${words(paise % 100)} paise` : ''} Only`;
}

export const financialYear = (date = new Date()) => {
  const india = new Date(new Date(date).getTime() + 330 * 60000);
  const year = india.getUTCFullYear() - (india.getUTCMonth() < 3 ? 1 : 0);
  return `${String(year).slice(-2)}-${String(year + 1).slice(-2)}`;
};

export function buildPosWhatsAppLink(sale, invoiceUrl) {
  const digits = String(sale.customer.whatsappNumber || sale.customer.phone).replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  const text = `Hello ${sale.customer.name},\n\nThank you for shopping with ${sale.seller.name}.\nInvoice: ${sale.invoiceNumber}\nTotal: INR ${sale.total.toFixed(2)}\n${sale.items.map(item => `${item.productName} x ${item.quantity}`).join('\n')}\n\nView / download your invoice (verify your mobile number):\n${invoiceUrl}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}


export function validatePosAdjustments(input) {
  const issues = [];
  if (input.freight) {
    if (!Number.isFinite(input.freight.amount) || input.freight.amount < 0 || input.freight.amount > 100000000 || Math.abs(input.freight.amount * 100 - Math.round(input.freight.amount * 100)) > 0.00001) issues.push({ path: 'freight.amount', message: 'Enter non-negative freight charges with up to two decimal places.' });
    if (input.freight.amount > 0 && (!Number.isFinite(input.freight.gstRate) || input.freight.gstRate < 0 || input.freight.gstRate > 100)) issues.push({ path: 'freight.gstRate', message: 'Enter the GST rate for freight charges.' });
  }
  const charges = input.additionalCharges || [];
  if (!Array.isArray(charges) || charges.length > 20) return [{ path: 'additionalCharges', message: 'Use up to 20 additional charges.' }];
  charges.forEach((charge, index) => {
    if (!String(charge.label || '').trim() || String(charge.label).length > 100) issues.push({ path: `additionalCharges.${index}.label`, message: 'Enter a charge name of up to 100 characters.' });
    if (!Number.isFinite(charge.amount) || charge.amount < 0 || charge.amount > 100000000 || Math.abs(charge.amount * 100 - Math.round(charge.amount * 100)) > 0.00001) issues.push({ path: `additionalCharges.${index}.amount`, message: 'Enter a non-negative amount with up to two decimal places.' });
  });
  const discount = input.billDiscount || { type: 'amount', value: 0 };
  if (!['amount', 'percent'].includes(discount.type) || !Number.isFinite(discount.value) || discount.value < 0 || (discount.type === 'percent' && discount.value > 100)) issues.push({ path: 'billDiscount.value', message: 'Enter a valid discount amount or percentage from 0 to 100.' });
  if (!issues.length && discount.type === 'amount') {
    const before = calculatePosBill(input.items || [], { ...input, billDiscount: { type: 'amount', value: 0 }, roundOff: false }).total;
    if (toPaise(discount.value) > toPaise(before)) issues.push({ path: 'billDiscount.value', message: 'The discount cannot exceed the bill total.' });
  }
  return issues;
}
