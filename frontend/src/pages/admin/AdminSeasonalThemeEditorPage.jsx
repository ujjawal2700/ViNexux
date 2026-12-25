import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Check, Clapperboard, ImagePlus, Maximize2, Monitor, Moon, Palette, PanelBottom, Save, Smartphone, Sparkles, Sticker, Sun, Tablet, Trash2, Undo2, Upload, Wallpaper } from 'lucide-react';
import { getProductImageMimeType } from '../../../../shared/productImageTypes.js';
import { THEME_COLORS, THEME_EFFECTS, THEME_FONTS, THEME_ITEM_LIMIT, THEME_PRESETS, THEME_RANGES, applyThemePreset, isCurrentTheme, normalizeThemeConfig, presetConfig, themeArtwork } from '../../../../shared/seasonalThemes';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import NumberInput from '../../components/ui/NumberInput';
import SeasonDecorationsPanel from '../../components/admin/SeasonDecorationsPanel';
import SeasonMomentPanel from '../../components/admin/SeasonMomentPanel';
import { Choice, Slider, Toggle } from '../../components/admin/SeasonFields';
import SeasonThumbnail from '../../components/admin/SeasonThumbnail';
import useAuth from '../../hooks/useAuth';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { themeService } from '../../services/themeService';
import { readLottieFile } from '../../utils/lottieFile';
import { clearSessionDraft, readSessionDraft, saveSessionDraft } from '../../utils/sessionDraft';
import { indiaInput, indiaLabel, indiaUTC, themeStatus } from '../../utils/seasonSchedule';
import '../../styles/season-studio.css';

const NO_SCHEDULE = { enabled: false, startAt: null, endAt: null, priority: 0 };
const blank = key => ({ name: key === 'custom' ? 'My theme' : `${THEME_PRESETS[key].name} theme`, draft: presetConfig(key), schedule: NO_SCHEDULE, revision: 0, history: [] });
const clean = theme => {
  if (!theme || typeof theme !== 'object') throw new Error('This theme could not be loaded. Try again.');
  const date = value => value && Number.isFinite(+new Date(value)) ? new Date(value).toISOString() : null, schedule = theme.schedule || {};
  return { ...theme, name: typeof theme.name === 'string' ? theme.name : 'My theme', draft: normalizeThemeConfig(theme.draft, theme.preset), revision: Number.isInteger(theme.revision) ? theme.revision : 0,
    schedule: { enabled: schedule.enabled === true, startAt: date(schedule.startAt), endAt: date(schedule.endAt), priority: Number.isFinite(schedule.priority) ? Math.max(0, Math.min(100, Math.round(schedule.priority))) : 0 },
    history: Array.isArray(theme.history) ? theme.history.filter(entry => isCurrentTheme(entry?.config)) : [] };
};
const TABS = [['design', 'Design', Palette], ['background', 'Background', Wallpaper], ['bottom', 'Bottom line', PanelBottom], ['items', 'Decorations', Sticker], ['moment', 'Big moment', Clapperboard], ['effects', 'Movement', Sparkles], ['schedule', 'Schedule', CalendarDays]];
const DEVICES = [['Desktop', 1280, Monitor], ['Tablet', 768, Tablet], ['Mobile', 390, Smartphone]];
const PICTURES = {
  background: { slot: 'background', show: 'showBackground', label: 'background', title: 'Page background', hint: 'Sits softly behind your products on every page.', tip: 'A small pattern works best as a tile. A photo works best at full width.' },
  bottom: { slot: 'footer', show: 'showBottom', label: 'bottom line', title: 'Bottom line', hint: 'The festive strip that stands on top of your footer.', tip: 'Use a wide PNG with a transparent sky, for example 1440 × 220 px.' },
};
const newId = () => crypto.randomUUID?.().slice(0, 8) || Math.random().toString(36).slice(2, 10);
const fileName = file => file.name.replace(/\.[^.]+$/, '').slice(0, 60);
const isAnimation = file => /\.(json|lottie)$/i.test(file.name);

