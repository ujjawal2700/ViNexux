export const TOP_LINE_EFFECTS = Object.freeze([
  { value: 'none', label: 'No dots' },
  { value: 'floating-dots', label: 'Floating dots' },
  { value: 'water-drops', label: 'Water drops' },
  { value: 'rain', label: 'Dot rain' },
  { value: 'snow', label: 'Snowfall dots' },
  { value: 'bubbles', label: 'Rising bubbles' },
  { value: 'ripples', label: 'Water ripples' },
  { value: 'orbit', label: 'Orbiting dots' },
  { value: 'drift', label: 'Drifting dots' },
]);
export const TOP_LINE_SPEEDS = Object.freeze(['slow', 'normal', 'fast']);
export const TOP_LINE_DENSITIES = Object.freeze(['light', 'medium', 'dense']);
export const TOP_LINE_FONT_WEIGHTS = Object.freeze(['regular', 'bold']);
export const TOP_LINE_FONT_STYLES = Object.freeze(['normal', 'italic']);
export const TOP_LINE_FONT_FAMILIES = Object.freeze([
  { value: 'theme', label: 'Website font', css: 'inherit' },
  { value: 'sans', label: 'System sans-serif', css: 'Arial, Helvetica, sans-serif' },
  { value: 'serif', label: 'Classic serif', css: 'Georgia, Cambria, serif' },
  { value: 'rounded', label: 'Rounded', css: '"Trebuchet MS", Verdana, sans-serif' },
  { value: 'monospace', label: 'Monospace', css: '"Courier New", monospace' },
]);
export const DEFAULT_TOP_LINE = Object.freeze({ enabled: false, text: '', animation: 'static',
  textSpeed: 'normal', textColor: '', textIntensity: 100, fontSize: 12, fontWeight: 'regular', fontStyle: 'normal', fontFamily: 'theme', underline: false, effect: 'floating-dots', effectSpeed: 'normal', effectDensity: 'medium', motionPreset: 'none', graphic: null, graphicLabel: '' });
export const TOP_LINE_MAX_LENGTH = 500;

export const TOP_LINE_MOTION_PRESETS = Object.freeze([
  { value: 'none', label: 'Steady dots' }, { value: 'wave', label: 'Gentle wave' },
  { value: 'assemble', label: 'Gather & form' }, { value: 'ripple', label: 'Ripple reveal' },
  { value: 'shimmer', label: 'Soft shimmer' },
]);
