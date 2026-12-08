import NumberInput from '../ui/NumberInput';

const inputClass = 'mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';

export function DiscountVisibility({ value, onChange, label, name, disabled = false }) {
  return <fieldset disabled={disabled} className="flex flex-wrap items-center gap-3 text-xs" aria-label={label}>
    <legend className="mb-1 text-slate-500">{label}</legend>
    {[false, true].map(show => <label key={String(show)} className="inline-flex items-center gap-1.5"><input type="radio" name={name} checked={Boolean(value) === show} onChange={() => onChange(show)} />{show ? 'Yes' : 'No'}</label>)}
  </fieldset>;
}

export default function PosBillAdjustments({ value, onChange, disabled = false }) {
  const charges = value.additionalCharges || [], discount = value.billDiscount || { type: 'amount', value: 0 };
  const updateCharge = (index, patch) => onChange({ additionalCharges: charges.map((charge, i) => i === index ? { ...charge, ...patch } : charge) });
  return <section aria-label="Additional charges and total discount" className="mt-4 space-y-4 rounded-lg border border-slate-200 bg-white p-3">
    <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
      <label className="text-xs font-semibold">Freight charges (before GST)<NumberInput data-pos-field="freight.amount" aria-label="Freight charges (before GST)" type="number" min="0" max="100000000" step="0.01" value={value.freight?.amount ?? 0} disabled={disabled} className={inputClass} onChange={event => onChange({ freight: { taxMode: 'exclusive', amount: Number(event.target.value) || 0, gstRate: value.freight?.gstRate ?? null } })} /></label>
      <label className="text-xs font-semibold">Freight GST rate (%)<NumberInput data-pos-field="freight.gstRate" aria-label="Freight GST rate" type="number" min="0" max="100" step="any" placeholder="Enter GST %" value={value.freight?.gstRate ?? ''} disabled={disabled} className={inputClass} onChange={event => onChange({ freight: { taxMode: 'exclusive', amount: value.freight?.amount || 0, gstRate: event.target.value === '' ? null : Number(event.target.value) } })} /></label>
      <p className="col-span-2 text-[11px] text-slate-500">HSN 996511 · GST is added to this amount at the selected rate.</p>
    </div>
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Other charges</h3><button type="button" className="text-xs font-semibold text-primary" disabled={disabled || charges.length >= 20} onClick={() => onChange({ additionalCharges: [...charges, { label: '', amount: 0 }] })}>Add charge</button></div>
    <p className="text-xs text-slate-500">Add installation, delivery or other charges. No GST is added to these charges.</p>
    {charges.map((charge, index) => <div key={index} className="grid grid-cols-[1fr_7rem_auto] items-end gap-2">
      <label className="text-xs">Charge name<input data-pos-field={`additionalCharges.${index}.label`} aria-label={`Charge ${index + 1} name`} required maxLength={100} value={charge.label} disabled={disabled} className={inputClass} onChange={event => updateCharge(index, { label: event.target.value })} /></label>
      <label className="text-xs">Amount (₹)<NumberInput data-pos-field={`additionalCharges.${index}.amount`} aria-label={`Charge ${index + 1} amount`} type="number" min="0" max="100000000" step="0.01" value={charge.amount} disabled={disabled} className={inputClass} onChange={event => updateCharge(index, { amount: Number(event.target.value) || 0 })} /></label>
      <button type="button" aria-label={`Remove charge ${index + 1}`} disabled={disabled} className="mb-2 text-xs text-rose-700" onClick={() => onChange({ additionalCharges: charges.filter((_, i) => i !== index) })}>Remove</button>
    </div>)}
    <div className="grid grid-cols-2 gap-3 border-t pt-3">
      <label className="text-xs font-semibold">Total discount type<select aria-label="Total discount type" value={discount.type} disabled={disabled} className={inputClass} onChange={event => onChange({ billDiscount: { type: event.target.value, value: 0 } })}><option value="amount">Amount (₹)</option><option value="percent">Percentage (%)</option></select></label>
      <label className="text-xs font-semibold">Total discount<NumberInput data-pos-field="billDiscount.value" aria-label="Total discount" type="number" min="0" max={discount.type === 'percent' ? 100 : 100000000} step="0.01" value={discount.value} disabled={disabled} className={inputClass} onChange={event => onChange({ billDiscount: { ...discount, value: Number(event.target.value) || 0 } })} /></label>
    </div>
    <p className="text-xs text-slate-500">Applied to the bill including other charges, before final rounding.</p>
    <DiscountVisibility label="Show total discount on invoice" name="show-total-discount" value={value.showBillDiscountOnInvoice} onChange={showBillDiscountOnInvoice => onChange({ showBillDiscountOnInvoice })} disabled={disabled} />
  </section>;
}
