// Dots never travel. Resting dots sit on a wide grid, large enough in real screen
// pixels to look round. Words appear as a finer grid of dots grows in their place.
export const REST_RADIUS = .18, MEDIUM_RADIUS = .4, FULL_RADIUS = .5;
const LEVELS = 48, SUPERSAMPLE = 3, MORPH_SECONDS = .55, TILE = 2048;
const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => { const v = clamp(value); return v * v * (3 - 2 * v); };
const hash = index => ((index * 2654435761) >>> 0) / 4294967296;

// Slow drifting clouds that swell small dots into medium ones (0 = small, 1 = medium).
export function idleSwell(x, y, time) {
  const wave = Math.sin(x * .075 + time * .7 + Math.sin(y * .2 - time * .45) * 1.3)
    * Math.sin(y * .17 - time * .55 + Math.sin(x * .05 + time * .35) * 1.7);
  return ((wave + 1) / 2) ** 2;
}
// Radii are relative to each grid's spacing. Partly covered message dots become
// medium, which rounds off letter edges instead of leaving stair steps.
export const restRadius = swell => REST_RADIUS + (MEDIUM_RADIUS - REST_RADIUS) * clamp(swell);
export const dotRadius = coverage => FULL_RADIUS * Math.sqrt(clamp(coverage));
// Whole device pixels per dot keep every dot identical. Standard-density screens
// render at double resolution so that small dots remain round.
export function gridGeometry(width, height, deviceRatio = 1) {
  const ratio = Math.max(1, deviceRatio), scale = ratio < 2 ? ratio * 2 : Math.min(ratio, 3);
  // Under five device pixels a circle can only be drawn as a square.
  const cell = Math.max(5, Math.floor((ratio < 2 ? 2.5 : 2) * scale + .01)), restCell = Math.round(Math.max(5, Math.ceil(8 / ratio)) * scale); // At least eight real screen pixels.
  const pixelWidth = Math.round(width * scale), pixelHeight = Math.round(height * scale);
  return { scale, cell, restCell, restCols: Math.ceil(pixelWidth / restCell), restRows: Math.floor(pixelHeight / restCell), pixelWidth, pixelHeight, pitch: cell / scale, cols: Math.floor(pixelWidth / cell), rows: Math.floor(pixelHeight / cell) };
}

function circleMasks(cell) {
  return Array.from({ length: LEVELS + 1 }, (_, level) => {
    const radius = level / LEVELS * FULL_RADIUS * cell, mask = new Uint8Array(cell * cell);
    for (let index = 0; index < mask.length; index++) {
      const px = index % cell, py = Math.floor(index / cell);
      let hits = 0;
      for (let s = 0; s < 64; s++) {
        const dx = px + (s % 8 + .5) / 8 - cell / 2, dy = py + (Math.floor(s / 8) + .5) / 8 - cell / 2;
        if (dx * dx + dy * dy <= radius * radius) hits++;
      }
      mask[index] = Math.round(hits / 64 * 255);
    }
    return mask;
  });
}

// Average an RGBA bitmap into one coverage value and one color per dot.
function averageInto(strip, data, sourceWidth, firstCol, tileCols, rows, brighten) {
  for (let row = 0; row < rows; row++) for (let col = 0; col < tileCols; col++) {
    let r = 0, g = 0, b = 0, alpha = 0;
    for (let y = 0; y < SUPERSAMPLE; y++) for (let x = 0; x < SUPERSAMPLE; x++) {
      const index = ((row * SUPERSAMPLE + y) * sourceWidth + col * SUPERSAMPLE + x) * 4, a = data[index + 3];
      r += data[index] * a; g += data[index + 1] * a; b += data[index + 2] * a; alpha += a;
    }
    if (!alpha) continue;
    const target = row * strip.cols + firstCol + col;
    r /= alpha; g /= alpha; b /= alpha;
    // Dark artwork details stay visible on the dark surface.
    const lift = brighten ? Math.max(0, 75 - Math.max(r, g, b) / 2) : 0;
    strip.cover[target] = smooth((alpha / (255 * SUPERSAMPLE ** 2) - .08) / .72);
    strip.color[target * 3] = r + lift; strip.color[target * 3 + 1] = g + lift; strip.color[target * 3 + 2] = b + lift;
  }
}

