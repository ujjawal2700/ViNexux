import React, { useState } from 'react';
import { Check, Type, Wallpaper, PanelTop, Sparkles } from 'lucide-react';
import { themeStyles, THEME_STYLE_LOOKS, THEME_FONTS } from '../../../../shared/seasonalThemes';

const groups = [
  { key: 'layout', label: 'Type & layout', icon: Type, description: 'Set the type, button shape and feel of your product cards.', choices: [
    ['font', 'Font family', Object.keys(THEME_FONTS)], ['headingFont', 'Heading font', ['inherit', ...Object.keys(THEME_FONTS)]], ['headingWeight', 'Heading weight', ['default', 'normal', 'medium', 'bold']], ['headingSpacing', 'Heading letter spacing', ['default', 'tight', 'wide']], ['heading', 'Section headings', ['plain', 'accent', 'underline']],
    ['buttons', 'Button shape', ['default', 'square', 'rounded', 'pill']], ['cardRadius', 'Product card corners', ['default', 'square', 'soft', 'round']],
    ['cardShadow', 'Product card shadow', ['default', 'none', 'subtle', 'lifted']], ['cardBorder', 'Product card border', ['default', 'none', 'accent']], ['spacing', 'Homepage section spacing', ['default', 'compact', 'airy']],
  ], sliders: [] },
  { key: 'background', label: 'Background', icon: Wallpaper, description: 'Choose a generated pattern or adjust an uploaded background image.', choices: [
    ['pattern', 'Background pattern', ['auto', 'none', 'dots', 'stars', 'diagonal', 'grid']], ['backgroundFit', 'Uploaded background display', ['tile', 'cover', 'contain']],
  ], sliders: [['patternSize', 'Pattern spacing', 16, 120, 'px'], ['backgroundSize', 'Background tile size', 120, 1200, 'px']] },
  { key: 'navigation', label: 'Header & footer', icon: PanelTop, description: 'Adjust the navigation, announcement strip and footer finish.', choices: [
    ['navigation', 'Navigation style', ['solid', 'gradient']], ['announcement', 'Announcement style', ['solid', 'soft', 'outline']], ['footer', 'Footer finish', ['solid', 'tinted']],
  ], sliders: [] },
  { key: 'decorations', label: 'Decorations', icon: Sparkles, description: 'Control where festival decorations appear and how much space they use.', choices: [
    ['decorationPlacement', 'Decoration placement', ['both', 'header', 'footer', 'off']],
  ], sliders: [['decorationSize', 'Decoration icon size', 12, 40, 'px'], ['decorationCount', 'Decoration density', 6, 24, 'icons'], ['headerHeight', 'Header decoration height', 16, 96, 'px'], ['footerHeight', 'Footer decoration height', 24, 160, 'px']] },
];
const names = { system: 'System · clean and familiar', serif: 'Serif · classic', default: 'Store original', normal: 'Regular', medium: 'Medium', bold: 'Bold', tight: 'Tight', wide: 'Wide', plain: 'Plain', accent: 'Festival colour', underline: 'Underlined', square: 'Square', soft: 'Soft', round: 'Round', rounded: 'Rounded', pill: 'Pill', none: 'None', subtle: 'Subtle', lifted: 'Lifted', compact: 'Compact', airy: 'Spacious', auto: 'Match festival', dots: 'Dots', stars: 'Stars', diagonal: 'Diagonal lines', grid: 'Grid', tile: 'Repeat image', cover: 'Fill available space', contain: 'Show full image', solid: 'Solid colour', gradient: 'Colour blend', outline: 'Outlined', tinted: 'Lightly tinted', both: 'Top and bottom', header: 'Top only', footer: 'Bottom only', off: 'Hidden' };
export default function ThemeStyleControls({ config, onChange }) {
  const [group, setGroup] = useState('layout');
  const styles = themeStyles(config);
  const selected = groups.find(item => item.key === group);
  const change = (key, value) => onChange({ ...styles, [key]: value });
  const sliderReason = key => {
    if (key === 'backgroundSize' && styles.backgroundFit !== 'tile') return 'Choose “Repeat image” to adjust tile size.';
    if (key === 'patternSize' && config.assets?.background?.url) return 'Remove the background picture in Artwork to adjust a generated pattern.';
    if (key === 'headerHeight' && config.assets?.header?.url) return 'A top picture is selected. This control sizes icon decorations.';
    if (key === 'footerHeight' && config.assets?.footer?.url) return 'A bottom picture is selected. This control sizes icon decorations.';
    if (['decorationSize', 'decorationCount'].includes(key)) {
      const slots = styles.decorationPlacement === 'both' ? ['header', 'footer'] : styles.decorationPlacement === 'off' ? [] : [styles.decorationPlacement];
      if (!slots.length || config.decoration === 'none' || slots.every(slot => config.assets?.[slot]?.url)) return 'Icons need a visible decorative strip without a picture. Adjust Artwork or decoration placement first.';
    }
    return '';
  };
  return <section className="theme-style-workspace">
    <div className="theme-subheading"><h3>Start with a style</h3><p>Use a complete look, then fine-tune the details below.</p></div>
    <div className="theme-look-grid">{Object.entries(THEME_STYLE_LOOKS).map(([key, look]) => {
      const matching = Object.entries(look.styles).every(([name, value]) => styles[name] === value);
      return <button type="button" key={key} aria-pressed={matching} onClick={() => onChange({ ...look.styles })} className="theme-look"><span className={`theme-look-demo theme-look-${key}`} aria-hidden="true"><i /><b>Aa</b><span><i /><i /><i /></span></span><span>{look.label}{matching && <Check size={11} />}</span></button>;
    })}</div>
    <div className="theme-style-tabs" role="tablist" aria-label="Design control groups">{groups.map(({ key, label, icon: Icon }) => <button type="button" key={key} role="tab" aria-selected={group === key} aria-controls={`theme-style-panel-${key}`} id={`theme-style-tab-${key}`} onClick={() => setGroup(key)}><Icon size={13} />{label}</button>)}</div>
    <div role="tabpanel" id={`theme-style-panel-${group}`} aria-labelledby={`theme-style-tab-${group}`} className="theme-style-panel"><p className="theme-hint mb-4">{selected.description}</p><div className="theme-fields-grid">{selected.choices.map(([key, label, options]) => <label key={key}>{label}<select aria-label={label} className="theme-field" value={styles[key]} onChange={event => change(key, event.target.value)}>{options.map(value => <option key={value} value={value}>{key === 'font' || key === 'headingFont' ? value === 'inherit' ? 'Match body font' : THEME_FONTS[value].label : names[value] || value}</option>)}</select></label>)}</div>
      {selected.sliders.length > 0 && <div className="theme-sliders">{selected.sliders.map(([key, label, min, max, unit]) => <label key={key}><span>{label}<output>{styles[key]} {unit}</output></span><input aria-label={label} type="range" min={min} max={max} value={styles[key]} disabled={Boolean(sliderReason(key))} onChange={event => change(key, Number(event.target.value))} />{sliderReason(key) && <small>{sliderReason(key)}</small>}</label>)}</div>}
      {group === 'background' && <p className="theme-info mt-4">{config.assets?.background?.url ? 'Your uploaded image is used for the background. Remove it in Artwork to show a generated pattern.' : 'No background image is selected. The festival or chosen pattern will be used.'}</p>}
    </div>
  </section>;
}
