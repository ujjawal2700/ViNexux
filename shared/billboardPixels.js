const MAX_COLORS = 64;
const hex = rgb => `#${rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

// Median cut: spend the limited palette on the colors this image really uses,
// which keeps faces, gradients and logos recognizable at dot resolution.
function reduceColors(colors) {
  const spread = box => {
    const ranges = [0, 1, 2].map(channel => {
      let low = 255, high = 0;
      for (const { rgb } of box) { low = Math.min(low, rgb[channel]); high = Math.max(high, rgb[channel]); }
      return high - low;
    });
    const range = Math.max(...ranges);
    return { box, range, channel: ranges.indexOf(range) };
  };
  const boxes = [spread(colors)];
  while (boxes.length < MAX_COLORS) {
    const widest = boxes.reduce((best, item, index) => item.range > boxes[best].range ? index : best, 0);
    const { box, range, channel } = boxes[widest];
    if (!range) break;
    const sorted = [...box].sort((a, b) => a.rgb[channel] - b.rgb[channel]), middle = sorted.length >> 1;
    boxes.splice(widest, 1, spread(sorted.slice(0, middle)), spread(sorted.slice(middle)));
  }
  return boxes.map(({ box }) => {
    const total = box.reduce((sum, item) => sum + item.count, 0);
    return { members: box, rgb: [0, 1, 2].map(channel => box.reduce((sum, item) => sum + item.rgb[channel] * item.count, 0) / total) };
  });
}

// Compact indexed RGB artwork: ff represents a transparent dot. No original
// image, URL, or binary asset is persisted or sent to an image host.
export function encodeBillboardPixels(rgba, width, height) {
  const counts = new Map(), keys = [];
  for (let index = 0; index < width * height; index++) {
    const offset = index * 4;
    if (rgba[offset + 3] < 96) { keys.push(null); continue; }
    const rgb = [rgba[offset], rgba[offset + 1], rgba[offset + 2]], key = hex(rgb);
    keys.push(key);
    if (counts.has(key)) counts.get(key).count++; else counts.set(key, { key, rgb, count: 1 });
  }
  const colors = [...counts.values()], palette = [], indices = new Map();
  if (colors.length <= MAX_COLORS) colors.forEach(({ key }) => { indices.set(key, palette.length); palette.push(key); });
  else for (const { members, rgb } of reduceColors(colors)) {
    for (const { key } of members) indices.set(key, palette.length);
    palette.push(hex(rgb));
  }
  return { width, height, palette: palette.length ? palette : ['#000000'],
    pixels: keys.map(key => key === null ? 'ff' : indices.get(key).toString(16).padStart(2, '0')).join('') };
}