function buildStrip({ text, graphic, font, fontScale, ink, underline, dark }, rows) {
  const surface = document.createElement('canvas'), context = surface.getContext('2d', { willReadFrequently: true });
  let fontPixels = rows * SUPERSAMPLE * fontScale;
  const prepare = () => {
    context.font = font(fontPixels); context.letterSpacing = `${fontPixels * .035}px`;
    context.fillStyle = ink; context.textBaseline = 'alphabetic';
  };
  prepare();
  // Tall typefaces shrink just enough to keep every stroke inside the line.
  const bounds = context.measureText(`${text}Hg`), available = (rows - 2) * SUPERSAMPLE;
  const tallest = bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent;
  if (tallest > available) { fontPixels *= available / tallest; prepare(); }
  const inkMetrics = context.measureText(/\p{L}|\p{N}/u.test(text) ? text.replace(/[^\p{L}\p{N}]/gu, '') : 'Hg');
  const ascent = inkMetrics.actualBoundingBoxAscent, descent = inkMetrics.actualBoundingBoxDescent;
  const textCols = text ? Math.ceil(context.measureText(text).width / SUPERSAMPLE) + 2 : 0;
  let artRows = 0, artCols = 0;
  if (graphic) {
    // Matching the grid exactly keeps every stored artwork pixel on its own dot.
    artRows = graphic.height <= rows && graphic.height >= rows * .8 ? graphic.height : rows - 1;
    artCols = Math.max(1, Math.round(graphic.width * artRows / graphic.height));
  }
  const textStart = 1 + artCols + (artCols && textCols ? 8 : 0), cols = textStart + textCols + 1;
  const strip = { cols, cover: new Float32Array(cols * rows), color: new Uint8ClampedArray(cols * rows * 3) };
  if (graphic) {
    const art = document.createElement('canvas'); art.width = graphic.width; art.height = graphic.height;
    const artContext = art.getContext('2d'), image = artContext.createImageData(graphic.width, graphic.height);
    for (let i = 0; i < graphic.width * graphic.height; i++) {
      const color = graphic.palette[parseInt(graphic.pixels.slice(i * 2, i * 2 + 2), 16)];
      if (color) image.data.set([1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16)).concat(255), i * 4);
    }
    artContext.putImageData(image, 0, 0);
    surface.width = artCols * SUPERSAMPLE; surface.height = rows * SUPERSAMPLE;
    context.imageSmoothingEnabled = artRows < graphic.height; context.imageSmoothingQuality = 'high';
    context.drawImage(art, 0, Math.floor((rows - artRows) / 2) * SUPERSAMPLE, artCols * SUPERSAMPLE, artRows * SUPERSAMPLE);
    averageInto(strip, context.getImageData(0, 0, surface.width, surface.height).data, surface.width, 1, artCols, rows, dark);
  }
  // Long announcements exceed mobile canvas limits, so rasterize them in tiles.
  const tileCols = Math.floor(TILE / SUPERSAMPLE);
  for (let from = 0; from < textCols; from += tileCols) {
    const count = Math.min(tileCols, textCols - from);
    surface.width = count * SUPERSAMPLE; surface.height = rows * SUPERSAMPLE; prepare();
    const baseline = (surface.height + ascent - descent) / 2;
    context.fillText(text, (1 - from) * SUPERSAMPLE, baseline);
    if (underline) context.fillRect(0, Math.min(baseline + fontPixels * .13, (rows - 2) * SUPERSAMPLE), surface.width, 2 * SUPERSAMPLE);
    averageInto(strip, context.getImageData(0, 0, surface.width, surface.height).data, surface.width, textStart + from, count, rows, dark);
  }
  return strip;
}

