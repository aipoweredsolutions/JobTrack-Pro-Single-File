// Playwright E2E: in-app legal pages, seller settings, file storage notice, demo link, backup reminder rules.
async (page) => {
  const log = [];
  const ok = (c, m) => (globalThis.__last = m, log.push((c ? 'PASS ' : 'FAIL ') + m));
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const DAY = 86400000;
  const reset = () => page.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('jobtrack-pro'); q.onsuccess = q.onerror = q.onblocked = r; }); });
  const bar = async () => (await page.isVisible('#backupBar')) ? (await page.textContent('#backupBar')).trim() : '';
  try {
    // ---------- In-app legal pages and seller settings ----------
    await page.goto(__APP__);
    await reset();
    await page.addInitScript(() => { Object.defineProperty(window, 'JOBTRACK_SITE', { configurable: true, set(v) { this.__c = Object.assign(v, { supportEmail: 'help@seller.example', sellerName: 'Seller Ltd', sellerCountry: 'Ireland' }); }, get() { return this.__c; } }); });
    await page.goto(__APP__ + '#/terms');
    await page.reload(); await page.waitForSelector('body[data-ready]');
    await page.click('#modal [data-close]').catch(() => {});
    const terms = await page.textContent('#view');
    ok(terms.includes('Seller Ltd') && terms.includes('14 days') && terms.includes('help@seller.example') && terms.includes('Ireland'), 'terms: seller, refund, contact and country filled in');
    ok(terms.includes('replace the old file'), 'terms: describe updating by replacing the file');
    await page.goto(__APP__ + '#/privacy');
    await page.waitForTimeout(150);
    const priv = await page.textContent('#view');
    ok(priv.includes('does not collect, transmit, sell or share') && !priv.includes('Web hosting'), 'privacy page renders for the single file');
    await page.goto(__APP__ + '#/settings');
    await page.waitForTimeout(150);
    ok(await page.locator('#view a[href="#/privacy"]').count() === 1 && await page.locator('#view a[href="#/terms"]').count() === 1, 'settings links to the in-app legal pages');
    ok(await page.locator('#view a[href="mailto:help@seller.example"]').count() === 1, 'settings shows the support email');
    const card = await page.textContent('#install');
    ok(card.includes('A file on this computer') && card.includes('JobTrack-Pro') && card.includes('not inside the HTML file'), 'settings explains where the data is stored and shows the file');
    ok(await page.locator('.side-foot a[href="#/privacy"]').count() === 1, 'sidebar footer links to the in-app privacy page');
    ok(await page.locator('a[href$=".html"]').count() === 0, 'no links to separate HTML pages');
    await page.goto('about:blank');
    const p2 = await page.context().newPage(); // new tab drops the init script
    await p2.bringToFront();
    p2.on('pageerror', (e) => errs.push(e.message));
    await p2.goto(__APP__ + '?demo=1');
    await p2.waitForSelector('.stat-grid');
    ok((await p2.textContent('.stat-card .stat-n')) === '14' && !p2.url().includes('demo=1'), '?demo=1 opens the file with sample data');
    ok(!(await p2.evaluate(() => document.querySelector('#modal').open)), 'demo link skips the welcome dialog');
    ok(await p2.locator('#homeLink, [data-home-link]').count() === 0, 'single file has no Back to home link');

    // ---------- Backup reminder ----------
    ok((await (async () => (await p2.isVisible('#backupBar')))()) === false, 'backup reminder: hidden with sample data only');
    // The app's CSP forbids eval, so each state change is a real function.
    const setState = (fn) => p2.evaluate(async (step) => {
      const s = window.__jt.store;
      const own = () => s.state.applications.find((x) => x.title === 'Own job');
      if (step === 'add') await s.save('applications', { title: 'Own job', company: 'Mine', status: 'applied', archived: false });
      if (step === 'age') await s.save('applications', { ...own(), createdAt: Date.now() - 2 * 86400000 });
      if (step === 'unsnooze') await s.saveSettings({ backupSnoozeUntil: Date.now() - 1000 });
      if (step === 'old-backup') {
        await s.saveSettings({ lastBackupAt: Date.now() - 8 * 86400000 });
        for (const st of ['applications', 'interviews', 'followups', 'documents', 'notes', 'companies', 'events']) for (const r of s.state[st]) r.updatedAt = Date.now() - 9 * 86400000;
      }
      if (step === 'change') await s.save('applications', { ...own(), notes: 'changed' });
      s.emit();
    }, fn);
    // one fresh own application: not yet (less than a day old)
    await setState('add');
    await p2.waitForTimeout(300);
    ok(!(await p2.isVisible('#backupBar')), 'backup reminder: not shown for a brand-new first application');
    // make it 2 days old
    await setState('age');
    await p2.reload(); await p2.waitForSelector('body[data-ready]');
    const b1 = await (async () => (await p2.isVisible('#backupBar')) ? await p2.textContent('#backupBar') : '')();
    ok(b1.includes('Protect your job search'), 'backup reminder: shown when never backed up');
    // snooze
    await p2.click('[data-action=backupLater]');
    await p2.waitForTimeout(300);
    ok(!(await p2.isVisible('#backupBar')), 'backup reminder: "Remind me tomorrow" hides it');
    await p2.reload(); await p2.waitForSelector('body[data-ready]');
    ok(!(await p2.isVisible('#backupBar')), 'backup reminder: snooze survives reload');
    // un-snooze, back up now
    await setState('unsnooze');
    await p2.waitForTimeout(300);
    const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('[data-action=backupNow]')]);
    await p2.waitForFunction(async () => { const s = window.__jt.store; return Date.now() - (s.state.settings.lastBackupAt || 0) < 60000; });
    await p2.waitForTimeout(300);
    ok(dl.suggestedFilename().startsWith('jobtrack-pro-backup-') && !(await p2.isVisible('#backupBar')), 'backup reminder: "Back up now" downloads and clears it');
    // 8 days later with no changes -> nothing to remind
    await setState('old-backup');
    await p2.waitForTimeout(300);
    ok(!(await p2.isVisible('#backupBar')), 'backup reminder: not shown when nothing changed since last backup');
    // a change after the backup -> stale reminder
    await setState('change');
    await p2.waitForTimeout(300);
    const b2 = await p2.textContent('#backupBar');
    if (!b2.trim()) log.push('DEBUG ' + JSON.stringify(await p2.evaluate(async () => { const s = window.__jt.store; const b = window.__jt.backup; const x = s.state.settings; return { every: x.backupReminderDays, snooze: x.backupSnoozeUntil, ageDays: (Date.now() - x.lastBackupAt) / 864e5, r: b.backupReminder() }; })));
    ok(b2.includes('8 days ago') && b2.includes('1 record has changed'), 'backup reminder: stale backup with changes -> "' + b2.trim().slice(0, 70) + '…"');
    // setting: off
    await p2.goto(__APP__ + '#/settings');
    await p2.waitForSelector('#s_backupEvery');
    await p2.selectOption('#s_backupEvery', '0');
    await p2.waitForTimeout(400);
    ok(!(await p2.isVisible('#backupBar')), 'backup reminder: can be turned off in Settings');
    await p2.selectOption('#s_backupEvery', '14');
    await p2.waitForTimeout(300);
    ok(!(await p2.isVisible('#backupBar')), 'backup reminder: 14-day interval respected (8 days old)');
    await p2.selectOption('#s_backupEvery', '7');

    await p2.close();
    ok(errs.length === 0, 'no page errors: ' + errs.join(' / '));
  } catch (e) {
    log.push('ERROR after "' + globalThis.__last + '": ' + e.message.split('\n')[0]);
  }
  return log.join('\n');
}
