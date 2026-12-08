import NumberInput from '../ui/NumberInput';
import { paymentReceived, validateSalePayments } from '../../../../shared/posPayments.js';

const inputClass = 'mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100';
const rupees = value => Number(value || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
export default function PosPaymentCollection({ payments, onChange, total, disabled }) {
  const received = paymentReceived(payments), errors = validateSalePayments(payments, total);
  const update = (index, values) => onChange(payments.map((payment, i) => i === index ? { ...payment, ...values } : payment));
  const chooseMethod = (index, method) => {
    if (method === 'pending') { onChange([{ method: 'pending', amount: 0, reference: '', requestId: crypto.randomUUID() }]); return; }
    const current = payments[index];
    update(index, { method, amount: current.method === 'pending' ? Math.max(0, Math.round((total - received) * 100) / 100) : current.amount });
  };
  return <section aria-label="Collect payment" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Payment collection</h3><button type="button" disabled={disabled || payments.length >= 20} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-50" onClick={() => {
      const rows = payments[0]?.method === 'pending' ? [{ ...payments[0], method: 'cash', amount: 0 }] : payments;
      onChange([...rows, { method: rows.some(payment => payment.method === 'cash') ? 'upi' : 'cash', amount: Math.max(0, Math.round((total - paymentReceived(rows)) * 100) / 100), reference: '', requestId: crypto.randomUUID() }]);
    }}>Add payment</button></div>
    {payments.map((payment, index) => <fieldset key={payment.requestId} disabled={disabled} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <legend className="px-2 text-xs font-semibold text-slate-500">Payment {index + 1}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs text-slate-600">Method<select aria-label={index ? `Payment ${index + 1} method` : 'Payment method'} className={inputClass} value={payment.method} onChange={event => chooseMethod(index, event.target.value)}>
          <option value="pending">Pending / Due</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option>
        </select></label>
        <label className="text-xs text-slate-600">Amount received now<NumberInput aria-label={index ? `Payment ${index + 1} amount` : 'Amount received now'} type="number" min="0" max={total} step="0.01" disabled={payment.method === 'pending'} className={inputClass} value={payment.method === 'pending' ? 0 : payment.amount} onChange={event => update(index, { amount: event.target.value === '' ? '' : Number(event.target.value) })} /></label>
        <label className="text-xs text-slate-600 sm:col-span-2">Payment reference (optional)<input aria-label={index ? `Payment ${index + 1} reference` : 'Payment reference (optional)'} disabled={payment.method === 'pending'} maxLength={200} className={inputClass} value={payment.reference} onChange={event => update(index, { reference: event.target.value })} /></label>
      </div>
      {payments.length > 1 && <button type="button" className="mt-3 text-xs font-semibold text-rose-700" onClick={() => onChange(payments.filter((_, i) => i !== index))}>Remove payment {index + 1}</button>}
    </fieldset>)}
    <p className="text-xs text-slate-500">Split receipts across Cash, UPI or Bank. Pending records ₹0 received; any unpaid amount remains due in the account ledger.</p>
    <div className="grid gap-3 sm:grid-cols-2"><p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Total received: {rupees(received)}</p><p className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">Outstanding after these payments: {rupees(Math.max(0, total - received))}</p></div>
    {errors.length > 0 && <p role="alert" className="text-xs text-rose-700">{errors[0].message}</p>}
  </section>;
}
