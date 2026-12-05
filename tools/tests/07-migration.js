// Playwright E2E: additive v1 -> v2 IndexedDB migration preserves user records and adds resumes.
async (page) => {
  const log = [];
  const ok = (c, m) => log.push((c ? 'PASS ' : 'FAIL ') + m);
  try {
    await page.goto(__BLANK__);
    await page.evaluate(async () => {
      localStorage.clear();
      await new Promise((resolve, reject) => {
        const q = indexedDB.deleteDatabase('jobtrack-pro');
        q.onsuccess = q.onerror = () => resolve();
        q.onblocked = () => reject(new Error('Database deletion was blocked'));
      });
      // Simulate a JobTrack Pro v1 database created before the Resume Builder existed.
      const v1Stores = ['applications', 'interviews', 'followups', 'documents', 'notes', 'companies', 'events', 'activity', 'templates', 'meta'];
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('jobtrack-pro', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const name of v1Stores) db.createObjectStore(name, { keyPath: name === 'meta' ? 'key' : 'id' });
          req.transaction.objectStore('applications').put({ id: 'legacy-app', title: 'Legacy Teacher', company: 'Old School', status: 'applied', appliedDate: '2025-01-10', archived: false, createdAt: Date.now() });
        };
        req.onsuccess = () => { req.result.close(); resolve(); };
        req.onerror = () => reject(req.error);
      });
    });
    await page.goto(__APP__);
    const result = await page.evaluate(async () => {
      const req = indexedDB.open('jobtrack-pro');
      const db = await new Promise((r) => { req.onsuccess = () => r(req.result); });
      const hasResumes = db.objectStoreNames.contains('resumes');
      const app = await new Promise((r) => { const t = db.transaction('applications').objectStore('applications').get('legacy-app'); t.onsuccess = () => r(t.result); });
      const version = db.version;
      db.close();
      return { version, hasResumes, title: app?.title };
    });
    ok(result.version === 2, 'migration: database upgraded to v2');
    ok(result.hasResumes, 'migration: resumes store created');
    ok(result.title === 'Legacy Teacher', 'migration: existing application preserved');
    ok(await page.locator('.stat-card .stat-n').first().textContent() === '1', 'migration: existing data visible in the app');
  } catch (e) {
    log.push('ERROR: ' + e.message);
  }
  return log.join('\n');
}
