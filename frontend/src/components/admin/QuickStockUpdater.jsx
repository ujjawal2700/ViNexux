import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PackagePlus, Search, RefreshCw } from 'lucide-react';
import adminService from '../../services/adminService';
import Input from '../ui/Input';
import Button from '../ui/Button';
import StockUpdateDialog from './StockUpdateDialog';

export default function QuickStockUpdater() {
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null), [target, setTarget] = useState(null), [notice, setNotice] = useState('');
  const query = search.trim(), limit = 5;
  const requestKey = `${query}:${page}:${refresh}`;
  const current = result?.key === requestKey ? result : null;
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await adminService.searchStockProducts({ search: query, page, limit }, { signal: controller.signal, skipGlobalLoader: true });
        if (!controller.signal.aborted) setResult({ key: requestKey, products: res.data.products, pagination: res.data.pagination });
      } catch (err) {
        if (!controller.signal.aborted) setResult({ key: requestKey, error: err.response?.data?.message || 'Could not search stock. Please try again.' });
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, page, requestKey]);

  return <section id="dashboard-stock-updater" aria-labelledby="stock-title" className="min-w-0 scroll-mt-24 rounded-2xl border border-border bg-card p-4">
    <div className="mb-3 flex items-start justify-between gap-3"><div><h2 id="stock-title" className="flex items-center gap-2 text-sm font-bold"><PackagePlus size={17} className="text-primary" />Quick stock update</h2><p className="mt-1 text-xs text-muted-foreground">Find a product, then add or remove stock.</p></div><Link to="/admin/products" className="shrink-0 text-xs font-semibold text-primary hover:underline">View inventory</Link></div>
    <Input id="dashboard-stock-search" type="search" aria-label="Search products to update stock" maxLength={100} leftIcon={<Search size={16} />} placeholder="Product name, model, SKU or ID" value={search} onChange={event => { setSearch(event.target.value); setPage(1); setNotice(''); }} />
    {notice && <p role="status" className="mt-3 text-xs text-emerald-700">{notice}</p>}
    {!query ? <p className="mt-3 text-xs text-muted-foreground">Search to get started. Stock changes are saved after you confirm.</p> : <div className="mt-3" aria-busy={!current}>
      {!current ? <p role="status" className="py-2 text-xs text-muted-foreground">Searching products…</p> : current.error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-rose-700">{current.error}<button type="button" className="font-semibold underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></div> : <>
        <div className="mb-2 flex items-center justify-between gap-2"><p role="status" className="text-xs text-muted-foreground">{current.pagination.total} matching products</p><button type="button" aria-label="Refresh stock products" onClick={() => setRefresh(value => value + 1)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><RefreshCw size={14} /></button></div>
        {!current.products.length ? <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">No products found. Try another name, model or SKU.</p> : <ul aria-label="Stock search results" className="max-h-64 divide-y divide-border overflow-y-auto overscroll-contain rounded-lg border border-border">{current.products.map(product => <li key={product._id} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{product.name}</p><p className="mt-0.5 break-words text-[11px] text-muted-foreground">{[product.modelNumber || product.model, product.sku, !product.isActive && 'Inactive'].filter(Boolean).join(' · ')}</p></div>
          <div className="shrink-0 text-right"><span className="block text-[10px] text-muted-foreground">In stock</span><strong className="text-sm tabular-nums">{product.stockQuantity || 0}</strong></div>
          <Button variant="outline" size="sm" aria-label={`Update stock for ${product.name}`} onClick={() => setTarget(product)}>Update</Button>
        </li>)}</ul>}
        {current.pagination.totalPages > 1 && <div className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="text-muted-foreground">Page {page} of {current.pagination.totalPages}</span><div className="flex gap-2"><button type="button" className="rounded border border-border px-2 py-1.5 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><button type="button" className="rounded border border-border px-2 py-1.5 disabled:opacity-40" disabled={page >= current.pagination.totalPages} onClick={() => setPage(value => value + 1)}>Next</button></div></div>}
      </>}
    </div>}
    {target && <StockUpdateDialog product={target} onClose={() => setTarget(null)} onUpdated={updated => {
      setResult(previous => previous?.products ? { ...previous, products: previous.products.map(item => item._id === updated._id ? { ...item, stockQuantity: updated.stockQuantity, variants: updated.variants } : item) } : previous);
      setNotice(`${target.name}: stock updated to ${updated.stockQuantity}.`);
    }} />}
  </section>;
}
