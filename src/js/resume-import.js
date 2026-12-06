// Read a Word (.docx) or plain-text resume into the builder's fields.
// This is a best-effort read: headings we recognise become sections, and everything
// else is kept as text the user can correct. PDF files are not parsed.

const SECTIONS = [
  ['summary', /^(professional summary|summary|profile|objective|about me)$/i],
  ['experience', /^(work experience|professional experience|experience|employment|employment history|work history)$/i],
  ['projects', /^(projects|selected projects|personal projects)$/i],
  ['volunteering', /^(volunteer experience|volunteering|volunteer work|community involvement)$/i],
  ['education', /^(education|academic background|qualifications)$/i],
  ['skills', /^(skills|technical skills|core skills|key skills|areas of expertise)$/i],
  ['certifications', /^(certifications|certificates|licences|licenses|professional development)$/i],
  ['awards', /^(awards|honours|honors|achievements)$/i],
  ['languages', /^(languages)$/i],
  ['references', /^(references|referees)$/i],
];

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
const hasYear = (s) => /\b(19|20)\d{2}\b|\bpresent\b/i.test(s);
const isBullet = (s) => /^[-•*–·]\s+/.test(s);
const cleanBullet = (s) => s.replace(/^[-•*–·]\s+/, '').trim();

function sectionOf(text, style) {
  const t = text.trim();
  if (/^heading\s*1$/i.test(style) || style === 'Heading1') {
    const known = SECTIONS.find(([, re]) => re.test(t));
    return known ? known[0] : 'unknown';
  }
  const known = SECTIONS.find(([, re]) => re.test(t));
  return known && (t === t.toUpperCase() || t.length < 40) ? known[0] : '';
}

function takeContact(line, out) {
  const parts = line.split(/\s*(?:\||•|·)\s*/).map((p) => p.trim()).filter(Boolean);
  let used = 0;
  for (const p of parts) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p)) { out.email = out.email || p; used++; }
    else if (/linkedin\.com/i.test(p) || /^https?:\/\//i.test(p)) {
      const url = /^https?:\/\//i.test(p) ? p : `https://${p}`;
      if (/linkedin\.com/i.test(url)) out.linkedin = out.linkedin || url;
      else out.website = out.website || url;
      used++;
    } else if (/(?:\+?\d[\d().\-\s]{6,}\d)/.test(p) && !/[a-z]{4,}/i.test(p)) { out.phone = out.phone || p; used++; }
    else if (!out.location && !hasYear(p)) { out.location = p; used++; }
  }
  return used > 0 && used === parts.length;
}

function splitMeta(line) {
  const parts = line.split(/\s*\|\s*/).map((p) => p.trim()).filter(Boolean);
  const dates = parts.find(hasYear) || '';
  const rest = parts.filter((p) => p !== dates);
  let start = '';
  let end = '';
  let current = false;
  if (dates) {
    const bits = dates.split(/\s*[–—-]\s*/);
    start = bits[0] || '';
    end = bits[1] || '';
    if (/^present$/i.test(end)) { current = true; end = ''; }
  }
  return { company: rest[0] || '', location: rest[1] || '', start, end, current };
}

function blankEntry(kind) {
  const id = newId();
  if (kind === 'education') return { id, qualification: '', school: '', location: '', start: '', end: '', details: '' };
  return { id, title: '', company: '', location: '', start: '', end: '', current: false, details: '' };
}

/** Turn labelled paragraphs into resume fields. `blocks` are { text, style, list }. */
export function blocksToResume(blocks, fallbackName = 'Imported resume') {
  const out = {
    name: fallbackName, fullName: '', role: '', email: '', phone: '', location: '', website: '', linkedin: '', summary: '',
    experience: [], projects: [], volunteering: [], education: [], skills: '', certifications: '', languages: '', awards: '', references: '',
  };
  let section = 'header';
  let entry = null;
  const listFor = (kind) => (kind === 'education' ? out.education : out[kind]);
  const entryKind = () => (['experience', 'projects', 'volunteering', 'education'].includes(section) ? section : '');

  const finish = () => {
    if (!entry) return;
    const kind = entry._kind;
    delete entry._kind;
    const heading = kind === 'education' ? entry.qualification : entry.title;
    if (heading || entry.details || entry.company || entry.school) listFor(kind).push(entry);
    entry = null;
  };

  for (const block of blocks) {
    const text = String(block.text || '').replace(/\s+\n/g, '\n').trim();
    if (!text) continue;
    const style = block.style || '';
    const nextSection = sectionOf(text, style);
    if (nextSection) { finish(); section = nextSection; continue; }

    if (section === 'header') {
      if (/^title$/i.test(style)) { out.fullName = text; continue; }
      if (/^subtitle$/i.test(style)) { out.role = text; continue; }
      if (/contact/i.test(style) || /@|\||https?:|linkedin/i.test(text)) {
        if (takeContact(text, out)) continue;
      }
      if (!out.fullName && text.length < 80) { out.fullName = text; continue; }
      if (!out.role && text.length < 80) { out.role = text; continue; }
      continue;
    }

    if (section === 'summary' || section === 'references') {
      out[section] = out[section] ? `${out[section]}\n${text}` : text;
      continue;
    }
    if (section === 'skills' || section === 'languages') {
      const bits = block.list ? [cleanBullet(text)] : text.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
      const prev = out[section] ? out[section].split(/,\s*/) : [];
      out[section] = [...prev, ...bits].filter(Boolean).join(', ');
      continue;
    }
    if (section === 'certifications' || section === 'awards') {
      const line = block.list ? cleanBullet(text) : text;
      out[section] = out[section] ? `${out[section]}\n${line}` : line;
      continue;
    }
    if (section === 'unknown') continue;

    const kind = entryKind();
    if (!kind) continue;
    const bullet = block.list || isBullet(text);
    if (bullet) {
      if (!entry) { entry = blankEntry(kind); entry._kind = kind; }
      const line = cleanBullet(text);
      entry.details = entry.details ? `${entry.details}\n${line}` : line;
      continue;
    }
    const headingStyle = /^heading\s*2$/i.test(style) || style === 'Heading2';
    const metaStyle = /entry/i.test(style);
    if (!entry || headingStyle || (entry.details && !metaStyle)) {
      finish();
      entry = blankEntry(kind);
      entry._kind = kind;
      if (kind === 'education') entry.qualification = text;
      else entry.title = text;
      continue;
    }
    if (!entry.company && !entry.school && (metaStyle || text.includes('|') || hasYear(text))) {
      const meta = splitMeta(text);
      if (kind === 'education') { entry.school = meta.company; entry.location = meta.location; }
      else { entry.company = meta.company; entry.location = meta.location; entry.current = meta.current; }
      entry.start = meta.start;
      entry.end = meta.end;
      continue;
    }
    entry.details = entry.details ? `${entry.details}\n${text}` : text;
  }
  finish();
  if (!out.fullName) out.fullName = fallbackName.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
  return out;
}

