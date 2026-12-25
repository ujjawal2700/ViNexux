import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarClock, Copy, Pencil, Plus, Power, Search, Store, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import SeasonThumbnail from '../../components/admin/SeasonThumbnail';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { themeService } from '../../services/themeService';
import { indiaLabel, themeStatus } from '../../utils/seasonSchedule';
import { THEME_PRESETS, normalizeThemeConfig, presetConfig } from '../../../../shared/seasonalThemes';
import '../../styles/season-studio.css';

const message = error => error.response?.data?.message || error.message || 'Something went wrong. Try again.';
export default function AdminSeasonalThemesPage() {
  const navigate = useNavigate(), toast = useToast(), confirm = useConfirm();
  const [data, setData] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [search, setSearch] = useState('');
  const working = useRef(false);
  const load = useCallback(async () => {
    const result = await themeService.list();
    setData({ themes: (Array.isArray(result?.themes) ? result.themes : []).filter(theme => typeof theme?._id === 'string'), active: result?.active || null });
  }, []);
  const start = useCallback(() => { setError(''); load().catch(problem => setError(message(problem))); }, [load]);
  useEffect(start, [start]);
  const run = async (question, work, done) => {
    if (working.current || (question && !await confirm(question))) return;
    working.current = true; setBusy(true); setError('');
    try { await work(); await load(); toast.success(done); }
    catch (problem) { setError(message(problem)); window.scrollTo?.({ top: 0 }); }
    finally { working.current = false; setBusy(false); }
  };
  const apply = theme => run({ title: 'Show this theme on your store?', message: `“${theme.name}” will be visible to every customer right away.`, confirmText: 'Apply to store' }, () => themeService.action(theme._id, 'apply', theme.revision || 0), `${theme.name} is now live.`);
  const duplicate = theme => run(null, () => themeService.action(theme._id, 'duplicate', theme.revision || 0), 'A copy was added to your themes.');
  const remove = theme => run({ title: 'Delete this theme?', message: `“${theme.name}” and its uploaded pictures will be permanently deleted.`, confirmText: 'Delete theme', variant: 'danger' }, () => themeService.remove(theme._id, theme.revision || 0), 'Theme deleted.');
  const turnOff = () => run({ title: 'Turn off the festival look?', message: 'Your store goes back to its normal design. Themes scheduled for later will still start on their date.', confirmText: 'Turn off' }, () => themeService.turnOff(), 'Your store is back to its normal look.');

  if (!data) return <div className="season-studio">{error ? <div className="season-panel"><h1>Seasonal Themes</h1><p role="alert" className="season-error">{error}</p><Button onClick={start}>Try again</Button></div> : <p role="status">Loading themes…</p>}</div>;
  const { themes, active } = data;
  const live = active?.id ? themes.find(theme => theme._id === active.id) : null;
  const name = typeof active?.name === 'string' ? active.name : 'Store default';
  const shown = themes.filter(theme => String(theme.name || '').toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="season-studio" aria-busy={busy}>
    <header className="season-header"><div><h1>Seasonal Themes</h1><p>Dress your whole store for a festival: colours, background, bottom line and gentle movement.</p></div><Button variant="secondary" onClick={() => navigate('/admin/cms/themes/new?preset=custom')}><Plus size={16} />Create your own</Button></header>
    {error && <p role="alert" className="season-error">{error}</p>}
    <section className="season-live" aria-label="On your store now">
      {active?.config ? <SeasonThumbnail config={normalizeThemeConfig(active.config)} /> : <span className="season-live-default" aria-hidden="true"><Store size={34} /></span>}
      <div className="season-live-copy"><span className="season-chip is-live">On your store now</span><h2>{active?.id ? name : 'Normal store look'}</h2>
        <p>{active?.id ? active.source === 'schedule' ? `Running on its schedule${live?.publishedSchedule?.endAt ? ` until ${indiaLabel(live.publishedSchedule.endAt)}` : ''}.` : 'You applied this theme. It stays until you turn it off or a scheduled theme starts.' : 'No festival theme is showing. Pick a design below to get started.'}</p>
        {active?.nextChangeAt && <p className="season-next"><CalendarClock size={16} />Next scheduled change: {indiaLabel(active.nextChangeAt)}</p>}
        {active?.id && <div className="season-actions"><Button size="sm" variant="secondary" disabled={busy} onClick={() => navigate(`/admin/cms/themes/${active.id}`)}><Pencil size={15} />Edit</Button><Button size="sm" variant="secondary" disabled={busy} onClick={turnOff}><Power size={15} />Turn off</Button></div>}
      </div>
    </section>
    <section aria-labelledby="season-designs"><h2 id="season-designs" className="season-title">Festival designs</h2><p className="season-subtitle">Pick one, make it yours, then apply it. Nothing changes on your store until you do.</p>
      <div className="season-grid">{Object.entries(THEME_PRESETS).filter(([key]) => key !== 'custom').map(([key, preset]) => <Link key={key} to={`/admin/cms/themes/new?preset=${key}`} className="season-card season-design" aria-label={`Use the ${preset.name} design`}><SeasonThumbnail config={presetConfig(key)} /><span className="season-card-copy"><strong>{preset.name}</strong><span>{preset.tagline}</span></span></Link>)}</div>
    </section>
    <section aria-labelledby="season-saved"><div className="season-saved-head"><h2 id="season-saved" className="season-title">Your themes</h2>{themes.length > 4 && <label className="season-search"><Search size={16} /><input type="search" aria-label="Search your themes" placeholder="Search your themes" value={search} onChange={event => setSearch(event.target.value)} /></label>}</div>
      {!themes.length && <p className="season-empty">Themes you save will appear here.</p>}
      {themes.length > 0 && !shown.length && <p className="season-empty">No theme matches “{search}”.</p>}
      <div className="season-grid">{shown.map(theme => { const status = themeStatus(theme, active), title = typeof theme.name === 'string' ? theme.name : 'Saved theme'; return <article key={theme._id} className="season-card" aria-label={title}>
        <Link to={`/admin/cms/themes/${theme._id}`} aria-label={`Edit ${title}`}><SeasonThumbnail config={normalizeThemeConfig(theme.draft, theme.preset)} /></Link>
        <div className="season-card-copy"><span className={`season-chip is-${status.key}`}>{status.label}</span><strong>{title}</strong>{status.detail && <span>{status.detail}</span>}</div>
        <div className="season-card-actions">{status.key !== 'live' && status.key !== 'old' && <Button size="sm" disabled={busy} onClick={() => apply(theme)}>Apply</Button>}<Button size="sm" variant="secondary" disabled={busy} onClick={() => navigate(`/admin/cms/themes/${theme._id}`)}>Edit</Button><Button size="sm" variant="ghost" iconOnly aria-label={`Duplicate ${title}`} title="Duplicate" disabled={busy} onClick={() => duplicate(theme)}><Copy size={16} /></Button>{status.key !== 'live' && <Button size="sm" variant="ghost" iconOnly aria-label={`Delete ${title}`} title="Delete" disabled={busy} onClick={() => remove(theme)}><Trash2 size={16} /></Button>}</div>
      </article>; })}</div>
    </section>
  </div>;
}
