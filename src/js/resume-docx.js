// Word (.docx) export for the Resume Builder, written without any library so it works offline.
// The document follows the same ATS rules as the on-screen templates: one column, real text,
// built-in Word heading styles, real bulleted lists, no tables, text boxes, images or headers/footers.

const FONTS = {
  // [font, size in half-points, centred header, heading look]
  modern: ['Arial', 21, false, 'rule'],
  classic: ['Georgia', 21, true, 'rule-centre'],
  professional: ['Calibri', 22, false, 'shade'],
  executive: ['Garamond', 23, true, 'rule'],
  minimal: ['Arial', 20, false, 'plain'],
  compact: ['Arial', 18, false, 'rule'],
  heritage: ['Palatino Linotype', 21, true, 'rule'],
  boardroom: ['Arial', 21, false, 'rule'],
  timeline: ['Arial', 21, false, 'plain'],
  technical: ['Consolas', 19, false, 'rule'],
  clean: ['Arial', 21, false, 'shade'],
  plain: ['Arial', 21, false, 'plain'],
  scholar: ['Garamond', 24, true, 'rule-centre'],
  formal: ['Baskerville Old Face', 21, true, 'rule-centre'],
  refined: ['Arial', 21, false, 'rule'],
  collegiate: ['Times New Roman', 22, true, 'rule'],
  engineer: ['Cambria', 21, true, 'rule'],
  hybrid: ['Arial', 21, false, 'plain'],
  credentials: ['Calibri', 22, false, 'rule'],
  // Word files from Two Column are one column on purpose: easier to edit and safer for ATS software.
  twocolumn: ['Arial', 21, false, 'rule'],
};

// Remove characters that are not allowed in XML, then escape markup characters.
const clean = (s) => String(s ?? '').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');
const x = (s) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.slice(1).toUpperCase() : '2A3170');

/** A run of text. Line breaks inside the text become Word line breaks. */
function run(text, { bold = false } = {}) {
  const parts = clean(text).split(/\r?\n/);
  const props = bold ? '<w:rPr><w:b/></w:rPr>' : '';
  return `<w:r>${props}${parts.map((p, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(p)}</w:t>`).join('')}</w:r>`;
}
const para = (style, runs) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${runs}</w:p>`;

function documentXml(model) {
  const body = [];
  body.push(para('Title', run(model.name)));
  if (model.role) body.push(para('Subtitle', run(model.role)));
  if (model.contact.length) body.push(para('Contact', run(model.contact.join(' | '))));
  for (const s of model.sections) {
    body.push(para('Heading1', run(s.title)));
    if (s.text) body.push(para('BodyText', run(s.text)));
    for (const item of s.list || []) body.push(para('ListBullet', run(item)));
    for (const e of s.entries || []) {
      if (e.heading) body.push(para('Heading2', run(e.heading)));
      const meta = [];
      if (e.org) meta.push(run(e.org, { bold: true }));
      const rest = [e.location, e.dates].filter(Boolean).join(' | ');
      if (rest) meta.push(run(`${e.org ? ' | ' : ''}${rest}`));
      if (meta.length) body.push(para('EntryMeta', meta.join('')));
      if (e.bullets.length === 1 && !e.alwaysBullets) body.push(para('BodyText', run(e.bullets[0])));
      else for (const b of e.bullets) body.push(para('ListBullet', run(b)));
    }
  }
  // A4 page, about 18 mm margins. No headers or footers.
  const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}${sect}</w:body></w:document>`;
}

function stylesXml(template, accentHex) {
  const [font, size, centred, look] = FONTS[template] || FONTS.modern;
  const mono = ['minimal', 'plain', 'scholar', 'collegiate', 'engineer'].includes(template);
  const accent = mono ? '111111' : accentHex;
  const centre = centred ? '<w:jc w:val="center"/>' : '';
  const h1Border = look === 'rule' || look === 'rule-centre' ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="${look === 'rule' ? 'C9CCD6' : accent}"/></w:pBdr>` : '';
  const h1Shade = look === 'shade' ? `<w:pBdr><w:left w:val="single" w:sz="24" w:space="4" w:color="${accent}"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F1F3F8"/>` : '';
  const h1Jc = look === 'rule-centre' ? '<w:jc w:val="center"/>' : '';
  const h1Caps = look === 'shade' ? '' : '<w:caps/>';
  const capsName = ['executive', 'heritage', 'formal'].includes(template);
  const titleCaps = capsName ? '<w:caps/>' : '';
  const titleSpacing = capsName ? '<w:spacing w:val="40"/>' : '';
  // The newer templates print the name in black and keep the accent for rules and headings.
  const blackName = ['minimal', 'classic', 'heritage', 'boardroom', 'timeline', 'technical', 'clean', 'plain', 'scholar', 'formal', 'refined', 'collegiate', 'engineer', 'hybrid', 'credentials'];
  const titleColour = blackName.includes(template) ? '111111' : accent;
  const compact = template === 'compact';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/><w:color w:val="1F2430"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="${compact ? 40 : 60}" w:line="${compact ? 252 : 264}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/>${centre}</w:pPr><w:rPr><w:b/>${titleCaps}<w:color w:val="${titleColour}"/>${titleSpacing}<w:sz w:val="${compact ? 40 : 52}"/><w:szCs w:val="${compact ? 40 : 52}"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/>${centre}</w:pPr><w:rPr><w:b/><w:color w:val="374151"/><w:sz w:val="${size + 6}"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Contact"><w:name w:val="Contact"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="${compact ? 120 : 200}"/>${centre}</w:pPr><w:rPr><w:color w:val="374151"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/>${h1Border}${h1Shade}<w:spacing w:before="${compact ? 160 : 240}" w:after="${compact ? 60 : 100}"/>${h1Jc}<w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/>${h1Caps}<w:color w:val="${look === 'shade' ? '111827' : accent}"/><w:sz w:val="${size + (look === 'shade' ? 6 : 2)}"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${compact ? 80 : 140}" w:after="0"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size + 2}"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="EntryMeta"><w:name w:val="Entry details"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="40"/></w:pPr><w:rPr><w:color w:val="374151"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="BodyText"><w:name w:val="Body Text"/><w:basedOn w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="20"/><w:ind w:left="360" w:hanging="360"/></w:pPr></w:style>
</w:styles>`;
}

const NUMBERING = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`;
const core = (title) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>${x(title)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`;

// ---- Minimal ZIP writer (stored entries; .docx files are ZIP packages) -------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(files) {
  const enc = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = enc.encode(text);
    const nameBytes = enc.encode(name);
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true);
    head.setUint16(10, time, true); head.setUint16(12, date, true); head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(head.buffer), nameBytes, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true);
    cen.setUint16(12, time, true); cen.setUint16(14, date, true); cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true); cen.setUint16(28, nameBytes.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/** Build a .docx Blob from the resume model produced by resumes.js. */
export function resumeDocx(model, template, accent) {
  return zip([
    ['[Content_Types].xml', CONTENT_TYPES],
    ['_rels/.rels', ROOT_RELS],
    ['docProps/core.xml', core(model.name)],
    ['word/_rels/document.xml.rels', DOC_RELS],
    ['word/document.xml', documentXml(model)],
    ['word/styles.xml', stylesXml(template, hex(accent))],
    ['word/numbering.xml', NUMBERING],
  ]);
}
