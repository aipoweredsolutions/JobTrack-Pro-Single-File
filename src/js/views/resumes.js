import { state, save, remove } from '../store.js';
import { esc, $, $$, fmtDate, toISO, safeUrl, download } from '../util.js';
import { icon } from '../icons.js';
import { field, opts, formModal, openModal, closeModal, confirmBox, toast, pageHeader, emptyState, readForm } from '../ui.js';
import { actions, changes, rerender, go, prefs } from '../core.js';
import { resumeDocx } from '../resume-docx.js';
import { readResumeFile } from '../resume-import.js';
import { renderPages, estimatePages } from '../resume-pages.js';

// Every one-column template follows common applicant tracking system (ATS) guidelines:
// real text, standard section headings, web-safe fonts, simple bullets, and no tables,
// images, icons or text boxes. "Two Column" is a sidebar layout for reading by people; its
// main content comes first in the page so text is still read in a sensible order.
export const TEMPLATES = [
  { value: 'modern', label: 'Modern', desc: 'Clean sans-serif layout with an accent-coloured name and section rules.' },
  { value: 'classic', label: 'Classic', desc: 'Traditional serif type with a centred header. Suits education, law and public-sector roles.' },
  { value: 'professional', label: 'Professional', desc: 'Shaded section headings with an accent bar that are quick to scan.' },
  { value: 'executive', label: 'Executive', desc: 'Elegant serif with an uppercase name for senior and leadership roles.' },
  { value: 'minimal', label: 'Minimal', desc: 'Black and white with generous spacing. Ignores the accent colour.' },
  { value: 'compact', label: 'Compact', desc: 'Tighter spacing and smaller type to fit more experience on one page.' },
  { value: 'heritage', label: 'Heritage', desc: 'Centred serif header with a letter-spaced name and small-caps section headings.' },
  { value: 'boardroom', label: 'Boardroom', desc: 'Large name over a heavy rule, with small letter-spaced headings. Suits senior roles.' },
  { value: 'timeline', label: 'Timeline', desc: 'Each entry sits on an accent rail with its dates above the title, so career steps are easy to follow.' },
  { value: 'technical', label: 'Technical', desc: 'Monospace headings and dates with tight rules. Suits engineering and data roles.' },
  { value: 'clean', label: 'Clean', desc: 'Light grey heading bands and plenty of white space.' },
  { value: 'plain', label: 'Plain', desc: 'Arial in black with no rules or shading: the safest choice for online application forms. Ignores the accent colour.' },
  { value: 'scholar', label: 'Scholar', desc: 'An academic CV in Garamond, with education first and centred small-caps headings. Ignores the accent colour.' },
  { value: 'formal', label: 'Formal', desc: 'Baskerville with an uppercase name, a double rule and centred headings between rules.' },
  { value: 'refined', label: 'Refined', desc: 'A large display-serif name above letter-spaced headings and hairline rules.' },
  { value: 'collegiate', label: 'Collegiate', desc: 'The university career-office format for students and recent graduates: Education first, employer above each job title, black and white. Ignores the accent colour.' },
  { value: 'engineer', label: 'Engineer', desc: 'The dense one-page layout popular for software roles: Education, then Experience, Projects and Skills, with small-caps headings.' },
  { value: 'hybrid', label: 'Hybrid', desc: 'For career changers: your skills come straight after the summary, above a full, dated work history.' },
  { value: 'credentials', label: 'Credentials', desc: 'For nursing, teaching, trades and other licensed work: Licenses & Certifications come straight after the summary.' },
  { value: 'twocolumn', label: 'Two Column', columns: 2, desc: 'Shaded sidebar for education and skills beside your experience. Best for emailing or handing to people. For online applications, a one-column template is safer with ATS software.' },
];
// Layout differences that need different markup, not only different styles.
//   first:    sections moved up to follow the summary (the same order is used on screen, in Word and in plain text)
//   titles:   a section heading worded for that kind of resume
//   orgFirst: the employer or school leads each entry and the job title follows (on screen and in print only)
const LAYOUT = {
  timeline: { datesFirst: true },
  scholar: { kicker: 'Curriculum Vitae', first: ['education'] },
  collegiate: { first: ['education'], orgFirst: true },
  engineer: { first: ['education'] },
  hybrid: { first: ['skills'] },
  credentials: { first: ['certifications'], titles: { certifications: 'Licenses & Certifications' } },
};
// Default section order. The model order (Word and plain text) has always placed the extra section
// later than the screen does; both are kept as they were, and `first` moves the same sections in each.
const SCREEN_ORDER = ['summary', 'experience', 'projects', 'volunteering', 'custom', 'education', 'skills', 'certifications', 'awards', 'languages', 'references'];
const MODEL_ORDER = ['summary', 'experience', 'projects', 'volunteering', 'education', 'skills', 'certifications', 'awards', 'languages', 'custom', 'references'];
function sectionOrder(base, layout = {}) {
  const first = (layout.first || []).filter((k) => base.includes(k));
  if (!first.length) return base;
  const rest = base.filter((k) => !first.includes(k));
  const at = rest.indexOf('summary') + 1;
  return [...rest.slice(0, at), ...first, ...rest.slice(at)];
}
const sectionTitle = (layout, key, fallback) => layout.titles?.[key] || fallback;
const ONE_COLUMN = TEMPLATES.filter((t) => !t.columns).length;
const TEMPLATE_IDS = TEMPLATES.map((t) => t.value);
const DEFAULT_ACCENT = '#2a3170';
const tplId = (v) => (TEMPLATE_IDS.includes(v) ? v : 'modern');
const accentOf = (v) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : DEFAULT_ACCENT);

