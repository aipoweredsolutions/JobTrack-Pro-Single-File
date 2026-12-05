// Shared UI primitives: modal, confirm dialog, toasts, form helpers, badges.
import { esc, $, $$ } from './util.js';
import { icon } from './icons.js';
import { statusById } from './store.js';

// ---- Toasts -----------------------------------------------------------------
export function toast(msg, type = 'success', opts = {}) {
  const host = $('#toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const ic = type === 'error' ? 'alert' : type === 'info' ? 'bell' : 'check';
  el.innerHTML = `${icon(ic, 18)}<span>${esc(msg)}</span>`;
  if (opts.action) {
    const b = document.createElement('button');
    b.className = 'btn btn-sm btn-ghost';
    b.textContent = opts.action.label;
    b.onclick = () => {
      opts.action.fn();
      el.remove();
    };
    el.appendChild(b);
  }
  const x = document.createElement('button');
  x.className = 'icon-btn';
  x.setAttribute('aria-label', 'Dismiss');
  x.innerHTML = icon('x', 16);
  x.onclick = () => el.remove();
  el.appendChild(x);
  host.appendChild(el);
  if (!opts.sticky) setTimeout(() => el.remove(), type === 'error' ? 7000 : 4200);
  return el;
}

// ---- Modal ------------------------------------------------------------------
let closeHook = null;
export function openModal({ title, body, footer = '', size = 'md', form = false, onMount, onClose, id = '' }) {
  const dlg = $('#modal');
  closeHook = onClose || null;
  const inner = `<header class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close dialog">${icon('x')}</button></header>
    <div class="modal-body">${body}</div>${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}`;
  dlg.className = `modal modal-${size}`;
  dlg.setAttribute('aria-labelledby', 'modal-title');
  dlg.innerHTML = form ? `<form class="modal-card" novalidate ${id ? `id="${id}"` : ''}>${inner}</form>` : `<div class="modal-card">${inner}</div>`;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  const bodyEl = $('.modal-body', dlg);
  if (bodyEl) bodyEl.scrollTop = 0;
  onMount?.(dlg);
  return dlg;
}
export function closeModal() {
  const dlg = $('#modal');
  if (dlg.open) dlg.close();
}
export function initModal() {
  const dlg = $('#modal');
  dlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeModal();
    else if (e.target === dlg && !$('form', dlg)) closeModal();
  });
  dlg.addEventListener('close', () => {
    if (dlg.open) return; // another dialog was opened in the meantime; leave it alone
    dlg.innerHTML = '';
    const h = closeHook;
    closeHook = null;
    h?.();
  });
}

/** A modal containing a validated form. onSubmit(data, form) may return an errors object, or throw. */
export function formModal({ title, body, submitText = 'Save', size = 'md', onSubmit, extraFooter = '', onMount, danger = false }) {
  const footer = `${extraFooter}<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>Cancel</button><button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitText)}</button>`;
  return openModal({
    title, body, footer, size, form: true,
    onMount: (dlg) => {
      const form = $('form', dlg);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (form.dataset.busy) return;
        form.dataset.busy = '1';
        const submit = $('[type=submit]', form);
        submit.disabled = true;
        try {
          const errors = await onSubmit(readForm(form), form);
          if (errors === false) return; // handler keeps the dialog open (multi-step forms)
          if (errors && Object.keys(errors).length) showErrors(form, errors);
          else closeModal();
        } catch (err) {
          console.error(err);
          toast(err?.message || 'Something went wrong while saving.', 'error');
        } finally {
          delete form.dataset.busy;
          submit.disabled = false;
        }
      });
      onMount?.(dlg, form);
      const first = $('input:not([type=hidden]),select,textarea', form);
      first?.focus?.();
    },
  });
}

