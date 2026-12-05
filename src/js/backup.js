// JSON backup / restore (non-destructive merge by default) and CSV exports.
import * as db from './db.js';
import { state, loadAll, saveSettings, emit, statusById, RECORD_CHECKS, DUP_KEYS, DEFAULT_SETTINGS } from './store.js';
import { APP_VERSION } from './constants.js';
import { blobToBase64, base64ToBlob, download, toCSV, today } from './util.js';

export const BACKUP_FORMAT = 'jobtrack-pro-backup';
export const BACKUP_VERSION = 1;
const ORDER = ['applications', 'companies', 'interviews', 'followups', 'documents', 'notes', 'events', 'activity', 'templates', 'resumes'];
export const STORE_LABELS = {
  applications: 'Applications', companies: 'Companies', interviews: 'Interviews', followups: 'Follow-ups', documents: 'Documents',
  notes: 'Notes', events: 'Career events', activity: 'Activity log', templates: 'Email templates', resumes: 'Resumes',
};

export async function buildBackup({ includeFiles = true } = {}) {
  const data = {};
  for (const s of ORDER) {
    data[s] = [];
    for (const r of state[s]) {
      const { blob, ...rest } = r;
      if (s === 'documents' && blob && includeFiles) {
        rest.blobData = { mime: blob.type, base64: await blobToBase64(blob) };
      }
      data[s].push(rest);
    }
  }
  return {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, appVersion: APP_VERSION, exportedAt: new Date().toISOString(),
    counts: Object.fromEntries(ORDER.map((s) => [s, data[s].length])),
    settings: state.settings, data,
  };
}

export async function exportBackup(opts) {
  const b = await buildBackup(opts);
  download(`jobtrack-pro-backup-${today()}.json`, JSON.stringify(b, null, 1), 'application/json');
  await saveSettings({ lastBackupAt: Date.now(), backupSnoozeUntil: null });
  return b.counts;
}

export function parseBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { error: 'This file is not valid JSON. Choose a JobTrack Pro backup (.json).' };
  }
  if (!obj || obj.format !== BACKUP_FORMAT) return { error: 'This file is not a JobTrack Pro backup.' };
  if (typeof obj.version !== 'number' || obj.version > BACKUP_VERSION) {
    return { error: 'This backup was created by a newer version of JobTrack Pro. Please update the app first.' };
  }
  if (!obj.data || typeof obj.data !== 'object') return { error: 'The backup file contains no data.' };
  return { backup: obj };
}

/**
 * Work out what an import would do without touching the database.
 * mode 'merge': only new records are added; anything already present is skipped, never overwritten.
 * mode 'replace': everything is replaced by the file's contents.
 */
