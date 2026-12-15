import { getProductImageMimeType } from '../../../../shared/productImageTypes.js';
import NumberInput from '../../components/ui/NumberInput';
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Button from '../../components/ui/Button';
const ThemeStyleControls = lazy(() => import('../../components/admin/ThemeStyleControls'));
import { Upload, ImagePlus, Eye, CheckCircle2, Palette, Plus, Check, CalendarDays, Images, SlidersHorizontal, ChevronDown, Monitor, Tablet, Smartphone, Maximize2, Info, Layers, Search, Save, Trash2 } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import '../../styles/theme-studio.css';
import useToast from '../../hooks/useToast';
import useConfirm from '../../hooks/useConfirm';
import useAuth from '../../hooks/useAuth';
import { readSessionDraft, saveSessionDraft, clearSessionDraft } from '../../utils/sessionDraft';
import { themeService } from '../../services/themeService';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';
import { THEME_PRESETS, presetConfig, normalizeThemeConfig, applyThemePreset, contrastRatio, THEME_FONTS } from '../../../../shared/seasonalThemes';

const empty = () => ({ name: 'Diwali campaign', preset: 'diwali', draft: presetConfig('diwali'), schedule: { enabled: false, startAt: null, endAt: null, priority: 0 }, revision: 0, history: [] });
const normalizeCampaign = theme => {
  if (!theme || typeof theme !== 'object') throw new Error('The campaign could not be loaded. Reload and try again.');
  const date = value => value && Number.isFinite(+new Date(value)) ? new Date(value).toISOString() : null;
  const schedule = theme.schedule || {};
  return { ...empty(), ...theme,
    name: typeof theme.name === 'string' ? theme.name : 'Festival campaign',
    preset: Object.hasOwn(THEME_PRESETS, theme.preset) ? theme.preset : 'default',
    revision: Number.isInteger(theme.revision) && theme.revision >= 0 ? theme.revision : 0,
    draft: normalizeThemeConfig(theme.draft, theme.preset),
    schedule: { enabled: schedule.enabled === true, startAt: date(schedule.startAt), endAt: date(schedule.endAt), priority: Number.isFinite(schedule.priority) ? Math.max(0, Math.min(100, Math.round(schedule.priority))) : 0 },
    history: Array.isArray(theme.history) ? theme.history.filter(entry => entry && typeof entry === 'object') : [],
  };
};
// datetime-local is explicitly Asia/Kolkata, irrespective of the admin's device timezone.
const indiaInput = value => value && Number.isFinite(+new Date(value)) ? new Date(+new Date(value) + 330 * 60000).toISOString().slice(0, 16) : '';
const indiaUTC = value => value && Number.isFinite(+new Date(`${value}:00+05:30`)) ? new Date(`${value}:00+05:30`).toISOString() : null;
const Labels = { primary: 'Primary / navigation', primaryHover: 'Primary hover', background: 'Page background', surface: 'Cards / header', text: 'Main text', muted: 'Secondary text', border: 'Borders', footer: 'Footer background', footerText: 'Footer text', accent: 'Festival accent' };

