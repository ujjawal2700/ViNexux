import React, { useRef, useState } from 'react';
import { BringToFront, Clapperboard, Copy, Trash2, Upload } from 'lucide-react';
import { THEME_ITEM_LIMIT, THEME_MOTIONS, THEME_SPOTS, THEME_STICKERS, itemPlace } from '../../../../shared/seasonalThemes';
import Button from '../ui/Button';
import { Choice, Slider, Toggle } from './SeasonFields';

const EMOJI = ['🪔', '🎆', '🎇', '✨', '🎉', '🎊', '🎈', '🎁', '🎄', '🎅', '⛄', '❄️', '🦌', '🔔', '⭐', '🌙', '🕌', '🏮', '🌸', '🌼', '🪷', '🌈', '💥', '🪁', '🇮🇳', '❤️', '🔥', '💯', '🛍️', '🍬', '🥳', '🙏'];
// Stickers for the chosen festival come first.
const FIRST = { diwali: ['diya', 'rangoli', 'marigold', 'firework', 'skylantern'], holi: ['gulal', 'splashpink', 'splashblue', 'balloons'], eid: ['crescent', 'lantern', 'star'], christmas: ['santa', 'reindeer', 'pine', 'snowman', 'gift', 'bells', 'candycane', 'snowflake'], newyear: ['firework', 'balloons', 'star'], independence: ['kite', 'flag', 'balloons'], republic: ['flag', 'marigold', 'kite'], raksha: ['rakhi', 'lotus', 'gift'] };
const POSITION = { x: [0, 100], y: [0, 100], size: [16, 600], rotate: [-180, 180] };
const KINDS = { emoji: 'Emoji', sticker: 'Sticker', image: 'Picture', lottie: 'Animation' };
const label = item => item.name || (item.kind === 'emoji' ? `${item.value} emoji` : item.kind === 'sticker' ? THEME_STICKERS[item.value] : KINDS[item.kind]);
const Small = ({ item }) => item.kind === 'emoji' ? <span className="season-tile-emoji">{item.value}</span> : item.kind === 'lottie' ? <Clapperboard size={22} /> : <img src={item.kind === 'sticker' ? `/season/stickers/${item.value}.svg` : item.asset.url} alt="" draggable={false} />;

