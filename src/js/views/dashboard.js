import { state, getApp, saveSettings, statusById } from '../store.js';
import { esc, fmtDate, fmtTime, relDate, today, addDays, fmtDateTime, diffDays } from '../util.js';
import { icon } from '../icons.js';
import { areaChart, barChart, donut, ring, hbars, progress } from '../charts.js';
import { field, formModal, toast, pageHeader, emptyState, statusBadge, avatar, priorityBadge } from '../ui.js';
import { actions } from '../core.js';
import { computeStats, computeInsights, liveApps, upcomingInterviews, dueFollowups, upcomingDeadlines, weeklyBuckets, monthBuckets, periodCounts } from '../stats.js';
import { loadDemo } from '../seed.js';

const DAY = 86400000;

function card(ic, n, label, href, tone) {
  return `<a class="stat-card tone-${tone}" href="${href}"><span class="stat-ic">${icon(ic, 22)}</span><span class="stat-n">${n}</span><span class="stat-l">${label}</span></a>`;
}

function quickStart() {
  const s = state.settings;
  const steps = [
    ['Add your first application', state.applications.length > 0, '<button class="btn btn-sm btn-primary" data-action="wizard">Start</button>'],
    ['Record an interview', state.interviews.length > 0, '<button class="btn btn-sm" data-action="addInterview">Add</button>'],
    ['Schedule a follow-up', state.followups.length > 0, '<button class="btn btn-sm" data-action="addFollowup">Schedule</button>'],
    ['Set your weekly goal', !!s.goalsSet, '<button class="btn btn-sm" data-action="editGoals">Set goal</button>'],
    ['Save your first backup', !!s.lastBackupAt, '<a class="btn btn-sm" href="#/settings">Open backup</a>'],
  ];
  const done = steps.filter((x) => x[1]).length;
  if (s.quickStartDismissed || done === steps.length) return '';
  return `<section class="card quickstart"><div class="card-head"><div><h2>Quick start</h2><p class="muted small">${done} of ${steps.length} complete</p></div>
    <button class="btn btn-sm btn-ghost" data-action="dismissQuick">Dismiss</button></div>${progress(done, steps.length, { label: 'Quick start progress' })}
    <ul class="checklist">${steps.map(([t, ok, act]) => `<li class="${ok ? 'done' : ''}"><span class="tick" aria-hidden="true">${ok ? icon('check', 14) : ''}</span><span class="grow">${t}${ok ? '<span class="sr-only"> (done)</span>' : ''}</span>${ok ? '' : act}</li>`).join('')}</ul></section>`;
}

function list(items, empty) {
  return items.length ? `<ul class="mini-list">${items.join('')}</ul>` : `<p class="muted">${empty}</p>`;
}

