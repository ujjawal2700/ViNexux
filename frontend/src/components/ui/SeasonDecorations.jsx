import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { itemPlace } from '../../../../shared/seasonalThemes';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';
import LottieBox from './LottieBox';

export function SeasonArt({ item }) {
  if (item.kind === 'emoji') return <span className="season-emoji">{item.value}</span>;
  if (item.kind === 'lottie') return <LottieBox id={item.value} />;
  return <img src={item.kind === 'sticker' ? `/season/stickers/${item.value}.svg` : item.asset.url} alt="" draggable={false} decoding="async" />;
}
function Item({ item, place, top, editor }) {
  const box = useRef(null), selected = editor?.selected === item.id;
  // The editor moves the element directly while dragging; the saved position takes over here.
  useLayoutEffect(() => { const { style } = box.current; style.translate = ''; style.width = `${place.size}px`; style.fontSize = `${place.size * .82}px`; style.setProperty('--turn', `${place.rotate}deg`); }, [place.spot, place.x, place.y, place.size, place.rotate, top]);
  const editing = editor ? { tabIndex: 0, role: 'group', 'aria-label': `${item.name || 'Decoration'}: drag to move, arrow keys to nudge, Delete to remove`, 'data-selected': selected || undefined } : {};
  return <div ref={box} className={`season-item is-${item.kind}`} data-season-item={item.id} data-area={item.area} style={{ left: `${place.x}%`, top }} {...editing}>
    <div className="season-item-turn"><div className={`season-item-move is-${item.motion}`}><SeasonArt item={item} /></div>
      {selected && <><span className="season-handle is-turn" data-handle="turn" /><span className="season-handle is-size" data-handle="size" /></>}</div>
  </div>;
}
const PHONE = '(max-width: 767px)';
// Where each section starts, inside the page itself, so decorations scroll with it.
function measure(root) {
  const base = root.getBoundingClientRect(), spots = {};
  for (const element of root.querySelectorAll('[data-season-spot]')) { const box = element.getBoundingClientRect(); if (box.height) spots[element.dataset.seasonSpot] = { top: Math.round(box.top - base.top), height: Math.round(box.height) }; }
  return spots;
}
export default function SeasonDecorations() {
  const { theme } = useSeasonalTheme(), { pathname } = useLocation();
  const home = pathname === '/' || pathname === '/theme-preview', editor = theme.editor?.on ? theme.editor : null;
  const items = (theme.config?.items || []).filter(item => home || (item.pages === 'all' && (item.area === 'screen' || ['header', 'footer'].includes(item.desktop.spot))));
  const layer = useRef(null), [spots, setSpots] = useState({}), [header, setHeader] = useState(null);
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  const active = items.length > 0;
  useEffect(() => { const media = window.matchMedia(PHONE), change = () => setPhone(media.matches); media.addEventListener('change', change); return () => media.removeEventListener('change', change); }, []);
  useEffect(() => {
    const root = layer.current?.parentElement;
    if (!active || !root) return undefined;
    let frame = 0;
    const update = () => { frame = 0; setHeader(root.querySelector('[data-season-spot=header]')); const next = measure(root); setSpots(current => JSON.stringify(current) === JSON.stringify(next) ? current : next); };
    const queue = () => { frame ||= requestAnimationFrame(update); };
    const sizes = new ResizeObserver(queue);
    // Sections arrive as products load; watch each one as it appears.
    const watch = () => { root.querySelectorAll('[data-season-spot]').forEach(element => sizes.observe(element)); queue(); };
    const content = new MutationObserver(watch);
    sizes.observe(root); const main = root.querySelector('main'); if (main) { sizes.observe(main); content.observe(main, { childList: true, subtree: true }); }
    watch(); update();
    return () => { cancelAnimationFrame(frame); sizes.disconnect(); content.disconnect(); };
  }, [active, pathname]);
  // Dragging tools are fetched only inside the admin editor's private preview.
  const preview = pathname === '/theme-preview' && window.parent !== window, state = useRef(editor);
  useEffect(() => { state.current = editor; });
  useEffect(() => {
    if (!preview) return undefined;
    let stop = null, ended = false;
    import('../../utils/seasonItemEditor').then(({ attachItemEditor }) => { if (!ended) stop = attachItemEditor(() => state.current); });
    return () => { ended = true; stop?.(); };
  }, [preview]);

  const shown = items.map(item => ({ item, place: itemPlace(item, phone) })).filter(({ item }) => !phone || item.showOnPhone);
  const draw = (list, top) => list.map(({ item, place }) => <Item key={item.id} item={item} place={place} top={top(place)} editor={editor} />);
  const percent = place => `${place.y}%`;
  const inHeader = shown.filter(({ item, place }) => item.area === 'page' && place.spot === 'header');
  const onPage = shown.filter(({ item, place }) => item.area === 'page' && place.spot !== 'header' && spots[place.spot]);
  const onScreen = shown.filter(({ item }) => item.area === 'screen');
  const mode = editor ? { 'data-editing': '', style: { '--handle': Math.min(3, 1 / (editor.scale || 1)).toFixed(2) } } : { 'aria-hidden': true };
  return <>
    <div ref={layer} className="season-layer is-page" {...mode}>{draw(onPage, place => `${spots[place.spot].top + spots[place.spot].height * place.y / 100}px`)}</div>
    {onScreen.length > 0 && <div className="season-layer is-screen" {...mode}>{draw(onScreen, percent)}</div>}
    {header?.isConnected && inHeader.length > 0 && createPortal(<div className="season-layer is-header" {...mode}>{draw(inHeader, percent)}</div>, header)}
  </>;
}
