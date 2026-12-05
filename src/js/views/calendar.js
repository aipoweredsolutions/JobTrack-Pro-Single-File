import { state, save, remove, getApp, kindOf } from '../store.js';
import { esc, $, today, toISO, pad, fmtDate, fmtTime, cmp, download, parseDate } from '../util.js';
import { icon } from '../icons.js';
import { EVENT_TYPES } from '../constants.js';
import { field, formModal, openModal, closeModal, confirmBox, toast, pageHeader } from '../ui.js';
import { actions, changes, prefs, go, rerender } from '../core.js';
import { liveApps } from '../stats.js';

const cursors = {};
const cursor = (scope) => (cursors[scope] ||= { y: new Date().getFullYear(), m: new Date().getMonth() });
const enabledTypes = () => prefs.get('calTypes', Object.keys(EVENT_TYPES));

function firstWeekday() {
  try {
    const loc = new Intl.Locale(navigator.language);
    const wi = loc.getWeekInfo ? loc.getWeekInfo() : loc.weekInfo;
    if (wi?.firstDay) return wi.firstDay % 7; // 1 (Mon) .. 7 (Sun) -> 1..6,0
  } catch { /* use fallback */ }
  return /^en-(US|CA)$|^en$/.test(navigator.language || '') ? 0 : 1;
}

export function collectEvents(types) {
  const ev = [];
  const apps = new Map(liveApps().map((a) => [a.id, a]));
  if (types.includes('deadline')) {
    for (const a of apps.values()) if (a.deadline && kindOf(a) === 'wishlist') ev.push({ date: a.deadline, type: 'deadline', id: a.id, label: `${a.title} – ${a.company}`, appId: a.id });
  }
  if (types.includes('assessment')) {
    for (const a of apps.values()) if (a.assessmentDate && !['rejected', 'withdrawn'].includes(kindOf(a))) ev.push({ date: a.assessmentDate, type: 'assessment', id: a.id, label: `Assessment: ${a.company}`, appId: a.id });
  }
  if (types.includes('interview')) {
    for (const i of state.interviews) if (!i.appId || apps.has(i.appId)) ev.push({ date: i.date, type: 'interview', id: i.id, time: i.time, label: `${i.stage || 'Interview'}: ${i.company}`, cancelled: i.outcome === 'Cancelled' });
  }
  if (types.includes('followup')) {
    for (const f of state.followups) {
      const a = apps.get(f.appId);
      if (a && f.status !== 'done') ev.push({ date: f.date, type: 'followup', id: f.id, label: `Follow up: ${a.company}` });
    }
  }
  if (types.includes('event')) for (const e of state.events) ev.push({ date: e.date, type: 'event', id: e.id, label: e.title });
  return ev.sort((a, b) => cmp(a.date + (a.time || ''), b.date + (b.time || '')));
}

const chip = (e) =>
  `<button class="cal-ev ${e.cancelled ? 'is-cancelled' : ''}" style="--c:${EVENT_TYPES[e.type].color}" data-action="calEvent" data-type="${e.type}" data-id="${e.id}" data-app="${e.appId || ''}" title="${esc(EVENT_TYPES[e.type].label)}: ${esc(e.label)}"><span class="cal-ev-t">${e.time ? fmtTime(e.time) + ' ' : ''}${esc(e.label)}</span></button>`;

function inner(scope) {
  const types = scope === 'main' ? enabledTypes() : ['interview'];
  const { y, m } = cursor(scope);
  const first = new Date(y, m, 1);
  const fw = firstWeekday();
  const lead = (first.getDay() - fw + 7) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const rows = Math.ceil((lead + days) / 7);
  const events = collectEvents(types);
  const byDate = {};
  for (const e of events) (byDate[e.date] ||= []).push(e);
  const t = today();
  const wd = [...Array(7)].map((_, i) => new Date(2023, 0, 1 + ((i + fw) % 7)).toLocaleDateString(undefined, { weekday: 'short' }));
  let cells = '';
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(y, m, 1 - lead + i);
    const iso = toISO(d);
    const out = d.getMonth() !== m;
    const evs = byDate[iso] || [];
    cells += `<div class="cal-cell ${out ? 'out' : ''} ${iso === t ? 'today' : ''}" role="gridcell">
      <button class="cal-day" data-action="calDay" data-date="${iso}" aria-label="${esc(d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}, ${evs.length} event${evs.length === 1 ? '' : 's'}">${d.getDate()}</button>
      ${evs.slice(0, 3).map(chip).join('')}${evs.length > 3 ? `<button class="cal-more" data-action="calDay" data-date="${iso}">+${evs.length - 3} more</button>` : ''}</div>`;
  }
  const title = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return `<div class="cal-head"><div class="cal-nav">
      <button class="icon-btn" data-action="calNav" data-scope="${scope}" data-d="-1" aria-label="Previous month">${icon('left')}</button>
      <h2 aria-live="polite">${esc(title)}</h2>
      <button class="icon-btn" data-action="calNav" data-scope="${scope}" data-d="1" aria-label="Next month">${icon('right')}</button>
      <button class="btn btn-sm" data-action="calNav" data-scope="${scope}" data-d="0">Today</button></div>
    ${scope === 'main' ? `<div class="legend cal-legend">${Object.entries(EVENT_TYPES).map(([k, v]) => `<label class="check"><input type="checkbox" data-change="calType" data-t="${k}" ${types.includes(k) ? 'checked' : ''}><i style="background:${v.color}"></i>${esc(v.label)}</label>`).join('')}</div>` : ''}</div>
    <div class="cal-grid" role="grid" aria-label="${esc(title)}" style="--rows:${rows}"><div class="cal-wd" role="row">${wd.map((w) => `<div role="columnheader">${esc(w)}</div>`).join('')}</div>${cells}</div>`;
}

