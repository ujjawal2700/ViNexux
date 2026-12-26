// Turns an uploaded icon into bare artwork: the plain backing baked into a JPG or
// PNG is removed, spare margins are trimmed, and one-colour icons are reported as
// `mono` so they can take the surrounding text colour like the built-in drawings.
const distance = (data, i, colour) => Math.hypot(data[i] - colour[0], data[i + 1] - colour[1], data[i + 2] - colour[2]);
const luminance = (data, i) => data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114;
const chroma = (data, i) => Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
const SAME = 48; // Colour distance that still counts as the same flat colour (JPG noise).

const average = (data, pixels) => [0, 1, 2].map(channel => pixels.reduce((sum, i) => sum + data[i + channel], 0) / pixels.length);

function cornerColour(data, width, height) {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map(pixel => pixel * 4);
  if (corners.some(i => data[i + 3] < 200)) return null;
  const colour = average(data, corners);
  return corners.every(i => distance(data, i, colour) < SAME) ? colour : null;
}

// Backing reachable from the border, so white details inside colour artwork survive.
function outerBacking(data, width, height, backing) {
  const outside = new Uint8Array(width * height), queue = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const pixel = y * width + x;
    if (!outside[pixel] && distance(data, pixel * 4, backing) < SAME) { outside[pixel] = 1; queue.push(pixel); }
  };
  for (let x = 0; x < width; x++) { visit(x, 0); visit(x, height - 1); }
  for (let y = 0; y < height; y++) { visit(0, y); visit(width - 1, y); }
  while (queue.length) { const pixel = queue.pop(), x = pixel % width, y = (pixel - x) / width; visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1); }
  return outside;
}

/** Returns { data, mono, box } or null when the picture should be shown as it is. */
export function cutOutIcon(source, width, height) {
  const data = new Uint8ClampedArray(source), solid = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) solid.push(i);
  if (!solid.length) return null;
  const flat = cornerColour(data, width, height);
  let backing = flat;
  if (!backing) {
    // A black icon on a white tile with rounded, transparent corners.
    const share = test => solid.filter(test).length / solid.length;
    if (share(i => chroma(data, i) < 40) > .92 && share(i => luminance(data, i) > 200) > .05 && share(i => luminance(data, i) < 96) > .05) backing = [255, 255, 255];
  }
  let ink = solid;
  if (backing) {
    const furthest = solid.reduce((most, i) => Math.max(most, distance(data, i, backing)), 0);
    if (furthest < SAME) return null;
    ink = solid.filter(i => distance(data, i, backing) > furthest / 2);
  }
  const colour = average(data, ink), most = test => ink.filter(test).length > ink.length * .92;
  const mono = most(i => chroma(data, i) < 40) || most(i => distance(data, i, colour) < 70);
  if (mono && backing) {
    const full = distance(colour, 0, backing);
    for (let i = 0; i < data.length; i += 4) { const cover = Math.min(1, distance(data, i, backing) / full); data[i + 3] *= cover < .15 ? 0 : cover; }
  } else if (flat) {
    outerBacking(data, width, height, flat).forEach((outside, pixel) => { if (outside) data[pixel * 4 + 3] = 0; });
  }
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 24) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  return right < 0 ? null : { data, mono, box: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 } };
}

/** One-colour version of a multi-colour icon: darker areas stay stronger, so shapes remain visible. */
export function toneIcon(source) {
  const data = new Uint8ClampedArray(source), shades = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) shades.push(luminance(data, i));
  const dark = shades.reduce((a, b) => Math.min(a, b), 255), light = shades.reduce((a, b) => Math.max(a, b), 0);
  if (light - dark > 24) for (let i = 0; i < data.length; i += 4) data[i + 3] *= .35 + .65 * Math.min(1, Math.max(0, (light - luminance(data, i)) / (light - dark)));
  return data;
}

const EDGE = 144;
const readImage = url => new Promise((resolve, reject) => {
  const image = new Image(); image.crossOrigin = 'anonymous';
  image.onload = () => resolve(image); image.onerror = reject; image.src = url;
});
const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

async function prepare(url) {
  try {
    const image = await readImage(url), scale = EDGE / Math.max(image.naturalWidth, image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale)), height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = canvasOf(width, height), context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high'; context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height), result = cutOutIcon(pixels.data, width, height);
    if (!result) return { plain: true };
    pixels.data.set(result.data); context.putImageData(pixels, 0, 0);
    // The built-in drawings leave 1/12 clear on each side of their square.
    const { box } = result, side = Math.max(box.width, box.height), margin = side / 10, size = Math.round(side + margin * 2);
    const draw = () => { const output = canvasOf(size, size); output.getContext('2d').drawImage(canvas, box.x, box.y, box.width, box.height, (size - box.width) / 2, (size - box.height) / 2, box.width, box.height); return output.toDataURL('image/png'); };
    const src = draw();
    if (result.mono) return { src, mask: src, mono: true };
    pixels.data.set(toneIcon(result.data)); context.putImageData(pixels, 0, 0);
    return { src, mask: draw(), mono: false };
  } catch { return { plain: true }; } // Unreadable host: show the original file.
}

const ready = new Map(), pending = new Map();
export const cachedIcon = url => ready.get(url);
export function loadIcon(url) {
  if (ready.has(url)) return Promise.resolve(ready.get(url));
  if (!pending.has(url)) pending.set(url, prepare(url).then(result => { pending.delete(url); if (!url.startsWith('blob:')) ready.set(url, result); return result; }));
  return pending.get(url);
}
