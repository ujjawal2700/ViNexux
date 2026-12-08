export const posPaymentMethods = ['pending', 'cash', 'upi', 'bank'];
export const paymentReceived = payments => (payments || []).reduce((total, payment) => total + (payment.method === 'pending' ? 0 : Math.round((Number(payment.amount) || 0) * 100)), 0) / 100;
export function validateSalePayments(payments, total) {
  const issues = [], add = (index, field, message) => issues.push({ path: `payments.${index}.${field}`, message });
  if (!Array.isArray(payments) || payments.length < 1 || payments.length > 20) return [{ path: 'payments', message: 'Add between one and 20 payment instructions.' }];
  const ids = new Set();
  payments.forEach((payment, index) => {
    if (!posPaymentMethods.includes(payment.method)) add(index, 'method', 'Choose Pending, Cash, UPI or Bank.');
    if (!Number.isFinite(payment.amount) || payment.amount < 0 || Math.abs(payment.amount * 100 - Math.round(payment.amount * 100)) > 0.00001) add(index, 'amount', 'Enter a non-negative amount with up to two decimal places.');
    if (payment.method === 'pending' && (payment.amount !== 0 || payments.length !== 1)) add(index, 'amount', 'Pending records zero received and cannot be combined with received payments.');
    if (payment.requestId && ids.has(payment.requestId)) add(index, 'requestId', 'Each payment must have its own request ID.');
    ids.add(payment.requestId);
  });
  if (paymentReceived(payments) > Math.round(total * 100) / 100) add(0, 'amount', 'Combined payments cannot exceed the calculated document total.');
  return issues;
}
