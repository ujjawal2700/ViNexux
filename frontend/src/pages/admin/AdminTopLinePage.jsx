import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_TOP_LINE, TOP_LINE_MAX_LENGTH, TOP_LINE_MOTION_PRESETS, TOP_LINE_SPEEDS, TOP_LINE_FONT_FAMILIES } from '../../../../shared/topLine.js';
import { canAdmin } from '../../../../shared/adminAccess.js';
import { getAdminAccessState } from '../../utils/adminAccessState';
import adminService from '../../services/adminService';
import useAuth from '../../hooks/useAuth';
import useWebsiteSettings from '../../hooks/useWebsiteSettings';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import TopLineAnnouncement from '../../components/ui/TopLineAnnouncement';
import Button from '../../components/ui/Button';
import Textarea from '../../components/ui/Textarea';
import ErrorState from '../../components/ui/ErrorState';
import BillboardImageEditor from '../../components/admin/BillboardImageEditor';

export default function AdminTopLinePage() {
  const { adminUser, user } = useAuth();
  const canWrite = canAdmin(getAdminAccessState() || adminUser || user, 'top-line', 'write');
  const { refreshSettings } = useWebsiteSettings();
  const [form, setForm] = useState({ ...DEFAULT_TOP_LINE });
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const savingRef = useRef(false);
  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const response = await adminService.getTopLineAdmin();
      setForm({ ...DEFAULT_TOP_LINE, ...response.data?.topLine });
    } catch (err) { setLoadError(err.response?.data?.message || 'Unable to load the top line.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const change = values => { setNotice(''); setError(''); setForm(previous => ({ ...previous, ...values })); };
  const save = async event => {
    event.preventDefault();
    if (savingRef.current || !canWrite) return;
    savingRef.current = true; setSaving(true); setError(''); setNotice('');
    try {
      const response = await adminService.updateTopLineAdmin({ ...form, text: form.text.trim() });
      setForm({ ...DEFAULT_TOP_LINE, ...response.data?.topLine });
      await refreshSettings();
      setNotice('Top line saved. The storefront will show the updated message.');
    } catch (err) { setError(err.response?.data?.message || 'Could not save the top line. Your changes are kept here so you can retry.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  if (loading) return <p role="status" className="py-8 text-sm text-muted-foreground">Loading top line…</p>;
  if (loadError) return <ErrorState title="Unable to load top line" message={loadError} onRetry={load} />;
  return <form className="space-y-6" onSubmit={save}>
    <AdminPageHeader title="Dot-Matrix Billboard" subtitle="Compose text, emojis and cropped pixel artwork. Choreograph the dots, then preview before saving." />
    <fieldset disabled={saving || !canWrite} className="space-y-5 rounded-xl border border-border bg-card p-5">
      <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" role="switch" aria-label="Use custom top-line text" checked={form.enabled} onChange={event => change({ enabled: event.target.checked })} />Use custom top-line text</label>
      <p className="text-xs text-muted-foreground">Your message fills the entire top row. Store contact links are in the Help menu. Longer messages scroll automatically; hover or focus the board to pause.</p>
      <Textarea label="Top-line text" aria-label="Top-line text" required={form.enabled && !form.graphic} rows={3} maxLength={TOP_LINE_MAX_LENGTH} value={form.text} helperText={`${form.text.length}/${TOP_LINE_MAX_LENGTH} characters`} placeholder="New cameras are here 🎉 📷" onChange={event => change({ text: event.target.value })} />
      <div className="flex flex-wrap items-center gap-2" aria-label="Insert emoji"><span className="mr-2 text-base text-muted-foreground">Add an emoji</span>{['🎉', '📷', '✨', '🎁', '❤️', '🔥', '🚚', '🌊'].map(emoji => <button key={emoji} type="button" disabled={form.text.length + emoji.length > TOP_LINE_MAX_LENGTH} aria-label={`Insert ${emoji}`} className="rounded-lg border border-border bg-background px-3 py-2 text-2xl hover:bg-muted" onClick={() => change({ text: `${form.text}${emoji}` })}>{emoji}</button>)}</div>
      <BillboardImageEditor graphic={form.graphic} onChange={graphic => change({ graphic })} />
      {form.graphic && <label className="block space-y-2 text-base font-semibold">Artwork description<input aria-label="Artwork description" maxLength={120} value={form.graphicLabel} onChange={event => change({ graphicLabel: event.target.value })} placeholder="Describe the artwork for screen readers" className="block w-full rounded-lg border border-border bg-background px-3 py-2" /></label>}
      <div className="space-y-3"><h2 className="text-lg font-bold">Dot choreography</h2><p className="text-base text-muted-foreground">Movement applies to text, emojis and artwork. Hover or focus the board to pause. Reduced-motion preferences keep it still.</p><div className="grid gap-2 sm:grid-cols-3">{TOP_LINE_MOTION_PRESETS.map(preset => <button type="button" key={preset.value} aria-pressed={form.motionPreset === preset.value} onClick={() => change({ motionPreset: preset.value })} className={`rounded-xl border px-4 py-3 text-left text-base font-semibold ${form.motionPreset === preset.value ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background hover:bg-muted'}`}>{preset.label}</button>)}</div></div>
      <label className="block space-y-2 text-sm font-semibold">Text movement<select aria-label="Text movement" className="block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" value={form.animation} onChange={event => change({ animation: event.target.value })}><option value="static">Still when it fits</option><option value="scroll">Scroll sideways</option></select></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 text-sm font-semibold"><label className="block" htmlFor="top-line-text-color">Announcement text color</label><div className="flex items-center gap-3"><input id="top-line-text-color" aria-label="Announcement text color" type="color" className="h-10 w-16 cursor-pointer rounded border border-border bg-background p-1" value={form.textColor || '#ffc36a'} onChange={event => change({ textColor: event.target.value })} /><span className="text-xs font-normal text-muted-foreground">{form.textColor || 'Warm amber (default)'}</span></div>{form.textColor && <button type="button" className="text-xs font-semibold text-primary underline" onClick={() => change({ textColor: '' })}>Use warm amber</button>}</div>
        <label className="block space-y-2 text-sm font-semibold">Text intensity (%)<input aria-label="Text intensity (%)" type="range" min="0" max="100" step="1" className="block w-full accent-primary" value={form.textIntensity} onChange={event => change({ textIntensity: Number(event.target.value) })} /><span className="block text-xs font-normal text-muted-foreground">{form.textIntensity}% · 0% is transparent; 100% is full strength. Controls the brightness of the illuminated dots.</span></label>
        <label className="block space-y-2 text-sm font-semibold">Font size (px)<select aria-label="Font size (px)" className="block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" value={form.fontSize} onChange={event => change({ fontSize: Number(event.target.value) })}>{Array.from({ length: 23 }, (_, index) => index + 10).map(size => <option key={size} value={size}>{size}px</option>)}</select></label>
        <label className="block space-y-2 text-sm font-semibold">Font family<select aria-label="Font family" className="block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" value={form.fontFamily} onChange={event => change({ fontFamily: event.target.value })}>{TOP_LINE_FONT_FAMILIES.map(font => <option key={font.value} value={font.value}>{font.label}</option>)}</select></label>
        <label className="block space-y-2 text-sm font-semibold">Font weight<select aria-label="Font weight" className="block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" value={form.fontWeight} onChange={event => change({ fontWeight: event.target.value })}><option value="regular">Regular</option><option value="bold">Bold</option></select></label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.underline} onChange={event => change({ underline: event.target.checked })} />Underline text</label>
        <label className="block space-y-2 text-sm font-semibold">Text speed<select aria-label="Text speed" className="block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" value={form.textSpeed} onChange={event => change({ textSpeed: event.target.value })}>{TOP_LINE_SPEEDS.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></label>
      </div>
    </fieldset>
    <section aria-label="Top line preview" className="space-y-3 rounded-xl border border-border bg-card p-5">
      <h2 className="text-sm font-bold">Preview</h2><p className="text-xs text-muted-foreground">Larger, upright circular dots form the letters on a continuous surface that follows the light or dark theme. Text colors automatically adjust for contrast. Reduced-motion preferences show the complete message without scrolling.</p>
      <TopLineAnnouncement config={form} />
    </section>
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <div className="flex justify-end"><Button type="submit" disabled={saving || !canWrite || form.enabled && !form.text.trim() && !form.graphic} isLoading={saving}>Save top line</Button></div>
  </form>;
}
