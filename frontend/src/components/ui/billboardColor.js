const BOARD_RGB = [9, 14, 19];
const luminance = rgb => rgb.map(value => {
  const channel = value / 255;
  return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
}).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);

// Older announcements allowed black ink on a light strip. LEDs need emitted
// light: lift dark colors toward white until they contrast with the dark board.
export function billboardColor(color, appearance = 'dark') {
  const light = appearance === 'light';
  if (!/^#[\da-f]{6}$/i.test(color || '')) return light ? '#800020' : '#ffd597';
  const rgb = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
  const background = luminance(light ? [246, 248, 251] : BOARD_RGB);
  for (let step = 0; step <= 20; step++) {
    const lifted = rgb.map(channel => Math.round(light ? channel * (1 - step / 20) : channel + (255 - channel) * step / 20));
    if ((light ? (background + .05) / (luminance(lifted) + .05) : (luminance(lifted) + .05) / (background + .05)) >= (light ? 9 : 14)) {
      return `#${lifted.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
    }
  }
  return light ? '#000000' : '#ffffff';
}
