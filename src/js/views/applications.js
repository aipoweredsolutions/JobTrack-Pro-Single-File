import { state, save, remove, getApp, statuses, statusById, kindOf, validateApplication, fixUrl, changeStatus, logActivity, deleteApplication, deleteCounts, firstStatusOfKind } from '../store.js';
import { esc, $, fmtDate, relDate, fmtMoney, today, toISO, addDays, cmp, safeUrl, fmtDateTime, fmtTime, norm, diffDays } from '../util.js';
import { icon } from '../icons.js';
import { EMP_TYPES, WORKPLACES, PRIORITIES, SOURCES, CURRENCIES, KINDS } from '../constants.js';
import { field, opts, formModal, openModal, closeModal, confirmBox, toast, statusBadge, priorityBadge, pageHeader, emptyState, avatar, outcomeBadge } from '../ui.js';
import { actions, changes, inputs, prefs, go, rerender } from '../core.js';
import { appInterviews } from '../stats.js';
import { exportApplicationsCSV } from '../backup.js';

// ---------------------------------------------------------------------------
// Filters (kept in memory while the app is open; view mode is a saved preference)
// ---------------------------------------------------------------------------
const DEFAULT_F = { q: '', status: '', company: '', empType: '', workplace: '', priority: '', location: '', from: '', to: '', scope: 'active', kind: '', stale: false, sort: 'createdAt', dir: 'desc', limit: 100 };
let F = { ...DEFAULT_F };
const PRI_RANK = { High: 0, Medium: 1, Low: 2 };

let lastHash = null;
export function applyQuery(query = {}) {
  if (location.hash === lastHash) return; // same URL: keep the user's in-page filter choices
  lastHash = location.hash;
  if (!Object.keys(query).length) {
    F.kind = '';
    F.stale = false;
    return;
  }
  F = { ...DEFAULT_F, view: F.view };
  if (query.status) F.status = query.status;
  if (query.kind) F.kind = query.kind;
  if (query.stale) F.stale = true;
  if (query.q) F.q = query.q;
  if (query.scope) F.scope = query.scope;
}

