import { state, save, remove, getApp, kindOf, validateInterview, changeStatus, logActivity, firstStatusOfKind, appLabel } from '../store.js';
import { esc, $, today, fmtDate, fmtTime, relDate, cmp, safeUrl, norm } from '../util.js';
import { icon } from '../icons.js';
import { INTERVIEW_STAGES, INTERVIEW_FORMATS, INTERVIEW_OUTCOMES } from '../constants.js';
import { field, opts, formModal, closeModal, confirmBox, toast, pageHeader, emptyState, outcomeBadge } from '../ui.js';
import { actions, changes, inputs, prefs, rerender } from '../core.js';
import { calendarHTML } from './calendar.js';
import { liveApps } from '../stats.js';

let tab = 'list';
const FIL = { q: '', outcome: '' };

const sortKey = (i) => i.date + (i.time || '00:00');
function timezones() {
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  let zones = [];
  try { zones = Intl.supportedValuesOf('timeZone'); } catch { zones = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney']; }
  return [...new Set([local, 'UTC', ...zones])];
}

function card(i) {
  const url = safeUrl(i.location);
  const app = getApp(i.appId);
  const past = i.date < today();
  return `<article class="card int-card ${past ? 'is-past' : ''}">
    <div class="date-chip lg"><b>${fmtDate(i.date, { day: 'numeric' })}</b><span>${fmtDate(i.date, { month: 'short' })}</span></div>
    <div class="grow">
      <h3>${app ? `<a href="#/applications/${app.id}">${esc(i.title)}</a>` : esc(i.title)} <span class="muted">· ${esc(i.company)}</span></h3>
      <p class="muted small">${esc(i.stage || 'Interview')} · ${fmtDate(i.date, { weekday: 'long', month: 'short', day: 'numeric' })}${i.time ? ' at ' + fmtTime(i.time) : ''}${i.timezone ? ` (${esc(i.timezone)})` : ''} · <b>${past ? relDate(i.date) : relDate(i.date)}</b></p>
      <p class="small">${esc(i.format || '')}${i.location ? ' · ' + (url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(i.location)}</a>` : esc(i.location)) : ''}${i.interviewerName ? ` · with ${esc(i.interviewerName)}` : ''}</p>
      ${i.feedback ? `<p class="small quote">${esc(i.feedback)}</p>` : ''}
    </div>
    <div class="int-side">${outcomeBadge(i.outcome)}
      <select class="status-select" data-change="intOutcome" data-id="${i.id}" aria-label="Outcome for ${esc(i.title)} interview">${opts(INTERVIEW_OUTCOMES, i.outcome || 'Scheduled')}</select>
      <div class="row-actions"><button class="icon-btn" data-action="editInterview" data-id="${i.id}" aria-label="Edit interview" title="Edit">${icon('edit', 17)}</button>
      <button class="icon-btn danger" data-action="deleteInterview" data-id="${i.id}" aria-label="Delete interview" title="Delete">${icon('trash', 17)}</button></div></div></article>`;
}

function listHTML() {
  const t = today();
  const q = norm(FIL.q);
  const all = state.interviews.filter((i) => (!FIL.outcome || (i.outcome || 'Scheduled') === FIL.outcome) &&
    (!q || norm([i.company, i.title, i.stage, i.interviewerName, i.location, i.prepNotes, i.feedback].join(' ')).includes(q)));
  if (!state.interviews.length) {
    return emptyState({ ic: 'chat', title: 'No interviews yet', text: 'Record upcoming interviews to prepare, take notes and track outcomes.', actions: `<button class="btn btn-primary" data-action="addInterview">${icon('plus', 18)} Add interview</button>` });
  }
  const up = all.filter((i) => i.date >= t).sort((a, b) => cmp(sortKey(a), sortKey(b)));
  const past = all.filter((i) => i.date < t).sort((a, b) => cmp(sortKey(b), sortKey(a)));
  return `<h2 class="section-title">Upcoming <span class="count">${up.length}</span></h2>
    ${up.length ? `<div class="stack">${up.map(card).join('')}</div>` : '<p class="muted">No upcoming interviews match.</p>'}
    <h2 class="section-title">Past <span class="count">${past.length}</span></h2>
    ${past.length ? `<div class="stack">${past.map(card).join('')}</div>` : '<p class="muted">No past interviews match.</p>'}`;
}

export function render() {
  return `${pageHeader('Interviews', 'Prepare, record and review every interview.', `<button class="btn btn-primary" data-action="addInterview">${icon('plus', 18)} Add interview</button>`)}
  <div class="toolbar"><div class="seg" role="tablist" aria-label="Interview view">
      <button role="tab" class="${tab === 'list' ? 'on' : ''}" aria-selected="${tab === 'list'}" data-action="intTab" data-t="list">${icon('list', 16)} List</button>
      <button role="tab" class="${tab === 'cal' ? 'on' : ''}" aria-selected="${tab === 'cal'}" data-action="intTab" data-t="cal">${icon('calendar', 16)} Calendar</button></div>
    ${tab === 'list' ? `<div class="search-box compact">${icon('search', 18)}<input type="search" placeholder="Search interviews" value="${esc(FIL.q)}" data-input="intFilter" aria-label="Search interviews"></div>
    <label class="inline-label">Outcome <select data-change="intFilter">${opts(INTERVIEW_OUTCOMES, FIL.outcome, 'All')}</select></label>` : ''}</div>
  <div id="intBody">${tab === 'list' ? listHTML() : calendarHTML('interviews')}</div>`;
}
export const title = 'Interviews';

actions.intTab = (el) => {
  tab = el.dataset.t;
  rerender();
};
inputs.intFilter = (el) => {
  FIL.q = el.value;
  $('#intBody').innerHTML = listHTML();
};
changes.intFilter = (el) => {
  FIL.outcome = el.value;
  $('#intBody').innerHTML = listHTML();
};
changes.intOutcome = async (el) => {
  const i = state.interviews.find((x) => x.id === el.dataset.id);
  await save('interviews', { ...i, outcome: el.value });
  if (i.appId) await logActivity(i.appId, 'interview', `${i.stage || 'Interview'} outcome: ${el.value}`);
  toast('Outcome updated.');
};

export function openInterviewForm(iv = null, defaults = {}) {
  const isEdit = !!iv;
  const base = iv || { outcome: 'Scheduled', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, format: 'Video call', stage: 'Initial Screening', ...defaults };
  const app = getApp(base.appId);
  if (app && !iv) {
    base.company = base.company || app.company;
    base.title = base.title || app.title;
    base.interviewerName ||= app.contactName || '';
    base.interviewerContact ||= app.contactEmail || '';
  }
  const apps = [...liveApps()].sort((a, b) => a.company.localeCompare(b.company));
  formModal({
    title: isEdit ? 'Edit interview' : 'Add interview', size: 'lg', submitText: isEdit ? 'Save changes' : 'Add interview',
    body: `<div class="form-grid">
      ${field({ label: 'Linked application', name: 'appId', type: 'select', cls: 'span2', options: opts(apps.map((a) => ({ value: a.id, label: `${a.title} — ${a.company}` })), base.appId || '', '— Not linked to an application —'), help: 'Choose one to fill in the company and job title automatically.' })}
      ${field({ label: 'Company', name: 'company', value: base.company || '', required: true })}
      ${field({ label: 'Job title', name: 'title', value: base.title || '', required: true })}
      ${field({ label: 'Interview date', name: 'date', type: 'date', value: base.date || '', required: true })}
      ${field({ label: 'Interview time', name: 'time', type: 'time', value: base.time || '' })}
      ${field({ label: 'Time zone', name: 'timezone', type: 'select', options: opts(timezones(), base.timezone || '') })}
      ${field({ label: 'Interview stage', name: 'stage', type: 'select', options: opts(INTERVIEW_STAGES, base.stage || '') })}
      ${field({ label: 'Format', name: 'format', type: 'select', options: opts(INTERVIEW_FORMATS, base.format || '') })}
      ${field({ label: 'Location or meeting link', name: 'location', value: base.location || '', placeholder: 'Address or https://…' })}
      ${field({ label: 'Interviewer name', name: 'interviewerName', value: base.interviewerName || '' })}
      ${field({ label: 'Interviewer contact', name: 'interviewerContact', value: base.interviewerContact || '', placeholder: 'Email or phone' })}
      ${field({ label: 'Outcome', name: 'outcome', type: 'select', options: opts(INTERVIEW_OUTCOMES, base.outcome || 'Scheduled') })}
      ${field({ label: 'Preparation notes', name: 'prepNotes', type: 'textarea', rows: 3, value: base.prepNotes || '', cls: 'span2' })}
      ${field({ label: 'Questions to ask', name: 'questionsToAsk', type: 'textarea', rows: 3, value: base.questionsToAsk || '' })}
      ${field({ label: 'Questions asked', name: 'questionsAsked', type: 'textarea', rows: 3, value: base.questionsAsked || '' })}
      ${field({ label: 'Feedback & reflections', name: 'feedback', type: 'textarea', rows: 3, value: base.feedback || '', cls: 'span2' })}
      ${!isEdit ? '<label class="check span2" id="advanceWrap" hidden><input type="checkbox" name="advance" value="1" checked> Move the linked application to the Interview status</label>' : ''}
    </div>`,
    onMount: (dlg, form) => {
      const sel = $('[name=appId]', form);
      const adv = $('#advanceWrap', form);
      const sync = () => {
        const a = getApp(sel.value);
        if (a && !isEdit) {
          $('[name=company]', form).value = a.company;
          $('[name=title]', form).value = a.title;
          const n = $('[name=interviewerName]', form);
          if (!n.value) n.value = a.contactName || '';
          const c = $('[name=interviewerContact]', form);
          if (!c.value) c.value = a.contactEmail || '';
        }
        if (adv) adv.hidden = !(a && ['wishlist', 'applied', 'assessment'].includes(kindOf(a)));
      };
      sel.addEventListener('change', sync);
      if (adv && sel.value) {
        const a = getApp(sel.value);
        adv.hidden = !(a && ['wishlist', 'applied', 'assessment'].includes(kindOf(a)));
      }
    },
    onSubmit: async (d) => {
      const errors = validateInterview(d);
      if (Object.keys(errors).length) return errors;
      const rec = { ...(iv || {}) };
      for (const k of ['appId', 'company', 'title', 'date', 'time', 'timezone', 'stage', 'format', 'location', 'interviewerName', 'interviewerContact', 'outcome', 'prepNotes', 'questionsToAsk', 'questionsAsked', 'feedback']) rec[k] = d[k] ?? '';
      const saved = await save('interviews', rec, { silent: true });
      if (saved.appId) {
        if (!isEdit) {
          await logActivity(saved.appId, 'interview', `Interview scheduled: ${saved.stage} on ${fmtDate(saved.date)}`);
          const a = getApp(saved.appId);
          if (d.advance && a && ['wishlist', 'applied', 'assessment'].includes(kindOf(a))) {
            const to = firstStatusOfKind('interview');
            if (to) await changeStatus(a.id, to.id);
          }
        } else if (iv.outcome !== saved.outcome) {
          await logActivity(saved.appId, 'interview', `${saved.stage} outcome: ${saved.outcome}`);
        } else await logActivity(saved.appId, 'interview', `Interview updated: ${saved.stage}`);
      }
      rerender();
      toast(isEdit ? 'Interview updated.' : 'Interview added.');
    },
  });
}
actions.addInterview = (el) => openInterviewForm(null, { appId: el?.dataset?.app || '', date: el?.dataset?.date || '' });
actions.editInterview = (el) => {
  const i = state.interviews.find((x) => x.id === el.dataset.id);
  if (i) openInterviewForm(i);
};
actions.deleteInterview = async (el) => {
  const i = state.interviews.find((x) => x.id === el.dataset.id);
  if (!(await confirmBox({ title: 'Delete interview?', danger: true, confirmText: 'Delete', message: `Delete the ${esc(i.stage || 'interview')} with <b>${esc(i.company)}</b> on ${fmtDate(i.date)}? This cannot be undone.` }))) return;
  await remove('interviews', i.id);
  if (i.appId) await logActivity(i.appId, 'interview', `Interview removed: ${i.stage} on ${fmtDate(i.date)}`);
  toast('Interview deleted.');
};
