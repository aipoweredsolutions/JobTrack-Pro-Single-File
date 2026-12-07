# JobTrack Pro (Single-File Edition) – Testing Checklist

## Reproducible browser test command

The fixtures run in headless Chromium through Playwright, against the built file opened straight from disk (`file://`). From the repository root, install the development dependencies and browser once, then run every suite:

```bash
npm install
npx playwright install chromium
npm run test:e2e
```

`npm run test:e2e` first builds `JobTrack-Pro.html` and a test copy, `dist/JobTrack-Pro.test.html`. The test copy is identical except that it exposes internal modules as `window.__jt`, because a bundled single file has no importable modules. Suite `08-single-file.js` checks the real release file, including that the test hooks are absent. Run a single suite with `npm run test:e2e -- 05-legal-backup`.

## Automated end-to-end tests

| Suite | Checks | Result (Chromium, Dec 2026) |
|---|---|---|
| `01-workflow.js` | First-launch welcome, guided wizard with validation, detail page, edit with validation, status change with note, activity log, interview prefill and auto-advance, follow-up template fill, dashboard counts, duplicate, archive, delete, search, IndexedDB persistence, no console errors | 28 / 28 pass |
| `02-features.js` | Sample data, dashboard figures cross-checked against raw IndexedDB, every route renders, filters, sort, card view, drill-down links, pipeline drag-and-drop and "Move to" menu, calendar month navigation and opening events, career events, overdue follow-ups, reports, CSV export, JSON backup, duplicate-only import, clear-all, full restore | 41 / 41 pass |
| `03-offline-import.js` | Merge never overwrites, content-based duplicate detection, invalid and orphan records skipped, rejection of non-backup files, document file storage, reload and download, the browser's content security policy blocks an outside request (`connect-src` violation), every page and a deep link work with the network switched off, a record created with no internet persists across reload, zero network requests, no online indicator, install button or home link | 20 / 20 pass |
| `04-modules.js` | Notes (STAR template, pin, search, category, edit, delete), companies (auto-list, research, validation), templates (fill incl. user name, bracket reminder, edit, create, delete, restore defaults), goals, status workflow editor (rename, add, reorder, delete blocked when in use), salary per currency, theme persistence, dark-mode backgrounds (page, resume thumbnails and preview), theme sync across open windows, accent-tinted dark-mode cards and highlights, light/dark colour accent presets and custom colours, visible primary-button, page-background and sidebar palette application, status-colour isolation, reset and reload persistence, `.ics` export, document references and type filter, keyboard shortcuts, removing sample data while keeping user data | 47 / 47 pass |
| `05-legal-backup.js` | In-app Terms and Privacy filled in from `site-config.js` (seller, country, refund period, contact), Terms describe updating by replacing the file, Settings links to the legal pages and support email, Settings explains where data is stored and shows the open file, no links to separate HTML pages, `?demo=1` loads sample data and skips the welcome, no Back to home link, backup reminder rules (sample data only, brand-new data, never backed up, snooze survives reload, Back up now, no changes since backup, stale with changes, off and 14-day settings) | 22 / 22 pass |
| `06-resume.js` | Empty state, template gallery with twenty templates, ATS layout checks for the nineteen one-column templates (single column, no tables/images/flex/grid/floats, standard headings, one h1, real bullets), "Use template" preselection, create resume with repeatable experience and education, validation, all resume fields, Classic template selection, bullet rendering, template switch from preview saves, plain-text and HTML export, print and print-media output, cleanup, duplicate, delete, reload persistence, JSON backup inclusion, reordering entries with move up/down (order saved and used in every output, focus kept, no-op at the ends), optional Projects / Volunteer Experience / Awards / References sections in standard order, Word (.docx) export (valid package, Title and Heading 1 styles matching the on-screen headings, saved entry order, real bulleted lists, no tables/images/text boxes/headers/footers, template font), print tips about Save as PDF and headers and footers with "Don't show this again", Two Column layout (sidebar on the left, main content first in the page, reading order summary > experience > education > skills), full-size template preview from the thumbnail and Preview button with Previous/Next wrap-around and "Use template", stronger template styling, Download PDF and Download Word actions, upload of a text resume into the editor, reading a downloaded Word resume back, and refusing a PDF upload, live preview while editing, page-length estimate, extra section, and job-description word match, Scholar's education-first order and Timeline's dates above titles, A4 pages in the preview, editor and print (no page taller than A4, a split role continues as "(continued)" without repeating its title or section heading, text in reading order, long names fit one line, print breaks after each page, Two Column not paginated), editor help (each entry shows its page, a split entry is explained, the live preview scrolls to and outlines the entry or section being edited, template notes for Plain, Scholar and Two Column, none for standard templates) , section order for Collegiate and Engineer (Education first), Hybrid (Skills after the summary) and Credentials (Licenses & Certifications after the summary), Collegiate's employer-first entries, the same order in the Word and plain-text downloads, editor notes for Credentials and Collegiate | 87 / 87 pass |
| `07-migration.js` | Existing v1 IndexedDB upgrades additively to v2, resumes store created, existing application preserved and visible | 4 / 4 pass |
| `08-single-file.js` | Release `JobTrack-Pro.html`: all code and styles inline (3 inline scripts, no external files), strict CSP with script hashes and `connect-src 'none'`, no test hooks, inline logo renders, welcome explains the single file, a renamed copy in another folder shows the same data in Chromium, Settings shows the open file, zero network requests, no errors or CSP violations | 9 / 9 pass |
| **Total** | | **231 / 231 pass** |

