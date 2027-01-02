import { useEffect, useRef, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import StorefrontLogoPreview from './StorefrontLogoPreview';

const initialCrop = { x: 0, y: 0, width: 100, height: 100 };
// 100% fits the whole selection inside the frame; above that it zooms in.
const MIN_SIZE = .3, MAX_SIZE = 3;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const drawLogo = (canvas, image, crop, size) => {
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, 600, 240);
  const sx = image.naturalWidth * crop.x / 100, sy = image.naturalHeight * crop.y / 100, sw = image.naturalWidth * crop.width / 100, sh = image.naturalHeight * crop.height / 100;
  const scale = Math.min(576 / sw, 216 / sh) * size, width = sw * scale, height = sh * scale;
  context.drawImage(image, sx, sy, sw, sh, (600 - width) / 2, (240 - height) / 2, width, height);
  return width > 600.5 || height > 240.5;
};
export default function BrandLogoCropDialog({ source, brandName, onClose, onApply }) {
  const [image, setImage] = useState(null), [crop, setCrop] = useState(initialCrop), [size, setSize] = useState(.9);
  const [result, setResult] = useState(''), [cutOff, setCutOff] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const preview = useRef(null), output = useRef(null), drag = useRef(null);
  useEffect(() => {
    if (!image || !output.current) return;
    setCutOff(drawLogo(output.current, image, crop, size));
    setResult(output.current.toDataURL('image/png'));
  }, [image, crop, size]);
  useEffect(() => {
    let active = true;
    const img = new window.Image(); img.crossOrigin = 'anonymous';
    img.onload = () => { if (active) setImage(img); };
    img.onerror = () => { if (active) setError('Could not load this logo for cropping. Select an image from your computer and try again.'); };
    img.src = source;
    return () => { active = false; };
  }, [source]);
  const changeCrop = (key, value) => setCrop(current => ({ ...current, [key]: clamp(Number(value), key === 'width' || key === 'height' ? 1 : 0, key === 'x' ? 100 - current.width : key === 'y' ? 100 - current.height : key === 'width' ? 100 - current.x : 100 - current.y) }));
  const start = (event, mode) => {
    event.preventDefault(); event.stopPropagation();
    drag.current = { mode, crop, x: event.clientX, y: event.clientY, bounds: preview.current.getBoundingClientRect() };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = event => {
    if (!drag.current) return;
    event.stopPropagation();
    const previous = drag.current, dx = (event.clientX - previous.x) / previous.bounds.width * 100, dy = (event.clientY - previous.y) / previous.bounds.height * 100;
    setCrop(previous.mode === 'move' ? { ...previous.crop, x: clamp(previous.crop.x + dx, 0, 100 - previous.crop.width), y: clamp(previous.crop.y + dy, 0, 100 - previous.crop.height) } : { ...previous.crop, width: clamp(previous.crop.width + dx, 1, 100 - previous.crop.x), height: clamp(previous.crop.height + dy, 1, 100 - previous.crop.y) });
  };
  const exportLogo = async () => {
    if (!image || busy) return;
    setBusy(true); setError('');
    try {
      const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 240;
      drawLogo(canvas, image, crop, size);
      const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not export logo.')), 'image/png'));
      await onApply(new File([blob], 'brand-logo.png', { type: 'image/png' }));
    } catch { setError('Could not export this image. Upload a local image and try again.'); }
    finally { setBusy(false); }
  };
  return <Modal isOpen title="Crop & resize brand logo" size="xl" onClose={busy ? undefined : onClose} closeOnOutsideClick={!busy} description="Move or resize the selection to remove unwanted space. Logos use a consistent 600 × 240 frame with a transparent background." footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={!image || busy} onClick={exportLogo}>{busy ? 'Preparing…' : 'Apply crop'}</Button></>}>
    {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
    {!image ? !error && <p role="status">Loading logo…</p> : <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
      <div ref={preview} className="relative mx-auto overflow-hidden rounded-lg bg-slate-100" style={{ width: '100%', maxWidth: Math.min(560, image.naturalWidth / image.naturalHeight * 300), aspectRatio: `${image.naturalWidth}/${image.naturalHeight}` }}>
        <img src={source} alt="Original brand logo" draggable={false} className="pointer-events-none h-full w-full" />
        <div aria-label="Crop selection" className="absolute cursor-move border-2 border-primary touch-none" style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%`, boxShadow: '0 0 0 9999px rgb(0 0 0 / .35)' }} onPointerDown={event => start(event, 'move')} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          <span aria-label="Resize crop selection" className="absolute -bottom-1 -right-1 h-5 w-5 cursor-nwse-resize rounded border-2 border-white bg-primary touch-none" onPointerDown={event => start(event, 'resize')} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{[['x', 'Crop left'], ['y', 'Crop top'], ['width', 'Crop width'], ['height', 'Crop height']].map(([key, label]) => <label key={key} className="text-xs font-semibold">{label} ({Math.round(crop[key])}%)<input aria-label={label} type="range" min={key === 'width' || key === 'height' ? 1 : 0} max={key === 'x' ? 100 - crop.width : key === 'y' ? 100 - crop.height : key === 'width' ? 100 - crop.x : 100 - crop.y} value={crop[key]} onChange={event => changeCrop(key, event.target.value)} className="mt-2 block w-full accent-primary" /></label>)}</div>
      <label className="block text-xs font-semibold">Logo size ({Math.round(size * 100)}%)<input aria-label="Logo size" type="range" min={MIN_SIZE} max={MAX_SIZE} step="0.01" value={size} onChange={event => setSize(Number(event.target.value))} className="mt-2 block w-full accent-primary" /></label>
      {cutOff && <p role="status" className="text-xs text-muted-foreground">Zoomed past the frame, so the outer edges are cut off.</p>}
      <div><h3 className="mb-2 text-xs font-semibold">Saved logo · 600 × 240</h3><canvas ref={output} width="600" height="240" aria-label="Cropped brand logo preview" className="h-auto w-full rounded-lg border bg-white" /></div>
      <Button variant="outline" size="sm" onClick={() => { setCrop(initialCrop); setSize(.9); }}>Reset selection</Button>
      </div>
      {result && <StorefrontLogoPreview src={result} brandName={brandName} />}
    </div>}
  </Modal>;
}
