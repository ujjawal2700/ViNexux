import { POS_ENABLED } from '../../../../shared/operationsAvailability.js';
import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, BarChart3, Filter } from 'lucide-react';
import adminService from '../../services/adminService';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import Table from '../../components/ui/Table';
import Pagination from '../../components/ui/Pagination';
import { saveBlob } from '../../services/posService';
import { REPORT_DEFINITIONS, REPORT_FILTER_OPTIONS, formatReportValue } from '../../../../shared/reportDefinitions.js';

const inputClass = 'mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold disabled:opacity-50';
const initial = { type: POS_ENABLED ? 'sales' : 'enquiries', from: '', to: '', startTime: '', endTime: '', search: '', sortBy: 'createdAt', sortOrder: 'desc', page: 1, limit: 25 };
const todayIST = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const clean = filters => Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''));
const Field = ({ label, children }) => <label className="min-w-0 text-xs font-semibold text-muted-foreground">{label}{React.cloneElement(children, { 'aria-label': label })}</label>;

export default function AdminReportsPage() {
  const [filters, setFilters] = useState(initial);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [options, setOptions] = useState({ products: [], categories: [], brands: [], admins: [] });
  const [lookupSearch, setLookupSearch] = useState('');
  const [lookupError, setLookupError] = useState('');
  const definition = REPORT_DEFINITIONS[filters.type];
  const update = (key, value) => setFilters(previous => ({ ...previous, [key]: value, page: 1 }));
  const validation = filters.from && filters.to && filters.from > filters.to ? 'From date must be before the to date.' : filters.minAmount !== undefined && filters.minAmount !== '' && filters.maxAmount !== undefined && filters.maxAmount !== '' && Number(filters.minAmount) > Number(filters.maxAmount) ? 'Minimum amount exceeds maximum.' : '';
  useEffect(() => {
    if (validation) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError(''); setReport(null);
      try {
        const response = await adminService.getDetailedReport(clean(filters), { signal: controller.signal });
        if (!controller.signal.aborted) setReport(response.data || response);
      } catch (err) { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Could not load this report. Try again.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, refresh, validation]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      adminService.getReportOptions(lookupSearch).then(response => { if (active) { setOptions(response.data || response); setLookupError(''); } }).catch(() => { if (active) setLookupError('Could not load filter choices. Retry with Refresh.'); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [lookupSearch, refresh]);
  const exportReport = async format => {
    setExporting(format); setError('');
    try {
      const response = await adminService.exportDetailedReport({ ...clean(filters), format });
      saveBlob(response.data, `vinexus-${filters.type}-report.${format}`);
    } catch (err) {
      let message = err.response?.data?.message;
      if (err.response?.data instanceof Blob) { try { message = JSON.parse(await err.response.data.text()).message; } catch { /* Use the fallback below for non-JSON errors. */ } }
      setError(message || 'Export failed. Narrow your filters or try again.');
    } finally { setExporting(''); }
  };
  const preset = value => {
    if (!value) return;
    const today = todayIST(); let from = today;
    if (value === 'week') from = new Date(new Date(`${today}T00:00:00Z`).getTime() - 6 * 86400000).toISOString().slice(0, 10);
    if (value === 'month') from = `${today.slice(0, 7)}-01`;
    if (value === 'year') from = `${today.slice(0, 4)}-01-01`;
    setFilters(previous => ({ ...previous, from: value === 'all' ? '' : from, to: value === 'all' ? '' : today, page: 1 }));
  };
  const selectFilter = key => {
    const [label, choices] = REPORT_FILTER_OPTIONS[key];
    return <Field key={key} label={label}><select className={inputClass} value={filters[key] || ''} onChange={e => update(key, e.target.value)}><option value="">All</option>{choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></Field>;
  };
  const referenceFilter = (key, label, entries) => <Field key={key} label={label}><select className={inputClass} value={filters[key] || ''} onChange={e => update(key, e.target.value)}><option value="">All</option>{filters[key] && !entries.some(row => row._id === filters[key]) && <option value={filters[key]}>Selected {label.toLowerCase()}</option>}{entries.map(row => <option key={row._id} value={row._id}>{row.name || row.fullName}{row.sku ? ` · ${row.sku}` : ''}</option>)}</select></Field>;
  return <div className="min-w-0 space-y-5">
    <AdminPageHeader title="Analytics & reports" subtitle="Detailed operational reports across your catalogue, enquiries, accounts and orders. All dates and times use IST." />
    <section className="space-y-5 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Field label="Report type"><select className={`${inputClass} min-w-56`} value={filters.type} onChange={e => { setReport(null); setFilters({ ...initial, type: e.target.value }); setLookupSearch(''); }}>{Object.entries(REPORT_DEFINITIONS).filter(([key])=>POS_ENABLED || !['sales','returns'].includes(key)).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}</select></Field>
        <div className="flex flex-wrap gap-2"><button className={buttonClass} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={15} />Refresh</button>{[['pdf', 'PDF'], ['xlsx', 'Excel']].map(([format, label]) => <button key={format} className={buttonClass} disabled={Boolean(exporting || validation || loading || !report)} onClick={() => exportReport(format)}><Download size={15} />{exporting === format ? 'Exporting…' : `Export ${label}`}</button>)}</div>
      </div>
      <div className="flex items-center gap-2 border-t border-border pt-4 text-sm font-bold"><Filter size={15} />Filters <span className="text-xs font-normal text-muted-foreground">{definition.dateLabel} date</span></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Date range"><select className={inputClass} value="" onChange={e => preset(e.target.value)}><option value="">Custom / select preset</option><option value="today">Today</option><option value="week">Last 7 days</option><option value="month">This month</option><option value="year">This year</option><option value="all">All time</option></select></Field>
        <Field label="From date (IST)"><input className={inputClass} type="date" value={filters.from} onChange={e => update('from', e.target.value)} /></Field>
        <Field label="To date (IST)"><input className={inputClass} type="date" value={filters.to} onChange={e => update('to', e.target.value)} /></Field>
        <Field label="Search"><input className={inputClass} placeholder="Name, bill, lead, product, SKU or phone" value={filters.search} onChange={e => update('search', e.target.value)} /></Field>
        <Field label="Time from (IST)"><input className={inputClass} type="time" value={filters.startTime} onChange={e => update('startTime', e.target.value)} /></Field>
        <Field label="Time to (IST)"><input className={inputClass} type="time" value={filters.endTime} onChange={e => update('endTime', e.target.value)} /></Field>
        {definition.filters.filter(key => REPORT_FILTER_OPTIONS[key]).map(selectFilter)}
        {definition.filters.includes('categoryId') && referenceFilter('categoryId', 'Category', options.categories || [])}
        {definition.filters.includes('brandId') && referenceFilter('brandId', 'Brand', options.brands || [])}
        {definition.filters.includes('assignedTo') && referenceFilter('assignedTo', 'Assigned administrator', options.admins || [])}
        {definition.filters.includes('productId') && <><Field label="Find a product"><input className={inputClass} placeholder="Search product choices by name / SKU" value={lookupSearch} onChange={e => setLookupSearch(e.target.value)} /></Field>{referenceFilter('productId', 'Product', options.products || [])}</>}
        {['city', 'state', 'minAmount', 'maxAmount'].filter(key => definition.filters.includes(key)).map(key => <Field key={key} label={{ city: 'City', state: 'State', minAmount: 'Minimum value (INR)', maxAmount: 'Maximum value (INR)' }[key]}><input className={inputClass} type={key.includes('Amount') ? 'number' : 'text'} min={key.includes('Amount') ? 0 : undefined} step={key.includes('Amount') ? '0.01' : undefined} value={filters[key] || ''} onChange={e => update(key, e.target.value)} /></Field>)}
        <Field label="Sort by"><select className={inputClass} value={filters.sortBy} onChange={e => update('sortBy', e.target.value)}>{definition.columns.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
        <Field label="Sort direction"><select className={inputClass} value={filters.sortOrder} onChange={e => update('sortOrder', e.target.value)}><option value="desc">Descending</option><option value="asc">Ascending</option></select></Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"><p>Exports include every matching row, up to 10,000. A time range can cross midnight. Enquiry values are estimates, not sales.</p><button className={buttonClass} onClick={() => { setFilters({ ...initial, type: filters.type }); setLookupSearch(''); }}>Clear filters</button></div>
      {lookupError && <p role="status" className="text-sm text-amber-700">{lookupError}</p>}
    </section>
    {(validation || error) && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{validation || error}</div>}
    {!validation && <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{['count', ...definition.totals].map(key => { const c = definition.columns.find(column => column.key === key); return <div key={key} className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{key === 'count' ? 'Matching records' : c?.label || key}</p><p className="mt-2 break-words text-xl font-bold">{loading ? '…' : formatReportValue(report?.summary?.[key] || 0, c?.type)}</p></div>; })}</div>
      <section className="min-w-0 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-bold"><BarChart3 size={18} />{definition.label}</h2><Field label="Rows per page"><select className={inputClass} value={filters.limit} onChange={e => update('limit', Number(e.target.value))}>{[25, 50, 100].map(n => <option key={n}>{n}</option>)}</select></Field></div>
        <Table cards={false} className="max-h-[65vh]" isLoading={loading} columns={definition.columns.map(c => ({ key: c.key, header: c.label, className: 'min-w-36 max-w-sm', render: value => <span className={`block ${c.type === 'money' || c.type === 'date' ? 'whitespace-nowrap' : 'whitespace-pre-wrap break-words'}`}>{formatReportValue(value, c.type)}</span> }))} data={report?.rows || []} emptyMessage={error ? 'The report could not be loaded.' : 'No records match these filters.'} />
        {!loading && report && <Pagination currentPage={filters.page} totalPages={report.pages || 1} totalItems={report.total || 0} pageSize={filters.limit} onPageChange={page => setFilters(previous => ({ ...previous, page }))} />}
        <p className="text-xs text-muted-foreground">Totals cover all matched records. Product stock value uses current customer prices.</p>
      </section>
    </>}
  </div>;
}
