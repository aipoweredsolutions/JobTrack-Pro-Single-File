// Application shell: routing, navigation and global events.
// Runs from a single HTML file opened straight from disk: no server, service worker or network.
import { openDB, idbAvailable } from './db.js';
import { loadAll, onChange, state, saveSettings } from './store.js';
import { $, $$, esc, today } from './util.js';
import { icon } from './icons.js';
import { actions, changes, inputs, prefs, go, applyTheme, setTheme } from './core.js';
import { initModal, openModal, closeModal, toast } from './ui.js';
import { APP_VERSION } from './constants.js';
import { dueFollowups } from './stats.js';
import { loadDemo } from './seed.js';
import { backupReminder, snoozeBackupReminder, exportBackup } from './backup.js';

import * as dashboard from './views/dashboard.js';
import * as applications from './views/applications.js';
import * as pipeline from './views/pipeline.js';
import * as interviews from './views/interviews.js';
import * as followups from './views/followups.js';
import * as calendar from './views/calendar.js';
import * as documents from './views/documents.js';
import * as notes from './views/notes.js';
import * as companies from './views/companies.js';
import * as templates from './views/templates.js';
import * as resumes from './views/resumes.js';
import * as salary from './views/salary.js';
import * as reports from './views/reports.js';
import * as settings from './views/settings.js';
import { privacy, terms } from './views/legal.js';
import logoBase64 from '../icons/icon.svg'; // inlined as base64 by tools/build.mjs

const logoUrl = `data:image/svg+xml;base64,${logoBase64}`;

const ROUTES = { dashboard, applications, pipeline, interviews, followups, calendar, documents, notes, companies, templates, resumes, salary, reports, settings, privacy, terms };

const NAV = [
  { group: 'Track', items: [['dashboard', 'Dashboard', 'home'], ['applications', 'Applications', 'briefcase'], ['pipeline', 'Pipeline', 'kanban'], ['interviews', 'Interviews', 'chat'], ['followups', 'Follow-ups', 'bell'], ['calendar', 'Calendar', 'calendar']] },
  { group: 'Prepare', items: [['documents', 'Documents', 'file'], ['resumes', 'Resume builder', 'file'], ['notes', 'Career notes', 'note'], ['companies', 'Companies', 'building'], ['templates', 'Email templates', 'mail']] },
  { group: 'Understand', items: [['salary', 'Salary tracker', 'dollar'], ['reports', 'Reports', 'chart']] },
];

let current = { name: '', key: '' };

function buildShell() {
  $('#sidebar').innerHTML = `<a class="brand" href="#/dashboard" aria-label="JobTrack Pro home"><img src="${logoUrl}" width="34" height="34" alt=""><span><b>JobTrack</b> Pro</span></a>
    <nav aria-label="Main">${NAV.map((g) => `<div class="nav-group"><div class="nav-title">${g.group}</div>${g.items.map(([id, label, ic]) => `<a class="nav-link" href="#/${id}" data-nav="${id}">${icon(ic, 19)}<span>${label}</span>${id === 'followups' ? '<span class="nav-badge" id="navFollow" hidden></span>' : ''}</a>`).join('')}</div>`).join('')}
      <div class="nav-group"><a class="nav-link" href="#/settings" data-nav="settings">${icon('settings', 19)}<span>Settings</span></a></div></nav>
    <div class="side-foot"><p>${icon('shield', 15)} Your data stays on this device. Nothing is uploaded or synced.</p><small>v${APP_VERSION} · <a href="#/privacy">Privacy</a> · <a href="#/terms">Terms</a></small></div>`;
}

function updateBackupBar() {
  const bar = $('#backupBar');
  if (!bar) return;
  const r = backupReminder();
  bar.hidden = !r;
  if (!r) { bar.innerHTML = ''; return; }
  const msg = r.reason === 'never'
    ? '<b>Protect your job search.</b> Your data is stored only on this device. Download a backup so you can restore it if anything happens to this browser.'
    : `<b>Time for a backup.</b> Your last backup was ${r.days} days ago and ${r.changes} record${r.changes === 1 ? ' has' : 's have'} changed since.`;
  bar.innerHTML = `<div class="banner banner-info backup-bar" role="status">${icon('shield', 22)}<div>${msg}</div>
    <div class="backup-actions"><button class="btn btn-sm btn-primary" data-action="backupNow">${icon('download', 16)} Back up now</button>
    <button class="btn btn-sm btn-ghost" data-action="backupLater">Remind me tomorrow</button></div></div>`;
}
actions.backupNow = async (el) => {
  el.disabled = true;
  try {
    const c = await exportBackup({ includeFiles: true });
    toast(`Backup downloaded (${c.applications} applications). Keep the file somewhere safe, such as cloud storage or a USB drive.`);
  } catch (e) {
    toast('Backup failed: ' + e.message, 'error');
    el.disabled = false;
  }
};
actions.backupLater = async () => {
  await snoozeBackupReminder(24);
  toast('OK, we will remind you tomorrow.', 'info');
};

