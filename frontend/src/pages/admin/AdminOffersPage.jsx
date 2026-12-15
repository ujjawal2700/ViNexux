import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Gift, Image as ImageIcon, Package, CalendarDays, ArrowRight, ChevronLeft, ChevronRight, Trash2, X, Upload, Eye, Info, Check } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import OfferPoster from '../../components/offers/OfferPoster';
import '../../components/offers/offer-ui.css';
import { offerIsLive } from '../../../../shared/offerRewards.js';

const empty = () => ({ name: '', description: '', posterUrl: '', isActive: false, startsAt: null, endsAt: null, eligibility: 'products', productIds: [], brandId: null, categoryIds: [], minimumQuantity: 10, rewardProductId: '', rewardVariantId: null, rewardQuantity: 1, repeatReward: false });
const stateOf = offer => offerIsLive(offer) ? 'live' : !offer.isActive ? 'draft' : new Date(offer.startsAt) > new Date() ? 'scheduled' : 'ended';
const stateLabel = { live: 'Live', draft: 'Draft / paused', scheduled: 'Scheduled', ended: 'Ended' };
const dateLabel = date => date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const sections = [['details', 'Campaign', ImageIcon], ['eligibility', 'Products', Package], ['reward', 'Reward', Gift], ['schedule', 'Schedule', CalendarDays]];

function ProductPicker({ label, selected, onChange, multiple = false, onProduct }) {
  const [search, setSearch] = useState(''), [results, setResults] = useState([]), [names, setNames] = useState({}), [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const resultsRef = useRef(null);
  const selectedKey = selected.join(',');
  useEffect(() => {
    let active = true;
    Promise.all(selectedKey.split(',').filter(Boolean).map(id => api.get(`/admin/products/${id}`).then(res => {
      const product = res.data.data.product || res.data.data;
      if (active) { setNames(values => ({ ...values, [id]: product.name })); if (!multiple) onProduct?.(product); }
    }))).catch(() => {});
    return () => { active = false; };
  }, [selectedKey, multiple, onProduct]);
  useEffect(() => {
    if (!search.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      api.get('/admin/products/stock-search', { params: { search, limit: 10 }, signal: controller.signal }).then(res => { setResults(res.data.data.products || []); setError(''); }).catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || err.message); }).finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search]);
  return <div className="offer-picker">
    <label>{label}<div className="offer-picker-search"><Search size={14} /><input className="offer-field" aria-label={label} placeholder="Find a product by name, SKU or model" value={search} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); if (event.key === 'ArrowDown') { event.preventDefault(); resultsRef.current?.querySelector('button:not(:disabled)')?.focus(); } }} onChange={event => { setSearch(event.target.value); setSearching(Boolean(event.target.value.trim())); setResults([]); setError(''); }} /></div></label>
    {error && <p role="alert" className="offer-error mt-2">{error}</p>}
    <div className="offer-picker-selected">{selected.map(id => <button type="button" aria-label={`Remove ${names[id] || 'selected product'}`} key={id} onClick={() => { onChange(selected.filter(value => value !== id)); if (!multiple) onProduct?.(null); }}><span>{names[id] || 'Selected product'}</span><X size={11} /></button>)}</div>
    {search.trim() && <div ref={resultsRef} className="offer-picker-results">{searching ? <p className="p-3 text-xs text-gray-400" role="status">Searching products…</p> : results.length ? results.map(product => <button type="button" key={product._id} disabled={product.isActive === false || selected.includes(product._id)} onClick={() => {
      setNames(values => ({ ...values, [product._id]: product.name })); onChange(multiple ? [...new Set([...selected, product._id])] : [product._id]); onProduct?.(product); setSearch(''); setResults([]);
    }}><span>{product.name}<small>{product.sku} · {product.stockQuantity} in stock{product.isActive === false ? ' · Inactive' : ''}</small></span>{selected.includes(product._id) ? <Check size={14} /> : <Plus size={14} />}</button>) : <p className="p-3 text-xs text-gray-400">No matching products yet. Try another name or SKU.</p>}</div>}
  </div>;
}

