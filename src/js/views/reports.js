import { state, kindOf } from '../store.js';
import { esc, pct, fmtDate, today } from '../util.js';
import { icon } from '../icons.js';
import { barChart, hbars, donut } from '../charts.js';
import { pageHeader, emptyState } from '../ui.js';
import { actions } from '../core.js';
import { computeStats, liveApps, reachedInterview, monthBuckets } from '../stats.js';
import { exportApplicationsCSV, exportInterviewsCSV, exportFollowupsCSV } from '../backup.js';
import { toast } from '../ui.js';

function sourceTable() {
  const rows = {};
  for (const a of liveApps().filter((x) => kindOf(x) !== 'wishlist')) {
    const k = (a.source || '').trim() || 'Unspecified';
    const r = (rows[k] ||= { n: 0, iv: 0, off: 0, rej: 0 });
    r.n++;
    if (reachedInterview(a)) r.iv++;
    if (['offer', 'accepted'].includes(kindOf(a))) r.off++;
    if (kindOf(a) === 'rejected') r.rej++;
  }
  const list = Object.entries(rows).sort((a, b) => b[1].n - a[1].n);
  if (!list.length) return '<p class="muted">Submit applications to see source performance.</p>';
  return `<div class="table-wrap"><table class="table"><caption class="sr-only">Source performance</caption><thead><tr><th>Source</th><th>Applications</th><th>Interviews</th><th>Interview rate</th><th>Offers</th><th>Rejections</th></tr></thead><tbody>
    ${list.map(([k, r]) => `<tr><td>${esc(k)}</td><td>${r.n}</td><td>${r.iv}</td><td>${pct(r.iv, r.n)}%</td><td>${r.off}</td><td>${r.rej}</td></tr>`).join('')}</tbody></table></div>`;
}

export function render() {
  const s = computeStats();
  if (!state.applications.length) {
    return `${pageHeader('Reports & analytics')}${emptyState({ ic: 'chart', title: 'No data to report yet', text: 'Reports are calculated from your real applications, interviews and follow-ups.', actions: '<a class="btn btn-primary" href="#/applications">Add applications</a>' })}`;
  }
  const mo = monthBuckets(12);
  const metric = (label, value, sub = '') => `<div class="metric"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  return `${pageHeader('Reports & analytics', 'Every number below is calculated from your own records.',
    `<button class="btn" data-action="exportAllCSV">${icon('download', 18)} Applications CSV</button>
     <button class="btn" data-action="exportInterviewsCSV">Interviews CSV</button><button class="btn" data-action="exportFollowupsCSV">Follow-ups CSV</button>
     <button class="btn btn-primary" data-action="printReport">${icon('print', 18)} Print / Save as PDF</button>`)}
  <div class="print-only print-head"><h1>JobTrack Pro – Job search report</h1><p>Generated ${fmtDate(today())}</p></div>
  <div class="metric-grid">
    ${metric('Total applications', s.total)}
    ${metric('Submitted', s.submitted, 'past “Not yet applied”')}
    ${metric('Average per week', s.avgPerWeek ? s.avgPerWeek.toFixed(1) : '0', 'since first application')}
    ${metric('Interview rate', s.interviewRate + '%', `${s.interviewed} of ${s.submitted}`)}
    ${metric('Offer rate', s.offerRate + '%', `${s.offers} of ${s.submitted}`)}
    ${metric('Rejection rate', s.rejectionRate + '%', `${s.rejected} of ${s.submitted}`)}
    ${metric('Time to first interview', s.avgDaysToInterview == null ? '—' : s.avgDaysToInterview.toFixed(1) + ' days', 'average, application to interview')}
    ${metric('Interviews recorded', state.interviews.length)}
  </div>
  <div class="dash-grid">
    <section class="card span-2"><h2>Monthly application trends <span class="muted small">last 12 months</span></h2>
      ${barChart(mo.map((m) => ({ label: m.date.toLocaleDateString(undefined, { month: 'short' }), values: [m.applications, m.interviews, m.offers] })), [{ name: 'Applications', color: 'var(--accent)' }, { name: 'Interviews', color: 'var(--navy)' }, { name: 'Offers', color: 'var(--green)' }], { aria: 'Monthly trends' })}</section>
    <section class="card"><h2>Status breakdown</h2>${donut(s.byStatus, { center: String(s.total), sub: 'applications' })}</section>
    <section class="card"><h2>Applications by source</h2>${hbars(s.bySource, { limit: 10 })}</section>
    <section class="card"><h2>Applications by industry</h2>${hbars(s.byIndustry, { limit: 10, color: 'var(--navy)' })}</section>
    <section class="card"><h2>Applications by location</h2>${hbars(s.byLocation, { limit: 10, color: 'var(--blue)' })}</section>
    <section class="card span-2"><h2>Source performance</h2>${sourceTable()}</section>
  </div>`;
}
export const title = 'Reports';

actions.exportInterviewsCSV = () => { exportInterviewsCSV(); toast('Interviews exported to CSV.'); };
actions.exportFollowupsCSV = () => { exportFollowupsCSV(); toast('Follow-ups exported to CSV.'); };
actions.printReport = () => window.print();

actions.exportAllCSV = () => { exportApplicationsCSV(state.applications); toast(`Exported ${state.applications.length} applications to CSV.`); };