## Manual QA checklist

Tick each item on every release, opening `JobTrack-Pro.html` by double-clicking it, in Chrome and Edge at minimum. Firefox and Safari have **not** been tested automatically, so check them by hand before claiming support.

### Applications
- [ ] Add an application via **Add application** and via **Guided add**
- [ ] Required fields and invalid email, URL or salary range show inline errors
- [ ] Edit an application. The change appears in the Activity timeline.
- [ ] Duplicate. The copy is titled "(copy)" and has no applied date.
- [ ] Archive. The application leaves the active list and appears under **Show > Archived**. Restore works.
- [ ] Delete. The confirmation mentions linked interviews and follow-ups, and all of them are removed.
- [ ] Change status from the table dropdown, the **Change status** dialog, and the pipeline. Each change is logged with a timestamp.
- [ ] Search (multiple words), each filter, Clear filters, sorting, table and card views
- [ ] CSV export opens correctly in Excel or Google Sheets (UTF-8, accents preserved)

### Interviews, follow-ups and calendar
- [ ] Add an interview from an application. The fields prefill, and the status can move to Interview.
- [ ] The upcoming list is in chronological order. Past interviews are listed separately.
- [ ] Changing an outcome is logged on the application.
- [ ] Schedule a follow-up and fill it from a template. Copy works.
- [ ] Overdue follow-ups show the red banner and badges.
- [ ] Mark a follow-up done and then pending again.
- [ ] Calendar: previous, next and today. Toggling event types works. Clicking each event type opens the right record. Clicking a day lists its events.
- [ ] Export `.ics` and import it into a calendar app.

### Other modules
- [ ] Documents: add a reference only, add a stored file, open and download it, link it to applications, detach, delete
- [ ] Notes: create in each category (STAR template), search, pin, edit, delete
- [ ] Companies: auto-listed from applications, add research, recruiter contacts
- [ ] Templates: Use (fills placeholders), Copy, Edit, Reset to default, New, Delete, Restore defaults
- [ ] Salary tracker: multiple currencies stay separate. Offer compared with expectation.
- [ ] Reports: check the figures by hand against a small data set. Print > Save as PDF looks clean.
- [ ] Goals: edit them, and the progress bars update.
- [ ] Settings: rename, recolour and reorder statuses; add a status; block deletion of a status in use; switch themes; choose every colour preset; set independent light and dark custom accents; reload to confirm persistence; reset to defaults; confirm a status colour did not change.

