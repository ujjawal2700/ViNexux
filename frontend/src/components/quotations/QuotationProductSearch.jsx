import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminQuoteRequest } from '../../services/adminQuotationService';
import { quoteMoney } from '../../../../shared/cctvQuote.js';
import { quotationProductPath } from '../../../../shared/adminQuotation.js';
import Button from '../ui/Button';

export default function QuotationProductSearch({ userId, onSelect, disabled = false }) {
  const [search, setSearch] = useState(''), [page, setPage] = useState(1);
  const [products, setProducts] = useState([]), [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const query = search.trim();
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const result = await adminQuoteRequest('/products', { params: { search: query, page, limit: 20, userId: userId || undefined }, signal: controller.signal });
        if (!controller.signal.aborted) {
          setProducts(previous => page === 1 ? result.products : [...previous, ...result.products]);
          setPagination(result.pagination);
        }
      } catch (err) { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Could not search products.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, page, userId, retry]);
  useEffect(() => { setProducts([]); setPagination(null); setPage(1); }, [userId]);
  return <section className="space-y-3 rounded-xl border bg-slate-50 p-4" aria-label="Add catalog product">
    <label className="block text-sm font-semibold">Search products<input type="search" maxLength="100" disabled={disabled} value={search} placeholder="Search product name, model or SKU" className="mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm" onChange={event => { setSearch(event.target.value); setPage(1); setProducts([]); setPagination(null); setError(''); }} /></label>
    <p className="text-xs text-slate-600">Select a product or variant to add it. Review the suggested unit price before GST.</p>
    {query.length >= 2 && <>
      {loading && <p role="status" className="text-sm">Searching products…</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error} <button type="button" disabled={disabled} onClick={() => setRetry(value => value + 1)} className="underline">Retry</button></p>}
      {!loading && !error && pagination && products.length === 0 && <p role="status" className="text-sm">No matching products. Try another name, model or SKU.</p>}
      {products.length > 0 && <ul aria-label="Matching quotation products" className="max-h-72 divide-y overflow-auto rounded-lg border bg-white">{products.map(product => <li key={`${product.productId}:${product.variantId || ''}`} className="flex min-w-0 items-start gap-3 p-3">
        <button type="button" disabled={disabled} aria-label={`Add ${product.name} to quotation`} className="min-w-0 flex-1 text-left text-sm disabled:opacity-50" onClick={() => { if (onSelect(product) !== false) { setSearch(''); setProducts([]); setPagination(null); setPage(1); setLoading(false); setError(''); } }}>
          <strong className="block break-words text-primary">{product.name}</strong>
          <span className="mt-1 block break-words text-xs text-slate-600">{[product.modelNumber && `Model: ${product.modelNumber}`, product.sku && `SKU: ${product.sku}`].filter(Boolean).join(' · ')}</span>
          <span className="mt-1 block text-xs">{quoteMoney(product.unitPrice)} · {product.stockQuantity > 0 ? `${product.stockQuantity} in stock` : 'Availability to confirm'}</span>
        </button>
        <Link to={quotationProductPath(product)} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-primary underline">View product</Link>
      </li>)}</ul>}
      {pagination && page < pagination.totalPages && <Button type="button" variant="outline" size="sm" disabled={disabled || loading} onClick={() => setPage(value => value + 1)}>Load more products</Button>}
    </>}
  </section>;
}
