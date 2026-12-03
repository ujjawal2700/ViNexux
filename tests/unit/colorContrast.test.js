import { expect, test } from '@jest/globals';
import { inverseHexColor } from '../../shared/colorContrast.js';
import { presetConfig, themeVariables } from '../../shared/seasonalThemes.js';
test('footer symbols use the exact negative of their background, independent of text and primary colors', () => {
  for (const [background, inverse] of [['#000000', '#ffffff'], ['#ffffff', '#000000'], ['#111111', '#eeeeee'], ['#123456', '#edcba9'], ['#abc', '#554433']]) expect(inverseHexColor(background)).toBe(inverse);
  const config = presetConfig(); config.colors.footer = '#123456'; config.colors.primary = '#ff0000'; config.colors.footerText = '#008800';
  expect(themeVariables(config)['--store-footer-icon']).toBe('#edcba9');
});