export default function AdminSeasonalThemeEditorPage() {
  const { id } = useParams(), [query] = useSearchParams(), navigate = useNavigate();
  const preset = Object.hasOwn(THEME_PRESETS, query.get('preset') || '') ? query.get('preset') : 'custom';
  const { adminUser } = useAuth(), toast = useToast(), confirm = useConfirm();
  const recoveryKey = `vinexus-season-draft:${adminUser?._id}:${id || `new-${preset}`}`;
  const [form, setForm] = useState(null), [active, setActive] = useState(null), [dirty, setDirty] = useState(false), [upgraded, setUpgraded] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(''), [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('design'), [device, setDevice] = useState(1280), [dark, setDark] = useState(false), [expanded, setExpanded] = useState(false), [space, setSpace] = useState(600);
  const working = useRef(false), openId = useRef(undefined), canvas = useRef(null), frame = useRef(null), largeFrame = useRef(null);
  const [selected, setSelected] = useState(null), [undoable, setUndoable] = useState(0), past = useRef([]), lastEdit = useRef({ key: '', at: 0 }), handlers = useRef({});
  const report = problem => { setError(problem.response?.data?.message || problem.message || 'Something went wrong. Try again.'); requestAnimationFrame(() => document.getElementById('season-error')?.scrollIntoView({ block: 'center' })); };

  useEffect(() => {
    // The first save gives a new theme its address; it is already on screen.
    if (id && openId.current === id) return undefined;
    let current = true; setForm(null); setError('');
    Promise.all([themeService.list(), id ? themeService.get(id) : { theme: blank(preset) }]).then(([list, detail]) => {
      if (!current) return;
      const saved = clean(detail.theme), old = Boolean(id) && !isCurrentTheme(detail.theme.draft), recovered = readSessionDraft(recoveryKey);
      const restore = recovered && recovered._id === saved._id;
      setActive(list?.active || null); setUpgraded(old); setDirty(old || Boolean(restore));
      setForm(restore ? clean({ ...saved, name: recovered.name, draft: recovered.draft, schedule: recovered.schedule, revision: recovered.revision }) : saved);
      openId.current = id;
    }).catch(problem => { if (current) setError(problem.response?.data?.message || problem.message || 'This theme could not be loaded.'); });
    return () => { current = false; };
  }, [id, preset, recoveryKey, attempt]);
  useEffect(() => { if (form && (form._id || undefined) === id) { if (dirty) saveSessionDraft(recoveryKey, form); else clearSessionDraft(recoveryKey); } }, [form, dirty, id, recoveryKey]);

  const design = form?.draft, focus = useRef(null), scale = Math.min(1, space / device), decorating = tab === 'items';
  const send = useCallback(() => { for (const target of [frame.current, largeFrame.current]) target?.contentWindow?.postMessage({ type: 'vinexus-theme-preview', config: design, dark, focus: focus.current, editor: decorating ? { on: true, selected, scale: target === frame.current ? scale : 1 } : null }, window.location.origin); focus.current = null; }, [design, dark, decorating, selected, scale]);
  useEffect(() => { const timer = setTimeout(send, decorating ? 0 : 120); return () => clearTimeout(timer); }, [send, decorating]);
  useEffect(() => {
    const ready = event => {
      if (event.origin !== window.location.origin || ![frame.current?.contentWindow, largeFrame.current?.contentWindow].includes(event.source)) return;
      if (event.data?.type === 'vinexus-theme-preview-ready') send();
      if (event.data?.type === 'vinexus-theme-edit') handlers.current.fromPreview?.(event.data);
    };
    window.addEventListener('message', ready); return () => window.removeEventListener('message', ready);
  }, [send]);
  const loaded = Boolean(form);
  useEffect(() => {
    if (!canvas.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setSpace(Math.max(1, entry.contentRect.width))); observer.observe(canvas.current); return () => observer.disconnect();
  }, [loaded]);

  const edit = changes => { setForm(current => ({ ...current, ...changes })); setDirty(true); };
  const change = changes => { setForm(current => ({ ...current, draft: { ...current.draft, ...changes } })); setDirty(true); };
  const style = changes => { setForm(current => ({ ...current, draft: { ...current.draft, design: { ...current.draft.design, ...changes } } })); setDirty(true); };
  const schedule = changes => { setForm(current => ({ ...current, schedule: { ...current.schedule, ...changes } })); setDirty(true); };
  const openTab = key => { setTab(key); setSelected(null); if (key === 'bottom') focus.current = 'bottom'; else if (tab === 'bottom') focus.current = 'top'; };
  const choosePreset = key => { const automatic = Object.keys(THEME_PRESETS).some(name => blank(name).name === form.name); edit({ draft: applyThemePreset(form.draft, key), ...(automatic ? { name: blank(key).name } : {}) }); };

  // Decorations. Every change can be undone; quick repeats count as one step.
  const setItems = (update, key = '') => {
    if (working.current) { send(); return; }
    const now = Date.now(), repeat = key && lastEdit.current.key === key && now - lastEdit.current.at < 900;
    if (!repeat) { past.current = [...past.current, form.draft.items].slice(-40); setUndoable(past.current.length); }
    lastEdit.current = { key, at: now };
    setForm(current => ({ ...current, draft: { ...current.draft, items: update(current.draft.items) } })); setDirty(true);
  };
  const undo = () => { const items = past.current.pop(); setUndoable(past.current.length); lastEdit.current = { key: '', at: 0 }; if (items && !working.current) change({ items }); };
  const updateItem = (itemId, changes, key) => setItems(items => items.map(item => item.id === itemId ? { ...item, ...(typeof changes === 'function' ? changes(item) : changes) } : item), key);
  const removeItem = itemId => { setItems(items => items.filter(item => item.id !== itemId)); setSelected(current => current === itemId ? null : current); };
  const makeItem = (content, place) => ({ id: newId(), name: '', area: 'page', pages: 'home', motion: 'float', phone: null, showOnPhone: true, ...content, desktop: { size: content.kind === 'emoji' ? 72 : content.kind === 'sticker' ? 120 : 200, rotate: 0, ...place } });
  const full = () => { if (form.draft.items.length < THEME_ITEM_LIMIT) return false; setError(`A theme can hold ${THEME_ITEM_LIMIT} decorations. Remove one to add another.`); return true; };
  // The preview knows its own layout, so it works out where a point belongs.
  const drop = (item, clientX, clientY) => {
    if (full()) return;
    const target = largeFrame.current || frame.current, box = target.getBoundingClientRect(), ratio = target.offsetWidth / box.width;
    const point = clientX === undefined ? {} : { x: (clientX - box.left) * ratio, y: (clientY - box.top) * ratio };
    target.contentWindow.postMessage({ type: 'vinexus-theme-drop', item, ...point }, window.location.origin);
  };
  const isOverPreview = (x, y) => { const box = canvas.current.getBoundingClientRect(); return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom; };
  const uploadContent = async (file, themeId) => {
    if (isAnimation(file)) { const animation = await readLottieFile(file); const { animation: { id: value } } = await themeService.uploadAnimation(animation); return { kind: 'lottie', value }; }
    if (!getProductImageMimeType(file.name, file.type) || file.size > 5 * 1024 * 1024) throw new Error('Choose a PNG, JPG, WebP or SVG picture up to 5 MB, or a Lottie animation (.json or .lottie) up to 2 MB.');
    const result = await themeService.upload(themeId, 'item', file);
    if (!result?.asset?.url) throw new Error('The picture was not uploaded. Try again.');
    return { kind: 'image', asset: result.asset };
  };
  const uploadItems = (files, place = { spot: 'hero', x: 50, y: 50 }) => {
    if (!files.length || full()) return undefined;
    return run('Uploading…', async () => {
      const saved = form._id ? form : await persist(), added = [];
      for (const [index, file] of files.slice(0, THEME_ITEM_LIMIT - form.draft.items.length).entries()) added.push(makeItem({ ...await uploadContent(file, saved._id), name: fileName(file) }, { ...place, x: Math.min(95, place.x + index * 6) }));
      past.current = [...past.current, form.draft.items].slice(-40); setUndoable(past.current.length);
      await persist({ ...form, ...(form._id ? {} : saved), draft: { ...form.draft, items: [...form.draft.items, ...added] } });
      setSelected(added.at(-1).id); toast.success(added.length === 1 ? 'Added. Drag it wherever you like.' : `${added.length} decorations added.`);
    });
  };
  const uploadMoment = file => run('Uploading…', async () => {
    const saved = form._id ? form : await persist(), source = await uploadContent(file, saved._id);
    await persist({ ...saved, draft: { ...saved.draft, moment: { ...saved.draft.moment, source } } }); setTimeout(play, 500);
  });
  const play = () => { send(); for (const target of [frame.current, largeFrame.current]) target?.contentWindow?.postMessage({ type: 'vinexus-theme-play' }, window.location.origin); };
  const setMoment = changes => { change({ moment: { ...form.draft.moment, ...changes } }); };
  useEffect(() => { handlers.current.fromPreview = message => {
    if (message.action === 'select') setSelected(message.id);
    else if (message.action === 'undo') undo();
    else if (message.action === 'remove') removeItem(message.id);
    else if (message.action === 'place') updateItem(message.id, message.phone ? { phone: message.place } : { desktop: message.place }, message.nudge ? `nudge:${message.id}` : '');
    else if (message.action === 'files') uploadItems(message.files, message.place);
    else if (message.action === 'add' && !working.current) { const item = makeItem(message.item, message.place); setItems(items => [...items, item]); setSelected(item.id); }
  }; });
  const scene = design?.moment.scene, sceneShown = useRef(null);
  useEffect(() => {
    // Choosing a different moment plays it straight away in the preview.
    const changed = tab === 'moment' && sceneShown.current && sceneShown.current !== scene; sceneShown.current = scene;
    if (!changed || scene === 'none') return undefined;
    const timer = setTimeout(() => handlers.current.play?.(), 350); return () => clearTimeout(timer);
  }, [scene, tab]);
  useEffect(() => { handlers.current.play = play; });

  const persist = async (candidate = form) => {
    if (!candidate.name.trim()) throw new Error('Give this theme a name before saving.');
    const { enabled, startAt, endAt } = candidate.schedule;
    if (enabled && (!startAt || !endAt)) throw new Error('Choose both a start and an end for the schedule.');
    if (enabled && +new Date(endAt) <= +new Date(startAt)) throw new Error('The schedule must end after it starts.');
    const payload = { name: candidate.name.trim(), draft: candidate.draft, schedule: candidate.schedule, revision: candidate.revision };
    const result = candidate._id ? await themeService.save(candidate._id, payload) : await themeService.create(payload);
    if (!result?.theme?._id) throw new Error('The theme was not saved. Your edits are still here; try again.');
    return accept(result.theme);
  };
  const accept = theme => {
    const saved = clean(theme);
    clearSessionDraft(recoveryKey); setForm(saved); setDirty(false); setUpgraded(false);
    if (id !== saved._id) { openId.current = saved._id; navigate(`/admin/cms/themes/${saved._id}`, { replace: true }); }
    return saved;
  };
  const run = async (label, work) => {
    if (working.current) return;
    working.current = true; setBusy(label); setError('');
    try { await work(); } catch (problem) { report(problem); } finally { working.current = false; setBusy(''); }
  };
  const save = () => run('Saving…', async () => { await persist(); toast.success('Draft saved. Customers will not see it until you apply it.'); });
  const publish = async action => {
    if (working.current) return;
    if (action === 'apply' && !await confirm({ title: live ? 'Update your store?' : 'Show this theme on your store?', message: live ? 'Your changes will be visible to every customer right away.' : `“${form.name.trim()}” will be visible to every customer right away.`, confirmText: live ? 'Update store' : 'Apply to store' })) return;
    await run(action === 'apply' ? 'Applying…' : 'Saving schedule…', async () => {
      const saved = dirty || !form._id ? await persist() : form;
      const result = await themeService.action(saved._id, action, saved.revision);
      accept(result.theme); setActive(result.active || null);
      toast.success(action === 'apply' ? 'Your store is wearing this theme now.' : saved.schedule.enabled ? 'Schedule saved. The theme starts and ends by itself.' : 'Schedule switched off for this theme.');
    });
  };
  const upload = (kind, event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    const { slot, show, title } = PICTURES[kind];
    if (!getProductImageMimeType(file.name, file.type) || file.size > 5 * 1024 * 1024) { setError('Choose a PNG, JPG, WebP or SVG picture up to 5 MB.'); return; }
    run('Uploading picture…', async () => {
      const current = form._id ? form : await persist();
      const result = await themeService.upload(current._id, slot, file);
      if (!result?.asset?.url) throw new Error('The picture was not uploaded. Try again.');
      await persist({ ...current, draft: { ...current.draft, [show]: true, assets: { ...current.draft.assets, [slot]: result.asset } } });
      toast.success(`${title} picture added to your draft.`);
    });
  };
  const back = async () => { if (!dirty || await confirm({ title: 'Leave without saving?', message: 'Your latest changes to this theme will be lost.', confirmText: 'Leave', variant: 'danger' })) { clearSessionDraft(recoveryKey); navigate('/admin/cms/themes'); } };

  if (!form) return <div className="season-studio">{error ? <div className="season-panel"><h1>Seasonal Themes</h1><p role="alert" className="season-error">{error}</p><div className="season-actions"><Button onClick={() => setAttempt(value => value + 1)}>Try again</Button><Button variant="secondary" onClick={() => navigate('/admin/cms/themes')}>All themes</Button></div></div> : <p role="status">Loading theme…</p>}</div>;
  const live = Boolean(form._id) && active?.id === form._id, status = form._id ? themeStatus(form, active) : { key: 'draft', label: 'New' };
  const art = themeArtwork({ ...form.draft, showBackground: true, showBottom: true });
  const picture = kind => { const { slot, show, label, title, hint, tip } = PICTURES[kind], uploaded = form.draft.assets[slot], source = art[kind], on = form.draft[show], isBackground = kind === 'background'; return <>
    <h2>{title}</h2><p className="season-help">{hint}</p>
    <Toggle label={`Show the ${label}`} checked={on} onChange={value => change({ [show]: value })} />
    <div className={`season-picture is-${kind}`}>{source ? <img src={source} alt={`Current ${label}`} /> : <span><ImagePlus size={24} />No picture yet</span>}</div>
    <p className="season-source">{uploaded ? 'Using your own picture' : source ? `Using the ${THEME_PRESETS[form.draft.preset].name} artwork` : 'Upload a picture to fill this space'}</p>
    <div className="season-actions"><label className="season-upload"><Upload size={16} />{uploaded ? 'Replace picture' : 'Upload your picture'}<input type="file" className="sr-only" aria-label={`Upload ${label} picture`} accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={event => upload(kind, event)} /></label>{uploaded && <Button size="sm" variant="ghost" onClick={() => { const assets = { ...form.draft.assets }; delete assets[slot]; change({ assets }); }}><Trash2 size={15} />Remove my picture</Button>}</div>
    <p className="season-help">PNG, JPG, WebP or SVG up to 5 MB. {tip}</p>
    {on && source && (isBackground ? <><Choice label="How it fills the page" value={form.draft.design.backgroundFit} options={[['tile', 'Repeating tile'], ['wide', 'Full width']]} onChange={backgroundFit => style({ backgroundFit })} /><Slider label="Strength" range={THEME_RANGES.backgroundStrength} name="backgroundStrength" unit="%" value={form.draft.design.backgroundStrength} onChange={style} />{form.draft.design.backgroundFit === 'tile' && <Slider label="Tile size" range={THEME_RANGES.backgroundSize} name="backgroundSize" unit=" px" value={form.draft.design.backgroundSize} onChange={style} />}</>
      : <><Choice label="How it fills the line" value={form.draft.design.bottomFit} options={[['repeat', 'Repeat across'], ['full', 'One wide picture']]} onChange={bottomFit => style({ bottomFit })} /><Slider label={form.draft.design.bottomFit === 'full' ? 'Maximum height' : 'Height'} range={THEME_RANGES.bottomHeight} name="bottomHeight" unit=" px" value={form.draft.design.bottomHeight} onChange={style} /></>)}
  </>; };
  return <div className="season-studio">
    <div className="season-bar">
      <button type="button" className="season-back" onClick={back} aria-label="Back to all themes"><ArrowLeft size={20} /></button>
      <div className="season-name"><input aria-label="Theme name" maxLength={100} value={form.name} onChange={event => edit({ name: event.target.value })} /><p><span className={`season-chip is-${status.key}`}>{status.label}</span><span role="status">{busy || (dirty ? 'Unsaved changes' : form._id ? 'All changes saved' : 'Not saved yet')}</span></p></div>
      <div className="season-bar-actions"><Button variant="secondary" disabled={Boolean(busy) || (!dirty && Boolean(form._id))} onClick={save}><Save size={16} />Save draft</Button><Button disabled={Boolean(busy)} onClick={() => publish('apply')}><Check size={16} />{live ? 'Update store' : 'Apply to store'}</Button></div>
    </div>
    {error && <div role="alert" id="season-error" className="season-error"><span>{error}</span><button type="button" onClick={() => setError('')}>Dismiss</button></div>}
    {upgraded && <p className="season-note">This theme was made with the old designs, which have been removed. It now starts from the new look and keeps your own pictures. Check it, then apply it.</p>}
    <div className="season-workspace">
      <div className="season-controls">
        <div className="season-tabs" role="tablist" aria-label="Theme settings">{TABS.map(([key, label, Icon]) => <button type="button" role="tab" key={key} id={`season-tab-${key}`} aria-selected={tab === key} aria-controls="season-tabpanel" onClick={() => openTab(key)}><Icon size={18} />{label}</button>)}</div>
        <fieldset disabled={Boolean(busy)} className="season-panel" role="tabpanel" id="season-tabpanel" aria-labelledby={`season-tab-${tab}`}>
          {tab === 'design' && <>
            <h2>Festival</h2><div className="season-presets">{Object.entries(THEME_PRESETS).map(([key, item]) => <button type="button" key={key} aria-pressed={form.draft.preset === key} aria-label={`Use ${item.name}`} onClick={() => choosePreset(key)}><SeasonThumbnail config={presetConfig(key)} /><span>{item.name}</span></button>)}</div>
            <div className="season-heading"><h2>Colours</h2>{Object.entries(form.draft.colors).some(([key, value]) => value !== THEME_PRESETS[form.draft.preset].colors[key]) && <button type="button" className="season-link" onClick={() => change({ colors: { ...THEME_PRESETS[form.draft.preset].colors } })}>Reset colours</button>}</div>
            <div className="season-colors">{Object.entries(THEME_COLORS).map(([key, item]) => <label key={key}><input type="color" aria-label={item.label} value={form.draft.colors[key]} onChange={event => change({ colors: { ...form.draft.colors, [key]: event.target.value } })} /><span><strong>{item.label}</strong><small>{item.hint}</small></span></label>)}</div>
            <p className="season-help">Shades are adjusted automatically so text stays readable in light and dark mode.</p>
            <Choice label="Category bar" value={form.draft.design.navigation} options={[['full', 'Full colour'], ['soft', 'Soft tint']]} onChange={navigation => style({ navigation })} />
            <Choice label="Product card corners" value={form.draft.design.corners} options={[['store', 'Store'], ['square', 'Square'], ['soft', 'Soft'], ['round', 'Round']]} onChange={corners => style({ corners })} />
            <div className="season-fields">{[['headingFont', 'Heading font'], ['font', 'Text font']].map(([key, label]) => <label key={key}>{label}<select aria-label={label} value={form.draft.design[key]} onChange={event => style({ [key]: event.target.value })}>{Object.entries(THEME_FONTS).map(([font, item]) => <option key={font} value={font}>{item.label}</option>)}</select></label>)}</div>
          </>}
          {(tab === 'background' || tab === 'bottom') && picture(tab)}
          {tab === 'items' && <SeasonDecorationsPanel items={form.draft.items} selected={selected} phone={device < 768} highlight={form.draft.preset} onSelect={setSelected} onAdd={drop} isOverPreview={isOverPreview} onUpload={uploadItems} onChange={updateItem} onRemove={removeItem}
            onDuplicate={item => { if (full()) return; const copy = { ...structuredClone(item), id: newId() }; for (const place of [copy.desktop, copy.phone]) if (place) place.x = Math.min(98, place.x + 5); setItems(items => [...items, copy]); setSelected(copy.id); }}
            onForward={itemId => setItems(items => [...items.filter(item => item.id !== itemId), items.find(item => item.id === itemId)])} />}
          {tab === 'moment' && <SeasonMomentPanel moment={form.draft.moment} onChange={setMoment} onUpload={uploadMoment} onPlay={play} />}
          {tab === 'effects' && <>
            <h2>Movement</h2><p className="season-help">A light festive touch over the page. It never blocks taps, and it stays off for customers who prefer less motion.</p>
            <div className="season-effects">{Object.entries(THEME_EFFECTS).map(([key, label]) => <button type="button" key={key} aria-pressed={form.draft.design.effect === key} onClick={() => style({ effect: key })}>{label}</button>)}</div>
            {form.draft.design.effect !== 'none' && <Choice label="Amount" value={form.draft.design.effectAmount} options={[['light', 'A little'], ['normal', 'Normal'], ['rich', 'A lot']]} onChange={effectAmount => style({ effectAmount })} />}
            <p className="season-help">While a theme is live, this replaces the store’s usual snowfall.</p>
          </>}
          {tab === 'schedule' && <>
            <h2>Schedule</h2><p className="season-help">The theme starts and ends by itself at these India times. Your normal store look returns afterwards.</p>
            <Toggle label="Run on a schedule" checked={form.schedule.enabled} onChange={enabled => schedule({ enabled })} />
            {form.schedule.enabled && <div className="season-fields">{[['startAt', 'Starts'], ['endAt', 'Ends']].map(([key, label]) => <label key={key}>{label}<input type="datetime-local" aria-label={`${label} (India time)`} value={indiaInput(form.schedule[key])} onChange={event => schedule({ [key]: indiaUTC(event.target.value) })} /></label>)}<label>Priority<NumberInput aria-label="Priority" min="0" max="100" value={form.schedule.priority} onChange={event => schedule({ priority: Math.max(0, Math.min(100, Math.round(Number(event.target.value) || 0))) })} /><small>If two themes overlap, the higher number wins.</small></label></div>}
            <Button variant="secondary" onClick={() => publish('publish')}><CalendarDays size={16} />Save schedule</Button>
            {form.publishedSchedule?.enabled && <p className="season-source">Saved: {indiaLabel(form.publishedSchedule.startAt)} to {indiaLabel(form.publishedSchedule.endAt)}</p>}
            {form.history.length > 0 && <div className="season-fields"><label>Bring back an earlier version<select aria-label="Bring back an earlier version" value="" onChange={event => { const entry = form.history[Number(event.target.value)]; if (entry) change(normalizeThemeConfig(entry.config)); }}><option value="">Choose a version</option>{form.history.map((entry, index) => <option key={index} value={index}>{indiaLabel(entry.publishedAt) || `Version ${index + 1}`}</option>)}</select><small>It opens as a draft, so you can check it first.</small></label></div>}
          </>}
        </fieldset>
      </div>
      <section className="season-preview" aria-label="Store preview">
        <div className="season-preview-bar"><div role="group" aria-label="Preview size">{DEVICES.map(([label, size, Icon]) => <button type="button" key={label} aria-label={label} title={label} aria-pressed={device === size} onClick={() => setDevice(size)}><Icon size={18} /></button>)}</div>
          <div role="group" aria-label="Preview appearance"><button type="button" aria-label="Light mode" title="Light mode" aria-pressed={!dark} onClick={() => setDark(false)}><Sun size={18} /></button><button type="button" aria-label="Dark mode" title="Dark mode" aria-pressed={dark} onClick={() => setDark(true)}><Moon size={18} /></button></div>
          {decorating ? <button type="button" disabled={!undoable || Boolean(busy)} onClick={undo}><Undo2 size={16} />Undo</button> : null}<span>{decorating ? 'Drag things where you want them' : 'Private preview'}</span><button type="button" onClick={() => setExpanded(true)}><Maximize2 size={16} />Expand</button></div>
        <div className="season-canvas" ref={canvas}><iframe ref={frame} title="Theme preview" src="/theme-preview" onLoad={send} style={{ width: device, height: `calc(var(--canvas) / ${scale})`, transform: `scale(${scale})`, left: Math.max(0, (space - device * scale) / 2) }} /></div>
      </section>
    </div>
    <Modal isOpen={expanded} onClose={() => setExpanded(false)} title="Theme preview" size="full"><iframe ref={largeFrame} title="Large theme preview" src="/theme-preview" onLoad={send} className="season-large-frame" /></Modal>
  </div>;
}
