// Playwright E2E: notes, companies, templates, goals, status workflow editor, salary, theme, .ics, document references, demo removal.
async (page) => {
  const log = [];
  const ok = (c, m) => (globalThis.__last = m, log.push((c ? 'PASS ' : 'FAIL ') + m));
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const closed = () => page.waitForFunction(() => !document.querySelector('#modal').open);
  try {
    await page.goto(__APP__);
    await page.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('jobtrack-pro'); q.onsuccess = q.onerror = q.onblocked = r; }); });
    await page.reload(); await page.waitForSelector('body[data-ready]');
    await page.click('#wDemo'); await page.waitForSelector('.stat-grid');

    // Notes: create STAR note (template prefill), search, pin, edit, delete
    await page.goto(__APP__ + '#/notes');
    await page.click('.page-actions [data-action=newNote]');
    await page.selectOption('#f_category', 'STAR Examples');
    ok((await page.inputValue('#f_body')).includes('SITUATION'), 'notes: STAR template prefilled');
    await page.fill('#f_title', 'Handled a tough client');
    await page.check('[name=pinned]');
    await page.click('#modal [type=submit]'); await closed();
    ok((await page.textContent('#noteList .note-card:first-child h3')).includes('Handled a tough client'), 'notes: pinned note shown first');
    await page.fill('[data-input=noteFilter]', 'tough client');
    ok(await page.locator('.note-card').count() === 1, 'notes: search');
    await page.fill('[data-input=noteFilter]', '');
    await page.click('[data-action=noteCat][data-c="Career Goals"]');
    ok((await page.textContent('#noteList')).includes('empty') || await page.locator('.note-card').count() === 0, 'notes: category filter');
    await page.click('[data-action=noteCat][data-c=""]');
    await page.click('.note-card:has-text("Handled a tough client") [data-action=editNote]');
    await page.fill('#f_title', 'Handled a tough client (edited)');
    await page.click('#modal [type=submit]'); await closed();
    ok((await page.textContent('#noteList')).includes('(edited)'), 'notes: edit');
    await page.click('.note-card:has-text("(edited)") [data-action=editNote]');
    await page.click('#modal [data-del]'); await page.click('#confirm-yes'); await closed();
    ok(!(await page.textContent('#noteList')).includes('(edited)'), 'notes: delete');

    // Companies: auto-listed from applications, create profile with research
    await page.goto(__APP__ + '#/companies');
    const cards = await page.locator('.company-card').count();
    ok(cards >= 14, 'companies: auto-listed from applications (' + cards + ')');
    await page.click('.company-card:has-text("Lumen Learning Trust") [data-action=openCompany]');
    await page.fill('#f_research', 'Education trust, 300 staff, strong data culture.');
    await page.fill('#f_recruiterEmail', 'bad');
    await page.click('#modal [type=submit]');
    ok((await page.textContent('#e_recruiterEmail')).length > 0, 'companies: email validation');
    await page.fill('#f_recruiterEmail', 'rec@lumen.example');
    await page.click('#modal [type=submit]'); await closed();
    ok((await page.textContent('.company-card:has-text("Lumen Learning Trust")')).includes('Education trust'), 'companies: research saved');

    // Templates: use (placeholders filled), edit, new, delete, restore defaults
    await page.goto(__APP__ + '#/settings');
    await page.fill('#s_name', 'Alex Morgan'); await page.press('#s_name', 'Tab');
    await page.waitForTimeout(200);
    await page.goto(__APP__ + '#/templates');
    ok(await page.locator('.tpl-card').count() === 8, 'templates: 8 defaults');
    await page.click('.tpl-card:has-text("Salary negotiation") [data-action=useTemplate]');
    await page.selectOption('#u_app', { label: 'Assistant Principal — Atlas Public Schools' });
    const body = await page.inputValue('#u_body');
    ok(body.includes('Atlas Public Schools') && body.includes('Alex Morgan') && body.includes('Assistant Principal'), 'templates: placeholders filled incl. user name');
    ok((await page.textContent('#u_warn')).includes('[target amount]'), 'templates: reminds to replace brackets');
    await page.keyboard.press('Escape'); await closed();
    await page.click('.tpl-card:has-text("Withdraw application") [data-action=editTemplate]');
    await page.fill('#f_name', 'Withdraw politely');
    await page.click('#modal [type=submit]'); await closed();
    ok((await page.textContent('#view')).includes('Withdraw politely'), 'templates: edit');
    await page.click('.page-actions [data-action=newTemplate]');
    await page.fill('#f_name', 'Networking intro');
    await page.fill('#f_body', 'Hi {{contact}}, I admire {{company}}.');
    await page.click('#modal [type=submit]'); await closed();
    ok(await page.locator('.tpl-card').count() === 9, 'templates: create');
    await page.click('.tpl-card:has-text("Networking intro") [data-action=deleteTemplate]'); await page.click('#confirm-yes');
    await page.click('.tpl-card:has-text("Post-interview thank-you") [data-action=deleteTemplate]'); await page.click('#confirm-yes');
    await page.waitForTimeout(300);
    await page.click('[data-action=restoreTemplates]'); await page.waitForTimeout(300);
    ok(await page.locator('.tpl-card').count() === 8 && (await page.textContent('#view')).includes('Post-interview thank-you'), 'templates: delete + restore defaults');

    // Goals
    await page.goto(__APP__ + '#/dashboard');
    await page.click('.card [data-action=editGoals]');
    await page.fill('#f_weeklyGoal', '0');
    await page.click('#modal [type=submit]');
    ok((await page.textContent('#e_weeklyGoal')).length > 0, 'goals: validation');
    await page.fill('#f_weeklyGoal', '3'); await page.fill('#f_monthlyGoal', '12');
    await page.click('#modal [type=submit]'); await closed();
    ok((await page.textContent('.goal')).includes('/ 3'), 'goals: saved and shown');

    // Status workflow editor: rename (analytics keep working), add, block delete-in-use, delete unused, reorder
    await page.goto(__APP__ + '#/settings');
    const nameInput = page.locator('.status-editor li').nth(2).locator('input[type=text]');
    await nameInput.fill('Submitted'); await nameInput.press('Tab'); await page.waitForTimeout(200);
    await page.goto(__APP__ + '#/pipeline');
    ok((await page.textContent('.board')).includes('Submitted'), 'statuses: rename reflected in pipeline');
    await page.goto(__APP__ + '#/settings');
    await page.click('[data-action=statusAdd]');
    await page.fill('#f_name', 'Reference check'); await page.selectOption('#f_kind', 'interview');
    await page.click('#modal [type=submit]'); await closed();
    ok(await page.locator('.status-editor li').count() === 11, 'statuses: add');
    await page.locator('.status-editor li').nth(2).locator('[data-action=statusDelete]').click();
    await page.waitForTimeout(200);
    ok((await page.textContent('#toasts')).includes('Move them to another status first'), 'statuses: delete blocked when in use');
    const last = page.locator('.status-editor li').last();
    await last.locator('[data-action=statusMove][data-d="-1"]').click(); await page.waitForTimeout(200);
    ok((await page.locator('.status-editor li').nth(9).locator('input[type=text]').inputValue()) === 'Reference check', 'statuses: reorder');
    await page.locator('.status-editor li:has(input[value="Reference check"]) [data-action=statusDelete]').click();
    await page.click('#confirm-yes'); await page.waitForTimeout(200);
    ok(await page.locator('.status-editor li').count() === 10, 'statuses: delete unused');

    // Salary tracker
    await page.goto(__APP__ + '#/salary');
    const cur = await page.$$eval('.stack > .card h2', (h) => h.map((x) => x.textContent.split(' ')[0]));
    ok(cur.includes('USD') && cur.includes('GBP') && cur.includes('EUR') && cur.includes('CAD'), 'salary: grouped per currency ' + cur.join(','));
    ok((await page.textContent('#view')).includes('Offer $118,000'), 'salary: offer vs expectation shown');

    // Theme toggle persists
    await page.click('#themeBtn');
    const t1 = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.reload(); await page.waitForSelector('body[data-ready]');
    ok((await page.evaluate(() => document.documentElement.dataset.theme)) === t1, 'theme: persists across reload (' + t1 + ')');
    await page.click('#themeBtn');

    // Accent palette: presets, independent light/dark custom colours, reload persistence and reset.
    await page.goto(__APP__ + '#/settings');
    const appliedStatusColour = await page.locator('.status-editor li').nth(2).locator('input[type=color]').inputValue();
    await page.click('[data-action=palettePreset][data-v=ocean]');
    await page.waitForTimeout(200);
    let palette = await page.evaluate(() => JSON.parse(localStorage.getItem('jt_palette')));
    const themedButton = await page.evaluate(() => getComputedStyle(document.querySelector('.btn-primary')).backgroundColor);
    const themedBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const themedSidebar = await page.evaluate(() => getComputedStyle(document.querySelector('.sidebar')).backgroundImage);
    ok(palette.light === '#0ea5e9' && palette.dark === '#38bdf8', 'colours: Ocean preset saved for light and dark');
    ok(themedButton === 'rgb(14, 165, 233)', 'colours: primary buttons visibly use the selected accent (' + themedButton + ')');
    ok(themedBackground === 'rgb(241, 250, 254)', 'colours: page background uses the selected accent (' + themedBackground + ')');
    ok(themedSidebar.includes('rgb(4, 50, 70)') && !themedSidebar.includes('rgb(29, 35, 88)'), 'colours: sidebar gradient uses a darkened accent (' + themedSidebar + ')');
    await page.locator('#s_accentLight').evaluate((el) => { el.value = '#d946ef'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(200);
    palette = await page.evaluate(() => JSON.parse(localStorage.getItem('jt_palette')));
    ok(palette.light === '#d946ef' && await page.locator('.status-editor li').nth(2).locator('input[type=color]').inputValue() === appliedStatusColour, 'colours: custom light accent does not change status colours');
    await page.click('[data-action=theme][data-v=dark]');
    await page.waitForTimeout(100);
    ok(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()) === '#38bdf8', 'colours: dark mode uses its own accent');
    await page.locator('#s_accentDark').evaluate((el) => { el.value = '#14b8a6'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(200);
    await page.reload(); await page.waitForSelector('body[data-ready]');
    ok(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()) === '#14b8a6', 'colours: custom dark accent survives reload');
    // In dark mode the Profile & appearance card and its highlights follow the selected accent.
    const darkCard = () => page.evaluate(() => {
      const card = document.querySelector('.palette-field').closest('.card');
      return { bg: getComputedStyle(card).backgroundColor, seg: getComputedStyle(document.querySelector('.seg button.on')).color };
    });
    const tinted = await darkCard();
    ok(tinted.bg !== 'rgb(23, 27, 56)' && /^rgb\(\d+, (\d+), (\d+)\)$/.test(tinted.bg) && (() => { const [r, g, b] = tinted.bg.match(/\d+/g).map(Number); return g > r && b > r; })(), 'colours: dark-mode settings card is tinted with the teal accent (' + tinted.bg + ')');
    ok(!/0\.76|207, 200, 255/.test(tinted.seg) && (() => { const v = tinted.seg.match(/[\d.]+/g).map(Number); const [r, g] = v[0] <= 1 && v.length > 3 ? v.slice(0, 3).map((x) => x * 255) : v; return g > r; })(), 'colours: selected theme button text uses the accent in dark mode (' + tinted.seg + ')');
    await page.click('[data-action=paletteReset]');
    await page.waitForTimeout(150);
    ok(await page.evaluate(() => !localStorage.getItem('jt_palette') && getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() === '#9d8fff'), 'colours: reset restores default dark accent');
    ok((await darkCard()).bg === 'rgb(23, 27, 56)', 'colours: reset restores the default dark card colour');
    // Dark mode must darken every background behind the content, including the resume panels.
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
    const bgs = await page.evaluate(() => ({ html: getComputedStyle(document.documentElement).backgroundColor, body: getComputedStyle(document.body).backgroundColor }));
    ok(lum(bgs.html) < 0.2 && lum(bgs.body) < 0.2, 'dark mode: page background behind the content is dark (' + bgs.html + ', ' + bgs.body + ')');
    await page.evaluate(() => { location.hash = '#/resumes'; });
    await page.waitForSelector('.rt-thumb');
    const thumb = await page.evaluate(() => getComputedStyle(document.querySelector('.rt-thumb')).backgroundColor);
    ok(lum(thumb) < 0.2, 'dark mode: resume template thumbnails sit on a dark panel (' + thumb + ')');
    if (await page.locator('[data-action=previewResume]').count()) {
      await page.locator('[data-action=previewResume]').first().click();
      await page.waitForSelector('#modal .resume-preview');
      const pv = await page.evaluate(() => getComputedStyle(document.querySelector('#modal .resume-preview')).backgroundColor);
      ok(lum(pv) < 0.2, 'dark mode: resume preview panel is dark (' + pv + ')');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal').open);
    }
    // A theme change in one window updates other open windows of the app.
    const other = await page.context().newPage();
    await other.goto(page.url()); await other.waitForSelector('body[data-ready]');
    await other.click('#themeBtn');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, { timeout: 3000 }).catch(() => {});
    ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'light', 'theme: switching in another window updates this window');
    await other.close();
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.waitForSelector('[data-action=theme][data-v=light]');
    await page.click('[data-action=theme][data-v=light]');

    // .ics export
    await page.goto(__APP__ + '#/calendar');
    const [ics] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=exportICS]')]);
    ok(ics.suggestedFilename() === 'jobtrack-calendar.ics', 'calendar: .ics export');

    // Document reference only + link from application detail
    await page.goto(__APP__ + '#/documents');
    await page.click('.page-actions [data-action=addDocument]');
    await page.fill('#f_name', 'Certificate – AWS');
    await page.selectOption('#f_type', 'Certificate');
    await page.fill('#f_fileRef', 'C:/Users/me/certs/aws.pdf');
    await page.click('#modal [type=submit]'); await closed();
    ok((await page.textContent('#docRows')).includes('Local reference: C:/Users/me/certs/aws.pdf'), 'documents: local reference stored');
    await page.selectOption('[data-change=docFilter]', 'Certificate');
    ok(await page.locator('#docRows tbody tr').count() === 1, 'documents: type filter');

    // Keyboard shortcuts
    await page.goto(__APP__ + '#/applications');
    await page.waitForTimeout(200);
    await page.locator('body').click({ position: { x: 5, y: 300 } });
    await page.keyboard.press('/');
    ok(await page.evaluate(() => document.activeElement.id === 'appSearch'), 'keyboard: "/" focuses search');
    await page.locator('#page-title').focus();
    await page.keyboard.press('n');
    ok((await page.textContent('#modal-title')) === 'Add application', 'keyboard: "n" opens add form');
    await page.keyboard.press('Escape'); await closed();

    // Remove demo data keeps user records
    await page.click('#addBtn');
    await page.fill('#f_title', 'My Real Job'); await page.fill('#f_company', 'Real Co');
    await page.click('#modal [type=submit]'); await closed();
    await page.goto(__APP__ + '#/settings');
    await page.click('[data-action=removeDemo]'); await page.click('#confirm-yes');
    await page.waitForTimeout(500);
    const left = await page.evaluate(async () => window.__jt.store.state.applications.map((a) => a.title));
    ok(left.length === 1 && left[0] === 'My Real Job', 'sample data removed, user data kept: ' + left.join(','));
    ok(errs.length === 0, 'no page errors: ' + errs.join(' / '));
  } catch (e) {
    log.push('ERROR after "' + globalThis.__last + '": ' + e.message.split('\n')[0]);
  }
  return log.join('\n');
}