export default function SeasonDecorationsPanel({ items, selected, phone, highlight, onSelect, onAdd, isOverPreview, onUpload, onChange, onRemove, onDuplicate, onForward }) {
  const [group, setGroup] = useState('stickers'), [typed, setTyped] = useState(''), [ghost, setGhost] = useState(null), held = useRef(null), dragged = useRef(false);
  // A tile can be dragged onto the preview, or simply tapped to add it.
  const hold = (event, content) => {
    if (event.pointerType === 'touch' || event.button) return;
    held.current = { content, x: event.clientX, y: event.clientY }; dragged.current = false;
    const move = next => { if (!dragged.current && Math.hypot(next.clientX - held.current.x, next.clientY - held.current.y) < 5) return; dragged.current = true; document.documentElement.classList.add('season-carrying'); setGhost({ content, x: next.clientX, y: next.clientY, over: isOverPreview(next.clientX, next.clientY) }); };
    const end = next => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); document.documentElement.classList.remove('season-carrying'); setGhost(null); if (next.type === 'pointerup' && dragged.current && isOverPreview(next.clientX, next.clientY)) onAdd(content, next.clientX, next.clientY); setTimeout(() => { dragged.current = false; }, 0); };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  };
  const tile = (content, name) => <button type="button" key={content.value} className="season-tile" title={name} aria-label={`Add ${name}`} onPointerDown={event => hold(event, content)} onClick={() => { if (!dragged.current) onAdd(content); }}><Small item={content} /></button>;
  const order = [...new Set([...(FIRST[highlight] || []), ...Object.keys(THEME_STICKERS)])];
  const item = items.find(entry => entry.id === selected), place = item && itemPlace(item, phone);
  const move = changes => onChange(item.id, phone ? { phone: { ...place, ...changes } } : { desktop: { ...item.desktop, ...changes } }, `${item.id}:${Object.keys(changes)[0]}`);
  return <>
    <h2>Decorations</h2><p className="season-help">Drag anything onto the store preview, or tap it to drop it in the middle. Then move, resize and turn it right on the page.</p>
    <Choice label="Add something" value={group} options={[['stickers', 'Stickers'], ['emoji', 'Emoji'], ['upload', 'Upload']]} onChange={setGroup} />
    {group === 'stickers' && <div className="season-tiles">{order.map(value => tile({ kind: 'sticker', value }, THEME_STICKERS[value]))}</div>}
    {group === 'emoji' && <><div className="season-tiles is-emoji">{EMOJI.map(value => tile({ kind: 'emoji', value }, `${value} emoji`))}</div>
      <form className="season-inline" onSubmit={event => { event.preventDefault(); if (typed.trim()) { onAdd({ kind: 'emoji', value: typed.trim() }); setTyped(''); } }}><input aria-label="Any other emoji" placeholder="Any other emoji" maxLength={16} value={typed} onChange={event => setTyped(event.target.value)} /><Button size="sm" variant="secondary" type="submit" disabled={!typed.trim()}>Add</Button></form></>}
    {group === 'upload' && <label className="season-dropzone"><Upload size={22} /><strong>Upload pictures or animations</strong><span>PNG, JPG, WebP or SVG up to 5 MB. Lottie .json or .lottie up to 2 MB. You can also drop files straight onto the preview.</span><input type="file" multiple className="sr-only" aria-label="Upload pictures or animations" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg,.json,.lottie" onChange={event => { const files = [...event.target.files]; event.target.value = ''; onUpload(files); }} /></label>}
    {item && <section className="season-selected" aria-label="Selected decoration">
      <div className="season-heading"><h2>{label(item)}</h2><div className="season-actions"><button type="button" className="season-icon" aria-label="Bring to front" title="Bring to front" onClick={() => onForward(item.id)}><BringToFront size={17} /></button><button type="button" className="season-icon" aria-label="Duplicate" title="Duplicate" onClick={() => onDuplicate(item)}><Copy size={17} /></button></div></div>
      <p className="season-source">{phone ? item.phone ? 'Editing its phone position' : 'Phone position follows the computer. Move it here to change only phones.' : 'Editing its computer and tablet position'}</p>
      <Slider label="Size" name="size" unit=" px" range={POSITION.size} value={place.size} onChange={move} />
      <Slider label="Turn" name="rotate" unit="°" range={POSITION.rotate} value={place.rotate} onChange={move} />
      <Slider label="Left to right" name="x" unit="%" range={POSITION.x} value={place.x} onChange={move} />
      <Slider label="Top to bottom" name="y" unit="%" range={POSITION.y} value={place.y} onChange={move} />
      <div className="season-fields">
        <label>Movement<select aria-label="Decoration movement" value={item.motion} onChange={event => onChange(item.id, { motion: event.target.value })}>{Object.entries(THEME_MOTIONS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
        {item.area === 'page' && <label>Section<select aria-label="Section" value={place.spot} onChange={event => move({ spot: event.target.value, y: 50 })}>{Object.entries(THEME_SPOTS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>}
      </div>
      <Choice label="When customers scroll" value={item.area} options={[['page', 'Moves with the page'], ['screen', 'Stays on screen']]} onChange={area => onChange(item.id, { area, phone: null, desktop: { ...item.desktop, spot: area === 'page' ? 'hero' : 'header', y: 50 } })} />
      {(item.area === 'screen' || ['header', 'footer'].includes(item.desktop.spot)) && <Choice label="Shows on" value={item.pages} options={[['home', 'Home page'], ['all', 'Every page']]} onChange={pages => onChange(item.id, { pages })} />}
      <Toggle label="Show on phones" checked={item.showOnPhone} onChange={showOnPhone => onChange(item.id, { showOnPhone })} />
      {item.phone && <button type="button" className="season-link" onClick={() => onChange(item.id, { phone: null })}>Use the computer position on phones</button>}
    </section>}
    <div className="season-heading"><h2>On your store</h2><span className="season-help">{items.length} of {THEME_ITEM_LIMIT}</span></div>
    {!items.length && <p className="season-empty">Nothing placed yet.</p>}
    {items.length > 0 && <ul className="season-items">{items.map(entry => <li key={entry.id} data-selected={entry.id === selected || undefined}>
      <button type="button" aria-pressed={entry.id === selected} aria-label={`Select ${label(entry)}`} onClick={() => onSelect(entry.id === selected ? null : entry.id)}><span><Small item={entry} /></span><strong>{label(entry)}</strong><small>{entry.area === 'screen' ? 'Fixed on screen' : THEME_SPOTS[itemPlace(entry, phone).spot]}</small></button>
      <button type="button" className="season-icon" aria-label={`Remove ${label(entry)}`} title="Remove" onClick={() => onRemove(entry.id)}><Trash2 size={16} /></button>
    </li>)}</ul>}
    {ghost && <div className="season-ghost" data-over={ghost.over || undefined} style={{ left: ghost.x, top: ghost.y }} aria-hidden="true"><Small item={ghost.content} /></div>}
  </>;
}
