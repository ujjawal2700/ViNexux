import { useEffect, useRef } from 'react';
import { DEFAULT_TOP_LINE, TOP_LINE_FONT_FAMILIES } from '../../../../shared/topLine.js';
import './TopLineAnnouncement.css';
import { billboardColor } from './billboardColor.js';
import useTheme from '../../hooks/useTheme';

// Keep illustration colors recognizable, including dark details on a dark board.
const artworkColor = (rgb, dark) => {
  const values = typeof rgb === 'string' ? [1, 3, 5].map(index => parseInt(rgb.slice(index, index + 2), 16)) : rgb;
  const result = dark && Math.max(...values) < 65 ? values.map(value => value + 75) : values;
  return `rgb(${result.join(',')})`;
};

export default function TopLineAnnouncement({ config }) {
  const canvasRef = useRef(null);
  const { theme } = useTheme();
  const settings = { ...DEFAULT_TOP_LINE, ...config };
  const text = settings.enabled ? String(settings.text || '').trim().replace(/\s+/g, ' ') : '';
  const graphic = settings.enabled ? settings.graphic : null;
  const hasContent = Boolean(text || graphic);
  const ledColor = billboardColor(settings.textColor, theme);
  const { animation, textSpeed, textIntensity, fontSize, fontWeight, fontFamily, underline, motionPreset } = settings;
  useEffect(() => {
    const canvas = canvasRef.current, context = canvas.getContext('2d');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame, paused = false, width = 0, height = 0, offset = 0, previous = 0, elapsed = 0;
    let strip, stripWidth, pitch, cycle, moving, animated, scale, dots = [];
    const circle = (ctx, x, y, radius) => { ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); };
    const draw = () => {
      context.clearRect(0, 0, width, height);
      if (!hasContent) return;
      const start = moving ? 8 - offset : Math.max(8, (width - stripWidth) / 2);
      if (!animated) {
        context.drawImage(strip, start, 0, stripWidth, height);
        if (moving) context.drawImage(strip, start + cycle, 0, stripWidth, height);
        return;
      }
      const duration = { slow: 10, normal: 8, fast: 6 }[textSpeed] || 8;
      const phase = (elapsed % duration) / duration;
      const gather = Math.min(1, phase / .22), ease = 1 - (1 - gather) ** 3;
      for (const origin of moving ? [start, start + cycle] : [start]) for (let i = 0; i < dots.length; i++) {
        const dot = dots[i]; let x = origin + dot.x, y = dot.y, alpha = textIntensity / 100;
        if (x < -80 || x > width + 80) continue;
        if (motionPreset === 'wave') y += Math.sin(x / 42 - elapsed * 1.7) * 3;
        if (motionPreset === 'assemble') {
          x += ((i * 73 % 151) - 75) * (1 - ease);
          y = (i * 37 % Math.max(1, height)) * (1 - ease) + y * ease;
          alpha *= .25 + .75 * ease;
        }
        if (motionPreset === 'ripple') alpha *= .2 + .8 * Math.max(0, Math.min(1, (phase * 1.5 - dot.x / Math.max(1, stripWidth)) * 12));
        if (motionPreset === 'shimmer') alpha *= .65 + .35 * (Math.sin(dot.x / 35 - elapsed * 2) + 1) / 2;
        context.globalAlpha = alpha; context.fillStyle = dot.color; circle(context, x, y, dot.radius);
      }
      context.globalAlpha = 1;
    };
    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      if (bounds.width < 1 || bounds.height < 8) {
        moving = animated = false; canvas.dataset.scrolling = 'false'; cancelAnimationFrame(frame); return;
      }
      width = Math.round(bounds.width); height = Math.round(bounds.height); scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * scale; canvas.height = height * scale; context.setTransform(scale, 0, 0, scale, 0, 0);
      const glyphSize = Math.round(12 + (Math.min(32, Math.max(10, fontSize)) - 10) / 11), rows = glyphSize + 2;
      pitch = (height - 8) / rows; canvas.dataset.dotPitch = String(pitch); dots = [];
      let graphicWidth = 0;
      if (graphic) {
        const imagePitch = (height - 12) / graphic.height; graphicWidth = graphic.width * imagePitch;
        for (let y = 0; y < graphic.height; y++) for (let x = 0; x < graphic.width; x++) {
          const index = parseInt(graphic.pixels.slice((y * graphic.width + x) * 2, (y * graphic.width + x) * 2 + 2), 16);
          if (index === 255 || !graphic.palette[index]) continue;
          dots.push({ x: (x + .5) * imagePitch, y: 6 + (y + .5) * imagePitch, radius: imagePitch * .43, color: artworkColor(graphic.palette[index], theme === 'dark') });
        }
      }
      const mask = document.createElement('canvas');
      const family = fontFamily === 'theme' ? 'monospace' : TOP_LINE_FONT_FAMILIES.find(font => font.value === fontFamily)?.css || 'monospace';
      const font = `normal ${fontWeight === 'bold' ? 800 : 700} ${glyphSize}px ${family}, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"`;
      let ink = mask.getContext('2d'); ink.font = font; ink.letterSpacing = '1px';
      const emojiRanges = [];
      if (typeof Intl.Segmenter === 'function') for (const part of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) {
        if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(part.segment)) {
          const from = ink.measureText(text.slice(0, part.index)).width;
          emojiRanges.push([from, from + ink.measureText(part.segment).width + 1]);
        }
      }
      mask.width = Math.ceil(ink.measureText(text).width) + 3; mask.height = rows;
      ink = mask.getContext('2d'); ink.font = font; ink.letterSpacing = '1px'; ink.fillStyle = '#fff'; ink.textBaseline = 'middle'; ink.fillText(text, 1, rows / 2);
      if (underline && text) ink.fillRect(0, rows - 2, mask.width, 1);
      const pixels = ink.getImageData(0, 0, mask.width, rows).data, textStart = graphicWidth + (graphic && text ? 24 : 0);
      for (let y = 0; y < rows; y++) for (let x = 0; x < mask.width; x++) {
        const index = (y * mask.width + x) * 4;
        if (pixels[index + 3] <= 115) continue;
        const colored = emojiRanges.some(([from, to]) => x >= from && x < to);
        dots.push({ x: textStart + (x + .5) * pitch, y: 4 + (y + .5) * pitch, radius: pitch * .43,
          color: colored ? artworkColor(Array.from(pixels.slice(index, index + 3)), theme === 'dark') : ledColor });
      }
      stripWidth = Math.max(1, Math.ceil(textStart + (text ? mask.width * pitch : 0)));
      strip = document.createElement('canvas'); strip.width = Math.ceil(stripWidth * scale); strip.height = Math.ceil(height * scale);
      const leds = strip.getContext('2d'); leds.scale(scale, scale); leds.globalAlpha = textIntensity / 100;
      for (const dot of dots) { leds.fillStyle = dot.color; circle(leds, dot.x, dot.y, dot.radius); }
      cycle = Math.ceil((Math.max(width, stripWidth) + 48) / pitch) * pitch;
      moving = hasContent && (animation === 'scroll' || stripWidth > width - 16) && !motion.matches;
      animated = hasContent && motionPreset !== 'none' && !motion.matches;
      canvas.dataset.scrolling = String(moving); canvas.dataset.preset = motion.matches ? 'none' : motionPreset;
      offset = 0; previous = 0; elapsed = 0; draw(); cancelAnimationFrame(frame);
      if (moving || animated) frame = requestAnimationFrame(tick);
    };
    const tick = now => {
      if (!paused && !document.hidden) {
        const delta = Math.min(now - (previous || now), 50) / 1000; elapsed += delta;
        // Let the dots finish gathering before the sentence starts moving.
        if (moving && !(motionPreset === 'assemble' && elapsed < 2)) offset = (offset + delta * ({ slow: 18, normal: 28, fast: 42 }[textSpeed] || 28)) % cycle;
        draw();
      }
      previous = now; frame = requestAnimationFrame(tick);
    };
    const pause = () => { paused = true; }, resume = () => { paused = false; }, board = canvas.parentElement;
    board.addEventListener('mouseenter', pause); board.addEventListener('mouseleave', resume); board.addEventListener('focusin', pause); board.addEventListener('focusout', resume);
    const observer = new ResizeObserver(resize); observer.observe(canvas); motion.addEventListener('change', resize); resize();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); motion.removeEventListener('change', resize);
      board.removeEventListener('mouseenter', pause); board.removeEventListener('mouseleave', resume); board.removeEventListener('focusin', pause); board.removeEventListener('focusout', resume); };
  }, [text, graphic, hasContent, theme, animation, textSpeed, ledColor, textIntensity, fontSize, fontWeight, fontFamily, underline, motionPreset]);
  const description = [graphic && (settings.graphicLabel || 'Pixel artwork'), text].filter(Boolean).join(' · ');
  return <div role="region" aria-label="Top line announcement" className={`top-line-announcement dot-billboard${graphic ? ' dot-billboard--artwork' : ''}`} style={{ '--billboard-led-color': ledColor }} tabIndex={hasContent ? 0 : undefined} title={description || undefined}>
    <canvas ref={canvasRef} aria-hidden="true" />
    <span className="dot-billboard-message">{description}</span>
  </div>;
}
