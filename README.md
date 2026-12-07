# JobTrack Pro – Single-File Edition

**Take Control of Your Job Search.**
*Every Application. Every Interview. Every Opportunity. One Place.*

JobTrack Pro is a private job application tracker that runs from **one HTML file** on your computer. Double-click `JobTrack-Pro.html` and it opens in your browser. There is nothing to install, no account, no server and no internet connection needed. All data stays in the browser on your own device.

This is the single-file edition. The installable web-app (PWA) edition with a landing page lives in a separate repository, [aipoweredsolutions/Job-Application-Tracker](https://github.com/aipoweredsolutions/Job-Application-Tracker).

| File | Purpose |
|---|---|
| [`JobTrack-Pro.html`](JobTrack-Pro.html) | **The app.** This is the only file users need. |
| `src/` | Source code the file is built from. Edit here, then run `npm run build`. |
| `START_HERE.md` | Short guide for buyers and users. |

---

## Features

| Area | What it does |
|---|---|
| **Dashboard** | Summary cards (total, in progress, interviews scheduled, offers, rejected, follow-ups due), applications over time, status distribution, interview and offer rates, monthly activity, sources, recent items, upcoming interviews, follow-ups needing attention, deadlines, activity feed and insights. |
| **Applications** | Add, edit, duplicate, archive, restore and delete. Includes job, salary, application and contact fields. Search covers every text field. Filters: status, date applied, company, job type, workplace, priority, location and archived. Sortable columns. Table and card views. CSV export of the current view. |
| **Guided first application** | A three-step wizard (job, application, reminders) that can schedule a follow-up automatically. |
| **Application details** | Company info, description, auto-saving notes, important dates, status history, interviews, follow-ups, attached documents, contact info and a timestamped activity timeline. |
| **Custom status workflow** | Rename, recolour, reorder, add or remove statuses. Each status has a *meaning* (wishlist, applied, interview, offer, and so on) so analytics stay correct after renaming. |
| **Pipeline (Kanban)** | Drag cards between status columns. Every card also has a "Move to" menu for keyboard and touch users. |
| **Interviews** | Company, title, date, time, time zone, format, location or link, interviewer, stage, preparation notes, questions to ask, questions asked, feedback and outcome. Has list and calendar views. Adding an interview can move the application to the Interview status. |
| **Follow-ups** | Schedule follow-ups, write messages, start from a template, copy to clipboard, and mark done or pending. Overdue items are highlighted. |
| **Calendar** | Month view of deadlines, assessments, interviews, follow-ups and career events. Each type can be toggled. Clicking an item opens its record. Exports to `.ics` for Google, Apple or Outlook calendars. |
| **Documents** | Resumes, cover letters, portfolios, certificates and other files. Stores either a local file reference or the file itself in IndexedDB. Documents link to applications. Nothing is uploaded. |
| **Resume builder** | Create multiple resume versions with contact details, summary, repeatable work experience and education, optional projects, volunteer experience, awards and references, skills, certifications and languages. Move entries up or down to set their order. Choose from twenty templates. Nineteen one-column templates (Modern, Classic, Professional, Executive, Minimal, Compact, Heritage, Boardroom, Timeline, Technical, Clean, Plain, Scholar, Formal, Refined, Collegiate, Engineer, Hybrid and Credentials) follow common ATS guidelines: standard section headings, real text, simple bullets and web-safe fonts, with no tables, images or icons. **Two Column** adds a shaded sidebar for education and skills; it is meant for resumes sent to people directly, keeps the main content first in the page so text is still read in order, and exports to Word as one column. A gallery on the Resume builder page shows each template; click one for a full-size preview with Previous and Next to compare them, and you can switch template from the preview without retyping. Previews show the resume as separate A4 pages, exactly as it prints: a section heading always stays with its first entry, and a role that does not fit carries on at the top of the next page as "Job title (continued)". Long names shrink to fit on one line. Four templates change the section order for a kind of job seeker, and the Word and plain-text downloads follow the same order: Collegiate and Engineer put Education first, Hybrid puts Skills after the summary for career changers, and Credentials puts Licenses & Certifications after the summary for licensed work. In the editor, the live preview scrolls to the part you are editing, each entry shows the page it is on, an entry split across two pages is explained, and the editor notes what the chosen template does with your content (for example, which sections Two Column puts in its sidebar, or that Plain ignores the accent colour). Add an accent, link resumes to applications, preview, duplicate, print or save as PDF, download Word (.docx) or PDF (the PDF keeps the template design through the browser’s Save as PDF step), download HTML, or download plain text. You can also upload a Word or text resume and edit it. Before printing, a short guide explains how to save as PDF without the browser's date and page-address headers and footers. Resumes are included in backups. |
| **Career notes** | Categories for general notes, company research, interview prep, common questions, STAR examples (with a template), goals, skills and strategy. Notes can be searched and pinned. |
| **Company research** | Profiles with website, industry, size, research notes and recruiter contacts. Companies from your applications appear automatically. |
| **Email templates** | Eight editable templates: follow-up, status check, interview confirmation, thank-you, rescheduling, offer acceptance, negotiation and withdrawal. Placeholders fill in automatically. You can copy the text or open it in your email app. |
| **Salary tracker** | Compares advertised ranges, your expectations and offers, grouped by currency. Amounts are never converted between currencies. |
| **Reports** | Total applications, average per week, interview, offer and rejection rates, average time from application to interview, and breakdowns by source, industry and location. Shows monthly trends and source performance. Exports CSV files and a printable PDF. |
| **Goals** | Weekly and monthly application goals with progress bars. |
| **Backup** | JSON export (optionally with files), JSON import with a preview and duplicate detection, merge or replace modes, CSV export, and delete-all behind a typed confirmation. |
| **Backup reminder** | A banner with **Back up now** and **Remind me tomorrow**. It appears only when the user has their own data that isn't in a backup yet: never backed up, or the chosen interval (3, 7, 14 or 30 days, or off) has passed with changes since. Sample data never triggers it. |
| **Single file** | One HTML file with everything inlined. Double-click to open; no install, server or internet. Privacy Policy and Terms are pages inside the app. Settings shows which file is open and explains where the data is stored. |
| **UX** | Welcome screen, quick-start checklist, removable sample data, empty states, toasts, confirmation dialogs, light, dark and system themes, custom light/dark accent colours and presets, independently editable status colours, keyboard shortcuts, responsive layout, accessible forms. |

Keyboard shortcuts: `/` focuses search, `n` adds an application, and `Esc` closes dialogs and the mobile menu.

---

## Building the file (for the seller or developer)

`JobTrack-Pro.html` is generated. Don't edit it by hand: change the files in `src/` and rebuild.

```bash
npm install          # once: esbuild (bundler) and Playwright (tests)
npm run build        # writes JobTrack-Pro.html
npm run test:e2e     # builds, then runs every browser test against the file opened from disk
```

Before selling, fill in your business details in `src/js/site-config.js` (seller name, country, support email, refund period, legal date), then run `npm run build`. They appear on the in-app Privacy and Terms pages and in Settings.

The build (`tools/build.mjs`):
- bundles the JavaScript modules into one script with esbuild, and minifies the script and CSS;
- inlines the CSS, the theme script, the seller settings and the logo (as a data URL);
- writes a Content Security Policy that allows only those exact inline scripts (by SHA-256 hash) and blocks every network connection (`connect-src 'none'`);
- fails if anything in the page would load from another file or website.

To run the tests the first time, also run `npx playwright install chromium`.

---

## Usage (for end users)

### Open the app
1. Save `JobTrack-Pro.html` somewhere permanent, such as your Documents folder. Not Downloads, and not inside a ZIP.
2. Double-click it, or drag it into a browser window. Chrome or Edge is recommended.
3. Bookmark the page so you can reopen it quickly.

### Keep the file in one place
Your data is **not saved inside the HTML file**. It is saved in the browser's storage on this computer.
- Open the file in the **same browser** each time. Another browser has its own, separate storage.
- Chrome and Edge share storage between local files, so a moved or renamed copy shows the same data (this is tested). Other browsers may tie the data to the file's location, so moving or renaming the file can show an empty app. Move it back, or restore a backup.
- To update to a new version, replace the old file with the new one, keeping the same name and folder. Take a backup first.
- Phones and tablets don't open local HTML files reliably. Use a computer.

### Get started
1. On first launch, choose **Add my first application** for the guided wizard, or **Explore sample data**.
2. Remove the sample data at any time in **Settings > Sample data**. Only records flagged as samples are deleted.
3. Add your name in **Settings** so email templates are signed correctly.

### Protect your data
Your data lives **only in this browser on this computer**. It is **not** synced to other devices or browsers.
- Export a backup regularly in **Settings > Data & backup > Download backup**, or click **Back up now** when the reminder appears. Choose how often you're reminded in **Settings > Data & backup > Backup reminder** (weekly by default).
- To move to a new computer, copy the HTML file and a backup across, open the file, and use **Restore from backup**.
- In **Merge** mode, only records you don't already have are added. Existing records are never overwritten.
- In **Replace** mode, everything is replaced. You are asked twice, and the app offers to download a backup of your current data first.
- Clearing your browser's stored data deletes your JobTrack Pro data. The app asks the browser for *persistent storage* to prevent automatic cleanup.

### About reminders and notifications
JobTrack Pro has no server, so it **cannot** send notifications while it is closed. Reminders appear **inside the app**: on the dashboard, as the red badge on the bell and the Follow-ups menu item, and on the Follow-ups page. If you enable notifications, the browser shows one notification per day **only while the app is open**. To get phone alerts, export your calendar (`.ics`) and import it into your calendar app.

---

## Technical overview

```
JobTrack-Pro.html       The built app (generated by tools/build.mjs; commit it after each build)
src/template.html       Page skeleton with {{placeholders}} the build fills in
src/css/styles.css      Design system, light/dark themes, responsive, print and resume UI styles
src/js/site-config.js   Seller settings (name, country, support email, refund period, legal date)
src/js/theme-init.js    Applies the saved theme and colours before first paint
src/js/app.js           Router, shell and global events
src/js/db.js            IndexedDB wrapper: versioned schema, ordered migrations (v1 to v2 adds resumes)
src/js/store.js         In-memory state mirrored to IndexedDB, validation, status helpers
src/js/stats.js         All analytics, derived from real records
src/js/backup.js        JSON backup/restore (analyse > preview > atomic apply), CSV exports
src/js/charts.js        Dependency-free SVG charts
src/js/views/*.js       One module per page, including the Resume Builder and the in-app Privacy/Terms pages
src/icons/icon.svg      Logo, inlined by the build
tools/build.mjs         Builds JobTrack-Pro.html (and dist/JobTrack-Pro.test.html with --test)
tools/run-e2e.mjs       Runs tools/tests/*.js in Chromium against the file opened with file://
docs/                   SELLING.md, ETSY_LISTING.md, TESTING.md
```

- **No network.** Fonts (system UI stack), icons (inline SVG) and charts are local. The Content Security Policy uses `default-src 'none'` and `connect-src 'none'`, so the browser blocks requests to other websites. A test checks that the browser reports a policy violation for an outside request and that the file makes no network requests at all.
- **Data safety.** Each change is written to IndexedDB before the UI updates. Deleting an application removes its interviews, follow-ups and activity in one transaction. Imports are validated record by record. Orphaned and malformed records are skipped and reported. The whole import is applied in a single transaction, so it either fully succeeds or changes nothing.
- **Migrations.** `src/js/db.js` holds a `MIGRATIONS` map keyed by schema version. To change the schema, bump `DB_VERSION` and add a migration that only adds stores, indexes or transforms. Never delete data in a migration.
- **Security.** All user content is HTML-escaped. Only `http(s)` links can be rendered as links. CSV cells that start with `= + - @` are neutralised to prevent formula injection. Inline scripts are allowed by hash only, so injected scripts can't run.

## Browser support and known limitations

| Browser | Status |
|---|---|
| Chrome, Edge, Brave, Opera (desktop) | Fully supported. All automated tests run in Chromium against the file opened from disk. |
| Firefox (desktop) | Expected to work, but not yet tested automatically. Keep the file in one place. |
| Safari (macOS) | Not yet tested. Safari is the strictest about storage for local files and may clear it after a period of not using it, so back up often. |
| Phones and tablets | Not recommended. Mobile browsers don't open local HTML files reliably. Use the PWA edition on mobile. |

- No install button, home-screen icon or automatic updates: those need a website, which this edition doesn't use.
- Private / incognito windows may block or wipe IndexedDB when closed. The app shows a clear message if storage is unavailable.
- Native drag-and-drop doesn't exist on touch screens. Use each card's **Move to** menu.
- Browsers cannot open local file paths, so local file references are saved as text you can copy. Store the file itself to open it from the app.
- PDF export uses the browser's **Print > Save as PDF**.

See [`docs/TESTING.md`](docs/TESTING.md) for the QA checklist and automated test results.

## Licence

Proprietary. See [`LICENSE.md`](LICENSE.md) and the Terms of Use inside the app (sidebar > Terms). Changes are listed in [`CHANGELOG.md`](CHANGELOG.md).
