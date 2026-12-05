// In-memory state mirrored to IndexedDB. Every mutation is written to the
// database first, then the in-memory copy is updated (so the UI never shows
// data that failed to persist).
import * as db from './db.js';
import { DEFAULT_STATUSES, DEFAULT_TEMPLATES } from './constants.js';
import { uid, today, isISODate, isEmail, isHttpUrl, norm } from './util.js';

export const state = {
  applications: [], interviews: [], followups: [], documents: [], notes: [], companies: [], events: [], activity: [],
  templates: [], resumes: [], settings: {},
};

export const DEFAULT_SETTINGS = {
  userName: '', weeklyGoal: 5, monthlyGoal: 20, statuses: DEFAULT_STATUSES, seeded: false, lastBackupAt: null,
  quickStartDismissed: false, notify: false, demoLoaded: false, backupReminderDays: 7, backupSnoozeUntil: null,
};

const listeners = new Set();
let pending = false;
export const onChange = (fn) => listeners.add(fn);
export function emit() {
  if (pending) return;
  pending = true;
  queueMicrotask(() => {
    pending = false;
    listeners.forEach((f) => f());
  });
}

export async function loadAll() {
  for (const s of db.DATA_STORES) state[s] = await db.getAll(s);
  const meta = await db.get('meta', 'settings');
  state.settings = { ...DEFAULT_SETTINGS, ...(meta?.value || {}) };
  if (!Array.isArray(state.settings.statuses) || !state.settings.statuses.length) {
    state.settings.statuses = structuredClone(DEFAULT_STATUSES);
  }
  if (!state.settings.seeded) {
    const now = Date.now();
    const tpls = DEFAULT_TEMPLATES.map((t) => ({ ...t, createdAt: now, updatedAt: now }));
    await db.putMany('templates', tpls);
    state.templates = tpls;
    state.settings.seeded = true;
    await db.put('meta', { key: 'settings', value: state.settings });
  }
}

export async function saveSettings(patch = {}, opts = {}) {
  const next = { ...state.settings, ...patch };
  await db.put('meta', { key: 'settings', value: next });
  state.settings = next;
  if (!opts.silent) emit();
}

function upsert(store, rec) {
  const arr = state[store];
  const i = arr.findIndex((r) => r.id === rec.id);
  if (i >= 0) arr[i] = rec;
  else arr.push(rec);
}

export async function save(store, rec, opts = {}) {
  const now = Date.now();
  rec = { ...rec };
  if (!rec.id) {
    rec.id = uid();
    rec.createdAt = now;
  }
  rec.updatedAt = now;
  await db.put(store, rec);
  upsert(store, rec);
  if (!opts.silent) emit();
  return rec;
}

export async function remove(store, id, opts = {}) {
  await db.delMany(store, [id]);
  state[store] = state[store].filter((r) => r.id !== id);
  if (!opts.silent) emit();
}

/** Deletes an application and everything that belongs to it, atomically. */
export async function deleteApplication(id) {
  const ops = [{ store: 'applications', op: 'delete', key: id }];
  const ints = state.interviews.filter((i) => i.appId === id);
  const fus = state.followups.filter((f) => f.appId === id);
  const acts = state.activity.filter((a) => a.appId === id);
  ints.forEach((r) => ops.push({ store: 'interviews', op: 'delete', key: r.id }));
  fus.forEach((r) => ops.push({ store: 'followups', op: 'delete', key: r.id }));
  acts.forEach((r) => ops.push({ store: 'activity', op: 'delete', key: r.id }));
  const docs = state.documents.filter((d) => (d.appIds || []).includes(id));
  const newDocs = docs.map((d) => ({ ...d, appIds: d.appIds.filter((a) => a !== id), updatedAt: Date.now() }));
  newDocs.forEach((d) => ops.push({ store: 'documents', op: 'put', value: d }));
  await db.atomicWrite(ops);
  state.applications = state.applications.filter((a) => a.id !== id);
  state.interviews = state.interviews.filter((i) => i.appId !== id);
  state.followups = state.followups.filter((f) => f.appId !== id);
  state.activity = state.activity.filter((a) => a.appId !== id);
  newDocs.forEach((d) => upsert('documents', d));
  emit();
}

export const deleteCounts = (id) => ({
  interviews: state.interviews.filter((i) => i.appId === id).length,
  followups: state.followups.filter((f) => f.appId === id).length,
});

// ---- Status helpers ---------------------------------------------------------
export const statuses = () => state.settings.statuses;
export const statusById = (id) =>
  statuses().find((s) => s.id === id) || { id, name: id || 'Unknown', color: '#8b8fb3', kind: 'applied' };
export const kindOf = (app) => statusById(app.status).kind;
export const firstStatusOfKind = (kind) => statuses().find((s) => s.kind === kind);
export const getApp = (id) => state.applications.find((a) => a.id === id);
export const appLabel = (a) => (a ? `${a.title} — ${a.company}` : '(deleted application)');

export async function logActivity(appId, type, text, extra = {}) {
  return save('activity', { appId, type, text, ts: Date.now(), ...extra }, { silent: true });
}

