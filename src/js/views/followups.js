import { state, save, remove, getApp, validateFollowup, logActivity, saveSettings, appLabel } from '../store.js';
import { esc, $, today, toISO, fmtDate, relDate, cmp, copyText, addDays } from '../util.js';
import { icon } from '../icons.js';
import { field, opts, formModal, closeModal, confirmBox, toast, pageHeader, emptyState } from '../ui.js';
import { actions, changes, rerender } from '../core.js';
import { liveApps, overdueFollowups } from '../stats.js';
import { fillTemplate } from './templates.js';

let showDone = false;

export function notificationNotice() {
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `<div class="card notice" id="notifyNotice"><div class="notice-ic">${icon('bell', 22)}</div><div class="grow">
    <h3>How reminders work</h3>
    <p>JobTrack Pro shows <b>in-app reminders</b>: overdue and due follow-ups appear on your dashboard, in the bell at the top of the screen, and on this page whenever you open the app.</p>
    <p class="muted small"><b>Limits of browser notifications:</b> this app has no server, so it cannot wake your device or send a notification while it is closed. If you enable alerts below, your browser can show a notification <em>only while JobTrack Pro is open</em> (for example in a tab or an installed window). Make a habit of opening the app daily, or export your calendar (.ics) to get alerts from your phone's calendar app.</p>
    ${perm === 'unsupported' ? '<p class="small">This browser does not support notifications.</p>' : `<div class="notice-actions">
      <label class="switch"><input type="checkbox" data-change="toggleNotify" ${state.settings.notify && perm === 'granted' ? 'checked' : ''} ${perm === 'denied' ? 'disabled' : ''}><span></span> Show a notification when the app is open and follow-ups are due</label>
      ${perm === 'denied' ? '<span class="small text-danger">Notifications are blocked in your browser settings.</span>' : ''}</div>`}
  </div></div>`;
}

changes.toggleNotify = async (el) => {
  if (!el.checked) {
    await saveSettings({ notify: false });
    toast('Open-app notifications turned off.', 'info');
    return;
  }
  try {
    const p = await Notification.requestPermission();
    if (p === 'granted') {
      await saveSettings({ notify: true });
      toast('Enabled. You will be notified while JobTrack Pro is open.', 'success');
    } else {
      el.checked = false;
      toast('Permission was not granted. In-app reminders still work.', 'info');
    }
  } catch {
    el.checked = false;
    toast('Notifications are not available here.', 'error');
  }
};

function item(f) {
  const a = getApp(f.appId);
  const overdue = f.status !== 'done' && f.date < today();
  return `<li class="card fu-item ${f.status === 'done' ? 'is-done' : ''} ${overdue ? 'is-overdue' : ''}">
    <button class="check-btn lg ${f.status === 'done' ? 'on' : ''}" data-action="toggleFollowup" data-id="${f.id}" aria-pressed="${f.status === 'done'}" aria-label="${f.status === 'done' ? 'Mark as pending' : 'Mark as completed'}: ${esc(f.subject || 'follow-up')}">${f.status === 'done' ? icon('check', 16) : ''}</button>
    <div class="grow"><div class="fu-title"><button class="link-btn" data-action="editFollowup" data-id="${f.id}">${esc(f.subject || 'Follow-up')}</button></div>
      <div class="muted small">${a ? `<a href="#/applications/${a.id}">${esc(a.title)} · ${esc(a.company)}</a>` : 'Application deleted'}</div>
      ${f.message ? `<p class="small fu-msg">${esc(f.message)}</p>` : ''}</div>
    <div class="fu-side"><span class="chip ${overdue ? 'chip-danger' : f.date === today() ? 'chip-warn' : ''}">${f.status === 'done' ? 'Done ' + fmtDate(toISO(new Date(f.completedAt || Date.now())), { month: 'short', day: 'numeric' }) : `${fmtDate(f.date, { month: 'short', day: 'numeric' })} · ${relDate(f.date)}`}</span>
      <div class="row-actions"><button class="icon-btn" data-action="copyFollowup" data-id="${f.id}" aria-label="Copy message" title="Copy message">${icon('copy', 17)}</button>
      <button class="icon-btn" data-action="editFollowup" data-id="${f.id}" aria-label="Edit" title="Edit">${icon('edit', 17)}</button>
      <button class="icon-btn danger" data-action="deleteFollowup" data-id="${f.id}" aria-label="Delete" title="Delete">${icon('trash', 17)}</button></div></div></li>`;
}

export function render() {
  const t = today();
  const pending = state.followups.filter((f) => f.status !== 'done');
  const overdue = pending.filter((f) => f.date < t).sort((a, b) => cmp(a.date, b.date));
  const dueToday = pending.filter((f) => f.date === t);
  const upcoming = pending.filter((f) => f.date > t).sort((a, b) => cmp(a.date, b.date));
  const done = state.followups.filter((f) => f.status === 'done').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  const section = (title, list, cls = '') => (list.length ? `<h2 class="section-title ${cls}">${title} <span class="count">${list.length}</span></h2><ul class="stack plain">${list.map(item).join('')}</ul>` : '');
  return `${pageHeader('Follow-ups', 'Never let an application go quiet.', `<a class="btn" href="#/templates">${icon('mail', 18)} Email templates</a><button class="btn btn-primary" data-action="addFollowup">${icon('plus', 18)} Schedule follow-up</button>`)}
  ${overdue.length ? `<div class="banner banner-danger" role="alert">${icon('alert', 22)}<div><b>${overdue.length} overdue follow-up${overdue.length > 1 ? 's' : ''}</b><div class="small">These were due before today. Send them or reschedule.</div></div></div>` : ''}
  ${!state.followups.length ? emptyState({ ic: 'mail', title: 'No follow-ups scheduled', text: 'A polite follow-up a week after applying can double your response rate. Schedule one so you never forget.', actions: `<button class="btn btn-primary" data-action="addFollowup">${icon('plus', 18)} Schedule follow-up</button>` }) : ''}
  ${section('Overdue', overdue, 'text-danger')}${section('Due today', dueToday)}${section('Upcoming', upcoming)}
  ${pending.length === 0 && state.followups.length ? '<p class="muted">All caught up. No pending follow-ups.</p>' : ''}
  ${done.length ? `<h2 class="section-title">Completed <span class="count">${done.length}</span> <button class="btn btn-sm btn-ghost" data-action="toggleDone">${showDone ? 'Hide' : 'Show'}</button></h2>${showDone ? `<ul class="stack plain">${done.map(item).join('')}</ul>` : ''}` : ''}
  ${notificationNotice()}`;
}
export const title = 'Follow-ups';