export function analyzeImport(backup, mode = 'merge') {
  const rep = {};
  const idMap = {};
  const appKeyToId = new Map();
  const ids = {}, keys = {};
  for (const s of ORDER) {
    ids[s] = new Set();
    keys[s] = new Set();
    if (mode === 'merge') {
      for (const r of state[s]) {
        ids[s].add(r.id);
        keys[s].add(DUP_KEYS[s](r));
        if (s === 'applications') appKeyToId.set(DUP_KEYS[s](r), r.id);
      }
    }
  }
  const fresh = {};
  for (const s of ORDER) {
    const list = Array.isArray(backup.data[s]) ? backup.data[s] : [];
    const r = (rep[s] = { total: list.length, invalid: 0, duplicates: 0, added: 0 });
    fresh[s] = [];
    for (const raw of list) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) { r.invalid++; continue; }
      let rec = { ...raw };
      try {
        if (!RECORD_CHECKS[s](rec)) { r.invalid++; continue; }
      } catch { r.invalid++; continue; }
      if (rec.appId && idMap[rec.appId]) rec.appId = idMap[rec.appId];
      if (s === 'documents') rec.appIds = (Array.isArray(rec.appIds) ? rec.appIds : []).map((a) => idMap[a] || a);
      if (s === 'resumes') rec.appIds = (Array.isArray(rec.appIds) ? rec.appIds : []).map((a) => idMap[a] || a);
      const key = DUP_KEYS[s](rec);
      if (ids[s].has(rec.id) || keys[s].has(key)) {
        r.duplicates++;
        if (s === 'applications') idMap[raw.id] = appKeyToId.get(key) || raw.id;
        continue;
      }
      ids[s].add(rec.id);
      keys[s].add(key);
      if (s === 'applications') {
        appKeyToId.set(key, rec.id);
        idMap[raw.id] = rec.id;
      }
      fresh[s].push(rec);
    }
  }
  // Orphan protection: children must point at an application that will exist.
  const appIds = new Set([...(mode === 'merge' ? state.applications.map((a) => a.id) : []), ...fresh.applications.map((a) => a.id)]);
  for (const s of ['interviews', 'followups', 'activity']) {
    const before = fresh[s].length;
    fresh[s] = fresh[s].filter((r) => (s === 'interviews' && !r.appId) || appIds.has(r.appId));
    const dropped = before - fresh[s].length;
    rep[s].invalid += dropped;
  }
  fresh.documents.forEach((d) => (d.appIds = d.appIds.filter((a) => appIds.has(a))));
  fresh.resumes.forEach((r) => (r.appIds = (Array.isArray(r.appIds) ? r.appIds : []).filter((a) => appIds.has(a))));
  for (const s of ORDER) rep[s].added = fresh[s].length;
  return { rep, fresh, mode, totalAdded: ORDER.reduce((n, s) => n + fresh[s].length, 0), idMap };
}

export async function applyImport(backup, analysis) {
  const { fresh, mode } = analysis;
  const ops = [];
  if (mode === 'replace') ORDER.forEach((s) => ops.push({ store: s, op: 'clear' }));
  for (const s of ORDER) {
    for (const r of fresh[s]) {
      const rec = { ...r };
      if (s === 'documents' && rec.blobData) {
        try {
          rec.blob = base64ToBlob(rec.blobData.base64, rec.blobData.mime);
        } catch { /* ignore broken attachment, keep the reference */ }
        delete rec.blobData;
      }
      ops.push({ store: s, op: 'put', value: rec });
    }
  }
  // Settings: never overwrite on merge, but make sure every status used by imported apps exists.
  let settings = { ...state.settings };
  const incoming = backup.settings || {};
  if (mode === 'replace') {
    settings = { ...DEFAULT_SETTINGS, ...incoming, seeded: fresh.templates.length > 0 ? true : false };
  } else if (Array.isArray(incoming.statuses)) {
    const have = new Set(settings.statuses.map((s) => s.id));
    const add = incoming.statuses.filter((s) => s && s.id && s.name && !have.has(s.id));
    if (add.length) settings.statuses = [...settings.statuses, ...add];
  }
  if (!Array.isArray(settings.statuses) || !settings.statuses.length) settings.statuses = DEFAULT_SETTINGS.statuses;
  const known = new Set(settings.statuses.map((s) => s.id));
  for (const a of fresh.applications) {
    if (a.status && !known.has(a.status)) {
      known.add(a.status);
      settings.statuses = [...settings.statuses, { id: a.status, name: a.status, color: '#8b8fb3', kind: 'applied' }];
    }
  }
  ops.push({ store: 'meta', op: 'put', value: { key: 'settings', value: settings } });
  await db.atomicWrite(ops);
  await loadAll();
  emit();
}

export async function clearEverything() {
  await db.clearStores();
  await loadAll(); // re-creates default settings + templates
  emit();
}

