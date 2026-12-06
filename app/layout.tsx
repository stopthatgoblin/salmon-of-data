import type { Metadata } from 'next';
import './globals.css';
import '../components/site-theme.css';
import SiteTheme from '../components/site-theme';
import { themeBootstrap } from '../components/site-theme-state.js';
export const metadata: Metadata = { title: { default: 'Salmon of Data - Follow the evidence', template: '%s | Salmon of Data' }, description: 'Independent data trackers by Peter Donaghy. Test emerging hypotheses against open evidence, from El Niño and food prices to AI and work.' };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeBootstrap}} /></head><body><a className="skip-link" href="#content">Skip to content</a><header className="site-header wrap"><a href="/" className="wordmark" aria-label="Salmon of Data home">Salmon<span>of</span>Data<span className="brand-dot">.</span></a><nav aria-label="Main navigation"><a href="/#trackers">Trackers</a><a href="/#dashboards">Dashboards</a><a href="/#calendar">Data calendar</a><a href="/blog/">Blog</a><a href="/#about">About</a><SiteTheme /></nav></header><div id="content">{children}</div><footer className="site-footer wrap"><a className="footer-brand" href="/">Salmon of Data.</a><span>© {new Date().getUTCFullYear()} Peter Donaghy</span></footer></body></html>; }
