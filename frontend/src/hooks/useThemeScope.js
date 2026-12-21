import { useLocation } from 'react-router-dom';
import { useContext } from 'react';
import { StorefrontScopeContext } from '../context/seasonalThemeStore';
import { useSeasonalTheme } from './useSeasonalTheme';
import { themeVariables } from '../../../shared/seasonalThemes';
export function useThemeScope() {
  const inStorefront = useContext(StorefrontScopeContext);
  const { theme } = useSeasonalTheme();
  const preview = useLocation().pathname === '/theme-preview';
  return { inStorefront, themeStyle: inStorefront && preview ? themeVariables(theme.config) : {} };
}
