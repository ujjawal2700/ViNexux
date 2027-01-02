import ColumnTable, { ColumnRow } from '../../components/ui/ColumnTable';
import QuotationWorkspaceTabs from '../../components/quotations/QuotationWorkspaceTabs';
import QuotationDirectory from '../../components/quotations/QuotationDirectory';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { canAdmin } from '../../../../shared/adminAccess.js';
import { getAdminAccessState } from '../../utils/adminAccessState';
import { ADMIN_QUOTATION_STATUSES, quotationProductPath } from '../../../../shared/adminQuotation.js';
import { quoteMoney } from '../../../../shared/cctvQuote.js';
import { adminQuoteRequest, quoteRequest, downloadQuotation, shareQuotation } from '../../services/adminQuotationService';
import AdminQuotationEditor from '../../components/quotations/AdminQuotationEditor';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
const input = 'mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900';
const date = value => value ? new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';

export default function AdminQuotationsPage({ received = false }) {
  const { id } = useParams(), navigate = useNavigate(), [params] = useSearchParams();
  const { adminUser } = useAuth();
  const access = getAdminAccessState() || adminUser;
  const writable = !received && canAdmin(access, 'customer-quotations', 'write');
  const base = received ? '/account/received-quotations' : '/admin/customer-quotations';
  const call = received ? quoteRequest : adminQuoteRequest;
  const userId = !received ? params.get('customer') || '' : '';
  const [data, setData] = useState(null), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [editor, setEditor] = useState('');
  const [deleting, setDeleting] = useState(false), [search, setSearch] = useState(''), [status, setStatus] = useState(''), [page, setPage] = useState(1);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await call(id ? `/${id}` : '', { params: id ? undefined : { page, search, status: status || undefined, userId: userId || undefined } })); }
    catch (err) { setError(err.response?.data?.message || 'Could not load quotations.'); }
    finally { setLoading(false); }
  }, [call, id, page, search, status, userId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!received && writable && !id && params.get('create') === '1') setEditor('create'); }, [received, writable, id, params]);
  const quote = data?.quote;
  const action = async task => {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await task(); }
    catch (err) { setError(err.response?.data?.message || err.message || 'Could not save quotation.'); }
    finally { setBusy(false); }
  };
  const send = () => action(async () => {
    const result = await call(`/${id}/send`, { method: 'POST', data: { expectedVersion: quote.__v || 0 } });
    setData(result); setNotice('Quotation sent to the customer account.');
  });
  const setQuoteStatus = next => action(async () => {
    const result = await call(`/${id}/status`, { method: 'PUT', data: { status: next, expectedVersion: quote.__v || 0 } });
    setData(result); setNotice(`Quotation is now ${next}.`);
  });
  const remove = () => action(async () => {
    await call(`/${id}`, { method: 'DELETE', data: { expectedVersion: quote.__v || 0 } });
    setDeleting(false); navigate(base); setNotice('Quotation deleted.');
  });
  const share = () => action(async () => {
    const result = await shareQuotation(id, !received, quote.title || quote.quoteNumber);
    if (result === 'downloaded') setNotice('PDF downloaded. Attach it to WhatsApp, email, or your preferred sharing app.');
    else if (result === 'shared') setNotice('Quotation PDF shared.');
  });
  const saveEditor = saved => {
    setEditor('');
    if (id) { setData({ quote: saved }); setNotice(saved.sentAt ? 'Changes saved. Send again to update the customer’s copy.' : 'Changes saved. Send to account when ready.'); }
    else navigate(`${base}/${saved._id}`);
  };
  return <div className="mx-auto w-full min-w-0 space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold">{id ? quote?.title || 'Quotation' : received ? 'Received Quotations' : 'Quotations'}</h1>
        <p className="mt-2 text-sm text-slate-600">{id ? quote?.quoteNumber : received ? 'Quotations prepared and sent by VI Nexus.' : 'Manage admin-created quotations, with or without an assigned account.'}</p></div>
      <div className="flex flex-wrap gap-2">{id && <Link className="rounded-lg border px-4 py-2 text-sm font-semibold" to={base}>Back to quotations</Link>}
        {!id && writable && <Button onClick={() => setEditor('create')}>Create quotation</Button>}
      </div>
    </div>
    {!received && <QuotationWorkspaceTabs access={access} />}
    {error && <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}<button className="ml-3 underline" onClick={load}>Reload</button></div>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading ? <p role="status">Loading quotations…</p> : id && quote ? <>
      <section className="space-y-4 rounded-xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">Account & quotation</h2><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase">{quote.status}</span></div>
        <p className="break-words text-sm"><strong>{quote.customer.name}</strong>{(quote.userId || received) && <><br />{quote.customer.email || 'No email'} · {quote.customer.phone || 'No phone'}</>}</p>

        <p className="text-sm">Valid until {date(quote.expiresAt)}</p>
        {!received && <p className="text-sm text-slate-600">{quote.sentAt ? `Last sent to account: ${date(quote.sentAt)}. Saved edits are shared only when you send again.` : 'Not sent to account. Only admins can see this quotation.'}</p>}
        {!received && !quote.userId && <p className="text-sm text-slate-600">No account assigned. Edit this quotation to select an account before sending.</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => action(() => downloadQuotation(id, !received))}>Download PDF</Button>
          {!received && <Button variant="outline" disabled={busy} onClick={share}>Share PDF</Button>}
          {writable && <><Button variant="outline" disabled={busy} onClick={() => setEditor('edit')}>Edit quotation</Button>
            <Button disabled={busy || !quote.userId} onClick={send}>{quote.sentAt ? 'Send again to account' : 'Send to account'}</Button>
            <Button variant="outline" disabled={busy} onClick={() => setQuoteStatus(quote.status === 'closed' ? 'open' : 'closed')}>{quote.status === 'closed' ? 'Reopen quotation' : 'Close quotation'}</Button>
            <Button variant="danger" disabled={busy} onClick={() => setDeleting(true)}>Delete quotation</Button></>}
        </div>
      </section>
      <section className="space-y-4 rounded-xl border bg-white p-5" aria-label="Quotation items and totals">
        <h2 className="font-bold">Products and services</h2>
        <ColumnTable wrapperClassName="overflow-auto" className="w-full text-left text-xs sm:text-sm"><thead><ColumnRow className="border-b"><th className="py-3">Item</th><th className="px-1.5 py-3 text-right sm:px-3">Qty</th><th className="px-1.5 py-3 text-right sm:px-3">Unit price</th><th className="py-3 text-right">Amount</th></ColumnRow></thead>
          <tbody>{quote.pricing.lines.map((line, index) => <ColumnRow className="border-b" key={line.key || index}><td className="min-w-36 py-3">{quotationProductPath(line) ? <Link to={quotationProductPath(line)} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">{line.name}</Link> : line.name}</td><td className="p-3 text-right">{line.quantity}</td><td className="whitespace-nowrap p-3 text-right">{quoteMoney(line.unitPrice)}</td><td className="whitespace-nowrap py-3 text-right">{quoteMoney(line.amount)}</td></ColumnRow>)}</tbody></ColumnTable>
        <dl className="ml-auto max-w-sm space-y-2 text-sm">{[['Subtotal', quote.pricing.subtotal], ...(quote.pricing.igst ? [[`IGST (${quote.pricing.gstRate}%)`, quote.pricing.igst]] : [[`CGST (${quote.pricing.gstRate / 2}%)`, quote.pricing.cgst], [`SGST (${quote.pricing.gstRate / 2}%)`, quote.pricing.sgst]]), ['Round off', quote.pricing.roundOff], ['Total including GST', quote.pricing.total]].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className={label.startsWith('Total') ? 'font-bold' : ''}>{label}</dt><dd className="whitespace-nowrap font-semibold">{quoteMoney(value)}</dd></div>)}</dl>
      </section>
      <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-bold">Terms and project notes</h2><p className="whitespace-pre-wrap break-words text-sm">{quote.terms}</p>{quote.customer.message && <p className="whitespace-pre-wrap break-words text-sm">{quote.customer.message}</p>}<p className="text-xs text-slate-500">This quotation is not a tax invoice or order. Stock is not reserved.</p></section>
      {!received && quote.revisions?.length > 0 && <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="font-bold">Previous versions</h2>{quote.revisions.map((revision, index) => <p key={index} className="text-sm">{date(revision.at)} · {revision.title || quote.quoteNumber} · {quoteMoney(revision.pricing.total)}</p>)}</section>}
    </> : !id && data ? <>
      {userId && <p className="text-sm text-slate-600">Showing quotations for the selected account. <Link to={base} className="text-primary underline">Show all accounts</Link></p>}
      <div className="flex flex-wrap gap-3 rounded-xl border bg-white p-4"><label className="min-w-0 flex-1 text-sm font-semibold">Search quotations<input className={input} type="search" maxLength="100" placeholder="Quotation name or number" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
        <label className="text-sm font-semibold">Status<select className={input} value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{ADMIN_QUOTATION_STATUSES.map(value => <option key={value}>{value}</option>)}</select></label></div>
      {!data.quotes.length ? <p className="rounded-xl border bg-white p-6">No quotations found.</p> : !received ? <QuotationDirectory quotes={data.quotes} base={base} adminCreated /> : <div className="space-y-3">{data.quotes.map(row => <article key={row._id} className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-5">
        <div className="min-w-0"><Link className="break-words font-bold text-primary underline" to={`${base}/${row._id}`}>{row.title}</Link><p className="mt-1 text-xs text-slate-500">{row.quoteNumber} · {date(row.createdAt)}</p><p className="mt-2 break-words text-sm">{row.customer.name} · {quoteMoney(row.pricing.total)}</p></div>
        <div className="flex items-center gap-3"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase">{row.status}</span><Link className="rounded-lg border px-4 py-2 text-sm font-semibold" to={`${base}/${row._id}`}>View</Link></div>
      </article>)}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm">{data.pagination.total} quotations · Page {page} of {data.pagination.totalPages}</span><div className="flex gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button><Button variant="outline" disabled={page >= data.pagination.totalPages} onClick={() => setPage(value => value + 1)}>Next</Button></div></div>
    </> : null}
    {editor && writable && <AdminQuotationEditor quote={editor === 'edit' ? quote : undefined} initialUserId={userId} onClose={() => setEditor('')} onSaved={saveEditor} />}
    <ConfirmDialog isOpen={deleting} onClose={() => !busy && setDeleting(false)} onConfirm={remove} isLoading={busy} variant="danger" title="Delete quotation" confirmText="Delete quotation permanently" message={`Delete “${quote?.title || 'this quotation'}”? It will also disappear from the recipient’s account. This cannot be undone.`} />
  </div>;
}
