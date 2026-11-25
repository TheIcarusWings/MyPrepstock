// SPDX-License-Identifier: GPL-3.0-only
// Runs synchronously from <head>, before first paint and before the app bundle loads.
// Reads the appearance mirror kept by src/ui/theme/appearance.ts (docs/architecture.md 11.4, 12.2)
// and sets the theme class, color-scheme and theme-color on <html>. Keep in step with appearance.ts.
(function () {
  var root = document.documentElement;
  var appearance = 'system';
  try {
    var stored = window.localStorage.getItem('mp.appearance');
    if (stored === 'light' || stored === 'dark') appearance = stored;
  } catch (_e) {
    /* storage blocked: System */
  }
  var systemDark = false;
  try {
    systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (_e) {
    /* no matchMedia: light */
  }
  var dark = appearance === 'dark' || (appearance === 'system' && systemDark);
  if (appearance === 'light') root.classList.add('theme-light');
  if (appearance === 'dark') root.classList.add('theme-dark');
  root.style.colorScheme = appearance === 'system' ? 'light dark' : appearance;
  var bg = dark ? '#0E1412' : '#EEF1EF';
  // The page background before the stylesheet loads: no white flash after the splash (T20).
  root.style.backgroundColor = bg;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bg);
  try {
    var lang = window.localStorage.getItem('mp.language');
    if (lang === 'en' || lang === 'pt-PT') root.setAttribute('lang', lang);
  } catch (_e) {
    /* keep the default */
  }
})();
