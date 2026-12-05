import { state, statuses, changeStatus, statusById } from '../store.js';
import { esc, $, $$, fmtDate, relDate, norm, today, diffDays } from '../util.js';
import { icon } from '../icons.js';
import { opts, toast, pageHeader, priorityBadge, avatar, emptyState } from '../ui.js';
import { actions, inputs } from '../core.js';
import { liveApps } from '../stats.js';
import { kindOf } from '../store.js';

let q = '';

function cardHTML(a) {
  const wish = kindOf(a) === 'wishlist';
  const dl = a.deadline && wish ? diffDays(today(), a.deadline) : null;
  return `<article class="kcard" draggable="true" data-id="${a.id}">
    <div class="kcard-top">${avatar(a.company)}<div class="grow"><a class="app-link" href="#/applications/${a.id}" draggable="false">${esc(a.title)}</a><div class="muted small">${esc(a.company)}</div></div>${priorityBadge(a.priority)}</div>
    <div class="kcard-meta muted small">${a.location ? esc(a.location) : ''}${a.appliedDate ? ` · Applied ${fmtDate(a.appliedDate, { month: 'short', day: 'numeric' })}` : ''}</div>
    ${dl !== null ? `<div class="chip ${dl < 0 ? 'chip-danger' : dl <= 3 ? 'chip-warn' : ''}">Deadline ${relDate(a.deadline).toLowerCase()}</div>` : ''}
    <label class="sr-only" for="mv-${a.id}">Move ${esc(a.title)} to</label>
    <select class="status-select move" id="mv-${a.id}" data-change="rowStatus" data-id="${a.id}">${opts(statuses().map((s) => ({ value: s.id, label: 'Move to: ' + s.name })), a.status)}</select>
  </article>`;
}

function boardHTML() {
  const apps = liveApps().filter((a) => !q || norm([a.title, a.company, a.location].join(' ')).includes(norm(q)));
  return statuses().map((s) => {
    const list = apps.filter((a) => a.status === s.id);
    return `<section class="kcol" data-status="${s.id}" aria-label="${esc(s.name)}, ${list.length} applications">
      <header class="kcol-head" style="--c:${esc(s.color)}"><span class="kdot"></span><h2>${esc(s.name)}</h2><span class="count">${list.length}</span>
        <button class="icon-btn" data-action="newApp" data-status="${s.id}" aria-label="Add application to ${esc(s.name)}" title="Add">${icon('plus', 16)}</button></header>
      <div class="kcol-body">${list.map(cardHTML).join('') || '<div class="kempty">Drop cards here</div>'}</div></section>`;
  }).join('');
}

export function render() {
  if (!state.applications.length) {
    return `${pageHeader('Pipeline')}${emptyState({ ic: 'kanban', title: 'Your pipeline is empty', text: 'Add applications to see them on a drag-and-drop board by status.', actions: `<button class="btn btn-primary" data-action="wizard">${icon('rocket', 18)} Add your first application</button>` })}`;
  }
  return `${pageHeader('Pipeline', 'Drag cards between columns to update their status. On touch screens or with a keyboard, use the “Move to” menu on each card.',
    `<div class="search-box compact">${icon('search', 18)}<input type="search" placeholder="Filter board" value="${esc(q)}" data-input="boardFilter" aria-label="Filter board"></div>`)}
    <div class="board" id="board">${boardHTML()}</div>`;
}
export const title = 'Pipeline';

inputs.boardFilter = (el) => {
  q = el.value;
  $('#board').innerHTML = boardHTML();
};

export function mount() {
  const board = $('#board');
  if (!board) return;
  let dragId = null;
  board.addEventListener('dragstart', (e) => {
    const c = e.target.closest?.('.kcard');
    if (!c) return;
    dragId = c.dataset.id;
    c.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  board.addEventListener('dragend', (e) => {
    e.target.closest?.('.kcard')?.classList.remove('dragging');
    $$('.kcol.over', board).forEach((c) => c.classList.remove('over'));
  });
  board.addEventListener('dragover', (e) => {
    const col = e.target.closest?.('.kcol');
    if (!col || !dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    $$('.kcol.over', board).forEach((c) => c !== col && c.classList.remove('over'));
    col.classList.add('over');
  });
  board.addEventListener('drop', async (e) => {
    const col = e.target.closest?.('.kcol');
    if (!col || !dragId) return;
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || dragId;
    dragId = null;
    col.classList.remove('over');
    const app = state.applications.find((a) => a.id === id);
    if (app && app.status !== col.dataset.status) {
      await changeStatus(id, col.dataset.status);
      toast(`Moved to ${statusById(col.dataset.status).name}.`);
    }
  });
}
