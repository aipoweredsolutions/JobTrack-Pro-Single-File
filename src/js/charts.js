// Lightweight, dependency-free SVG/HTML charts. Colours come from CSS variables so they follow the theme.
import { esc } from './util.js';

/** Axis maximum that splits into 4 whole-number steps of a "nice" size (1, 2, 5 x 10^n). */
const nice = (max) => {
  const raw = Math.max(1, Math.ceil(max / 4));
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const step = ([1, 2, 3, 4, 5, 10].find((s) => m <= s) || 10) * p;
  return step * 4;
};

export function areaChart(points, { aria = 'Line chart' } = {}) {
  const W = 600, H = 220, L = 34, R = 12, T = 14, B = 30;
  const max = nice(Math.max(1, ...points.map((p) => p.value)));
  const iw = W - L - R, ih = H - T - B;
  const x = (i) => L + (points.length === 1 ? iw / 2 : (i * iw) / (points.length - 1));
  const y = (v) => T + ih - (v / max) * ih;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${T + ih} L${x(0).toFixed(1)},${T + ih} Z`;
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i;
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ch-tick">${Math.round(v)}</text>`;
  }
  const every = Math.ceil(points.length / 6);
  const labels = points.map((p, i) => (i % every === 0 || i === points.length - 1) ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ch-tick">${esc(p.label)}</text>` : '').join('');
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="3.5" class="ch-dot"><title>${esc(p.label)}: ${p.value}</title></circle>`).join('');
  const summary = `${aria}: ` + points.map((p) => `${p.label} ${p.value}`).join(', ');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(summary)}">${grid}<path d="${area}" class="ch-area"/><path d="${line}" class="ch-line"/>${dots}${labels}</svg>`;
}

export function barChart(groups, series, { aria = 'Bar chart' } = {}) {
  // groups: [{label, values:[...]}], series: [{name, color}]
  const W = 600, H = 220, L = 34, R = 8, T = 14, B = 30;
  const max = nice(Math.max(1, ...groups.flatMap((g) => g.values)));
  const iw = W - L - R, ih = H - T - B;
  const gw = iw / groups.length;
  const bw = Math.min(26, (gw * 0.7) / series.length);
  const y = (v) => T + ih - (v / max) * ih;
  let out = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i;
    out += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ch-tick">${Math.round(v)}</text>`;
  }
  groups.forEach((g, gi) => {
    const cx = L + gw * gi + gw / 2;
    g.values.forEach((v, si) => {
      const bx = cx - (bw * series.length) / 2 + si * bw;
      const h = Math.max(v ? 2 : 0, (v / max) * ih);
      out += `<rect x="${bx + 1}" y="${T + ih - h}" width="${bw - 2}" height="${h}" rx="3" style="fill:${series[si].color}"><title>${esc(g.label)} – ${esc(series[si].name)}: ${v}</title></rect>`;
    });
    out += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="ch-tick">${esc(g.label)}</text>`;
  });
  const summary = `${aria}: ` + groups.map((g) => `${g.label} ` + g.values.map((v, i) => `${series[i].name} ${v}`).join(' / ')).join('; ');
  const legend = `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(summary)}">${out}</svg>${legend}`;
}

export function donut(items, { center = '', sub = '', aria = 'Distribution' } = {}) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const R = 70, C = 2 * Math.PI * R;
  let off = 0;
  const segs = items.map((it) => {
    const len = total ? (it.value / total) * C : 0;
    const s = `<circle r="${R}" cx="100" cy="100" fill="none" stroke-width="26" style="stroke:${it.color}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${esc(it.label)}: ${it.value}</title></circle>`;
    off += len;
    return s;
  }).join('');
  const legend = items.map((it) => `<li><i style="background:${it.color}"></i><span>${esc(it.label)}</span><b>${it.value}</b></li>`).join('');
  return `<div class="donut-wrap"><svg viewBox="0 0 200 200" class="donut" role="img" aria-label="${esc(aria + ': ' + items.map((i) => i.label + ' ' + i.value).join(', '))}"><circle r="${R}" cx="100" cy="100" fill="none" stroke-width="26" class="ch-track"/>${segs}<text x="100" y="104" text-anchor="middle" class="donut-n">${esc(center)}</text><text x="100" y="124" text-anchor="middle" class="ch-tick">${esc(sub)}</text></svg><ul class="donut-legend">${legend}</ul></div>`;
}

export function ring(percent, label, { color = 'var(--accent)', sub = '' } = {}) {
  const R = 52, C = 2 * Math.PI * R;
  const p = Math.max(0, Math.min(100, percent));
  return `<div class="ring-wrap"><svg viewBox="0 0 130 130" class="ring" role="img" aria-label="${esc(label)}: ${p}%"><circle cx="65" cy="65" r="${R}" fill="none" stroke-width="12" class="ch-track"/><circle cx="65" cy="65" r="${R}" fill="none" stroke-width="12" stroke-linecap="round" style="stroke:${color}" stroke-dasharray="${(p / 100) * C} ${C}" transform="rotate(-90 65 65)"/><text x="65" y="72" text-anchor="middle" class="ring-n">${p}%</text></svg><div class="ring-label"><b>${esc(label)}</b><span>${esc(sub)}</span></div></div>`;
}

export function hbars(items, { max, color = 'var(--accent)', fmt = (v) => v, limit = 8, empty = 'No data yet.' } = {}) {
  if (!items.length) return `<p class="muted small">${esc(empty)}</p>`;
  const list = items.slice(0, limit);
  const m = max || Math.max(1, ...list.map((i) => i.value));
  return `<ul class="hbars">${list.map((i) => `<li><span class="hb-l" title="${esc(i.label)}">${esc(i.label)}</span><span class="hb-t"><span class="hb-f" style="width:${Math.max(2, (i.value / m) * 100)}%;background:${i.color || color}"></span></span><b>${esc(fmt(i.value))}</b></li>`).join('')}</ul>`;
}

export function progress(value, goal, { label = '' } = {}) {
  const p = goal ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  return `<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(value, goal)}" aria-label="${esc(label)}"><span style="width:${p}%"></span></div>`;
}
