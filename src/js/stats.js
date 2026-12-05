// All analytics are derived from the user's real records. Nothing is cached or hard-coded.
import { state, kindOf, statuses } from './store.js';
import { today, addDays, diffDays, startOfWeek, monthKey, groupCount, parseDate, toISO, pct, cmp } from './util.js';

export const liveApps = () => state.applications.filter((a) => !a.archived);
const isSubmitted = (a) => kindOf(a) !== 'wishlist';
const appliedOn = (a) => a.appliedDate || (a.createdAt ? toISO(new Date(a.createdAt)) : null);

export function appInterviews(id) {
  return state.interviews.filter((i) => i.appId === id);
}
export function reachedInterview(a) {
  return appInterviews(a.id).length > 0 || ['interview', 'offer', 'accepted'].includes(kindOf(a)) ||
    state.activity.some((x) => x.appId === a.id && x.type === 'status' && x.to && statuses().find((s) => s.id === x.to)?.kind === 'interview');
}

export function upcomingInterviews(limit = Infinity) {
  const t = today();
  return state.interviews
    .filter((i) => i.date >= t && !['Cancelled', 'Not selected'].includes(i.outcome))
    .sort((a, b) => cmp(a.date + (a.time || '99'), b.date + (b.time || '99')))
    .slice(0, limit);
}
export const pendingFollowups = () => state.followups.filter((f) => f.status !== 'done');
export const overdueFollowups = () => pendingFollowups().filter((f) => f.date < today()).sort((a, b) => cmp(a.date, b.date));
export const dueFollowups = () => pendingFollowups().filter((f) => f.date <= today()).sort((a, b) => cmp(a.date, b.date));

export function upcomingDeadlines(days = 30) {
  const t = today();
  const end = addDays(t, days);
  const out = [];
  for (const a of liveApps()) {
    if (['rejected', 'withdrawn', 'accepted'].includes(kindOf(a))) continue;
    // An application deadline only matters until the application has been submitted.
    if (kindOf(a) === 'wishlist' && a.deadline && a.deadline >= t && a.deadline <= end) out.push({ app: a, date: a.deadline, type: 'deadline' });
    if (a.assessmentDate && a.assessmentDate >= t && a.assessmentDate <= end) out.push({ app: a, date: a.assessmentDate, type: 'assessment' });
  }
  return out.sort((a, b) => cmp(a.date, b.date));
}

export function weeklyBuckets(n = 12) {
  const start0 = startOfWeek(today());
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push({ start: addDays(start0, -7 * i), value: 0 });
  for (const a of liveApps().filter(isSubmitted)) {
    const d = appliedOn(a);
    if (!d) continue;
    const ws = startOfWeek(d);
    const b = out.find((x) => x.start === ws);
    if (b) b.value++;
  }
  return out;
}

export function monthBuckets(n = 6) {
  const now = new Date();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: toISO(d).slice(0, 7), date: d, applications: 0, interviews: 0, offers: 0 });
  }
  const find = (iso) => out.find((x) => x.key === monthKey(iso));
  for (const a of liveApps().filter(isSubmitted)) {
    const d = appliedOn(a);
    const b = d && find(d);
    if (b) b.applications++;
    if (['offer', 'accepted'].includes(kindOf(a)) && d) {
      const bb = find(d);
      if (bb) bb.offers++;
    }
  }
  const liveIds = new Set(liveApps().map((a) => a.id));
  for (const i of state.interviews) {
    if (i.appId && !liveIds.has(i.appId)) continue;
    const b = find(i.date);
    if (b) b.interviews++;
  }
  return out;
}

export function periodCounts() {
  const t = today();
  const ws = startOfWeek(t);
  const ms = t.slice(0, 7);
  let week = 0, month = 0;
  for (const a of liveApps().filter(isSubmitted)) {
    const d = appliedOn(a);
    if (!d) continue;
    if (d >= ws && d <= t) week++;
    if (d.startsWith(ms)) month++;
  }
  return { week, month };
}

