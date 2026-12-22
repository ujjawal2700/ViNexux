import { accountIdentity } from '../../../../shared/accountIdentity.js';
import { useEffect, useRef, useState } from 'react';
import { adminQuoteRequest } from '../../services/adminQuotationService';
import { quoteMoney } from '../../../../shared/cctvQuote.js';
import { calculateManualQuotation } from '../../../../shared/adminQuotation.js';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import QuotationLinesEditor from './QuotationLinesEditor';
import QuoteNumberInput from './QuoteNumberInput';
const input = 'mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900';

export default function AdminQuotationEditor({ quote, initialUserId = '', onClose, onSaved }) {
  const [form, setForm] = useState(null), [seller, setSeller] = useState(null);
  const [recipient, setRecipient] = useState(null), [search, setSearch] = useState(''), [accounts, setAccounts] = useState([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [searchError, setSearchError] = useState('');
  const requestId = useRef(crypto.randomUUID());
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const defaults = quote ? { seller: quote.seller, terms: quote.terms, gstRate: quote.pricing.gstRate,
          validityDays: Math.max(1, Math.min(90, Math.ceil((new Date(quote.expiresAt) - Date.now()) / 86400000))) } : await adminQuoteRequest('/defaults');
        const accountId = quote?.userId?._id || quote?.userId || initialUserId;
        const found = accountId ? (await adminQuoteRequest('/accounts', { params: { id: accountId } })).accounts[0] : null;
        if (accountId && !found) throw new Error('The selected account is unavailable. Choose another account from the quotation list.');
        if (!active) return;
        setSeller(defaults.seller); setRecipient(found);
        setForm({ title: quote?.title || '', notes: quote?.customer.message || '',
          gstRate: defaults.gstRate, validityDays: defaults.validityDays,
          terms: defaults.terms, lines: quote ? quote.pricing.lines.map(line => ({ name: line.name, quantity: line.quantity, unitPrice: line.unitPrice || 0, ...(line.productId ? { productId: String(line.productId?._id || line.productId), variantId: line.variantId || null, sku: line.sku || '', modelNumber: line.modelNumber || '' } : {}) })) : [{ name: '', quantity: 1, unitPrice: 0 }] });
      } catch (err) { if (active) setError(err.response?.data?.message || err.message || 'Could not load quotation details.'); }
    };
    initialize();
    return () => { active = false; };
  }, [quote, initialUserId]);
  useEffect(() => {
    if (search.trim().length < 2 || quote?.sentAt) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await adminQuoteRequest('/accounts', { params: { search: search.trim() }, signal: controller.signal });
        if (!controller.signal.aborted) { setAccounts(result.accounts); setSearchError(result.accounts.length ? '' : 'No matching accounts.'); }
      } catch (err) { if (!controller.signal.aborted) setSearchError(err.response?.data?.message || 'Could not search accounts.'); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search, quote]);
  const patch = values => setForm(previous => ({ ...previous, ...values }));
  let preview, priceError = '';
  if (form && seller) {
    try { preview = calculateManualQuotation(form.lines, form.gstRate, seller.state, seller.state); }
    catch (err) { priceError = err.message; }
  }
  const save = async event => {
    event.preventDefault();
    if (saving.current || !form || priceError) return;
    saving.current = true; setBusy(true); setError('');
    try {
      const payload = quote ? { ...form, userId: recipient?._id || null, expectedVersion: quote.__v || 0, response: 'Quotation details updated.' } : { ...form, userId: recipient?._id || null, requestId: requestId.current };
      const result = await adminQuoteRequest(quote ? `/${quote._id}/details` : '', { method: quote ? 'PUT' : 'POST', data: payload });
      onSaved(result.quote);
    } catch (err) { setError(err.response?.data?.message || 'Could not save quotation.'); }
    finally { saving.current = false; setBusy(false); }
  };
  return <Modal isOpen title={quote ? 'Edit quotation' : 'Create quotation'} size="xl" onClose={busy ? undefined : onClose} closeOnOutsideClick={!busy}
    description={quote ? 'Save a named quotation and its itemized prices.' : 'Prepare a named quotation. Assign an account now or later when you want to send it.'}>
    {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {!form ? !error && <p role="status">Loading quotation form…</p> : <form onSubmit={save} className="space-y-5">
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <section className="space-y-3 rounded-xl border p-4" aria-label="Quotation recipient">
          <h3 className="font-semibold">Customer account (optional)</h3><p className="text-xs text-slate-500">Save without an account for quick access. Select an account before sending.</p>
          {recipient && <p className="break-words text-sm"><strong>{accountIdentity(recipient).label}</strong> · {recipient.role}<br />{recipient.email || 'No email'} · {recipient.phone || 'No phone'}</p>}
          {recipient && !quote?.sentAt && <button type="button" className="text-sm text-primary underline" onClick={() => setRecipient(null)}>Remove account</button>}
          {!quote?.sentAt && <><label className="block text-sm font-semibold">Search customer account<input className={input} type="search" maxLength="100" placeholder="Firm, contact name, email or phone" value={search} onChange={event => { setSearch(event.target.value); setAccounts([]); setSearchError(''); }} /></label>
            {searchError && <p role="status" className="text-sm text-slate-600">{searchError}</p>}
            {accounts.length > 0 && <ul className="max-h-48 divide-y overflow-auto" aria-label="Matching quotation accounts">{accounts.map(account => <li key={account._id}><button type="button" className="w-full rounded-lg p-3 text-left text-sm hover:bg-slate-50" onClick={() => { setRecipient(account); setSearch(''); setAccounts([]); }}><strong>{accountIdentity(account).label}</strong> · {account.role}<span className="block break-all text-xs">{account.email || account.phone}</span></button></li>)}</ul>}
          </>}
        </section>
        <label className="block text-sm font-semibold">Quotation name<input className={input} required minLength="2" maxLength="150" placeholder="e.g. Warehouse cameras - Option A" value={form.title} onChange={event => patch({ title: event.target.value })} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">GST rate (%)<QuoteNumberInput className={input} required min="0" max="28" step="0.01" value={form.gstRate} onChange={value => patch({ gstRate: value })} /></label>
          <label className="text-sm font-semibold">Valid for (days from save)<QuoteNumberInput className={input} required min="1" max="90" value={form.validityDays} onChange={value => patch({ validityDays: value })} /></label>
        </div>
        <section className="space-y-3"><h3 className="font-semibold">Products and services</h3><p className="text-xs text-slate-500">Enter unit prices before GST.</p><QuotationLinesEditor userId={recipient?._id} disabled={busy} lines={form.lines} onChange={lines => patch({ lines })} /></section>
        {priceError ? <p role="alert" className="text-sm text-rose-700">{priceError}</p> : preview && <p className="rounded-xl bg-slate-50 p-4 font-bold">Total including GST: {quoteMoney(preview.total)}</p>}
        <label className="block text-sm font-semibold">Project notes<textarea rows="3" className={input} maxLength="3000" value={form.notes} onChange={event => patch({ notes: event.target.value })} /></label>
        <label className="block text-sm font-semibold">Terms and conditions<textarea required rows="3" className={input} maxLength="3000" value={form.terms} onChange={event => patch({ terms: event.target.value })} /></label>
      </fieldset>
      <div className="flex flex-wrap justify-end gap-3"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy || !!priceError}>{busy ? 'Saving…' : quote ? 'Save quotation' : 'Create quotation'}</Button></div>
    </form>}
  </Modal>;
}
