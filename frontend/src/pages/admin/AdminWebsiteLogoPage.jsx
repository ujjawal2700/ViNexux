import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { getProductImageMimeType } from '../../../../shared/productImageTypes.js';
import adminService from '../../services/adminService';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import { FileDrop, PanelHeader } from '../../components/admin/EditorControls';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import ErrorState from '../../components/ui/ErrorState';
import Skeleton from '../../components/ui/Skeleton';
import useToast from '../../hooks/useToast';
import useWebsiteSettings from '../../hooks/useWebsiteSettings';

const MAX_BYTES = 5 * 1024 * 1024;
const CLEAR_WIDTH = 480;
const settingsFrom = response => response?.data?.settings || response?.settings || {};
const places = [
  { label: 'Computer header', frame: 'bg-white', image: 'h-[52px] w-[230px] object-left' },
  { label: 'Phone header', frame: 'bg-white', image: 'h-8 w-[140px] object-left' },
  { label: 'Dark mode', frame: 'bg-neutral-900', image: 'h-[52px] w-[230px] rounded-lg bg-white p-1' },
  { label: 'Sign-in and admin pages', frame: 'bg-white', image: 'h-12 w-[220px]' },
];

export default function AdminWebsiteLogoPage() {
  const toast = useToast();
  const { refreshSettings } = useWebsiteSettings();
  const [savedUrl, setSavedUrl] = useState('');
  const [choice, setChoice] = useState(null);
  const [state, setState] = useState({ loading: true, loadError: '', error: '', saving: false });
  const patch = useCallback(change => setState(current => ({ ...current, ...change })), []);

  const load = useCallback(async () => {
    patch({ loading: true, loadError: '' });
    try {
      setSavedUrl(settingsFrom(await adminService.getWebsiteSettingsAdmin()).logo?.url || '/logo.png');
      patch({ loading: false });
    } catch (error) { patch({ loading: false, loadError: error.response?.data?.message || 'Unable to load the website logo.' }); }
  }, [patch]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { if (choice) URL.revokeObjectURL(choice.url); }, [choice]);

  const choose = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!getProductImageMimeType(file.name, file.type)) return patch({ error: 'Choose a PNG, JPG, WebP or SVG image.' });
    if (file.size > MAX_BYTES) return patch({ error: 'Choose an image of 5 MB or less.' });
    const url = URL.createObjectURL(file), image = new Image();
    image.src = url;
    try { await image.decode(); }
    catch { URL.revokeObjectURL(url); return patch({ error: 'This image could not be opened. Try another file.' }); }
    patch({ error: '' });
    setChoice({ file, url, small: image.naturalWidth < CLEAR_WIDTH && image.naturalHeight < CLEAR_WIDTH });
  };

  const save = async () => {
    patch({ saving: true, error: '' });
    try {
      const saved = settingsFrom(await adminService.uploadWebsiteAssetAdmin('logo', choice.file));
      // Employees with write-only access receive a confirmation without the record.
      setSavedUrl(saved.logo?.url || (await refreshSettings())?.logo?.url || savedUrl);
      setChoice(null);
      if (saved.logo?.url) await refreshSettings();
      toast.success('Logo updated across the website.');
    } catch (error) { patch({ error: error.response?.data?.message || 'Unable to save the logo. Please try again.' }); }
    finally { patch({ saving: false }); }
  };

  if (state.loading) return <div className="space-y-6"><Skeleton className="h-16 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (state.loadError) return <ErrorState title="Unable to load the website logo" message={state.loadError} onRetry={load} />;

  const shown = choice?.url || savedUrl;
  return <div className="space-y-6">
    <AdminPageHeader title="Website Logo" subtitle="Upload a new logo and it replaces the current one everywhere." badge="CMS"
      action={<div className="flex flex-wrap items-center gap-2">
        {choice && <Button variant="outline" disabled={state.saving} onClick={() => { setChoice(null); patch({ error: '' }); }}>Discard</Button>}
        <Button disabled={!choice} isLoading={state.saving} leftIcon={<Save className="h-4 w-4" />} onClick={save}>Save logo</Button>
      </div>} />
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card className="space-y-5">
        <PanelHeader title={choice ? 'New logo' : 'Current logo'} description="Your logo fills the header in place of the symbol and shop name, so a wide logo that includes your name works best." />
        <div className="grid min-h-44 place-items-center rounded-xl border border-border bg-white p-6"><img src={shown} alt={choice ? 'New logo' : 'Current logo'} className="max-h-36 max-w-full object-contain" /></div>
        <FileDrop label="Upload logo" title="Choose or drop your logo" hint="PNG, JPG, WebP or SVG, up to 5 MB" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" disabled={state.saving} onChange={choose} />
        {choice && <p className="break-all text-sm" role="status"><strong>{choice.file.name}</strong> is ready. Select Save logo to publish it.</p>}
        {choice?.small && <p className="text-sm text-amber-700">This image is small and may look blurry. Use one at least {CLEAR_WIDTH} pixels wide if you can.</p>}
        {state.error && <p role="alert" className="text-sm font-medium text-rose-600">{state.error}</p>}
      </Card>
      <Card className="space-y-5">
        <PanelHeader title="How it will look" description="Open pages pick up a saved logo within about 15 seconds. New quotation and invoice PDFs use it too." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{places.map(place => <figure key={place.label} className="min-w-0">
          <div className={`flex h-24 items-center overflow-hidden rounded-xl border border-border px-4 ${place.frame}`}><img src={shown} alt={`${place.label} preview`} className={`max-w-full object-contain ${place.image}`} /></div>
          <figcaption className="mt-2 text-xs font-semibold text-muted-foreground">{place.label}</figcaption>
        </figure>)}</div>
      </Card>
    </div>
  </div>;
}
