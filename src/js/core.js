// Tiny shared registry so views can declare behaviour without importing each other.
export const actions = {}; // click handlers, referenced by data-action="name"
export const changes = {}; // change handlers, referenced by data-change="name"
export const inputs = {}; // input handlers, referenced by data-input="name"

export const prefs = {
  get(k, d) {
    try {
      const v = localStorage.getItem('jt_' + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('jt_' + k, JSON.stringify(v));
    } catch {
      /* storage may be unavailable; preferences simply won't persist */
    }
  },
  remove(k) {
    try {
      localStorage.removeItem('jt_' + k);
    } catch {
      /* storage may be unavailable; nothing to remove */
    }
  },
};

const HEX = /^#[0-9a-f]{6}$/i;
export const DEFAULT_PALETTE = Object.freeze({ version: 1, light: '#8b7cf6', dark: '#9d8fff' });
export const PALETTE_PRESETS = Object.freeze({
  indigo: { label: 'Indigo', light: '#8b7cf6', dark: '#9d8fff' },
  ocean: { label: 'Ocean', light: '#0ea5e9', dark: '#38bdf8' },
  emerald: { label: 'Emerald', light: '#10b981', dark: '#34d399' },
  rose: { label: 'Rose', light: '#e11d48', dark: '#fb7185' },
  amber: { label: 'Amber', light: '#d97706', dark: '#fbbf24' },
});

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (channels) => '#' + channels.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
function mix(hex, target, amount) {
  const a = rgb(hex), b = rgb(target);
  return toHex(a.map((v, i) => v + (b[i] - v) * amount));
}
function readableText(hex) {
  const channels = rgb(hex).map((v) => v / 255);
  const linear = channels.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  const whiteContrast = 1.05 / (luminance + 0.05);
  const darkContrast = (luminance + 0.05) / 0.05;
  return whiteContrast >= darkContrast ? '#ffffff' : '#111827';
}

/** Return only safe six-digit colour values; malformed saved preferences never affect the UI. */
export function getPalette() {
  const stored = prefs.get('palette', {});
  return {
    version: 1,
    light: HEX.test(stored?.light || '') ? stored.light.toLowerCase() : DEFAULT_PALETTE.light,
    dark: HEX.test(stored?.dark || '') ? stored.dark.toLowerCase() : DEFAULT_PALETTE.dark,
    custom: HEX.test(stored?.light || '') || HEX.test(stored?.dark || ''),
  };
}

export function applyPalette(resolvedTheme) {
  const stored = prefs.get('palette', {});
  const value = stored && HEX.test(stored[resolvedTheme] || '') ? String(stored[resolvedTheme]).toLowerCase() : '';
  const root = document.documentElement.style;
  const names = ['--user-accent', '--user-primary', '--user-primary-h', '--user-on-primary', '--user-navy', '--user-bg', '--user-surface', '--user-surface-2', '--user-border', '--user-sidebar-1', '--user-sidebar-2'];
  for (const name of names) root.removeProperty(name);
  if (!value) return;
  const accent = value;
  const dark = resolvedTheme === 'dark';
  const hover = mix(accent, dark ? '#ffffff' : '#000000', 0.12);
  root.setProperty('--user-accent', accent);
  root.setProperty('--user-primary', accent);
  root.setProperty('--user-primary-h', hover);
  root.setProperty('--user-on-primary', readableText(accent));
  root.setProperty('--user-navy', accent);
  root.setProperty('--user-bg', mix(accent, dark ? '#0e1124' : '#ffffff', dark ? 0.88 : 0.94));
  if (dark) root.setProperty('--user-surface', mix(accent, '#171b38', 0.9)); // light-mode cards stay white
  root.setProperty('--user-surface-2', mix(accent, dark ? '#1d2245' : '#f8f7fd', dark ? 0.86 : 0.93));
  root.setProperty('--user-border', mix(accent, dark ? '#2a2f58' : '#e4e2f2', dark ? 0.78 : 0.8));
  root.setProperty('--user-sidebar-1', mix(accent, '#000000', dark ? 0.8 : 0.7));
  root.setProperty('--user-sidebar-2', mix(accent, '#000000', dark ? 0.7 : 0.56));
}

export function setPalette(palette) {
  const next = {
    version: 1,
    light: HEX.test(palette?.light || '') ? palette.light.toLowerCase() : DEFAULT_PALETTE.light,
    dark: HEX.test(palette?.dark || '') ? palette.dark.toLowerCase() : DEFAULT_PALETTE.dark,
  };
  prefs.set('palette', next);
  applyTheme();
}

export function resetPalette() {
  prefs.remove('palette');
  applyTheme();
}
export const go = (hash) => {
  if (location.hash === hash) window.dispatchEvent(new Event('jt:rerender'));
  else location.hash = hash;
};
export const rerender = () => window.dispatchEvent(new Event('jt:rerender'));


export function applyTheme(mode = prefs.get('theme', 'system')) {
  const dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const resolvedTheme = dark ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolvedTheme;
  document.documentElement.dataset.themeMode = mode;
  applyPalette(resolvedTheme);
  const m = document.querySelector('meta[name=theme-color]');
  if (m) {
    const saved = prefs.get('palette', {});
    const accent = saved && HEX.test(saved[resolvedTheme] || '') ? String(saved[resolvedTheme]).toLowerCase() : '';
    m.content = accent || (dark ? '#0f1226' : '#2a3170');
  }
}
export function setTheme(mode) {
  prefs.set('theme', mode);
  applyTheme(mode);
}