export function createDotGrid(canvas) {
  const context = canvas.getContext('2d'), motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let settings = null, grid = null, masks, restMasks, restLit, image, pixels, strip = null;
  let cover, color, fromCover, fromColor;
  let frame = 0, previous = 0, time = 0, elapsed = 0, morph = 1, offset = 0, moving = false, cycle = 1;
  let paused = false, onScreen = true, destroyed = false, requestedFace = '';

  // Keeps the stronger pixel where a growing and a shrinking dot briefly overlap.
  const stamp = (mask, size, left, top, alpha, rgb) => {
    const { pixelWidth } = grid;
    for (let y = 0, m = 0; y < size; y++) for (let x = 0, pixel = (top + y) * pixelWidth + left; x < size; x++, m++, pixel++) {
      if (!mask[m] || left + x < 0 || left + x >= pixelWidth) continue;
      const opacity = Math.round(mask[m] * alpha);
      if (opacity > pixels[pixel] >>> 24) pixels[pixel] = opacity << 24 | rgb;
    }
  };
  const draw = () => {
    const { cols, rows, cell, restCell, restCols, restRows, pixelWidth, pixelHeight } = grid;
    const restLeft = Math.floor((pixelWidth - restCols * restCell) / 2), restTop = Math.floor((pixelHeight - restRows * restCell) / 2);
    pixels.fill(0); restLit.fill(0);
    const { preset, strength, dark, textSpeed } = settings, reduced = motion.matches;
    const left = Math.floor((pixelWidth - cols * cell) / 2), top = Math.floor((pixelHeight - rows * cell) / 2);
    const start = moving ? 3 - offset : strip ? Math.max(1, Math.floor((cols - strip.cols) / 2)) : 0;
    const active = reduced ? 'none' : preset, duration = { slow: 10, normal: 8, fast: 6 }[textSpeed] || 8;
    const phase = elapsed % duration / duration, leaving = smooth((phase - .93) / .07);
    const rest = dark ? [148, 163, 184] : [100, 116, 139], calm = strip ? .45 : 1;
    for (let col = 0; col < cols; col++) {
      let sourceX = col - start;
      if (moving && sourceX >= cycle) sourceX -= cycle;
      const baseX = Math.floor(sourceX), mixX = sourceX - baseX, inside = strip && baseX >= 0 && baseX + 1 < strip.cols;
      const shift = active === 'wave' ? Math.sin(col / 17 - elapsed * 1.7) * 1.3 : 0;
      for (let row = 0; row < rows; row++) {
        const at = row * cols + col;
        let value = 0, r = 0, g = 0, b = 0;
        if (inside) {
          const sourceY = row + shift, baseY = Math.floor(sourceY), mixY = sourceY - baseY;
          for (let tap = 0; tap < 4; tap++) {
            const weight = (tap & 1 ? mixX : 1 - mixX) * (tap & 2 ? mixY : 1 - mixY), y = baseY + (tap >> 1);
            if (!weight || y < 0 || y >= rows) continue;
            const source = y * strip.cols + baseX + (tap & 1), part = strip.cover[source] * weight;
            value += part; r += strip.color[source * 3] * part; g += strip.color[source * 3 + 1] * part; b += strip.color[source * 3 + 2] * part;
          }
          if (value > 0) {
            r /= value; g /= value; b /= value;
            if (active === 'assemble') value *= smooth((phase / .22 * 1.6 - hash(at)) / .6) * (1 - leaving);
            else if (active === 'ripple') value *= smooth((phase * 3.2 - col / cols) * 7) * (1 - leaving);
            else if (active === 'shimmer') value *= .72 + .28 * (Math.sin(col / 14 + row / 9 - elapsed * 2) + 1) / 2;
          }
        }
        if (morph < 1) {
          const progress = smooth(morph * 1.6 - hash(at) * .6), old = fromCover[at] * (1 - progress), next = value * progress, total = old + next;
          if (total > 0) {
            r = (r * next + fromColor[at * 3] * old) / total; g = (g * next + fromColor[at * 3 + 1] * old) / total; b = (b * next + fromColor[at * 3 + 2] * old) / total;
          }
          value = total;
        }
        cover[at] = value; color[at * 3] = r; color[at * 3 + 1] = g; color[at * 3 + 2] = b;
        const lit = value * strength;
        if (lit < .03) continue;
        const x = left + col * cell, y = top + row * cell;
        // Resting dots under a letter shrink away as its own dots grow.
        for (let corner = 0; corner < 4; corner++) {
          const restCol = Math.floor((x + (corner & 1 ? cell - 1 : 0) - restLeft) / restCell), restRow = Math.floor((y + (corner & 2 ? cell - 1 : 0) - restTop) / restCell);
          if (restRow < 0 || restRow >= restRows) continue;
          const at = restRow * restCols + restCol; if (lit > restLit[at]) restLit[at] = lit;
        }
        const tint = Math.min(1, lit * 1.6), alpha = .3 + .7 * Math.min(1, lit * 1.25);
        stamp(masks[Math.round(dotRadius(lit) / FULL_RADIUS * LEVELS)], cell, x, y, alpha,
          (rest[2] + (b - rest[2]) * tint) << 16 | (rest[1] + (g - rest[1]) * tint) << 8 | (rest[0] + (r - rest[0]) * tint));
      }
    }
    const restColor = rest[2] << 16 | rest[1] << 8 | rest[0], spacing = restCell / cell;
    for (let row = 0; row < restRows; row++) for (let col = 0; col < restCols; col++) {
      const room = 1 - Math.min(1, restLit[row * restCols + col] * 2.5);
      if (!room) continue;
      const swell = idleSwell(col * spacing, row * spacing, time) * calm;
      stamp(restMasks[Math.round(restRadius(swell) * room / FULL_RADIUS * LEVELS)], restCell, restLeft + col * restCell, restTop + row * restCell, .34 + .36 * swell, restColor);
    }
    context.putImageData(image, 0, 0);
  };

  const tick = now => {
    frame = requestAnimationFrame(tick);
    const settling = morph < 1, still = paused && !settling;
    // Idle clouds drift slowly; half the frame rate is indistinguishable and saves battery.
    if (!still && !moving && !settling && settings.preset === 'none' && now - previous < 30) return;
    const delta = previous ? Math.min(now - previous, 50) / 1000 : 0; previous = now;
    if (still) return;
    if (settling) morph = Math.min(1, morph + delta / MORPH_SECONDS);
    if (!paused) {
      time += delta; elapsed += delta;
      // Let the dots finish forming before the sentence starts moving.
      if (moving && elapsed > 1.2) offset = (offset + delta * ({ slow: 18, normal: 28, fast: 42 }[settings.textSpeed] || 28) / grid.pitch) % cycle;
    }
    draw();
  };
  const schedule = () => {
    cancelAnimationFrame(frame); frame = 0; previous = 0;
    if (!destroyed && grid && settings && onScreen && !motion.matches) frame = requestAnimationFrame(tick);
  };
  const refresh = () => {
    if (destroyed || !settings) return;
    // Canvas text does not wait for web fonts; request it, then morph into it.
    const face = settings.font(20);
    if (settings.text && document.fonts && face !== requestedFace) {
      requestedFace = face;
      document.fonts.load(face, settings.text).then(faces => { if (faces.length && requestedFace === face) refresh(); }, () => {});
    }
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width < 8 || bounds.height < 8) {
      grid = null; moving = false; canvas.dataset.scrolling = 'false'; cancelAnimationFrame(frame); return;
    }
    const next = gridGeometry(bounds.width, bounds.height, window.devicePixelRatio);
    const resized = !grid || ['cell', 'pixelWidth', 'pixelHeight'].some(key => grid[key] !== next[key]);
    if (resized) {
      if (grid?.cell !== next.cell || grid?.restCell !== next.restCell) { masks = circleMasks(next.cell); restMasks = circleMasks(next.restCell); }
      grid = next; canvas.width = grid.pixelWidth; canvas.height = grid.pixelHeight;
      image = context.createImageData(grid.pixelWidth, grid.pixelHeight); pixels = new Uint32Array(image.data.buffer);
      cover = new Float32Array(grid.cols * grid.rows); color = new Uint8ClampedArray(cover.length * 3); restLit = new Float32Array(grid.restCols * grid.restRows);
    }
    fromCover = cover.slice(); fromColor = color.slice(); morph = motion.matches ? 1 : 0;
    const hasContent = Boolean(settings.text || settings.graphic), wasMoving = moving;
    strip = hasContent ? buildStrip(settings, grid.rows) : null;
    moving = hasContent && !motion.matches && (settings.scroll || strip.cols > grid.cols - 4);
    cycle = strip ? Math.max(grid.cols, strip.cols) + Math.round(48 / grid.pitch) : 1;
    // Typing into a moving sentence must not jump it back to the beginning.
    offset = moving && wasMoving ? offset % cycle : 0;
    if (!(moving && wasMoving)) elapsed = 0;
    Object.assign(canvas.dataset, { scrolling: String(moving), preset: motion.matches ? 'none' : settings.preset,
      dotPitch: String(grid.pitch), dotRows: String(grid.rows), dotCols: String(grid.cols) });
    draw(); schedule();
  };
  const resize = new ResizeObserver(() => {
    const bounds = canvas.getBoundingClientRect();
    if (!grid || Math.round(bounds.width * grid.scale) !== grid.pixelWidth || Math.round(bounds.height * grid.scale) !== grid.pixelHeight) refresh();
  });
  const visibility = new IntersectionObserver(entries => {
    const visible = entries.at(-1).isIntersecting;
    if (visible !== onScreen) { onScreen = visible; schedule(); }
  });
  resize.observe(canvas); visibility.observe(canvas);
  motion.addEventListener('change', refresh);
  return {
    update(value) { settings = value; refresh(); },
    pause(value) { paused = value; },
    destroy() {
      destroyed = true; cancelAnimationFrame(frame); resize.disconnect(); visibility.disconnect();
      motion.removeEventListener('change', refresh);
    },
  };
}
