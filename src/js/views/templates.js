import { state, save, remove, getApp } from '../store.js';
import { esc, $, today, fmtDate, copyText, cmp } from '../util.js';
import { icon } from '../icons.js';
import { DEFAULT_TEMPLATES, TEMPLATE_VARS } from '../constants.js';
import { field, opts, formModal, openModal, closeModal, confirmBox, toast, pageHeader, emptyState } from '../ui.js';
import { actions, rerender } from '../core.js';
import { liveApps } from '../stats.js';

/** Replace {{placeholders}} with real values from an application. Unknown ones become [bracketed] prompts. */
export function fillTemplate(text, app) {
  const next = app ? state.interviews.filter((i) => i.appId === app.id).sort((a, b) => cmp(b.date, a.date))[0] : null;
  const upcoming = app ? state.interviews.filter((i) => i.appId === app.id && i.date >= today()).sort((a, b) => cmp(a.date, b.date))[0] : null;
  const iv = upcoming || next;
  const vars = {
    name: state.settings.userName || '[Your name]',
    company: app?.company || '[Company]',
    title: app?.title || '[Job title]',
    contact: app?.contactName || 'Hiring Team',
    appliedDate: app?.appliedDate ? fmtDate(app.appliedDate) : '[date applied]',
    interviewDate: iv ? fmtDate(iv.date, { weekday: 'long', month: 'long', day: 'numeric' }) + (iv.time ? '' : '') : '[interview date]',
    today: fmtDate(today()),
  };
  return String(text || '').replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m);
}

export function render() {
  const groups = {};
  for (const t of [...state.templates].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))) (groups[t.category] ||= []).push(t);
  const missing = DEFAULT_TEMPLATES.filter((d) => !state.templates.some((t) => t.id === d.id));
  return `${pageHeader('Email templates', 'Professional, editable emails for every stage of your search.',
    `${missing.length ? `<button class="btn" data-action="restoreTemplates">Restore ${missing.length} default${missing.length > 1 ? 's' : ''}</button>` : ''}<button class="btn btn-primary" data-action="newTemplate">${icon('plus', 18)} New template</button>`)}
  <p class="muted">Placeholders such as <code>{{company}}</code> are filled in automatically from the application you choose. Add your name in <a href="#/settings">Settings</a> to complete your sign-off.</p>
  ${state.templates.length ? Object.entries(groups).map(([cat, list]) => `<h2 class="section-title">${esc(cat)}</h2><div class="card-grid">${list.map((t) => `
    <article class="card tpl-card"><h3>${esc(t.name)}</h3><p class="muted small tpl-subject">${esc(t.subject)}</p><p class="small tpl-body">${esc(t.body)}</p>
    <div class="tpl-actions"><button class="btn btn-sm btn-primary" data-action="useTemplate" data-tpl="${t.id}">Use</button>
      <button class="btn btn-sm" data-action="copyTemplate" data-id="${t.id}">${icon('copy', 15)} Copy</button>
      <button class="btn btn-sm" data-action="editTemplate" data-id="${t.id}">${icon('edit', 15)} Edit</button>
      <button class="icon-btn danger" data-action="deleteTemplate" data-id="${t.id}" aria-label="Delete template ${esc(t.name)}" title="Delete">${icon('trash', 16)}</button></div></article>`).join('')}</div>`).join('')
    : emptyState({ ic: 'mail', title: 'No templates', text: 'Create your own or restore the defaults.', actions: '<button class="btn btn-primary" data-action="restoreTemplates">Restore defaults</button>' })}`;
}
export const title = 'Email templates';

actions.copyTemplate = async (el) => {
  const t = state.templates.find((x) => x.id === el.dataset.id);
  const ok = await copyText(`Subject: ${t.subject}\n\n${t.body}`);
  toast(ok ? 'Template copied (placeholders unfilled).' : 'Could not copy.', ok ? 'success' : 'error');
};
actions.restoreTemplates = async () => {
  const now = Date.now();
  for (const d of DEFAULT_TEMPLATES) if (!state.templates.some((t) => t.id === d.id)) await save('templates', { ...d, createdAt: now }, { silent: true });
  rerender();
  toast('Default templates restored.');
};
actions.deleteTemplate = async (el) => {
  const t = state.templates.find((x) => x.id === el.dataset.id);
  if (!(await confirmBox({ title: 'Delete template?', danger: true, confirmText: 'Delete', message: `Delete “${esc(t.name)}”? ${t.builtin ? 'You can restore default templates later.' : ''}` }))) return;
  await remove('templates', t.id);
  toast('Template deleted.');
};

