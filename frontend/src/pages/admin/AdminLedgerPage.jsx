import LedgerBillPicker from '../../components/admin/LedgerBillPicker';
import LedgerAccountSearch from '../../components/admin/LedgerAccountSearch';
import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, RefreshCw, BookOpen, Plus, Wallet, Pencil, CheckCircle2, RotateCcw } from 'lucide-react';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import Table from '../../components/ui/Table';
import Pagination from '../../components/ui/Pagination';
import Modal from '../../components/ui/Modal';
import ledgerService from '../../services/ledgerService';
import { saveBlob } from '../../services/posService';
import { getAdminAccessState } from '../../utils/adminAccessState';
import useAuth from '../../hooks/useAuth';
import { canAdmin } from '../../../../shared/adminAccess.js';
import { ledgerAccountLabel, ledgerMoney, ledgerTypeLabels } from '../../../../shared/ledger.js';

const fieldClass = 'mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold disabled:opacity-50';
const listInitial = { search: '', role: 'all', balance: 'all', sortBy: 'balance', sortOrder: 'desc', page: 1, limit: 25 };
const statementInitial = { from: '', to: '', sortOrder: 'desc', page: 1, limit: 50 };
const clean = value => Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== ''));
const date = value => value ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false }) : '—';
const billUrl = doc => `/admin/pos?${doc.documentType === 'delivery-note' ? 'deliveryNote' : 'invoice'}=${doc.saleId || doc._id}`;
const Field = ({ label, children }) => <label className="min-w-0 text-xs font-semibold text-muted-foreground">{label}{React.cloneElement(children, { 'aria-label': label })}</label>;
const Balance = ({ value }) => <span className={value > 0 ? 'font-bold text-rose-700' : value < 0 ? 'font-bold text-emerald-700' : 'font-bold'}>{ledgerMoney(Math.abs(value || 0))}{value < 0 ? ' credit' : ''}</span>;
const Card = ({ label, children }) => <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><div className="mt-2 break-words text-xl font-bold">{children}</div></div>;

export default function AdminLedgerPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';
  return <LedgerWorkspace key={id || `accounts:${initialSearch}`} id={id} initialSearch={initialSearch} />;
}