function updateBadges() {
  updateBackupBar();
  const n = dueFollowups().length;
  const b = $('#navFollow');
  if (b) { b.hidden = !n; b.textContent = n; }
  const bell = $('#bellCount');
  if (bell) { bell.hidden = !n; bell.textContent = n > 99 ? '99+' : n; }
  $('#bell').setAttribute('aria-label', n ? `${n} follow-up${n > 1 ? 's' : ''} due` : 'No follow-ups due');
}

function focusKey(el) {
  if (!el || !el.dataset) return null;
  const d = el.dataset;
  const attr = d.action ? 'action' : d.change ? 'change' : d.input ? 'input' : null;
  if (!attr) return el.id ? `#${CSS.escape(el.id)}` : null;
  let sel = `[data-${attr}="${CSS.escape(d[attr])}"]`;
  for (const k of ['id', 'key', 'v', 't', 'c', 'd', 'scope']) if (d[k] !== undefined) sel += `[data-${k}="${CSS.escape(d[k])}"]`;
  return sel;
}

async function render({ fresh = false } = {}) {
  const hash = location.hash.replace(/^#\/?/, '');
  const [pathPart, qs] = hash.split('?');
  const segs = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  const name = segs[0] || 'dashboard';
  const view = ROUTES[name] || dashboard;
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  const ctx = { params: { id: segs[1] }, query };
  const key = `${name}/${segs[1] || ''}`;
  const sameView = !fresh && current.key === key;
  const restore = sameView ? focusKey(document.activeElement) : null;
  const scrollY = window.scrollY;
  let html;
  try {
    html = name === 'applications' && segs[1] ? applications.renderDetail(ctx) : view.render(ctx);
  } catch (err) {
    console.error(err);
    html = `<div class="empty"><h3>Something went wrong showing this page</h3><p>Your data is safe. Try reloading, or go back to the <a href="#/dashboard">dashboard</a>.</p><pre class="small">${esc(err.message)}</pre></div>`;
  }
  $('#view').innerHTML = html;
  try { view.mount?.(ctx); } catch (err) { console.error(err); }
  current = { name, key };
  $$('.nav-link').forEach((a) => {
    const on = a.dataset.nav === name;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const t = name === 'applications' && segs[1] ? ($('#page-title')?.textContent || 'Application') : view.title || 'JobTrack Pro';
  document.title = `${t} · JobTrack Pro`;
  updateBadges();
  if (sameView) {
    window.scrollTo(0, scrollY);
    if (restore) $(restore)?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, 0);
    closeNav();
    $('#page-title')?.focus({ preventScroll: true });
  }
}

const openNav = () => { document.body.classList.add('nav-open'); $('#menuBtn').setAttribute('aria-expanded', 'true'); };
function closeNav() { document.body.classList.remove('nav-open'); $('#menuBtn')?.setAttribute('aria-expanded', 'false'); }

function bindGlobal() {
  const run = (fn, ...args) => {
    try {
      const r = fn(...args);
      if (r && r.catch) r.catch(fail);
    } catch (e) { fail(e); }
  };
  const fail = (e) => { console.error(e); toast(e?.message ? `Something went wrong: ${e.message}` : 'Something went wrong.', 'error'); };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const fn = actions[el.dataset.action];
    if (!fn) return;
    if (el.tagName === 'A' && !el.getAttribute('href')) e.preventDefault();
    run(fn, el, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && changes[el.dataset.change]) run(changes[el.dataset.change], el, e);
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el && inputs[el.dataset.input]) run(inputs[el.dataset.input], el, e);
  });
  window.addEventListener('hashchange', () => render({ fresh: true }));
  window.addEventListener('jt:rerender', () => render());
  window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Something went wrong. Your data was not changed.', 'error'); });

  // Coalesce bursts of changes into one render. A timer (not requestAnimationFrame) keeps
  // background tabs, such as a second window of the app, in sync too.
  let pendingRender = 0;
  onChange(() => { clearTimeout(pendingRender); pendingRender = setTimeout(() => render(), 0); });

  $('#menuBtn').addEventListener('click', () => (document.body.classList.contains('nav-open') ? closeNav() : openNav()));
  $('#scrim').addEventListener('click', closeNav);
  $('#themeBtn').addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    setTheme(dark ? 'light' : 'dark');
    updateThemeBtn();
  });
  $('#addBtn').addEventListener('click', () => actions.newApp());
  $('#quickSearch').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('#quickInput').value.trim();
    go(q ? `#/applications?q=${encodeURIComponent(q)}` : '#/applications');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('nav-open')) closeNav();
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if (typing || e.ctrlKey || e.metaKey || e.altKey || $('#modal').open || $('#confirm').open) return;
    if (e.key === '/') { e.preventDefault(); ($('#appSearch') || $('#quickInput')).focus(); }
    else if (e.key === 'n') { e.preventDefault(); actions.newApp(); }
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applyTheme(); updateThemeBtn(); });
  // Keep other open windows of the app in step when the theme or colours change in one of them.
  window.addEventListener('storage', (e) => { if (e.key === 'jt_theme' || e.key === 'jt_palette') { applyTheme(); updateThemeBtn(); } });
}

