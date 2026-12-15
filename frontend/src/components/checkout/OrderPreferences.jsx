import { SHIPPING_METHODS, PAYMENT_METHODS } from '../../../../shared/checkoutOptions.js';
export default function OrderPreferences({ order }) {
  if (!order.shippingMethod && !order.paymentMethod) return null;
  const destination = order.paymentDestination || {};
  return <section aria-label="Shipping and payment" className="my-4 space-y-3 rounded-xl border border-border bg-card p-4 text-xs">
    <h3 className="font-semibold text-foreground">Shipping & payment</h3>
    <p><span className="text-muted-foreground">Shipping: </span>{SHIPPING_METHODS[order.shippingMethod] || 'Not specified'}</p>
    <p><span className="text-muted-foreground">Payment method: </span>{PAYMENT_METHODS[order.paymentMethod] || 'Not specified'}</p>
    {destination.upiId && <p className="break-all">UPI ID: {destination.upiId}</p>}
    {destination.bankName && <p className="break-all">{destination.bankName} · {destination.accountName} · {destination.accountNumber} · IFSC {destination.ifscCode}</p>}
    {order.paymentReference && <p className="break-all">Customer payment reference: {order.paymentReference}</p>}
    {order.paymentMethod && <p className="text-muted-foreground">Customer-selected method. Transfer details require payment verification.</p>}
  </section>;
}