function LedgerWorkspace({ id, initialSearch }) {
  const { adminUser, user } = useAuth();
  const access = getAdminAccessState() || adminUser || user;
  const canWrite = canAdmin(access, 'ledger', 'write');
  const canViewBills = canAdmin(access, 'pos', 'read');
  const [filters, setFilters] = useState(() => ({ ...listInitial, search: initialSearch })), [period, setPeriod] = useState(statementInitial);
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [version, setVersion] = useState(0), [notice, setNotice] = useState(''), [exporting, setExporting] = useState('');
  const [savedEntryId, setSavedEntryId] = useState('');
  const [form, setForm] = useState(null), [busy, setBusy] = useState(false), [formError, setFormError] = useState('');
  const invalidPeriod = id && period.from && period.to && period.from > period.to;
  useEffect(() => {
    if (invalidPeriod) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const result = id ? await ledgerService.account(id, clean(period), controller.signal) : await ledgerService.accounts(filters, controller.signal);
        if (!controller.signal.aborted) setData(result);
      } catch (err) { if (!controller.signal.aborted) { setData(null); setError(err.response?.data?.message || 'Could not load the ledger. Try Refresh.'); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, id ? 0 : 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [id, filters, period, version, invalidPeriod]);
  useEffect(() => { const refresh = () => setVersion(v => v + 1); window.addEventListener('focus', refresh); return () => window.removeEventListener('focus', refresh); }, []);
  const updateFilter = (key, value) => setFilters(previous => ({ ...previous, [key]: value, page: 1 }));
  const updatePeriod = (key, value) => setPeriod(previous => ({ ...previous, [key]: value, page: 1 }));
  const openAction = (type, event) => {
    setFormError('');
    setForm({ type, amount: '', targetBalance: data.balance.toFixed(2), method: 'cash', reason: '', reference: '', dueDate: '', allowAdvance: false, billId: '', selectedBill: null,
      clearMode: data.balance > 0 ? 'payment' : 'adjustment', expectedBalance: data.balance, requestId: crypto.randomUUID(), ...(event ? { reversalOf: event.entryId, original: event } : {}) });
  };
  const edit = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const save = async event => {
    event.preventDefault(); setBusy(true); setFormError('');
    const { original: _original, stale: _stale, ...values } = form;
    const body = { requestId: values.requestId, type: values.type, expectedBalance: values.expectedBalance, reason: values.reason, reference: values.reference };
    if (['debit', 'credit', 'payment', 'refund'].includes(values.type)) body.amount = Number(values.amount);
    if (values.type === 'set-balance') body.targetBalance = Number(values.targetBalance);
    if (values.type === 'clear') body.clearMode = values.clearMode;
    if (['payment', 'refund'].includes(values.type) || values.type === 'clear' && values.clearMode === 'payment') body.method = values.method;
    if (values.type === 'payment') { body.allowAdvance = values.allowAdvance; body.allocationMode = values.billId ? 'bill' : 'account'; if (values.billId) body.billId = values.billId; }
    if (['debit', 'set-balance'].includes(values.type) && values.dueDate) body.dueDate = values.dueDate;
    if (values.type === 'reversal') body.reversalOf = values.reversalOf;
    try {
      const entry = await ledgerService.createEntry(id, body);
      setSavedEntryId(String(entry._id || ''));
      setForm(null); setPeriod(statementInitial);
      setNotice('Ledger updated. The entry is saved in the account history. Showing the latest movements across all dates.');
      setLoading(true); setVersion(v => v + 1);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save. Retry this action to safely check whether it was recorded.');
      if (err.response?.status === 409) { setLoading(true); setForm(previous => ({ ...previous, stale: true })); setVersion(v => v + 1); }
    } finally { setBusy(false); }
  };
  const exportFile = async format => {
    setExporting(format); setError('');
    try {
      const result = id ? await ledgerService.exportStatement(id, { ...clean(period), format }) : await ledgerService.exportAccounts({ ...filters, format });
      saveBlob(result.data, `vinexus-ledger-${id || 'register'}.${format}`);
    } catch (err) {
      let message = err.response?.data?.message;
      if (err.response?.data instanceof Blob) { try { message = JSON.parse(await err.response.data.text()).message; } catch { /* Use a readable fallback for non-JSON errors. */ } }
      setError(message || 'Could not export the ledger. Try a narrower date range or filters.');
    } finally { setExporting(''); }
  };
  const toolbar = <div className="flex flex-wrap gap-2"><button className={buttonClass} disabled={busy} onClick={() => setVersion(v => v + 1)}><RefreshCw size={15} />Refresh</button>{[['pdf', 'PDF'], ['xlsx', 'Excel']].map(([format, label]) => <button key={format} className={buttonClass} disabled={Boolean(loading || exporting || !data || invalidPeriod)} onClick={() => exportFile(format)}><Download size={15} />{exporting === format ? 'Exporting…' : `Export ${label}`}</button>)}</div>;
  const account = id && data?.user;
  const isAccountLoaded = account && account._id === id;
  const moneyInput = (value, key, label, signed = false) => <Field label={label}><input className={fieldClass} type="number" min={signed ? -100000000 : '0.01'} max={form?.type === 'payment' && form.selectedBill ? form.selectedBill.balanceDue : 100000000} step="0.01" required value={value} onChange={e => edit(key, e.target.value)} /></Field>;
  let preview = form?.expectedBalance || 0;
  if (form) {
    if (form.type === 'set-balance') preview = Number(form.targetBalance);
    else if (form.type === 'clear') preview = 0;
    else if (form.type === 'reversal') preview -= form.original.effect;
    else preview += (['credit', 'payment'].includes(form.type) ? -1 : 1) * Number(form.amount || 0);
  }
  return <div className="min-w-0 space-y-5">
    <AdminPageHeader title={id ? 'Account ledger statement' : 'Account ledger'} subtitle="Customer and dealer dues, credits, receipts and adjustments. Positive balance is due from the account; a credit is owed to the account." />
    {id && <LedgerAccountSearch disabled={busy} />}
    {id && <Link className="inline-flex items-center gap-2 text-sm font-semibold text-primary" to="/admin/ledger"><ArrowLeft size={15} />All ledger accounts</Link>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {(error || invalidPeriod) && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{invalidPeriod ? 'From date must be before the to date.' : error}</p>}
    {!id ? <>
      <div className="grid gap-3 sm:grid-cols-3">{[['Outstanding', 'outstanding'], ['Overdue', 'overdue'], ['Account credits', 'credit']].map(([label, key]) => <Card key={key} label={label}>{loading ? '…' : ledgerMoney(data?.summary?.[key])}</Card>)}</div>
      <section className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-end justify-between gap-4"><h2 className="flex items-center gap-2 font-bold"><BookOpen size={18} />All customer & dealer accounts</h2>{toolbar}</div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Field label="Search accounts"><input className={fieldClass} placeholder="Name, firm, email or phone" value={filters.search} onChange={e => updateFilter('search', e.target.value)} /></Field>
          <Field label="Account type"><select className={fieldClass} value={filters.role} onChange={e => updateFilter('role', e.target.value)}><option value="all">All accounts</option><option value="dealer">B2B · Dealer</option><option value="customer">B2C · Customer</option><option value="installer">B2C · Installer</option></select></Field>
          <Field label="Balance filter"><select className={fieldClass} value={filters.balance} onChange={e => updateFilter('balance', e.target.value)}>{[['all', 'All accounts'], ['outstanding', 'Outstanding dues'], ['overdue', 'Overdue'], ['credit', 'Credit balances'], ['clear', 'Cleared accounts']].map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
          <Field label="Sort by"><select className={fieldClass} value={filters.sortBy} onChange={e => updateFilter('sortBy', e.target.value)}><option value="balance">Net outstanding</option><option value="overdue">Overdue</option><option value="name">Name</option></select></Field>
          <Field label="Sort direction"><select className={fieldClass} value={filters.sortOrder} onChange={e => updateFilter('sortOrder', e.target.value)}><option value="desc">Descending</option><option value="asc">Ascending</option></select></Field>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><p>Totals follow these filters. Bills and unconverted delivery notes are counted once. Exports include every matched account, up to 10,000.</p><button className={buttonClass} onClick={() => setFilters(listInitial)}>Clear filters</button></div>
      </section>
      <Table isLoading={loading} data={data?.accounts || []} emptyMessage="No accounts match these filters." columns={[
        { key: 'name', header: 'Account', render: (_, row) => <div className="min-w-40"><Link className="font-bold text-primary underline" to={`/admin/ledger/${row._id}`}>{row.name}</Link><p className="mt-1 text-xs text-muted-foreground">{ledgerAccountLabel(row.role)} · {row.accountStatus}</p></div> },
        { key: 'phone', header: 'Contact', render: (_, row) => <div className="min-w-36"><p>{row.phone || '—'}</p><p className="mt-1 text-xs text-muted-foreground">{row.email}</p></div> },
        { key: 'documentDue', header: 'Bill dues', render: value => ledgerMoney(value) },
        { key: 'balance', header: 'Net outstanding', render: value => <Balance value={value} /> },
        { key: 'overdue', header: 'Overdue', render: value => ledgerMoney(value) },
        { key: 'lastActivity', header: 'Last movement (IST)', render: value => date(value) },
        { key: '_id', header: 'Actions', render: value => <Link className={buttonClass} to={`/admin/ledger/${value}`}>Open ledger</Link> },
      ]} />
      {!loading && data && <Pagination currentPage={filters.page} totalPages={data.pages} totalItems={data.total} pageSize={filters.limit} onPageChange={page => setFilters(previous => ({ ...previous, page }))} />}
    </> : !isAccountLoaded ? <p className="py-6 text-sm text-muted-foreground">{loading ? 'Loading account ledger…' : 'Account ledger unavailable.'}</p> : <>
      <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-bold">{account.name || account.fullName}</h2><p className="mt-1 text-sm text-muted-foreground">{ledgerAccountLabel(account.role)} · {account.phone || 'No phone'} · {account.email || 'No email'}</p></div>{toolbar}</div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Card label="Current net outstanding"><Balance value={data.balance} /></Card><Card label="Bill dues before account credits">{ledgerMoney(data.documentDue)}</Card><Card label="Account adjustments / unallocated funds">{ledgerMoney(data.accountMovement)}</Card><Card label="Overdue after account credits">{ledgerMoney(data.overdue)}</Card></div>
        {data.refundDue > 0 && <p className="text-sm text-muted-foreground">Bills include {ledgerMoney(data.refundDue)} owed back to this account. This is already deducted from the net outstanding.</p>}
        {canWrite && <div className="flex flex-wrap gap-2">{[['payment', Wallet, 'Receive payment'], ['debit', Plus, 'Add due / opening balance'], ['credit', Plus, 'Add credit'], ['set-balance', Pencil, 'Edit outstanding'], ['clear', CheckCircle2, 'Clear outstanding'], ['refund', Wallet, 'Refund credit']].map(([type, Icon, label]) => <button key={type} className={buttonClass} disabled={loading || busy || type === 'clear' && data.balance === 0 || type === 'refund' && data.balance >= 0} onClick={() => openAction(type)}><Icon size={15} />{label}</button>)}</div>}
        <p className="text-xs text-muted-foreground">Receive payment against a selected bill, or leave it as an account receipt without changing bill payments. Clearing the outstanding through payment applies to the oldest due bills first. Account adjustments and advance credits affect the net ledger balance; they do not change invoice totals or count as cash received.</p>
      </section>
      <section className="space-y-3"><h2 className="font-bold">Due-date ageing</h2><div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{[['current', 'Not yet due / no due date'], ['days1to30', '1–30 days overdue'], ['days31to60', '31–60 days overdue'], ['days61to90', '61–90 days overdue'], ['over90', 'Over 90 days overdue']].map(([key, label]) => <Card key={key} label={label}>{ledgerMoney(data.aging?.[key])}</Card>)}</div></section>
      <details className="rounded-xl border border-border bg-card p-4"><summary className="cursor-pointer font-bold">Open bills & refunds ({data.documents?.length || 0})</summary><div className="mt-4 max-h-80 space-y-2 overflow-auto">{(data.documents || []).map(doc => <div key={doc._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"><div>{canViewBills ? <Link className="font-semibold text-primary underline" to={billUrl(doc)}>{doc.invoiceNumber}</Link> : <span className="font-semibold">{doc.invoiceNumber}</span>}<p className="mt-1 text-xs text-muted-foreground">{doc.documentType === 'delivery-note' ? 'Delivery note' : 'Invoice'}{doc.dueDate ? ` · Due ${doc.dueDate}` : ' · No due date'}</p></div><div><p>Due {ledgerMoney(doc.balanceDue)}</p>{doc.refundDue > 0 && <p>Refund {ledgerMoney(doc.refundDue)}</p>}</div></div>)}{!data.documents?.length && <p className="text-sm text-muted-foreground">No open bill dues or refunds.</p>}</div></details>
      <section className="space-y-4 rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold">Statement & movement history</h2><p className="mt-1 text-xs text-muted-foreground">{period.sortOrder === 'asc' ? 'Oldest first.' : 'Newest first.'} Running balances follow the actual chronological movement order. All times are IST.</p></div><div className="flex flex-wrap items-end gap-3"><Field label="Movement order"><select className={fieldClass} value={period.sortOrder} onChange={e => updatePeriod('sortOrder', e.target.value)}><option value="desc">Newest first</option><option value="asc">Oldest first</option></select></Field><Field label="From date (IST)"><input className={fieldClass} type="date" value={period.from} onChange={e => updatePeriod('from', e.target.value)} /></Field><Field label="To date (IST)"><input className={fieldClass} type="date" value={period.to} onChange={e => updatePeriod('to', e.target.value)} /></Field><button className={buttonClass} onClick={() => setPeriod(statementInitial)}>All dates</button></div></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Opening balance', data.statement?.openingBalance], ['Period debits', data.statement?.debit], ['Period credits', data.statement?.credit], ['Closing balance', data.statement?.closingBalance]].map(([label, value]) => <Card key={label} label={label}>{ledgerMoney(value)}</Card>)}</div>
        <Table className="max-h-[65vh]" isLoading={loading} data={data.events || []} emptyMessage="No movements in this period." columns={[
          { key: 'createdAt', header: 'Recorded (IST)', className: 'min-w-36', render: value => date(value) },
          { key: 'description', header: 'Movement / notes', className: 'min-w-64 max-w-md', render: (_, row) => <div><p className="font-semibold">{row.description}{row.entryId === savedEntryId && <span className="ml-2 rounded bg-emerald-100 px-2 py-1 text-xs text-emerald-800">Just saved</span>}{row.reversed ? ' · Reversed' : ''}</p>{row.reason && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">{row.reason}</p>}{row.allocationMode === 'account' && <p className="mt-1 text-xs text-muted-foreground">Account receipt · No bill selected</p>}{row.number && <p className="mt-1 text-xs">{row.type === 'payment' && 'Received against bill: '}{canViewBills ? <Link className="text-primary underline" to={billUrl(row)}>{row.number}</Link> : row.number}</p>}{(row.method || row.reference || row.actor) && <p className="mt-1 text-xs text-muted-foreground">{[row.method?.toUpperCase(), row.reference, row.actor].filter(Boolean).join(' · ')}</p>}{row.dueDate && <p className="mt-1 text-xs">Due {row.dueDate}</p>}{row.allocations?.length > 0 && <details className="mt-2 text-xs"><summary className="cursor-pointer text-primary">Applied to {row.allocations.length} bill(s)</summary>{row.allocations.map(allocation => <p className="mt-1" key={allocation.saleId}>{allocation.number} · {ledgerMoney(allocation.amount)}</p>)}</details>}</div> },
          { key: 'debit', header: 'Debit', render: value => value ? ledgerMoney(value) : '—' }, { key: 'credit', header: 'Credit', render: value => value ? ledgerMoney(value) : '—' },
          { key: 'balance', header: 'Running balance', render: value => <Balance value={value} /> },
          ...(canWrite ? [{ key: 'entryId', header: 'Actions', render: (_, row) => row.entryId && row.type !== 'reversal' && !row.reversed ? <button className={buttonClass} disabled={loading || busy} onClick={() => openAction('reversal', row)}><RotateCcw size={14} />Reverse entry</button> : '—' }] : []),
        ]} />
        {!loading && <Pagination currentPage={period.page} totalPages={data.pages} totalItems={data.total} pageSize={period.limit} onPageChange={page => setPeriod(previous => ({ ...previous, page }))} />}
      </section>
    </>}
    <Modal isOpen={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} closeOnOutsideClick={!busy} title={form ? ledgerTypeLabels[form.type] : 'Ledger action'} description="Every change is recorded with your name, time and reason. Existing entries are corrected through a reversal.">
      {form && <form onSubmit={save} className="space-y-4">
        <p className="text-sm">Current balance: <Balance value={form.expectedBalance} /></p>
        {form.type === 'reversal' && <p className="rounded-lg bg-muted p-3 text-sm">Reverse {form.original.description} of {ledgerMoney(Math.abs(form.original.effect))}. Any linked payment or refund will be reversed on its bill.</p>}
        <fieldset disabled={busy || form.stale} className="space-y-4">
          {['debit', 'credit', 'payment', 'refund'].includes(form.type) && moneyInput(form.amount, 'amount', 'Amount (INR)')}
          {form.type === 'set-balance' && <>{moneyInput(form.targetBalance, 'targetBalance', 'New outstanding (INR)', true)}<p className="text-xs text-muted-foreground">Use a negative amount for an account credit. A dated adjustment records the difference from the current balance.</p></>}
          {form.type === 'clear' && <fieldset className="space-y-2 text-sm"><legend className="mb-2 font-semibold">How should this balance be cleared?</legend><label className="flex items-center gap-2"><input type="radio" name="clearMode" value="payment" checked={form.clearMode === 'payment'} disabled={form.expectedBalance <= 0} onChange={() => edit('clearMode', 'payment')} />Collect the outstanding payment</label><label className="flex items-center gap-2"><input type="radio" name="clearMode" value="adjustment" checked={form.clearMode === 'adjustment'} onChange={() => edit('clearMode', 'adjustment')} />Write off / adjust the balance to zero</label></fieldset>}
          {(form.type === 'payment' || form.type === 'refund' || form.type === 'clear' && form.clearMode === 'payment') && <><Field label="Payment method"><select className={fieldClass} value={form.method} onChange={e => edit('method', e.target.value)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank transfer</option></select></Field><Field label="Payment reference (optional)"><input className={fieldClass} maxLength={150} value={form.reference} onChange={e => edit('reference', e.target.value)} /></Field></>}
          {form.type === 'payment' && <LedgerBillPicker userId={id} selected={form.selectedBill} onChange={bill => setForm(previous => ({ ...previous, billId: bill?._id || '', selectedBill: bill, allowAdvance: false }))} />}
          {form.type === 'payment' && !form.billId && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.allowAdvance} onChange={e => edit('allowAdvance', e.target.checked)} />Allow an advance payment above the outstanding; keep the excess as account credit</label>}
          {['debit', 'set-balance'].includes(form.type) && <Field label="Due date (optional)"><input className={fieldClass} type="date" value={form.dueDate} onChange={e => edit('dueDate', e.target.value)} /></Field>}
          <Field label="Reason / notes"><textarea className={fieldClass} rows={3} required minLength={3} maxLength={1000} placeholder={form.type === 'debit' ? 'Opening balance or reason for the additional due…' : 'Explain this ledger change…'} value={form.reason} onChange={e => edit('reason', e.target.value)} /></Field>
        </fieldset>
        <p className="rounded-lg bg-muted p-3 text-sm">Resulting balance: <Balance value={preview} /></p>
        {formError && <p role="alert" className="text-sm text-rose-700">{formError}</p>}
        {form.stale && <button className={buttonClass} type="button" disabled={loading || !isAccountLoaded} onClick={() => { setForm(previous => ({ ...previous, stale: false, expectedBalance: data.balance })); setFormError(''); }}>Review latest balance: {ledgerMoney(data?.balance)}</button>}
        <div className="flex justify-end gap-2"><button className={buttonClass} type="button" disabled={busy} onClick={() => setForm(null)}>Cancel</button><button className={`${buttonClass} bg-primary text-primary-foreground`} type="submit" disabled={busy || form.stale}>{busy ? 'Saving…' : 'Save ledger entry'}</button></div>
      </form>}
    </Modal>
  </div>;
}