export const calendarHTML = (scope = 'main') => `<div class="card cal" id="cal-${scope}">${inner(scope)}</div>`;
const refresh = (scope) => {
  const el = $(`#cal-${scope}`);
  if (el) el.innerHTML = inner(scope);
};

export function render() {
  return `${pageHeader('Calendar', 'Deadlines, interviews, follow-ups and career events in one place.',
    `<button class="btn" data-action="exportICS">${icon('download', 18)} Export .ics</button><button class="btn btn-primary" data-action="newEvent">${icon('plus', 18)} Add event</button>`)}${calendarHTML('main')}
    <p class="muted small">Tip: click a day to see everything on it, or click an item to open it.</p>`;
}
export const title = 'Calendar';

actions.calNav = (el) => {
  const c = cursor(el.dataset.scope);
  const d = Number(el.dataset.d);
  if (d === 0) {
    c.y = new Date().getFullYear();
    c.m = new Date().getMonth();
  } else {
    const nd = new Date(c.y, c.m + d, 1);
    c.y = nd.getFullYear();
    c.m = nd.getMonth();
  }
  refresh(el.dataset.scope);
  $(`#cal-${el.dataset.scope} [data-action=calNav][data-d="${d}"]`)?.focus();
};
changes.calType = (el) => {
  const set = new Set(enabledTypes());
  el.checked ? set.add(el.dataset.t) : set.delete(el.dataset.t);
  prefs.set('calTypes', [...set]);
  refresh('main');
};

actions.calEvent = (el) => {
  const { type, id, app } = el.dataset;
  if (type === 'deadline' || type === 'assessment') go(`#/applications/${app || id}`);
  else if (type === 'interview') actions.editInterview({ dataset: { id } });
  else if (type === 'followup') actions.editFollowup({ dataset: { id } });
  else if (type === 'event') openEventForm(state.events.find((e) => e.id === id));
  closeIfNavigating();
};
function closeIfNavigating() {
  if (location.hash.startsWith('#/applications/')) closeModal();
}

actions.calDay = (el) => {
  const date = el.dataset.date;
  const evs = collectEvents(location.hash.startsWith('#/interviews') ? ['interview'] : enabledTypes()).filter((e) => e.date === date);
  openModal({
    title: fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), size: 'sm',
    body: evs.length ? `<ul class="day-list">${evs.map((e) => `<li>${chip(e)}</li>`).join('')}</ul>` : '<p class="muted">Nothing scheduled.</p>',
    footer: `<button class="btn" data-action="newEvent" data-date="${date}">${icon('plus', 16)} Career event</button><button class="btn" data-action="addInterview" data-date="${date}">${icon('plus', 16)} Interview</button><span class="spacer"></span><button class="btn btn-ghost" data-close>Close</button>`,
  });
};

export function openEventForm(ev, date = today()) {
  const isEdit = !!ev;
  formModal({
    title: isEdit ? 'Edit career event' : 'Add career event', size: 'sm', submitText: isEdit ? 'Save' : 'Add event',
    extraFooter: isEdit ? '<button type="button" class="btn btn-danger-ghost" data-del>Delete</button>' : '',
    body: `${field({ label: 'Title', name: 'title', value: ev?.title || '', required: true, placeholder: 'e.g. Networking meetup' })}
      ${field({ label: 'Date', name: 'date', type: 'date', value: ev?.date || date, required: true })}
      ${field({ label: 'Notes', name: 'notes', type: 'textarea', rows: 3, value: ev?.notes || '' })}`,
    onMount: (dlg, form) => {
      form.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (await confirmBox({ title: 'Delete event?', message: `Delete “${esc(ev.title)}”?`, danger: true, confirmText: 'Delete' })) {
          await remove('events', ev.id);
          closeModal();
          toast('Event deleted.');
        }
      });
    },
    onSubmit: async (d) => {
      const e = {};
      if (!d.title) e.title = 'Title is required.';
      if (!d.date) e.date = 'Date is required.';
      if (Object.keys(e).length) return e;
      await save('events', { ...(ev || {}), title: d.title, date: d.date, notes: d.notes });
      toast(isEdit ? 'Event updated.' : 'Event added.');
    },
  });
}
actions.newEvent = (el) => openEventForm(null, el?.dataset?.date || today());

// ---- .ics export (opens in Google / Apple / Outlook calendars) ---------------
const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => '\\' + c);
actions.exportICS = () => {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JobTrack Pro//EN', 'CALSCALE:GREGORIAN'];
  const evs = collectEvents(Object.keys(EVENT_TYPES));
  for (const e of evs) {
    const d = e.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${e.type}-${e.id}@jobtrack-pro`, `DTSTAMP:${stamp}`);
    if (e.time) {
      const s = d + 'T' + e.time.replace(':', '') + '00';
      const end = new Date(parseDate(e.date)); const [h, mi] = e.time.split(':').map(Number);
      end.setHours(h + 1, mi);
      lines.push(`DTSTART:${s}`, `DTEND:${toISO(end).replace(/-/g, '')}T${pad(end.getHours())}${pad(end.getMinutes())}00`);
    } else {
      const nx = parseDate(e.date); nx.setDate(nx.getDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${toISO(nx).replace(/-/g, '')}`);
    }
    lines.push(`SUMMARY:${icsEsc(`[${EVENT_TYPES[e.type].label}] ${e.label}`)}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  download('jobtrack-calendar.ics', lines.join('\r\n'), 'text/calendar');
  toast(`Exported ${evs.length} calendar item${evs.length === 1 ? '' : 's'}.`);
};