actions.toggleDone = () => {
  showDone = !showDone;
  rerender();
};
actions.toggleFollowup = async (el) => {
  const f = state.followups.find((x) => x.id === el.dataset.id);
  const done = f.status !== 'done';
  await save('followups', { ...f, status: done ? 'done' : 'pending', completedAt: done ? Date.now() : null });
  if (f.appId) await logActivity(f.appId, 'followup', done ? `Follow-up completed: ${f.subject || fmtDate(f.date)}` : `Follow-up reopened: ${f.subject || fmtDate(f.date)}`);
  toast(done ? 'Follow-up marked as done.' : 'Follow-up marked as pending.');
};
actions.copyFollowup = async (el) => {
  const f = state.followups.find((x) => x.id === el.dataset.id);
  const ok = await copyText(`${f.subject ? 'Subject: ' + f.subject + '\n\n' : ''}${f.message || ''}`);
  toast(ok ? 'Copied to clipboard.' : 'Could not copy. Select the text and copy manually.', ok ? 'success' : 'error');
};
actions.deleteFollowup = async (el) => {
  const f = state.followups.find((x) => x.id === el.dataset.id);
  if (!(await confirmBox({ title: 'Delete follow-up?', danger: true, confirmText: 'Delete', message: `Delete “${esc(f.subject || 'this follow-up')}”?` }))) return;
  await remove('followups', f.id);
  toast('Follow-up deleted.');
};

export function openFollowupForm(f = null, defaults = {}) {
  const isEdit = !!f;
  const base = f || { date: addDays(today(), 7), ...defaults };
  const apps = [...liveApps()].sort((a, b) => a.company.localeCompare(b.company));
  const tpls = state.templates;
  formModal({
    title: isEdit ? 'Edit follow-up' : 'Schedule follow-up', size: 'md', submitText: isEdit ? 'Save changes' : 'Schedule',
    extraFooter: isEdit ? `<button type="button" class="btn" data-copy>${icon('copy', 16)} Copy</button>` : '',
    body: `${field({ label: 'Application', name: 'appId', type: 'select', required: true, options: opts(apps.map((a) => ({ value: a.id, label: `${a.title} — ${a.company}` })), base.appId || '', 'Choose an application…') })}
      <div class="form-grid">${field({ label: 'Follow-up date', name: 'date', type: 'date', value: base.date || '', required: true })}
      ${field({ label: 'Status', name: 'status', type: 'select', options: opts([{ value: 'pending', label: 'Pending' }, { value: 'done', label: 'Completed' }], base.status || 'pending') })}</div>
      ${field({ label: 'Subject', name: 'subject', value: base.subject || '', placeholder: 'e.g. Following up on my application' })}
      <div class="field"><label for="f_tpl">Start from a template</label><select id="f_tpl"><option value="">— None —</option>${tpls.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div>
      ${field({ label: 'Message', name: 'message', type: 'textarea', rows: 8, value: base.message || '', help: 'Write your follow-up message or pick a template above. You can copy it when it is time to send.' })}`,
    onMount: (dlg, form) => {
      $('#f_tpl', form).addEventListener('change', (e) => {
        const t = state.templates.find((x) => x.id === e.target.value);
        if (!t) return;
        const a = getApp($('[name=appId]', form).value);
        $('[name=message]', form).value = fillTemplate(t.body, a);
        const s = $('[name=subject]', form);
        s.value = fillTemplate(t.subject, a);
      });
      $('[data-copy]', form)?.addEventListener('click', async () => {
        const ok = await copyText(`Subject: ${$('[name=subject]', form).value}\n\n${$('[name=message]', form).value}`);
        toast(ok ? 'Copied to clipboard.' : 'Could not copy.', ok ? 'success' : 'error');
      });
    },
    onSubmit: async (d) => {
      const errors = validateFollowup(d);
      if (Object.keys(errors).length) return errors;
      const done = d.status === 'done';
      const rec = { ...(f || {}), appId: d.appId, date: d.date, subject: d.subject, message: d.message, status: done ? 'done' : 'pending', completedAt: done ? f?.completedAt || Date.now() : null };
      await save('followups', rec);
      await logActivity(d.appId, 'followup', isEdit ? `Follow-up updated for ${fmtDate(d.date)}` : `Follow-up scheduled for ${fmtDate(d.date)}`);
      toast(isEdit ? 'Follow-up updated.' : 'Follow-up scheduled.');
    },
  });
}
actions.addFollowup = (el) => openFollowupForm(null, { appId: el?.dataset?.app || '' });
actions.editFollowup = (el) => {
  const f = state.followups.find((x) => x.id === el.dataset.id);
  if (f) openFollowupForm(f);
};
