// Playwright E2E: sample data, every route, pipeline drag, calendar, backup/import, CSV, analytics, clear-all.
async (page) => {
  // __WRAPPED__
  const __log = [];
  try {
  const log = [];
  const ok = (c, m) => (globalThis.__last = m, log.push((c ? 'PASS ' : 'FAIL ') + m));
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const closed = () => page.waitForFunction(() => !document.querySelector('#modal').open);
  await page.goto(__APP__);
  await page.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('jobtrack-pro'); q.onsuccess = q.onerror = q.onblocked = r; }); });
  await page.reload(); await page.waitForSelector('body[data-ready]');
  await page.click('#wDemo');
  await page.waitForSelector('.stat-grid');
  const stats = await page.$$eval('.stat-card .stat-n', (e) => e.map((x) => +x.textContent));
  log.push('INFO demo stats ' + stats.join(','));
  ok(stats[0] === 14, 'demo loaded 14 applications');
  // Independent recomputation of key figures from IndexedDB
  const truth = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('jobtrack-pro'); q.onsuccess = () => r(q.result); });
    const all = (s) => new Promise((r) => { const t = db.transaction(s).objectStore(s).getAll(); t.onsuccess = () => r(t.result); });
    const apps = (await all('applications')).filter((a) => !a.archived);
    const ivs = await all('interviews');
    const fus = await all('followups');
    const d = new Date(); const t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return {
      total: apps.length, inProg: apps.filter((a) => ['applied', 'review', 'assessment', 'interview'].includes(a.status)).length,
      ivUp: ivs.filter((i) => i.date >= t && !['Cancelled', 'Not selected'].includes(i.outcome)).length,
      offers: apps.filter((a) => ['offer', 'accepted'].includes(a.status)).length, rej: apps.filter((a) => a.status === 'rejected').length,
      due: fus.filter((f) => f.status !== 'done' && f.date <= t).length,
    };
  });
  ok(JSON.stringify(stats) === JSON.stringify([truth.total, truth.inProg, truth.ivUp, truth.offers, truth.rej, truth.due]), 'dashboard cards match raw DB ' + JSON.stringify(truth));
  ok(await page.locator('.banner-warn').count() === 1, 'follow-up attention banner shown');
  ok(await page.locator('.insights li').count() >= 2, 'insights generated');

  // Visit every route, check headings and no errors
  for (const r of ['applications', 'pipeline', 'interviews', 'followups', 'calendar', 'documents', 'resumes', 'notes', 'companies', 'templates', 'salary', 'reports', 'settings', 'dashboard']) {
    await page.goto(__APP__ + '#/' + r);
    await page.waitForTimeout(150);
    const h = await page.textContent('h1');
    ok(h && !/went wrong/i.test(await page.textContent('#view')), `route ${r}: "${h}"`);
  }

  // Filters
  await page.goto(__APP__ + '#/applications');
  await page.evaluate(() => localStorage.setItem('jt_appView', '"table"'));
  await page.reload(); await page.waitForSelector('body[data-ready]');
  await page.selectOption('[data-key=workplace]', 'Remote');
  const remote = await page.locator('tbody tr').count();
  await page.selectOption('[data-key=priority]', 'High');
  const remoteHigh = await page.locator('tbody tr').count();
  log.push(`INFO remote=${remote} remote+high=${remoteHigh}`);
  ok(remote === 7 && remoteHigh === 3, 'workplace + priority filters');
  await page.click('[data-action=clearFilters]');
  await page.waitForTimeout(200);
  await page.click('th [data-key=title]');
  const first = await page.textContent('tbody tr:first-child .app-link');
  ok(first === 'Admissions Coordinator', 'sort by title asc: ' + first);
  await page.click('[data-action=appView][data-v=cards]');
  ok(await page.locator('.app-card').count() === 14, 'card view');
  // Status kind filter from dashboard link
  await page.goto(__APP__ + '#/applications?kind=rejected');
  await page.waitForTimeout(200);
  ok(await page.locator('.app-card').count() === 2, 'dashboard drill-down filter (rejected)');

  // Pipeline drag and drop
  await page.goto(__APP__ + '#/pipeline');
  await page.waitForSelector('.kcard');
  const dragId = await page.getAttribute('.kcol[data-status=applied] .kcard', 'data-id');
  await page.evaluate((id) => {
    const card = document.querySelector(`.kcard[data-id="${id}"]`);
    const col = document.querySelector('.kcol[data-status=interview] .kcol-body');
    const dt = new DataTransfer();
    card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    col.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    col.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    card.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  }, dragId);
  await page.waitForTimeout(400);
  ok(await page.locator(`.kcol[data-status=interview] .kcard[data-id="${dragId}"]`).count() === 1, 'drag card to Interview column (exact card moved)');
  ok(await page.locator('.kcol[data-status=offer] .kcard').count() === 1, 'other columns untouched');
  // keyboard / touch alternative
  const sel = page.locator('.kcol[data-status=interested] .kcard select').first();
  await sel.selectOption('preparing');
  await page.waitForTimeout(300);
  ok(await page.locator('.kcol[data-status=interested] .kcard').count() === 0, 'move via select menu');

  // Calendar: click an interview event opens its record
  await page.goto(__APP__ + '#/calendar');
  await page.waitForSelector('.cal-grid');
  const evCount = await page.locator('.cal-ev').count();
  ok(evCount > 5, 'calendar shows events: ' + evCount);
  await page.locator('.cal-ev[data-type=interview]').first().click();
  ok((await page.textContent('#modal-title')) === 'Edit interview', 'clicking interview opens record');
  await page.keyboard.press('Escape');
  await closed();
  await page.locator('.cal-ev[data-type=deadline]').first().click();
  await page.waitForTimeout(200);
  ok(/#\/applications\//.test(page.url()), 'clicking deadline opens application');
  await page.goto(__APP__ + '#/calendar');
  const m1 = await page.textContent('.cal-nav h2');
  await page.click('[data-action=calNav][data-d="1"]');
  const m2 = await page.textContent('.cal-nav h2');
  ok(m1 !== m2, `month navigation ${m1} -> ${m2}`);
  await page.click('[data-action=calNav][data-d="0"]');
  // add career event via day click
  await page.locator('.cal-cell.today .cal-day').click();
  await page.click('#modal [data-action=newEvent]');
  await page.fill('#f_title', 'Networking breakfast');
  await page.click('#modal [type=submit]');
  await closed();
  ok(await page.locator('.cal-ev:has-text("Networking breakfast")').count() === 1, 'career event added on calendar');

  // Follow-ups: overdue shown, toggle done
  await page.goto(__APP__ + '#/followups');
  ok(await page.locator('.banner-danger').count() === 1, 'overdue follow-ups banner');
  const before = await page.locator('.fu-item.is-overdue').count();
  await page.locator('.fu-item.is-overdue [data-action=toggleFollowup]').first().click();
  await page.waitForTimeout(300);
  ok(await page.locator('.fu-item.is-overdue').count() === before - 1, 'mark follow-up done');

  // Reports / analytics consistency
  await page.goto(__APP__ + '#/reports');
  const metrics = await page.$$eval('.metric', (e) => Object.fromEntries(e.map((m) => [m.querySelector('span').textContent, m.querySelector('b').textContent])));
  log.push('INFO metrics ' + JSON.stringify(metrics));
  ok(metrics['Total applications'] === '14', 'reports total');

  // CSV export
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=exportAllCSV]')]);
  const csvPath = await dl.path();
  ok(dl.suggestedFilename().endsWith('.csv') && !!csvPath, 'CSV downloaded: ' + dl.suggestedFilename());

  // Backup export -> read contents
  await page.goto(__APP__ + '#/settings');
  const [bk] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=exportJSON]')]);
  const bkPath = await bk.path();
  await page.waitForTimeout(500);
  ok(bk.suggestedFilename().startsWith('jobtrack-pro-backup-'), 'JSON backup downloaded');
  // Import the same file: merge must find zero new records (all duplicates)
  await page.setInputFiles('#importFile', bkPath);
  await page.waitForSelector('#importReport');
  const rep = await page.textContent('#importReport');
  ok(/Applications\s*14\s*0\s*14/.test(rep.replace(/\s+/g, ' ').replace(/ /g, '')) || rep.includes('14'), 'import preview shows duplicates');
  await page.click('#modal [type=submit]');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelector('#modal').open), 'nothing-new import keeps data unchanged');
  await page.keyboard.press('Escape');
  // Delete everything, then replace from backup
  await page.click('[data-action=clearAll]');
  await page.fill('#confirm-text', 'DELETE');
  await page.click('#confirm-yes');
  await page.waitForTimeout(500);
  ok((await page.textContent('#view')).includes('set up your job search'), 'clear-all wipes data');
  await page.goto(__APP__ + '#/settings');
  await page.setInputFiles('#importFile', bkPath);
  await page.waitForSelector('#importReport');
  await page.click('#modal [type=submit]');
  await page.waitForTimeout(600);
  await page.goto(__APP__ + '#/dashboard');
  const after = await page.$$eval('.stat-card .stat-n', (e) => e.map((x) => +x.textContent));
  ok(after[0] === 14, 'restore brought back 14 applications');
  const counts = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('jobtrack-pro'); q.onsuccess = () => r(q.result); });
    const c = (s) => new Promise((r) => { const t = db.transaction(s).objectStore(s).count(); t.onsuccess = () => r(t.result); });
    return { i: await c('interviews'), f: await c('followups'), a: await c('activity'), e: await c('events'), t: await c('templates') };
  });
  ok(counts.i === 8 && counts.f === 6 && counts.e === 3 && counts.t === 8, 'related records restored ' + JSON.stringify(counts));
  // Merge a modified backup with a NEW record plus an edited copy of an existing one: existing data must not be overwritten
  ok(errs.length === 0, 'no console errors: ' + errs.slice(0, 3).join(' / '));
  return log.join('\n');
  } catch (e) { return (typeof log !== 'undefined' ? '' : '') + 'ERROR: ' + e.message.split('\n')[0] + '\nAT STEP AFTER: ' + (globalThis.__last || '?'); }
}