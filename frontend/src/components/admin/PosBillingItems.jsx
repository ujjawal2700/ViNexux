import { X, Minus, Plus } from 'lucide-react';
import NumberInput from '../ui/NumberInput';
import PosSerialNumbers from './PosSerialNumbers';
import { productLineKey } from '../../../../shared/productVariants.js';
import { parsePosSerialNumbers } from '../../../../shared/posSerialNumbers.js';

const money = amount => Number(amount || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
const control = 'w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 disabled:bg-slate-100';
export default function PosBillingItems({ items, calculated, busy, errors, onUpdate, onRemove }) {
  return <div className="pos-billing-items space-y-3 px-3 pb-3 sm:px-4 sm:pb-4">
    <style>{`
      .pos-item-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
      .pos-item-details>label:last-child{grid-column:1/-1}.pos-item-head {display:none;position:sticky;top:0;z-index:20;box-shadow:0 4px 8px rgb(15 23 42 / .10)}.pos-item-index{display:none}.pos-item-name{grid-column:1/-1;padding-right:36px}
      .pos-item-amount{grid-column:1/-1;text-align:right;border-top:1px solid #e2e8f0;padding-top:10px}
      .pos-item-remove{position:absolute;right:12px;top:12px}.pos-item-details{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      @container (min-width:760px){
        .pos-item-grid {grid-template-columns:2rem minmax(10rem,1fr) 4.5rem 6rem 4.5rem 4.5rem 7rem 1.5rem;gap:8px;align-items:center}
        .pos-item-head{display:grid}.pos-item-index{display:block}.pos-item-name{grid-column:auto;padding-right:0}
        .pos-item-amount{grid-column:auto;border:0;padding-top:0}.pos-item-remove{position:static}
        .pos-item-details>label:last-child{grid-column:auto}.pos-item-mobile-label{display:none}.pos-item-details{grid-template-columns:8rem 5rem minmax(0,1fr)}
      }
    `}</style>
    <div aria-hidden="true" data-testid="pos-products-header" className="pos-item-grid pos-item-head rounded-b-lg border border-slate-200 bg-slate-100 px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-600">
      {['#', 'Product', 'Qty', 'Rate (₹)', 'Disc %', 'GST %', 'Amount', ''].map((label, i) => <span key={i}>{label}</span>)}
    </div>
    {items.map((item, index) => {
      const key = productLineKey(item.productId, item.variantId), prefix = `items.${index}`;
      const update = values => onUpdate(key, values);
      const field = (label, property, min, max) => <label className="block space-y-1.5 text-xs text-slate-600"><span className="pos-item-mobile-label">{label}</span><NumberInput aria-label={label} data-pos-field={`${prefix}.${property}`} aria-invalid={!!errors[`${prefix}.${property}`]} className={control} type="number" min={min} max={max} step="0.01" value={item[property]} disabled={busy} onChange={event => update({ [property]: Math.min(max ?? Infinity, Math.max(min, Number(event.target.value) || 0)) })} /></label>;
      const lineErrors = Object.entries(errors).filter(([path]) => path.startsWith(`${prefix}.`));
      return <article key={key} aria-label={`Item ${index + 1}: ${item.productName}`} data-testid="pos-line-item" className="relative overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
        <div className="pos-item-grid border-b border-slate-200 px-3 py-4">
          <span className="pos-item-index rounded-md bg-slate-100 py-2 text-center text-xs font-bold text-slate-500">{String(index + 1).padStart(2, '0')}</span>
          <div className="pos-item-name min-w-0"><p className="text-sm font-bold leading-5 text-slate-900"><span className="pos-item-mobile-label mr-2 text-slate-400">{index + 1}.</span>{item.productName}</p><p className="mt-1 break-words text-[11px] text-slate-500">{[item.sku, item.variantName].filter(Boolean).join(' · ')} · {item.stockQuantity} in stock</p></div>
          <div><span className="pos-item-mobile-label mb-1.5 block text-xs text-slate-600">Quantity</span><div className="flex h-10 rounded-md border border-slate-300 bg-white"><button type="button" aria-label={`Decrease ${item.productName} quantity`} disabled={busy || item.quantity <= 1} onClick={() => update({ quantity: item.quantity - 1 })} className="px-1 disabled:opacity-30"><Minus size={11} /></button><NumberInput aria-label={`${item.productName} quantity`} data-pos-field={`${prefix}.quantity`} aria-invalid={!!errors[`${prefix}.quantity`]} className="w-full min-w-0 bg-transparent text-center text-sm font-semibold outline-none" type="number" min="1" max={item.stockQuantity} value={item.quantity} disabled={busy} onChange={event => update({ quantity: Math.max(1, Math.min(item.stockQuantity, Number(event.target.value) || 1)) })} /><button type="button" aria-label={`Increase ${item.productName} quantity`} disabled={busy || item.quantity >= item.stockQuantity} onClick={() => update({ quantity: item.quantity + 1 })} className="px-1 disabled:opacity-30"><Plus size={11} /></button></div></div>
          {field('Unit price (₹)', 'unitPrice', 0)}{field('Discount (%)', 'discountPercent', 0, 100)}{field('GST (%)', 'gstRate', 0, 100)}
          <div className="pos-item-amount text-sm font-bold tabular-nums text-slate-900"><span className="pos-item-mobile-label mr-2 text-xs font-medium text-slate-500">Line total</span>{money(calculated[index]?.lineTotal)}</div>
          <button type="button" aria-label={`Remove ${item.productName}`} disabled={busy} onClick={() => onRemove(key)} className="pos-item-remove rounded p-1 text-rose-600 hover:bg-rose-50"><X size={15} /></button>
        </div>
        <div className="pos-item-details bg-slate-50/80 px-3 py-3">
          <label className="space-y-1.5 text-xs text-slate-600">HSN / SAC *<input aria-label="HSN / SAC (GST classification) *" data-pos-field={`${prefix}.hsn`} aria-invalid={!!errors[`${prefix}.hsn`]} className={control} inputMode="numeric" maxLength={8} value={item.hsn} disabled={busy} onChange={event => update({ hsn: event.target.value.replace(/\D/g, '') })} /></label>
          <label className="space-y-1.5 text-xs text-slate-600">Unit<input aria-label="Unit" data-pos-field={`${prefix}.unit`} aria-invalid={!!errors[`${prefix}.unit`]} className={control} maxLength={10} value={item.unit} disabled={busy} onChange={event => update({ unit: event.target.value.toUpperCase() })} /></label>
          <PosSerialNumbers fieldPath={`${prefix}.serialNumbers`} error={errors[`${prefix}.serialNumbers`]} value={item.serialInput ?? item.serialNumbers.join('\n')} quantity={item.quantity} disabled={busy} onChange={value => update({ serialInput: value, serialNumbers: parsePosSerialNumbers(value) })} />
        </div>
        {lineErrors.length > 0 && <div role="alert" className="border-t border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-700">{lineErrors.map(([path, error]) => <p key={path}>{error}</p>)}</div>}
      </article>;
    })}
  </div>;
}
