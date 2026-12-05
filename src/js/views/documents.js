import { state, save, remove, getApp, logActivity } from '../store.js';
import { esc, $, toISO, fmtDate, fmtBytes, norm, safeUrl, copyText } from '../util.js';
import { icon } from '../icons.js';
import { DOC_TYPES } from '../constants.js';
import { field, opts, formModal, confirmBox, toast, pageHeader, emptyState } from '../ui.js';
import { actions, changes, inputs, rerender } from '../core.js';
import { liveApps } from '../stats.js';

let typeF = '';
let q = '';
const MAX_SOFT = 25 * 1024 * 1024;
const dateOf = (d) => toISO(new Date(d.addedAt || d.createdAt || Date.now()));

function rows() {
  const list = state.documents.filter((d) => (!typeF || d.type === typeF) && (!q || norm([d.name, d.type, d.fileRef, d.notes].join(' ')).includes(norm(q))))
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  if (!state.documents.length) {
    return emptyState({ ic: 'file', title: 'No documents yet', text: 'Keep track of your resumes, cover letters and portfolios, and link them to the jobs they were sent to. Files stay on this device. Nothing is uploaded.', actions: `<button class="btn btn-primary" data-action="addDocument">${icon('plus', 18)} Add document</button>` });
  }
  if (!list.length) return emptyState({ ic: 'search', title: 'No documents match' });
  return `<div class="card table-card"><div class="table-wrap"><table class="table"><thead><tr><th>Document</th><th>Type</th><th>Linked applications</th><th>Added</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
    ${list.map((d) => {
      const apps = (d.appIds || []).map(getApp).filter(Boolean);
      const ref = safeUrl(d.fileRef);
      return `<tr><td><div class="cell-main"><span class="doc-ic">${icon('file', 20)}</span><div><b>${esc(d.name)}</b>
        <div class="muted small">${d.blob ? `Stored on this device · ${fmtBytes(d.size)}` : d.fileRef ? (ref ? `<a href="${esc(ref)}" target="_blank" rel="noopener noreferrer">${esc(d.fileRef)}</a>` : `Local reference: ${esc(d.fileRef)}`) : 'No file attached'}</div></div></div></td>
        <td><span class="chip">${esc(d.type)}</span></td>
        <td>${apps.length ? apps.map((a) => `<a class="chip" href="#/applications/${a.id}">${esc(a.company)}</a>`).join(' ') : '<span class="muted">—</span>'}</td>
        <td class="nowrap">${fmtDate(dateOf(d))}</td>
        <td><div class="row-actions">${d.blob ? `<button class="icon-btn" data-action="openDocument" data-id="${d.id}" aria-label="Open ${esc(d.name)}" title="Open">${icon('link', 17)}</button><button class="icon-btn" data-action="downloadDocument" data-id="${d.id}" aria-label="Download ${esc(d.name)}" title="Download">${icon('download', 17)}</button>` : d.fileRef && !ref ? `<button class="icon-btn" data-action="copyRef" data-id="${d.id}" aria-label="Copy file path" title="Copy file path">${icon('copy', 17)}</button>` : ''}
        <button class="icon-btn" data-action="editDocument" data-id="${d.id}" aria-label="Edit ${esc(d.name)}" title="Edit">${icon('edit', 17)}</button>
        <button class="icon-btn danger" data-action="deleteDocument" data-id="${d.id}" aria-label="Delete ${esc(d.name)}" title="Delete">${icon('trash', 17)}</button></div></td></tr>`;
    }).join('')}</tbody></table></div></div>`;
}

export function render() {
  const bytes = state.documents.reduce((n, d) => n + (d.blob ? d.size || d.blob.size || 0 : 0), 0);
  return `${pageHeader('Documents', 'Organise resumes, cover letters, portfolios and certificates.', `<button class="btn btn-primary" data-action="addDocument">${icon('plus', 18)} Add document</button>`)}
  <div class="banner banner-info">${icon('shield', 22)}<div><b>Private by design.</b> Files are kept in your browser's local database on this device only. Nothing is uploaded. ${bytes ? `Currently storing ${fmtBytes(bytes)}.` : ''} Include attachments when you export a backup to move them to another device.</div></div>
  <div class="toolbar"><div class="search-box compact">${icon('search', 18)}<input type="search" placeholder="Search documents" value="${esc(q)}" data-input="docFilter" aria-label="Search documents"></div>
    <label class="inline-label">Type <select data-change="docFilter">${opts(DOC_TYPES, typeF, 'All')}</select></label></div>
  <div id="docRows">${rows()}</div>`;
}
export const title = 'Documents';

inputs.docFilter = (el) => { q = el.value; $('#docRows').innerHTML = rows(); };
changes.docFilter = (el) => { typeF = el.value; $('#docRows').innerHTML = rows(); };

