import { useEffect, useState } from 'react';
import ledgerService from '../../services/ledgerService';
import { ledgerMoney } from '../../../../shared/ledger.js';
import Pagination from '../ui/Pagination';

const field = 'mt-1 block w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground';
const billDate = bill => bill.deliveryNoteDate || bill.invoiceDate || new Date(bill.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
const status = bill => bill.status === 'voided' ? 'Voided' : bill.documentType === 'delivery-note' && bill.invoiceId ? 'Converted to invoice' : bill.balanceDue > 0 ? `Due ${ledgerMoney(bill.balanceDue)}` : 'Paid';

export default function LedgerBillPicker({ userId, selected, onChange }) {
  const [filters, setFilters] = useState({ search: '', date: '', page: 1 });
  const [result, setResult] = useState({ bills: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const data = await ledgerService.bills(userId, { ...filters, date: filters.date || undefined, limit: 20 }, controller.signal);
        if (!controller.signal.aborted) setResult(data);
      } catch (err) {
        if (!controller.signal.aborted) { setResult({ bills: [], total: 0, pages: 1 }); setError(err.response?.data?.message || 'Could not load bills. Try again, or continue without a bill.'); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [userId, filters, version]);
  const change = (key, value) => { setLoading(true); setFilters(previous => ({ ...previous, [key]: value, page: 1 })); };
  return <section aria-label="Payment bill selection" className="space-y-3 rounded-xl border border-border p-3">
    <div><h3 className="text-sm font-bold">Receive against a bill (optional)</h3><p className="mt-1 text-xs text-muted-foreground">Only this account’s bills are shown. Paid, voided and converted documents are listed for reference.</p></div>
    <label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm"><input type="radio" name="receipt-bill" checked={!selected} onChange={() => onChange(null)} className="mt-1" /><span><strong>No bill (account receipt)</strong><span className="mt-1 block text-xs text-muted-foreground">Reduce the account balance without applying this money to any bill.</span></span></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="min-w-0 text-xs font-semibold">Search this account’s bills<input aria-label="Search this account’s bills" type="search" maxLength={150} className={field} placeholder="Bill number, product, SKU or date" value={filters.search} onChange={event => change('search', event.target.value)} /></label>
      <label className="min-w-0 text-xs font-semibold">Bill date (IST)<input aria-label="Bill date (IST)" type="date" className={field} value={filters.date} onChange={event => change('date', event.target.value)} /></label>
    </div>
    {(filters.search || filters.date) && <button type="button" className="text-xs font-semibold text-primary underline" onClick={() => { setLoading(true); setFilters({ search: '', date: '', page: 1 }); }}>Clear bill filters</button>}
    {selected && <div role="status" className="rounded-lg bg-muted p-3 text-xs"><strong>Selected bill: {selected.invoiceNumber}</strong><p className="mt-1">{ledgerMoney(selected.balanceDue)} remaining. This payment goes only to this bill.</p><button type="button" className="mt-2 font-semibold text-primary underline" onClick={() => onChange(null)}>Remove bill selection</button></div>}
    {loading ? <p role="status" className="text-xs text-muted-foreground">Loading this account’s bills…</p> : error ? <div role="alert" className="text-xs text-rose-700">{error}<button type="button" className="ml-2 font-semibold underline" onClick={() => { setLoading(true); setVersion(previous => previous + 1); }}>Retry bills</button></div> : <>
      <div className="max-h-64 space-y-2 overflow-y-auto" aria-label="Matching account bills">
        {(result.bills || []).map(bill => <label key={bill._id} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${selected?._id === bill._id ? 'border-primary bg-muted' : 'border-border'} ${!bill.canReceivePayment ? 'text-muted-foreground' : ''}`}>
          <input type="radio" name="receipt-bill" aria-label={`Receive against ${bill.invoiceNumber}`} disabled={!bill.canReceivePayment} checked={selected?._id === bill._id} onChange={() => onChange(bill)} className="mt-1 shrink-0" />
          <span className="min-w-0 flex-1"><strong className="break-all">{bill.invoiceNumber}</strong><span className="mt-1 block text-xs">{bill.documentType === 'delivery-note' ? 'Delivery note' : 'Invoice'} · {billDate(bill)}</span><span className="mt-1 block break-words text-xs">{bill.products || 'No product details'}</span><span className="mt-1 block text-xs font-semibold">{status(bill)} · Total {ledgerMoney(bill.total)}</span></span>
        </label>)}
        {!result.bills?.length && <p className="py-2 text-xs text-muted-foreground">No bills match these filters. You can still receive money without selecting a bill.</p>}
      </div>
      <Pagination currentPage={filters.page} totalPages={result.pages} totalItems={result.total} pageSize={20} onPageChange={page => { setLoading(true); setFilters(previous => ({ ...previous, page })); }} />
    </>}
  </section>;
}
