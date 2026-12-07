# Changelog

## Unreleased – Single-File Edition

- Resume builder: four more one-column templates, for twenty in all, each matching a format that career guides recommend for a kind of job seeker. Collegiate follows the university career-office layout for students and recent graduates (Education first, employer above each job title, black and white). Engineer is the dense one-page layout popular for software roles (Education, then Experience, Projects and Skills). Hybrid puts Skills straight after the summary for career changers, above a full dated work history. Credentials puts Licenses & Certifications straight after the summary for nursing, teaching, trades and other licensed work. Word and plain-text downloads now use each template's section order, which also fixes Scholar's Word download, where Education had stayed below Work Experience.
- Resume builder: nine new one-column templates (Heritage, Boardroom, Timeline, Technical, Clean, Plain, Scholar, Formal and Refined), for sixteen in all. Each follows the same ATS rules as the others and has its own Word styling. Previews, the editor and print now lay a resume out as A4 pages: the PDF breaks pages exactly where the preview does, a role that does not fit carries on at the top of the next page as "Job title (continued)", the page count is exact for one-column templates, and a long name shrinks to fit on one line. Two Column is unchanged.
- Resume editor: the live preview now scrolls to the entry or section you are editing and outlines it. Each entry in the form shows the page it lands on, and an entry split across two pages is explained under the preview, with how many bullets carry over. The editor also says what the chosen template does with your content: Plain, Minimal and Scholar print in black so the accent is not used, Scholar puts Education first, Timeline prints dates above each title, and Two Column marks the sections that go in its sidebar.
- Resume editor: a live preview updates as you type, shows whether the resume is about one page or more, lists anything still missing, and compares the resume with the job description of a linked application. An optional extra section covers headings such as Publications.
- Resume templates: stronger type, accent rules and spacing so each of the seven designs is easier to tell apart, while the six one-column templates stay single-column text.
- Download PDF and Download Word are the two main resume downloads. PDF uses the on-screen design through the browser's Save as PDF step. Word stays a .docx file.
- Upload a Word (.docx) or plain-text resume to fill the editor and edit it. PDF uploads are refused, with instructions to save as Word or text first, because PDF text cannot be read reliably.
- Resume templates: clicking a template in the gallery (or its new Preview button) opens a full-size preview with sample content, Previous / Next to compare templates and "Use template". Thumbnails now show the whole first page.
- Added a Two Column resume template with a shaded sidebar for education, skills, certifications, awards and languages. Main content comes first in the page so copied or extracted text stays in order; on phones the columns stack; Word export is one column. Gallery cards mark templates as "ATS-friendly" or "2 columns".
- Resume builder: Word (.docx) export with built-in Word headings and real bullet lists, styled per template; move up/down buttons to reorder experience, project, volunteer and education entries; optional Projects, Volunteer Experience, Awards and References sections (in the preview, PDF, HTML, plain-text and Word outputs, and in backups); a short guide before printing that explains choosing Save as PDF and turning off the browser's headers and footers, with "Don't show this again".
- Fixed dark mode colour accents: cards (including Settings > Profile & appearance) and accent highlights such as the selected Theme button, badges, icons, legends and the active menu item now follow the selected accent instead of staying indigo. Light-mode cards stay white.
- Fixed dark mode: the resume template thumbnails and resume preview panel no longer stay light grey, the page background behind the content is dark at every scroll position, and switching theme or colours in one window updates other open windows.
This repository started as a copy of the PWA edition ([aipoweredsolutions/Job-Application-Tracker](https://github.com/aipoweredsolutions/Job-Application-Tracker)) at commit `b76eddb`, then became a single HTML file.

- The whole app is now one file, `JobTrack-Pro.html`, that opens from disk with a double-click. No server, install or internet.
- New build (`npm run build`, `tools/build.mjs`): esbuild bundles and minifies the modules; CSS, theme script, seller settings and logo are inlined.
- Strict Content Security Policy: inline scripts allowed only by SHA-256 hash, `default-src 'none'` and `connect-src 'none'`, so the file cannot contact any website.
- `npm run release` checks the seller details and writes a buyer ZIP (`JobTrack-Pro.html`, `START_HERE.md`, `LICENSE.md`).
- Privacy Policy and Terms moved inside the app (`#/privacy`, `#/terms`), reworded for a local file: no hosting logs, and updates are made by replacing the file.
- Settings: "Install & offline" replaced by "This file & your data", which shows the open file and explains where data is stored and how moving the file affects it.
- Removed: service worker, web app manifest, install button, update prompt, online/offline indicator, landing page, Back to home link, PNG icons, landing screenshots and the old `package.js`, `stamp.js`, `serve.js` and `make-icons.js` tools.
- Source moved to `src/`. Browser tests now run against the file opened with `file://`; new suite `08-single-file.js` checks the release file.

### Inherited from the PWA edition

- Removed the pricing section and all price/checkout UI from the landing page.
- Landing calls to action now link directly to the dashboard.
- Home navigation is in the top bar only; lower sidebar/footer Home links were removed.
- Added six ATS-friendly resume templates (Modern, Classic, Professional, Executive, Minimal, Compact) with a template gallery, a template picker in the editor, a template switcher in the preview and a plain-text (.txt) export. Experience lines now print as bullet points and section headings use standard names such as "Work Experience" and "Professional Summary".
- Added Resume Builder: multiple resumes, Modern/Classic/Compact templates, repeatable experience and education, skills, certifications, languages, app links, preview, print/save-as-PDF, HTML download and backup/restore.
- Added IndexedDB schema v2 migration that preserves existing data and creates the resumes store.
- Replaced the generic sample dataset with teacher-focused school and education roles.

## 1.0.0 – 2026-12-05

First release.

- Job application tracking: dashboard, applications (table and cards), detail pages, custom status workflow, Kanban pipeline
- Interviews, follow-ups, calendar with `.ics` export, documents, career notes, company research
- 8 editable email templates, salary tracker, goals, insights, reports with CSV and print/PDF export
- JSON backup and restore with duplicate detection, merge and replace modes, and a backup reminder (off, 3, 7, 14 or 30 days; only shown when there are changes not yet backed up)
- Installable offline PWA with update prompt and connection indicator
- Landing page, Privacy Policy and Terms, seller settings in `js/site-config.js`, `tools/package.js` release builder