export function openDocForm(doc = null, defaults = {}) {
  const isEdit = !!doc;
  const base = doc || { type: 'Resume', appIds: [], ...defaults };
  const apps = [...liveApps()].sort((a, b) => a.company.localeCompare(b.company));
  formModal({
    title: isEdit ? 'Edit document' : 'Add document', size: 'md', submitText: isEdit ? 'Save changes' : 'Add document',
    body: `<div class="form-grid">${field({ label: 'Name', name: 'name', value: base.name || '', placeholder: 'e.g. Resume – Product roles' })}
      ${field({ label: 'Type', name: 'type', type: 'select', options: opts(DOC_TYPES, base.type) })}</div>
      <div class="field"><label for="f_file">${isEdit && doc.blob ? 'Replace stored file (optional)' : 'File (optional)'}</label><input type="file" id="f_file" name="file"><small class="help">Stored only in this browser, on this device. ${isEdit && doc.blob ? `Current: ${esc(doc.fileName || doc.name)} (${fmtBytes(doc.size)}).` : ''}</small><small class="err" id="e_file" role="alert"></small></div>
      ${isEdit && doc.blob ? '<label class="check"><input type="checkbox" name="removeFile" value="1"> Remove the stored copy (keep the entry)</label>' : ''}
      ${field({ label: 'Local file path or link (optional)', name: 'fileRef', value: base.fileRef || '', placeholder: 'e.g. Documents/Resume.pdf or https://…', help: 'A reminder of where the original lives. Browsers cannot open local paths directly.' })}
      <fieldset class="form-section"><legend>Used for applications</legend>
        ${apps.length ? `<div class="check-list">${apps.map((a) => `<label class="check"><input type="checkbox" name="appIds[]" value="${a.id}" ${(base.appIds || []).includes(a.id) ? 'checked' : ''}> ${esc(a.title)} — ${esc(a.company)}</label>`).join('')}</div>` : '<p class="muted small">Add applications first to link documents to them.</p>'}</fieldset>
      ${field({ label: 'Notes', name: 'notes', type: 'textarea', rows: 2, value: base.notes || '' })}`,
    onSubmit: async (d, form) => {
      const file = $('#f_file', form).files[0];
      if (file && file.size > MAX_SOFT) {
        const ok = await confirmBox({ title: 'Large file', message: `${esc(file.name)} is ${fmtBytes(file.size)}. Large files use device storage. Store it anyway?`, confirmText: 'Store anyway' });
        if (!ok) return false;
      }
      const name = d.name || (file ? file.name.replace(/\.[^.]+$/, '') : '');
      if (!name) return { name: 'Enter a name or choose a file.' };
      const rec = { ...(doc || { addedAt: Date.now() }), name, type: d.type, fileRef: d.fileRef, notes: d.notes, appIds: d.appIds || [] };
      if (file) Object.assign(rec, { blob: file, size: file.size, mime: file.type, fileName: file.name });
      else if (d.removeFile) { delete rec.blob; delete rec.size; delete rec.mime; delete rec.fileName; }
      const saved = await save('documents', rec);
      for (const id of saved.appIds) if (!(doc?.appIds || []).includes(id)) await logActivity(id, 'document', `Document attached: ${saved.name}`);
      toast(isEdit ? 'Document updated.' : 'Document added.');
    },
  });
}
actions.addDocument = (el) => openDocForm(null, el?.dataset?.app ? { appIds: [el.dataset.app] } : {});
actions.editDocument = (el) => openDocForm(state.documents.find((d) => d.id === el.dataset.id));
actions.deleteDocument = async (el) => {
  const d = state.documents.find((x) => x.id === el.dataset.id);
  if (!(await confirmBox({ title: 'Delete document?', danger: true, confirmText: 'Delete', message: `Delete <b>${esc(d.name)}</b>${d.blob ? ' and its stored file' : ''}? This cannot be undone.` }))) return;
  await remove('documents', d.id);
  toast('Document deleted.');
};
actions.openDocument = (el) => {
  const d = state.documents.find((x) => x.id === el.dataset.id);
  const url = URL.createObjectURL(d.blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
actions.downloadDocument = (el) => {
  const d = state.documents.find((x) => x.id === el.dataset.id);
  const url = URL.createObjectURL(d.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = d.fileName || d.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
actions.copyRef = async (el) => {
  const d = state.documents.find((x) => x.id === el.dataset.id);
  toast((await copyText(d.fileRef)) ? 'Path copied.' : 'Could not copy.', 'success');
};
actions.detachDoc = async (el) => {
  const d = state.documents.find((x) => x.id === el.dataset.id);
  await save('documents', { ...d, appIds: (d.appIds || []).filter((i) => i !== el.dataset.app) });
  toast('Document detached.');
};
changes.attachDoc = async (el) => {
  if (!el.value) return;
  const d = state.documents.find((x) => x.id === el.value);
  await save('documents', { ...d, appIds: [...new Set([...(d.appIds || []), el.dataset.app])] });
  await logActivity(el.dataset.app, 'document', `Document attached: ${d.name}`);
  toast('Document attached.');
};
