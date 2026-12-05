import { state, save, remove } from '../store.js';
import { esc, $, fmtDate, norm, toISO } from '../util.js';
import { icon } from '../icons.js';
import { NOTE_CATEGORIES, STAR_TEMPLATE } from '../constants.js';
import { field, opts, formModal, confirmBox, toast, pageHeader, emptyState } from '../ui.js';
import { actions, inputs } from '../core.js';

let cat = '';
let q = '';

function listHTML() {
  const nq = norm(q);
  const list = state.notes.filter((n) => (!cat || n.category === cat) && (!nq || norm([n.title, n.body, n.tags, n.category].join(' ')).includes(nq)))
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
  if (!state.notes.length) {
    return emptyState({ ic: 'note', title: 'Your career workspace is empty', text: 'Capture research on companies, practise STAR stories, list common interview questions and plan your strategy.',
      actions: `<button class="btn btn-primary" data-action="newNote">${icon('plus', 18)} Write a note</button><button class="btn" data-action="newNote" data-cat="STAR Examples">New STAR example</button>` });
  }
  if (!list.length) return emptyState({ ic: 'search', title: 'No notes match your search' });
  return `<div class="card-grid">${list.map((n) => `<article class="card note-card">
    <div class="note-top"><span class="chip">${esc(n.category)}</span>${n.pinned ? `<span class="pin" title="Pinned">${icon('pin', 16)}</span>` : ''}</div>
    <h3><button class="link-btn" data-action="editNote" data-id="${n.id}">${esc(n.title || 'Untitled')}</button></h3>
    <p class="note-body">${esc(n.body)}</p>
    <div class="note-foot muted small">${n.tags ? esc(n.tags) + ' · ' : ''}Updated ${fmtDate(toISO(new Date(n.updatedAt || Date.now())), { month: 'short', day: 'numeric' })}</div></article>`).join('')}</div>`;
}

export function render() {
  const counts = (c) => state.notes.filter((n) => n.category === c).length;
  return `${pageHeader('Career notes', 'Your private workspace for preparation and planning.', `<button class="btn btn-primary" data-action="newNote">${icon('plus', 18)} New note</button>`)}
  <div class="toolbar"><div class="search-box compact">${icon('search', 18)}<input type="search" placeholder="Search notes" value="${esc(q)}" data-input="noteFilter" aria-label="Search notes"></div></div>
  <div class="tabs" role="group" aria-label="Note categories"><button class="${cat === '' ? 'on' : ''}" data-action="noteCat" data-c="" aria-pressed="${cat === ''}">All <span class="count">${state.notes.length}</span></button>
    ${NOTE_CATEGORIES.map((c) => `<button class="${cat === c ? 'on' : ''}" data-action="noteCat" data-c="${esc(c)}" aria-pressed="${cat === c}">${esc(c)} ${counts(c) ? `<span class="count">${counts(c)}</span>` : ''}</button>`).join('')}</div>
  <div id="noteList">${listHTML()}</div>`;
}
export const title = 'Career notes';

inputs.noteFilter = (el) => { q = el.value; $('#noteList').innerHTML = listHTML(); };
actions.noteCat = (el) => {
  cat = el.dataset.c;
  document.querySelectorAll('[data-action=noteCat]').forEach((b) => { const on = b.dataset.c === cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('#noteList').innerHTML = listHTML();
};

export function openNoteForm(n = null, defaults = {}) {
  const isEdit = !!n;
  const base = n || { category: 'General', ...defaults };
  formModal({
    title: isEdit ? 'Edit note' : 'New note', size: 'lg', submitText: 'Save note',
    extraFooter: isEdit ? '<button type="button" class="btn btn-danger-ghost" data-del>Delete</button>' : '',
    body: `<div class="form-grid">${field({ label: 'Title', name: 'title', value: base.title || '', required: true, cls: 'span2' })}
      ${field({ label: 'Category', name: 'category', type: 'select', options: opts(NOTE_CATEGORIES, base.category) })}
      ${field({ label: 'Tags', name: 'tags', value: base.tags || '', placeholder: 'comma separated' })}
      ${field({ label: 'Note', name: 'body', type: 'textarea', rows: 14, value: base.body || (base.category === 'STAR Examples' ? STAR_TEMPLATE : ''), cls: 'span2', help: base.category === 'STAR Examples' ? 'Tip: Situation, Task, Action, Result.' : '' })}
      <label class="check span2"><input type="checkbox" name="pinned" value="1" ${base.pinned ? 'checked' : ''}> Pin to the top</label></div>`,
    onMount: (dlg, form) => {
      const sel = $('[name=category]', form);
      const body = $('[name=body]', form);
      sel.addEventListener('change', () => {
        if (sel.value === 'STAR Examples' && !body.value.trim()) body.value = STAR_TEMPLATE;
      });
      $('[data-del]', form)?.addEventListener('click', async () => {
        if (await confirmBox({ title: 'Delete note?', danger: true, confirmText: 'Delete', message: `Delete “${esc(n.title)}”?` })) {
          await remove('notes', n.id);
          document.querySelector('#modal').close();
          toast('Note deleted.');
        }
      });
    },
    onSubmit: async (d) => {
      if (!d.title) return { title: 'Title is required.' };
      await save('notes', { ...(n || {}), title: d.title, category: d.category, tags: d.tags, body: d.body, pinned: !!d.pinned });
      toast('Note saved.');
    },
  });
}
actions.newNote = (el) => openNoteForm(null, { category: el?.dataset?.cat || cat || 'General' });
actions.editNote = (el) => openNoteForm(state.notes.find((n) => n.id === el.dataset.id));
