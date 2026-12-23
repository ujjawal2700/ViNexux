import { useCallback, useEffect, useRef, useState } from 'react';
import { Bold, Image as ImageIcon, Italic, MessageSquareText, PartyPopper, Type, Underline, Wind } from 'lucide-react';
import { DEFAULT_TOP_LINE, TOP_LINE_MAX_LENGTH, TOP_LINE_MOTION_PRESETS, TOP_LINE_FONT_FAMILIES } from '../../../../shared/topLine.js';
import { canAdmin } from '../../../../shared/adminAccess.js';
import { getAdminAccessState } from '../../utils/adminAccessState';
import adminService from '../../services/adminService';
import useAuth from '../../hooks/useAuth';
import useWebsiteSettings from '../../hooks/useWebsiteSettings';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import TopLineAnnouncement from '../../components/ui/TopLineAnnouncement';
import Button from '../../components/ui/Button';
import { Field, PanelHeader, Segmented, Toggle, speedOptions } from '../../components/admin/EditorControls';
import ErrorState from '../../components/ui/ErrorState';
import TopLineAnimation from '../../components/ui/TopLineAnimation';
import TopLineAnimationEditor from '../../components/admin/TopLineAnimationEditor';
import { DEFAULT_LOTTIE } from '../../../../shared/topLineAnimation.js';
import BillboardImageEditor from '../../components/admin/BillboardImageEditor';

const toForm = topLine => ({ ...DEFAULT_TOP_LINE, ...topLine, lottie: { ...DEFAULT_LOTTIE, ...topLine?.lottie } });
const sizeLabel = size => size < 16 ? 'Small' : size < 22 ? 'Medium' : size < 28 ? 'Large' : 'Extra large';
const TABS = [
  { id: 'message', label: 'Message', Icon: MessageSquareText }, { id: 'style', label: 'Text style', Icon: Type }, { id: 'motion', label: 'Motion', Icon: Wind },
  { id: 'artwork', label: 'Artwork', Icon: ImageIcon }, { id: 'animation', label: 'Animation line', Icon: PartyPopper },
];
const MOTION_HINTS = { none: 'Letters hold still', wave: 'Rolls like water', assemble: 'Dots gather into words', ripple: 'Reveals left to right', shimmer: 'Glows softly' };
const STYLE_BUTTONS = [
  { label: 'Bold', Icon: Bold, active: form => form.fontWeight === 'bold', values: on => ({ fontWeight: on ? 'bold' : 'regular' }) },
  { label: 'Italic', Icon: Italic, active: form => form.fontStyle === 'italic', values: on => ({ fontStyle: on ? 'italic' : 'normal' }) },
  { label: 'Underline', Icon: Underline, active: form => form.underline, values: on => ({ underline: on }) },
];

