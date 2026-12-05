// IndexedDB layer: versioned schema, safe incremental migrations, promise API.
export const DB_NAME = 'jobtrack-pro';
export const DB_VERSION = 2;

export const DATA_STORES = [
  'applications', 'interviews', 'followups', 'documents', 'notes', 'companies', 'events', 'activity', 'templates', 'resumes',
];
export const ALL_STORES = [...DATA_STORES, 'meta'];

/**
 * Migrations run in order for every version the user's database is missing.
 * RULES: never delete a store or data in an existing migration; only add new
 * stores / indexes / transform records. To ship schema v2, bump DB_VERSION and
 * add `2(db, tx) { ... }` here. Users upgrade in place without losing data.
 */
const MIGRATIONS = {
  1(db) {
    for (const name of DATA_STORES) {
      const s = db.createObjectStore(name, { keyPath: 'id' });
      if (name === 'applications') s.createIndex('status', 'status');
      if (['interviews', 'followups', 'activity'].includes(name)) s.createIndex('appId', 'appId');
    }
    db.createObjectStore('meta', { keyPath: 'key' });
  },
  2(db) {
    // Additive migration: keeps every existing store and record, and adds Resume Builder storage.
    if (!db.objectStoreNames.contains('resumes')) db.createObjectStore('resumes', { keyPath: 'id' });
  },
};

let dbPromise = null;

export function idbAvailable() {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!idbAvailable()) return reject(new Error('IndexedDB is not available in this browser or mode.'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      const tx = req.transaction;
      for (let v = e.oldVersion + 1; v <= (e.newVersion || DB_VERSION); v++) {
        if (MIGRATIONS[v]) MIGRATIONS[v](db, tx);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => console.warn('Database upgrade blocked: close other JobTrack Pro tabs.');
  });
  return dbPromise;
}

const wrap = (req) =>
  new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });

const txDone = (tx) =>
  new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error || new Error('Transaction aborted'));
  });

export async function getAll(store) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).getAll());
}
export async function get(store, key) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).get(key));
}
export async function putMany(store, records) {
  if (!records.length) return;
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const r of records) os.put(r);
  await txDone(tx);
}
export const put = (store, rec) => putMany(store, [rec]);
export async function delMany(store, keys) {
  if (!keys.length) return;
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const k of keys) os.delete(k);
  await txDone(tx);
}
export async function clearStores(stores = ALL_STORES) {
  const db = await openDB();
  const tx = db.transaction(stores, 'readwrite');
  for (const s of stores) tx.objectStore(s).clear();
  await txDone(tx);
}

/** Run writes to several stores atomically (all-or-nothing). */
export async function atomicWrite(ops) {
  const stores = [...new Set(ops.map((o) => o.store))];
  const db = await openDB();
  const tx = db.transaction(stores, 'readwrite');
  for (const o of ops) {
    const os = tx.objectStore(o.store);
    if (o.op === 'put') os.put(o.value);
    else if (o.op === 'delete') os.delete(o.key);
    else if (o.op === 'clear') os.clear();
  }
  await txDone(tx);
}
