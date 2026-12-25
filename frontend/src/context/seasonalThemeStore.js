import { createContext } from 'react';
export const defaultSeasonalTheme = { id: null, name: 'Store default', config: null, nextChangeAt: null };
export const SeasonalThemeContext = createContext({ theme: defaultSeasonalTheme, refresh: async () => {} });
export const StorefrontScopeContext = createContext(false);
