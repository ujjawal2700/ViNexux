// Compact indexed RGB artwork: ff represents a transparent dot. No original
// image, URL, or binary asset is persisted or sent to an image host.
export function encodeBillboardPixels(rgba, width, height) {
  const palette = [], indices = new Map();
  let pixels = '';
  for (let index = 0; index < width * height; index++) {
    const offset = index * 4;
    if (rgba[offset + 3] < 96) { pixels += 'ff'; continue; }
    const color = `#${[0, 1, 2].map(channel => (Math.round(rgba[offset + channel] / 85) * 85).toString(16).padStart(2, '0')).join('')}`;
    if (!indices.has(color)) { indices.set(color, palette.length); palette.push(color); }
    pixels += indices.get(color).toString(16).padStart(2, '0');
  }
  return { width, height, palette: palette.length ? palette : ['#000000'], pixels };
}