// One stylesheet for the on-screen sheet, print and the HTML download.
// Layout is block-only (no flex, grid, floats or positioning) so text extracts in reading order.
export const RESUME_CSS = `
.resume-sheet{--ra:${DEFAULT_ACCENT};box-sizing:border-box;width:210mm;max-width:100%;min-height:297mm;margin:0 auto;padding:18mm;background:#fff;color:#1f2430;box-shadow:0 8px 28px rgba(20,25,60,.18);font-family:Arial,Helvetica,sans-serif;font-size:13.5px;line-height:1.45;text-align:left}
.resume-sheet *{box-sizing:border-box}
.resume-sheet h1,.resume-sheet h2,.resume-sheet h3,.resume-sheet p,.resume-sheet ul{margin:0}
.resume-sheet a{color:inherit;text-decoration:none}
.resume-sheet .rs-head{padding-bottom:14px}
.resume-sheet .rs-head h1{font-size:32px;line-height:1.05;font-weight:700;letter-spacing:-.02em}
.resume-sheet .rs-role{margin-top:5px;font-size:15px;font-weight:600;letter-spacing:.01em}
.resume-sheet .rs-contact{margin-top:8px;font-size:12.5px;color:#374151;letter-spacing:.01em}
.resume-sheet .rs-section{margin-top:18px}
.resume-sheet .rs-section>h2{margin-bottom:9px;padding-bottom:4px;font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.14em;break-after:avoid;page-break-after:avoid}
.resume-sheet .rs-entry{margin-top:12px;break-inside:avoid;page-break-inside:avoid}
.resume-sheet .rs-section>h2+.rs-entry{margin-top:0}
.resume-sheet .rs-entry+.rs-entry{padding-top:10px;border-top:1px solid #e6e8ef}
.resume-sheet .rs-entry h3{font-size:14.5px;font-weight:700;letter-spacing:-.01em}
.resume-sheet .rs-meta{margin-top:1px;font-size:12.5px;color:#374151}
.resume-sheet .rs-org{font-weight:600}
.resume-sheet .rs-text{white-space:pre-wrap}
.resume-sheet .rs-entry .rs-text{margin-top:4px}
.resume-sheet .rs-bullets{margin-top:4px;padding-left:18px}
.resume-sheet .rs-bullets li{margin:2px 0}

.resume-sheet.tpl-modern .rs-head{border-bottom:4px solid var(--ra)}
.resume-sheet.tpl-modern .rs-head h1{color:var(--ra)}
.resume-sheet.tpl-modern .rs-role{color:var(--ra)}
.resume-sheet.tpl-modern .rs-section>h2{color:var(--ra);border-bottom:2px solid var(--ra)}
.resume-sheet.tpl-modern .rs-entry h3{color:#111827}

.resume-sheet.tpl-classic{font-family:Georgia,"Times New Roman",Times,serif}
.resume-sheet.tpl-classic .rs-head{text-align:center;border-bottom:1px solid #1f2430;padding-bottom:16px}
.resume-sheet.tpl-classic .rs-head h1{font-size:34px;font-weight:400;letter-spacing:.04em}
.resume-sheet.tpl-classic .rs-role{font-weight:400;font-style:italic;color:#374151}
.resume-sheet.tpl-classic .rs-section>h2{text-align:center;color:var(--ra);font-size:13px;letter-spacing:.18em;border-bottom:1px solid #d1d5db}
.resume-sheet.tpl-classic .rs-entry+.rs-entry{border-top:0;padding-top:0}

.resume-sheet.tpl-professional{font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;font-size:14px}
.resume-sheet.tpl-professional .rs-head{border-left:8px solid var(--ra);padding:4px 0 6px 16px;margin-bottom:2px}
.resume-sheet.tpl-professional .rs-head h1{font-size:34px;letter-spacing:-.03em}
.resume-sheet.tpl-professional .rs-role{color:var(--ra);text-transform:uppercase;letter-spacing:.08em;font-size:13px}
.resume-sheet.tpl-professional .rs-section>h2{padding:5px 10px;background:#f1f3f8;border-left:5px solid var(--ra);color:#111827;font-size:15px;text-transform:none;letter-spacing:0}

.resume-sheet.tpl-executive{padding:20mm;font-family:Garamond,"EB Garamond","Palatino Linotype",Palatino,Georgia,serif;font-size:14.5px}
.resume-sheet.tpl-executive .rs-head{text-align:center;border-bottom:3px double var(--ra);padding-bottom:14px}
.resume-sheet.tpl-executive .rs-head h1{font-size:34px;font-weight:600;text-transform:uppercase;letter-spacing:.16em;color:var(--ra)}
.resume-sheet.tpl-executive .rs-role{font-size:16px;font-weight:400;font-style:italic}
.resume-sheet.tpl-executive .rs-section{margin-top:18px}
.resume-sheet.tpl-executive .rs-section>h2{color:var(--ra);font-weight:600;letter-spacing:.16em;border-bottom:1px solid var(--ra)}
.resume-sheet.tpl-executive .rs-entry h3{font-size:15px}

.resume-sheet.tpl-minimal{padding:20mm;color:#111;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif}
.resume-sheet.tpl-minimal .rs-head h1{font-size:34px;font-weight:600;letter-spacing:-.03em}
.resume-sheet.tpl-minimal .rs-role{font-weight:400;color:#444}
.resume-sheet.tpl-minimal .rs-contact,.resume-sheet.tpl-minimal .rs-meta{color:#555}
.resume-sheet.tpl-minimal .rs-section{margin-top:20px}
.resume-sheet.tpl-minimal .rs-section>h2{color:#111;font-size:11.5px;font-weight:600;letter-spacing:.18em;border-bottom:1px solid #111}

.resume-sheet.tpl-compact{padding:12mm 14mm;font-size:12px;line-height:1.35}
.resume-sheet.tpl-compact .rs-head{border-bottom:2px solid var(--ra);padding-bottom:8px}
.resume-sheet.tpl-compact .rs-head h1{font-size:22px;color:var(--ra)}
.resume-sheet.tpl-compact .rs-role{font-size:13px}
.resume-sheet.tpl-compact .rs-contact{margin-top:3px;font-size:11.5px}
.resume-sheet.tpl-compact .rs-section{margin-top:10px}
.resume-sheet.tpl-compact .rs-section>h2{margin-bottom:5px;color:var(--ra);font-size:12px;border-bottom:1px solid #d1d5db}
.resume-sheet.tpl-compact .rs-entry{margin-top:6px}
.resume-sheet.tpl-compact .rs-entry h3{font-size:12.5px}
.resume-sheet.tpl-compact .rs-meta{font-size:11.5px}
.resume-sheet.tpl-compact .rs-bullets li{margin:1px 0}

/* Two Column: main content first in the page, shown on the right; sidebar on the left */
.resume-sheet.tpl-twocolumn{display:grid;grid-template-rows:auto 1fr;padding:0;font-size:13px}
.resume-sheet.tpl-twocolumn .rs-head{padding:15mm 14mm 6mm;border-bottom:3px solid var(--ra)}
.resume-sheet.tpl-twocolumn .rs-head h1{font-size:34px;color:var(--ra);letter-spacing:-.03em}
.resume-sheet.tpl-twocolumn .rs-role{color:var(--ra)}
.resume-sheet.tpl-twocolumn .rs-cols{display:grid;grid-template-columns:68mm minmax(0,1fr);grid-template-areas:"side main"}
.resume-sheet.tpl-twocolumn .rs-main{grid-area:main;padding:7mm 14mm 14mm 9mm;min-width:0}
.resume-sheet.tpl-twocolumn .rs-side{grid-area:side;padding:7mm 8mm 14mm 12mm;background:color-mix(in srgb,var(--ra) 11%,#fff);font-size:12.5px;min-width:0;overflow-wrap:anywhere}
.resume-sheet.tpl-twocolumn .rs-entry+.rs-entry{border-top-color:color-mix(in srgb,var(--ra) 18%,#fff)}
.resume-sheet.tpl-twocolumn .rs-section>h2{color:var(--ra);border-bottom:1px solid #d1d5db}
.resume-sheet.tpl-twocolumn .rs-side .rs-section>h2{border-bottom-color:color-mix(in srgb,var(--ra) 30%,#fff)}
.resume-sheet.tpl-twocolumn .rs-side .rs-section:first-child,.resume-sheet.tpl-twocolumn .rs-main .rs-section:first-child{margin-top:0}
.resume-sheet.tpl-twocolumn .rs-side .rs-bullets{padding-left:16px}

/* Heritage: centred serif header, letter-spaced capitals, small-caps headings */
.resume-sheet.tpl-heritage{padding:17mm 19mm 16mm;font-family:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;font-size:13.5px;line-height:1.42}
.resume-sheet.tpl-heritage .rs-head{text-align:center;padding-bottom:11px;border-bottom:1px solid var(--ra)}
.resume-sheet.tpl-heritage .rs-head h1{font-size:22px;font-weight:600;letter-spacing:.17em;text-transform:uppercase}
.resume-sheet.tpl-heritage .rs-role{font-size:14.5px;font-weight:400;font-style:italic}
.resume-sheet.tpl-heritage .rs-contact{font-family:Arial,Helvetica,sans-serif;font-size:11.5px}
.resume-sheet.tpl-heritage .rs-section{margin-top:15px}
.resume-sheet.tpl-heritage .rs-section>h2{margin-bottom:7px;padding-bottom:2px;border-bottom:1px solid var(--ra);color:#1f2430;font-size:15.5px;font-weight:600;font-variant:small-caps;text-transform:none;letter-spacing:.08em}
.resume-sheet.tpl-heritage .rs-org{font-style:italic;font-weight:400}
.resume-sheet.tpl-heritage .rs-entry+.rs-entry{border-top:0;padding-top:0}

/* Boardroom: large black name over a heavy rule; small accent headings over a hairline */
.resume-sheet.tpl-boardroom{padding:16mm 17mm 15mm;font-family:"Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.45}
.resume-sheet.tpl-boardroom .rs-head{padding-bottom:12px;border-bottom:3px solid #111}
.resume-sheet.tpl-boardroom .rs-head h1{font-size:40px;line-height:1;font-weight:700;letter-spacing:-.035em;color:#111}
.resume-sheet.tpl-boardroom .rs-role{margin-top:7px;font-size:12.5px;text-transform:uppercase;letter-spacing:.14em;color:#374151}
.resume-sheet.tpl-boardroom .rs-section{margin-top:17px}
.resume-sheet.tpl-boardroom .rs-section>h2{padding-bottom:4px;border-bottom:1px solid #cfd3dc;color:var(--ra);font-size:11px;letter-spacing:.2em}
.resume-sheet.tpl-boardroom .rs-entry h3{font-size:15px}
.resume-sheet.tpl-boardroom .rs-org{font-weight:700}

/* Timeline: entries on an accent rail, dates above each title */
.resume-sheet.tpl-timeline{padding:16mm 17mm 15mm;font-family:"Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.42}
.resume-sheet.tpl-timeline .rs-head{padding-bottom:10px;border-bottom:2px solid #111}
.resume-sheet.tpl-timeline .rs-head h1{font-size:32px;font-weight:600;letter-spacing:-.03em;color:#111}
.resume-sheet.tpl-timeline .rs-role{font-weight:400}
.resume-sheet.tpl-timeline .rs-section>h2{margin-bottom:8px;padding-bottom:0;color:var(--ra);font-size:11.5px;letter-spacing:.16em}
/* The rail and dot are background images, not positioned boxes: positioned boxes are painted
   after the rest of the page, which would put their text out of order in a printed PDF. */
.resume-sheet.tpl-timeline .rs-entry{margin-top:0;padding:0 0 12px 22px;border-top:0;
  background:radial-gradient(circle at 6px 9px,#fff 0 2.4px,var(--ra) 2.6px 5.4px,transparent 5.8px) no-repeat,linear-gradient(var(--ra),var(--ra)) 5px 0/2px 100% no-repeat}
.resume-sheet.tpl-timeline .rs-entry+.rs-entry{padding-top:0;border-top:0}
.resume-sheet.tpl-timeline .rs-entry:last-child{padding-bottom:3px}
.resume-sheet.tpl-timeline .rs-entry-cont{background:linear-gradient(var(--ra),var(--ra)) 5px 0/2px 100% no-repeat}
.resume-sheet.tpl-timeline .rs-when{font-size:11.5px;font-weight:600;color:var(--ra);letter-spacing:.03em}

/* Technical: monospace headings, roles and dates with tight rules */
.resume-sheet.tpl-technical{--mono:ui-monospace,"SFMono-Regular",Menlo,Consolas,"Liberation Mono",monospace;padding:14mm 15mm 13mm;font-family:"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:13px;line-height:1.42}
.resume-sheet.tpl-technical .rs-head{padding-bottom:9px;border-bottom:1px solid #111}
.resume-sheet.tpl-technical .rs-head h1{font-size:30px;font-weight:600;letter-spacing:-.03em;color:#111}
.resume-sheet.tpl-technical .rs-role{font-family:var(--mono);font-size:12.5px;font-weight:500;letter-spacing:0}
.resume-sheet.tpl-technical .rs-contact{font-family:var(--mono);font-size:11px;letter-spacing:0}
.resume-sheet.tpl-technical .rs-section{margin-top:14px}
.resume-sheet.tpl-technical .rs-section>h2{margin-bottom:7px;padding-bottom:3px;border-bottom:1px solid var(--ra);color:#111;font-family:var(--mono);font-size:12px;font-weight:500;letter-spacing:.06em}
.resume-sheet.tpl-technical .rs-entry h3{font-size:14px}
.resume-sheet.tpl-technical .rs-meta{font-family:var(--mono);font-size:11.5px}
.resume-sheet.tpl-technical .rs-entry+.rs-entry{padding-top:8px}

/* Clean: light grey heading bands */
.resume-sheet.tpl-clean{padding:16mm 17mm 15mm;font-family:"Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.46}
.resume-sheet.tpl-clean .rs-head{padding-bottom:6px}
.resume-sheet.tpl-clean .rs-head h1{font-size:32px;font-weight:600;letter-spacing:-.03em;color:#111}
.resume-sheet.tpl-clean .rs-role{font-weight:400;color:#374151}
.resume-sheet.tpl-clean .rs-section{margin-top:16px}
.resume-sheet.tpl-clean .rs-section>h2{margin-bottom:9px;padding:5px 9px;background:#ececec;color:#1f2430;font-size:11.5px;letter-spacing:.15em}
.resume-sheet.tpl-clean .rs-entry+.rs-entry{border-top:0;padding-top:2px}

/* Plain: Arial in black, no rules or shading */
.resume-sheet.tpl-plain{padding:19mm 20mm 17mm;color:#000;font-family:Arial,Helvetica,"Liberation Sans",sans-serif;font-size:13.5px;line-height:1.4}
.resume-sheet.tpl-plain .rs-head{padding-bottom:4px}
.resume-sheet.tpl-plain .rs-head h1{font-size:24px;letter-spacing:0}
.resume-sheet.tpl-plain .rs-role{margin-top:2px;font-size:14.5px;font-weight:400}
.resume-sheet.tpl-plain .rs-contact,.resume-sheet.tpl-plain .rs-meta{color:#000}
.resume-sheet.tpl-plain .rs-contact{margin-top:4px;font-size:13px}
.resume-sheet.tpl-plain .rs-section{margin-top:17px}
.resume-sheet.tpl-plain .rs-section>h2{margin-bottom:5px;padding-bottom:0;color:#000;font-size:13.5px;letter-spacing:.03em}
.resume-sheet.tpl-plain .rs-entry h3{font-size:13.5px}
.resume-sheet.tpl-plain .rs-org{font-weight:400}
.resume-sheet.tpl-plain .rs-entry+.rs-entry{border-top:0;padding-top:0}

/* Scholar: academic CV, centred small-caps headings, education first */
.resume-sheet.tpl-scholar{padding:16mm 19mm 15mm;color:#111;font-family:Garamond,"EB Garamond","Palatino Linotype",Palatino,Georgia,serif;font-size:15px;line-height:1.38}
.resume-sheet.tpl-scholar .rs-head{text-align:center;padding-bottom:6px}
.resume-sheet.tpl-scholar .rs-kicker{font-size:14px;font-variant:small-caps;letter-spacing:.18em}
.resume-sheet.tpl-scholar .rs-head h1{margin-top:2px;font-size:32px;font-weight:500;letter-spacing:.01em}
.resume-sheet.tpl-scholar .rs-role{font-size:15px;font-weight:400;font-style:italic}
.resume-sheet.tpl-scholar .rs-contact{color:#111;font-size:13.5px}
.resume-sheet.tpl-scholar .rs-section{margin-top:15px}
.resume-sheet.tpl-scholar .rs-section>h2{margin-bottom:6px;padding-bottom:0;text-align:center;color:#111;font-size:17px;font-weight:600;font-variant:small-caps;text-transform:none;letter-spacing:.1em}
.resume-sheet.tpl-scholar .rs-entry h3{font-size:15.5px;font-weight:600}
.resume-sheet.tpl-scholar .rs-meta{color:#111;font-size:14px}
.resume-sheet.tpl-scholar .rs-org{font-style:italic;font-weight:400}
.resume-sheet.tpl-scholar .rs-entry+.rs-entry{border-top:0;padding-top:0}

/* Formal: uppercase name over a double rule; centred headings between rules */
.resume-sheet.tpl-formal{padding:17mm 20mm 15mm;font-family:Baskerville,"Baskerville Old Face","Libre Baskerville","Book Antiqua",Georgia,serif;font-size:13px;line-height:1.45}
.resume-sheet.tpl-formal .rs-head{text-align:center;padding-bottom:4px}
.resume-sheet.tpl-formal .rs-head h1{padding-bottom:8px;border-bottom:4px double var(--ra);font-size:22px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#111}
.resume-sheet.tpl-formal .rs-role{margin-top:8px;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.16em}
.resume-sheet.tpl-formal .rs-contact{margin-top:5px;font-family:Arial,Helvetica,sans-serif;font-size:11.5px}
.resume-sheet.tpl-formal .rs-section{margin-top:16px}
.resume-sheet.tpl-formal .rs-section>h2{margin-bottom:8px;padding-bottom:0;text-align:center;background:linear-gradient(var(--ra),var(--ra)) center/100% 1px no-repeat;color:#111;font-family:Arial,Helvetica,sans-serif;font-size:11.5px;letter-spacing:.18em}
.resume-sheet.tpl-formal .rs-section>h2>span{padding:0 12px;background:#fff}
.resume-sheet.tpl-formal .rs-entry h3{font-size:14px}
.resume-sheet.tpl-formal .rs-org{font-style:italic;font-weight:400}
.resume-sheet.tpl-formal .rs-entry+.rs-entry{border-top:0;padding-top:0}

/* Refined: large display-serif name, letter-spaced headings, hairline rules */
.resume-sheet.tpl-refined{padding:16mm 18mm 15mm;font-family:"Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.46}
.resume-sheet.tpl-refined .rs-head{padding-bottom:2px}
.resume-sheet.tpl-refined .rs-head h1{font-family:Didot,"Bodoni 72","Bodoni MT","Playfair Display","Palatino Linotype",Georgia,serif;font-size:44px;line-height:1.02;font-weight:400;letter-spacing:-.01em;color:#111}
.resume-sheet.tpl-refined .rs-role{margin-top:7px;font-size:11.5px;text-transform:uppercase;letter-spacing:.22em;color:#374151}
.resume-sheet.tpl-refined .rs-contact{margin-top:9px;padding-top:7px;border-top:1px solid var(--ra);font-size:11.5px;letter-spacing:.03em}
.resume-sheet.tpl-refined .rs-section{margin-top:17px}
.resume-sheet.tpl-refined .rs-section>h2{padding-bottom:4px;border-bottom:1px solid #d5d8df;color:#111;font-size:11px;font-weight:600;letter-spacing:.22em}
.resume-sheet.tpl-refined .rs-entry h3{font-weight:600}
.resume-sheet.tpl-refined .rs-org{font-weight:500}
.resume-sheet.tpl-refined .rs-entry+.rs-entry{border-top:0;padding-top:2px}

/* Collegiate: university career-office format. Times, black, education first, employer leads */
.resume-sheet.tpl-collegiate{padding:16mm 18mm 15mm;color:#000;font-family:"Times New Roman",Times,"Liberation Serif",serif;font-size:14px;line-height:1.32}
.resume-sheet.tpl-collegiate .rs-head{text-align:center;padding-bottom:4px}
.resume-sheet.tpl-collegiate .rs-head h1{font-size:25px;font-weight:700;letter-spacing:.01em}
.resume-sheet.tpl-collegiate .rs-role{margin-top:2px;font-size:14px;font-weight:400}
.resume-sheet.tpl-collegiate .rs-contact,.resume-sheet.tpl-collegiate .rs-meta{color:#000}
.resume-sheet.tpl-collegiate .rs-contact{margin-top:3px;font-size:13px;letter-spacing:0}
.resume-sheet.tpl-collegiate .rs-section{margin-top:13px}
.resume-sheet.tpl-collegiate .rs-section>h2{margin-bottom:6px;padding-bottom:1px;border-bottom:1px solid #000;color:#000;font-size:14px;letter-spacing:.04em}
.resume-sheet.tpl-collegiate .rs-entry h3{font-size:14px}
.resume-sheet.tpl-collegiate .rs-meta{font-size:13.5px;font-style:italic}
.resume-sheet.tpl-collegiate .rs-org{font-weight:400}
.resume-sheet.tpl-collegiate .rs-entry+.rs-entry{border-top:0;padding-top:0}
.resume-sheet.tpl-collegiate .rs-entry{margin-top:9px}

/* Engineer: dense one-page software layout. Small-caps name and headings, black rules */
.resume-sheet.tpl-engineer{padding:13mm 15mm 12mm;color:#111;font-family:Charter,"Bitstream Charter","Sitka Text",Cambria,Georgia,serif;font-size:13px;line-height:1.3}
.resume-sheet.tpl-engineer .rs-head{text-align:center;padding-bottom:2px}
.resume-sheet.tpl-engineer .rs-head h1{font-size:34px;font-weight:700;font-variant:small-caps;letter-spacing:.01em}
.resume-sheet.tpl-engineer .rs-role{margin-top:1px;font-size:13.5px;font-weight:400}
.resume-sheet.tpl-engineer .rs-contact{margin-top:3px;color:#111;font-size:12.5px;letter-spacing:0}
.resume-sheet.tpl-engineer .rs-section{margin-top:11px}
.resume-sheet.tpl-engineer .rs-section>h2{margin-bottom:5px;padding-bottom:1px;border-bottom:1px solid #111;color:#111;font-size:17px;font-weight:400;font-variant:small-caps;text-transform:none;letter-spacing:.02em}
.resume-sheet.tpl-engineer .rs-entry{margin-top:7px}
.resume-sheet.tpl-engineer .rs-entry h3{font-size:13.5px}
.resume-sheet.tpl-engineer .rs-meta{color:#111;font-size:12.5px;font-style:italic}
.resume-sheet.tpl-engineer .rs-org{font-weight:400}
.resume-sheet.tpl-engineer .rs-bullets{margin-top:2px}
.resume-sheet.tpl-engineer .rs-bullets li{margin:1px 0}
.resume-sheet.tpl-engineer .rs-entry+.rs-entry{border-top:0;padding-top:0}

/* Hybrid: skills right after the summary, in a lightly tinted panel */
.resume-sheet.tpl-hybrid{padding:16mm 17mm 15mm;font-family:"Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.45}
.resume-sheet.tpl-hybrid .rs-head{padding-bottom:8px}
.resume-sheet.tpl-hybrid .rs-head h1{font-size:34px;font-weight:700;letter-spacing:-.03em;color:#111}
.resume-sheet.tpl-hybrid .rs-role{color:var(--ra);font-size:15px}
.resume-sheet.tpl-hybrid .rs-section{margin-top:16px}
.resume-sheet.tpl-hybrid .rs-section>h2{padding-bottom:0;color:var(--ra);font-size:12px;letter-spacing:.16em}
.resume-sheet.tpl-hybrid .rs-section[data-sec=skills]{padding:10px 13px 11px;border-radius:6px;background:color-mix(in srgb,var(--ra) 8%,#fff)}
.resume-sheet.tpl-hybrid .rs-section[data-sec=skills]>p{font-size:14px;font-weight:600;line-height:1.55}
.resume-sheet.tpl-hybrid .rs-entry+.rs-entry{border-top-color:color-mix(in srgb,var(--ra) 16%,#fff)}

/* Credentials: licenses and certifications right after the summary, in a ruled box */
.resume-sheet.tpl-credentials{padding:16mm 17mm 15mm;font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;font-size:14px;line-height:1.42}
.resume-sheet.tpl-credentials .rs-head{padding-bottom:10px;border-bottom:2px solid var(--ra)}
.resume-sheet.tpl-credentials .rs-head h1{font-size:32px;font-weight:700;letter-spacing:-.02em;color:#111}
.resume-sheet.tpl-credentials .rs-role{font-size:15px}
.resume-sheet.tpl-credentials .rs-section{margin-top:15px}
.resume-sheet.tpl-credentials .rs-section>h2{padding-bottom:3px;border-bottom:1px solid #d1d5db;color:#111;font-size:13px;letter-spacing:.12em}
.resume-sheet.tpl-credentials .rs-section[data-sec=certifications]{padding:9px 13px 10px;border:1.5px solid var(--ra);border-radius:4px}
.resume-sheet.tpl-credentials .rs-section[data-sec=certifications]>h2{border-bottom:0;padding-bottom:0;color:var(--ra)}
.resume-sheet.tpl-credentials .rs-section[data-sec=certifications] li{font-weight:600}
.resume-sheet.tpl-credentials .rs-entry+.rs-entry{border-top:0;padding-top:2px}

/* Pages: the preview and print show the resume as separate A4 sheets. Each page uses the print
   margins (14 mm, from the @page rule) so the screen shows exactly what prints; the extra 4 mm at
   the bottom leaves room for small differences between browsers. */
.rs-measure{position:absolute;left:-10000px;top:0;width:210mm;visibility:hidden;pointer-events:none}
.resume-sheet.rs-page{width:210mm;max-width:none;min-height:297mm;padding:14mm 14mm 18mm}
.resume-sheet.rs-measuring{height:297mm;overflow:hidden}
.rs-pages>.rs-page+.rs-page{margin-top:18px}
.resume-sheet.rs-page>.rs-section:first-child,.resume-sheet .rs-section-cont{margin-top:0}
.resume-sheet .rs-section-cont>.rs-entry:first-child,.resume-sheet .rs-entry-cont{margin-top:0;padding-top:0;border-top:0}
.resume-sheet .rs-cont{font-size:12px;font-style:italic;color:#4b5563}

@media print{.resume-sheet{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.resume-sheet.tpl-twocolumn .rs-head{padding:0 0 4mm}.resume-sheet.tpl-twocolumn .rs-main{padding:5mm 0 0 7mm}.resume-sheet.tpl-twocolumn .rs-side{padding:5mm 5mm 5mm 5mm}}
@media (max-width:640px){.resume-preview .resume-sheet{padding:16px;min-height:0;font-size:12px}
.resume-preview .resume-sheet.tpl-twocolumn{padding:0}.resume-preview .tpl-twocolumn .rs-head,.resume-preview .tpl-twocolumn .rs-main,.resume-preview .tpl-twocolumn .rs-side{padding:16px}
.resume-preview .tpl-twocolumn .rs-cols{grid-template-columns:minmax(0,1fr);grid-template-areas:"main" "side"}}
`;

