import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Flame, Search, Store, X } from 'lucide-react';
import productService from '../../services/productService';
import { buildBrandUrl, buildProductPath, slugify } from '../../utils/categoryUrls';
import HeaderCategoryIcon from './HeaderCategoryIcon';
import BrowseIcon, { browseIconKind } from './BrowseIcon';
import './catalog-navigation.css';

const compactLabel = name => ({'4g/wifi/solar camera':'4G · Wi-Fi · Solar','ip/hd camera':'IP / HD Cameras','power supply/ups':'Power & UPS','nvr/dvr':'NVR / DVR'}[name.toLowerCase()] || name);
const segment=item=>item.slug || slugify(item.name);
// Beside an icon, laptop-width bars need only the distinguishing words.
const shortLabel=name => ({'all products':'All','4g/wifi/solar camera':'4G · Solar','ip/hd camera':'IP Cameras'}[name.toLowerCase()] || compactLabel(name));
// Uploaded and default icons share one fixed box, so names always line up.
const CategoryMark=({category,parent,size=18,className='catalog-mark'})=><span className={className} aria-hidden="true"><HeaderCategoryIcon name={category.name} icon={category.icon} size={size} fallback={<BrowseIcon name={category.name} fallback={browseIconKind(parent.name)} size={size}/>}/></span>;
function BrandMark({brand}) {
  const [failed,setFailed]=useState(false);
  return <span className="catalog-brand-mark" aria-hidden="true">{brand.logo?.url && !failed ? <img src={brand.logo.url} alt="" loading="lazy" decoding="async" onError={()=>setFailed(true)}/> : <Store size={20}/>}</span>;
}
export default function StorefrontBrowseNav({categories=[],brands=[],loading,error,onRetry}) {
  const {pathname}=useLocation();
  const nav=useRef(null),rail=useRef(null),popup=useRef(null),trigger=useRef(null),leaveTimer=useRef(null),switchTimer=useRef(null),brandSearchInput=useRef(null);
  const [panel,setPanel]=useState(null),[brandSearch,setBrandSearch]=useState('');
  const [scroll,setScroll]=useState({left:false,right:false});
  const [trending,setTrending]=useState(null),[trendingError,setTrendingError]=useState('');
  const close=useCallback(()=>{clearTimeout(leaveTimer.current);clearTimeout(switchTimer.current);setPanel(null);setBrandSearch('');},[]);
  const hold=()=>{clearTimeout(leaveTimer.current);clearTimeout(switchTimer.current);};
  // Crossing a neighbour on the way down to an open panel must not replace it.
  const hover=(kind,id,event)=>{const target={currentTarget:event.currentTarget};hold();if(visible)switchTimer.current=setTimeout(()=>kind?open(kind,id,target):close(),110);else if(kind)open(kind,id,target);};
  const open=(kind,id,event)=>{
    hold();
    trigger.current=event.currentTarget;
    setPanel(current=>current?.kind===kind && current?.id===id && current?.path===pathname ? current : {kind,id,path:pathname});
  };
  const leave=()=>{clearTimeout(leaveTimer.current);leaveTimer.current=setTimeout(close,180);};
  const visible=panel?.path===pathname;
  const header=categories.find(item=>item._id===panel?.id);
  const headerPath=header ? `/${header.slug || slugify(header.name)}` : '/products';
  const mains=header?.mainCategories || [],groups=mains.filter(main=>main.subCategories?.length),singles=mains.filter(main=>!main.subCategories?.length);
  const columns=groups.length ? Math.min(4,Math.max(2,groups.length)) : Math.min(3,Math.max(1,Math.ceil(singles.length/4)));
  // The panel opens beneath whatever was hovered, kept inside the window, with
  // its pointer on that item even when the panel had to shift sideways.
  const place=useCallback(()=>{
    const box=popup.current,anchor=trigger.current;if(!box || !anchor || !nav.current)return;
    const bounds=nav.current.getBoundingClientRect(),target=anchor.getBoundingClientRect(),margin=16,centre=target.left-bounds.left+target.width/2;
    const left=Math.max(margin,Math.min(centre-box.offsetWidth/2,bounds.width-box.offsetWidth-margin));
    box.style.left=`${left}px`;box.style.setProperty('--pointer',`${Math.max(26,Math.min(centre-left,box.offsetWidth-26))}px`);
  },[]);
  useLayoutEffect(()=>{place();window.addEventListener('resize',place);return()=>window.removeEventListener('resize',place);},[place,panel,columns,brands.length]);
  const matchingBrands=brands.filter(brand=>brand.name.toLowerCase().includes(brandSearch.toLowerCase()));
  const checkScroll=useCallback(()=>{const el=rail.current;if(el)setScroll({left:el.scrollLeft>2,right:el.scrollWidth-el.clientWidth-el.scrollLeft>2});},[]);
  useEffect(()=>{
    const observer=new ResizeObserver(checkScroll);if(rail.current)observer.observe(rail.current);checkScroll();
    return()=>observer.disconnect();
  },[checkScroll,categories.length]);
  useEffect(()=>{const dismiss=event=>{if(!nav.current?.contains(event.target))close();};document.addEventListener('pointerdown',dismiss);return()=>{document.removeEventListener('pointerdown',dismiss);clearTimeout(leaveTimer.current);clearTimeout(switchTimer.current);};},[close]);
  useEffect(()=>{
    if(!visible || panel?.kind!=='trending' || trending || trendingError)return undefined;
    let active=true;
    productService.getProducts({isTrending:true,limit:4,includeFacets:false},{skipGlobalLoader:true}).then(response=>{if(active)setTrending(response.data?.products || []);}).catch(()=>{if(active)setTrendingError('Trending products could not be loaded.');});
    return()=>{active=false;};
  },[visible,panel?.kind,trending,trendingError]);
  const keyboard=(event,kind,id)=>{if(event.key==='ArrowDown'){event.preventDefault();open(kind,id,event);requestAnimationFrame(()=>popup.current?.querySelector('a,input,button')?.focus());}};
  return <nav ref={nav} aria-label="Product categories" className="catalog-navigation hidden lg:block" onMouseLeave={()=>{clearTimeout(switchTimer.current);leave();}} onMouseEnter={()=>clearTimeout(leaveTimer.current)}
    onBlur={event=>{if(event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))close();}}
    onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();close();trigger.current?.focus();}}}>
    <div className="catalog-bar">
      <button type="button" className="catalog-brand-trigger" aria-label="Shop By Brand" aria-expanded={visible && panel?.kind==='brands'} aria-controls="catalog-brands" onMouseEnter={event=>hover('brands',null,event)}
        onClick={event=>{open('brands',null,event);requestAnimationFrame(()=>brandSearchInput.current?.focus({preventScroll:true}));}} onKeyDown={event=>keyboard(event,'brands',null)}><Store size={20}/><span className="catalog-label-full">Shop by brand</span><span className="catalog-label-short">Brands</span><ChevronDown size={14}/></button>
      <div className="catalog-rail-wrap">
        {scroll.left && <button type="button" className="catalog-scroll is-left" aria-label="Scroll categories left" onClick={()=>rail.current.scrollBy({left:-300,behavior:'smooth'})}><ChevronLeft size={17}/></button>}
        <div className="catalog-rail" ref={rail} onScroll={()=>{checkScroll();place();}}>
          {loading && <span role="status">Loading categories…</span>}
          {error && <button type="button" onClick={onRetry}>{error}. Retry</button>}
          {!loading && !error && !categories.length && <span>No categories available</span>}
          {categories.map(category=>{
            const path=`/${category.slug || slugify(category.name)}`,hasChildren=Boolean(category.mainCategories?.length),expanded=visible && panel?.kind==='category' && panel?.id===category._id;
            return <Link key={category._id} to={path} aria-label={category.name} aria-current={pathname===path || pathname.startsWith(`${path}/`)?'page':undefined} aria-expanded={hasChildren?expanded:undefined} aria-controls={hasChildren?'catalog-category':undefined}
              className={`catalog-category ${expanded?'is-open':''}`} onClick={close} onMouseEnter={event=>hover(hasChildren?'category':null,category._id,event)} onKeyDown={event=>hasChildren && keyboard(event,'category',category._id)}><HeaderCategoryIcon name={category.name} icon={category.icon} size={21} tint/><span className="catalog-label-full">{compactLabel(category.name)}</span><span className="catalog-label-short">{shortLabel(category.name)}</span>{hasChildren && <ChevronDown className="catalog-chevron" size={13}/>}</Link>;
          })}
        </div>
        {scroll.right && <button type="button" className="catalog-scroll is-right" aria-label="Scroll categories right" onClick={()=>rail.current.scrollBy({left:300,behavior:'smooth'})}><ChevronRight size={17}/></button>}
      </div>
      <Link to="/trending" className="catalog-trending" aria-label="Trending" aria-current={pathname==='/trending'?'page':undefined} aria-expanded={visible && panel?.kind==='trending'} aria-controls="catalog-trending" onMouseEnter={event=>hover('trending',null,event)} onClick={close} onKeyDown={event=>keyboard(event,'trending',null)}><Flame size={19}/><span>Trending</span><ArrowRight className="catalog-trending-arrow" size={15}/></Link>
    </div>
    {visible && (panel.kind!=='category' || header?.mainCategories?.length>0) && <div ref={popup} id={`catalog-${panel.kind==='brands'?'brands':panel.kind==='trending'?'trending':'category'}`} className={`catalog-popup catalog-popup-${panel.kind}`} style={{'--columns':panel.kind==='category'?columns:undefined,width:`min(${panel.kind==='brands'?Math.max(560,Math.min(4,brands.length)*200):panel.kind==='trending'?560:groups.length?Math.max(560,columns*236+32):[360,560,780][columns-1]}px,calc(100% - 32px))`}} onMouseEnter={hold}>
      <div className="catalog-popup-title"><div><span className="catalog-title-icon" aria-hidden="true">{panel.kind==='brands'?<Store size={20}/>:panel.kind==='trending'?<Flame size={20}/>:<HeaderCategoryIcon name={header.name} icon={header.icon} size={22}/>}</span><div><h2>{panel.kind==='brands'?'The brand directory':panel.kind==='trending'?'Trending now':header.name}</h2><p>{panel.kind==='brands'?'Shop genuine products by maker':panel.kind==='trending'?'What buyers are choosing right now':`${mains.length} ${mains.length===1?'collection':'collections'} to explore`}</p></div></div>
        {panel.kind==='brands' ? <label className="catalog-brand-search"><Search size={16}/><input ref={brandSearchInput} type="search" aria-label="Find a brand" placeholder="Find a brand" value={brandSearch} onChange={event=>setBrandSearch(event.target.value)}/></label> : <Link to={panel.kind==='trending'?'/trending':headerPath} onClick={close}>View all<ArrowRight size={16}/></Link>}
        <button type="button" aria-label="Close browse menu" onClick={()=>{close();trigger.current?.focus();}}><X size={19}/></button>
      </div>
      {panel.kind==='brands' ? <><div className="catalog-brands-grid">{matchingBrands.map(brand=><Link key={brand._id || brand.name} to={buildBrandUrl(brand.name)} onClick={close} className="catalog-brand-row"><BrandMark brand={brand}/><strong>{brand.name}</strong><ChevronRight size={14}/></Link>)}{!matchingBrands.length && <p className="catalog-empty">{brands.length?'No brands match your search.':'Explore our brand collection.'}</p>}</div><Link className="catalog-directory-link" to="/brands" onClick={close}>View all brands<ArrowRight size={17}/></Link></> : panel.kind==='trending' ? <div className="catalog-trending-products">
        {trendingError ? <div className="catalog-empty"><p role="alert">{trendingError}</p><button type="button" onClick={()=>setTrendingError('')}>Try again</button></div> : !trending ? <p className="catalog-empty" role="status">Loading trending products…</p> : !trending.length ? <p className="catalog-empty">New favourites are on their way. Explore the catalogue.</p> : trending.map(product=><Link key={product._id} to={buildProductPath(product)} onClick={close}><span className="catalog-trend-image">{product.images?.[0]?.url ? <img src={product.images[0].url} alt="" loading="lazy"/> : <Flame size={26}/>}</span><span><small>{product.brandId?.name || 'In demand'}</small><strong>{product.name}</strong></span><ArrowRight size={17}/></Link>)}
      </div> : <div className="catalog-collections">
        {groups.length>0 && <div className="catalog-groups">{groups.map(main=>{const path=`${headerPath}/${segment(main)}`;return <section key={main._id} className="catalog-group" aria-label={main.name}>
          <Link className="catalog-group-title" to={path} onClick={close}><CategoryMark category={main} parent={header}/><span>{main.name}</span></Link>
          <ul>{main.subCategories.map((sub,_,subs)=><li key={sub._id}><Link to={`${path}/${segment(sub)}`} onClick={close}>{subs.some(item=>item.icon) && <CategoryMark category={sub} parent={main} size={17}/>}<span>{sub.name}</span><ArrowRight size={15}/></Link></li>)}</ul>
        </section>;})}</div>}
        {singles.length>0 && <div className="catalog-singles">{groups.length>0 && <h3>More in {header.name}</h3>}<div className="catalog-tiles">{singles.map(main=><Link key={main._id} className="catalog-tile" to={`${headerPath}/${segment(main)}`} onClick={close}><CategoryMark category={main} parent={header} size={21} className="catalog-tile-icon"/><strong>{main.name}</strong><ArrowRight size={16}/></Link>)}</div></div>}
      </div>}
    </div>}
  </nav>;
}