// ---- CSV exports ---------------------------------------------------------------
const appCols = [
  { label: 'Job Title', key: 'title' }, { label: 'Company', key: 'company' }, { label: 'Company Website', key: 'website' },
  { label: 'Location', key: 'location' }, { label: 'Employment Type', key: 'empType' }, { label: 'Workplace', key: 'workplace' },
  { label: 'Salary Min', key: 'salaryMin' }, { label: 'Salary Max', key: 'salaryMax' }, { label: 'Currency', key: 'currency' },
  { label: 'Expected Salary', key: 'expectedSalary' }, { label: 'Offer Salary', key: 'offerSalary' },
  { label: 'Status', get: (a) => statusById(a.status).name }, { label: 'Source', key: 'source' }, { label: 'Priority', key: 'priority' },
  { label: 'Industry', key: 'industry' }, { label: 'Date Applied', key: 'appliedDate' }, { label: 'Deadline', key: 'deadline' },
  { label: 'Assessment Date', key: 'assessmentDate' }, { label: 'Job URL', key: 'url' }, { label: 'Reference #', key: 'refNo' },
  { label: 'Contact', key: 'contactName' }, { label: 'Contact Email', key: 'contactEmail' }, { label: 'Contact Phone', key: 'contactPhone' },
  { label: 'Recruiter', key: 'recruiter' }, { label: 'Archived', get: (a) => (a.archived ? 'Yes' : 'No') },
  { label: 'Notes', key: 'notes' }, { label: 'Created', get: (a) => new Date(a.createdAt || 0).toISOString().slice(0, 10) },
];
export const applicationsCSV = (rows = state.applications) => toCSV(rows, appCols);
export function exportApplicationsCSV(rows) {
  download(`jobtrack-applications-${today()}.csv`, applicationsCSV(rows), 'text/csv;charset=utf-8');
}
export function exportInterviewsCSV() {
  const cols = ['company', 'title', 'date', 'time', 'timezone', 'stage', 'format', 'location', 'interviewerName', 'interviewerContact', 'outcome', 'feedback']
    .map((k) => ({ label: k, key: k }));
  download(`jobtrack-interviews-${today()}.csv`, toCSV(state.interviews, cols), 'text/csv;charset=utf-8');
}
export function exportFollowupsCSV() {
  const cols = [
    { label: 'company', get: (f) => state.applications.find((a) => a.id === f.appId)?.company || '' },
    { label: 'title', get: (f) => state.applications.find((a) => a.id === f.appId)?.title || '' },
    { label: 'date', key: 'date' }, { label: 'status', key: 'status' }, { label: 'subject', key: 'subject' }, { label: 'message', key: 'message' },
  ];
  download(`jobtrack-followups-${today()}.csv`, toCSV(state.followups, cols), 'text/csv;charset=utf-8');
}

// ---- Backup reminder -------------------------------------------------------------
const DAY = 86400000;
const USER_STORES = ['applications', 'interviews', 'followups', 'documents', 'notes', 'companies', 'events', 'resumes'];

/**
 * Decides whether to remind the user to back up. Rules:
 *  - off when the interval is 0 or the reminder is snoozed;
 *  - never nags about sample data: only the user's own records count;
 *  - never backed up: remind once they have 1+ application older than a day, or 5+ records;
 *  - backed up before: remind when the interval has passed AND something changed since.
 * Returns null, or { reason: 'never' | 'stale', days, changes }.
 */
export function backupReminder(now = Date.now()) {
  const s = state.settings;
  const every = Number(s.backupReminderDays ?? 7);
  if (!every || (s.backupSnoozeUntil && now < s.backupSnoozeUntil)) return null;
  const own = USER_STORES.flatMap((k) => state[k].filter((r) => !r.demo));
  if (!own.length) return null;
  if (!s.lastBackupAt) {
    const oldApp = state.applications.some((a) => !a.demo && now - (a.createdAt || now) > DAY);
    return oldApp || own.length >= 5 ? { reason: 'never', changes: own.length } : null;
  }
  const since = now - s.lastBackupAt;
  if (since < every * DAY) return null;
  const changes = own.filter((r) => (r.updatedAt || r.createdAt || 0) > s.lastBackupAt).length;
  return changes ? { reason: 'stale', days: Math.floor(since / DAY), changes } : null;
}

export const snoozeBackupReminder = (hours = 24) => saveSettings({ backupSnoozeUntil: Date.now() + hours * 3600000 });
