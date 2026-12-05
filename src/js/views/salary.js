import { state, kindOf } from '../store.js';
import { esc, fmtMoney, cmp } from '../util.js';
import { icon } from '../icons.js';
import { pageHeader, emptyState, statusBadge, avatar } from '../ui.js';
import { liveApps } from '../stats.js';

const n = (v) => (v === '' || v == null || isNaN(v) ? null : Number(v));
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function render() {
  const apps = liveApps().filter((a) => n(a.salaryMin) || n(a.salaryMax) || n(a.expectedSalary) || n(a.offerSalary));
  if (!apps.length) {
    return `${pageHeader('Salary tracker', 'Compare salary ranges, expectations and offers.')}${emptyState({ ic: 'dollar', title: 'No salary data yet', text: 'Add a salary range, your expected salary or an offer amount to any application and compare them here.', actions: '<a class="btn btn-primary" href="#/applications">Go to applications</a>' })}`;
  }
  const byCur = {};
  for (const a of apps) (byCur[a.currency || 'USD'] ||= []).push(a);
  const groups = Object.entries(byCur).sort((a, b) => b[1].length - a[1].length).map(([cur, list]) => {
    const vals = list.flatMap((a) => [n(a.salaryMin), n(a.salaryMax), n(a.expectedSalary), n(a.offerSalary)]).filter((v) => v != null);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const span = hi - lo || 1;
    const pos = (v) => ((v - lo) / span) * 94 + 3;
    const offers = list.map((a) => n(a.offerSalary)).filter((v) => v != null);
    const best = offers.length ? Math.max(...offers) : null;
    const mids = list.map((a) => (n(a.salaryMin) != null && n(a.salaryMax) != null ? (n(a.salaryMin) + n(a.salaryMax)) / 2 : n(a.salaryMax) ?? n(a.salaryMin))).filter((v) => v != null);
    const exp = list.map((a) => n(a.expectedSalary)).filter((v) => v != null);
    const sorted = [...list].sort((a, b) => cmp(n(b.offerSalary) ?? n(b.salaryMax) ?? 0, n(a.offerSalary) ?? n(a.salaryMax) ?? 0));
    return `<section class="card"><div class="card-head"><h2>${esc(cur)} <span class="muted small">${list.length} role${list.length > 1 ? 's' : ''}</span></h2></div>
      <div class="stat-row"><div><span>Average advertised</span><b>${fmtMoney(avg(mids), cur)}</b></div><div><span>Average expected</span><b>${fmtMoney(avg(exp), cur)}</b></div><div><span>Offers received</span><b>${offers.length}</b></div><div><span>Highest offer</span><b>${best ? fmtMoney(best, cur) : '—'}</b></div></div>
      <div class="legend"><span><i class="lg-range"></i>Advertised range</span><span><i class="lg-exp"></i>Your expectation</span><span><i class="lg-offer"></i>Offer</span></div>
      <ul class="rng-list">${sorted.map((a) => {
        const mn = n(a.salaryMin), mx = n(a.salaryMax), ex = n(a.expectedSalary), of = n(a.offerSalary);
        const a1 = mn ?? mx, a2 = mx ?? mn;
        const diff = of != null && ex ? Math.round(((of - ex) / ex) * 100) : null;
        const desc = `${a.title} at ${a.company}. ${a1 != null ? `Range ${fmtMoney(a1, cur)} to ${fmtMoney(a2, cur)}. ` : ''}${ex != null ? `Expected ${fmtMoney(ex, cur)}. ` : ''}${of != null ? `Offer ${fmtMoney(of, cur)}.` : ''}`;
        return `<li class="rng-row"><div class="rng-name">${avatar(a.company)}<div><a class="app-link" href="#/applications/${a.id}">${esc(a.title)}</a><div class="muted small">${esc(a.company)} · ${statusBadge(a.status)}</div></div></div>
          <div class="rng" role="img" aria-label="${esc(desc)}">${a1 != null ? `<span class="rng-bar" style="left:${pos(a1)}%;width:${Math.max(1.5, pos(a2) - pos(a1))}%"></span>` : ''}${ex != null ? `<i class="rng-exp" style="left:${pos(ex)}%"></i>` : ''}${of != null ? `<i class="rng-offer" style="left:${pos(of)}%"></i>` : ''}</div>
          <div class="rng-vals small"><span>${a1 != null ? `${fmtMoney(a1, cur)}${a2 !== a1 ? ' – ' + fmtMoney(a2, cur) : ''}` : '—'}</span>${ex != null ? `<span class="muted">Expect ${fmtMoney(ex, cur)}</span>` : ''}${of != null ? `<b>Offer ${fmtMoney(of, cur)}${diff != null ? ` (${diff >= 0 ? '+' : ''}${diff}% vs expected)` : ''}</b>` : ''}</div></li>`;
      }).join('')}</ul></section>`;
  });
  return `${pageHeader('Salary tracker', 'Compare advertised ranges, your expectations and offers. Currencies are never converted, so each is shown separately.')}<div class="stack">${groups.join('')}</div>`;
}
export const title = 'Salary tracker';
