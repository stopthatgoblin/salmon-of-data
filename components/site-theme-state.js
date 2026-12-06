export const preferenceKey = 'salmon-site-theme';
export function readTheme(storage) {
  for (const key of ['salmon-site-theme', 'electricity-theme', 'air-quality-theme']) {
    const value = storage.getItem(key);
    if (value === 'dark' || value === 'light') return value;
  }
  return 'light';
}
export const themeBootstrap = `try{document.documentElement.dataset.siteTheme=(${readTheme.toString()})(localStorage)}catch{document.documentElement.dataset.siteTheme='light'}`;
