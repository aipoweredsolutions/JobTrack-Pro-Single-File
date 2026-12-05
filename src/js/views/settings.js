import { state, statuses, saveSettings, statusById, emit } from '../store.js';
import { esc, $, fmtBytes, fmtDateTime, uid } from '../util.js';
import { icon } from '../icons.js';
import { KINDS, DEFAULT_STATUSES, APP_VERSION } from '../constants.js';
import { field, opts, formModal, openModal, closeModal, confirmBox, toast, pageHeader, readForm } from '../ui.js';
import { actions, changes, prefs, setTheme, getPalette, setPalette, resetPalette, PALETTE_PRESETS, rerender, go } from '../core.js';
import { exportBackup, parseBackup, analyzeImport, applyImport, exportApplicationsCSV, clearEverything, STORE_LABELS } from '../backup.js';
import { loadDemo, removeDemo, demoCounts } from '../seed.js';
import { notificationNotice } from './followups.js';

const badge = (ok, yes, no) => `<span class="chip ${ok ? 'chip-ok' : 'chip-warn'}">${ok ? yes : no}</span>`;

const samePalette = (a, b) => a.light.toLowerCase() === b.light.toLowerCase() && a.dark.toLowerCase() === b.dark.toLowerCase();
const paletteButtons = (palette) => `<div class="palette-presets" role="group" aria-label="Accent colour presets">${Object.entries(PALETTE_PRESETS).map(([id, preset]) => {
  const selected = samePalette(palette, preset);
  return `<button type="button" class="palette-preset ${selected ? 'on' : ''}" data-action="palettePreset" data-v="${id}" aria-pressed="${selected}" title="Use ${esc(preset.label)} accent"><i style="--light:${esc(preset.light)};--dark:${esc(preset.dark)}"></i><span>${esc(preset.label)}</span></button>`;
}).join('')}</div>`;

function statusRows() {
  const list = statuses();
  return `<ul class="status-editor">${list.map((s, i) => {
    const used = state.applications.filter((a) => a.status === s.id).length;
    return `<li><input type="color" value="${esc(s.color)}" data-change="statusEdit" data-id="${s.id}" data-f="color" aria-label="Colour for ${esc(s.name)}">
      <input type="text" value="${esc(s.name)}" maxlength="40" data-change="statusEdit" data-id="${s.id}" data-f="name" aria-label="Name of status ${i + 1}">
      <select data-change="statusEdit" data-id="${s.id}" data-f="kind" aria-label="Meaning of ${esc(s.name)}">${opts(Object.entries(KINDS).map(([v, l]) => ({ value: v, label: l })), s.kind)}</select>
      <span class="muted small nowrap">${used} app${used === 1 ? '' : 's'}</span>
      <button class="icon-btn" data-action="statusMove" data-id="${s.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(s.name)} up">${icon('up', 16)}</button>
      <button class="icon-btn" data-action="statusMove" data-id="${s.id}" data-d="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(s.name)} down">${icon('down', 16)}</button>
      <button class="icon-btn danger" data-action="statusDelete" data-id="${s.id}" aria-label="Delete status ${esc(s.name)}">${icon('trash', 16)}</button></li>`;
  }).join('')}</ul>`;
}