export function computeStats() {
  const apps = liveApps();
  const submitted = apps.filter(isSubmitted);
  const kinds = (k) => apps.filter((a) => k.includes(kindOf(a)));
  const interviewed = submitted.filter(reachedInterview);
  const offers = kinds(['offer', 'accepted']);
  const rejected = kinds(['rejected']);
  const dates = submitted.map(appliedOn).filter(Boolean).sort();
  let perWeek = 0;
  if (dates.length) {
    const spanDays = Math.max(7, diffDays(dates[0], today()) + 1);
    perWeek = submitted.length / (spanDays / 7);
  }
  // time from application to first interview
  const gaps = [];
  for (const a of submitted) {
    const d = appliedOn(a);
    const ints = appInterviews(a.id).map((i) => i.date).sort();
    if (d && ints.length) {
      const g = diffDays(d, ints[0]);
      if (g >= 0) gaps.push(g);
    }
  }
  const byStatus = statuses().map((s) => ({ label: s.name, value: apps.filter((a) => a.status === s.id).length, color: s.color }));
  const bySource = groupCount(apps, (a) => a.source);
  const byIndustry = groupCount(apps, (a) => a.industry);
  const byLocation = groupCount(apps, (a) => a.location);
  return {
    total: apps.length,
    submitted: submitted.length,
    inProgress: kinds(['applied', 'assessment', 'interview']).length,
    interviewsScheduled: upcomingInterviews().length,
    offers: offers.length,
    rejected: rejected.length,
    followupsDue: dueFollowups().length,
    interviewed: interviewed.length,
    interviewRate: pct(interviewed.length, submitted.length),
    offerRate: pct(offers.length, submitted.length),
    rejectionRate: pct(rejected.length, submitted.length),
    avgPerWeek: perWeek,
    avgDaysToInterview: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    byStatus: byStatus.filter((s) => s.value > 0),
    bySource, byIndustry, byLocation,
  };
}

/** Plain-language patterns found in the user's own data. */
export function computeInsights() {
  const out = [];
  const apps = liveApps();
  const submitted = apps.filter(isSubmitted);
  if (submitted.length < 3) return out;

  const groups = (keyFn) => {
    const m = new Map();
    for (const a of submitted) {
      const k = (keyFn(a) || '').trim();
      if (!k) continue;
      const g = m.get(k) || { label: k, n: 0, iv: 0, offers: 0 };
      g.n++;
      if (reachedInterview(a)) g.iv++;
      if (['offer', 'accepted'].includes(kindOf(a))) g.offers++;
      m.set(k, g);
    }
    return [...m.values()];
  };

  const src = groups((a) => a.source).filter((g) => g.n >= 2).sort((a, b) => b.iv / b.n - a.iv / a.n || b.iv - a.iv);
  if (src.length && src[0].iv > 0) {
    out.push({ icon: 'target', text: `${src[0].label} is your strongest source: ${src[0].iv} of ${src[0].n} applications (${pct(src[0].iv, src[0].n)}%) reached an interview.` });
  }
  const mostSrc = groupCount(submitted, (a) => a.source, '').filter((g) => g.label);
  if (mostSrc.length && mostSrc[0].value >= 3) {
    out.push({ icon: 'chart', text: `Most of your applications (${mostSrc[0].value}) come from ${mostSrc[0].label}.` });
  }
  const wp = groups((a) => a.workplace).filter((g) => g.n >= 2).sort((a, b) => b.iv / b.n - a.iv / a.n);
  if (wp.length > 1 && wp[0].iv / wp[0].n > wp[wp.length - 1].iv / wp[wp.length - 1].n) {
    out.push({ icon: 'building', text: `${wp[0].label} roles convert to interviews best (${pct(wp[0].iv, wp[0].n)}% vs ${pct(wp[wp.length - 1].iv, wp[wp.length - 1].n)}% for ${wp[wp.length - 1].label}).` });
  }
  const t = today();
  const stale = submitted.filter((a) => ['applied'].includes(kindOf(a)) && appliedOn(a) && diffDays(appliedOn(a), t) >= 14 &&
    !state.followups.some((f) => f.appId === a.id));
  if (stale.length) out.push({ icon: 'clock', text: `${stale.length} application${stale.length > 1 ? 's have' : ' has'} had no response for 14+ days and no follow-up planned.`, link: '#/applications?stale=1' });
  const hiPri = apps.filter((a) => a.priority === 'High' && kindOf(a) === 'wishlist');
  if (hiPri.length) out.push({ icon: 'star', text: `${hiPri.length} high-priority role${hiPri.length > 1 ? 's are' : ' is'} still waiting to be applied for.` });
  const s = computeStats();
  if (s.avgDaysToInterview != null) out.push({ icon: 'clock', text: `On average, interviews happen ${s.avgDaysToInterview.toFixed(0)} days after applying.` });
  if (s.interviewed >= 3 && s.offers === 0) out.push({ icon: 'bulb', text: 'You are getting interviews but no offers yet. Review interview feedback and rehearse your STAR examples.' });
  if (s.submitted >= 5 && s.interviewRate < 10) out.push({ icon: 'bulb', text: 'Fewer than 1 in 10 applications reach an interview. Consider tailoring your resume to each posting.' });
  return out;
}

export { parseDate };