(function injectResumeStyles() {
  if (typeof document === 'undefined' || document.getElementById('resume-styles')) return;
  const style = document.createElement('style');
  style.id = 'resume-styles';
  style.textContent = RESUME_CSS;
  document.head.append(style);
})();

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
const getResume = (id) => state.resumes.find((r) => r.id === id);
const dateOf = (r) => toISO(new Date(r.updatedAt || r.createdAt || Date.now()));
const templateName = (id) => TEMPLATES.find((t) => t.value === tplId(id)).label;

const arr = (v) => (Array.isArray(v) ? v : []);
const textList = (v) => (Array.isArray(v) ? v : String(v || '').split(/\n|,/).map((s) => s.trim()).filter(Boolean));
const lineList = (v) => (Array.isArray(v) ? v : String(v || '').split('\n').map((s) => s.trim()).filter(Boolean));
// Bullet lines with any typed bullet characters removed; the template adds real list bullets.
const bulletList = (v) => lineList(v).map((s) => s.replace(/^[•\-*–·]\s*/, '').trim()).filter(Boolean);

// Sample content for the template gallery thumbnails (never the user's own data).
const SAMPLE = {
  fullName: 'Alex Morgan', role: 'Mathematics Teacher', email: 'alex.morgan@example.com', phone: '(512) 555-0142', location: 'Austin, TX',
  linkedin: 'https://www.linkedin.com/in/example', accent: DEFAULT_ACCENT,
  summary: 'Student-centred mathematics teacher with six years of classroom experience. Skilled at making abstract concepts practical and using assessment to adapt teaching.',
  experience: [
    { title: 'Mathematics Teacher', company: 'Riverdale High School', location: 'Austin, TX', start: 'Aug 2022', current: true, details: 'Plan and teach algebra and geometry to classes of 25–30 students.\nRaised end-of-year assessment scores by 18%.\nMentor two new teachers through the induction programme.' },
    { title: 'Student Teacher', company: 'Northside School', location: 'Austin, TX', start: 'Sep 2021', end: 'Jun 2022', details: 'Delivered lessons across two year groups.\nContributed to curriculum planning for Year 9.' },
  ],
  volunteering: [{ title: 'Maths Club Volunteer', company: 'Austin Public Library', location: 'Austin, TX', start: '2019', end: '2021', details: 'Ran weekly maths games for 20 primary pupils.' }],
  education: [{ qualification: 'BSc Mathematics with QTS', school: 'University of Texas at Austin', location: 'Austin, TX', start: '2018', end: '2022' }],
  skills: 'Algebra, Geometry, Formative assessment, Differentiated instruction, Classroom management',
  certifications: 'Qualified Teacher Status (QTS)\nSafeguarding Level 2',
  languages: 'English, Spanish',
  awards: 'Teacher of the Year nominee, 2024',
};