export async function changeStatus(appId, toId, note = '') {
  const app = getApp(appId);
  if (!app || app.status === toId) return app;
  const from = statusById(app.status);
  const to = statusById(toId);
  const next = { ...app, status: toId };
  if (to.kind !== 'wishlist' && !next.appliedDate) next.appliedDate = today();
  const saved = await save('applications', next, { silent: true });
  await logActivity(appId, 'status', `Status changed from ${from.name} to ${to.name}${note ? ` — ${note}` : ''}`, {
    from: from.id, to: to.id, note,
  });
  emit();
  return saved;
}

// ---- Validation ---------------------------------------------------------------
const dateErr = (v) => (v && !isISODate(v) ? 'Enter a valid date.' : '');

export function validateApplication(d) {
  const e = {};
  if (!String(d.title || '').trim()) e.title = 'Job title is required.';
  if (!String(d.company || '').trim()) e.company = 'Company name is required.';
  if (d.url && !isHttpUrl(fixUrl(d.url))) e.url = 'Enter a valid web address.';
  if (d.website && !isHttpUrl(fixUrl(d.website))) e.website = 'Enter a valid web address.';
  if (d.contactEmail && !isEmail(d.contactEmail)) e.contactEmail = 'Enter a valid email address.';
  for (const k of ['appliedDate', 'deadline', 'assessmentDate']) if (dateErr(d[k])) e[k] = dateErr(d[k]);
  const nums = ['salaryMin', 'salaryMax', 'expectedSalary', 'offerSalary'];
  for (const k of nums) if (d[k] !== '' && d[k] != null && (isNaN(d[k]) || Number(d[k]) < 0)) e[k] = 'Enter a positive number.';
  if (!e.salaryMin && !e.salaryMax && d.salaryMin !== '' && d.salaryMax !== '' && d.salaryMin != null && d.salaryMax != null &&
      Number(d.salaryMin) > Number(d.salaryMax)) e.salaryMax = 'Maximum must be at least the minimum.';
  return e;
}
export const fixUrl = (u) => {
  u = String(u || '').trim();
  return u && !/^[a-z][a-z0-9+.-]*:/i.test(u) ? 'https://' + u : u;
};

export function validateInterview(d) {
  const e = {};
  if (!String(d.company || '').trim()) e.company = 'Company is required.';
  if (!String(d.title || '').trim()) e.title = 'Job title is required.';
  if (!d.date) e.date = 'Interview date is required.';
  else if (dateErr(d.date)) e.date = dateErr(d.date);
  if (d.time && !/^\d{2}:\d{2}$/.test(d.time)) e.time = 'Enter a valid time.';
  if (d.interviewerContact && /@/.test(d.interviewerContact) && !isEmail(d.interviewerContact)) e.interviewerContact = 'Enter a valid email address.';
  return e;
}
export function validateFollowup(d) {
  const e = {};
  if (!d.appId) e.appId = 'Choose the application this relates to.';
  if (!d.date) e.date = 'Follow-up date is required.';
  else if (dateErr(d.date)) e.date = dateErr(d.date);
  return e;
}

/** Shape check used when importing backups. Returns true if the record is usable. */
const isStr = (v) => typeof v === 'string';
export const RECORD_CHECKS = {
  applications: (r) => isStr(r.title) && isStr(r.company) && (!r.appliedDate || isISODate(r.appliedDate)) && (!r.deadline || isISODate(r.deadline)),
  interviews: (r) => isStr(r.company ?? '') && isStr(r.date) && isISODate(r.date),
  followups: (r) => isISODate(r.date) && isStr(r.appId),
  documents: (r) => isStr(r.name),
  notes: (r) => isStr(r.title ?? '') && isStr(r.body ?? ''),
  companies: (r) => isStr(r.name),
  events: (r) => isStr(r.title) && isISODate(r.date),
  activity: (r) => isStr(r.appId) && isStr(r.text ?? '') && typeof r.ts === 'number',
  templates: (r) => isStr(r.name) && isStr(r.body ?? ''),
  resumes: (r) => isStr(r.name) && isStr(r.fullName ?? '') && ['experience', 'education', 'projects', 'volunteering'].every((k) => Array.isArray(r[k] ?? [])) && isStr(r.awards ?? '') && isStr(r.references ?? ''),
};

/** Keys used to detect duplicates beyond an identical id. */
export const DUP_KEYS = {
  applications: (r) => `${norm(r.company)}|${norm(r.title)}|${r.appliedDate || ''}|${norm(r.refNo)}`,
  interviews: (r) => `${r.appId || norm(r.company)}|${r.date}|${r.time || ''}|${r.stage || ''}`,
  followups: (r) => `${r.appId}|${r.date}|${norm(r.message).slice(0, 80)}`,
  documents: (r) => `${norm(r.name)}|${r.type || ''}|${r.size || 0}`,
  notes: (r) => `${norm(r.title)}|${norm(r.body).slice(0, 120)}`,
  companies: (r) => norm(r.name),
  events: (r) => `${norm(r.title)}|${r.date}`,
  activity: (r) => `${r.appId}|${r.ts}|${r.text}`,
  templates: (r) => norm(r.name),
  resumes: (r) => `${norm(r.name)}|${norm(r.fullName)}|${r.updatedAt || 0}`,
};
