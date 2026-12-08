import { useEffect, useId, useState } from 'react';
import posService from '../../services/posService';

export default function PosCustomerNameSearch({ value, onChange, onSelect, billType, disabled, error, fieldClass, selectedPhone }) {
  const id = useId();
  const [query, setQuery] = useState(''), [results, setResults] = useState([]), [loading, setLoading] = useState(false), [failure, setFailure] = useState('');
  const [active, setActive] = useState(-1);
  useEffect(() => {
    if (query.trim().length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const rows = await posService.customers(query.trim(), billType);
        if (!Array.isArray(rows)) throw new Error('Invalid customer search response');
        if (live) { setResults(rows); setLoading(false); }
      } catch { if (live) { setFailure('Could not search customers. Try again or enter their phone number.'); setLoading(false); } }
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [query, billType]);
  const search = text => { setQuery(text); setResults([]); setActive(-1); setFailure(''); setLoading(text.trim().length >= 2); };
  const select = customer => { search(''); onSelect(customer); };
  const open = query.trim().length >= 2;
  return <div className="col-span-2 space-y-1.5" data-pos-field="customer.name" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) search(''); }}>
    <label htmlFor={id} className="block text-xs font-medium text-slate-600">Customer name *</label>
    <input id={id} aria-label="Customer name *" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open ? `${id}-results` : undefined} aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
      aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} value={value} disabled={disabled} required maxLength={100} autoComplete="off"
      className={`${fieldClass} ${error ? '!border-rose-500' : ''}`} placeholder="Type a name to find saved customers"
      onFocus={() => search(value)} onChange={event => { onChange(event.target.value); search(event.target.value); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); search(''); }
        if (['ArrowDown', 'ArrowUp'].includes(event.key) && results.length) {
          event.preventDefault();
          const next = active < 0 ? event.key === 'ArrowDown' ? 0 : results.length - 1 : (active + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
          setActive(next); document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
        }
        if (event.key === 'Enter' && active >= 0 && results[active]) { event.preventDefault(); select(results[active]); }
      }} />
    {error && <span id={`${id}-error`} role="alert" className="block text-xs text-rose-700">{error}</span>}
    {open && <div className="rounded-lg border border-slate-200 bg-white p-2">
      {loading ? <p role="status" className="p-2 text-xs text-slate-500">Searching customers…</p> : failure ? <p role="alert" className="p-2 text-xs text-rose-700">{failure}</p> : !results.length ? <p className="p-2 text-xs text-slate-500">No saved customers found. Enter details below to add a new customer.</p> : null}
      <ul id={`${id}-results`} role="listbox" aria-label="Matching customers" className="max-h-64 overflow-y-auto">
        {results.map((customer, index) => {
          const highlighted = active === index || active < 0 && customer.phone === selectedPhone;
          return <li key={`${customer.phone}:${index}`} role="option" id={`${id}-${index}`} aria-selected={highlighted}>
          <button type="button" disabled={disabled} onClick={() => select(customer)} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} data-highlighted={highlighted} className={`group w-full rounded-lg border-2 p-3 text-left text-xs outline-none transition-colors hover:border-[#800020] hover:bg-[#800020] hover:text-white focus-visible:ring-2 focus-visible:ring-[#800020] focus-visible:ring-offset-2 ${highlighted ? 'border-[#800020] bg-[#800020] text-white' : 'border-transparent bg-white text-slate-900'}`}>
            <span className="block font-semibold">{customer.name}</span><span className={`mt-1 block group-hover:text-white group-focus-visible:text-white ${highlighted ? 'text-white' : 'text-slate-600'}`}>{customer.phone}</span>
            <span className={`mt-1 block group-hover:text-white group-focus-visible:text-white ${highlighted ? 'text-white' : 'text-slate-600'}`}>{[customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(', ') || 'Address not saved'}</span>
          </button>
        </li>; })}
      </ul>
    </div>}
  </div>;
}
