import { useEffect, useState } from 'react';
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
  return <div className="space-y-3 rounded-xl border border-border p-4">
    <h2 className="text-lg font-bold">Pixel artwork</h2>
    <p className="text-base text-muted-foreground">Crop a logo, illustration or photo into circular dots. Conversion happens on this device. The original image is never uploaded to Cloudinary.</p>
    <label className="block text-base font-semibold">Artwork detail for the next crop<select aria-label="Artwork detail" value={detail} onChange={event => setDetail(Number(event.target.value))} className="ml-3 rounded-lg border bg-background p-2"><option value="16">Bold · 16 rows</option><option value="24">Balanced · 24 rows</option><option value="32">Detailed · 32 rows</option></select></label>
    <label className="block text-base font-semibold">Upload billboard image<input aria-label="Upload billboard image" type="file" accept="image/png,image/jpeg,image/webp" onChange={select} disabled={busy} className="mt-2 block max-w-full text-base" /></label>
    {graphic && <div className="flex flex-wrap items-center gap-4 text-base"><span>{graphic.width} × {graphic.height} dots · {graphic.palette.length} colors</span><button type="button" className="font-semibold text-primary underline" onClick={() => onChange(null)}>Remove pixel artwork</button></div>}
    {busy && <p role="status">Converting into dots…</p>}{error && <p role="alert" className="text-base text-rose-600">{error}</p>}
    {source && <BrandLogoCropDialog source={source} onClose={() => setSource('')} onApply={apply} title="Crop billboard artwork" description="Move or resize the selection, then apply it to convert the crop into a compact dot-matrix image. Only the converted dots are saved." previewLabel="Artwork crop preview · 5:2 frame" sourceLabel="Original billboard image" sizeLabel="Artwork size" outputLabel="Cropped billboard artwork" />}
  </div>;
}