export function render() {
  const apps = liveApps();
  const name = state.settings.userName;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const head = pageHeader(`${greet}${name ? ', ' + name.split(' ')[0] : ''}`, `${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} · Take control of your job search.`,
    `<button class="btn" data-action="addInterview">${icon('plus', 18)} Interview</button><button class="btn btn-primary" data-action="newApp">${icon('plus', 18)} Add application</button>`);

  if (!state.applications.length) {
    return `${head}<div class="card hero-empty"><div class="hero-art">${icon('rocket', 56)}</div>
      <h2>Let’s set up your job search</h2><p class="muted">Track every application, interview and follow-up in one private file that works without internet. Add your first application, or explore with sample data you can remove with one click.</p>
      <div class="empty-actions"><button class="btn btn-primary btn-lg" data-action="wizard">${icon('rocket', 20)} Add my first application</button>
      ${state.settings.demoLoaded ? '' : `<button class="btn btn-lg" data-action="loadDemo">${icon('star', 20)} Explore with sample data</button>`}
      <a class="btn btn-lg btn-ghost" href="#/settings">Restore a backup</a></div></div>${quickStart()}`;
  }

  const s = computeStats();
  const t = today();
  const upI = upcomingInterviews(5);
  const due = dueFollowups();
  const dl = upcomingDeadlines(14).slice(0, 5);
  const recent = [...apps].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 5);
  const acts = [...state.activity].filter((a) => getApp(a.appId)).sort((a, b) => b.ts - a.ts).slice(0, 7);
  const pc = periodCounts();
  const wk = weeklyBuckets(12).map((b) => ({ label: new Date(b.start + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), value: b.value }));
  const mo = monthBuckets(6);
  const insights = computeInsights();
  const soon = upcomingInterviews().filter((i) => i.date <= addDays(t, 2));
  const goalW = state.settings.weeklyGoal, goalM = state.settings.monthlyGoal;

  return `${head}
  ${due.length ? `<div class="banner banner-warn" role="status">${icon('bell', 22)}<div><b>${due.length} follow-up${due.length > 1 ? 's' : ''} need${due.length > 1 ? '' : 's'} attention.</b> ${due.some((f) => f.date < t) ? 'Some are overdue.' : ''}</div><a class="btn btn-sm" href="#/followups">Review</a></div>` : ''}
  ${soon.length ? `<div class="banner banner-info" role="status">${icon('calendar', 22)}<div><b>Upcoming interview${soon.length > 1 ? 's' : ''}:</b> ${esc(soon[0].company)} ${relDate(soon[0].date).toLowerCase()}${soon[0].time ? ' at ' + fmtTime(soon[0].time) : ''}${soon.length > 1 ? ` and ${soon.length - 1} more` : ''}.</div><a class="btn btn-sm" href="#/interviews">View</a></div>` : ''}
  ${quickStart()}
  <div class="stat-grid">
    ${card('briefcase', s.total, 'Total applications', '#/applications', 'navy')}
    ${card('clock', s.inProgress, 'In progress', '#/applications?kind=applied,assessment,interview', 'blue')}
    ${card('chat', s.interviewsScheduled, 'Interviews scheduled', '#/interviews', 'violet')}
    ${card('star', s.offers, 'Offers received', '#/applications?kind=offer,accepted', 'green')}
    ${card('x', s.rejected, 'Rejected', '#/applications?kind=rejected', 'red')}
    ${card('bell', s.followupsDue, 'Follow-ups due', '#/followups', 'amber')}
  </div>
  <div class="dash-grid">
    <section class="card"><div class="card-head"><h2>Job search goals</h2><button class="btn btn-sm btn-ghost" data-action="editGoals">${icon('edit', 15)} Edit</button></div>
      <div class="goal"><div class="goal-top"><span>This week</span><b>${pc.week} / ${goalW}</b></div>${progress(pc.week, goalW, { label: 'Weekly application goal' })}</div>
      <div class="goal"><div class="goal-top"><span>This month</span><b>${pc.month} / ${goalM}</b></div>${progress(pc.month, goalM, { label: 'Monthly application goal' })}</div>
      <p class="muted small">${pc.week >= goalW ? 'Weekly goal reached. Great work!' : `${goalW - pc.week} more application${goalW - pc.week === 1 ? '' : 's'} to hit this week’s goal.`}</p></section>
    <section class="card"><h2>Interview conversion</h2>${ring(s.interviewRate, 'Interview rate', { color: 'var(--violet)', sub: `${s.interviewed} of ${s.submitted} submitted` })}</section>
    <section class="card"><h2>Application success</h2>${ring(s.offerRate, 'Offer rate', { color: 'var(--green)', sub: `${s.offers} offer${s.offers === 1 ? '' : 's'} from ${s.submitted} submitted` })}</section>
    <section class="card span-2"><h2>Applications over time <span class="muted small">last 12 weeks</span></h2>${areaChart(wk, { aria: 'Applications per week' })}</section>
    <section class="card"><h2>Status distribution</h2>${donut(s.byStatus, { center: String(s.total), sub: 'applications', aria: 'Applications by status' })}</section>
    <section class="card span-2"><h2>Monthly activity <span class="muted small">last 6 months</span></h2>${barChart(mo.map((m) => ({ label: m.date.toLocaleDateString(undefined, { month: 'short' }), values: [m.applications, m.interviews] })), [{ name: 'Applications', color: 'var(--accent)' }, { name: 'Interviews', color: 'var(--navy)' }], { aria: 'Monthly activity' })}</section>
    <section class="card"><h2>Application sources</h2>${hbars(s.bySource, { limit: 6 })}</section>
    <section class="card"><div class="card-head"><h2>Recently added</h2><a href="#/applications" class="small">View all</a></div>${list(recent.map((a) => `<li class="mini-item">${avatar(a.company)}<div class="grow"><a class="app-link" href="#/applications/${a.id}">${esc(a.title)}</a><div class="muted small">${esc(a.company)}</div></div>${statusBadge(a.status)}</li>`), 'Nothing added yet.')}</section>
    <section class="card"><div class="card-head"><h2>Upcoming interviews</h2><a href="#/interviews" class="small">View all</a></div>${list(upI.map((i) => `<li class="mini-item"><div class="date-chip"><b>${fmtDate(i.date, { day: 'numeric' })}</b><span>${fmtDate(i.date, { month: 'short' })}</span></div><div class="grow"><button class="link-btn" data-action="editInterview" data-id="${i.id}">${esc(i.company)}</button><div class="muted small">${esc(i.stage)}${i.time ? ' · ' + fmtTime(i.time) : ''} · ${relDate(i.date)}</div></div></li>`), 'No interviews scheduled.')}</section>
    <section class="card"><div class="card-head"><h2>Follow-ups needing attention</h2><a href="#/followups" class="small">View all</a></div>${list(due.slice(0, 5).map((f) => { const a = getApp(f.appId); return `<li class="mini-item"><button class="check-btn" data-action="toggleFollowup" data-id="${f.id}" aria-label="Mark follow-up done"></button><div class="grow"><button class="link-btn" data-action="editFollowup" data-id="${f.id}">${esc(a ? a.company : 'Follow-up')}</button><div class="small ${f.date < t ? 'text-danger' : 'muted'}">${esc(f.subject || '')} · ${relDate(f.date)}</div></div></li>`; }), 'You are all caught up.')}</section>
    <section class="card"><div class="card-head"><h2>Upcoming deadlines</h2><a href="#/calendar" class="small">Calendar</a></div>${list(dl.map((d) => `<li class="mini-item">${avatar(d.app.company)}<div class="grow"><a class="app-link" href="#/applications/${d.app.id}">${esc(d.app.title)}</a><div class="small ${diffDays(t, d.date) <= 3 ? 'text-danger' : 'muted'}">${d.type === 'assessment' ? 'Assessment' : 'Apply by'} ${fmtDate(d.date, { month: 'short', day: 'numeric' })} · ${relDate(d.date)}</div></div></li>`), 'No deadlines in the next 14 days.')}</section>
    <section class="card span-2"><h2>Recent activity</h2>${acts.length ? `<ol class="timeline">${acts.map((x) => { const a = getApp(x.appId); return `<li><span class="dot ${esc(x.type)}"></span><div>${esc(x.text)} <a href="#/applications/${x.appId}">${esc(a.company)}</a><div class="muted small">${fmtDateTime(x.ts)}</div></div></li>`; }).join('')}</ol>` : '<p class="muted">Activity will appear here as you work.</p>'}</section>
    <section class="card span-2"><h2>${icon('bulb', 20)} Insights</h2>${insights.length ? `<ul class="insights">${insights.map((i) => `<li>${icon(i.icon, 18)}<span>${esc(i.text)}${i.link ? ` <a href="${i.link}">Review</a>` : ''}</span></li>`).join('')}</ul>` : '<p class="muted">Insights appear once you have tracked a few submitted applications (3 or more).</p>'}</section>
  </div>
  `;
}
export const title = 'Dashboard';