function emptyResume(template = 'modern') {
  return {
    id: '', name: '', fullName: '', role: '', email: '', phone: '', location: '', website: '', linkedin: '', summary: '',
    experience: [], projects: [], volunteering: [], education: [], skills: '', certifications: '', languages: '', awards: '', references: '', customTitle: '', customBody: '', appIds: [], template: tplId(template), accent: DEFAULT_ACCENT,
  };
}

// Repeatable entries. Rows can be moved up and down; their order on screen is the saved order.
const REP_KINDS = { experience: 'Experience', projects: 'Project', volunteering: 'Volunteer role', education: 'Education' };
function repHead(label) {
  const l = label.toLowerCase();
  return `<div class="rep-head"><b>${label}</b><span class="chip rep-page" data-rep-page hidden></span><span class="rep-tools">
      <button type="button" class="icon-btn" data-move-rep="-1" aria-label="Move ${l} entry up" title="Move up">${icon('up', 16)}</button>
      <button type="button" class="icon-btn" data-move-rep="1" aria-label="Move ${l} entry down" title="Move down">${icon('down', 16)}</button>
      <button type="button" class="icon-btn danger" data-remove-rep aria-label="Remove ${l} entry" title="Remove">${icon('trash', 16)}</button></span></div>`;
}
function expRow(x = {}) {
  return `<div class="rep-row" data-rep="experience" data-id="${esc(x.id || newId())}">
    ${repHead('Experience')}
    <div class="form-grid">
      <label>Job title<input data-f="title" value="${esc(x.title || '')}" placeholder="e.g. Mathematics Teacher"></label>
      <label>School / employer<input data-f="company" value="${esc(x.company || '')}" placeholder="e.g. Willow Creek Academy"></label>
      <label>Location<input data-f="location" value="${esc(x.location || '')}"></label>
      <label>Start date<input data-f="start" value="${esc(x.start || '')}" placeholder="Sep 2022"></label>
      <label>End date<input data-f="end" value="${esc(x.end || '')}" placeholder="Present"></label>
      <label class="check rep-current"><input type="checkbox" data-f="current" ${x.current ? 'checked' : ''}> Current role</label>
      <label class="span2">Responsibilities and achievements (one per line)<textarea data-f="details" rows="4" placeholder="Created differentiated lessons for 120 students\nImproved reading outcomes by 18% in one year">${esc(x.details || '')}</textarea></label>
    </div></div>`;
}
function eduRow(x = {}) {
  return `<div class="rep-row" data-rep="education" data-id="${esc(x.id || newId())}">
    ${repHead('Education')}
    <div class="form-grid">
      <label>Qualification<input data-f="qualification" value="${esc(x.qualification || '')}" placeholder="e.g. BA (Hons) Education"></label>
      <label>School / university<input data-f="school" value="${esc(x.school || '')}"></label>
      <label>Location<input data-f="location" value="${esc(x.location || '')}"></label>
      <label>Start year<input data-f="start" value="${esc(x.start || '')}" placeholder="2019"></label>
      <label>End year<input data-f="end" value="${esc(x.end || '')}" placeholder="2023"></label>
      <label class="span2">Details (optional)<textarea data-f="details" rows="2" placeholder="Dissertation, honours, relevant modules">${esc(x.details || '')}</textarea></label>
    </div></div>`;
}
function projRow(x = {}) {
  return `<div class="rep-row" data-rep="projects" data-id="${esc(x.id || newId())}">
    ${repHead('Project')}
    <div class="form-grid">
      <label>Project name<input data-f="title" value="${esc(x.title || '')}" placeholder="e.g. Maths mastery curriculum"></label>
      <label>Organisation or context<input data-f="company" value="${esc(x.company || '')}" placeholder="e.g. Riverdale High School"></label>
      <label>Start date<input data-f="start" value="${esc(x.start || '')}" placeholder="Jan 2024"></label>
      <label>End date<input data-f="end" value="${esc(x.end || '')}" placeholder="Jun 2024"></label>
      <label class="span2">What you did and the result (one per line)<textarea data-f="details" rows="3" placeholder="Designed a Year 7 scheme of work used by 6 teachers">${esc(x.details || '')}</textarea></label>
    </div></div>`;
}
function volRow(x = {}) {
  return `<div class="rep-row" data-rep="volunteering" data-id="${esc(x.id || newId())}">
    ${repHead('Volunteer role')}
    <div class="form-grid">
      <label>Role<input data-f="title" value="${esc(x.title || '')}" placeholder="e.g. Reading Volunteer"></label>
      <label>Organisation<input data-f="company" value="${esc(x.company || '')}" placeholder="e.g. Austin Public Library"></label>
      <label>Location<input data-f="location" value="${esc(x.location || '')}"></label>
      <label>Start date<input data-f="start" value="${esc(x.start || '')}" placeholder="2021"></label>
      <label>End date<input data-f="end" value="${esc(x.end || '')}" placeholder="Present"></label>
      <label class="check rep-current"><input type="checkbox" data-f="current" ${x.current ? 'checked' : ''}> Current role</label>
      <label class="span2">What you did (one per line)<textarea data-f="details" rows="3">${esc(x.details || '')}</textarea></label>
    </div></div>`;
}
const ROW_BUILDERS = { experience: expRow, projects: projRow, volunteering: volRow, education: eduRow };