function updateThemeBtn() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#themeBtn').innerHTML = icon(dark ? 'sun' : 'moon', 20);
  $('#themeBtn').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}

// ---- Welcome & reminders --------------------------------------------------------------
function welcome() {
  if (prefs.get('welcomed', false) || state.applications.length) return;
  prefs.set('welcomed', true);
  openModal({
    title: 'Welcome to JobTrack Pro', size: 'md',
    body: `<p class="lead">Every Application. Every Interview. Every Opportunity. One Place.</p>
      <ul class="welcome-list">
        <li>${icon('briefcase', 20)}<span><b>Track everything.</b> Applications, interviews, follow-ups, documents and notes.</span></li>
        <li>${icon('shield', 20)}<span><b>Private by design.</b> No account, no cloud. Your data is stored only on this device.</span></li>
        <li>${icon('wifioff', 20)}<span><b>One file, no internet needed.</b> Nothing to install. Keep this file in one place and open it in the same browser each time.</span></li>
      </ul>
      <p class="small muted">Because data lives on this device and is not synced, export a backup now and then (Settings > Data & backup).</p>`,
    footer: `<button class="btn btn-ghost" data-close>Skip</button><span class="spacer"></span><button class="btn" id="wDemo">${icon('star', 16)} Explore sample data</button><button class="btn btn-primary" id="wStart">${icon('rocket', 16)} Add my first application</button>`,
    onMount: (dlg) => {
      $('#wStart', dlg).onclick = () => { closeModal(); actions.wizard(); };
      $('#wDemo', dlg).onclick = async () => { closeModal(); await loadDemo(); toast('Sample data loaded. Remove it any time in Settings.'); };
    },
  });
}

function maybeNotify() {
  try {
    if (!state.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const n = dueFollowups().length;
    if (n && prefs.get('lastNotify', '') !== today()) {
      prefs.set('lastNotify', today());
      new Notification('JobTrack Pro', { body: `${n} follow-up${n > 1 ? 's' : ''} due. Open the app to review.`, icon: logoUrl });
    }
  } catch { /* notifications are best-effort */ }
}

// ---- Boot -----------------------------------------------------------------------------
async function boot() {
  applyTheme();
  initModal();
  buildShell();
  updateThemeBtn();
  bindGlobal();
  if (!idbAvailable()) return fatal('Your browser is blocking local storage (IndexedDB). Private/incognito windows in some browsers do this. Open JobTrack Pro in a normal window.');
  try {
    await openDB();
    await loadAll();
  } catch (e) {
    console.error(e);
    return fatal(`The local database could not be opened: ${e.message}`);
  }
  $('#loading')?.remove();
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) {
    history.replaceState(null, '', location.pathname + location.hash); // drop ?demo so reloads don't repeat it
    if (!state.applications.length) {
      prefs.set('welcomed', true);
      await loadDemo();
      toast('Sample data loaded. Remove it any time in Settings.', 'info');
    }
  }
  await render({ fresh: true });
  navigator.storage?.persist?.().catch(() => {});
  welcome();
  maybeNotify();
  setInterval(() => { updateBadges(); maybeNotify(); }, 30 * 60 * 1000);
  document.body.dataset.ready = '1';
}
function fatal(msg) {
  $('#loading')?.remove();
  $('#view').innerHTML = `<div class="empty"><div class="empty-ic">${icon('alert', 34)}</div><h3>JobTrack Pro cannot store data here</h3><p>${esc(msg)}</p></div>`;
}

boot();