// ---- Confirm ------------------------------------------------------------------
export function confirmBox({ title = 'Are you sure?', message = '', confirmText = 'Confirm', danger = false, requireText = '', checkbox = null }) {
  const dlg = $('#confirm');
  return new Promise((resolve) => {
    dlg.innerHTML = `<form class="modal-card" method="dialog">
      <header class="modal-head"><h2>${esc(title)}</h2></header>
      <div class="modal-body"><p>${message}</p>
      ${requireText ? `<label class="field"><span>Type <b>${esc(requireText)}</b> to confirm</span><input id="confirm-text" autocomplete="off" autocapitalize="characters"></label>` : ''}
      ${checkbox ? `<label class="check"><input type="checkbox" id="confirm-check" ${checkbox.checked ? 'checked' : ''}> ${esc(checkbox.label)}</label>` : ''}</div>
      <footer class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-ghost" id="confirm-no">Cancel</button>
      <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-yes" ${requireText ? 'disabled' : ''}>${esc(confirmText)}</button></footer></form>`;
    let result = false;
    const text = $('#confirm-text', dlg);
    if (text) text.addEventListener('input', () => ($('#confirm-yes', dlg).disabled = text.value.trim() !== requireText));
    $('#confirm-no', dlg).onclick = () => dlg.close();
    $('form', dlg).addEventListener('submit', (e) => {
      e.preventDefault();
      if (text && text.value.trim() !== requireText) return;
      result = checkbox ? { checked: $('#confirm-check', dlg).checked } : true;
      dlg.close();
    });
    dlg.addEventListener('close', () => resolve(result), { once: true });
    dlg.showModal();
    ($('#confirm-text', dlg) || $('#confirm-no', dlg)).focus();
  });
}

// ---- Forms --------------------------------------------------------------------
export function opts(list, selected = '', placeholder = null) {
  const items = list.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  let h = placeholder != null ? `<option value="">${esc(placeholder)}</option>` : '';
  h += items.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(selected) ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
  return h;
}

export function field({ label, name, type = 'text', value = '', required = false, options = '', placeholder = '', list = '', help = '', cls = '', attrs = '', rows = 3 }) {
  const id = 'f_' + name;
  const common = `id="${id}" name="${name}" ${required ? 'required aria-required="true"' : ''} aria-describedby="e_${name}" ${attrs}`;
  let input;
  if (type === 'select') input = `<select ${common}>${options}</select>`;
  else if (type === 'textarea') input = `<textarea ${common} rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`;
  else input = `<input ${common} type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${list ? `list="${list}"` : ''}>`;
  return `<div class="field ${cls}"><label for="${id}">${esc(label)}${required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>${input}${help ? `<small class="help">${help}</small>` : ''}<small class="err" id="e_${name}" role="alert"></small></div>`;
}

export function readForm(form) {
  const out = {};
  const fd = new FormData(form);
  for (const k of new Set(fd.keys())) {
    const vals = fd.getAll(k).map((v) => (typeof v === 'string' ? v.trim() : v));
    out[k.replace(/\[\]$/, '')] = k.endsWith('[]') ? vals : vals[0];
  }
  return out;
}

export function showErrors(form, errors) {
  $$('.err', form).forEach((e) => (e.textContent = ''));
  $$('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
  let first = null;
  for (const [k, msg] of Object.entries(errors)) {
    const e = $(`#e_${k}`, form);
    const input = $(`[name="${k}"]`, form);
    if (e) e.textContent = msg;
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      first ||= input;
    }
  }
  first?.focus();
  if (!first) toast(Object.values(errors)[0], 'error');
}

// ---- Fragments ------------------------------------------------------------------
export const statusBadge = (id) => {
  const s = statusById(id);
  return `<span class="badge" style="--c:${esc(s.color)}">${esc(s.name)}</span>`;
};
export const priorityBadge = (p) => (p ? `<span class="pri pri-${esc(p.toLowerCase())}">${esc(p)}</span>` : '');
export const outcomeBadge = (o) => {
  const c = { Scheduled: '#7c6cf0', 'Completed – awaiting result': '#e59a1a', 'Passed / advanced': '#1fa37a', 'Not selected': '#e0493e', Rescheduled: '#2b8fd6', Cancelled: '#6b7280' }[o] || '#7c6cf0';
  return `<span class="badge" style="--c:${c}">${esc(o || 'Scheduled')}</span>`;
};

export function pageHeader(title, sub = '', actions = '') {
  return `<div class="page-head"><div><h1 id="page-title" tabindex="-1">${esc(title)}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div><div class="page-actions">${actions}</div></div>`;
}

export function emptyState({ ic = 'briefcase', title, text = '', actions = '' }) {
  return `<div class="empty"><div class="empty-ic">${icon(ic, 34)}</div><h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ''}${actions ? `<div class="empty-actions">${actions}</div>` : ''}</div>`;
}

export const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function avatar(name, cls = '') {
  let h = 0;
  for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `<span class="avatar ${cls}" style="--h:${h}" aria-hidden="true">${esc(initials(name))}</span>`;
}