export function render() {
  const s = state.settings;
  const mode = prefs.get('theme', 'system');
  const palette = getPalette();
  const demo = demoCounts();
  const demoN = Object.values(demo).reduce((a, b) => a + b, 0);
  const fromDisk = location.protocol === 'file:';
  return `${pageHeader('Settings', 'Preferences, backup and app information.')}
  <div class="settings-grid">
  <section class="card"><h2>Profile & appearance</h2>
    <div class="field"><label for="s_name">Your name</label><input id="s_name" value="${esc(s.userName)}" data-change="setName" autocomplete="name"><small class="help">Used to greet you and sign email templates. Stored only on this device.</small></div>
    <fieldset class="field"><legend>Theme</legend><div class="seg" role="radiogroup" aria-label="Theme">
      ${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button role="radio" aria-checked="${mode === v}" class="${mode === v ? 'on' : ''}" data-action="theme" data-v="${v}">${l}</button>`).join('')}</div></fieldset>
    <fieldset class="field palette-field"><legend>Colour accent</legend>
      <p class="help">Choose a preset or set separate custom accents for light and dark mode. This changes highlights, charts and focus states. Application status colours are managed separately below.</p>
      ${paletteButtons(palette)}
      <div class="palette-inputs">
        <label for="s_accentLight"><span><i style="background:${esc(palette.light)}"></i> Light mode</span><input id="s_accentLight" type="color" value="${esc(palette.light)}" data-change="accentColour" data-mode="light" aria-label="Light mode accent colour"></label>
        <label for="s_accentDark"><span><i style="background:${esc(palette.dark)}"></i> Dark mode</span><input id="s_accentDark" type="color" value="${esc(palette.dark)}" data-change="accentColour" data-mode="dark" aria-label="Dark mode accent colour"></label>
      </div>
      <div class="palette-preview" style="--preview:${esc(document.documentElement.dataset.theme === 'dark' ? palette.dark : palette.light)}"><span></span><b>Preview</b><em>Current theme accent</em></div>
      <div class="btn-row"><button class="btn btn-sm btn-ghost" data-action="paletteReset" ${palette.custom ? '' : 'disabled'}>${icon('refresh', 15)} Reset to default colours</button></div>
    </fieldset>
    <div class="field"><label>Application goals</label><p class="small muted">${s.weeklyGoal} per week · ${s.monthlyGoal} per month</p><button class="btn btn-sm" data-action="editGoals">Edit goals</button></div>
  </section>

  <section class="card" id="install"><h2>This file & your data</h2>
    <ul class="status-list">
      <li><span>Running from</span><b>${fromDisk ? 'A file on this computer' : 'A web address'}</b></li>
      <li><span>Internet needed</span><b>No</b></li>
      <li><span>Version</span><b>${APP_VERSION}</b></li></ul>
    ${fromDisk ? `<p class="small muted file-path" title="${esc(decodeURIComponent(location.pathname))}">File: <code>${esc(decodeURIComponent(location.pathname))}</code></p>` : ''}
    <p class="small muted"><b>Your data is not inside the HTML file.</b> It is saved in this browser's storage on this computer. Keep the file in one folder and open it in the same browser each time. In some browsers, moving or renaming the file, or opening it in another browser, shows an empty app. Your data is not deleted, but you need to go back to the original file, or restore a backup.</p>
    <details class="how"><summary>How to open JobTrack Pro quickly</summary>
      <p>Double-click the file, or drag it into a browser window. Bookmark the page once it opens.<br>
      <b>Chrome / Edge:</b> recommended, and fully tested.<br>
      <b>Firefox:</b> should work, but has not been fully tested. Keep the file in the same place and back up often.<br>
      <b>Safari:</b> may clear data for local files after a period of not using them, so back up often.<br>
      <b>Phones and tablets:</b> opening local HTML files is unreliable. Use a computer.</p></details>
    <p class="small muted"><b>Updating:</b> replace the old file with a new version in the same folder, with the same name. Take a backup first.</p>
  </section>

  <section class="card span-2"><h2>Status workflow</h2><p class="muted small">Rename, recolour, reorder or add statuses. “Meaning” tells the analytics how to count each status (for example, which ones count as interviews or offers).</p>
    <div id="statusList">${statusRows()}</div>
    <div class="btn-row"><button class="btn" data-action="statusAdd">${icon('plus', 16)} Add status</button><button class="btn btn-ghost" data-action="statusRestore">Add missing default statuses</button></div></section>

  <section class="card span-2" id="backup"><h2>Data & backup</h2>
    <p class="muted">Everything is saved automatically to IndexedDB on this device. ${s.lastBackupAt ? `Last backup: <b>${fmtDateTime(s.lastBackupAt)}</b>.` : '<b>No backup yet.</b>'}</p>
    <div class="backup-grid">
      <div class="backup-box"><h3>${icon('download', 18)} Export backup</h3><p class="small muted">Download all your data as a JSON file. Keep it somewhere safe.</p>
        <label class="check"><input type="checkbox" id="incFiles" checked> Include attached document files</label>
        <button class="btn btn-primary" data-action="exportJSON">Download backup (.json)</button></div>
      <div class="backup-box"><h3>${icon('upload', 18)} Restore from backup</h3><p class="small muted">Choose a backup file. You will see exactly what will change before anything is saved. Existing data is never silently overwritten.</p>
        <button class="btn" data-action="focusImport">Choose backup file…</button><input type="file" id="importFile" accept=".json,application/json" data-change="importFile" class="sr-only"></div>
      <div class="backup-box"><h3>${icon('file', 18)} Export CSV</h3><p class="small muted">Open your applications in Excel or Google Sheets.</p>
        <button class="btn" data-action="exportAllCSV">Download applications (.csv)</button></div>
    </div>
    <div class="field reminder-field"><label for="s_backupEvery">Backup reminder</label>
      <select id="s_backupEvery" data-change="backupEvery">${opts([{ value: 0, label: 'Off' }, { value: 3, label: 'Every 3 days' }, { value: 7, label: 'Every week (recommended)' }, { value: 14, label: 'Every 2 weeks' }, { value: 30, label: 'Every month' }], String(s.backupReminderDays ?? 7))}</select>
      <small class="help">A reminder appears at the top of the app when you have changes that are not in a backup yet. Keep backup files in cloud storage, email or a USB drive so you can restore them on any device.</small></div>
    <div class="storage" id="storageInfo"><span class="muted small">Checking storage…</span></div>
  </section>

  <section class="card"><h2>Sample data</h2>
    ${demoN ? `<p class="muted">You are using sample data (${demo.applications} applications, ${demo.interviews} interviews and more). Remove it when you are ready to start with your own.</p><button class="btn" data-action="removeDemo">Remove sample data</button>`
      : `<p class="muted">Load realistic sample data to explore every feature. It is clearly flagged and removable in one click.</p><button class="btn" data-action="loadDemo">Load sample data</button>`}</section>

  <section class="card">${notificationNotice().replace('class="card notice"', 'class="notice"')}</section>

  <section class="card danger-zone span-2"><h2>Danger zone</h2><p class="muted">Permanently delete all applications, interviews, follow-ups, documents, notes and settings from this device. Export a backup first if you might want them back.</p>
    <button class="btn btn-danger" data-action="clearAll">${icon('trash', 18)} Delete all my data…</button></section>

  <section class="card span-2"><h2>About & privacy</h2><p>JobTrack Pro ${APP_VERSION} · Take Control of Your Job Search.</p>
    <p class="muted small">No account, no tracking, no analytics, no servers. All of your information stays in your browser on this device. The app makes no network requests and blocks connections to other websites, so it works without internet.</p>
    <p class="small"><a href="#/privacy">Privacy Policy</a> · <a href="#/terms">Terms of Use</a>${window.JOBTRACK_SITE?.supportEmail ? ` · <a href="mailto:${esc(window.JOBTRACK_SITE.supportEmail)}">Contact support</a>` : ''}</p></section>
  </div>`;
}
export const title = 'Settings';

export async function mount() {
  const el = $('#storageInfo');
  if (!el) return;
  let html = '';
  try {
    if (navigator.storage?.estimate) {
      const e = await navigator.storage.estimate();
      html += `<span class="small">Storage used by JobTrack Pro: <b>${fmtBytes(e.usage || 0)}</b> of about ${fmtBytes(e.quota || 0)} available.</span> `;
    }
    if (navigator.storage?.persisted) {
      const p = await navigator.storage.persisted();
      html += p ? '<span class="chip chip-ok">Protected from automatic cleanup</span>' : '<button class="btn btn-sm" data-action="persist">Request protection from automatic cleanup</button>';
    }
  } catch { /* ignore */ }
  el.innerHTML = html || '<span class="muted small">Storage details unavailable.</span>';
}

changes.backupEvery = async (el) => {
  await saveSettings({ backupReminderDays: Number(el.value), backupSnoozeUntil: null });
  toast(Number(el.value) ? 'Backup reminder updated.' : 'Backup reminders turned off.', 'info');
};
changes.setName = async (el) => { await saveSettings({ userName: el.value.trim() }, { silent: true }); toast('Name saved.'); };
changes.accentColour = (el) => {
  const colour = String(el.value || '').toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(colour) || !['light', 'dark'].includes(el.dataset.mode)) {
    toast('Choose a valid colour.', 'error');
    return;
  }
  const palette = getPalette();
  palette[el.dataset.mode] = colour;
  setPalette(palette);
  toast(`${el.dataset.mode === 'light' ? 'Light' : 'Dark'} accent updated.`);
  rerender();
};
actions.palettePreset = (el) => {
  const preset = PALETTE_PRESETS[el.dataset.v];
  if (!preset) return;
  setPalette(preset);
  toast(`${preset.label} accent applied.`);
  rerender();
};
actions.paletteReset = () => {
  resetPalette();
  toast('Default accent colours restored.', 'info');
  rerender();
};
actions.theme = (el) => { setTheme(el.dataset.v); rerender(); };
actions.focusImport = () => $('#importFile').click();
actions.persist = async () => {
  const ok = await navigator.storage.persist();
  toast(ok ? 'Your data is now protected from automatic cleanup.' : 'The browser declined. Back up regularly, and avoid clearing browser data.', ok ? 'success' : 'info');
  mount();
};
// ---- Backup -------------------------------------------------------------------
actions.exportJSON = async () => {
  try {
    const c = await exportBackup({ includeFiles: $('#incFiles').checked });
    toast(`Backup downloaded (${c.applications} applications, ${c.interviews} interviews).`);
    rerender();
  } catch (e) {
    console.error(e);
    toast('Backup failed: ' + e.message, 'error');
  }
};

changes.importFile = async (el) => {
  const file = el.files[0];
  el.value = '';
  if (!file) return;
  let text;
  try { text = await file.text(); } catch { return toast('Could not read that file.', 'error'); }
  const parsed = parseBackup(text);
  if (parsed.error) return toast(parsed.error, 'error', { sticky: true });
  const backup = parsed.backup;
  const report = (mode) => {
    const a = analyzeImport(backup, mode);
    return { a, html: `<table class="table"><thead><tr><th>Data</th><th>In file</th><th>${mode === 'replace' ? 'Will be restored' : 'New'}</th><th>Duplicates skipped</th><th>Invalid skipped</th></tr></thead><tbody>
      ${Object.entries(a.rep).filter(([, r]) => r.total).map(([k, r]) => `<tr><td>${STORE_LABELS[k]}</td><td>${r.total}</td><td><b>${r.added}</b></td><td>${r.duplicates}</td><td>${r.invalid}</td></tr>`).join('') || '<tr><td colspan="5">The file contains no records.</td></tr>'}</tbody></table>` };
  };
  let current = report('merge');
  formModal({
    title: 'Restore from backup', size: 'md', submitText: 'Restore',
    body: `<p class="muted">File: <b>${esc(file.name)}</b>${backup.exportedAt ? ` · exported ${esc(fmtDateTime(backup.exportedAt))}` : ''}</p>
      <fieldset class="field"><legend>How should it be restored?</legend>
      <label class="radio"><input type="radio" name="mode" value="merge" checked> <span><b>Merge (recommended)</b><br><small>Adds only records you do not already have. Anything already on this device is kept untouched.</small></span></label>
      <label class="radio"><input type="radio" name="mode" value="replace"> <span><b>Replace everything</b><br><small>Deletes the data on this device and replaces it with the file's contents.</small></span></label></fieldset>
      <div id="importReport" class="table-wrap">${current.html}</div>`,
    onMount: (dlg, form) => {
      form.querySelectorAll('[name=mode]').forEach((r) => r.addEventListener('change', () => {
        current = report(form.querySelector('[name=mode]:checked').value);
        $('#importReport', form).innerHTML = current.html;
        form.querySelector('[type=submit]').className = `btn ${r.value === 'replace' && r.checked ? 'btn-danger' : 'btn-primary'}`;
      }));
    },
    onSubmit: async (d) => {
      const mode = d.mode || 'merge';
      const a = current.a;
      if (mode === 'merge' && a.totalAdded === 0) {
        toast('Nothing new to import. Every record in this file already exists on this device.', 'info');
        return false;
      }
      if (mode === 'replace') {
        const r = await confirmBox({ title: 'Replace all data?', danger: true, confirmText: 'Replace everything', checkbox: { label: 'Download a backup of my current data first', checked: true },
          message: `This will <b>delete the ${state.applications.length} application(s) and all other data currently on this device</b> and replace it with the file's contents.` });
        if (!r) return false;
        if (r.checked) await exportBackup({ includeFiles: true });
      }
      await applyImport(backup, a);
      toast(mode === 'merge' ? `Imported ${a.totalAdded} new record(s). ${Object.values(a.rep).reduce((n, r) => n + r.duplicates, 0)} duplicate(s) were skipped.` : 'Backup restored.');
    },
  });
};

