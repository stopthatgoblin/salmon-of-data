'use client';
import { useEffect, useState } from 'react';
import { preferenceKey, readTheme } from './site-theme-state.js';
export default function SiteTheme() {
  const [theme, setTheme] = useState('light');
  useEffect(() => {
    const update = () => { let value='light'; try { value=readTheme(localStorage); } catch {} document.documentElement.dataset.siteTheme=value; setTheme(value); };
    update();
    const sync = (event: StorageEvent) => { if (event.key === preferenceKey || event.key === null) update(); };
    window.addEventListener('storage',sync);
    return () => window.removeEventListener('storage',sync);
  }, []);
  const dark=theme==='dark';
  return <button type="button" className="theme-toggle" aria-label={dark?'Switch to light mode':'Switch to dark mode'} aria-pressed={dark} title={dark?'Switch to light mode':'Switch to dark mode'} onClick={() => {const value=dark?'light':'dark';try{localStorage.setItem(preferenceKey,value)}catch{}document.documentElement.dataset.siteTheme=value;setTheme(value)}}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.5 11.6A7 7 0 0 1 8.4 3.5a7 7 0 1 0 8.1 8.1Z"/></svg><span>{dark?'Light mode':'Dark mode'}</span><span className="theme-toggle-track" aria-hidden="true"/></button>;
}
