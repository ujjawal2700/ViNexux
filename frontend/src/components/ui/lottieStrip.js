import contentService from '../../services/contentService';

const downloads = new Map();
const download = id => {
  if (!downloads.has(id)) downloads.set(id, contentService.getTopLineAnimation(id).then(JSON.stringify).catch(error => { downloads.delete(id); throw error; }));
  return downloads.get(id);
};

// Where each copy sits. Widths are at full line height; gaps are at least `gap`.
export function stripPlacements(widths, width, gap, layout, offset = 0) {
  if (!widths.length || width <= 0) return [];
  const placed = [], set = widths.reduce((sum, item) => sum + item + gap, 0);
  if (layout.startsWith('travel')) {
    const cycle = Math.max(1, Math.ceil(width / set)) * set, shift = ((layout === 'travel-right' ? offset : -offset) % cycle + cycle) % cycle;
    for (let x = shift - cycle, index = 0; x < width; x += widths[index % widths.length] + gap, index++) placed.push({ index: index % widths.length, x });
    return placed.filter(({ index, x }) => x + widths[index] > 0);
  }
  let used = 0;
  for (let index = 0; layout === 'repeat' || index < widths.length; index++) {
    const next = widths[index % widths.length];
    if (placed.length && used + gap + next > width) break;
    placed.push({ index: index % widths.length, x: used }); used += next;
    if (layout === 'center') used += gap;
  }
  if (layout === 'center') { const start = (width - used + gap) / 2; return placed.map(item => ({ ...item, x: item.x + start })); }
  const space = (width - used) / placed.length;
  return placed.map((item, order) => ({ ...item, x: item.x + space * (order + .5) }));
}

// Exports often have wide empty margins, which would make artwork a speck on a
// slim line. Find the area painted during playback and use only that.
function paintedArea(canvas, animation) {
  const context = canvas.getContext('2d'), { width, height } = canvas;
  let left = width, top = height, right = -1, bottom = -1;
  for (let sample = 0; sample < 16; sample++) {
    animation.goToAndStop(animation.totalFrames * (sample + .5) / 16, true);
    const data = context.getImageData(0, 0, width, height).data;
    for (let index = 3; index < data.length; index += 4) if (data[index] > 12) {
      const x = (index >> 2) % width, y = Math.floor((index >> 2) / width);
      if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  left = Math.max(0, left - 1); top = Math.max(0, top - 1);
  return { x: left / width, y: top / height, w: (Math.min(width, right + 2) - left) / width, h: (Math.min(height, bottom + 2) - top) / height };
}

async function open(player, id) {
  const data = JSON.parse(await download(id)), canvas = document.createElement('canvas');
  const probe = 160 / Math.max(data.w, data.h);
  canvas.width = Math.max(1, Math.round(data.w * probe)); canvas.height = Math.max(1, Math.round(data.h * probe));
  const animation = player.loadAnimation({ renderer: 'canvas', loop: false, autoplay: false, animationData: data, rendererSettings: { context: canvas.getContext('2d'), clearCanvas: true, preserveAspectRatio: 'none' } });
  if (!animation.isLoaded) await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Animation took too long to load.')), 8000);
    animation.addEventListener('DOMLoaded', () => { clearTimeout(timer); resolve(); });
  }).catch(error => { animation.destroy(); throw error; });
  const area = paintedArea(canvas, animation);
  if (!area) { animation.destroy(); throw new Error('Animation is empty.'); }
  return { canvas, animation, area, comp: { w: data.w, h: data.h }, seconds: animation.totalFrames / animation.frameRate };
}

export function createLottieStrip(canvas, { ids, layout, speed, onReady }) {
  const context = canvas.getContext('2d'), motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rate = { slow: .6, normal: 1, fast: 1.6 }[speed] || 1;
  let items = [], frame = 0, previous = 0, time = 0, visible = true, destroyed = false, height = 0, width = 0, scale = 1;

  const draw = () => {
    context.setTransform(1, 0, 0, 1, 0, 0); context.clearRect(0, 0, canvas.width, canvas.height);
    const widths = items.map(item => item.width);
    for (const item of items) {
      // A still from mid-way through represents the animation better than frame 0.
      const progress = motion.matches ? .5 : time * rate / item.seconds % 1;
      item.animation.goToAndStop(progress * (item.animation.totalFrames - .01), true);
    }
    for (const { index, x } of stripPlacements(widths, width, height * .75, layout, time * rate * 36)) {
      const { canvas: source, area, width: w, height: h } = items[index];
      context.drawImage(source, area.x * source.width, area.y * source.height, area.w * source.width, area.h * source.height,
        x * scale, (height - h) / 2 * scale, w * scale, h * scale);
    }
  };
  const tick = now => {
    frame = requestAnimationFrame(tick);
    if (now - previous < 30) return;
    time += previous ? Math.min(now - previous, 100) / 1000 : 0; previous = now; draw();
  };
  const schedule = () => {
    cancelAnimationFrame(frame); previous = 0;
    if (!destroyed && items.length && visible && width && !motion.matches) frame = requestAnimationFrame(tick);
  };
  const resize = () => {
    const bounds = canvas.getBoundingClientRect(); width = bounds.width; height = bounds.height;
    if (!width || !height || !items.length) { cancelAnimationFrame(frame); return; }
    scale = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    for (const item of items) {
      const ratio = item.area.w * item.comp.w / (item.area.h * item.comp.h);
      item.height = Math.min(height - 2, width * .9 / ratio); item.width = item.height * ratio;
      const zoom = Math.min(item.height * scale / (item.area.h * item.comp.h), 2048 / Math.max(item.comp.w, item.comp.h));
      item.canvas.width = Math.max(1, Math.round(item.comp.w * zoom)); item.canvas.height = Math.max(1, Math.round(item.comp.h * zoom));
      item.animation.resize(item.canvas.width, item.canvas.height);
    }
    draw(); schedule();
  };
  const sizes = new ResizeObserver(resize);
  const visibility = new IntersectionObserver(entries => { visible = entries.at(-1).isIntersecting; schedule(); });
  (async () => {
    // Fetch the player and the files together, and show each animation as soon
    // as it is ready so one large file does not hold back the others.
    for (const id of ids) download(id).catch(() => {});
    const player = (await import('lottie-web/build/player/lottie_light_canvas.min.js')).default;
    if (destroyed) return;
    const opened = [];
    await Promise.allSettled(ids.map(async (id, order) => {
      const item = await open(player, id);
      if (destroyed) { item.animation.destroy(); return; }
      opened[order] = item;
      const first = !items.length;
      items = opened.filter(Boolean); onReady(items.length);
      if (first) { sizes.observe(canvas); visibility.observe(canvas); motion.addEventListener('change', resize); }
      resize();
    }));
    if (!destroyed && !items.length) onReady(0);
  })().catch(() => { if (!destroyed) onReady(0); });
  return () => {
    destroyed = true; cancelAnimationFrame(frame); sizes.disconnect(); visibility.disconnect(); motion.removeEventListener('change', resize);
    items.forEach(item => item.animation.destroy());
  };
}