function FormSection({ section, children }) {
  const [key, title, Icon] = sections[section];
  const descriptions = ['Name, artwork and the details customers will see.', 'Choose what counts towards this offer.', 'Decide what customers receive for free.', 'Control when the offer appears on your store.'];
  return <section id={`offer-section-${key}`} className="offer-form-section"><div className="offer-section-title"><span className="offer-section-icon"><Icon size={16} /></span><div><h2>{title}</h2><p>{descriptions[section]}</p></div></div><div className="offer-form-stack">{children}</div></section>;
}

export default function AdminOffersPage() {
  const [offers, setOffers] = useState([]), [form, setForm] = useState(null), [id, setId] = useState(null), [brands, setBrands] = useState([]), [categories, setCategories] = useState([]), [reward, setReward] = useState(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [search, setSearch] = useState(''), [deleteId, setDeleteId] = useState(null), [filter, setFilter] = useState('all'), [page, setPage] = useState(1), [rewardNames, setRewardNames] = useState({});
  const fileInput = useRef(null);
  const load = () => api.get('/admin/offers').then(res => setOffers(res.data.data.offers || [])).catch(err => setError(err.response?.data?.message || err.message)).finally(() => setLoading(false));
  useEffect(() => { load(); api.get('/admin/offers/options').then(res => { setBrands(res.data.data.brands || []); setCategories(res.data.data.categories || []); }).catch(() => {}); }, []);
  const filtered = offers.filter(offer => (filter === 'all' || stateOf(offer) === filter) && offer.name.toLowerCase().includes(search.toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * 10, currentPage * 10);
  const rewardIds = [...new Set(visible.map(offer => offer.rewardProductId).filter(Boolean))].join(',');
  useEffect(() => {
    let active = true;
    Promise.all(rewardIds.split(',').filter(Boolean).map(productId => api.get(`/admin/products/${productId}`).then(res => { const product = res.data.data.product || res.data.data; if (active) setRewardNames(previous => ({ ...previous, [productId]: product.name })); }).catch(() => {})));
    return () => { active = false; };
  }, [rewardIds]);
  const change = patch => setForm(value => ({ ...value, ...patch }));
  const open = offer => { setId(offer?._id || null); setReward(null); setError(''); setForm(offer ? Object.fromEntries(Object.keys(empty()).map(key => [key, offer[key] ?? empty()[key]])) : empty()); };
  const save = async event => {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try { await api[id ? 'put' : 'post'](`/admin/offers${id ? `/${id}` : ''}`, form); setForm(null); await load(); }
    catch (err) { setError(err.response?.data?.message || err.message); requestAnimationFrame(() => document.getElementById('offer-editor-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' })); }
    finally { setBusy(false); }
  };
  const upload = async file => {
    if (!file) return; setBusy(true); setError('');
    try { const data = new FormData(); data.append('file', file); const res = await api.post('/admin/offers/images', data); change({ posterUrl: res.data.data.url }); }
    catch (err) { setError(err.response?.data?.message || err.message); }
    finally { setBusy(false); if (fileInput.current) fileInput.current.value = ''; }
  };
  const brandName = brands.find(brand => brand._id === form?.brandId)?.name;
  return <main className="offers-admin">
    <header className="offer-page-header"><div><div className="offer-kicker">Marketing / Campaigns</div><h1>Offers & Rewards</h1><p>Create something extra for your customers. Manage every campaign in one place.</p></div><button className="offer-btn offer-btn-primary" onClick={() => open()}><Plus size={14} />Create offer</button></header>
    <div className="offer-overview"><div><strong>{offers.length}</strong><span>Total campaigns</span></div><div><strong>{offers.filter(offer => stateOf(offer) === 'live').length}</strong><span>Live on your store</span></div><div><strong>{offers.filter(offer => stateOf(offer) === 'scheduled').length}</strong><span>Scheduled</span></div></div>
    {error && !form && <p role="alert" className="offer-error mb-4">{error}</p>}
    <section className="offer-directory" aria-label="Offer campaigns"><div className="offer-toolbar"><div className="offer-status-tabs" aria-label="Filter campaigns">{[['all', 'All offers'], ['live', 'Live'], ['draft', 'Drafts'], ['scheduled', 'Scheduled'], ['ended', 'Ended']].map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setPage(1); }}>{label}</button>)}</div><div className="offer-search"><Search size={14} /><input aria-label="Search offers" placeholder="Search campaigns…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></div></div>
      {!loading && visible.length > 0 && <div className="offer-table-scroll"><table><thead><tr>{['Campaign', 'Status', 'Qualification', 'Reward', 'Actions'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(offer => <tr key={offer._id}><td><div className="offer-campaign-cell"><OfferPoster src={offer.posterUrl} alt="" /><div><button onClick={() => open(offer)}>{offer.name}</button><span className="offer-subtext">{offer.startsAt ? `From ${dateLabel(offer.startsAt)}` : 'Starts when published'}{offer.endsAt ? ` · Until ${dateLabel(offer.endsAt)}` : ''}</span></div></div></td><td><span className={`offer-status offer-status-${stateOf(offer)}`}>{stateLabel[stateOf(offer)]}</span></td><td><strong className="font-medium">Buy {offer.minimumQuantity} units</strong><span className="offer-subtext">{offer.eligibility === 'brand' ? brands.find(brand => brand._id === offer.brandId)?.name || 'Selected brand' : `${offer.productIds.length} selected products`}{offer.eligibility === 'brand' && offer.categoryIds?.length ? ` · ${offer.categoryIds.length} categories` : ''}</span></td><td><span className="font-medium">{offer.rewardQuantity} × {rewardNames[offer.rewardProductId] || 'Free reward'}</span><span className="offer-subtext">{offer.repeatReward ? 'Every qualifying bundle' : 'Once per cart'}</span></td><td><div className="offer-row-actions"><button className="offer-btn" onClick={() => open(offer)}>Edit</button><button aria-label="Delete" title={`Delete ${offer.name}`} className="offer-icon-btn" onClick={() => setDeleteId(offer._id)}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div>}
      {loading ? <div className="offer-empty" role="status">Loading your campaigns…</div> : !visible.length && <div className="offer-empty"><Gift size={30} strokeWidth={1.3} /><h2>{offers.length ? 'No matching campaigns' : 'Create your first offer.'}</h2><p>{offers.length ? 'Try another search or switch the status filter.' : 'Pair eligible products with a free reward. Save a draft until you’re ready to publish.'}</p>{!offers.length && <button className="offer-btn" onClick={() => open()}><Plus size={13} />Create a campaign</button>}</div>}
      <div className="offer-table-footer"><span>{filtered.length} campaign{filtered.length === 1 ? '' : 's'}{filtered.length ? ` · Page ${currentPage} of ${pages}` : ''}</span><div><button aria-label="Previous campaigns" className="offer-icon-btn" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} /></button><button aria-label="Next campaigns" className="offer-icon-btn" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={14} /></button></div></div>
    </section>
    <p className="offer-help"><Info size={13} /><span>Product purchase limits still apply. Set suitable limits in <Link to="/admin/products">Product Catalog</Link> for bulk offers. Rewards are checked against available stock when an enquiry is submitted.</span></p>

    <Modal isOpen={Boolean(form)} onClose={() => !busy && setForm(null)} title={id ? 'Edit offer' : 'Create offer'} description="Build your campaign, check the preview, then save when you’re ready." size="full" className="offer-editor" footer={<><span className="offer-editor-footnote">{form?.isActive ? 'Visible on your store during its scheduled dates.' : 'Only admins can see an unpublished offer.'}</span><button type="button" className="offer-btn" disabled={busy} onClick={() => setForm(null)}>Cancel</button><button type="submit" form="offer-campaign-form" disabled={busy} className="offer-btn offer-btn-primary">{busy ? 'Saving…' : 'Save offer'}{!busy && <Check size={13} />}</button></>}>
      {form && <><nav className="offer-editor-nav" aria-label="Campaign sections">{sections.map(([key, title], index) => <button type="button" key={key} onClick={() => document.getElementById(`offer-section-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><span>0{index + 1}</span>{title}</button>)}</nav><div className="offer-editor-grid"><form id="offer-campaign-form" onSubmit={save} className="offer-editor-form">
        {error && <p id="offer-editor-error" role="alert" className="offer-error">{error}</p>}
        <FormSection section={0}><label>Offer name<input required maxLength={160} className="offer-field" placeholder="e.g. New Year camera rewards" value={form.name} onChange={event => change({ name: event.target.value })} /></label><label>Description & terms<textarea rows={3} className="offer-field" maxLength={3000} placeholder="Tell customers what’s included and anything they need to know." value={form.description} onChange={event => change({ description: event.target.value })} /></label><label className="offer-upload"><Upload size={24} strokeWidth={1.3} /><span><strong>{busy ? 'Uploading poster…' : form.posterUrl ? 'Replace campaign poster' : 'Upload campaign poster'}</strong><small>Your artwork stays visible in full, including portrait posters.</small></span><input ref={fileInput} aria-label="Offer poster" type="file" accept="image/*" disabled={busy} onChange={event => upload(event.target.files?.[0])} /></label><label>Poster URL<input required type="url" className="offer-field" placeholder="https://…" value={form.posterUrl} onChange={event => change({ posterUrl: event.target.value })} /><span className="offer-field-hint">Added automatically after upload. You can also paste an existing image link.</span></label></FormSection>
        <FormSection section={1}><label>Choose how products qualify<select className="offer-field" value={form.eligibility} onChange={event => change({ eligibility: event.target.value })}><option value="products">Specific products (quantities combine)</option><option value="brand">Brand, optionally limited to categories</option></select></label>{form.eligibility === 'products' ? <ProductPicker label="Search eligible products" selected={form.productIds} multiple onChange={productIds => change({ productIds })} /> : <><label>Brand<select required className="offer-field" value={form.brandId || ''} onChange={event => change({ brandId: event.target.value || null })}><option value="">Select brand</option>{brands.filter(item => item.isActive !== false).map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label><div><span className="offer-field-hint mb-2">Limit to categories, or leave all unchecked for the entire brand.</span><div className="offer-category-list">{categories.filter(item => item.isActive !== false).map(item => <label key={item._id}><input type="checkbox" checked={form.categoryIds.includes(item._id)} onChange={event => change({ categoryIds: event.target.checked ? [...form.categoryIds, item._id] : form.categoryIds.filter(id => id !== item._id) })} />{item.name}</label>)}</div></div></>}<label>Qualifying quantity<input required type="number" min="1" max="100000" className="offer-field" value={form.minimumQuantity} onChange={event => change({ minimumQuantity: Number(event.target.value) })} /><span className="offer-field-hint">Quantities combine across eligible products and variants.</span></label></FormSection>
        <FormSection section={2}><ProductPicker label="Search reward product" selected={form.rewardProductId ? [form.rewardProductId] : []} onChange={ids => change({ rewardProductId: ids[0] || '', rewardVariantId: null })} onProduct={setReward} />{reward?.variants?.length > 0 && <label>Reward variant<select required className="offer-field" value={form.rewardVariantId || ''} onChange={event => change({ rewardVariantId: event.target.value || null })}><option value="">Select variant</option>{reward.variants.filter(item => item.isActive !== false).map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>}<label>Free reward quantity<input required type="number" min="1" max="1000" className="offer-field" value={form.rewardQuantity} onChange={event => change({ rewardQuantity: Number(event.target.value) })} /></label><label className="offer-toggle"><input type="checkbox" aria-label="Repeat reward for each qualifying bundle" aria-describedby="offer-repeat-help" checked={form.repeatReward} onChange={event => change({ repeatReward: event.target.checked })} /><span>Repeat reward for each qualifying bundle<small id="offer-repeat-help">For example, buy twice the qualifying quantity and receive twice the reward.</small></span></label><p className="offer-field-hint">Use “Offer reward only” on the product profile to keep a gift out of direct storefront purchases.</p></FormSection>
        <FormSection section={3}><div className="offer-form-columns">{[['startsAt', 'Starts (optional)'], ['endsAt', 'Ends (optional)']].map(([key, label]) => <label key={key}>{label}<input type="datetime-local" className="offer-field" value={form[key] ? new Date(new Date(form[key]).getTime() - new Date(form[key]).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''} onChange={event => change({ [key]: event.target.value ? new Date(event.target.value).toISOString() : null })} /></label>)}</div><label className="offer-toggle"><input type="checkbox" aria-label="Publish offer on storefront" aria-describedby="offer-publish-help" checked={form.isActive} onChange={event => change({ isActive: event.target.checked })} /><span>Publish offer on storefront<small id="offer-publish-help">{form.isActive ? 'Customers can see this campaign while it is within its scheduled dates.' : 'Leave off to keep your campaign as a draft.'}</small></span></label></FormSection>
      </form><aside className="offer-preview" aria-label="Live offer preview"><div className="offer-preview-label"><Eye size={13} />Storefront preview</div><OfferPoster src={form.posterUrl} alt="Offer poster preview" /><div className="offer-preview-content"><h3>{form.name || 'Your offer name'}</h3><p>{form.description || 'Add a short description to introduce the offer.'}</p><div className="offer-preview-rule"><div><span>Customer buys</span><strong>{form.minimumQuantity || '—'} units</strong></div><ArrowRight size={16} className="text-rose-200" /><div><span>Receives free</span><strong>{form.rewardQuantity || '—'} {form.rewardQuantity === 1 ? 'reward' : 'rewards'}</strong></div></div><p>{reward?.name || 'Select a reward product to complete your offer.'}</p></div><div className="offer-preview-summary"><div><strong>Applies to</strong><br />{form.eligibility === 'brand' ? brandName || 'Choose a brand' : `${form.productIds.length} selected products`}</div><div className="mt-2"><strong>Reward frequency</strong><br />{form.repeatReward ? 'Every qualifying bundle' : 'Once per cart'}</div><div className="mt-2"><strong>Visibility</strong><br />{stateLabel[stateOf(form)]}{stateOf(form) === 'scheduled' && form.startsAt ? ` · From ${dateLabel(form.startsAt)}` : ''}</div></div></aside></div></>}
    </Modal>
    <Modal isOpen={Boolean(deleteId)} onClose={() => !busy && setDeleteId(null)} title="Delete offer?" description="This action removes the campaign from your storefront." footer={<><button className="offer-btn" disabled={busy} onClick={() => setDeleteId(null)}>Keep offer</button><button className="offer-btn offer-btn-danger" disabled={busy} onClick={async () => { setBusy(true); try { await api.delete(`/admin/offers/${deleteId}`); setDeleteId(null); await load(); } catch (err) { setError(err.response?.data?.message || err.message); } finally { setBusy(false); } }}><Trash2 size={13} />Delete offer</button></>}><p className="text-xs leading-relaxed text-gray-500">Pending cart rewards from this offer will be removed. Previously submitted enquiries keep their saved rewards.</p></Modal>
  </main>;
}
