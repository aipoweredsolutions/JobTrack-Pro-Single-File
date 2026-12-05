#!/usr/bin/env node
/**
 * Runs the browser fixtures in tools/tests against the single file, opened from disk (file://).
 *
 * One-time setup:
 *   npm install
 *   npx playwright install chromium
 *
 * Run every check (builds dist/JobTrack-Pro.test.html first):
 *   npm run test:e2e
 *
 * Run a named fixture (the setup fixture is added automatically):
 *   npm run test:e2e -- 05-legal-backup
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.__JOBTRACK_ROOT__ = root;
const testFile = path.join(root, 'dist', 'JobTrack-Pro.test.html');
if (!fs.existsSync(testFile)) { console.error('Missing dist/JobTrack-Pro.test.html. Run: npm run build:test'); process.exit(1); }
// A blank page in the same folder: same file:// storage, without the app running (used by the migration test).
const blankFile = path.join(root, 'dist', 'blank.html');
fs.writeFileSync(blankFile, '<!doctype html><title>blank</title>');
globalThis.__APP__ = pathToFileURL(testFile).href;
globalThis.__BLANK__ = pathToFileURL(blankFile).href;
// The release file, plus a copy with a different name in a different folder (checks moving the file).
const releaseFile = path.join(root, 'JobTrack-Pro.html');
if (!fs.existsSync(releaseFile)) { console.error('Missing JobTrack-Pro.html. Run: npm run build'); process.exit(1); }
const movedFile = path.join(root, 'dist', 'moved', 'My Job Tracker.html');
fs.mkdirSync(path.dirname(movedFile), { recursive: true });
fs.copyFileSync(releaseFile, movedFile);
globalThis.__RELEASE__ = pathToFileURL(releaseFile).href;
globalThis.__RELEASE_COPY__ = pathToFileURL(movedFile).href;
const fixturesDir = path.join(root, 'tools', 'tests');
const all = ['00-setup.js', '01-workflow.js', '02-features.js', '03-offline-import.js', '04-modules.js', '05-legal-backup.js', '06-resume.js', '07-migration.js', '08-single-file.js'];
const requested = process.argv.slice(2).map((name) => name.endsWith('.js') ? name : `${name}.js`);
const fixtures = requested.length ? ['00-setup.js', ...requested.filter((n) => n !== '00-setup.js')] : all;

function loadFixture(name) {
  const file = path.join(fixturesDir, name);
  if (!fs.existsSync(file)) throw new Error(`Unknown fixture: ${name}`);
  const source = fs.readFileSync(file, 'utf8');
  const fn = vm.runInThisContext(`(${source}\n)`, { filename: file });
  if (typeof fn !== 'function') throw new Error(`${name} did not evaluate to a function.`);
  return fn;
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
let failures = 0;
try {
  for (const name of fixtures) {
    const fn = loadFixture(name);
    process.stdout.write(`\n=== ${name} ===\n`);
    const output = await fn(page);
    const text = String(output ?? '');
    process.stdout.write(`${text}\n`);
    if (/^(FAIL|ERROR)\b/m.test(text)) {
      failures++;
      process.stderr.write(`Fixture failed: ${name}\n`);
    }
  }
} catch (error) {
  failures++;
  console.error(error.stack || error);
} finally {
  await context.close();
  await browser.close();
}
process.exitCode = failures ? 1 : 0;
