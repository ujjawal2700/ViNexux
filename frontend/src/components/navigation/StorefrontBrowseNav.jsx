import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Flame, Search, Store, X } from 'lucide-react';
import productService from '../../services/productService';
import { buildBrandUrl, buildProductPath, slugify } from '../../utils/categoryUrls';
import './catalog-navigation.css';

const compactLabel = name => ({'4g/wifi/solar camera':'4G · Wi-Fi · Solar','ip/hd camera':'IP / HD Cameras','power supply/ups':'Power & UPS','nvr/dvr':'NVR / DVR'}[name.toLowerCase()] || name);
function BrandMark({brand}) {
  const [failed,setFailed]=useState(false);
  return <span className="catalog-brand-mark" aria-hidden="true">{brand.logo?.url && !failed ? <img src={brand.logo.url} alt="" loading="lazy" decoding="async" onError={()=>setFailed(true)}/> : <Store size={20}/>}</span>;
}
export default function StorefrontBrowseNav({categories=[],brands=[],loading,error,onRetry}) {
  const {pathname}=useLocation();
  const nav=useRef(null),rail=useRef(null),popup=useRef(null),trigger=useRef(null),leaveTimer=useRef(null),brandSearchInput=useRef(null);
  const [panel,setPanel]=useState(null),[mainId,setMainId]=useState(null),[brandSearch,setBrandSearch]=useState('');
  const [scroll,setScroll]=useState({left:false,right:false});
  const [trending,setTrending]=useState(null),[trendingError,setTrendingError]=useState('');
  const close=useCallback(()=>{clearTimeout(leaveTimer.current);setPanel(null);setBrandSearch('');},[]);
  const open=(kind,id,event)=>{
    clearTimeout(leaveTimer.current);
    trigger.current=event.currentTarget;
    setPanel(current=>current?.kind===kind && current?.id===id && current?.path===pathname ? current : {kind,id,path:pathname});
    setMainId(null);
  };
  const leave=()=>{clearTimeout(leaveTimer.current);leaveTimer.current=setTimeout(close,180);};
  const visible=panel?.path===pathname;
  const header=categories.find(item=>item._id===panel?.id);
  const selected=header?.mainCategories?.find(item=>item._id===mainId) || header?.mainCategories?.[0];
  const headerPath=header ? `/${header.slug || slugify(header.name)}` : '/products';
  const mainPath=selected ? `${headerPath}/${selected.slug || slugify(selected.name)}` : headerPath;
  const matchingBrands=brands.filter(brand=>brand.name.toLowerCase().includes(brandSearch.toLowerCase()));
  const checkScroll=useCallback(()=>{const el=rail.current;if(el)setScroll({left:el.scrollLeft>2,right:el.scrollWidth-el.clientWidth-el.scrollLeft>2});},[]);
  useEffect(()=>{
    const observer=new ResizeObserver(checkScroll);if(rail.current)observer.observe(rail.current);checkScroll();
    return()=>observer.disconnect();
  },[checkScroll,categories.length]);
  useEffect(()=>{const dismiss=event=>{if(!nav.current?.contains(event.target))close();};document.addEventListener('pointerdown',dismiss);return()=>{document.removeEventListener('pointerdown',dismiss);clearTimeout(leaveTimer.current);};},[close]);
  useEffect(()=>{
    if(!visible || panel?.kind!=='trending' || trending || trendingError)return undefined;
    let active=true;
    productService.getProducts({isTrending:true,limit:4,includeFacets:false},{skipGlobalLoader:true}).then(response=>{if(active)setTrending(response.data?.products || []);}).catch(()=>{if(active)setTrendingError('Trending products could not be loaded.');});
    return()=>{active=false;};
  },[visible,panel?.kind,trending,trendingError]);
  const keyboard=(event,kind,id)=>{if(event.key==='ArrowDown'){event.preventDefault();open(kind,id,event);requestAnimationFrame(()=>popup.current?.querySelector('a,input,button')?.focus());}};
  return <nav ref={nav} aria-label="Product categories" className="catalog-navigation hidden lg:block" onMouseLeave={leave} onMouseEnter={()=>clearTimeout(leaveTimer.current)}
    onBlur={event=>{if(event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))close();}}
    onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();close();trigger.current?.focus();}}}>
    <div className="catalog-bar">
      <button type="button" className="catalog-brand-trigger" aria-label="Shop By Brand" aria-expanded={visible && panel?.kind==='brands'} aria-controls="catalog-brands" onMouseEnter={event=>open('brands',null,event)}
        onClick={event=>{open('brands',null,event);requestAnimationFrame(()=>brandSearchInput.current?.focus({preventScroll:true}));}} onKeyDown={event=>keyboard(event,'brands',null)}><Store size={20}/><span>Shop by brand</span><ChevronDown size={14}/></button>
      <div className="catalog-rail-wrap">
        {scroll.left && <button type="button" className="catalog-scroll is-left" aria-label="Scroll categories left" onClick={()=>rail.current.scrollBy({left:-300,behavior:'smooth'})}><ChevronLeft size={17}/></button>}
        <div className="catalog-rail" ref={rail} onScroll={checkScroll}>
          {loading && <span role="status">Loading categories…</span>}
          {error && <button type="button" onClick={onRetry}>{error}. Retry</button>}
          {!loading && !error && !categories.length && <span>No categories available</span>}
          {categories.map(category=>{
            const path=`/${category.slug || slugify(category.name)}`,hasChildren=Boolean(category.mainCategories?.length),expanded=visible && panel?.kind==='category' && panel?.id===category._id;
            return <Link key={category._id} to={path} title={category.name} aria-label={category.name} aria-current={pathname===path || pathname.startsWith(`${path}/`)?'page':undefined} aria-expanded={hasChildren?expanded:undefined} aria-controls={hasChildren?'catalog-category':undefined}
              className={`catalog-category ${expanded?'is-open':''}`} onClick={close} onMouseEnter={event=>hasChildren?open('category',category._id,event):close()} onKeyDown={event=>hasChildren && keyboard(event,'category',category._id)}><span>{compactLabel(category.name)}</span>{hasChildren && <ChevronDown size={12}/>}</Link>;
          })}
        </div>
        {scroll.right && <button type="button" className="catalog-scroll is-right" aria-label="Scroll categories right" onClick={()=>rail.current.scrollBy({left:300,behavior:'smooth'})}><ChevronRight size={17}/></button>}
      </div>
      <Link to="/trending" className="catalog-trending" aria-label="Trending" aria-current={pathname==='/trending'?'page':undefined} aria-expanded={visible && panel?.kind==='trending'} aria-controls="catalog-trending" onMouseEnter={event=>open('trending',null,event)} onClick={close} onKeyDown={event=>keyboard(event,'trending',null)}><Flame size={19}/><span>Trending</span><ArrowRight size={15}/></Link>
    </div>
    {visible && (panel.kind!=='category' || header?.mainCategories?.length>0) && <div ref={popup} id={`catalog-${panel.kind==='brands'?'brands':panel.kind==='trending'?'trending':'category'}`} className={`catalog-popup catalog-popup-${panel.kind}`} style={panel.kind==='brands'?{width:`min(${Math.max(560,Math.min(4,brands.length)*200)}px,calc(100% - 48px))`}:undefined} onMouseEnter={()=>clearTimeout(leaveTimer.current)}>
      <div className="catalog-popup-title"><div><span className="catalog-section-mark" aria-hidden="true"/><h2>{panel.kind==='brands'?'The brand directory':panel.kind==='trending'?'Trending now':header.name}</h2></div>
        {panel.kind==='brands' ? <label className="catalog-brand-search"><Search size={16}/><input ref={brandSearchInput} type="search" aria-label="Find a brand" placeholder="Find a brand" value={brandSearch} onChange={event=>setBrandSearch(event.target.value)}/></label> : <Link to={panel.kind==='trending'?'/trending':headerPath} onClick={close}>View all<ArrowRight size={16}/></Link>}
        <button type="button" aria-label="Close browse menu" onClick={()=>{close();trigger.current?.focus();}}><X size={19}/></button>
      </div>
      {panel.kind==='brands' ? <><div className="catalog-brands-grid">{matchingBrands.map(brand=><Link key={brand._id || brand.name} to={buildBrandUrl(brand.name)} onClick={close} className="catalog-brand-row"><BrandMark brand={brand}/><strong>{brand.name}</strong><ChevronRight size={14}/></Link>)}{!matchingBrands.length && <p className="catalog-empty">{brands.length?'No brands match your search.':'Explore our brand collection.'}</p>}</div><Link className="catalog-directory-link" to="/brands" onClick={close}>View all brands<ArrowRight size={17}/></Link></> : panel.kind==='trending' ? <div className="catalog-trending-products">
        {trendingError ? <div className="catalog-empty"><p role="alert">{trendingError}</p><button type="button" onClick={()=>setTrendingError('')}>Try again</button></div> : !trending ? <p className="catalog-empty" role="status">Loading trending products…</p> : !trending.length ? <p className="catalog-empty">New favourites are on their way. Explore the catalogue.</p> : trending.map(product=><Link key={product._id} to={buildProductPath(product)} onClick={close}><span className="catalog-trend-image">{product.images?.[0]?.url ? <img src={product.images[0].url} alt="" loading="lazy"/> : <Flame size={26}/>}</span><span><small>{product.brandId?.name || 'In demand'}</small><strong>{product.name}</strong></span><ArrowRight size={17}/></Link>)}
      </div> : <div className="catalog-explorer"><div className="catalog-group-list" role="group" aria-label={`Categories in ${header.name}`}>{header.mainCategories.map(main=><button key={main._id} type="button" aria-pressed={selected?._id===main._id} onMouseEnter={()=>setMainId(main._id)} onFocus={()=>setMainId(main._id)} onClick={()=>setMainId(main._id)}>{main.name}<ChevronRight size={16}/></button>)}</div><section className="catalog-group-content" aria-label={selected?.name}><div><h3>{selected?.name}</h3><Link to={mainPath} onClick={close}>Browse {selected?.name}<ArrowRight size={16}/></Link></div><div className="catalog-subcategories">{selected?.subCategories?.map(sub=><Link key={sub._id} to={`${mainPath}/${sub.slug || slugify(sub.name)}`} onClick={close}>{sub.name}<ArrowRight size={15}/></Link>)}{!selected?.subCategories?.length && <p>Explore all products in this collection.</p>}</div></section></div>}
    </div>}
  </nav>;
}