export default function AdminTopLinePage() {
  const { adminUser, user } = useAuth();
  const canWrite = canAdmin(getAdminAccessState() || adminUser || user, 'top-line', 'write');
  const { refreshSettings } = useWebsiteSettings();
  const [form, setForm] = useState(() => toForm()), [saved, setSaved] = useState(() => toForm()), [tab, setTab] = useState('message');
  const tabRefs = useRef({}), messageRef = useRef(null);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const savingRef = useRef(false);
  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const response = await adminService.getTopLineAdmin();
      const next = toForm(response.data?.topLine); setForm(next); setSaved(next);
    } catch (err) { setLoadError(err.response?.data?.message || 'Unable to load the top line.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const change = values => { setNotice(''); setError(''); setForm(previous => ({ ...previous, ...values })); };
  const changeLottie = update => { setNotice(''); setError(''); setForm(previous => ({ ...previous, lottie: update(previous.lottie) })); };
  const save = async event => {
    event.preventDefault();
    if (savingRef.current || !canWrite) return;
    savingRef.current = true; setSaving(true); setError(''); setNotice('');
    try {
      const response = await adminService.updateTopLineAdmin({ ...form, text: form.text.trim() });
      const next = toForm(response.data?.topLine); setForm(next); setSaved(next);
      await refreshSettings();
      setNotice('Top line saved. The storefront will show the updated message.');
    } catch (err) { setError(err.response?.data?.message || 'Could not save the top line. Your changes are kept here so you can retry.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  if (loading) return <p role="status" className="py-8 text-sm text-muted-foreground">Loading top line…</p>;
  if (loadError) return <ErrorState title="Unable to load top line" message={loadError} onRetry={load} />;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const missingMessage = form.enabled && !form.text.trim() && !form.graphic;
  const marks = { message: form.enabled ? 'On' : 'Off', artwork: form.graphic ? 'Added' : '', animation: form.lottie.enabled ? 'On' : 'Off' };
  const moveTab = event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key], at = TABS.findIndex(item => item.id === tab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : step ? (at + step + TABS.length) % TABS.length : -1;
    if (next < 0) return;
    event.preventDefault(); setTab(TABS[next].id); tabRefs.current[TABS[next].id]?.focus();
  };
  const insertEmoji = emoji => {
    const input = messageRef.current, from = input?.selectionStart ?? form.text.length, to = input?.selectionEnd ?? from;
    change({ text: form.text.slice(0, from) + emoji + form.text.slice(to) });
    requestAnimationFrame(() => { input?.focus({ preventScroll: true }); input?.setSelectionRange(from + emoji.length, from + emoji.length); });
  };
  // Panels stay mounted so uploads in progress survive switching tabs.
  const panel = id => ({ role: 'tabpanel', id: `top-line-panel-${id}`, 'aria-labelledby': `top-line-tab-${id}`, hidden: tab !== id });
  return <form className="mx-auto max-w-6xl space-y-6" onSubmit={save} noValidate>
    <AdminPageHeader title="Top Line" subtitle="The dot-grid strip at the very top of your website." />
    <section aria-label="Top line preview" className="sticky -top-4 z-20 overflow-hidden rounded-2xl border border-border bg-card shadow-md sm:-top-6 lg:-top-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
        <h2 className="text-sm font-bold max-sm:mr-auto">Live preview</h2>
        <span className="flex-1 text-xs text-muted-foreground max-sm:order-last max-sm:basis-full max-sm:empty:hidden">{!form.enabled ? 'Message is off. Signed-in customers see a welcome with their name. Everyone else sees the drifting dots.' : ''}</span>
        {dirty && <span className="flex items-center gap-2 text-xs font-semibold text-foreground"><span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" /><span className="max-sm:sr-only">Unsaved changes</span></span>}
        {dirty && <Button type="button" variant="ghost" size="sm" disabled={saving || uploading} onClick={() => { setForm(saved); setError(''); setNotice(''); }}>Discard</Button>}
        <Button type="submit" size="sm" disabled={saving || uploading || !canWrite || missingMessage} isLoading={saving}>Save top line</Button>
      </div>
      <div className="border-y border-border"><TopLineAnnouncement config={{ ...form, enabled: true }} /><TopLineAnimation config={form.lottie} /></div>
      <div role="tablist" aria-label="Top line settings" className="flex gap-1 overflow-x-auto px-3" onKeyDown={moveTab}>
        {TABS.map(({ id, label, Icon }) => <button key={id} ref={node => { tabRefs.current[id] = node; }} type="button" role="tab" id={`top-line-tab-${id}`} aria-label={label} aria-selected={tab === id} aria-controls={`top-line-panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
          className={`flex min-h-12 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 text-sm font-semibold transition-colors ${tab === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}><Icon size={17} aria-hidden="true" />{label}{marks[id] && <span className={`rounded-full px-2 py-0.5 text-xs ${marks[id] === 'Off' ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'}`}>{marks[id]}</span>}</button>)}
      </div>
    </section>
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm font-medium text-rose-700">{error}</p>}
    <fieldset disabled={saving || !canWrite} className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <div {...panel('message')} className="space-y-5">
        <PanelHeader title="Message" description="Write what visitors should read. Long messages scroll on their own." action={<Toggle label="Use custom top-line text" checked={form.enabled} onChange={enabled => change({ enabled })} />} />
        <div className="overflow-hidden rounded-xl border border-border bg-background focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30">
          <textarea ref={messageRef} aria-label="Top-line text" aria-invalid={missingMessage} aria-describedby="top-line-message-help" rows={3} maxLength={TOP_LINE_MAX_LENGTH} value={form.text} placeholder="New cameras are here 🎉" onChange={event => change({ text: event.target.value })} className="block w-full resize-y bg-transparent px-4 py-3 text-base text-foreground outline-none placeholder:text-muted-foreground" />
          <div className="flex flex-wrap items-center gap-1 border-t border-border px-2 py-1.5">
            {['🎉', '📷', '✨', '🎁', '🎄', '❤️', '🔥', '🚚'].map(emoji => <button key={emoji} type="button" disabled={form.text.length + emoji.length > TOP_LINE_MAX_LENGTH} aria-label={`Insert ${emoji}`} className="grid h-10 w-10 cursor-pointer place-items-center rounded-lg text-xl transition-colors hover:bg-muted disabled:opacity-40" onClick={() => insertEmoji(emoji)}>{emoji}</button>)}
            <span className="ml-auto px-2 text-xs tabular-nums text-muted-foreground">{form.text.length}/{TOP_LINE_MAX_LENGTH}</span>
          </div>
        </div>
        <p id="top-line-message-help" className={`text-sm ${missingMessage ? 'font-medium text-rose-600' : 'text-muted-foreground'}`}>{missingMessage ? 'Write a message or add artwork, or switch the message off, to save.' : 'You can type any emoji too.'}</p>
      </div>

      <section {...panel('style')} className="space-y-6">
        <PanelHeader title="Text style" description="Pick a typeface, then fine-tune how it looks." />
        <div role="group" aria-label="Font family" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{TOP_LINE_FONT_FAMILIES.map(font => <button type="button" key={font.value} aria-label={font.label} aria-pressed={form.fontFamily === font.value} onClick={() => change({ fontFamily: font.value })} className={`cursor-pointer rounded-xl border px-4 py-3 text-left transition-colors ${form.fontFamily === font.value ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-background hover:border-primary/50'}`}><span aria-hidden="true" className="block truncate text-xl leading-9 text-foreground" style={{ fontFamily: font.css, fontWeight: font.regular }}>Sale 50</span><span className="block text-xs text-muted-foreground">{font.label}</span></button>)}</div>
        <div>
          <Field label="Size" hint={sizeLabel(form.fontSize)}><input aria-label="Text size" aria-valuetext={sizeLabel(form.fontSize)} type="range" min="10" max="32" step="1" className="block h-9 w-full max-w-md cursor-pointer accent-primary" value={form.fontSize} onChange={event => change({ fontSize: Number(event.target.value) })} /></Field>
          <Field label="Emphasis"><div className="flex gap-2">{STYLE_BUTTONS.map(({ label, Icon, active, values }) => <button type="button" key={label} aria-label={label} title={label} aria-pressed={active(form)} onClick={() => change(values(!active(form)))} className={`grid h-11 w-11 cursor-pointer place-items-center rounded-lg border transition-colors ${active(form) ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-foreground hover:border-primary/50'}`}><Icon size={18} /></button>)}</div></Field>
          <Field label="Color" hint="Adjusted automatically so it stays readable in light and dark mode."><div className="flex flex-wrap items-center gap-3"><input aria-label="Announcement text color" type="color" className="h-11 w-16 cursor-pointer rounded-lg border border-border bg-background p-1" value={form.textColor || '#ffc36a'} onChange={event => change({ textColor: event.target.value })} /><span className="text-sm text-muted-foreground">{form.textColor || 'Default color'}</span>{form.textColor && <button type="button" className="min-h-9 cursor-pointer text-sm font-semibold text-primary hover:underline" onClick={() => change({ textColor: '' })}>Use default</button>}</div></Field>
          <Field label="Strength" hint="Lower values make smaller, softer dots."><div className="flex max-w-md items-center gap-4"><input aria-label="Text intensity (%)" type="range" min="0" max="100" step="1" className="block h-9 w-full cursor-pointer accent-primary" value={form.textIntensity} onChange={event => change({ textIntensity: Number(event.target.value) })} /><span className="w-12 text-right text-sm tabular-nums text-muted-foreground">{form.textIntensity}%</span></div></Field>
        </div>
      </section>

      <section {...panel('motion')} className="space-y-6">
        <PanelHeader title="Motion" description="How the dots move while showing your message. Visitors can hover to pause." />
        <div role="group" aria-label="Dot effect" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{TOP_LINE_MOTION_PRESETS.map(preset => <button type="button" key={preset.value} aria-label={preset.label} aria-pressed={form.motionPreset === preset.value} onClick={() => change({ motionPreset: preset.value })} className={`cursor-pointer rounded-xl border px-4 py-3 text-left transition-colors ${form.motionPreset === preset.value ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-background hover:border-primary/50'}`}><span className="block text-sm font-semibold text-foreground">{preset.label}</span><span className="mt-1 block text-xs text-muted-foreground">{MOTION_HINTS[preset.value]}</span></button>)}</div>
        <div>
          <Field label="Position" hint="Messages wider than the screen always scroll."><Segmented label="Text movement" name="top-line-movement" value={form.animation} onChange={animation => change({ animation })} options={[{ value: 'static', label: 'Centered' }, { value: 'scroll', label: 'Scroll sideways' }]} /></Field>
          <Field label="Speed" hint="Applies to scrolling and effects."><Segmented label="Text speed" name="top-line-speed" value={form.textSpeed} onChange={textSpeed => change({ textSpeed })} options={speedOptions} /></Field>
        </div>
      </section>

      <section {...panel('artwork')} className="space-y-5">
        <BillboardImageEditor graphic={form.graphic} onChange={graphic => change({ graphic })} />
        {form.graphic && <label className="block max-w-xl space-y-2 text-sm font-semibold">Artwork description<input aria-label="Artwork description" maxLength={120} value={form.graphicLabel} onChange={event => change({ graphicLabel: event.target.value })} placeholder="For visitors using screen readers" className="block min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm font-normal" /></label>}
      </section>

      <div {...panel('animation')}><TopLineAnimationEditor value={form.lottie} onChange={changeLottie} onBusyChange={setUploading} /></div>
    </fieldset>
  </form>;
}
