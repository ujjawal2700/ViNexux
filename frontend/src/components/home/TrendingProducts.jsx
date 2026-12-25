import ProductOfferFlag from '../products/ProductOfferFlag';
import { logoImage } from '../../utils/responsiveImage';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { buildProductPath } from '../../utils/categoryUrls';
import Image from '../ui/Image';
import '../../styles/trending-products.css';

function TrendingBrandLogo({ brand }) {
  const [failedSource, setFailedSource] = useState(null);
  const source = brand?.logo?.url;
  if (!source || failedSource === source) return null;
  return <img {...logoImage(source)} width={160} height={80} alt={`${brand.name || 'Brand'} logo`} className="trending-brand" loading="lazy" decoding="async" onError={() => setFailedSource(source)} />;
}

export default function TrendingProducts({ products = [], title = 'Trending Products', eyebrow = 'In the spotlight', label = 'Trending products', viewAll = '/trending', direction = 'left', renderProduct, spot }) {
  const track = useRef(null);
  const group = useRef(null);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const slides = useMemo(() => {
    if (products.length < 2) return products;
    const result = [...products];
    while (result.length < 6) result.push(...products);
    return result;
  }, [products]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      if (media.matches && track.current) track.current.scrollTo({ left: track.current.scrollLeft, behavior: 'instant' });
      setReducedMotion(media.matches);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el || products.length < 2 || paused || reducedMotion) return;
    let frame, previous;
    let width = group.current?.offsetWidth || 0;
    const resize = new ResizeObserver(entries => { width = entries[0]?.borderBoxSize?.[0]?.inlineSize || group.current?.offsetWidth || 0; });
    if (group.current) resize.observe(group.current);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const step = time => {
      if (media.matches) return;
      if (!document.hidden && previous !== undefined) {
        const distance = Math.min(time - previous, 50) * 0.035;
        if (direction === 'right' && el.scrollLeft <= 0 && width) el.scrollLeft += width;
        el.scrollLeft += direction === 'right' ? -distance : distance;
        if (width && el.scrollLeft >= width) el.scrollLeft -= width;
      }
      previous = time;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); };
  }, [products.length, slides, paused, reducedMotion, direction]);

  const navigate = direction => {
    const el = track.current, width = group.current?.offsetWidth;
    if (!el || !width) return;
    if (direction < 0 && el.scrollLeft < 1) el.scrollLeft = width;
    if (direction > 0 && el.scrollLeft >= width) el.scrollLeft -= width;
    const gap = parseFloat(getComputedStyle(group.current).columnGap) || 0;
    const cardWidth = group.current.firstElementChild?.getBoundingClientRect().width || 0;
    el.scrollBy({ left: direction * (cardWidth + gap || 320), behavior: reducedMotion ? 'instant' : 'smooth' });
  };

  if (!products.length) return null;
  return <section data-season-spot={spot} className="home-merchandising space-y-4" aria-label={label}>
    <div className="home-merchandising-heading flex items-center justify-between gap-4">
      <div><p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[.18em] text-[var(--store-primary)]">{eyebrow}</p>
        <h2 className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-[var(--store-text)]">{title}</h2></div>
      {viewAll && <Link to={viewAll} className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[var(--store-primary)]">View all <ArrowUpRight size={16} /></Link>}
    </div>
    <div className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false); }}
      onTouchStart={() => setPaused(true)} onTouchEnd={() => setPaused(false)} onTouchCancel={() => setPaused(false)}>
      <div ref={track} className="trending-track scrollbar-none" tabIndex={0} aria-label={`${label}, scroll horizontally`}>
        {(products.length > 1 ? [0, 1] : [0]).map(copy => <div key={copy} ref={copy === 0 ? group : undefined} className="trending-group" aria-hidden={copy === 1 && !renderProduct ? true : undefined} inert={copy === 1 && !renderProduct ? true : undefined}>
          {slides.map((product, index) => renderProduct ? (
            <div key={`${product._id}-${index}`} className="product-carousel-item">{renderProduct(product)}</div>
          ) : <Link key={`${product._id}-${index}`} to={buildProductPath(product)} className="trending-card group" title={product.name}>
            <div className="trending-brand-row"><TrendingBrandLogo brand={product.brandId} /><span className="ml-auto"><ProductOfferFlag product={product}/></span></div>
            <div className="trending-artwork">
              <Image src={product.images?.[0]?.url || product.image} alt={product.name} className="h-full w-full !bg-transparent" objectFit="object-contain" imgClassName="p-2 transition-transform duration-300 motion-safe:group-hover:scale-105" />
            </div>
            <div className="trending-caption"><span className="line-clamp-2 font-semibold">{product.name}</span><ArrowUpRight size={15} className="shrink-0" /></div>
          </Link>)}
        </div>)}
      </div>
      {products.length > 1 && <>
        <button type="button" className="trending-arrow trending-arrow-previous" onClick={() => navigate(-1)} aria-label={`Previous ${label.toLowerCase()}`}><ChevronLeft size={22} /></button>
        <button type="button" className="trending-arrow trending-arrow-next" onClick={() => navigate(1)} aria-label={`Next ${label.toLowerCase()}`}><ChevronRight size={22} /></button>
      </>}
    </div>
  </section>;
}
