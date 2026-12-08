import { DEFAULT_TOP_LINE, TOP_LINE_FONT_FAMILIES } from '../../../../shared/topLine.js';
import './TopLineAnnouncement.css';

function DotEffects({ config }) {
  if (!config.enabled || config.effect === 'none') return null;
  const count = { light: 12, medium: 24, dense: 40 }[config.effectDensity] || 24;
  const speed = { slow: 1.6, normal: 1, fast: 0.65 }[config.effectSpeed] || 1;
  return <span className={`top-line-dots top-line-dots--${config.effect}`} aria-hidden="true" data-effect={config.effect}>
    {Array.from({ length: count }, (_, index) => <i key={index} style={{
      '--dot-x': `${(index * 37 + 11) % 100}%`, '--dot-y': `${(index * 23 + 7) % 100}%`,
      '--dot-size': `${2 + index % 4}px`, '--dot-duration': `${(3 + index % 7 * 0.7) * speed}s`,
      '--dot-delay': `${-index * 0.43}s`, '--dot-color': index % 2 ? '#ffffff' : '#000000',
      '--dot-edge': index % 2 ? '#000000' : '#ffffff',
    }} />)}
  </span>;
}

export default function TopLineAnnouncement({ config, statusContent = 'You are not logged in.' }) {
  const settings = { ...DEFAULT_TOP_LINE, ...config };
  const showMessage = settings.enabled && settings.text.trim();
  const scrolling = showMessage && settings.animation === 'scroll';
  const speed = { slow: 1.6, normal: 1, fast: 0.65 }[settings.textSpeed] || 1;
  return <div role="region" aria-label="Top line announcement" className={`top-line-announcement${!showMessage ? ' top-line-announcement--status-only' : ''}${scrolling ? ' top-line-announcement--scrolling' : ''}`}>
    <DotEffects config={{ ...settings, enabled: Boolean(showMessage) }} />
    <div className="top-line-announcement__status" aria-label="Login status">{statusContent}</div>
    <div className="top-line-announcement__custom" aria-label="Custom announcement">
      <div className="top-line-announcement__viewport">
        {showMessage && <span className="top-line-announcement__text" title={settings.text} style={{ color: settings.textColor || undefined, fontSize: settings.fontSize, fontWeight: settings.fontWeight === 'bold' ? 700 : 400, fontStyle: settings.fontStyle, fontFamily: TOP_LINE_FONT_FAMILIES.find(font => font.value === settings.fontFamily)?.css || 'inherit', textDecorationLine: settings.underline ? 'underline' : 'none', opacity: settings.textIntensity / 100, ...(scrolling ? { animationDuration: `${Math.max(20, settings.text.length / 5) * speed}s` } : {}) }}>{scrolling ? <><span className="top-line-announcement__copy">{settings.text}</span><span className="top-line-announcement__copy" aria-hidden="true">{settings.text}</span></> : settings.text}</span>}
      </div>
    </div>
  </div>;
}