function paragraphsFromDocument(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('This Word file has no readable document.');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  return [...doc.getElementsByTagNameNS(W, 'p')].map((p) => {
    const styleEl = p.getElementsByTagNameNS(W, 'pStyle')[0];
    const style = styleEl?.getAttributeNS(W, 'val') || styleEl?.getAttribute('w:val') || '';
    const list = p.getElementsByTagNameNS(W, 'numPr').length > 0 || /list/i.test(style);
    const text = [...p.childNodes].flatMap((node) => {
      if (node.localName === 'r') {
        return [...node.childNodes].map((child) => (child.localName === 'br' || child.localName === 'cr' ? '\n' : child.localName === 'tab' ? ' ' : child.localName === 't' ? child.textContent : ''));
      }
      return [];
    }).join('');
    return { text, style, list };
  }).filter((b) => b.text.trim());
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot read compressed Word files.');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function zipText(buffer, wanted) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = {};
  for (let i = 0; i + 30 < bytes.length && found[wanted] == null;) {
    if (view.getUint32(i, true) !== 0x04034b50) { i += 1; continue; }
    const flags = view.getUint16(i + 6, true);
    const method = view.getUint16(i + 8, true);
    let size = view.getUint32(i + 18, true);
    const nameLen = view.getUint16(i + 26, true);
    const extraLen = view.getUint16(i + 28, true);
    const name = new TextDecoder().decode(bytes.slice(i + 30, i + 30 + nameLen));
    let start = i + 30 + nameLen + extraLen;
    if (flags & 0x8 && size === 0) {
      const marker = [0x50, 0x4b, 0x07, 0x08];
      let end = start;
      while (end + 4 < bytes.length && !(bytes[end] === marker[0] && bytes[end + 1] === marker[1] && bytes[end + 2] === marker[2] && bytes[end + 3] === marker[3])) end++;
      size = end - start;
    }
    if (name === wanted) {
      const raw = bytes.slice(start, start + size);
      const data = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
      if (!data) throw new Error('This Word file uses a compression this app cannot read.');
      found[wanted] = new TextDecoder().decode(data);
      return found[wanted];
    }
    i = start + size + ((flags & 0x8) ? 16 : 0);
  }
  throw new Error('This file does not look like a Word document.');
}

export async function parseDocx(buffer, fallbackName) {
  const xml = await zipText(buffer, 'word/document.xml');
  return blocksToResume(paragraphsFromDocument(xml), fallbackName);
}

export function parsePlain(text, fallbackName) {
  const blocks = String(text || '').split(/\r?\n/).map((line) => ({ text: line, style: '', list: isBullet(line.trim()) }));
  return blocksToResume(blocks, fallbackName);
}

export async function readResumeFile(file) {
  const name = file.name || 'Imported resume';
  const lower = name.toLowerCase();
  if (file.size > 5 * 1024 * 1024) throw new Error('That file is larger than 5 MB.');
  if (lower.endsWith('.pdf')) throw new Error('PDF resumes can’t be read reliably. Open the PDF in Word or Google Docs, choose Save as Word (.docx) or Plain text (.txt), then upload that file.');
  if (lower.endsWith('.docx')) return parseDocx(await file.arrayBuffer(), name.replace(/\.docx$/i, ''));
  if (/\.(txt|text|md)$/.test(lower) || file.type.startsWith('text/')) return parsePlain(await file.text(), name.replace(/\.[a-z0-9]+$/i, ''));
  throw new Error('Upload a Word (.docx) or plain text (.txt) resume.');
}
