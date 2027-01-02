import { useLayoutEffect, useRef, useState } from 'react';
import { TOP_LINE_FONT_FAMILIES, TOP_LINE_LETTER_SPACINGS, hasTopLineMessage, topLineInks, topLineSettings } from '../../../../shared/topLine.js';
import './topLineFonts.css';
import './TopLineAnnouncement.css';

const PIXELS_PER_SECOND = { slow: 30, normal: 50, fast: 90 };

/** A plain bar with one line of text. It scrolls when asked to, or when the text is wider than the screen. */
export default function TopLineAnnouncement({ config }) {
  const barRef = useRef(null), textRef = useRef(null), [size, setSize] = useState({ bar: 0, text: 0 });
  const settings = topLineSettings(config);
  const text = hasTopLineMessage(settings) ? settings.text.trim().replace(/\s+/g, ' ') : '';

  useLayoutEffect(() => {
    if (!text) return undefined;
    const measure = () => setSize(previous => {
      const next = { bar: barRef.current.clientWidth, text: textRef.current.offsetWidth };
      return next.bar === previous.bar && next.text === previous.text ? previous : next;
    });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(barRef.current); observer.observe(textRef.current);
    return () => observer.disconnect();
  }, [text]);

  const font = TOP_LINE_FONT_FAMILIES.find(item => item.value === settings.fontFamily) || TOP_LINE_FONT_FAMILIES[0];
  const inks = topLineInks(settings.textColor);
  const scrolling = Boolean(text) && (settings.animation === 'scroll' || size.text > size.bar);
  const style = {
    ...(inks ? { '--top-line-light': inks.light, '--top-line-dark': inks.dark } : {}),
    fontFamily: font.css, fontSize: settings.fontSize, fontWeight: font[settings.fontWeight], fontStyle: settings.fontStyle,
    letterSpacing: TOP_LINE_LETTER_SPACINGS.find(item => item.value === settings.letterSpacing)?.css, textTransform: settings.uppercase ? 'uppercase' : undefined,
    '--top-line-decoration': settings.underline ? 'underline' : 'none', opacity: settings.textIntensity / 100,
    '--top-line-duration': `${Math.max(size.bar, size.text) / PIXELS_PER_SECOND[settings.textSpeed]}s`,
  };
  return <div ref={barRef} role="region" aria-label="Top line announcement" className="top-line-announcement" data-scrolling={scrolling} data-clarity-mask={config?.personal ? 'true' : undefined} tabIndex={scrolling ? 0 : undefined}>
    {text && <div className="top-line-track" style={style}>
      <span className="top-line-copy"><span ref={textRef} className="top-line-text">{text}</span></span>
      {scrolling && <span className="top-line-copy" aria-hidden="true"><span className="top-line-text">{text}</span></span>}
    </div>}
  </div>;
}
