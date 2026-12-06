// Test build only (npm run build -- --test): exposes internal modules to the browser tests
// as window.__jt, because a single bundled file has no importable modules.
import * as store from '../src/js/store.js';
import * as backup from '../src/js/backup.js';
import * as db from '../src/js/db.js';
import * as resumeImport from '../src/js/resume-import.js';
import '../src/js/app.js';

window.__jt = { store, backup, db, resumeImport };