function matches(a) {
  if (F.scope === 'active' && a.archived) return false;
  if (F.scope === 'archived' && !a.archived) return false;
  if (F.status && a.status !== F.status) return false;
  if (F.kind && !F.kind.split(',').includes(kindOf(a))) return false;
  if (F.company && a.company !== F.company) return false;
  if (F.empType && a.empType !== F.empType) return false;
  if (F.workplace && a.workplace !== F.workplace) return false;
  if (F.priority && a.priority !== F.priority) return false;
  if (F.location && a.location !== F.location) return false;
  if (F.from && (!a.appliedDate || a.appliedDate < F.from)) return false;
  if (F.to && (!a.appliedDate || a.appliedDate > F.to)) return false;
  if (F.stale) {
    const d = a.appliedDate;
    if (!(kindOf(a) === 'applied' && d && diffDays(d, today()) >= 14 && !state.followups.some((f) => f.appId === a.id))) return false;
  }
  if (F.q) {
    const hay = norm([a.title, a.company, a.location, a.source, a.industry, a.contactName, a.refNo, a.notes, a.description, a.recruiter].join(' '));
    if (!F.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

function sortApps(list) {
  const order = statuses().map((s) => s.id);
  const dirMul = F.dir === 'asc' ? 1 : -1;
  const val = (a) => {
    switch (F.sort) {
      case 'title': return norm(a.title);
      case 'company': return norm(a.company);
      case 'status': return order.indexOf(a.status);
      case 'priority': return PRI_RANK[a.priority] ?? 9;
      case 'salary': return Number(a.salaryMax || a.salaryMin) || null;
      case 'appliedDate': case 'deadline': return a[F.sort] || null;
      default: return a.createdAt || 0;
    }
  };
  return [...list].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1; // empty values always last
    if (y === null) return -1;
    return cmp(x, y) * dirMul;
  });
}

const salaryText = (a) => (a.salaryMin || a.salaryMax ? `${fmtMoney(a.salaryMin, a.currency)}${a.salaryMax ? ' – ' + fmtMoney(a.salaryMax, a.currency) : '+'}` : '—');

function deadlineChip(a) {
  if (!a.deadline || kindOf(a) !== 'wishlist') return a.deadline ? fmtDate(a.deadline, { month: 'short', day: 'numeric' }) : '—';
  const n = diffDays(today(), a.deadline);
  const cls = n < 0 ? 'chip-danger' : n <= 3 ? 'chip-warn' : '';
  return `<span class="chip ${cls}">${fmtDate(a.deadline, { month: 'short', day: 'numeric' })} · ${relDate(a.deadline)}</span>`;
}

function rowActions(a) {
  return `<div class="row-actions">
    <button class="icon-btn" data-action="editApp" data-id="${a.id}" aria-label="Edit ${esc(a.title)}" title="Edit">${icon('edit', 17)}</button>
    <button class="icon-btn" data-action="dupApp" data-id="${a.id}" aria-label="Duplicate ${esc(a.title)}" title="Duplicate">${icon('copy', 17)}</button>
    <button class="icon-btn" data-action="archiveApp" data-id="${a.id}" aria-label="${a.archived ? 'Restore' : 'Archive'} ${esc(a.title)}" title="${a.archived ? 'Restore' : 'Archive'}">${icon('archive', 17)}</button>
    <button class="icon-btn danger" data-action="deleteApp" data-id="${a.id}" aria-label="Delete ${esc(a.title)}" title="Delete">${icon('trash', 17)}</button></div>`;
}

const statusSelect = (a) =>
  `<select class="status-select" style="--c:${esc(statusById(a.status).color)}" data-change="rowStatus" data-id="${a.id}" aria-label="Status for ${esc(a.title)}">${opts(statuses().map((s) => ({ value: s.id, label: s.name })), a.status)}</select>`;

function resultsHTML() {
  const all = sortApps(state.applications.filter(matches));
  const list = all.slice(0, F.limit);
  if (!state.applications.length) {
    return emptyState({ ic: 'briefcase', title: 'No applications yet', text: 'Add your first application and start building your job search pipeline.',
      actions: `<button class="btn btn-primary" data-action="wizard">${icon('rocket', 18)} Guided setup</button><button class="btn" data-action="newApp">${icon('plus', 18)} Quick add</button>` });
  }
  if (!all.length) {
    return emptyState({ ic: 'search', title: 'No applications match', text: 'Try changing or clearing your filters.', actions: '<button class="btn" data-action="clearFilters">Clear filters</button>' });
  }
  const more = all.length > list.length ? `<div class="center"><button class="btn" data-action="moreApps">Show more (${all.length - list.length} remaining)</button></div>` : '';
  const view = prefs.get('appView', window.innerWidth < 700 ? 'cards' : 'table');
  if (view === 'cards') {
    return `<div class="card-grid">${list.map((a) => `
      <article class="card app-card ${a.archived ? 'is-archived' : ''}">
        <div class="app-card-top">${avatar(a.company)}<div class="grow"><a class="app-link" href="#/applications/${a.id}">${esc(a.title)}</a><div class="muted small">${esc(a.company)}</div></div>${priorityBadge(a.priority)}</div>
        <div class="app-card-meta">${statusSelect(a)}</div>
        <dl class="mini-dl">
          <div><dt>Location</dt><dd>${esc(a.location || '—')}${a.workplace ? ` · ${esc(a.workplace)}` : ''}</dd></div>
          <div><dt>Applied</dt><dd>${fmtDate(a.appliedDate, { month: 'short', day: 'numeric' })}</dd></div>
          <div><dt>Deadline</dt><dd>${deadlineChip(a)}</dd></div>
          <div><dt>Salary</dt><dd>${salaryText(a)}</dd></div>
        </dl>${rowActions(a)}
      </article>`).join('')}</div>${more}<p class="muted small center">${all.length} application${all.length === 1 ? '' : 's'}</p>`;
  }
  const th = (key, label) => {
    const on = F.sort === key;
    return `<th scope="col" aria-sort="${on ? (F.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button class="th-btn" data-action="sort" data-key="${key}">${label}${on ? icon(F.dir === 'asc' ? 'up' : 'down', 14) : ''}</button></th>`;
  };
  return `<div class="card table-card"><div class="table-wrap"><table class="table">
    <thead><tr>${th('title', 'Job')}${th('status', 'Status')}${th('priority', 'Priority')}${th('appliedDate', 'Applied')}${th('deadline', 'Deadline')}<th scope="col">Location</th>${th('salary', 'Salary')}<th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
    <tbody>${list.map((a) => `<tr class="${a.archived ? 'is-archived' : ''}">
      <td><div class="cell-main">${avatar(a.company)}<div><a class="app-link" href="#/applications/${a.id}">${esc(a.title)}</a><div class="muted small">${esc(a.company)}</div></div></div></td>
      <td>${statusSelect(a)}</td><td>${priorityBadge(a.priority) || '—'}</td><td>${fmtDate(a.appliedDate, { month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${deadlineChip(a)}</td>
      <td>${esc(a.location || '—')}<div class="muted small">${esc(a.workplace || '')}</div></td><td class="nowrap">${salaryText(a)}</td><td>${rowActions(a)}</td></tr>`).join('')}</tbody>
  </table></div></div>${more}<p class="muted small center">${all.length} application${all.length === 1 ? '' : 's'}</p>`;
}

const distinct = (key) => [...new Set(state.applications.map((a) => a[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function render(ctx) {
  applyQuery(ctx.query);
  const view = prefs.get('appView', window.innerWidth < 700 ? 'cards' : 'table');
  const hasFilter = F.status || F.kind || F.company || F.empType || F.workplace || F.priority || F.location || F.from || F.to || F.q || F.stale || F.scope !== 'active';
  return `${pageHeader('Applications', 'Search, filter and manage every job you are tracking.',
    `<button class="btn" data-action="exportCSV">${icon('download', 18)} Export CSV</button><button class="btn" data-action="wizard">${icon('rocket', 18)} Guided add</button><button class="btn btn-primary" data-action="newApp">${icon('plus', 18)} Add application</button>`)}
  <div class="card filters" role="search" aria-label="Filter applications">
    <div class="search-box">${icon('search', 18)}<input id="appSearch" type="search" placeholder="Search title, company, notes…  ( / )" value="${esc(F.q)}" data-input="appFilter" data-key="q" aria-label="Search applications"></div>
    <div class="filter-row">
      <label>Status<select data-change="appFilter" data-key="status">${opts(statuses().map((s) => ({ value: s.id, label: s.name })), F.status, 'All')}</select></label>
      <label>Company<select data-change="appFilter" data-key="company">${opts(distinct('company'), F.company, 'All')}</select></label>
      <label>Job type<select data-change="appFilter" data-key="empType">${opts(EMP_TYPES, F.empType, 'All')}</select></label>
      <label>Workplace<select data-change="appFilter" data-key="workplace">${opts(WORKPLACES, F.workplace, 'All')}</select></label>
      <label>Priority<select data-change="appFilter" data-key="priority">${opts(PRIORITIES, F.priority, 'All')}</select></label>
      <label>Location<select data-change="appFilter" data-key="location">${opts(distinct('location'), F.location, 'All')}</select></label>
      <label>Applied from<input type="date" value="${esc(F.from)}" data-change="appFilter" data-key="from"></label>
      <label>Applied to<input type="date" value="${esc(F.to)}" data-change="appFilter" data-key="to"></label>
      <label>Show<select data-change="appFilter" data-key="scope">${opts([{ value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }, { value: 'all', label: 'All' }], F.scope)}</select></label>
      <label>Sort by<select data-change="appFilter" data-key="sortdir">${[['createdAt|desc', 'Recently added'], ['appliedDate|desc', 'Newest applied'], ['appliedDate|asc', 'Oldest applied'], ['deadline|asc', 'Nearest deadline'], ['title|asc', 'Job title A–Z'], ['company|asc', 'Company A–Z'], ['priority|asc', 'Priority'], ['salary|desc', 'Highest salary'], ['status|asc', 'Status']].map(([v, l]) => `<option value="${v}" ${v === F.sort + '|' + F.dir ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <div class="filter-foot">
      ${F.kind ? `<span class="chip">Showing: ${F.kind.split(',').map((k) => KINDS[k]).join(' / ')}</span>` : ''}${F.stale ? '<span class="chip">No response in 14+ days</span>' : ''}
      ${hasFilter ? '<button class="btn btn-sm btn-ghost" data-action="clearFilters">Clear filters</button>' : ''}
      <span class="spacer"></span>
      <div class="seg" role="group" aria-label="View"><button class="${view === 'table' ? 'on' : ''}" data-action="appView" data-v="table" aria-pressed="${view === 'table'}">${icon('list', 16)} Table</button><button class="${view === 'cards' ? 'on' : ''}" data-action="appView" data-v="cards" aria-pressed="${view === 'cards'}">${icon('grid', 16)} Cards</button></div>
    </div>
  </div><div id="appResults" aria-live="polite">${resultsHTML()}</div>`;
}
export const title = 'Applications';

const refreshResults = () => {
  const el = $('#appResults');
  if (el) el.innerHTML = resultsHTML();
};

inputs.appFilter = (el) => {
  F.q = el.value;
  F.limit = 100;
  refreshResults();
};
changes.appFilter = (el) => {
  const k = el.dataset.key;
  if (k === 'sortdir') [F.sort, F.dir] = el.value.split('|');
  else F[k] = el.value;
  F.limit = 100;
  rerender(); // full re-render so "Clear filters" and chips stay accurate; focus is restored by the shell
};
actions.clearFilters = () => {
  F = { ...DEFAULT_F };
  go('#/applications');
  rerender();
};
actions.moreApps = () => {
  F.limit += 100;
  refreshResults();
};
actions.sort = (el) => {
  const k = el.dataset.key;
  if (F.sort === k) F.dir = F.dir === 'asc' ? 'desc' : 'asc';
  else {
    F.sort = k;
    F.dir = ['appliedDate', 'createdAt', 'salary'].includes(k) ? 'desc' : 'asc';
  }
  rerender();
};
actions.appView = (el) => {
  prefs.set('appView', el.dataset.v);
  rerender();
};
actions.exportCSV = () => {
  const rows = sortApps(state.applications.filter(matches));
  exportApplicationsCSV(rows);
  toast(`Exported ${rows.length} application${rows.length === 1 ? '' : 's'} to CSV.`);
};
changes.rowStatus = async (el) => {
  await changeStatus(el.dataset.id, el.value);
  toast(`Status updated to ${statusById(el.value).name}.`);
};

// ---------------------------------------------------------------------------
// Create / edit form
// ---------------------------------------------------------------------------
export const datalists = () => {
  const dl = (id, vals) => `<datalist id="${id}">${[...new Set(vals.filter(Boolean))].map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
  const apps = state.applications;
  return dl('dl-sources', [...SOURCES, ...apps.map((a) => a.source)]) + dl('dl-industries', apps.map((a) => a.industry)) +
    dl('dl-companies', [...apps.map((a) => a.company), ...state.companies.map((c) => c.name)]) + dl('dl-locations', apps.map((a) => a.location));
};

const num = (v) => (v === '' || v == null ? '' : Number(v));
const CHANGE_LABELS = { title: 'job title', company: 'company', website: 'website', location: 'location', empType: 'employment type', workplace: 'workplace', salaryMin: 'salary', salaryMax: 'salary', currency: 'currency', expectedSalary: 'expected salary', offerSalary: 'offer', description: 'description', url: 'job URL', refNo: 'reference number', appliedDate: 'date applied', deadline: 'deadline', assessmentDate: 'assessment date', source: 'source', priority: 'priority', industry: 'industry', contactName: 'contact', contactEmail: 'contact email', contactPhone: 'contact phone', recruiter: 'recruiter info' };

function formBody(a, hint = '') {
  const v = (k, d = '') => a[k] ?? d;
  return `${hint}${datalists()}
  <fieldset class="form-section"><legend>Job information</legend><div class="form-grid">
    ${field({ label: 'Job title', name: 'title', value: v('title'), required: true, cls: 'span2' })}
    ${field({ label: 'Company name', name: 'company', value: v('company'), required: true, list: 'dl-companies' })}
    ${field({ label: 'Company website', name: 'website', value: v('website'), type: 'text', placeholder: 'example.com' })}
    ${field({ label: 'Company location', name: 'location', value: v('location'), list: 'dl-locations', placeholder: 'City, Country' })}
    ${field({ label: 'Industry', name: 'industry', value: v('industry'), list: 'dl-industries' })}
    ${field({ label: 'Employment type', name: 'empType', type: 'select', options: opts(EMP_TYPES, v('empType', 'Full-time'), '—') })}
    ${field({ label: 'Workplace type', name: 'workplace', type: 'select', options: opts(WORKPLACES, v('workplace'), '—') })}
    ${field({ label: 'Salary minimum', name: 'salaryMin', type: 'number', value: v('salaryMin'), attrs: 'min="0" step="any" inputmode="decimal"' })}
    ${field({ label: 'Salary maximum', name: 'salaryMax', type: 'number', value: v('salaryMax'), attrs: 'min="0" step="any" inputmode="decimal"' })}
    ${field({ label: 'Currency', name: 'currency', type: 'select', options: opts(CURRENCIES, v('currency', state.settings.currency || 'USD')) })}
    ${field({ label: 'Job reference number', name: 'refNo', value: v('refNo') })}
    ${field({ label: 'Job posting URL', name: 'url', value: v('url'), placeholder: 'https://…', cls: 'span2' })}
    ${field({ label: 'Job description', name: 'description', type: 'textarea', rows: 4, value: v('description'), cls: 'span2' })}
  </div></fieldset>
  <fieldset class="form-section"><legend>Application</legend><div class="form-grid">
    ${field({ label: 'Status', name: 'status', type: 'select', options: opts(statuses().map((s) => ({ value: s.id, label: s.name })), v('status', statuses()[0]?.id)) })}
    ${field({ label: 'Priority', name: 'priority', type: 'select', options: opts(PRIORITIES, v('priority', 'Medium'), '—') })}
    ${field({ label: 'Application date', name: 'appliedDate', type: 'date', value: v('appliedDate') })}
    ${field({ label: 'Application deadline', name: 'deadline', type: 'date', value: v('deadline') })}
    ${field({ label: 'Assessment deadline', name: 'assessmentDate', type: 'date', value: v('assessmentDate') })}
    ${field({ label: 'Application source', name: 'source', value: v('source'), list: 'dl-sources', placeholder: 'e.g. LinkedIn' })}
    ${field({ label: 'Expected salary', name: 'expectedSalary', type: 'number', value: v('expectedSalary'), attrs: 'min="0" step="any" inputmode="decimal"' })}
    ${field({ label: 'Offer amount', name: 'offerSalary', type: 'number', value: v('offerSalary'), attrs: 'min="0" step="any" inputmode="decimal"', help: 'If you received an offer.' })}
  </div></fieldset>
  <fieldset class="form-section"><legend>Contact</legend><div class="form-grid">
    ${field({ label: 'Contact person', name: 'contactName', value: v('contactName') })}
    ${field({ label: 'Contact email', name: 'contactEmail', type: 'email', value: v('contactEmail') })}
    ${field({ label: 'Contact phone', name: 'contactPhone', type: 'tel', value: v('contactPhone') })}
    ${field({ label: 'Recruiter information', name: 'recruiter', value: v('recruiter'), placeholder: 'Name, agency, LinkedIn…' })}
    ${field({ label: 'Notes', name: 'notes', type: 'textarea', rows: 3, value: v('notes'), cls: 'span2' })}
  </div></fieldset>`;
}

function buildApp(d, base = {}) {
  const out = { ...base };
  for (const k of ['title', 'company', 'location', 'empType', 'workplace', 'currency', 'description', 'refNo', 'appliedDate', 'deadline', 'assessmentDate', 'status', 'source', 'priority', 'industry', 'contactName', 'contactEmail', 'contactPhone', 'recruiter', 'notes']) {
    if (k in d) out[k] = d[k] ?? '';
  }
  for (const k of ['salaryMin', 'salaryMax', 'expectedSalary', 'offerSalary']) if (k in d) out[k] = num(d[k]);
  if ('url' in d) out.url = d.url ? fixUrl(d.url) : '';
  if ('website' in d) out.website = d.website ? fixUrl(d.website) : '';
  return out;
}

export function openAppForm(existing = null, defaults = {}) {
  const isEdit = !!(existing && existing.id);
  const base = existing || { status: firstStatusOfKind('wishlist')?.id || statuses()[0].id, ...defaults };
  return formModal({
    title: isEdit ? 'Edit application' : 'Add application', size: 'lg', submitText: isEdit ? 'Save changes' : 'Add application',
    body: formBody(base),
    onSubmit: async (d) => {
      const errors = validateApplication(d);
      if (Object.keys(errors).length) return errors;
      const prev = isEdit ? getApp(existing.id) : null;
      const built = buildApp(d, prev || { archived: false });
      const keepStatus = prev ? prev.status : built.status;
      // Status changes are routed through changeStatus() so they are logged.
      built.status = keepStatus;
      const kind = statusById(d.status).kind;
      if (!isEdit && kind !== 'wishlist' && !built.appliedDate) built.appliedDate = today();
      const saved = await save('applications', built, { silent: true });
      if (!isEdit) {
        await logActivity(saved.id, 'created', 'Application added');
        if (d.status !== saved.status) await changeStatus(saved.id, d.status);
      } else {
        const changed = [...new Set(Object.keys(CHANGE_LABELS).filter((k) => String(prev[k] ?? '') !== String(saved[k] ?? '')).map((k) => CHANGE_LABELS[k]))];
        if (changed.length) await logActivity(saved.id, 'update', `Updated ${changed.slice(0, 4).join(', ')}${changed.length > 4 ? ' and more' : ''}`);
        if (d.status !== prev.status) await changeStatus(saved.id, d.status);
      }
      rerender();
      toast(isEdit ? 'Application updated.' : 'Application added.');
      if (!isEdit && !location.hash.startsWith('#/applications/')) { /* stay on the current page */ }
    },
  });
}

actions.newApp = (el) => openAppForm(null, el?.dataset?.status ? { status: el.dataset.status } : {});
actions.editApp = (el) => openAppForm(getApp(el.dataset.id));
actions.dupApp = async (el) => {
  const a = getApp(el.dataset.id);
  const { id, createdAt, updatedAt, demo, ...rest } = a;
  const copy = await save('applications', { ...rest, title: `${a.title} (copy)`, archived: false, appliedDate: '' });
  await logActivity(copy.id, 'created', `Duplicated from "${a.title}"`);
  toast('Application duplicated.', 'success', { action: { label: 'Edit', fn: () => openAppForm(getApp(copy.id)) } });
};
actions.archiveApp = async (el) => {
  const a = getApp(el.dataset.id);
  await save('applications', { ...a, archived: !a.archived });
  await logActivity(a.id, 'archive', a.archived ? 'Restored from archive' : 'Archived');
  toast(a.archived ? 'Application restored.' : 'Application archived. Find it under Show > Archived.');
};
actions.deleteApp = async (el) => {
  const a = getApp(el.dataset.id);
  const c = deleteCounts(a.id);
  const ok = await confirmBox({
    title: 'Delete application?', danger: true, confirmText: 'Delete',
    message: `<b>${esc(a.title)}</b> at ${esc(a.company)} will be permanently deleted${c.interviews || c.followups ? `, along with ${c.interviews} interview(s) and ${c.followups} follow-up(s)` : ''}, and its activity history. This cannot be undone. Consider archiving instead.`,
  });
  if (!ok) return;
  await deleteApplication(a.id);
  toast('Application deleted.');
  if (location.hash.startsWith('#/applications/')) go('#/applications');
};

export function openStatusModal(appId, preset = '') {
  const a = getApp(appId);
  formModal({
    title: 'Change status', size: 'sm', submitText: 'Update status',
    body: `<p class="muted">${esc(a.title)} · ${esc(a.company)}</p>
      ${field({ label: 'New status', name: 'status', type: 'select', options: opts(statuses().map((s) => ({ value: s.id, label: s.name })), preset || a.status) })}
      ${field({ label: 'Note (optional)', name: 'note', type: 'textarea', rows: 2, placeholder: 'e.g. Recruiter called to schedule an interview' })}`,
    onSubmit: async (d) => {
      if (d.status === a.status) return { status: 'Choose a different status.' };
      await changeStatus(a.id, d.status, d.note);
      toast(`Status updated to ${statusById(d.status).name}.`);
    },
  });
}
actions.changeStatus = (el) => openStatusModal(el.dataset.id);

// ---------------------------------------------------------------------------
// Guided first-application workflow
// ---------------------------------------------------------------------------
export function openWizard() {
  let step = 1;
  const steps = 3;
  const dots = () => `<ol class="steps" aria-label="Progress">${['Job', 'Application', 'Reminders'].map((s, i) => `<li class="${i + 1 === step ? 'on' : i + 1 < step ? 'done' : ''}" ${i + 1 === step ? 'aria-current="step"' : ''}><span>${i + 1}</span>${s}</li>`).join('')}</ol>`;
  const show = (form) => {
    form.querySelectorAll('[data-step]').forEach((s) => (s.hidden = Number(s.dataset.step) !== step));
    form.querySelector('.steps').outerHTML = dots();
    form.querySelector('[data-wiz=back]').hidden = step === 1;
    form.querySelector('[type=submit]').textContent = step === steps ? 'Save application' : 'Next';
    form.querySelector('[data-step]:not([hidden]) input,[data-step]:not([hidden]) select')?.focus();
  };
  formModal({
    title: 'Add your application', size: 'md', submitText: 'Next',
    extraFooter: '<button type="button" class="btn btn-ghost" data-wiz="back" hidden>Back</button>',
    body: `${dots()}${datalists()}
      <div data-step="1"><p class="muted">Start with the basics. You can add more details later.</p>
        ${field({ label: 'Job title', name: 'title', required: true, placeholder: 'e.g. Marketing Coordinator' })}
        ${field({ label: 'Company', name: 'company', required: true, list: 'dl-companies' })}
        <div class="form-grid">${field({ label: 'Location', name: 'location', list: 'dl-locations' })}
        ${field({ label: 'Workplace', name: 'workplace', type: 'select', options: opts(WORKPLACES, '', '—') })}</div></div>
      <div data-step="2" hidden><p class="muted">Where are you in the process?</p>
        <div class="form-grid">${field({ label: 'Status', name: 'status', type: 'select', options: opts(statuses().map((s) => ({ value: s.id, label: s.name })), 'applied') })}
        ${field({ label: 'Priority', name: 'priority', type: 'select', options: opts(PRIORITIES, 'Medium') })}
        ${field({ label: 'Date applied', name: 'appliedDate', type: 'date', value: today() })}
        ${field({ label: 'Deadline', name: 'deadline', type: 'date' })}
        ${field({ label: 'Source', name: 'source', list: 'dl-sources', placeholder: 'e.g. LinkedIn' })}
        ${field({ label: 'Job posting URL', name: 'url', placeholder: 'https://…' })}</div></div>
      <div data-step="3" hidden><p class="muted">Stay on top of it. Reminders appear inside the app (see Follow-ups for notification limits).</p>
        <label class="check"><input type="checkbox" name="remind" value="1" checked> Remind me to follow up in <input type="number" name="remindDays" value="7" min="1" max="60" class="inline-num" aria-label="Days until follow-up"> days</label>
        ${field({ label: 'Notes', name: 'notes', type: 'textarea', rows: 3, placeholder: 'Anything worth remembering about this role' })}</div>`,
    onMount: (dlg, form) => {
      $('[data-wiz=back]', form).addEventListener('click', () => { step = Math.max(1, step - 1); show(form); });
    },
    onSubmit: async (d, form) => {
      if (step === 1) {
        const e = {};
        if (!d.title) e.title = 'Job title is required.';
        if (!d.company) e.company = 'Company name is required.';
        if (Object.keys(e).length) return e;
      }
      if (step === 2) {
        const e = validateApplication({ title: 'x', company: 'x', appliedDate: d.appliedDate, deadline: d.deadline, url: d.url });
        if (Object.keys(e).length) return e;
      }
      if (step < steps) {
        step++;
        show(form);
        return false;
      }
      const built = buildApp(d, { archived: false });
      if (statusById(built.status).kind !== 'wishlist' && !built.appliedDate) built.appliedDate = today();
      const status = built.status;
      built.status = firstStatusOfKind('wishlist')?.id || status;
      const saved = await save('applications', built, { silent: true });
      await logActivity(saved.id, 'created', 'Application added');
      await changeStatus(saved.id, status);
      if (d.remind) {
        const days = Math.max(1, Math.min(60, Number(d.remindDays) || 7));
        await save('followups', { appId: saved.id, date: addDays(built.appliedDate || today(), days), subject: `Following up on my ${saved.title} application`, message: '', status: 'pending' }, { silent: true });
      }
      toast('Application saved. You are on your way!');
      go(`#/applications/${saved.id}`);
      rerender();
    },
  });
}
actions.wizard = () => openWizard();

// ---------------------------------------------------------------------------
// Detail page
// ---------------------------------------------------------------------------
const dl = (rows) => `<dl class="kv">${rows.filter((r) => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const link = (u, text) => (safeUrl(u) ? `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${esc(text || u)} ${icon('link', 13)}</a>` : '');

export function interviewMini(i) {
  return `<li class="mini-item"><div class="date-chip"><b>${fmtDate(i.date, { day: 'numeric' })}</b><span>${fmtDate(i.date, { month: 'short' })}</span></div>
    <div class="grow"><button class="link-btn" data-action="editInterview" data-id="${i.id}">${esc(i.stage || 'Interview')}</button><div class="muted small">${fmtDate(i.date)}${i.time ? ' · ' + fmtTime(i.time) : ''} · ${esc(i.format || '')}</div></div>${outcomeBadge(i.outcome)}</li>`;
}
export function followupMini(f) {
  const overdue = f.status !== 'done' && f.date < today();
  return `<li class="mini-item ${f.status === 'done' ? 'is-done' : ''}">
    <button class="check-btn ${f.status === 'done' ? 'on' : ''}" data-action="toggleFollowup" data-id="${f.id}" aria-label="${f.status === 'done' ? 'Mark as pending' : 'Mark as done'}" aria-pressed="${f.status === 'done'}">${f.status === 'done' ? icon('check', 14) : ''}</button>
    <div class="grow"><button class="link-btn" data-action="editFollowup" data-id="${f.id}">${esc(f.subject || 'Follow-up')}</button><div class="muted small ${overdue ? 'text-danger' : ''}">${fmtDate(f.date)} · ${f.status === 'done' ? 'Completed' : relDate(f.date)}</div></div></li>`;
}

export function renderDetail(ctx) {
  const a = getApp(ctx.params.id);
  if (!a) {
    return `${pageHeader('Application not found')}${emptyState({ ic: 'search', title: 'This application no longer exists', text: 'It may have been deleted.', actions: '<a class="btn btn-primary" href="#/applications">Back to applications</a>' })}`;
  }
  const ints = appInterviews(a.id).sort((x, y) => cmp(y.date, x.date));
  const fus = state.followups.filter((f) => f.appId === a.id).sort((x, y) => cmp(x.date, y.date));
  const docs = state.documents.filter((d) => (d.appIds || []).includes(a.id));
  const acts = state.activity.filter((x) => x.appId === a.id).sort((x, y) => y.ts - x.ts);
  const hist = acts.filter((x) => x.type === 'status');
  const unattached = state.documents.filter((d) => !(d.appIds || []).includes(a.id));
  const k = kindOf(a);
  const company = state.companies.find((c) => norm(c.name) === norm(a.company));
  return `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/applications">${icon('left', 16)} Applications</a></nav>
  <div class="card detail-head">
    ${avatar(a.company, 'lg')}
    <div class="grow"><h1 id="page-title" tabindex="-1">${esc(a.title)}</h1>
      <p class="muted">${esc(a.company)}${a.location ? ' · ' + esc(a.location) : ''}${a.archived ? ' · <b>Archived</b>' : ''}</p>
      <div class="badges">${statusBadge(a.status)} ${priorityBadge(a.priority)} ${a.workplace ? `<span class="chip">${esc(a.workplace)}</span>` : ''} ${a.empType ? `<span class="chip">${esc(a.empType)}</span>` : ''}</div></div>
    <div class="page-actions">
      <button class="btn btn-primary" data-action="changeStatus" data-id="${a.id}">Change status</button>
      <button class="btn" data-action="editApp" data-id="${a.id}">${icon('edit', 17)} Edit</button>
      <button class="btn" data-action="dupApp" data-id="${a.id}">${icon('copy', 17)} Duplicate</button>
      <button class="btn" data-action="archiveApp" data-id="${a.id}">${icon('archive', 17)} ${a.archived ? 'Restore' : 'Archive'}</button>
      <button class="btn btn-danger-ghost" data-action="deleteApp" data-id="${a.id}">${icon('trash', 17)} Delete</button></div>
  </div>
  <div class="detail-grid">
    <div class="stack">
      <section class="card"><h2>Job overview</h2>${dl([
        ['Company', esc(a.company) + (company ? ` <button class="link-btn small" data-action="openCompany" data-id="${company.id}">(research)</button>` : '')],
        ['Website', link(a.website)], ['Location', esc(a.location)], ['Industry', esc(a.industry)], ['Employment', esc(a.empType)], ['Workplace', esc(a.workplace)],
        ['Salary range', a.salaryMin || a.salaryMax ? salaryText(a) : ''], ['Expected salary', a.expectedSalary ? fmtMoney(a.expectedSalary, a.currency) : ''],
        ['Offer', a.offerSalary ? `<b>${fmtMoney(a.offerSalary, a.currency)}</b>` : ''], ['Source', esc(a.source)], ['Reference #', esc(a.refNo)], ['Job posting', link(a.url, 'Open posting')],
      ]) || '<p class="muted">No details yet.</p>'}</section>
      ${a.description ? `<section class="card"><h2>Job description</h2><div class="prose">${esc(a.description)}</div></section>` : ''}
      <section class="card"><div class="card-head"><h2>Application notes</h2><span class="muted small" id="notesStatus" aria-live="polite">Saved automatically</span></div>
        <textarea class="notes-area" rows="5" data-input="appNotes" data-id="${a.id}" aria-label="Application notes" placeholder="Interview impressions, salary talk, things to remember…">${esc(a.notes || '')}</textarea></section>
      <section class="card"><div class="card-head"><h2>Interviews</h2><button class="btn btn-sm" data-action="addInterview" data-app="${a.id}">${icon('plus', 15)} Add</button></div>
        ${ints.length ? `<ul class="mini-list">${ints.map(interviewMini).join('')}</ul>` : '<p class="muted">No interviews recorded yet.</p>'}</section>
      <section class="card"><div class="card-head"><h2>Follow-ups</h2><button class="btn btn-sm" data-action="addFollowup" data-app="${a.id}">${icon('plus', 15)} Add</button></div>
        ${fus.length ? `<ul class="mini-list">${fus.map(followupMini).join('')}</ul>` : '<p class="muted">No follow-ups scheduled.</p>'}</section>
      <section class="card"><div class="card-head"><h2>Documents</h2><button class="btn btn-sm" data-action="addDocument" data-app="${a.id}">${icon('plus', 15)} New</button></div>
        ${docs.length ? `<ul class="mini-list">${docs.map((d) => `<li class="mini-item"><span class="doc-ic">${icon('file', 18)}</span><div class="grow"><button class="link-btn" data-action="editDocument" data-id="${d.id}">${esc(d.name)}</button><div class="muted small">${esc(d.type)} · added ${fmtDate(toISO(new Date(d.addedAt || d.createdAt)))}</div></div><button class="icon-btn" data-action="detachDoc" data-id="${d.id}" data-app="${a.id}" aria-label="Detach ${esc(d.name)}" title="Detach">${icon('x', 16)}</button></li>`).join('')}</ul>` : '<p class="muted">No documents attached.</p>'}
        ${unattached.length ? `<label class="attach"><span class="sr-only">Attach an existing document</span><select data-change="attachDoc" data-app="${a.id}"><option value="">Attach an existing document…</option>${unattached.map((d) => `<option value="${d.id}">${esc(d.name)} (${esc(d.type)})</option>`).join('')}</select></label>` : ''}</section>
    </div>
    <div class="stack">
      <section class="card"><h2>Important dates</h2>${dl([
        ['Date applied', a.appliedDate ? fmtDate(a.appliedDate) : ''], ['Deadline', a.deadline ? `${fmtDate(a.deadline)} ${k === 'wishlist' ? `<span class="muted">(${relDate(a.deadline)})</span>` : ''}` : ''],
        ['Assessment due', a.assessmentDate ? `${fmtDate(a.assessmentDate)} <span class="muted">(${relDate(a.assessmentDate)})</span>` : ''],
        ['Added', fmtDateTime(a.createdAt)], ['Last updated', fmtDateTime(a.updatedAt)],
      ])}</section>
      <section class="card"><h2>Contact</h2>${dl([
        ['Person', esc(a.contactName)], ['Email', a.contactEmail ? `<a href="mailto:${esc(a.contactEmail)}">${esc(a.contactEmail)}</a>` : ''],
        ['Phone', a.contactPhone ? `<a href="tel:${esc(a.contactPhone)}">${esc(a.contactPhone)}</a>` : ''], ['Recruiter', esc(a.recruiter)],
      ]) || '<p class="muted">No contact details yet.</p>'}
        ${a.contactEmail ? `<button class="btn btn-sm" data-action="useTemplate" data-app="${a.id}">${icon('mail', 15)} Write an email</button>` : ''}</section>
      <section class="card"><h2>Status history</h2>${hist.length ? `<ol class="timeline">${hist.map((x) => `<li><span class="dot"></span><div><b>${esc(statusById(x.to).name)}</b>${x.note ? `<div class="small">${esc(x.note)}</div>` : ''}<div class="muted small">${fmtDateTime(x.ts)}</div></div></li>`).join('')}</ol>` : '<p class="muted">No status changes yet.</p>'}</section>
      <section class="card"><h2>Activity timeline</h2>${acts.length ? `<ol class="timeline">${acts.map((x) => `<li><span class="dot ${esc(x.type)}"></span><div>${esc(x.text)}<div class="muted small">${fmtDateTime(x.ts)}</div></div></li>`).join('')}</ol>` : '<p class="muted">No activity yet.</p>'}</section>
    </div></div>`;
}

const saveNotes = {};
inputs.appNotes = (el) => {
  const id = el.dataset.id;
  const status = $('#notesStatus');
  if (status) status.textContent = 'Saving…';
  clearTimeout(saveNotes[id]);
  saveNotes[id] = setTimeout(async () => {
    const a = getApp(id);
    if (!a) return;
    try {
      await save('applications', { ...a, notes: el.value }, { silent: true });
      const s = $('#notesStatus');
      if (s) s.textContent = 'Saved';
    } catch {
      toast('Could not save notes.', 'error');
    }
  }, 400);
};