actions.dismissQuick = async () => { await saveSettings({ quickStartDismissed: true }); };
actions.loadDemo = async (el) => {
  el.disabled = true;
  try {
    const n = await loadDemo();
    toast(`Loaded ${n} sample applications. Remove them anytime in Settings.`);
  } catch (e) {
    console.error(e);
    toast('Could not load sample data.', 'error');
    el.disabled = false;
  }
};
actions.editGoals = () => formModal({
  title: 'Job search goals', size: 'sm', submitText: 'Save goals',
  body: `<p class="muted">Goals count applications submitted (status past “Not yet applied”).</p>
    ${field({ label: 'Applications per week', name: 'weeklyGoal', type: 'number', value: state.settings.weeklyGoal, attrs: 'min="1" max="500"' })}
    ${field({ label: 'Applications per month', name: 'monthlyGoal', type: 'number', value: state.settings.monthlyGoal, attrs: 'min="1" max="2000"' })}`,
  onSubmit: async (d) => {
    const e = {};
    const w = Number(d.weeklyGoal), m = Number(d.monthlyGoal);
    if (!Number.isInteger(w) || w < 1) e.weeklyGoal = 'Enter a whole number of 1 or more.';
    if (!Number.isInteger(m) || m < 1) e.monthlyGoal = 'Enter a whole number of 1 or more.';
    if (Object.keys(e).length) return e;
    await saveSettings({ weeklyGoal: w, monthlyGoal: m, goalsSet: true });
    toast('Goals saved.');
  },
});
