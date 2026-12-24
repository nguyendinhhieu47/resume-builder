/**
 * @file theme-bootstrap.ts
 * @description Theme values shared by the server layout and the client hook.
 */

export type Theme = 'light' | 'dark';

export const DEFAULT_THEME: Theme = 'light';

/** The stored choice if it is a theme, else the default. */
export function resolveTheme(saved: string | null): Theme {
  return saved === 'light' || saved === 'dark' ? saved : DEFAULT_THEME;
}

/**
 * Inline script that applies the saved theme before first paint. It runs before any
 * bundle loads, so it restates resolveTheme instead of importing it.
 */
export const THEME_BOOTSTRAP_SCRIPT =
  "try{var t=localStorage.getItem('theme');" +
  `document.documentElement.setAttribute('data-theme',t==='light'||t==='dark'?t:'${DEFAULT_THEME}')}` +
  `catch(e){document.documentElement.setAttribute('data-theme','${DEFAULT_THEME}')}`;
