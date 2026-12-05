// Runs before first paint to avoid a light/dark or accent-colour flash.
(function () {
  try {
    var mode = JSON.parse(localStorage.getItem('jt_theme') || '"system"');
    var theme = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    var palette = JSON.parse(localStorage.getItem('jt_palette') || '{}');
    var accent = palette && palette[theme];
    if (typeof accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(accent)) return;
    accent = accent.toLowerCase();
    var toRgb = function (hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); }); };
    var toHex = function (values) { return '#' + values.map(function (v) { return Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0'); }).join(''); };
    var blend = function (hex, target, amount) { var x = toRgb(hex), y = toRgb(target); return toHex(x.map(function (v, i) { return v + (y[i] - v) * amount; })); };
    var a = toRgb(accent), b = toRgb(theme === 'dark' ? '#ffffff' : '#000000');
    var hover = toHex(a.map(function (v, i) { return v + (b[i] - v) * 0.12; }));
    var lum = toRgb(accent).map(function (v) { return v / 255; }).map(function (v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    var y = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
    var text = 1.05 / (y + 0.05) >= (y + 0.05) / 0.05 ? '#ffffff' : '#111827';
    var style = document.documentElement.style;
    style.setProperty('--user-accent', accent);
    style.setProperty('--user-primary', accent);
    style.setProperty('--user-primary-h', hover);
    style.setProperty('--user-on-primary', text);
    style.setProperty('--user-navy', accent);
    style.setProperty('--user-bg', blend(accent, theme === 'dark' ? '#0e1124' : '#ffffff', theme === 'dark' ? 0.88 : 0.94));
    if (theme === 'dark') style.setProperty('--user-surface', blend(accent, '#171b38', 0.9));
    style.setProperty('--user-surface-2', blend(accent, theme === 'dark' ? '#1d2245' : '#f8f7fd', theme === 'dark' ? 0.86 : 0.93));
    style.setProperty('--user-border', blend(accent, theme === 'dark' ? '#2a2f58' : '#e4e2f2', theme === 'dark' ? 0.78 : 0.8));
    style.setProperty('--user-sidebar-1', blend(accent, '#000000', theme === 'dark' ? 0.8 : 0.7));
    style.setProperty('--user-sidebar-2', blend(accent, '#000000', theme === 'dark' ? 0.7 : 0.56));
  } catch (e) {
    // Preferences are optional. CSS defaults apply if storage is unavailable or malformed.
  }
})();