function collectRows(root, kind) {
  return $$(`[data-rep="${kind}"]`, root).map((row) => {
    const out = { id: row.dataset.id };
    $$('[data-f]', row).forEach((el) => { out[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
    return out;
  }).filter((r) => Object.entries(r).some(([k, v]) => k !== 'id' && k !== 'current' && v));
}

const displayUrl = (u) => String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
function contactItems(r) {
  const items = [];
  if (r.location) items.push({ text: r.location });
  if (r.phone) items.push({ text: r.phone });
  if (r.email) items.push({ text: r.email });
  for (const u of [r.website, r.linkedin]) {
    const href = safeUrl(u);
    if (href) items.push({ text: displayUrl(u), href });
  }
  return items;
}
function contactLine(r) {
  return contactItems(r).map((c) => (c.href ? `<a href="${esc(c.href)}">${esc(c.text)}</a>` : esc(c.text))).join(' | ');
}
function dateRange(r) {
  const end = r.current ? 'Present' : r.end;
  return [r.start, end].filter(Boolean).join(' – ');
}
// The heading text sits in a span so a template can draw a rule behind it (Formal).
function section(title, body, key = '') {
  return body ? `<section class="rs-section"${key ? ` data-sec="${key}"` : ''}><h2><span>${title}</span></h2>${body}</section>` : '';
}
function entry(heading, org, x, bulletDetails, layout = {}) {
  const dates = esc(dateRange(x));
  const when = layout.datesFirst && dates ? `<p class="rs-when">${dates}</p>` : '';
  // Employer-first layouts (Collegiate) lead with the organisation and put the title in the details line.
  if (layout.orgFirst && org) [heading, org] = [org, heading];
  const meta = [org ? `<span class="rs-org">${esc(org)}</span>` : '', esc(x.location || ''), when ? '' : dates].filter(Boolean).join(' | ');
  const items = bulletList(x.details);
  const details = !items.length ? '' : bulletDetails || items.length > 1
    ? `<ul class="rs-bullets">${items.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`
    : `<p class="rs-text">${esc(items[0])}</p>`;
  return `<div class="rs-entry"${x.id ? ` data-entry="${esc(x.id)}"` : ''}>${when}${heading ? `<h3>${esc(heading)}</h3>` : ''}${meta ? `<p class="rs-meta">${meta}</p>` : ''}${details}</div>`;
}

/** Plain description of a resume, in print order, shared by the plain-text and Word exports. */
export function resumeModel(r) {
  const layout = LAYOUT[tplId(r.template)] || {};
  const entries = (list, heading, org, alwaysBullets) => arr(list).map((x) => ({
    heading: x[heading] || '', org: x[org] || '', location: x.location || '', dates: dateRange(x), bullets: bulletList(x.details), alwaysBullets,
  }));
  const parts = {};
  const add = (key, title, body) => { parts[key] = { title: sectionTitle(layout, key, title), ...body }; };
  if (r.summary && r.summary.trim()) add('summary', 'Professional Summary', { text: r.summary.trim() });
  if (arr(r.experience).length) add('experience', 'Work Experience', { entries: entries(r.experience, 'title', 'company', true) });
  if (arr(r.projects).length) add('projects', 'Projects', { entries: entries(r.projects, 'title', 'company', true) });
  if (arr(r.volunteering).length) add('volunteering', 'Volunteer Experience', { entries: entries(r.volunteering, 'title', 'company', true) });
  if (arr(r.education).length) add('education', 'Education', { entries: entries(r.education, 'qualification', 'school', false) });
  const skills = textList(r.skills);
  if (skills.length) add('skills', 'Skills', { text: skills.join(', ') });
  const certs = lineList(r.certifications);
  if (certs.length) add('certifications', 'Certifications', { list: certs });
  const awards = bulletList(r.awards);
  if (awards.length) add('awards', 'Awards', { list: awards });
  const langs = textList(r.languages);
  if (langs.length) add('languages', 'Languages', { text: langs.join(', ') });
  const customTitle = String(r.customTitle || '').trim().slice(0, 40);
  const customBody = String(r.customBody || '').trim();
  if (customTitle && customBody) add('custom', customTitle, { text: customBody });
  if (r.references && r.references.trim()) add('references', 'References', { text: r.references.trim() });
  const sections = sectionOrder(MODEL_ORDER, layout).map((k) => parts[k]).filter(Boolean);
  return {
    name: r.fullName || 'Your name',
    role: r.role || '',
    contact: contactItems(r).map((c) => c.href || c.text),
    sections,
  };
}

/** ATS-friendly resume markup. `tplOverride` renders the same data with another template. */
export function resumeMarkup(r, tplOverride) {
  const tpl = tplId(tplOverride || r.template);
  const layout = LAYOUT[tpl] || {};
  const exp = arr(r.experience).map((x) => entry(x.title, x.company, x, true, layout)).join('');
  const proj = arr(r.projects).map((x) => entry(x.title, x.company, x, true, layout)).join('');
  const vol = arr(r.volunteering).map((x) => entry(x.title, x.company, x, true, layout)).join('');
  const edu = arr(r.education).map((x) => entry(x.qualification, x.school, x, false, layout)).join('');
  const awards = bulletList(r.awards);
  const skills = textList(r.skills);
  const certs = lineList(r.certifications);
  const langs = textList(r.languages);
  const contact = contactLine(r);
  const bullets = (list) => `<ul class="rs-bullets">${list.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`;
  const twoCol = tpl === 'twocolumn';
  const title = (key, fallback) => sectionTitle(layout, key, fallback);
  const customTitle = String(r.customTitle || '').trim().slice(0, 40);
  const customBody = String(r.customBody || '').trim();
  const parts = {
    summary: r.summary ? section(title('summary', 'Professional Summary'), `<p class="rs-text">${esc(r.summary)}</p>`, 'summary') : '',
    experience: section(title('experience', 'Work Experience'), exp, 'experience'),
    projects: section(title('projects', 'Projects'), proj, 'projects'),
    volunteering: section(title('volunteering', 'Volunteer Experience'), vol, 'volunteering'),
    custom: customTitle && customBody ? section(esc(customTitle), `<p class="rs-text">${esc(customBody)}</p>`, 'custom') : '',
    education: section(title('education', 'Education'), edu, 'education'),
    skills: skills.length ? section(title('skills', 'Skills'), twoCol ? bullets(skills) : `<p>${skills.map(esc).join(', ')}</p>`, 'skills') : '',
    certifications: certs.length ? section(esc(title('certifications', 'Certifications')), bullets(certs), 'certifications') : '',
    awards: awards.length ? section(title('awards', 'Awards'), bullets(awards), 'awards') : '',
    languages: langs.length ? section(title('languages', 'Languages'), twoCol ? bullets(langs) : `<p>${langs.map(esc).join(', ')}</p>`, 'languages') : '',
    references: r.references && r.references.trim() ? section(title('references', 'References'), `<p class="rs-text">${esc(r.references.trim())}</p>`, 'references') : '',
  };
  const kicker = layout.kicker ? `<p class="rs-kicker">${esc(layout.kicker)}</p>` : '';
  const head = `<header class="rs-head">${kicker}<h1>${esc(r.fullName || 'Your name')}</h1>${r.role ? `<p class="rs-role">${esc(r.role)}</p>` : ''}${contact ? `<p class="rs-contact">${contact}</p>` : ''}</header>`;
  // Two Column keeps the main column first in the page (reading order) and places the sidebar on the left with CSS.
  const MAIN = ['summary', 'experience', 'projects', 'volunteering', 'custom'];
  const body = twoCol
    ? `<div class="rs-cols"><div class="rs-main">${MAIN.map((k) => parts[k]).join('')}</div><aside class="rs-side">${SCREEN_ORDER.filter((k) => !MAIN.includes(k)).map((k) => parts[k]).join('')}</aside></div>`
    : sectionOrder(SCREEN_ORDER, layout).map((k) => parts[k]).join('');
  return `<article class="resume-sheet tpl-${tpl}" style="--ra:${esc(accentOf(r.accent))}">${head}${body}</article>`;
}

/** Plain-text version for pasting into online application forms. */
export function resumeText(r) {
  const m = resumeModel(r);
  const out = [m.name];
  if (m.role) out.push(m.role);
  if (m.contact.length) out.push(m.contact.join(' | '));
  for (const sec of m.sections) {
    out.push('', sec.title.toUpperCase());
    if (sec.text) out.push(sec.text);
    (sec.list || []).forEach((item) => out.push(`- ${item}`));
    (sec.entries || []).forEach((e, i) => {
      if (i) out.push('');
      if (e.heading) out.push(e.heading);
      const meta = [e.org, e.location, e.dates].filter(Boolean).join(' | ');
      if (meta) out.push(meta);
      e.bullets.forEach((b) => out.push(`- ${b}`));
    });
  }
  return out.join('\n') + '\n';
}

function printSheet(r) {
  const host = document.getElementById('resumePrint');
  if (!host) return;
  document.body.classList.add('printing-resume');
  // Print the same pages as the preview. Each page ends with a page break (see the print CSS).
  renderPages(host, resumeMarkup(r), { fit: false, minWidth: 0 });
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('printing-resume');
    host.innerHTML = '';
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    try { window.print(); } catch { cleanup(); toast('Could not open the print dialog.', 'error'); }
  }, 50);
  setTimeout(cleanup, 120000);
}

const fileBase = (r) => (r.name || r.fullName || 'resume').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'resume';
function downloadSheet(r) {
  const css = `${RESUME_CSS}
body{margin:0;padding:24px 0;background:#fff}
.resume-sheet{box-shadow:none;min-height:0}
@media print{@page{size:A4;margin:14mm}body{padding:0}.resume-sheet{width:auto;padding:0}}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(r.fullName || r.name || 'Resume')}</title><style>${css}</style></head><body>${resumeMarkup(r)}</body></html>`;
  download(`${fileBase(r)}.html`, html, 'text/html');
}
function downloadText(r) {
  download(`${fileBase(r)}.txt`, resumeText(r), 'text/plain;charset=utf-8');
}
function downloadWord(r) {
  download(`${fileBase(r)}.docx`, resumeDocx(resumeModel(r), tplId(r.template), accentOf(r.accent)));
}

/** Browsers add the page title, date and address to PDFs unless "Headers and footers" is turned off. */
async function printWithTips(r) {
  if (!prefs.get('resumePrintTipsOff', false)) {
    const res = await confirmBox({
      title: 'Download PDF',
      message: `Your browser saves the PDF from its print window, using the template you see on screen.<br>
        <b>1.</b> Set <b>Destination</b> (or <b>Printer</b>) to <b>Save as PDF</b>.<br>
        <b>2.</b> Open <b>More settings</b> and untick <b>Headers and footers</b>, so the date and page address are not printed on your resume.<br>
        <b>3.</b> Keep <b>Margins</b> on <b>Default</b> and tick <b>Background graphics</b> to keep the accent colours.<br>
        <span class="muted small">Safari: untick <b>Print headers and footers</b>. Firefox: set <b>Headers &amp; footers</b> to blank under <b>More settings</b>.</span>`,
      confirmText: 'Continue to save PDF',
      checkbox: { label: "Don't show this again", checked: false },
    });
    if (!res) return;
    if (res.checked) prefs.set('resumePrintTipsOff', true);
  }
  printSheet(r);
}

function card(r) {
  const apps = (r.appIds || []).map((id) => state.applications.find((a) => a.id === id)).filter(Boolean);
  return `<article class="card resume-card"><div class="resume-card-top"><span class="doc-ic">${icon('file', 22)}</span><div class="grow"><h3><button class="link-btn" data-action="editResume" data-id="${r.id}">${esc(r.name)}</button></h3><div class="muted small">${esc(r.fullName || 'No name yet')} · ${esc(templateName(r.template))} template</div></div></div>
    <p class="small muted">${esc(r.role || 'Target role not set')}</p>
    <div class="badges">${apps.length ? apps.map((a) => `<span class="chip">${esc(a.company)}</span>`).join('') : '<span class="muted small">Not linked to an application</span>'}</div>
    <div class="resume-card-foot muted small">Updated ${fmtDate(dateOf(r))}</div>
    <div class="row-actions"><button class="btn btn-sm btn-primary" data-action="previewResume" data-id="${r.id}">${icon('file', 15)} Preview</button>
      <button class="btn btn-sm" data-action="printResume" data-id="${r.id}" title="Opens the print window. Choose Save as PDF.">${icon('download', 15)} PDF</button>
      <button class="btn btn-sm" data-action="downloadResumeWord" data-id="${r.id}" title="Download a Word document (.docx)">${icon('download', 15)} Word</button>
      <button class="icon-btn" data-action="duplicateResume" data-id="${r.id}" aria-label="Duplicate ${esc(r.name)}" title="Duplicate">${icon('copy', 17)}</button>
      <button class="icon-btn danger" data-action="deleteResume" data-id="${r.id}" aria-label="Delete ${esc(r.name)}" title="Delete">${icon('trash', 17)}</button></div></article>`;
}

function templateCard(t) {
  return `<article class="card rt-card" data-template-card="${t.value}">
    <div class="rt-thumb-btn" data-action="previewTemplate" data-template="${t.value}" title="Preview full size">
      <div class="rt-thumb" aria-hidden="true" inert><div class="rt-thumb-inner">${resumeMarkup(SAMPLE, t.value)}</div></div>
      <span class="rt-zoom" aria-hidden="true">${icon('search', 15)} Preview</span></div>
    <div class="rt-body"><h3>${esc(t.label)}${t.columns ? ' <span class="chip">2 columns</span>' : ' <span class="chip chip-ok">ATS-friendly</span>'}</h3><p class="small muted">${esc(t.desc)}</p></div>
    <div class="rt-actions"><button class="btn btn-sm" data-action="previewTemplate" data-template="${t.value}" aria-label="Preview the ${esc(t.label)} template">${icon('search', 15)} Preview</button>
      <button class="btn btn-sm btn-primary" data-action="newResume" data-template="${t.value}" aria-label="Use the ${esc(t.label)} template">${icon('plus', 15)} Use template</button></div>
  </article>`;
}

/** Full-size preview of a template with sample content, with Previous / Next to compare templates. */
function previewTemplate(id) {
  const i = Math.max(0, TEMPLATES.findIndex((t) => t.value === id));
  const t = TEMPLATES[i];
  const prev = TEMPLATES[(i - 1 + TEMPLATES.length) % TEMPLATES.length];
  const next = TEMPLATES[(i + 1) % TEMPLATES.length];
  openModal({
    title: `${t.label} template`, size: 'lg',
    body: `<div class="rt-preview-info"><p>${esc(t.desc)}</p><p class="small muted">Template ${i + 1} of ${TEMPLATES.length}. Sample content: your own details replace it, and you can change template at any time.</p></div>
      <div class="resume-preview" data-template-preview="${t.value}">${resumeMarkup(SAMPLE, t.value)}</div>`,
    onMount: (dlg) => renderPages(dlg.querySelector('.resume-preview'), resumeMarkup(SAMPLE, t.value)),
    footer: `<button class="btn" data-action="previewTemplate" data-template="${prev.value}" aria-label="Previous template: ${esc(prev.label)}">${icon('left', 16)} ${esc(prev.label)}</button>
      <button class="btn" data-action="previewTemplate" data-template="${next.value}" aria-label="Next template: ${esc(next.label)}">${esc(next.label)} ${icon('right', 16)}</button>
      <span class="spacer"></span><button class="btn btn-primary" data-action="newResume" data-template="${t.value}">${icon('plus', 16)} Use ${esc(t.label)}</button>`,
  });
}

export function render() {
  const list = [...state.resumes].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const upload = `<button class="btn" data-action="pickResumeFile">${icon('upload', 18)} Upload resume</button><input id="resumeFile" class="sr-only" type="file" accept=".docx,.txt,.text,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" data-change="resumeFile" aria-label="Upload a Word or text resume">`;
  return `${pageHeader('Resume builder', 'Pick a template, or upload a resume you already have and edit it. Download Word or PDF when it is ready.', `<button class="btn btn-primary" data-action="newResume">${icon('plus', 18)} New resume</button>${upload}`)}
    ${list.length ? `<div class="card-grid resume-grid">${list.map(card).join('')}</div>` : emptyState({
      ic: 'file', title: 'Create your first resume', text: 'Choose a template below, or upload a Word (.docx) or text resume and we’ll fill in what we can read. Download it as Word or PDF. Your resume is stored only on this device.',
      actions: `<button class="btn btn-primary" data-action="newResume">${icon('plus', 18)} Create resume</button><button class="btn" data-action="pickResumeFile">${icon('upload', 18)} Upload resume</button>`,
    })}
    <section class="rt-gallery" aria-labelledby="rtGalleryTitle">
      <div class="rt-gallery-head"><h2 id="rtGalleryTitle">Resume templates</h2><p class="muted small">Click a template to see it full size. The ${ONE_COLUMN} one-column templates use standard section headings, real text and web-safe fonts, following common ATS (applicant tracking system) guidelines. Two Column suits resumes you send to people directly. You can switch template at any time without retyping anything.</p></div>
      <div class="rt-grid">${TEMPLATES.map(templateCard).join('')}</div>
    </section>`;
}
export const title = 'Resume builder';

function templatePicker(current) {
  return `<fieldset class="span2 rt-options"><legend>Template</legend><div class="rt-option-grid">${TEMPLATES.map((t) => `<label class="rt-option"><input type="radio" name="template" value="${t.value}" ${t.value === current ? 'checked' : ''}><span><b>${esc(t.label)}</b><small>${esc(t.desc)}</small></span></label>`).join('')}</div></fieldset>`;
}

const GAP_STOP = new Set('about after again also and are because been before being both can could does each from have having into just more most must need only other over same should some such than that their them then there these they this those through under very was were what when where which while with would your'.split(' '));

/** Words from a job description that do not appear anywhere on the resume. */
export function jobGaps(resumePlain, jobText) {
  const words = (s) => String(s || '').toLowerCase().match(/[a-z][a-z0-9+.#]{4,}/g) || [];
  const have = new Set(words(resumePlain));
  const missing = [];
  const seen = new Set();
  for (const word of words(jobText)) {
    if (GAP_STOP.has(word) || have.has(word) || seen.has(word)) continue;
    seen.add(word);
    missing.push(word);
    if (missing.length === 8) break;
  }
  return missing;
}

function draftResume(form, base) {
  const d = readForm(form);
  return {
    ...base,
    name: d.name || '', role: d.role || '', fullName: d.fullName || '', email: d.email || '', phone: d.phone || '', location: d.location || '',
    website: d.website || '', linkedin: d.linkedin || '', template: tplId(d.template), accent: accentOf(d.accent), summary: d.summary || '',
    skills: d.skills || '', certifications: d.certifications || '', languages: d.languages || '', awards: d.awards || '', references: d.references || '',
    customTitle: d.customTitle || '', customBody: d.customBody || '', appIds: d.appIds || [],
    experience: collectRows(form, 'experience'), projects: collectRows(form, 'projects'),
    volunteering: collectRows(form, 'volunteering'), education: collectRows(form, 'education'),
  };
}

// ---- Editor help: what each template does with the form, and where each part lands on the pages ----

// Templates whose design is black and white, so the accent colour is not used.
const NO_ACCENT = new Set(['minimal', 'plain', 'scholar', 'collegiate', 'engineer']);
// What a template does differently with the content, so the form does not look broken.
const TEMPLATE_NOTES = {
  twocolumn: 'Education, Skills, Certifications, Awards, Languages and References go in the left sidebar. Everything else is in the main column.',
  scholar: 'Prints as a CV: "Curriculum Vitae" above your name, and Education before Work Experience.',
  timeline: 'Dates print above each title, so give every entry a start date.',
  collegiate: 'Education comes first, and each entry leads with the employer or school, then the job title. Word and plain-text downloads keep the job title first.',
  engineer: 'Education comes first, then Work Experience, Projects and Skills. Keep it to one page.',
  hybrid: 'Skills print straight after your summary. List the six to eight that matter most for this job, and show them in action in your work history.',
  credentials: 'Your certifications print straight after the summary as "Licenses & Certifications". Put one per line, with the issuer, number or state, and expiry date.',
};
// Form fields that belong to one resume section, so the preview can show the part being edited.
const FIELD_SECTION = { summary: 'summary', skills: 'skills', certifications: 'certifications', languages: 'languages', awards: 'awards', references: 'references', customTitle: 'custom', customBody: 'custom' };
const HEAD_FIELDS = new Set(['fullName', 'role', 'email', 'phone', 'location', 'website', 'linkedin']);
// Fieldsets that move to the sidebar in Two Column.
const SIDEBAR_LEGENDS = new Set(['education', 'additional']);

function templateHelp(form, tpl) {
  const note = form.querySelector('#resumeTplNote');
  if (note) {
    const text = TEMPLATE_NOTES[tpl] || '';
    if (note.textContent !== text) note.textContent = text;
    note.hidden = !text;
  }
  const accent = form.querySelector('.accent-field');
  if (accent) {
    const unused = NO_ACCENT.has(tpl);
    accent.classList.toggle('is-unused', unused);
    accent.querySelector('.help').textContent = unused
      ? `${templateName(tpl)} prints in black, so the accent is not used. Your colour is kept for other templates.`
      : 'Used for headings and rules. Dark colours print and scan best.';
  }
  form.querySelectorAll('[data-legend]').forEach((legend) => {
    const tag = legend.querySelector('[data-side-tag]');
    if (tag) tag.hidden = !(tpl === 'twocolumn' && SIDEBAR_LEGENDS.has(legend.dataset.legend));
  });
}

const pageLabel = (set) => {
  const list = [...set].sort((a, b) => a - b);
  return list.length > 1 ? `Pages ${list[0]}–${list.at(-1)}` : `Page ${list[0]}`;
};

/** Tag each entry in the form with its page(s), and explain any entry split across two pages. */
function pageHelp(form, host, pages) {
  const sheets = [...host.querySelectorAll('.rs-page')];
  const where = new Map();
  const carried = new Map();
  sheets.forEach((sheet, i) => sheet.querySelectorAll('[data-entry]').forEach((el) => {
    const id = el.dataset.entry;
    if (!where.has(id)) where.set(id, new Set());
    where.get(id).add(i + 1);
    if (el.classList.contains('rs-entry-cont')) carried.set(id, (carried.get(id) || 0) + el.querySelectorAll('li').length);
  }));
  const notes = [];
  form.querySelectorAll('.rep-row[data-id]').forEach((row) => {
    const tag = row.querySelector('[data-rep-page]');
    const set = where.get(row.dataset.id);
    if (tag) {
      tag.hidden = !set || pages < 2;
      if (set) tag.textContent = pageLabel(set);
    }
    if (!set || set.size < 2) return;
    const title = row.querySelector('[data-f=title], [data-f=qualification]')?.value.trim() || REP_KINDS[row.dataset.rep] || 'An entry';
    const last = Math.max(...set);
    const moved = carried.get(row.dataset.id) || 0;
    notes.push(`"${title}" continues on page ${last}. ${moved === 1 ? 'One bullet carries over: remove or shorten one to keep it together.' : moved === 2 ? 'Two bullets carry over: remove or shorten two to keep it together.' : `${moved} bullets carry over.`}`);
  });
  const box = form.querySelector('#resumePageNotes');
  if (!box) return;
  const html = notes.map((n) => `<li>${esc(n)}</li>`).join('');
  if (box.innerHTML !== html) box.innerHTML = html;
  box.hidden = !notes.length;
}

/** The part of the preview that matches the field being edited. */
function liveTarget(host, el) {
  if (!el || !host) return null;
  const row = el.closest?.('.rep-row[data-id]');
  if (row) return host.querySelector(`[data-entry="${CSS.escape(row.dataset.id)}"]`);
  const name = el.name || '';
  if (HEAD_FIELDS.has(name)) return host.querySelector('.rs-head');
  const key = FIELD_SECTION[name];
  return key ? host.querySelector(`[data-sec="${key}"]`) : null;
}

/** Scroll the live preview so the part being edited is in view, and mark it. */
function followFocus(form, smooth) {
  const host = form.querySelector('#resumeLive');
  const frame = form.querySelector('.resume-live-frame');
  if (!host || !frame) return;
  host.querySelectorAll('.rs-focus').forEach((el) => el.classList.remove('rs-focus'));
  const target = liveTarget(host, form.__liveField);
  if (!target) return;
  target.classList.add('rs-focus');
  const box = frame.getBoundingClientRect();
  const r = target.getBoundingClientRect();
  if (r.top >= box.top + 8 && r.bottom <= box.bottom - 8) return;
  const top = frame.scrollTop + (r.top - box.top) - 24;
  const quiet = !smooth || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  frame.scrollTo({ top: Math.max(0, top), behavior: quiet ? 'auto' : 'smooth' });
}

function refreshEditorPreview(form, base) {
  const rec = draftResume(form, base);
  const host = form.querySelector('#resumeLive');
  if (!host) return rec;
  // The live frame is a scaled-down A4 width, so pages are laid out at full size and not zoomed.
  const paged = renderPages(host, resumeMarkup(rec), { fit: false, minWidth: 0 });
  const pages = paged || estimatePages(host.querySelector('.resume-sheet'));
  // The preview is scaled with a transform, so a spacer gives the frame its real scroll height.
  const sizer = form.querySelector('.resume-live-size');
  if (sizer) sizer.style.height = `${Math.ceil(host.getBoundingClientRect().height) + 20}px`;
  templateHelp(form, tplId(rec.template));
  pageHelp(form, host, paged || 1);
  followFocus(form, false);
  const fit = form.querySelector('#resumeFit');
  if (fit) {
    const two = tplId(rec.template) === 'twocolumn';
    fit.textContent = pages === 1 ? 'About 1 page' : `About ${pages} pages`;
    fit.className = pages > 2 ? 'chip chip-warn' : 'chip chip-ok';
    fit.title = two ? 'Two Column is best when you send the resume to a person. A one-column template is safer for online applications.' : 'Most employers prefer one or two pages.';
  }
  const checks = [];
  if (!rec.fullName) checks.push('Add your name');
  else if (!rec.email && !rec.phone) checks.push('Add an email or phone number');
  if (!rec.summary) checks.push('Add a short summary');
  if (!rec.experience.length) checks.push('Add at least one job');
  if (tplId(rec.template) === 'twocolumn') checks.push('Two Column: use a one-column template for online applications');
  const box = form.querySelector('#resumeChecks');
  if (box) box.innerHTML = checks.length ? checks.map((c) => `<li>${esc(c)}</li>`).join('') : '<li>Ready to save. Preview, then download PDF or Word.</li>';
  const linked = (rec.appIds || []).map((id) => state.applications.find((a) => a.id === id)).filter((a) => a?.description);
  const match = form.querySelector('#resumeMatch');
  if (match) {
    if (!linked.length) match.innerHTML = '<p class="small muted">Tick an application below to see words from its job description that are not on this resume yet.</p>';
    else {
      const gaps = jobGaps(resumeText(rec), linked.map((a) => a.description).join('\n'));
      match.innerHTML = gaps.length
        ? `<p class="small"><b>Not on this resume yet</b> from ${esc(linked[0].title)}: ${gaps.map((w) => `<span class="chip">${esc(w)}</span>`).join(' ')}</p><p class="small muted">Add a word only where it is true for you.</p>`
        : `<p class="small">The wording in ${esc(linked.map((a) => a.title).join(', '))} already appears on this resume, or the job description has no extra words to match.</p>`;
    }
  }
  return rec;
}

export function openResumeEditor(existing = null, template = 'modern') {
  const base = existing ? { ...emptyResume(), ...existing } : emptyResume(template);
  base.template = tplId(base.template);
  const isEdit = !!existing;
  const apps = [...state.applications].sort((a, b) => a.company.localeCompare(b.company));
  const resume = { ...base };
  formModal({
    title: isEdit ? 'Edit resume' : 'Create resume', size: 'xl', submitText: isEdit ? 'Save resume' : 'Create resume',
    body: `<div class="resume-work"><div class="resume-work-form"><p class="muted">What you type shows in the preview straight away. Nothing is saved until you click ${isEdit ? 'Save' : 'Create'}.</p>
      <div class="form-grid">
        ${field({ label: 'Resume name', name: 'name', value: base.name, required: true, placeholder: 'e.g. Mathematics Teacher resume', help: 'A name for this version, not printed on the resume.' })}
        ${field({ label: 'Target role', name: 'role', value: base.role, placeholder: 'e.g. Mathematics Teacher' })}
        ${field({ label: 'Full name', name: 'fullName', value: base.fullName, required: true, autocomplete: 'name' })}
        ${field({ label: 'Email', name: 'email', type: 'email', value: base.email })}
        ${field({ label: 'Phone', name: 'phone', type: 'tel', value: base.phone })}
        ${field({ label: 'Location', name: 'location', value: base.location, placeholder: 'City, Country' })}
        ${field({ label: 'Website', name: 'website', value: base.website, placeholder: 'https://…' })}
        ${field({ label: 'LinkedIn / portfolio', name: 'linkedin', value: base.linkedin, placeholder: 'https://…' })}
        ${templatePicker(base.template)}
        <p id="resumeTplNote" class="span2 small rt-note" aria-live="polite" hidden></p>
        <div class="field accent-field"><label for="f_accent">Resume accent</label><input id="f_accent" name="accent" type="color" value="${esc(accentOf(base.accent))}"><small class="help">Used for headings and rules. Dark colours print and scan best.</small><small class="err" id="e_accent"></small></div>
        ${field({ label: 'Professional summary', name: 'summary', type: 'textarea', rows: 4, value: base.summary, cls: 'span2', placeholder: 'Two or three sentences about your experience, strengths and the role you want.' })}
      </div>
      <fieldset class="form-section"><legend>Work experience</legend><div class="rep-list" data-rep-list="experience">${arr(base.experience).map(expRow).join('')}</div><button type="button" class="btn btn-sm" data-add-rep="experience">${icon('plus', 15)} Add experience</button></fieldset>
      <fieldset class="form-section"><legend>Projects (optional)</legend><div class="rep-list" data-rep-list="projects">${arr(base.projects).map(projRow).join('')}</div><button type="button" class="btn btn-sm" data-add-rep="projects">${icon('plus', 15)} Add project</button></fieldset>
      <fieldset class="form-section"><legend>Volunteer experience (optional)</legend><div class="rep-list" data-rep-list="volunteering">${arr(base.volunteering).map(volRow).join('')}</div><button type="button" class="btn btn-sm" data-add-rep="volunteering">${icon('plus', 15)} Add volunteer role</button></fieldset>
      <fieldset class="form-section"><legend data-legend="education">Education <span class="chip" data-side-tag hidden>Sidebar</span></legend><div class="rep-list" data-rep-list="education">${arr(base.education).map(eduRow).join('')}</div><button type="button" class="btn btn-sm" data-add-rep="education">${icon('plus', 15)} Add education</button></fieldset>
      <fieldset class="form-section"><legend data-legend="additional">Additional information <span class="chip" data-side-tag hidden>Sidebar</span></legend>
        ${field({ label: 'Skills', name: 'skills', type: 'textarea', rows: 2, value: base.skills, placeholder: 'Differentiated instruction, Classroom management, Formative assessment', help: 'Separate skills with commas or new lines. Use the same wording as the job advert where it is true for you.' })}
        ${field({ label: 'Certifications', name: 'certifications', type: 'textarea', rows: 2, value: base.certifications, placeholder: 'QTS, 2023\nSafeguarding Level 2, 2025', help: 'One per line.' })}
        ${field({ label: 'Languages', name: 'languages', type: 'textarea', rows: 2, value: base.languages, placeholder: 'English, Spanish' })}
        ${field({ label: 'Awards (optional)', name: 'awards', type: 'textarea', rows: 2, value: base.awards, placeholder: 'Teacher of the Year nominee, 2024', help: 'One per line.' })}
        ${field({ label: 'References (optional)', name: 'references', type: 'textarea', rows: 2, value: base.references, placeholder: 'Available on request', help: 'Leave empty to leave the section out. Only include contact details with the person\'s permission.' })}
        ${field({ label: 'Extra section title (optional)', name: 'customTitle', value: base.customTitle, placeholder: 'e.g. Publications', help: 'Use this for a heading the standard sections do not cover.' })}
        ${field({ label: 'Extra section text', name: 'customBody', type: 'textarea', rows: 3, value: base.customBody, placeholder: 'One point per line.' })}
      </fieldset>
      ${apps.length ? `<fieldset class="form-section"><legend>Link to applications</legend><div class="check-list">${apps.map((a) => `<label class="check"><input type="checkbox" name="appIds[]" value="${a.id}" ${(base.appIds || []).includes(a.id) ? 'checked' : ''}> ${esc(a.title)} — ${esc(a.company)}</label>`).join('')}</div></fieldset>` : ''}</div>
      <aside class="resume-live" aria-label="Live resume preview"><div class="resume-live-top"><b>Live preview</b><span id="resumeFit" class="chip">About 1 page</span></div>
        <div class="resume-live-frame" tabindex="0" aria-label="Resume pages, scrollable"><div class="resume-live-size"></div><div id="resumeLive"></div></div>
        <ul id="resumePageNotes" class="resume-checks resume-page-notes" aria-live="polite" hidden></ul>
        <ul id="resumeChecks" class="resume-checks"></ul>
        <div id="resumeMatch"></div></aside></div>`,
    onMount: (dlg, form) => {
      const refresh = () => refreshEditorPreview(form, resume);
      form.addEventListener('input', refresh);
      form.addEventListener('change', refresh);
      // The live preview follows the field being edited.
      form.addEventListener('focusin', (e) => {
        if (e.target.closest('.resume-live')) return;
        form.__liveField = e.target;
        followFocus(form, true);
      });
      form.addEventListener('click', (e) => {
        const add = e.target.closest('[data-add-rep]');
        if (add) {
          const kind = add.dataset.addRep;
          const list = form.querySelector(`[data-rep-list="${kind}"]`);
          list.insertAdjacentHTML('beforeend', (ROW_BUILDERS[kind] || expRow)());
          list.lastElementChild.querySelector('input')?.focus();
          refresh();
        }
        const move = e.target.closest('[data-move-rep]');
        if (move) {
          const row = move.closest('.rep-row');
          const up = move.dataset.moveRep === '-1';
          const sibling = up ? row.previousElementSibling : row.nextElementSibling;
          if (sibling) {
            if (up) sibling.before(row); else sibling.after(row);
            move.focus();
            const kind = REP_KINDS[row.dataset.rep] || 'Entry';
            const list = [...row.parentElement.children];
            toast(`${kind} moved to position ${list.indexOf(row) + 1} of ${list.length}.`, 'info');
            refresh();
          }
        }
        const del = e.target.closest('[data-remove-rep]');
        if (del) { del.closest('.rep-row').remove(); refresh(); }
      });
      refresh();
    },
    onSubmit: async (d) => {
      const errors = {};
      if (!d.name) errors.name = 'Resume name is required.';
      if (!d.fullName) errors.fullName = 'Full name is required.';
      if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errors.email = 'Enter a valid email address.';
      if (d.website && !safeUrl(d.website)) errors.website = 'Enter a valid web address.';
      if (d.linkedin && !safeUrl(d.linkedin)) errors.linkedin = 'Enter a valid web address.';
      if (Object.keys(errors).length) return errors;
      const rec = {
        ...resume,
        name: d.name, role: d.role, fullName: d.fullName, email: d.email, phone: d.phone, location: d.location,
        website: d.website, linkedin: d.linkedin, template: tplId(d.template), accent: accentOf(d.accent), summary: d.summary,
        skills: d.skills, certifications: d.certifications, languages: d.languages, awards: d.awards || '', references: d.references || '',
        customTitle: (d.customTitle || '').trim().slice(0, 40), customBody: d.customBody || '',
        appIds: d.appIds || [],
        experience: collectRows(document.getElementById('modal'), 'experience'),
        projects: collectRows(document.getElementById('modal'), 'projects'),
        volunteering: collectRows(document.getElementById('modal'), 'volunteering'),
        education: collectRows(document.getElementById('modal'), 'education'),
      };
      const saved = await save('resumes', rec, { silent: true });
      rerender();
      toast(isEdit ? 'Resume saved.' : 'Resume created.');
      if (!isEdit) go(`#/resumes/${saved.id}`);
    },
  });
}

function previewResume(r) {
  const tpl = tplId(r.template);
  openModal({
    title: r.name, size: 'lg',
    body: `<div class="rt-switch"><label for="previewTpl">Template</label><select id="previewTpl" data-change="switchResumeTemplate" data-id="${r.id}">${opts(TEMPLATES, tpl)}</select><span class="muted small">Changing the template keeps all your content and saves straight away.</span></div>
      <div class="resume-preview">${resumeMarkup(r)}</div>`,
    onMount: (dlg) => renderPages(dlg.querySelector('.resume-preview'), resumeMarkup(r)),
    footer: `<button class="btn" data-action="editResume" data-id="${r.id}">${icon('edit', 16)} Edit</button><span class="spacer"></span><button class="btn" data-action="downloadResumeText" data-id="${r.id}" title="Plain text for pasting into online application forms">${icon('download', 16)} Plain text</button><button class="btn" data-action="downloadResume" data-id="${r.id}" title="HTML copy of this resume">${icon('download', 16)} HTML</button><button class="btn" data-action="downloadResumeWord" data-id="${r.id}" title="Download a Word document (.docx)">${icon('download', 16)} Download Word</button><button class="btn btn-primary" data-action="printResume" data-id="${r.id}" title="Save this designed resume as a PDF">${icon('download', 16)} Download PDF</button>`,
  });
}

actions.newResume = (el) => openResumeEditor(null, el?.dataset?.template);
actions.pickResumeFile = () => document.getElementById('resumeFile')?.click();
changes.resumeFile = async (el) => {
  const file = el.files?.[0];
  el.value = '';
  if (!file) return;
  try {
    const imported = await readResumeFile(file);
    const jobs = (imported.experience || []).length;
    const edu = (imported.education || []).length;
    if ($('#modal')?.open) closeModal();
    setTimeout(() => openResumeEditor({ ...imported, id: '', template: 'modern' }), 0);
    toast(`Resume read. Check it before saving${jobs || edu ? ` (${jobs} job${jobs === 1 ? '' : 's'}, ${edu} education entr${edu === 1 ? 'y' : 'ies'})` : ''}.`, 'info');
  } catch (e) {
    toast(e.message || 'Could not read that resume.', 'error');
  }
};
actions.previewTemplate = (el) => previewTemplate(el.dataset.template);
actions.editResume = (el) => {
  const r = getResume(el.dataset.id);
  if (!r) return;
  if ($('#modal').open) { closeModal(); setTimeout(() => openResumeEditor(r), 0); }
  else openResumeEditor(r);
};
actions.previewResume = (el) => { const r = getResume(el.dataset.id); if (r) previewResume(r); };
actions.printResume = (el) => { const r = getResume(el.dataset.id); if (r) return printWithTips(r); };
actions.downloadResume = (el) => { const r = getResume(el.dataset.id); if (r) { downloadSheet(r); toast('Resume downloaded as HTML.'); } };
actions.downloadResumeWord = (el) => { const r = getResume(el.dataset.id); if (r) { downloadWord(r); toast('Resume downloaded as a Word document.'); } };
actions.downloadResumeText = (el) => { const r = getResume(el.dataset.id); if (r) { downloadText(r); toast('Resume downloaded as plain text.'); } };
changes.switchResumeTemplate = async (el) => {
  const r = getResume(el.dataset.id);
  if (!r) return;
  const template = tplId(el.value);
  if (template === r.template) return;
  const saved = await save('resumes', { ...r, template }, { silent: true });
  const host = document.querySelector('#modal .resume-preview');
  if (host) renderPages(host, resumeMarkup(saved || { ...r, template }));
  rerender();
  toast(`Template changed to ${templateName(template)}.`);
};
actions.duplicateResume = async (el) => {
  const r = getResume(el.dataset.id);
  if (!r) return;
  const fresh = (list) => arr(list).map((x) => ({ ...x, id: newId() }));
  const copy = { ...r, id: '', name: `${r.name} (copy)`, experience: fresh(r.experience), projects: fresh(r.projects), volunteering: fresh(r.volunteering), education: fresh(r.education) };
  await save('resumes', copy);
  toast('Resume duplicated.');
};
actions.deleteResume = async (el) => {
  const r = getResume(el.dataset.id);
  if (!r) return;
  if (!(await confirmBox({ title: 'Delete resume?', danger: true, confirmText: 'Delete', message: `Delete <b>${esc(r.name)}</b>? This cannot be undone. Your applications are not affected.` }))) return;
  await remove('resumes', r.id);
  toast('Resume deleted.');
};