export default function AdminSeasonalThemesPage() {
  const askConfirmation = useConfirm();
  const { adminUser } = useAuth();
  const { id } = useParams(); const navigate = useNavigate(); const toast = useToast(); const { refresh } = useSeasonalTheme();
  const recoveryKey = `vinexus-theme-draft:${adminUser?._id}:${id || 'new'}`;
  const [themes, setThemes] = useState([]); const [active, setActive] = useState(null); const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const busyRef = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const expandedFrame = useRef(null), designDetails = useRef(null), scheduleDetails = useRef(null), libraryDetails = useRef(null);
  const [loadFailed, setLoadFailed] = useState(false); const [reloadVersion, setReloadVersion] = useState(0);
  const [dirty, setDirty] = useState(false); const [width, setWidth] = useState('100%'); const frame = useRef(null);
  const previewBox = useRef(null); const [previewSpace, setPreviewSpace] = useState(440);
  const previewWidth = width === '100%' ? 1280 : parseInt(width, 10);
  const previewScale = Math.min(1, previewSpace / previewWidth);
  useEffect(() => {
    if (!previewBox.current) return;
    const observer = new ResizeObserver(([entry]) => setPreviewSpace(Math.max(1, entry.contentRect.width)));
    observer.observe(previewBox.current); return () => observer.disconnect();
  }, [loading, loadFailed]);
  const report = err => { const message = err.response?.data?.message || err.message || 'Unable to update theme'; setError(message); requestAnimationFrame(() => document.getElementById('theme-editor-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' })); };
  const loadList = async () => { const data = await themeService.list(); setThemes(Array.isArray(data?.themes) ? data.themes.filter(t => t && typeof t._id === 'string') : []); setActive(data?.active || null); };
  useEffect(() => {
    let cancelled = false; setLoading(true); setLoadFailed(false); setError('');
    Promise.all([themeService.list(), id ? themeService.get(id) : Promise.resolve({ theme: empty() })])
      .then(([list, detail]) => { if (!cancelled) {
        const saved = normalizeCampaign(detail.theme);
        const recovered = readSessionDraft(recoveryKey);
        const restore = recovered && recovered._id === saved._id;
        setThemes(Array.isArray(list?.themes) ? list.themes.filter(t => t && typeof t._id === 'string') : []); setActive(list?.active || null);
        setForm(restore ? normalizeCampaign({ ...saved, name: recovered.name, preset: recovered.preset, draft: recovered.draft, schedule: recovered.schedule, revision: recovered.revision }) : saved);
        setDirty(!!restore);
      } })
      .catch(err => { if (!cancelled) { setLoadFailed(true); setError(err.response?.data?.message || err.message || 'Unable to load themes. Try again.'); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, reloadVersion, recoveryKey]);
  useEffect(() => {
    if (loading || loadFailed || (form._id || undefined) !== (id || undefined)) return;
    if (dirty) saveSessionDraft(recoveryKey, form); else clearSessionDraft(recoveryKey);
  }, [form, dirty, loading, loadFailed, id, recoveryKey]);
  const sendPreview = useCallback(() => { for (const target of [frame.current, expandedFrame.current]) target?.contentWindow?.postMessage({ type: 'vinexus-theme-preview', config: form.draft, banners: [] }, window.location.origin); }, [form.draft]);
  useEffect(() => { const timer = setTimeout(sendPreview, 180); return () => clearTimeout(timer); }, [sendPreview]);
  useEffect(() => {
    const ready = event => { if (event.origin === window.location.origin && [frame.current?.contentWindow, expandedFrame.current?.contentWindow].includes(event.source) && event.data?.type === 'vinexus-theme-preview-ready') sendPreview(); };
    window.addEventListener('message', ready); return () => window.removeEventListener('message', ready);
  }, [sendPreview]);
  const edit = changes => { setForm(current => ({ ...current, ...changes })); setDirty(true); };
  const draft = changes => edit({ draft: { ...form.draft, ...changes } });
  const selectFestival = preset => {
    const previous = THEME_PRESETS[form.preset].name;
    const automaticName = [`${previous} campaign`, `${previous} theme`, 'Festival campaign'].includes(form.name);
    edit({ preset, name: automaticName ? `${THEME_PRESETS[preset].name} theme` : form.name, draft: applyThemePreset(form.draft, preset) });
  };
  const changeSchedule = changes => edit({ schedule: { ...form.schedule, ...changes } });
  const go = async path => { if (!dirty || await askConfirmation({ title: 'Discard unsaved changes?', message: 'Your edits have not been saved. Discard them and continue?', confirmText: 'Discard changes', variant: 'danger' })) { clearSessionDraft(recoveryKey); if (path.endsWith('/new')) { setForm(empty()); setDirty(false); } navigate(path); } };
  const persist = async (candidate = form) => {
    if (!candidate.name.trim()) throw new Error('Enter a name for this theme before saving.');
    if (candidate.schedule.enabled && (!candidate.schedule.startAt || !candidate.schedule.endAt || +new Date(candidate.schedule.endAt) <= +new Date(candidate.schedule.startAt))) throw new Error('Choose a start and an end date. The end must be after the start.');
    const payload = { name: candidate.name.trim() || 'Festival campaign', preset: candidate.preset, draft: candidate.draft, schedule: candidate.schedule, revision: candidate.revision };
    const result = candidate._id ? await themeService.save(candidate._id, payload) : await themeService.create(payload);
    if (!result?.theme?._id) throw new Error('The save response was incomplete. Your edits are still here; try saving again.');
    clearSessionDraft(recoveryKey);
    return normalizeCampaign(result.theme);
  };
  const save = async () => {
    if (busyRef.current) return; busyRef.current = true;
    setBusy(true); setError('');
    try {
      const saved = await persist();
      setForm(saved); setDirty(false); await loadList(); toast.success('Theme draft saved. Apply to store when ready.');
      if (!form._id) navigate(`/admin/cms/themes/${saved._id}`);
      return saved;
    } catch (err) { report(err); return null; } finally { busyRef.current = false; setBusy(false); }
  };
  const act = async action => {
    if (busyRef.current) return;
    if (!await askConfirmation({ title: { apply: 'Apply theme?', activate: 'Activate theme?', publish: 'Save theme schedule?', archive: 'Archive theme?', duplicate: 'Duplicate theme?' }[action], confirmText: { apply: 'Apply theme', activate: 'Activate theme', publish: 'Save schedule', archive: 'Archive theme', duplicate: 'Duplicate theme' }[action], variant: action === 'archive' ? 'danger' : undefined,
      message: action === 'apply' ? 'This will replace the current website theme and pause automatic schedules.' : action === 'activate' ? 'This saved theme will become visible to customers and pause automatic schedules.' : action === 'publish' ? 'Save this theme and its schedule? If it is already live, its changes will also be published.' : `${action === 'archive' ? 'Archive' : 'Duplicate'} this theme?` })) return;
    busyRef.current = true; setBusy(true); setError('');
    try {
      let current = form;
      if (dirty || !current._id) { current = await persist(); setForm(current); setDirty(false); }
      let result;
      if (action === 'apply') {
        result = await themeService.action(current._id, 'publish', current.revision);
        setForm(normalizeCampaign(result.theme));
        result = await themeService.action(current._id, 'activate', result.theme.revision);
      } else result = await themeService.action(current._id, action, current.revision);
      setForm(normalizeCampaign(result.theme));
      if (action === 'duplicate' || !form._id) navigate(`/admin/cms/themes/${result.theme._id}`);
      await loadList(); await refresh(); toast.success(action === 'apply' ? 'Theme applied to the store.' : 'Theme updated.');
    }
    catch (err) { report(err); } finally { busyRef.current = false; setBusy(false); }
  };
  const deleteDraft = async theme => {
    if (busyRef.current) return;
    if (!await askConfirmation({ title: 'Delete draft theme?', message: `Permanently delete “${theme.name}”? Unsaved changes to this draft will also be discarded.`, confirmText: 'Delete draft', variant: 'danger' })) return;
    busyRef.current = true; setBusy(true); setError('');
    try {
      const candidate = form._id === theme._id ? form : theme;
      await themeService.deleteDraft(theme._id, candidate.revision || 0);
      clearSessionDraft(`vinexus-theme-draft:${adminUser?._id}:${theme._id}`);
      if (form._id === theme._id) { setDirty(false); setForm(empty()); navigate('/admin/cms/themes/new'); }
      await loadList(); toast.success('Draft theme deleted.');
    } catch (err) { report(err); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const reset = async resume => {
    if (!await askConfirmation({ title: resume ? 'Resume schedules?' : 'Restore default theme?', message: resume ? 'Automatic schedules will choose which theme appears on your website.' : 'The default store design will replace the current theme and pause automatic schedules.', confirmText: resume ? 'Resume schedules' : 'Restore default' })) return;
    if (busyRef.current) return; busyRef.current = true;
    setBusy(true); setError(''); try { await themeService.reset(resume); await loadList(); await refresh(); toast.success(resume ? 'Schedules resumed.' : 'Default theme restored.'); } catch (err) { report(err); } finally { busyRef.current = false; setBusy(false); }
  };
  const upload = async (slot, event) => {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    if (!getProductImageMimeType(file.name, file.type) || file.size > 5 * 1024 * 1024) { setError('Choose a PNG, JPG, WebP or SVG picture up to 5 MB.'); return; }
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError('');
    let current = form;
    try {
      if (!current._id) { current = await persist(); setForm(current); setDirty(false); }
      const result = await themeService.upload(current._id, slot, file);
      if (!result?.asset?.url) throw new Error('The picture upload did not complete. Your draft is still saved; please try uploading again.');
      const saved = await persist({ ...current, draft: { ...current.draft, assets: { ...current.draft.assets, [slot]: result.asset } } });
      setForm(saved); setDirty(false); await loadList();
      toast.success(`${slot[0].toUpperCase() + slot.slice(1)} image uploaded to your draft. Apply to store when ready.`);
    } catch (err) { report(err); }
    finally { if (!form._id && current._id) navigate(`/admin/cms/themes/${current._id}`); busyRef.current = false; setBusy(false); }
  };
  const jump = (section, ref) => {
    if (ref?.current) ref.current.open = true;
    requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const colorLabels = { primary: 'Navigation & buttons', primaryHover: 'Button hover', background: 'Page background', surface: 'Cards & header', text: 'Main text', muted: 'Secondary text', border: 'Borders', footer: 'Footer background', footerText: 'Footer text', accent: 'Festival accent' };
  const colorControl = key => <label key={key} className="theme-color-field"><input aria-label={Labels[key]} type="color" value={form.draft.colors[key]} onChange={event => draft({ colors: { ...form.draft.colors, [key]: event.target.value } })} /><span>{colorLabels[key]}<small>{form.draft.colors[key].toUpperCase()}</small></span></label>;
  const dateLabel = value => value && Number.isFinite(+new Date(value)) ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  if (loading) return <p className="p-6" role="status">Loading themes…</p>;
  if (loadFailed) return <div className="theme-studio theme-panel"><h1 className="text-2xl font-bold">Seasonal Themes</h1><p role="alert" className="theme-error my-4">{error}</p><div className="flex gap-3"><Button onClick={() => setReloadVersion(value => value + 1)}>Try again</Button><Button variant="secondary" onClick={() => go('/admin/cms/themes/new')}>New theme</Button></div></div>;
  return <main className="theme-studio">
    <header className="theme-studio-header"><div><div className="theme-studio-kicker">Storefront / Appearance</div><h1>Seasonal Themes</h1><p>Set the mood for your store. Choose a festival, add your touch and see it before it goes live.</p></div><Button variant="secondary" className="studio-button" disabled={busy} onClick={() => go('/admin/cms/themes/new')}><Plus size={13} />New theme</Button></header>
    <div className="theme-live-strip"><div className="theme-live-info"><span className="theme-live-icon"><CheckCircle2 size={17} /></span><div><strong>Live: {typeof active?.name === 'string' ? active.name : 'Store default'}.</strong><p>{active?.nextChangeAt ? `Next scheduled change: ${dateLabel(active.nextChangeAt)} IST` : 'This is the design customers currently see.'}</p></div></div>{typeof active?.id === 'string' && <button disabled={busy} onClick={() => go(`/admin/cms/themes/${active.id}`)}>Edit live theme →</button>}</div>
    {error && <div role="alert" id="theme-editor-error" className="theme-error">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    <div className="theme-actionbar"><div><div className={`theme-draft-state ${dirty ? 'is-dirty' : ''}`}><span />{busy ? 'Updating your theme…' : dirty ? 'You have unsaved changes' : form._id ? 'Draft saved and ready to edit' : 'New theme · not saved yet'}</div><p>Save draft keeps edits private. Apply to store makes them live now.</p></div><div><Button className="studio-button" variant="secondary" disabled={busy || !form.name.trim()} onClick={save}><Save size={12} />Save draft{dirty ? ' *' : ''}</Button><Button className="studio-button" disabled={busy || !form.name.trim()} onClick={() => act('apply')}>Apply to store<Check size={12} /></Button></div></div>
    <nav className="theme-editor-nav" aria-label="Theme editor sections"><button type="button" onClick={() => jump('theme-foundation')}><Palette size={12} />Theme</button><button type="button" onClick={() => jump('theme-artwork')}><Images size={12} />Artwork</button><button type="button" onClick={() => jump('theme-customisation', designDetails)}><SlidersHorizontal size={12} />Design</button><button type="button" onClick={() => jump('theme-schedule', scheduleDetails)}><CalendarDays size={12} />Schedule</button><button type="button" onClick={() => jump('theme-preview-panel')}><Eye size={12} />Preview</button><button type="button" onClick={() => jump('theme-library', libraryDetails)}><Layers size={12} />Saved themes</button></nav>
    <div className="theme-workspace"><fieldset disabled={busy} className="theme-editor-fields disabled:opacity-70">
      <section className="theme-panel" id="theme-foundation"><div className="theme-panel-title"><span className="theme-panel-icon"><Palette size={16} /></span><div><h2>1. Choose your theme</h2><p>Every festival comes with matching colours and artwork.</p></div></div>
        <div className="theme-presets" aria-label="Festival presets">{Object.entries(THEME_PRESETS).map(([key, preset]) => <button type="button" key={key} aria-label={`Use ${preset.name} theme`} aria-pressed={form.preset === key} className="theme-preset" onClick={() => selectFestival(key)}><span className="theme-preset-picture" style={{ background: preset.colors.background }} aria-hidden="true"><i style={{ background: preset.colors.primary }} /><span>{[0, 1, 2].map(value => <i key={value} style={{ background: preset.colors.surface, border: `1px solid ${preset.colors.border}` }} />)}</span></span><span className="theme-preset-name">{preset.name}{form.preset === key && <Check size={10} />}</span></button>)}</div>
        <div className="theme-stack"><label>Theme name<input aria-label="Theme name" className="theme-field" maxLength={100} value={form.name} onChange={event => edit({ name: event.target.value })} /><span className="theme-hint">Give this design a name you’ll recognise in your saved themes.</span></label><label>Storefront font<select aria-label="Storefront font" className="theme-field" value={form.draft.styles.font} onChange={event => draft({ styles: { ...form.draft.styles, font: event.target.value } })}>{Object.entries(THEME_FONTS).map(([key, font]) => <option key={key} value={key}>{font.label}</option>)}</select><span className="theme-hint">For a separate heading font, weight and spacing, open Design → Type &amp; layout.</span></label><label>Announcement<input aria-label="Announcement" className="theme-field" maxLength={200} value={form.draft.announcement} placeholder="e.g. Wishing you a joyful Diwali!" onChange={event => draft({ announcement: event.target.value })} /><span className="theme-hint">Appears at the very top of the store. Leave blank to hide it.</span></label></div>
      </section>
      <section className="theme-panel" id="theme-artwork"><div className="theme-panel-title"><span className="theme-panel-icon"><Images size={16} /></span><div><h2>2. Add your message and pictures</h2><p>Choose where your festival artwork appears.</p></div></div><p className="theme-hint mb-4">{form.preset === 'default' ? 'The default theme needs no special media. Pictures are optional; you can save and apply without uploading any.' : 'Festival pictures are included. Uploading, replacing or removing pictures is optional.'}</p>
        <div className="theme-artwork-grid">{['header', 'background', 'footer'].map(slot => <div key={slot} className="theme-artwork"><div className="theme-artwork-stage">{form.draft.assets[slot]?.url ? <img src={form.draft.assets[slot].url} alt={`${slot} decoration`} loading="lazy" /> : <ImagePlus size={22} />}</div><h3>{slot === 'header' ? 'Top of website' : slot === 'footer' ? 'Bottom of website' : 'Page background'}</h3><p>{slot === 'header' ? 'Above the main navigation' : slot === 'footer' ? 'Above the footer' : 'Behind your page content'}</p><label><Upload size={11} />{form.draft.assets[slot] ? 'Replace picture' : 'Upload picture'}<input aria-label={`Upload ${slot} image`} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" disabled={busy} onChange={event => upload(slot, event)} className="sr-only" /></label>{form.draft.assets[slot] && <button type="button" onClick={() => { const assets = { ...form.draft.assets }; delete assets[slot]; draft({ assets }); }}>Remove picture</button>}</div>)}</div><div className="theme-artwork-footer"><span>PNG, JPG, WebP or SVG · up to 5 MB</span><button type="button" onClick={() => draft({ assets: presetConfig(form.preset).assets })}>Restore preset artwork</button></div>
      </section>
      <details ref={designDetails} id="theme-customisation" onToggle={event => setMoreOpen(event.currentTarget.open)} className="theme-panel theme-disclosure"><summary><span className="theme-panel-icon"><SlidersHorizontal size={16} /></span><div><h2>Customise design</h2><p>Colours, typography, backgrounds and decorations</p></div><ChevronDown size={15} className="theme-chevron" /></summary><div className="theme-disclosure-content"><div className="theme-color-heading"><h3>Colour palette</h3><span className="theme-hint">Select a swatch to change it</span></div><div className="theme-color-grid">{['primary', 'background', 'surface', 'text', 'accent', 'footer'].map(colorControl)}</div><details className="theme-color-extra"><summary>Additional colours</summary><div className="theme-color-grid">{['primaryHover', 'muted', 'border', 'footerText'].map(colorControl)}</div></details>{contrastRatio(form.draft.colors.text, form.draft.colors.background) < 4.5 && <p className="theme-contrast-note">Text may be difficult to read. Choose a darker text colour or lighter background.</p>}
        <div className="theme-stack mt-5"><label>Festival decoration<select aria-label="Festival decoration" className="theme-field" value={form.draft.decoration} onChange={event => draft({ decoration: event.target.value })}>{['none', 'diyas', 'stars', 'confetti', 'garland', 'flowers', 'snowflakes', 'lanterns'].map(value => <option key={value} value={value}>{value === 'none' ? 'No decorative icons' : value.charAt(0).toUpperCase() + value.slice(1)}</option>)}</select><span className="theme-hint">Decorative icons are used where an uploaded picture is not replacing them.</span></label><label className="theme-toggle"><input type="checkbox" aria-label="Animate decorations" checked={form.draft.motion} onChange={event => draft({ motion: event.target.checked })} /><span><strong>Animate decorations</strong><small>Add gentle motion to the festival accents.</small></span></label></div>
        <Suspense fallback={<p className="theme-hint mt-4">Loading design options…</p>}>{moreOpen && <ThemeStyleControls config={form.draft} onChange={styles => draft({ styles })} />}</Suspense>
      </div></details>
      <details ref={scheduleDetails} id="theme-schedule" className="theme-panel theme-disclosure"><summary><span className="theme-panel-icon"><CalendarDays size={16} /></span><div><h2>Schedule for later</h2><p>Plan your festival’s start and finish in India time</p></div><ChevronDown size={15} className="theme-chevron" /></summary><div className="theme-disclosure-content theme-stack"><p className="theme-info">Choose your dates and save the schedule. Use “Resume schedules” to let saved schedules control the store. Applying a theme now pauses automatic schedules.</p><label className="theme-toggle"><input type="checkbox" aria-label="Schedule this campaign" checked={form.schedule.enabled} onChange={event => changeSchedule({ enabled: event.target.checked })} /><span><strong>Schedule this campaign</strong><small>The store will use the published version during these dates.</small></span></label>{form.schedule.enabled && <div className="theme-fields-grid"><label>Start (India time)<input type="datetime-local" className="theme-field" value={indiaInput(form.schedule.startAt)} onChange={event => changeSchedule({ startAt: indiaUTC(event.target.value) })} /></label><label>End (India time)<input type="datetime-local" className="theme-field" value={indiaInput(form.schedule.endAt)} onChange={event => changeSchedule({ endAt: indiaUTC(event.target.value) })} /></label></div>}<label>Priority (0–100)<NumberInput aria-label="Priority (0–100)" min="0" max="100" className="theme-field" value={form.schedule.priority} onChange={event => changeSchedule({ priority: Number(event.target.value) })} /><span className="theme-hint">Leave at 0 for a single campaign. Higher priority wins if festival dates overlap.</span></label><div className="flex flex-wrap gap-2"><Button className="studio-button" variant="secondary" onClick={() => act('publish')}>Save schedule</Button><Button className="studio-button" variant="ghost" onClick={() => reset(true)}>Resume schedules</Button></div></div></details>
    </fieldset>
    <section className="theme-preview-panel" id="theme-preview-panel"><div className="theme-preview-heading"><div><h2><Eye size={15} />3. Preview your website</h2><p>Your draft only. Customers see changes after you apply them.</p></div><button type="button" onClick={() => setExpanded(true)}><Maximize2 size={12} />Expand</button></div><div className="theme-device-toolbar"><div className="theme-device-toggle">{[['Desktop', '100%', Monitor], ['Tablet', '768px', Tablet], ['Mobile', '390px', Smartphone]].map(([label, size, Icon]) => <button type="button" key={label} aria-pressed={width === size} onClick={() => setWidth(size)}><Icon size={11} />{label}</button>)}</div><span>{previewWidth} px · fit to panel</span></div><div className="theme-browser-chrome" aria-hidden="true"><i /><i /><i /><span>VI Nexus / Store preview</span></div><div ref={previewBox} className="theme-preview-canvas" style={{ height: Math.round(800 * previewScale) }}><iframe ref={frame} title="Seasonal theme storefront preview" src="/theme-preview" loading="lazy" onLoad={sendPreview} style={{ width: previewWidth, maxWidth: 'none', height: 800, display: 'block', border: 0, transform: `scale(${previewScale})`, transformOrigin: 'top left' }} /></div><p className="theme-preview-footnote"><Info size={12} />{dirty ? 'You’re viewing unsaved edits. Save draft to keep them, or apply when you’re ready.' : 'Change a setting to see it here. Use Expand for a closer look at your store.'}</p></section>
    </div>
    <details ref={libraryDetails} id="theme-library" className="theme-panel theme-disclosure theme-library"><summary><span className="theme-panel-icon"><Layers size={16} /></span><div><h2>Saved themes and store settings</h2><p>Revisit a design, restore a version or return to the original store</p></div><span className="theme-library-count">{themes.length} saved</span><ChevronDown size={15} className="theme-chevron" /></summary><div className="theme-disclosure-content"><div className="theme-library-toolbar"><Search size={14} className="text-rose-300" /><input aria-label="Search saved themes" placeholder="Find a saved theme…" className="theme-field" value={librarySearch} onChange={event => setLibrarySearch(event.target.value)} /></div><div className="theme-library-grid">{!themes.length && <p className="theme-hint">Your saved themes will appear here.</p>}{themes.filter(theme => String(theme.name || '').toLowerCase().includes(librarySearch.toLowerCase())).map(theme => <article key={theme._id} aria-label={theme.name || 'Saved theme'} aria-current={theme._id === id ? 'true' : undefined} className="theme-library-card"><button disabled={busy} onClick={() => go(`/admin/cms/themes/${theme._id}`)}><span className="theme-library-swatch" style={{ background: theme.draft?.colors?.background || THEME_PRESETS[theme.preset]?.colors.background || '#f9f5f8' }}><i style={{ background: theme.draft?.colors?.primary || THEME_PRESETS[theme.preset]?.colors.primary || '#800020' }} /></span><span className="theme-library-copy"><strong>{typeof theme.name === 'string' ? theme.name : 'Saved theme'}</strong><span>{theme._id === active?.id ? 'Live on your store' : theme.archived ? 'Archived' : theme.published ? theme.publishedSchedule?.enabled ? 'Published · schedule saved' : 'Ready to use' : 'Draft'}</span></span></button>{!theme.published && !theme.publishedAt && theme._id !== active?.id && <button type="button" className="theme-library-delete" disabled={busy} aria-label="Delete draft" onClick={() => deleteDraft(theme)}><Trash2 size={11} />Delete draft</button>}</article>)}</div>{themes.length > 0 && !themes.some(theme => String(theme.name || '').toLowerCase().includes(librarySearch.toLowerCase())) && <p className="theme-hint">No saved themes match your search.</p>}<div className="theme-library-actions"><Button className="studio-button" variant="secondary" disabled={busy} onClick={() => reset(false)}>Restore default</Button>{form._id && <><Button className="studio-button" variant="secondary" disabled={busy} onClick={() => act('duplicate')}>Duplicate</Button><Button className="studio-button" variant="secondary" disabled={busy || !form.published || form.archived} onClick={() => act('activate')}>Activate now</Button><Button className="studio-button" variant="danger" disabled={busy || form.archived} onClick={() => act('archive')}>Archive</Button></>}</div>{form.history.some(item => item.config) && <label className="block mt-5">Restore an earlier published design to draft<select className="theme-field" defaultValue="" onChange={event => { if (event.target.value !== '') draft(normalizeThemeConfig(form.history[Number(event.target.value)].config, form.preset)); event.target.value = ''; }}><option value="">Choose version…</option>{form.history.map((item, index) => item.config && <option key={index} value={index}>{item.publishedAt && Number.isFinite(+new Date(item.publishedAt)) ? new Date(item.publishedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : `Earlier design ${index + 1}`}</option>)}</select></label>}</div></details>
    <Modal isOpen={expanded} onClose={() => setExpanded(false)} title="Expanded theme preview" description="A private preview of your current draft. Close this window to continue editing." size="full" className="theme-expanded"><iframe ref={expandedFrame} title="Expanded seasonal theme preview" src="/theme-preview" onLoad={sendPreview} /></Modal>
  </main>;
}