const CATS = ['Application follow-up', 'Interview confirmation', 'Thank-you', 'Interview rescheduling', 'Offer acceptance', 'Offer negotiation', 'Professional withdrawal', 'Other'];
export function openTemplateForm(t = null) {
  formModal({
    title: t ? 'Edit template' : 'New template', size: 'lg', submitText: 'Save template',
    extraFooter: t?.builtin && DEFAULT_TEMPLATES.find((d) => d.id === t.id) ? '<button type="button" class="btn" data-reset>Reset to default</button>' : '',
    body: `<div class="form-grid">${field({ label: 'Template name', name: 'name', value: t?.name || '', required: true })}
      ${field({ label: 'Category', name: 'category', type: 'select', options: opts([...new Set([...CATS, t?.category].filter(Boolean))], t?.category || 'Other') })}
      ${field({ label: 'Subject line', name: 'subject', value: t?.subject || '', cls: 'span2' })}
      ${field({ label: 'Message', name: 'body', type: 'textarea', rows: 12, value: t?.body || '', required: true, cls: 'span2' })}</div>
      <p class="small muted">Available placeholders: ${TEMPLATE_VARS.map(([k, d]) => `<code title="${esc(d)}">${k}</code>`).join(' ')}</p>`,
    onMount: (dlg, form) => {
      $('[data-reset]', form)?.addEventListener('click', () => {
        const d = DEFAULT_TEMPLATES.find((x) => x.id === t.id);
        $('[name=name]', form).value = d.name;
        $('[name=subject]', form).value = d.subject;
        $('[name=body]', form).value = d.body;
        toast('Default text loaded. Press Save to keep it.', 'info');
      });
    },
    onSubmit: async (d) => {
      const e = {};
      if (!d.name) e.name = 'Name is required.';
      if (!d.body) e.body = 'Message is required.';
      if (Object.keys(e).length) return e;
      await save('templates', { ...(t || { builtin: false }), name: d.name, category: d.category, subject: d.subject, body: d.body });
      toast('Template saved.');
    },
  });
}
actions.newTemplate = () => openTemplateForm();
actions.editTemplate = (el) => openTemplateForm(state.templates.find((x) => x.id === el.dataset.id));

actions.useTemplate = (el) => {
  const tpls = state.templates;
  if (!tpls.length) return toast('You have no templates. Restore the defaults on the Templates page.', 'info');
  const apps = [...liveApps()].sort((a, b) => a.company.localeCompare(b.company));
  const startTpl = tpls.find((t) => t.id === el.dataset.tpl) || tpls[0];
  const appId = el.dataset.app || '';
  openModal({
    title: 'Write an email', size: 'lg',
    body: `<div class="form-grid">
      <div class="field"><label for="u_tpl">Template</label><select id="u_tpl">${opts(tpls.map((t) => ({ value: t.id, label: t.name })), startTpl.id)}</select></div>
      <div class="field"><label for="u_app">Fill in details from</label><select id="u_app">${opts(apps.map((a) => ({ value: a.id, label: `${a.title} — ${a.company}` })), appId, '— Choose an application —')}</select></div>
      <div class="field span2"><label for="u_sub">Subject</label><input id="u_sub"></div>
      <div class="field span2"><label for="u_body">Message <span class="muted small">(edit freely, then copy)</span></label><textarea id="u_body" rows="13"></textarea></div></div>
      <p class="small muted" id="u_warn"></p>`,
    footer: `<button class="btn" id="u_mail">${icon('mail', 16)} Open in email app</button><span class="spacer"></span><button class="btn" id="u_cs">Copy subject</button><button class="btn btn-primary" id="u_cb">${icon('copy', 16)} Copy message</button>`,
    onMount: (dlg) => {
      const fill = () => {
        const t = tpls.find((x) => x.id === $('#u_tpl', dlg).value);
        const a = getApp($('#u_app', dlg).value);
        $('#u_sub', dlg).value = fillTemplate(t.subject, a);
        $('#u_body', dlg).value = fillTemplate(t.body, a);
        warn();
      };
      const warn = () => {
        const left = ($('#u_body', dlg).value.match(/\[[^\]]+\]/g) || []);
        $('#u_warn', dlg).textContent = left.length ? `Remember to replace: ${[...new Set(left)].join(', ')}` : '';
      };
      $('#u_tpl', dlg).onchange = fill;
      $('#u_app', dlg).onchange = fill;
      $('#u_body', dlg).oninput = warn;
      $('#u_cs', dlg).onclick = async () => toast((await copyText($('#u_sub', dlg).value)) ? 'Subject copied.' : 'Could not copy.', 'success');
      $('#u_cb', dlg).onclick = async () => toast((await copyText($('#u_body', dlg).value)) ? 'Message copied to clipboard.' : 'Could not copy.', 'success');
      $('#u_mail', dlg).onclick = () => {
        const a = getApp($('#u_app', dlg).value);
        location.href = `mailto:${encodeURIComponent(a?.contactEmail || '')}?subject=${encodeURIComponent($('#u_sub', dlg).value)}&body=${encodeURIComponent($('#u_body', dlg).value)}`;
      };
      fill();
    },
  });
};
