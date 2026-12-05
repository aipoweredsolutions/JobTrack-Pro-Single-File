// Playwright E2E: import merge never overwrites, duplicate detection, documents in IndexedDB, no network and no internet.
async (page) => {
  // __WRAPPED__
  const __log = [];
  try {
  const log = [];
  const ok = (c, m) => (globalThis.__last = m, log.push((c ? 'PASS ' : 'FAIL ') + m));
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const closed = () => page.waitForFunction(() => !document.querySelector('#modal').open);
  const ctx = page.context();
  await ctx.setOffline(false);
  const net = [];
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); });
  await page.goto(__APP__);
  await page.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('jobtrack-pro'); q.onsuccess = q.onerror = q.onblocked = r; }); });
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await page.click('#wDemo');
  await page.waitForSelector('.stat-grid');
  // ---------- Import merge safety ----------
  const prep = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('jobtrack-pro'); q.onsuccess = () => r(q.result); });
    const all = (s) => new Promise((r) => { const t = db.transaction(s).objectStore(s).getAll(); t.onsuccess = () => r(t.result); });
    const apps = await all('applications');
    const victim = apps[0];
    const changed = { ...victim, title: 'OVERWRITTEN TITLE' }; // same id, different content
    const sameContentNewId = { ...apps[1], id: 'dup-different-id' }; // duplicate by content
    const brandNew = { id: 'new-app-1', title: 'Imported Role', company: 'Import Co', status: 'applied', appliedDate: '2026-11-01', createdAt: Date.now() };
    const child = { id: 'new-fu-1', appId: 'new-app-1', date: '2026-12-20', status: 'pending', subject: 'x', message: '' };
    const orphan = { id: 'orphan-fu', appId: 'does-not-exist', date: '2026-12-20', status: 'pending' };
    const bad = { id: 'bad', title: 42 };
    const backup = { format: 'jobtrack-pro-backup', version: 1, data: { applications: [changed, sameContentNewId, brandNew, bad], followups: [child, orphan] }, settings: { statuses: [] } };
    const f = new File([JSON.stringify(backup)], 'merge.json', { type: 'application/json' });
    return { victimId: victim.id, victimTitle: victim.title, count: apps.length, json: JSON.stringify(backup) };
  });
  await page.goto(__APP__ + '#/settings');
  await page.evaluate((json) => {
    const input = document.querySelector('#importFile');
    const dt = new DataTransfer();
    dt.items.add(new File([json], 'merge.json', { type: 'application/json' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, prep.json);
  await page.waitForSelector('#importReport');
  const rep = await page.$$eval('#importReport tbody tr', (rows) => rows.map((r) => [...r.cells].map((c) => c.textContent.trim()).join(' ')).join(' | '));
  log.push('INFO merge report: ' + rep);
  ok(/Applications 4 1 2 1/.test(rep), 'report: 1 new, 2 duplicates, 1 invalid');
  ok(/Follow-ups 2 1 0 1/.test(rep), 'report: orphan follow-up rejected');
  await page.click('#modal [type=submit]');
  await closed();
  const res = await page.evaluate(async (vid) => {
    const db = await new Promise((r) => { const q = indexedDB.open('jobtrack-pro'); q.onsuccess = () => r(q.result); });
    const all = (s) => new Promise((r) => { const t = db.transaction(s).objectStore(s).getAll(); t.onsuccess = () => r(t.result); });
    const apps = await all('applications');
    return { count: apps.length, victim: apps.find((a) => a.id === vid).title, hasNew: apps.some((a) => a.id === 'new-app-1'), fu: (await all('followups')).some((f) => f.id === 'new-fu-1') };
  }, prep.victimId);
  ok(res.victim === prep.victimTitle, 'existing record NOT overwritten by merge');
  ok(res.count === prep.count + 1 && res.hasNew && res.fu, 'new app + its follow-up imported');
  // invalid file
  await page.evaluate(() => {
    const input = document.querySelector('#importFile');
    const dt = new DataTransfer();
    dt.items.add(new File(['{"hello":1}'], 'x.json'));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  ok((await page.textContent('#toasts')).includes('not a JobTrack Pro backup'), 'invalid backup rejected with message');

  // ---------- Documents with stored file ----------
  await page.goto(__APP__ + '#/documents');
  await page.click('.page-actions [data-action=addDocument]');
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['%PDF-1.4 test resume'], 'My Resume.pdf', { type: 'application/pdf' }));
    document.querySelector('#f_file').files = dt.files;
  });
  await page.locator('#modal .check-list input').first().check();
  await page.click('#modal [type=submit]');
  await closed();
  ok(await page.locator('tr:has-text("My Resume") >> text=Stored on this device').count() === 1, 'file stored in IndexedDB');
  await page.reload(); await page.waitForSelector('body[data-ready]');
  const blobOk = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('jobtrack-pro'); q.onsuccess = () => r(q.result); });
    const docs = await new Promise((r) => { const t = db.transaction('documents').objectStore('documents').getAll(); t.onsuccess = () => r(t.result); });
    const d = docs.find((x) => x.name === 'My Resume');
    return d && d.blob instanceof Blob && (await d.blob.text()).startsWith('%PDF');
  });
  ok(blobOk, 'stored file survives reload intact');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('tr:has-text("My Resume") [data-action=downloadDocument]')]);
  ok(dl.suggestedFilename() === 'My Resume.pdf', 'stored file downloadable');

  // ---------- Single file: no network at all ----------
  const blocked = await page.evaluate(() => new Promise((res) => {
    document.addEventListener('securitypolicyviolation', (e) => res(e.effectiveDirective), { once: true });
    fetch('https://example.com/x').catch(() => {});
    setTimeout(() => res('not blocked by policy'), 3000);
  }));
  ok(blocked === 'connect-src', 'content security policy blocks requests to other websites: ' + blocked);
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('body[data-ready]', { timeout: 10000 });
  for (const r of ['applications', 'calendar', 'reports', 'pipeline', 'resumes', 'settings']) {
    await page.goto(__APP__ + '#/' + r);
    await page.waitForTimeout(150);
    ok(!(await page.textContent('#view')).includes('went wrong'), 'no internet: ' + r);
  }
  await page.goto(__APP__ + '#/followups');
  await page.waitForSelector('body[data-ready]');
  ok((await page.textContent('h1')) === 'Follow-ups', 'no internet: deep link opens');
  await page.click('#addBtn');
  await page.fill('#f_title', 'Offline Created Role');
  await page.fill('#f_company', 'Airplane Mode Ltd');
  await page.click('#modal [type=submit]');
  await closed();
  await page.reload(); await page.waitForSelector('body[data-ready]');
  await page.goto(__APP__ + '#/applications?q=Airplane');
  await page.waitForTimeout(200);
  ok((await page.textContent('#appResults')).includes('Offline Created Role'), 'no internet: new record persists across reload');
  await ctx.setOffline(false);
  ok(net.length === 0, 'the file made no network requests: ' + net.slice(0, 3).join(', '));
  ok(await page.locator('#conn, #installBtn, #homeLink').count() === 0, 'no online indicator, install button or home link');
  ok(errs.length === 0, 'no page errors: ' + errs.join(' / '));
  return log.join('\n');
  } catch (e) { return (typeof log !== 'undefined' ? '' : '') + 'ERROR: ' + e.message.split('\n')[0] + '\nAT STEP AFTER: ' + (globalThis.__last || '?'); }
}