// ---- Sample data / clear -----------------------------------------------------------
actions.removeDemo = async () => {
  const c = demoCounts();
  if (!(await confirmBox({ title: 'Remove sample data?', danger: true, confirmText: 'Remove sample data',
    message: `This deletes the ${c.applications} sample applications and every sample interview, follow-up, note and document. <b>Anything you added or edited yourself is kept</b>, except sample records you edited (they are still flagged as sample data).` }))) return;
  const n = await removeDemo();
  toast(`Removed ${n} sample records.`);
  go('#/dashboard');
};
actions.clearAll = async () => {
  if (!(await confirmBox({ title: 'Delete all data?', danger: true, confirmText: 'Delete everything', requireText: 'DELETE',
    message: 'This permanently erases <b>everything</b> in JobTrack Pro on this device: applications, interviews, follow-ups, documents, notes and settings. It cannot be undone.' }))) return;
  await clearEverything();
  localStorage.removeItem('jt_welcomed');
  toast('All data deleted.');
  go('#/dashboard');
};

// ---- Status workflow editor ----------------------------------------------------------
const saveStatuses = async (list) => { await saveSettings({ statuses: list }, { silent: true }); $('#statusList').innerHTML = statusRows(); emit(); };
changes.statusEdit = async (el) => {
  const list = statuses().map((s) => ({ ...s }));
  const s = list.find((x) => x.id === el.dataset.id);
  const f = el.dataset.f;
  if (f === 'name') {
    const v = el.value.trim();
    if (!v) { el.value = s.name; return toast('A status needs a name.', 'error'); }
    s.name = v;
  } else s[f] = el.value;
  await saveStatuses(list);
};
actions.statusMove = async (el) => {
  const list = statuses().map((s) => ({ ...s }));
  const i = list.findIndex((s) => s.id === el.dataset.id);
  const j = i + Number(el.dataset.d);
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await saveStatuses(list);
  document.querySelector(`[data-action=statusMove][data-id="${el.dataset.id}"][data-d="${el.dataset.d}"]`)?.focus();
};
actions.statusDelete = async (el) => {
  const s = statusById(el.dataset.id);
  const used = state.applications.filter((a) => a.status === s.id).length;
  if (statuses().length <= 1) return toast('You need at least one status.', 'error');
  if (used) return toast(`${used} application(s) use “${s.name}”. Move them to another status first (Pipeline or Applications).`, 'error', { sticky: false });
  if (!(await confirmBox({ title: 'Delete status?', danger: true, confirmText: 'Delete', message: `Remove the status “${esc(s.name)}” from your workflow?` }))) return;
  await saveStatuses(statuses().filter((x) => x.id !== s.id));
  toast('Status removed.');
};
actions.statusAdd = () => formModal({
  title: 'Add status', size: 'sm', submitText: 'Add',
  body: `${field({ label: 'Name', name: 'name', required: true, placeholder: 'e.g. Reference check' })}
    ${field({ label: 'Meaning for analytics', name: 'kind', type: 'select', options: opts(Object.entries(KINDS).map(([v, l]) => ({ value: v, label: l })), 'applied') })}
    <div class="field"><label for="f_color">Colour</label><input type="color" id="f_color" name="color" value="#7c6cf0"></div>`,
  onSubmit: async (d) => {
    if (!d.name) return { name: 'Name is required.' };
    if (statuses().some((s) => s.name.toLowerCase() === d.name.toLowerCase())) return { name: 'A status with this name already exists.' };
    await saveStatuses([...statuses(), { id: 's_' + uid().slice(0, 8), name: d.name, color: d.color, kind: d.kind }]);
    toast('Status added.');
  },
});
actions.statusRestore = async () => {
  const have = new Set(statuses().map((s) => s.id));
  const add = DEFAULT_STATUSES.filter((s) => !have.has(s.id));
  if (!add.length) return toast('All default statuses are already present.', 'info');
  await saveStatuses([...statuses(), ...add]);
  toast(`Added ${add.length} default status${add.length > 1 ? 'es' : ''}.`);
};
