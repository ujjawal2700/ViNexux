import { useState } from 'react';
import { LOTTIE_HEIGHTS, LOTTIE_LAYOUTS, LOTTIE_MAX_ANIMATIONS } from '../../../../shared/topLineAnimation.js';
import { Clapperboard, X } from 'lucide-react';
import { Field, FileDrop, PanelHeader, Segmented, Toggle, speedOptions } from './EditorControls';
import { readLottieFile } from '../../utils/lottieFile';
import adminService from '../../services/adminService';

export default function TopLineAnimationEditor({ value, onChange, onBusyChange }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const change = values => onChange(current => ({ ...current, ...values }));
  const upload = async event => {
    const files = [...event.target.files]; event.target.value = '';
    if (!files.length) return;
    setBusy(true); onBusyChange(true); setError('');
    const room = LOTTIE_MAX_ANIMATIONS - value.animations.length, problems = [];
    if (files.length > room) problems.push(`Only ${LOTTIE_MAX_ANIMATIONS} animations fit on the line.`);
    for (const file of files.slice(0, room)) try {
      const animation = await readLottieFile(file);
      const response = await adminService.uploadTopLineAnimation(animation), id = response.data?.animation?.id;
      const name = file.name.replace(/\.(json|lottie)$/i, '').slice(0, 120);
      onChange(current => current.animations.some(item => item.id === id) ? current
        : { ...current, enabled: true, animations: [...current.animations, { id, name }] });
    } catch (err) { problems.push(`${file.name}: ${err.response?.data?.message || err.message || 'Could not upload this animation.'}`); }
    setError(problems.join(' ')); setBusy(false); onBusyChange(false);
  };
  const full = value.animations.length >= LOTTIE_MAX_ANIMATIONS;
  return <section aria-label="Animation line" className="space-y-6">
    <PanelHeader title="Animation line" description="A slim strip under the top line for festive Lottie animations, such as Christmas or Diwali." action={<Toggle label="Show animation line" checked={value.enabled} disabled={!value.enabled && !value.animations.length} onChange={enabled => change({ enabled })} />} />
    <FileDrop label="Upload Lottie animations" title={full ? `All ${LOTTIE_MAX_ANIMATIONS} places are used` : 'Choose or drop Lottie files'} busy={busy && 'Uploading…'} hint={`.json or .lottie, up to 2 MB each, ${value.animations.length} of ${LOTTIE_MAX_ANIMATIONS} added`} multiple accept=".json,.lottie,application/json" onChange={upload} disabled={busy || full} />
    {busy && <p role="status" className="sr-only">Uploading animation…</p>}{error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
    {value.animations.length > 0 && <ul aria-label="Uploaded animations" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{value.animations.map(animation => <li key={animation.id} className="flex items-center gap-3 rounded-xl border border-border bg-background py-2 pl-3 pr-2 text-sm"><Clapperboard size={18} className="shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0 flex-1 truncate font-medium">{animation.name || 'Animation'}</span><button type="button" aria-label={`Remove ${animation.name || 'animation'}`} title="Remove" className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-700" onClick={() => onChange(current => { const animations = current.animations.filter(item => item.id !== animation.id); return { ...current, animations, enabled: current.enabled && animations.length > 0 }; })}><X size={17} /></button></li>)}</ul>}
    {value.animations.length > 0 && <div className="border-t border-border pt-5">
      <Field label="Arrangement"><Segmented label="Animation arrangement" name="lottie-layout" value={value.layout} onChange={layout => change({ layout })} options={LOTTIE_LAYOUTS} /></Field>
      <Field label="Height"><Segmented label="Animation line height" name="lottie-height" value={value.height} onChange={height => change({ height })} options={LOTTIE_HEIGHTS.map((height, index) => ({ value: height, label: ['Slim', 'Medium', 'Tall'][index] }))} /></Field>
      <Field label="Speed"><Segmented label="Animation speed" name="lottie-speed" value={value.speed} onChange={speed => change({ speed })} options={speedOptions} /></Field>
    </div>}
  </section>;
}
