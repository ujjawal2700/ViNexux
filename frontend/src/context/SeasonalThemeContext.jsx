import { storefrontStartup } from '../utils/storefrontStartup';
import contentService from '../services/contentService';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { themeService } from '../services/themeService';
import { isCurrentTheme, normalizeThemeConfig, themeStylesheet } from '../../../shared/seasonalThemes';
import { useLocation } from 'react-router-dom';
import { SeasonalThemeContext as Context, defaultSeasonalTheme as fallback, StorefrontScopeContext } from './seasonalThemeStore';

const REFRESH_AFTER = 60000, POLL = 300000;
const storageKey = 'vinexus-season';
const fromServer = theme => isCurrentTheme(theme?.config) ? { ...theme, config: normalizeThemeConfig(theme.config) } : { ...fallback, nextChangeAt: theme?.nextChangeAt || null };
// Reusing this tab's last theme avoids a flash of the default colours on reload.
const remembered = () => { try { return fromServer(JSON.parse(sessionStorage.getItem(storageKey))); } catch { return fallback; } };
const remember = theme => { try { sessionStorage.setItem(storageKey, JSON.stringify(theme)); } catch { /* The theme still applies without storage. */ } };

export function SeasonalThemeProvider({ children }) {
  const { pathname } = useLocation();
  const preview = pathname === '/theme-preview', admin = pathname === '/admin' || pathname.startsWith('/admin/');
  useEffect(() => { if (pathname === '/' && !storefrontStartup) contentService.getBannerGrid().catch(() => {}); }, [pathname]);
  const [theme, setTheme] = useState(() => preview ? fallback : storefrontStartup?.theme ? fromServer(storefrontStartup.theme) : remembered());
  const checkedAt = useRef(storefrontStartup?.theme ? Date.now() : 0);
  const refresh = useCallback(async () => {
    checkedAt.current = Date.now();
    try { const next = fromServer((await themeService.public())?.theme); remember(next); setTheme(current => JSON.stringify(current) === JSON.stringify(next) ? current : next); }
    catch { /* Keep showing the current look when a check fails. */ }
  }, []);
  // Shoppers pick up a newly applied theme on return to the tab, or within minutes.
  useEffect(() => {
    if (preview || admin) return undefined;
    const check = () => { if (!document.hidden && Date.now() - checkedAt.current >= REFRESH_AFTER) refresh(); };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    const poll = window.setInterval(check, POLL);
    return () => { clearInterval(poll); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
  }, [refresh, preview, admin]);
  useEffect(() => {
    if (preview || admin || !theme.nextChangeAt || !Number.isFinite(+new Date(theme.nextChangeAt))) return undefined;
    // Spread visitors over a few seconds when a scheduled theme starts or ends.
    const wait = Math.max(1000, +new Date(theme.nextChangeAt) - Date.now() + 500 + Math.random() * 4000);
    const timeout = wait < 2147483647 ? setTimeout(refresh, wait) : null;
    return () => clearTimeout(timeout);
  }, [theme.nextChangeAt, refresh, preview, admin]);
  // The admin editor's private preview sends its unsaved design to this frame.
  useEffect(() => {
    if (!preview || window.parent === window) return undefined;
    const receive = event => {
      if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'vinexus-theme-preview') return;
      setTheme({ id: 'preview', name: 'Draft preview', config: isCurrentTheme(event.data.config) ? normalizeThemeConfig(event.data.config) : null, nextChangeAt: null, editor: event.data.editor || null });
      document.documentElement.classList.toggle('dark', event.data.dark === true);
      document.documentElement.style.colorScheme = event.data.dark === true ? 'dark' : 'light';
      const spot = event.data.focus === 'bottom' ? document.querySelector('[data-season-bottom]') : null;
      if (event.data.focus) requestAnimationFrame(() => spot ? spot.scrollIntoView({ block: 'center', behavior: 'smooth' }) : event.data.focus === 'top' && window.scrollTo({ top: 0, behavior: 'smooth' }));
    };
    const block = event => { if (event.type === 'submit' || event.target.closest('a, button')) { event.preventDefault(); event.stopPropagation(); } };
    window.addEventListener('message', receive);
    document.addEventListener('click', block, true);
    document.addEventListener('submit', block, true);
    window.parent.postMessage({ type: 'vinexus-theme-preview-ready' }, window.location.origin);
    return () => { window.removeEventListener('message', receive); document.removeEventListener('click', block, true); document.removeEventListener('submit', block, true); };
  }, [preview]);
  // One stylesheet on <html> reaches every page, drawer and dialog, in light and
  // dark. It is removed on admin pages, which never take the festival look.
  const config = admin ? null : theme.config;
  const css = useMemo(() => config ? themeStylesheet(config) : '', [config]);
  useLayoutEffect(() => {
    if (!css) return undefined;
    const root = document.documentElement, style = document.createElement('style');
    style.dataset.seasonStyles = ''; style.textContent = css; document.head.append(style);
    const attributes = { season: config.preset, seasonNavigation: config.design.navigation, seasonCorners: config.design.corners, seasonBottomFit: config.design.bottomFit };
    Object.assign(root.dataset, attributes);
    return () => { style.remove(); for (const key of Object.keys(attributes)) delete root.dataset[key]; };
  }, [css, config]);
  const value = useMemo(() => ({ theme: admin ? fallback : theme, refresh }), [admin, theme, refresh]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function StorefrontOverlayScope({ children }) {
  const { pathname } = useLocation();
  if (pathname === '/theme-preview') return null;
  if (pathname.startsWith('/admin')) return <>{children}</>;
  return <StorefrontScopeContext.Provider value={true}><div className="storefront-theme">{children}</div></StorefrontScopeContext.Provider>;
}
