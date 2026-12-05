#!/usr/bin/env node
/**
 * Builds the single-file edition of JobTrack Pro.
 *
 *   npm run build            -> JobTrack-Pro.html (the file you give to users)
 *   npm run build:test       -> dist/JobTrack-Pro.test.html (exposes internals for the browser tests)
 *   npm run release          -> JobTrack-Pro.html plus dist/jobtrack-pro-single-file-v<version>.zip,
 *                               refusing to build until the seller details in src/js/site-config.js are complete
 *
 * Everything (JavaScript, CSS, icon) is inlined, so the result opens straight from disk
 * with a double-click: no server, no install and no network. A Content Security Policy
 * allows only the exact inline scripts below (by SHA-256 hash) and blocks every connection.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (...p) => path.join(root, 'src', ...p);
const read = (p) => fs.readFileSync(p, 'utf8');
const test = process.argv.includes('--test');
const release = process.argv.includes('--release');
if (test && release) { console.error('Use --test or --release, not both.'); process.exit(1); }
const out = test ? path.join(root, 'dist', 'JobTrack-Pro.test.html') : path.join(root, 'JobTrack-Pro.html');

const fail = (msg) => { console.error(`Build failed: ${msg}`); process.exit(1); };

// ---- Seller settings check --------------------------------------------------------
const sandbox = { window: {} };
vm.runInNewContext(read(src('js', 'site-config.js')), sandbox, { filename: 'src/js/site-config.js' });
const cfg = sandbox.window.JOBTRACK_SITE || {};
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
const isISODate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const problems = [];
if (!String(cfg.sellerName || '').trim()) problems.push('sellerName is required.');
if (!isEmail(cfg.supportEmail)) problems.push('supportEmail must be a valid monitored email address.');
if (!String(cfg.sellerCountry || '').trim()) problems.push('sellerCountry is required.');
if (!Number.isInteger(Number(cfg.refundDays)) || Number(cfg.refundDays) < 0) problems.push('refundDays must be a whole number of 0 or more.');
if (!isISODate(cfg.legalUpdated)) problems.push('legalUpdated must be a valid YYYY-MM-DD date.');
if (release && problems.length) {
  console.error('Release not created. Fix src/js/site-config.js:');
  problems.forEach((p) => console.error(`  - ${p}`));
  process.exit(1);
}

// Inline <script> content must never close the element early or open an HTML comment.
// "<\/" and "<\!" mean the same as "</" and "<!" inside JavaScript strings, templates and regexes.
function scriptSafe(js) {
  return js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
}

const target = ['chrome100', 'edge100', 'firefox100', 'safari15'];
const bundle = await esbuild.build({
  entryPoints: [test ? path.join(root, 'tools', 'test-entry.js') : src('js', 'app.js')],
  bundle: true,
  format: 'iife',
  write: false,
  minify: !test,
  target,
  charset: 'utf8',
  legalComments: 'none',
  loader: { '.svg': 'base64' },
  logLevel: 'warning',
});
const app = scriptSafe(bundle.outputFiles[0].text.trim());

const min = async (code, loader) => (await esbuild.transform(code, { loader, minify: true, target, charset: 'utf8' })).code.trim();
const themeInit = scriptSafe(await min(read(src('js', 'theme-init.js')), 'js'));
// Seller settings stay readable so they are easy to check in the built file.
const siteConfig = scriptSafe(read(src('js', 'site-config.js')).trim());
const css = await min(read(src('css', 'styles.css')), 'css');
if (/<\/style/i.test(css)) fail('CSS contains "</style".');

const icon = `data:image/svg+xml;base64,${Buffer.from(read(src('icons', 'icon.svg'))).toString('base64')}`;
const version = (read(src('js', 'constants.js')).match(/APP_VERSION\s*=\s*['"]([^'"]+)/) || [])[1] || 'dev';

const hash = (s) => `'sha256-${crypto.createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const csp = [
  "default-src 'none'",
  `script-src ${[themeInit, siteConfig, app].map(hash).join(' ')}`,
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'media-src data: blob:',
  'frame-src blob:',
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const parts = { CSP: csp, ICON: icon, THEME_INIT: themeInit, SITE_CONFIG: siteConfig, CSS: css, APP: app, VERSION: version };
let html = read(src('template.html'));
for (const [k, v] of Object.entries(parts)) {
  const token = `{{${k}}}`;
  if (!html.includes(token)) fail(`template is missing ${token}`);
  html = html.split(token).join(v); // split/join: no special "$" handling in the inlined code
}
if (/\{\{[A-Z_]+\}\}/.test(html)) fail('unfilled placeholder in template.');

// Nothing may load from outside the file.
const markup = html.replace(/<script>[\s\S]*?<\/script>/g, '<script></script>').replace(/<style>[\s\S]*?<\/style>/g, '');
const external = markup.match(/<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)=["'](?!data:|#)[^"']+/gi);
if (external) fail(`external resource reference: ${external[0]}`);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log(`${path.relative(root, out)} written: v${version}, ${kb(Buffer.byteLength(html))}`);

if (release) {
  const files = [['JobTrack-Pro.html', html], ['START_HERE.md', read(path.join(root, 'START_HERE.md'))], ['LICENSE.md', read(path.join(root, 'LICENSE.md'))]];
  const zipPath = path.join(root, 'dist', `jobtrack-pro-single-file-v${version}.zip`);
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  fs.writeFileSync(zipPath, makeZip(files.map(([n, d]) => [`JobTrack-Pro/${n}`, Buffer.from(d, 'utf8')])));
  console.log(`${path.relative(root, zipPath)} written: ${kb(fs.statSync(zipPath).size)} (${files.map((f) => f[0]).join(', ')})`);
} else if (!test && problems.length) {
  console.log('Seller details not complete yet (fine for testing; required for npm run release):');
  problems.forEach((p) => console.log(`  - ${p}`));
}

/** Minimal standard ZIP writer (deflate), readable by Windows Explorer, macOS Archive Utility and stores. */
function makeZip(entries) {
  const table = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [file, data] of entries) {
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const name = Buffer.from(file, 'utf8');
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(8, 8);
    head.writeUInt16LE(time, 10); head.writeUInt16LE(date, 12); head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(comp.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(name.length, 26);
    locals.push(head, name, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(time, 12); cen.writeUInt16LE(date, 14); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(offset, 42);
    centrals.push(cen, name);
    offset += head.length + name.length + comp.length;
  }
  const size = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}
