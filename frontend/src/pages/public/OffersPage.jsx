import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Gift, CalendarDays, Package, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import api from '../../api/axios';
import { offerThresholdLabel } from '../../../../shared/offerRewards.js';
import ProductCard from '../../components/products/ProductCard';
import OfferPoster from '../../components/offers/OfferPoster';
import '../../components/offers/offer-ui.css';

const until = value => value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
function RewardSummary({ offer }) {
  return <div className="offer-store-reward"><Gift size={19} strokeWidth={1.5} /><div><strong>{offer.rewardQuantity} × {offer.rewardName || 'free reward'}</strong><span>Free when you {offer.qualificationType === 'value' ? 'spend' : 'buy'} {offerThresholdLabel(offer)} on eligible products</span></div></div>;
}
function OfferCard({ offer }) {
  return <Link to={`/offers/${offer._id}`} className="offer-store-card">
    <OfferPoster src={offer.posterUrl} alt={offer.name} />
    <div className="offer-store-card-content"><div className="offer-store-card-tag"><Gift size={12} />A little extra, on us</div><h2>{offer.name}</h2>{offer.description && <p className="line-clamp-2">{offer.description}</p>}<RewardSummary offer={offer} />{offer.endsAt && <p className="flex items-center gap-1.5"><CalendarDays size={11} />Until {until(offer.endsAt)}</p>}<span className="offer-store-card-cta">View eligible products<ArrowRight size={16} /></span></div>
  </Link>;
}
export default function OffersPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [snapshot, setSnapshot] = useState(null), [search, setSearch] = useState(''), [retry, setRetry] = useState(0);
  const queryKey = `${id || ''}:${page}:${retry}`;
  const data = snapshot?.key === queryKey ? snapshot.data : null;
  const error = snapshot?.key === queryKey ? snapshot.error : '';
  useEffect(() => {
    let active = true;
    api.get(id ? `/offers/${id}/products` : '/offers', { params: { page } }).then(res => { if (active) setSnapshot({ key: queryKey, data: res.data.data }); }).catch(err => { if (active) setSnapshot({ key: queryKey, error: err.response?.data?.message || 'Unable to load offers. Please try again.' }); });
    return () => { active = false; };
  }, [id, page, queryKey]);
  const offers = (data?.offers || []).filter(offer => offer.name.toLowerCase().includes(search.toLowerCase()));
  return <main className="offers-store">
    {id ? <Link to="/offers" className="offer-back"><ArrowLeft size={14} />All offers</Link> : <header className="offers-store-header"><div><div className="offer-kicker">Something extra for your next project</div><h1>Scheme & Offers</h1><p>Find your offer. Add the eligible products. Your free reward follows.</p></div>{data?.offers?.length > 0 && <span className="offer-live-count"><Gift size={12} />{data.offers.length} live offer{data.offers.length === 1 ? '' : 's'}</span>}</header>}
    {error ? <div className="offer-empty"><Gift size={30} strokeWidth={1.3} /><p role="alert">{error}</p><button className="offer-btn mt-4" onClick={() => setRetry(value => value + 1)}>Try again</button></div> : !data ? <div role="status" className="offer-empty">Loading offers…</div> : id ? <>
      <section className="offer-detail" aria-label="Campaign details"><OfferPoster src={data.offer.posterUrl} alt={data.offer.name} /><div className="offer-detail-copy"><span className="offer-status offer-status-live">Live offer</span><h1>{data.offer.name}</h1><RewardSummary offer={data.offer} /><p>{data.offer.repeatReward ? 'Your reward repeats for every qualifying bundle.' : 'One free reward bundle per cart.'} {data.offer.qualificationType === 'value' ? 'Eligible spend combines at your current checkout prices, within this order only. Shipping and free rewards are excluded.' : 'Eligible quantities combine across products and variants.'}</p>{data.offer.endsAt && <p className="flex items-center gap-1.5"><CalendarDays size={12} />Available until {until(data.offer.endsAt)}</p>}<Link to="/cart" className="offer-btn offer-btn-primary">View cart<ArrowRight size={13} /></Link><details><summary>Offer details & conditions</summary>{data.offer.description && <p>{data.offer.description}</p>}<p>Rewards are added automatically while the selected products qualify and reward stock is available. Reducing your quantity below the threshold, or your eligible spend below the required value, removes the reward. Product purchase limits apply.</p></details></div></section>
      <section aria-label="Shop eligible products"><div className="offer-products-header"><div><h2>Eligible products</h2><p>Mix and match these products to reach {offerThresholdLabel(data.offer)} in one order.</p></div><span>{data.pagination?.totalItems ?? data.pagination?.total ?? data.products?.length ?? 0} products</span></div><div className="offer-products-grid">{(data.products || []).map(product => <ProductCard key={product._id} product={product} />)}</div>{!data.products?.length && <div className="offer-empty"><Package size={28} strokeWidth={1.3} /><h2>No eligible products available</h2><p>Check back soon, or explore our other offers.</p><Link to="/offers" className="offer-btn">Browse offers</Link></div>}</section>
      {(data.pagination?.totalPages || 1) > 1 && <div className="offer-pagination"><button aria-label="Previous" disabled={page === 1} className="offer-btn" onClick={() => setParams({ page: String(page - 1) })}><ChevronLeft size={13} />Previous</button><span>Page {page} of {data.pagination?.totalPages || 1}</span><button aria-label="Next" disabled={page >= (data.pagination?.totalPages || 1)} className="offer-btn" onClick={() => setParams({ page: String(page + 1) })}>Next<ChevronRight size={13} /></button></div>}
    </> : <>
      {(data.offers || []).length > 3 && <div className="offer-search mb-5"><Search size={14} /><input aria-label="Search current offers" className="w-full rounded-xl border border-rose-100 bg-white px-9 py-3 text-xs" placeholder="Find an offer…" value={search} onChange={event => setSearch(event.target.value)} /></div>}
      <div className={`offer-store-grid ${offers.length === 1 ? 'offer-store-grid-single' : ''}`}>{offers.map(offer => <OfferCard key={offer._id} offer={offer} />)}</div>
      {!offers.length ? <div className="offer-empty"><Gift size={34} strokeWidth={1.2} /><h2>{data.offers?.length ? 'No matching offers' : 'No offers running right now'}</h2><p>{data.offers?.length ? 'Try a different campaign name.' : 'New rewards will appear here. You can keep exploring our products in the meantime.'}</p><Link to="/products" className="offer-btn">Browse products<ArrowRight size={13} /></Link></div> : <section className="offer-how" aria-label="How offers work"><h2>Your reward, in three steps</h2><div><span>1</span>Choose your offer</div><div><span>2</span>Add eligible products</div><div><span>3</span>Your gift is added</div></section>}
    </>}
  </main>;
}
