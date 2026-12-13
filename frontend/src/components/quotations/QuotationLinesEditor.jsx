import { useState } from 'react';
import { Link } from 'react-router-dom';
import { quotationProductPath } from '../../../../shared/adminQuotation.js';
import Button from '../ui/Button';
import QuoteNumberInput from './QuoteNumberInput';
import QuotationProductSearch from './QuotationProductSearch';
const input = 'mt-1 block w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-slate-900';
export default function QuotationLinesEditor({ lines, onChange, userId, disabled = false }) {
  const [notice, setNotice] = useState('');
  const update = (index, values) => onChange(lines.map((row, i) => i === index ? { ...row, ...values } : row));
  const addProduct = product => {
    const existing = lines.findIndex(line => line.productId === product.productId && (line.variantId || null) === (product.variantId || null));
    if (existing >= 0) {
      if (lines[existing].quantity >= 1000) { setNotice('This item already has the maximum quantity of 1000.'); return false; }
      update(existing, { quantity: lines[existing].quantity + 1 });
    } else {
      const blank = lines.findIndex(line => !line.productId && !line.name.trim() && line.unitPrice === 0);
      if (blank < 0 && lines.length >= 100) { setNotice('Use up to 100 items per quotation.'); return false; }
      const line = { productId: product.productId, variantId: product.variantId || null, sku: product.sku || '', modelNumber: product.modelNumber || '', name: product.name, quantity: 1, unitPrice: product.unitPrice };
      onChange(blank >= 0 ? lines.map((row, index) => index === blank ? line : row) : [...lines, line]);
    }
    setNotice(`Added ${product.name} to the quotation.`);
    return true;
  };
  const makeCustom = index => {
    onChange(lines.map((line, i) => i === index ? { name: line.name, quantity: line.quantity, unitPrice: line.unitPrice } : line));
  };
  return <div className="space-y-3">
    <QuotationProductSearch userId={userId} disabled={disabled} onSelect={addProduct} />
    {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
    {lines.map((line, index) => <div key={index} className="grid min-w-0 grid-cols-2 gap-2 rounded-lg border p-3">
      <label className="col-span-2 text-xs font-semibold">Item name<input required readOnly={!!line.productId} maxLength="250" className={input} value={line.name} onChange={event => update(index, { name: event.target.value })} /></label>
      {line.productId && <div className="col-span-2 space-y-1 text-xs"><Link to={quotationProductPath(line)} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">View selected product</Link><p className="break-words text-slate-600">{[line.modelNumber && `Model: ${line.modelNumber}`, line.sku && `SKU: ${line.sku}`].filter(Boolean).join(' · ')}</p><button type="button" className="text-slate-600 underline" onClick={() => makeCustom(index)}>Use custom item instead</button></div>}
      <label className="text-xs font-semibold">Quantity<QuoteNumberInput required min="1" max="1000" className={input} value={line.quantity} onChange={value => update(index, { quantity: value })} /></label>
      <label className="text-xs font-semibold">Unit price (₹)<QuoteNumberInput required min="0" max="10000000" step="0.01" className={input} value={line.unitPrice} onChange={value => update(index, { unitPrice: value })} /></label>
      <button type="button" className="col-span-2 text-left text-xs font-semibold text-rose-700 underline" disabled={lines.length <= 1} onClick={() => onChange(lines.filter((_, i) => i !== index))}>Remove item</button>
    </div>)}
    <Button type="button" variant="outline" disabled={disabled || lines.length >= 100} onClick={() => onChange([...lines, { name: '', quantity: 1, unitPrice: 0 }])}>Add Item</Button>
  </div>;
}
