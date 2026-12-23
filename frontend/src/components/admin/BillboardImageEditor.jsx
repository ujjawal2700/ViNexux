import { useEffect, useState } from 'react';
import { Field, FileDrop, PanelHeader, Segmented } from './EditorControls';
import BrandLogoCropDialog from './BrandLogoCropDialog';
import { encodeBillboardPixels } from '../../../../shared/billboardPixels.js';

export default function BillboardImageEditor({ graphic, onChange }) {
  const [source, setSource] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState(24);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);
  const select = event => {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setError('Choose a PNG, JPEG or WebP image under 8 MB.'); return;
    }
    setError(''); setSource(URL.createObjectURL(file));
  };
  const apply = async file => {
    setBusy(true); setError('');
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas'); canvas.height = detail; canvas.width = Math.round(detail * 2.5);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const artwork = encodeBillboardPixels(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (/^(ff)+$/.test(artwork.pixels)) throw new Error('Choose a crop containing visible artwork.');
      onChange(artwork); setSource('');
    } catch (err) { setError(err.message || 'Could not convert this image. Please try another file.'); }
    finally { bitmap?.close(); setBusy(false); }
  };
  return <div className="space-y-6">
    <PanelHeader title="Artwork" description="Turn a logo or picture into colored dots shown before your message. Simple shapes read best." action={graphic && <button type="button" aria-label="Remove pixel artwork" className="min-h-11 cursor-pointer rounded-lg border border-border px-4 text-sm font-semibold text-foreground transition-colors hover:border-rose-600 hover:text-rose-700" onClick={() => onChange(null)}>Remove artwork</button>} />
    <Field label="Detail" hint="Applies to the next picture you crop."><Segmented label="Artwork detail" name="artwork-detail" value={detail} onChange={setDetail} options={[{ value: 16, label: 'Bold' }, { value: 24, label: 'Balanced' }, { value: 32, label: 'Detailed' }]} /></Field>
    <FileDrop label="Upload billboard image" title={graphic ? 'Choose or drop a replacement' : 'Choose or drop a picture'} busy={busy && 'Converting into dots…'} hint="PNG, JPEG or WebP, up to 8 MB" accept="image/png,image/jpeg,image/webp" onChange={select} disabled={busy} />
    {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
    {source && <BrandLogoCropDialog source={source} onClose={() => setSource('')} onApply={apply} title="Crop billboard artwork" description="Move or resize the selection, then apply it to convert the crop into a compact dot-matrix image. Only the converted dots are saved." previewLabel="Artwork crop preview · 5:2 frame" sourceLabel="Original billboard image" sizeLabel="Artwork size" outputLabel="Cropped billboard artwork" />}
  </div>;
}
