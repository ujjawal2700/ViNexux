import { useEffect, useMemo, useRef } from 'react';
import { DEFAULT_TOP_LINE, TOP_LINE_FONT_FAMILIES } from '../../../../shared/topLine.js';
import './topLineFonts.css';
import './TopLineAnnouncement.css';
import { billboardColor } from './billboardColor.js';
import { createDotGrid } from './dotGrid.js';
import useTheme from '../../hooks/useTheme';

export default function TopLineAnnouncement({ config }) {
  const canvasRef = useRef(null), gridRef = useRef(null);
  const { theme } = useTheme();
  const settings = { ...DEFAULT_TOP_LINE, ...config };
  const text = settings.enabled ? String(settings.text || '').trim().replace(/\s+/g, ' ') : '';
  // Settings are polled; an unchanged artwork must not restart the animation.
  const graphicKey = settings.enabled && settings.graphic ? JSON.stringify(settings.graphic) : '';
  const graphic = useMemo(() => graphicKey ? JSON.parse(graphicKey) : null, [graphicKey]);
  const hasContent = Boolean(text || graphic);
  const ledColor = billboardColor(settings.textColor, theme);
  const { animation, textSpeed, textIntensity, fontSize, fontWeight, fontStyle, fontFamily, underline, motionPreset } = settings;

  // The grid outlives setting changes so edits morph the dots already on screen.
  useEffect(() => {
    const canvas = canvasRef.current, board = canvas.parentElement, grid = createDotGrid(canvas);
    gridRef.current = grid;
    const pause = () => grid.pause(true), resume = () => grid.pause(false);
    const events = [['mouseenter', pause], ['mouseleave', resume], ['focusin', pause], ['focusout', resume]];
    events.forEach(([name, handler]) => board.addEventListener(name, handler));
    return () => { events.forEach(([name, handler]) => board.removeEventListener(name, handler)); grid.destroy(); gridRef.current = null; };
  }, []);
  useEffect(() => {
    const face = TOP_LINE_FONT_FAMILIES.find(font => font.value === fontFamily), family = face?.css;
    const resolved = !family || family === 'inherit' ? getComputedStyle(canvasRef.current).fontFamily || 'sans-serif' : family;
    gridRef.current.update({
      text, graphic, underline, textSpeed, ink: ledColor, dark: theme === 'dark', preset: motionPreset,
      scroll: animation === 'scroll', strength: textIntensity / 100,
      fontScale: .6 + (Math.min(32, Math.max(10, fontSize)) - 10) / 22 * .4,
      font: size => `${fontStyle === 'italic' ? 'italic' : 'normal'} ${fontWeight === 'bold' ? face?.bold || 800 : face?.regular || 500} ${size}px ${resolved}, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"`,
    });
  }, [text, graphic, theme, animation, textSpeed, ledColor, textIntensity, fontSize, fontWeight, fontStyle, fontFamily, underline, motionPreset]);

  const description = [graphic && (settings.graphicLabel || 'Pixel artwork'), text].filter(Boolean).join(' · ');
  return <div role="region" data-clarity-mask={settings.personal ? 'true' : undefined} aria-label="Top line announcement" className={`top-line-announcement dot-billboard${graphic ? ' dot-billboard--artwork' : ''}${hasContent ? '' : ' dot-billboard--idle'}`} style={{ '--billboard-led-color': ledColor }} tabIndex={hasContent ? 0 : undefined} title={description || undefined}>
    <canvas ref={canvasRef} aria-hidden="true" />
    <span className="dot-billboard-message">{description}</span>
  </div>;
}
