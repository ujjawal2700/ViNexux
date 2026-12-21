import React, { useState, useEffect, useCallback, useLayoutEffect } from 'react';

import { ThemeContext } from './themeStore';
const preferenceKey = 'vinexus-color-mode';
const systemTheme = () => window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
const savedTheme = () => {
  try { const value = localStorage.getItem(preferenceKey); return ['light', 'dark'].includes(value) ? value : null; }
  catch { return null; }
};
export const ThemeProvider = ({ children }) => {
  const [theme, updateTheme] = useState(() => savedTheme() || systemTheme());
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121722' : '#800020');
  }, [theme]);
  const setTheme = useCallback(value => {
    if (!['light', 'dark'].includes(value)) return;
    try { localStorage.setItem(preferenceKey, value); } catch { /* Keep the current session usable without storage. */ }
    updateTheme(value);
  }, []);
  const toggleTheme = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const followSystem = () => { if (!savedTheme()) updateTheme(systemTheme()); };
    const sync = event => { if (event.key === preferenceKey || event.key === null) updateTheme(savedTheme() || systemTheme()); };
    media.addEventListener('change', followSystem);
    window.addEventListener('storage', sync);
    return () => { media.removeEventListener('change', followSystem); window.removeEventListener('storage', sync); };
  }, []);
  return <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, isDark: theme === 'dark' }}>{children}</ThemeContext.Provider>;
};
export default ThemeProvider;
