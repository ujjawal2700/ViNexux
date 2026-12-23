// Column metadata is shared by the report table, PDF and Excel exports.
const col = (key, label, type = 'text') => ({ key, label, type });
const date = col('createdAt', 'Created (IST)', 'date');
const money = (key, label) => col(key, label, 'money');
const number = (key, label) => col(key, label, 'number');
const contact = [col('name', 'Name'), col('email', 'Email'), col('phone', 'Phone')];
const lead = [col('number', 'Lead number'), date, ...contact, col('whatsappNumber', 'WhatsApp number'), col('channel', 'B2B / B2C'), col('source', 'Source'), col('status', 'Status'), col('enquiryType', 'Enquiry type'), number('quantity', 'Quantity'), money('amount', 'Enquiry value'), col('items', 'Products / SKU'), col('message', 'Description'), col('assigned', 'Assigned to'), col('city', 'City'), col('state', 'State'), col('invoice', 'Invoice ID')];
const sale = [col('number', 'Bill number'), date, ...contact, col('gstin', 'Customer GSTIN'), col('address', 'Billing address'), col('channel', 'B2B / B2C'), col('status', 'Status'), col('paymentStatus', 'Payment status'), number('quantity', 'Quantity'), money('subtotal', 'Taxable value'), money('cgst', 'CGST'), money('sgst', 'SGST'), money('igst', 'IGST'), money('charges', 'Other charges'), money('discount', 'Discount'), money('amount', 'Bill total'), money('returned', 'Returned'), money('netSales', 'Net sales'), money('paid', 'Received'), money('balance', 'Balance due'), money('refundDue', 'Refund due'), col('paymentMethods', 'Payment methods'), col('items', 'Products / SKU'), col('city', 'City'), col('state', 'State')];
export const REPORT_DEFINITIONS = {
  products: { label: 'Products & stock', dateLabel: 'Product created', filters: ['active', 'stock', 'onDemand', 'categoryId', 'brandId'], totals: ['quantity', 'stockValue'], columns: [col('name', 'Product'), col('sku', 'SKU'), col('model', 'Model'), col('category', 'Category'), col('brand', 'Brand'), col('active', 'Active'), col('onDemand', 'On demand'), number('quantity', 'Stock units'), money('retailPrice', 'Customer price'), money('dealerPrice', 'Dealer price'), money('stockValue', 'Stock at retail value'), date, col('updatedAt', 'Updated (IST)', 'date')] },
  sales: { label: 'Sales register', dateLabel: 'Bill created', filters: ['billType', 'saleStatus', 'paymentStatus', 'paymentMethod', 'city', 'state', 'minAmount', 'maxAmount'], totals: ['amount', 'netSales', 'paid', 'balance', 'returned', 'refundDue'], columns: sale },
  'sale-items': { label: 'Sold product lines', dateLabel: 'Bill created', filters: ['billType', 'saleStatus', 'paymentStatus', 'productId', 'city', 'state'], totals: ['quantity', 'returnedQuantity', 'amount'], columns: [col('number', 'Bill'), date, col('name', 'Customer'), col('channel', 'B2B / B2C'), col('status', 'Bill status'), col('product', 'Product'), col('sku', 'SKU'), col('variant', 'Variant'), number('quantity', 'Sold units'), number('returnedQuantity', 'Returned units'), money('unitPrice', 'Unit price'), money('discount', 'Item discount'), money('tax', 'GST'), money('amount', 'Line value')] },
  enquiries: { label: 'Enquiry leads', dateLabel: 'Lead created', filters: ['billType', 'leadStatus', 'enquiryType', 'source', 'productId', 'assignedTo', 'city', 'state', 'minAmount', 'maxAmount'], totals: ['quantity', 'amount'], columns: lead },
  whatsapp: { label: 'Orders on WhatsApp', dateLabel: 'Order created', filters: ['billType', 'leadStatus', 'enquiryType', 'productId', 'assignedTo', 'city', 'state', 'minAmount', 'maxAmount'], totals: ['quantity', 'amount'], columns: lead },
  'delivery-notes': { label: 'Delivery notes', dateLabel: 'Note created', filters: ['billType', 'saleStatus', 'paymentStatus', 'city', 'state'], totals: ['quantity', 'amount'], columns: [...sale, col('invoice', 'Converted invoice ID')] },
  returns: { label: 'Sale returns', dateLabel: 'Return recorded', filters: ['billType', 'productId', 'city', 'state'], totals: ['quantity', 'amount'], columns: [col('number', 'Bill'), date, col('name', 'Customer'), col('phone', 'Phone'), col('channel', 'B2B / B2C'), col('reason', 'Reason'), number('quantity', 'Returned units'), money('amount', 'Return value'), col('items', 'Products')] },
  quotations: { label: 'CCTV quotations', dateLabel: 'Quote created', filters: ['quoteStatus', 'state', 'minAmount', 'maxAmount'], totals: ['amount'], columns: [col('number', 'Quotation'), date, ...contact, col('status', 'Status'), money('amount', 'Quoted total'), col('expiresAt', 'Expires (IST)', 'date'), col('location', 'Site location'), col('state', 'State'), col('systemType', 'System type'), col('requirement', 'Requirement'), col('message', 'Description')] },
  dealers: { label: 'Dealer accounts & KYC', dateLabel: 'Application created', filters: ['dealerStatus', 'city', 'state'], totals: [], columns: [...contact, col('company', 'Business'), col('status', 'KYC status'), col('city', 'City'), col('state', 'State'), col('gst', 'GSTIN'), date] },
  customers: { label: 'Customer accounts', dateLabel: 'Account created', filters: ['accountStatus', 'city', 'state'], totals: [], columns: [...contact, col('status', 'Account status'), col('city', 'City'), col('state', 'State'), col('verifiedPhone', 'Phone verified'), col('verifiedEmail', 'Email verified'), date] },
  categories: { label: 'Categories', dateLabel: 'Category created', filters: ['active'], totals: [], columns: [col('name', 'Category'), col('parent', 'Parent category'), col('active', 'Active'), date] },
  brands: { label: 'Brands', dateLabel: 'Brand created', filters: ['active'], totals: [], columns: [col('name', 'Brand'), col('active', 'Active'), date] },
};
export const REPORT_FILTER_OPTIONS = {
  billType: ['Bill type', [['b2b', 'B2B · Dealer'], ['b2c', 'B2C · Customer']]],
  active: ['Active state', [['true', 'Active'], ['false', 'Inactive']]],
  stock: ['Stock', [['in-stock', 'In stock'], ['out-of-stock', 'Out of stock'], ['low-stock', 'Low stock (1–5)']]],
  onDemand: ['On demand', [['true', 'On demand'], ['false', 'Regular product']]],
  saleStatus: ['Bill status', [['completed', 'Completed'], ['voided', 'Voided']]],
  paymentStatus: ['Payment status', ['paid', 'partial', 'unpaid'].map(v => [v, v])],
  paymentMethod: ['Payment method', ['cash', 'upi', 'card', 'bank', 'credit'].map(v => [v, v])],
  leadStatus: ['Lead status', ['new', 'in-progress', 'completed', 'closed', 'spam'].map(v => [v, v])],
  enquiryType: ['Enquiry type', [['order', 'Order'], ['out-of-stock', 'Out of stock'], ['on-demand', 'On demand']]],
  source: ['Source', [['storefront', 'Storefront'], ['whatsapp', 'WhatsApp']]],
  quoteStatus: ['Quotation status', ['new', 'processing', 'responded', 'closed'].map(v => [v, v])],
  dealerStatus: ['KYC status', ['pending', 'approved', 'rejected'].map(v => [v, v])],
  accountStatus: ['Account status', ['pending', 'active', 'blocked'].map(v => [v, v])],
};
export function formatReportValue(value, type) {
  if (value == null || value === '') return '—';
  if (type === 'date') return new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false });
  if (type === 'money') return `INR ${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return String(value);
}
