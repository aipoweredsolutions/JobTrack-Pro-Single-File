// Playwright E2E: guided add, validation, edit, status change, interview, follow-up, duplicate, archive, delete.
async (page) => {
  // __WRAPPED__
  const __log = [];
  try {
  const log = [];
  const ok = (cond, msg) => { globalThis.__last = msg; log.push((cond ? 'PASS ' : 'FAIL ') + msg); };
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  // fresh state
  await page.goto(__APP__);
  await page.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('jobtrack-pro'); q.onsuccess = q.onerror = q.onblocked = r; }); });
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  ok(await page.locator('#modal[open]').count() === 1, 'welcome modal on first launch');
  await page.click('#wStart');
  // wizard step 1 validation
  await page.click('#modal [type=submit]');
  ok((await page.textContent('#e_title')).includes('required'), 'wizard validates job title');
  await page.fill('#f_title', 'Senior Product Manager');
  await page.fill('#f_company', 'Acme Corp');
  await page.fill('#f_location', 'Remote');
  await page.click('#modal [type=submit]');
  ok(await page.isVisible('#f_status'), 'wizard step 2 shown');
  await page.fill('#f_url', 'not a url');
  await page.click('#modal [type=submit]');
  ok((await page.textContent('#e_url')).length > 0, 'wizard rejects invalid URL');
  await page.fill('#f_url', 'acme.example/jobs/1');
  await page.selectOption('#f_status', 'applied');
  await page.fill('#f_source', 'LinkedIn');
  await page.click('#modal [type=submit]');
  ok(await page.isVisible('[name=remind]'), 'wizard step 3 shown');
  await page.click('#modal [type=submit]');
  await page.waitForURL(/#\/applications\/.+/);
  ok((await page.textContent('h1')).includes('Senior Product Manager'), 'detail page opens after wizard');
  ok((await page.textContent('.detail-grid')).includes('Open posting'), 'job URL stored');
  const followCount = await page.evaluate(() => document.querySelectorAll('.detail-grid .mini-list .check-btn').length);
  ok(followCount === 1, 'wizard scheduled a follow-up');
  ok((await page.textContent('.detail-grid')).includes('Status changed from Interested to Applied'), 'status change logged in history');

  // Edit
  await page.click('.detail-head [data-action=editApp]');
  await page.fill('#f_salaryMin', '120000');
  await page.fill('#f_salaryMax', '100000');
  await page.click('#modal [type=submit]');
  ok((await page.textContent('#e_salaryMax')).includes('at least'), 'salary min/max validation');
  await page.fill('#f_salaryMax', '150000');
  await page.fill('#f_contactEmail', 'bad@');
  await page.click('#modal [type=submit]');
  ok((await page.textContent('#e_contactEmail')).length > 0, 'email validation');
  await page.fill('#f_contactEmail', 'jane@acme.example');
  await page.fill('#f_contactName', 'Jane Doe');
  await page.fill('#f_industry', 'Software');
  await page.click('#modal [type=submit]');
  await page.waitForFunction(() => !document.querySelector('#modal').open);
  ok((await page.textContent('.detail-grid')).includes('$120,000'), 'edit saved salary');
  ok((await page.textContent('.detail-grid')).includes('Updated'), 'edit logged in activity');

  // Status change via modal
  await page.click('.detail-head [data-action=changeStatus]');
  await page.selectOption('#f_status', 'review');
  await page.fill('#f_note', 'Recruiter replied');
  await page.click('#modal [type=submit]');
  await page.waitForFunction(() => !document.querySelector('#modal').open);
  ok((await page.textContent('.detail-head')).includes('Under Review'), 'status changed to Under Review');
  ok((await page.textContent('.detail-grid')).includes('Recruiter replied'), 'status note recorded');

  // Interview from the detail page
  await page.click('.detail-grid [data-action=addInterview]');
  ok((await page.inputValue('#f_company')) === 'Acme Corp', 'interview prefilled from application');
  const d = new Date(); d.setDate(d.getDate() + 3);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await page.fill('#f_date', iso);
  await page.fill('#f_time', '14:30');
  await page.selectOption('#f_stage', 'Technical Interview');
  await page.fill('#f_location', 'https://meet.example/abc');
  await page.click('#modal [type=submit]');
  await page.waitForFunction(() => !document.querySelector('#modal').open);
  ok((await page.textContent('.detail-head')).includes('Interview'), 'app auto-advanced to Interview status');
  ok((await page.textContent('.detail-grid')).includes('Technical Interview'), 'interview listed on detail');

  // Follow-up with template
  await page.click('.detail-grid [data-action=addFollowup]');
  await page.selectOption('#f_tpl', 'tpl-thanks');
  const msg = await page.inputValue('#f_message');
  ok(msg.includes('Acme Corp') && msg.includes('Jane Doe') && msg.includes('Senior Product Manager'), 'template placeholders filled');
  await page.click('#modal [type=submit]');
  await page.waitForFunction(() => !document.querySelector('#modal').open);

  // Dashboard numbers
  await page.goto(__APP__ + '#/dashboard');
  await page.waitForSelector('.stat-grid');
  const stats = await page.$$eval('.stat-card', (els) => els.map((e) => e.querySelector('.stat-n').textContent + ' ' + e.querySelector('.stat-l').textContent));
  log.push('INFO stats: ' + stats.join(' | '));
  ok(stats[0].startsWith('1 ') && stats[2].startsWith('1 ') && stats[1].startsWith('1 '), 'dashboard counts reflect data');

  // Duplicate, archive, delete from list
  await page.goto(__APP__ + '#/applications');
  await page.waitForSelector('#appResults');
  await page.evaluate(() => localStorage.setItem('jt_appView', '"table"'));
  await page.reload(); await page.waitForSelector('body[data-ready]');
  await page.click('tbody [data-action=dupApp]');
  await page.waitForTimeout(300);
  ok(await page.locator('tbody tr').count() === 2, 'duplicate created');
  await page.click('tbody tr:has-text("(copy)") [data-action=archiveApp]');
  await page.waitForTimeout(300);
  ok(await page.locator('tbody tr').count() === 1, 'archived hidden from active');
  await page.selectOption('[data-key=scope]', 'archived');
  ok(await page.locator('tbody tr').count() === 1, 'archived visible under Archived');
  await page.click('tbody [data-action=deleteApp]');
  await page.click('#confirm-yes');
  await page.waitForTimeout(300);
  await page.selectOption('[data-key=scope]', 'all');
  ok(await page.locator('tbody tr').count() === 1, 'delete removed copy');

  // Search
  await page.fill('#appSearch', 'nomatchxyz');
  ok((await page.textContent('#appResults')).includes('No applications match'), 'search empty state');
  await page.fill('#appSearch', 'acme product');
  ok(await page.locator('tbody tr').count() === 1, 'multi-word search');

  // Persistence after reload
  await page.reload(); await page.waitForSelector('body[data-ready]');
  ok(await page.evaluate(async () => (await new Promise((r) => { const q = indexedDB.open('jobtrack-pro'); q.onsuccess = () => { const t = q.result.transaction('applications').objectStore('applications').count(); t.onsuccess = () => r(t.result); }; })) === 1), 'data persisted in IndexedDB');
  ok(errs.length === 0, 'no console errors: ' + errs.join(' / '));
  return log.join('\n');
  } catch (e) { return (typeof log !== 'undefined' ? '' : '') + 'ERROR: ' + e.message.split('\n')[0] + '\nAT STEP AFTER: ' + (globalThis.__last || '?'); }
}