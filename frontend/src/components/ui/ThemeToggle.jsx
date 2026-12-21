import React, { useId } from 'react';
import useTheme from '../../hooks/useTheme';
import useAuth from '../../hooks/useAuth';
import './ThemeToggle.css';
export default function ThemeToggle({ className = '', adminOnly = true }) {
  const { isDark, toggleTheme } = useTheme();
  const mask = useId();
  const { isAdminAuthenticated } = useAuth();
  if (adminOnly && !isAdminAuthenticated) return null;
  return <button type="button" role="switch" aria-label="Dark mode" aria-checked={isDark} title={`Switch to ${isDark ? 'light' : 'dark'} mode`} onClick={toggleTheme} className={`appearance-toggle ${className}`} data-mode={isDark ? 'dark' : 'light'}>
    <span className="appearance-stars" aria-hidden="true"><i/><i/><i/></span>
    <span className="appearance-orb" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><defs><mask id={mask}><rect width="32" height="32" fill="white"/><circle className="appearance-moon-cutout" cx="26" cy="0" r="8" fill="black"/></mask></defs><g className="appearance-rays" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M16 2v3M16 27v3M2 16h3M27 16h3M6.1 6.1l2.1 2.1M23.8 23.8l2.1 2.1M6.1 25.9l2.1-2.1M23.8 8.2l2.1-2.1"/></g><circle cx="16" cy="16" r="7" fill="currentColor" mask={`url(#${mask})`}/></svg></span>
    <span className="sr-only">{isDark ? 'Dark appearance enabled' : 'Light appearance enabled'}</span>
  </button>;
}
