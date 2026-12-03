// Festival theme engine: turns a theme (3 brand colours) into the CSS variables Tailwind reads
// (see tailwind.config.js + index.css :root), applies / removes them, and caches the result so the
// next page load is themed instantly (index.html applies the cache before React starts).
const CACHE_KEY = 'eptomart_theme_v1';
const PREVIEW_KEY = 'eptomart_theme_preview';

const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
export const hexToRgb = (hex) => {
  let h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return Number.isFinite(n) && h.length === 6 ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : null;
};
const mix = (a, b, t) => a.map((v, i) => clamp(v + (b[i] - v) * t));
const WHITE = [255, 255, 255], BLACK = [0, 0, 0];

// 500 = the chosen colour; lighter steps mix toward white, darker toward black.
const STEPS = { 50: ['w', .93], 100: ['w', .84], 200: ['w', .68], 300: ['w', .48], 400: ['w', .24], 500: null, 600: ['b', .12], 700: ['b', .30], 800: ['b', .46], 900: ['b', .60], 950: ['b', .75] };
export function palette(hex, keys = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]) {
  const base = hexToRgb(hex); if (!base) return null;
  const out = {};
  for (const k of keys) { const st = STEPS[k]; out[k] = (st ? mix(base, st[0] === 'w' ? WHITE : BLACK, st[1]) : base).join(' '); }
  return out;
}
// The dark colour is used for headers: 700 is the base itself, lighter above, darker below.
function darkPalette(hex) {
  const base = hexToRgb(hex); if (!base) return null;
  return { 50: mix(base, WHITE, .93), 100: mix(base, WHITE, .8), 200: mix(base, WHITE, .6), 300: mix(base, WHITE, .4), 400: mix(base, WHITE, .22), 500: mix(base, WHITE, .1), 600: mix(base, BLACK, .0), 700: base, 800: mix(base, BLACK, .4), 900: mix(base, BLACK, .7) };
}

/** theme → { '--c-primary-500': '244 148 28', ... , '--app-bg': '#fff' } */
export function themeVars(theme) {
  const vars = {};
  const put = (name, pal) => { if (pal) for (const [k, v] of Object.entries(pal)) vars[`--c-${name}-${k}`] = Array.isArray(v) ? v.join(' ') : v; };
  put('primary', palette(theme.primary));
  put('indigo', palette(theme.accent, [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]));
  put('navy', darkPalette(theme.dark));
  if (theme.secondary) put('green', palette(theme.secondary));
  // single-value variables used by inline-styled components (see var(--brand) etc.)
  if (theme.primary) vars['--brand'] = theme.primary;
  if (theme.secondary) vars['--brand-2'] = theme.secondary;
  if (theme.dark) vars['--nav-bg'] = theme.dark;
  if (theme.pageBg) vars['--app-bg'] = theme.pageBg;
  return vars;
}

let appliedKeys = [];
export function applyTheme(theme) {
  const root = document.documentElement;
  clearTheme();
  if (!theme) return;
  const vars = themeVars(theme);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  appliedKeys = Object.keys(vars);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && theme.dark) meta.setAttribute('content', theme.dark);
  root.setAttribute('data-festival', theme.name || 'on');
}
export function clearTheme() {
  const root = document.documentElement;
  for (const k of appliedKeys) root.style.removeProperty(k);
  appliedKeys = [];
  root.removeAttribute('data-festival');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', '#0B1729');
}

export const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; } };
export const writeCache = (theme) => {
  try {
    if (!theme) { localStorage.removeItem(CACHE_KEY); return; }
    localStorage.setItem(CACHE_KEY, JSON.stringify({ theme, vars: themeVars(theme), at: Date.now() }));
  } catch { /* storage full */ }
};
// Admin preview: applies a theme only in this browser tab until the tab is closed or preview is cleared
export const getPreview = () => { try { return JSON.parse(sessionStorage.getItem(PREVIEW_KEY) || 'null'); } catch { return null; } };
export const setPreview = (theme) => { try { theme ? sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(theme)) : sessionStorage.removeItem(PREVIEW_KEY); } catch { /* ignore */ } };

// ── shared "current theme" so small components (logo, category icons, lights) can decorate themselves ──
import { useEffect, useState } from 'react';
let current = null; const subs = new Set();
export const publishTheme = (t) => { current = t || null; subs.forEach(f => f(current)); };
export function useFestival() {
  const [t, setT] = useState(() => current || getPreview() || readCache()?.theme || null);
  useEffect(() => { subs.add(setT); return () => subs.delete(setT); }, []);
  return t;
}
