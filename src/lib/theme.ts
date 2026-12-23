/** Light is the default. The choice stays on this device. */
export const THEME_KEY = 'massimino_theme';
export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];

/** Runs in <head> before anything is drawn, so a dark page never flashes white. */
export const THEME_SCRIPT = `(function(){var m=matchMedia('(prefers-color-scheme: dark)');function a(){var t='light';try{t=localStorage.getItem('${THEME_KEY}')||t}catch(e){}document.documentElement.classList.toggle('dark',t==='dark'||(t==='system'&&m.matches))}a();m.addEventListener('change',a);addEventListener('storage',a);addEventListener('themechange',a)})()`;

export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY) as Theme | null;
    return stored && THEMES.includes(stored) ? stored : 'light';
  } catch {
    return 'light';
  }
}

export function chooseTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private windows may refuse storage; the page then stays light
  }
  window.dispatchEvent(new Event('themechange'));
}

/** A colour from a chart or a team, used as text: as it is in light mode, lighter in dark mode. */
export const readableColour = (colour: string) => `color-mix(in srgb, ${colour} var(--accent-kept, 100%), white)`;

/** Black or white, whichever reads better on a filled colour. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.18 ? '#0A151D' : '#ffffff';
}
