import { state, save, remove, statusById } from '../store.js';
import { esc, $, norm, safeUrl, isEmail } from '../util.js';
import { icon } from '../icons.js';
import { field, formModal, closeModal, confirmBox, toast, pageHeader, emptyState, avatar, statusBadge } from '../ui.js';
import { fixUrl } from '../store.js';
import { actions, inputs } from '../core.js';

let q = '';

function companies() {
  const map = new Map();
  for (const c of state.companies) map.set(norm(c.name), { rec: c, name: c.name, apps: [] });
  for (const a of state.applications) {
    const k = norm(a.company);
    if (!k) continue;
    if (!map.has(k)) map.set(k, { rec: null, name: a.company, apps: [] });
    map.get(k).apps.push(a);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function listHTML() {
  const nq = norm(q);
  const list = companies().filter((c) => !nq || norm([c.name, c.rec?.industry, c.rec?.location, c.rec?.research].join(' ')).includes(nq));
  if (!list.length) {
    return emptyState({ ic: 'building', title: state.companies.length || state.applications.length ? 'No companies match' : 'No companies yet', text: 'Companies from your applications appear here automatically. Add research notes and recruiter contacts to each.', actions: `<button class="btn btn-primary" data-action="newCompany">${icon('plus', 18)} Add company</button>` });
  }
  return `<div class="card-grid">${list.map((c) => {
    const r = c.rec;
    return `<article class="card company-card"><div class="app-card-top">${avatar(c.name)}<div class="grow"><h3><button class="link-btn" data-action="openCompany" ${r ? `data-id="${r.id}"` : `data-name="${esc(c.name)}"`}>${esc(c.name)}</button></h3>
      <div class="muted small">${esc([r?.industry, r?.location].filter(Boolean).join(' · ') || (r ? '' : 'No research yet'))}</div></div></div>
      ${r?.research ? `<p class="small clamp">${esc(r.research)}</p>` : ''}
      <div class="badges">${c.apps.slice(0, 3).map((a) => `<a href="#/applications/${a.id}" class="chip">${esc(a.title)}</a>`).join('')}${c.apps.length > 3 ? `<span class="chip">+${c.apps.length - 3}</span>` : ''}</div>
      ${r?.recruiterName ? `<p class="small muted">${icon('mail', 14)} Recruiter: ${esc(r.recruiterName)}</p>` : ''}</article>`;
  }).join('')}</div>`;
}

export function render() {
  return `${pageHeader('Company research', 'Research notes, websites and recruiter contacts for each employer.', `<button class="btn btn-primary" data-action="newCompany">${icon('plus', 18)} Add company</button>`)}
  <div class="toolbar"><div class="search-box compact">${icon('search', 18)}<input type="search" placeholder="Search companies" value="${esc(q)}" data-input="companyFilter" aria-label="Search companies"></div></div>
  <div id="companyList">${listHTML()}</div>`;
}
export const title = 'Company research';
inputs.companyFilter = (el) => { q = el.value; $('#companyList').innerHTML = listHTML(); };

export function openCompanyForm(c = null) {
  const isEdit = !!(c && c.id);
  c = c || {};
  const apps = state.applications.filter((a) => norm(a.company) === norm(c.name));
  formModal({
    title: isEdit ? c.name : 'Company profile', size: 'lg', submitText: 'Save company',
    extraFooter: isEdit ? '<button type="button" class="btn btn-danger-ghost" data-del>Delete</button>' : '',
    body: `<div class="form-grid">${field({ label: 'Company name', name: 'name', value: c.name || '', required: true })}
      ${field({ label: 'Website', name: 'website', value: c.website || '', placeholder: 'example.com' })}
      ${field({ label: 'Industry', name: 'industry', value: c.industry || '' })}
      ${field({ label: 'Company size', name: 'size', value: c.size || '', placeholder: 'e.g. 200–500' })}
      ${field({ label: 'Location / HQ', name: 'location', value: c.location || '' })}
      ${field({ label: 'Recruiter name', name: 'recruiterName', value: c.recruiterName || '' })}
      ${field({ label: 'Recruiter email', name: 'recruiterEmail', type: 'email', value: c.recruiterEmail || '' })}
      ${field({ label: 'Recruiter phone', name: 'recruiterPhone', type: 'tel', value: c.recruiterPhone || '' })}
      ${field({ label: 'Research notes', name: 'research', type: 'textarea', rows: 6, value: c.research || '', cls: 'span2', placeholder: 'Mission, products, culture, recent news, interview process, questions to ask…' })}
      ${field({ label: 'Other notes', name: 'notes', type: 'textarea', rows: 3, value: c.notes || '', cls: 'span2' })}</div>
      ${apps.length ? `<h3>Applications here</h3><div class="badges">${apps.map((a) => `<a class="chip" href="#/applications/${a.id}" data-close>${esc(a.title)} · ${esc(statusById(a.status).name)}</a>`).join('')}</div>` : ''}
      ${c.website && safeUrl(c.website) ? `<p><a href="${esc(safeUrl(c.website))}" target="_blank" rel="noopener noreferrer">Open website ${icon('link', 14)}</a></p>` : ''}`,
    onMount: (dlg, form) => {
      $('[data-del]', form)?.addEventListener('click', async () => {
        if (await confirmBox({ title: 'Delete company profile?', danger: true, confirmText: 'Delete', message: `Delete the research profile for <b>${esc(c.name)}</b>? Your applications are not affected.` })) {
          await remove('companies', c.id);
          closeModal();
          toast('Company profile deleted.');
        }
      });
    },
    onSubmit: async (d) => {
      const e = {};
      if (!d.name) e.name = 'Company name is required.';
      if (d.recruiterEmail && !isEmail(d.recruiterEmail)) e.recruiterEmail = 'Enter a valid email address.';
      if (!e.name && state.companies.some((x) => x.id !== c.id && norm(x.name) === norm(d.name))) e.name = 'A profile for this company already exists.';
      if (Object.keys(e).length) return e;
      await save('companies', { ...(isEdit ? c : {}), name: d.name, website: d.website ? fixUrl(d.website) : '', industry: d.industry, size: d.size, location: d.location, recruiterName: d.recruiterName, recruiterEmail: d.recruiterEmail, recruiterPhone: d.recruiterPhone, research: d.research, notes: d.notes });
      toast('Company saved.');
    },
  });
}
actions.newCompany = () => openCompanyForm();
actions.openCompany = (el) => {
  const rec = el.dataset.id ? state.companies.find((c) => c.id === el.dataset.id) : null;
  if (rec) return openCompanyForm(rec);
  const name = el.dataset.name;
  const a = state.applications.find((x) => norm(x.company) === norm(name));
  openCompanyForm({ name, website: a?.website || '', industry: a?.industry || '', location: a?.location || '', recruiterName: a?.recruiter || a?.contactName || '', recruiterEmail: a?.contactEmail || '' });
};
