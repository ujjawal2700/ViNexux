// Channel-by-channel photographic negative of the configured background color.
export function inverseHexColor(value) {
  const hex = String(value || '').replace(/^#/, '');
  const expanded = /^[0-9a-f]{3}$/i.test(hex) ? [...hex].map(char => char + char).join('') : hex;
  if (!/^[0-9a-f]{6}$/i.test(expanded)) return '#ffffff';
  return `#${[0, 2, 4].map(start => (255 - Number.parseInt(expanded.slice(start, start + 2), 16)).toString(16).padStart(2, '0')).join('')}`;
}
