import React, { useState } from 'react';
import { Ban, Clapperboard, Play, Upload } from 'lucide-react';
import { THEME_MOMENT_RANGES, THEME_SCENES, sceneMoment } from '../../../../shared/seasonalThemes';
import Button from '../ui/Button';
import { Choice, Slider } from './SeasonFields';
const PICTURE = { santa: 'moments/santa', fireworks: 'stickers/firework', gulal: 'stickers/gulal', lanterns: 'stickers/skylantern', kites: 'moments/kites', flypast: 'moments/flypast', rakhi: 'moments/rakhi' };

export default function SeasonMomentPanel({ moment, onChange, onUpload, onPlay }) {
  const [emoji, setEmoji] = useState(''), scene = THEME_SCENES[moment.scene], custom = moment.scene === 'custom', ready = moment.scene !== 'none' && (!custom || moment.source);
  return <>
    <h2>Big moment</h2><p className="season-help">A short surprise that crosses the whole store, like Santa rushing past. Taps always go through it.</p>
    <div className="season-scenes">{Object.entries(THEME_SCENES).map(([key, item]) => <button type="button" key={key} aria-pressed={moment.scene === key} onClick={() => onChange(sceneMoment(key, moment))}>
      <span>{PICTURE[key] ? <img src={`/season/${PICTURE[key]}.svg`} alt="" /> : key === 'none' ? <Ban size={24} /> : <Upload size={24} />}</span><strong>{item.label}</strong><small>{item.hint}</small></button>)}</div>
    {custom && <div className="season-own"><span className="season-own-picture">{moment.source?.kind === 'image' ? <img src={moment.source.asset.url} alt="Your picture" /> : moment.source?.kind === 'emoji' ? moment.source.value : moment.source ? <Clapperboard size={26} /> : <Upload size={24} />}</span>
      <div><p>{moment.source ? { image: 'Using your picture', lottie: 'Using your animation', emoji: 'Using your emoji' }[moment.source.kind] : 'Upload something or type an emoji'}</p>
        <div className="season-actions"><label className="season-upload"><Upload size={16} />{moment.source ? 'Replace' : 'Upload'}<input type="file" className="sr-only" aria-label="Upload your big moment" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg,.json,.lottie" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onUpload(file); }} /></label>
          <form className="season-inline" onSubmit={event => { event.preventDefault(); if (emoji.trim()) { onChange({ source: { kind: 'emoji', value: emoji.trim() } }); setEmoji(''); } }}><input aria-label="Emoji for the big moment" placeholder="Emoji" maxLength={16} value={emoji} onChange={event => setEmoji(event.target.value)} /><Button size="sm" variant="secondary" type="submit" disabled={!emoji.trim()}>Use</Button></form></div></div></div>}
    {moment.scene !== 'none' && <>
      <Button variant="secondary" disabled={!ready} onClick={onPlay}><Play size={16} />Play now</Button>
      <Choice label="When it plays" value={moment.often} options={[['visit', 'Once a visit'], ['home', 'Every home visit'], ['minutes', 'Every 3 minutes']]} onChange={often => onChange({ often })} />
      <Slider label="How long" name="seconds" unit=" s" range={THEME_MOMENT_RANGES.seconds} value={moment.seconds} onChange={onChange} />
      <Choice label="Size" value={moment.size} options={[['small', 'Small'], ['normal', 'Big'], ['large', 'Huge']]} onChange={size => onChange({ size })} />
      {scene.type === 'cross' && <><Choice label="Direction" value={moment.direction} options={[['right', 'Left to right'], ['left', 'Right to left']]} onChange={direction => onChange({ direction })} /><Slider label="Height on screen" name="height" unit="%" range={THEME_MOMENT_RANGES.height} value={moment.height} onChange={onChange} /></>}
      <p className="season-help">It never plays in the cart, at checkout, on account or sign-in pages, or for customers who prefer less motion.</p>
    </>}
  </>;
}