### Resume builder
- [ ] Create a resume with name, target role, contact details, summary, skills, certifications and languages
- [ ] Add, edit and remove multiple experience and education entries
- [ ] Click each of the twenty templates in the gallery to open its full-size preview; use Previous and Next; switch templates from a resume's preview, and change the accent
- [ ] Two Column: print to PDF, then copy all the text from the PDF and check it pastes as summary, experience, then education and skills
- [ ] Download plain text and paste it into a text editor; check headings and bullets read in order
- [ ] Print each template to PDF, then copy all text from the PDF and confirm it pastes in reading order
- [ ] Link a resume to applications and confirm it appears on the resume card
- [ ] Preview, duplicate, delete and reload to confirm persistence
- [ ] Print / Save PDF includes all sections; check A4 page breaks and colours
- [ ] Download HTML and open it in a browser
- [ ] Download Word (.docx) and open it in Microsoft Word, Google Docs and LibreOffice; check headings, bullets and fonts
- [ ] Move entries up and down, save, and confirm the order in the preview, PDF and Word file
- [ ] Add a project, a volunteer role, an award and references; confirm each appears in every output
- [ ] Print once and read the tips; tick "Don't show this again" and confirm the next print opens straight away
- [ ] Export a backup and confirm the resume is included
- [ ] Confirm an existing v1 database upgrades without losing applications

### Seller details and legal pages
- [ ] With your real `src/js/site-config.js`, run `npm run build`. The in-app Privacy and Terms (sidebar footer) show your business name, country, refund period and contact.
- [ ] Settings > About & privacy shows your support email.
- [ ] Replace "the copyright holder of JobTrack Pro" in `LICENSE.md` with the same name.

### Data and backup
- [ ] Backup reminder: after a day with your own data, the banner appears. **Remind me tomorrow** hides it until the next day. **Back up now** downloads a file and hides it. Settings > Backup reminder can change the interval or turn it off.
- [ ] Export a backup with files. Import the same file in Merge mode: "Nothing new to import"
- [ ] Edit a record, then import the old backup in Merge mode. The edit is **kept**.
- [ ] Import in Replace mode. You get a double confirmation and the option to back up first.
- [ ] Import an invalid or foreign JSON file. You get a clear error and nothing changes.
- [ ] Delete all data. Typing DELETE is required, and the app returns to its first-run state.
- [ ] Remove sample data. Only sample records are deleted.

### Single file
- [ ] Copy `JobTrack-Pro.html` to Documents and double-click it. It opens with no errors.
- [ ] Turn off Wi-Fi. Every page works, and add, edit and delete work.
- [ ] Close and reopen the browser, then restart the computer. The data is still there.
- [ ] Rename the file and move it to another folder. Chrome and Edge still show the data. In Firefox and Safari, note what happens and make sure the docs match.
- [ ] Open the file in a second browser. It starts empty. Restoring a backup brings the data across.
- [ ] Replace the file with a newer build in the same place. The data is unchanged.
- [ ] Settings > This file & your data shows the right file path.
- [ ] DevTools > Network: no requests at all.

### Accessibility
- [ ] Every action works with the keyboard alone (Tab, Enter, Space, Esc). Focus is visible.
- [ ] Screen reader announces page titles, dialog titles, form errors and toasts.
- [ ] Respects `prefers-reduced-motion` and `prefers-color-scheme`.

## Browser-specific notes
- **Chromium (Chrome, Edge, Brave, Opera):** fully tested. All local files share one storage area, so moved or renamed copies of the file see the same data. Synthetic drag tests should dispatch drag events on the exact card element.
- **Firefox:** not tested automatically (the test sandbox couldn't run Firefox). Storage for local files may be tied to the file's location.
- **Safari:** not tested. Safari is the strictest about storage for local files and may clear it after a period of non-use.
- **Mobile browsers:** opening local HTML files is unreliable. Not supported in this edition.
