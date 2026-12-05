// Playwright E2E: resume builder sections, templates, print/export, persistence and cleanup.
async (page) => {
  const log = [];
  const ok = (c, m) => (globalThis.__last = m, log.push((c ? 'PASS ' : 'FAIL ') + m));
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const closed = () => page.waitForFunction(() => !document.querySelector('#modal').open);
  try {
    await page.goto(__APP__);
    await page.evaluate(async () => {
      localStorage.clear();
      await new Promise((r) => { const q = indexedDB.deleteDatabase('jobtrack-pro'); q.onsuccess = q.onerror = q.onblocked = r; });
    });
    await page.reload(); await page.waitForSelector('body[data-ready]');
    await page.click('#modal [data-close]');
    await page.goto(__APP__ + '#/resumes');
    await page.waitForTimeout(200);
    ok((await page.textContent('#view')).includes('Create your first resume'), 'resume: empty state');
    ok(await page.locator('.rt-card').count() === 6, 'templates: gallery shows six templates');
    const ats = await page.evaluate(() => {
      const ids = ['modern', 'classic', 'professional', 'executive', 'minimal', 'compact'];
      const bad = [];
      for (const id of ids) {
        const sheet = document.querySelector(`.rt-card[data-template-card=${id}] .resume-sheet.tpl-${id}`);
        if (!sheet) { bad.push(id + ': missing'); continue; }
        if (sheet.querySelector('table, img, svg, canvas, iframe')) bad.push(id + ': non-text element');
        for (const el of [sheet, ...sheet.querySelectorAll('*')]) {
          const cs = getComputedStyle(el);
          if (/flex|grid/.test(cs.display) || cs.float !== 'none' || cs.position === 'absolute' || cs.position === 'fixed' || +cs.columnCount > 1) { bad.push(id + ': layout on ' + el.tagName + '.' + el.className); break; }
        }
        const heads = [...sheet.querySelectorAll('h2')].map((h) => h.textContent.trim());
        for (const h of ['Professional Summary', 'Work Experience', 'Education', 'Skills']) if (!heads.includes(h)) bad.push(id + ': no ' + h);
        if (sheet.querySelectorAll('h1').length !== 1) bad.push(id + ': h1');
        if (!sheet.querySelector('.rs-entry ul.rs-bullets li')) bad.push(id + ': bullets');
      }
      const fonts = new Set(ids.map((id) => getComputedStyle(document.querySelector(`.rt-card .tpl-${id}`)).fontFamily));
      if (fonts.size < 3) bad.push('fonts not varied');
      return bad;
    });
    ok(ats.length === 0, 'templates: all six are single-column text with standard headings ' + ats.join('; '));
    await page.click('.rt-card[data-template-card=executive] [data-action=newResume]');
    await page.waitForSelector('#f_fullName');
    ok(await page.isChecked('input[name=template][value=executive]'), 'templates: "Use template" preselects it in the editor');
    ok(await page.locator('input[name=template]').count() === 6, 'templates: editor offers six templates');
    await page.click('#modal [data-close]');
    await closed();
    await page.click('[data-action=newResume]');
    await page.waitForSelector('#f_fullName');
    await page.fill('#f_name', 'Mathematics Teacher Resume');
    await page.fill('#f_role', 'Mathematics Teacher');
    await page.fill('#f_fullName', 'Taylor Morgan');
    await page.fill('#f_email', 'taylor@example.com');
    await page.fill('#f_location', 'Austin, TX');
    await page.fill('#f_summary', 'Student-centred mathematics teacher with six years of classroom experience.');
    await page.fill('#f_skills', 'Algebra, Differentiated instruction, Formative assessment');
    await page.fill('#f_certifications', 'QTS, 2023\nSafeguarding Level 2');
    await page.fill('#f_languages', 'English, Spanish');
    await page.click('[data-add-rep=experience]');
    const exp = page.locator('.rep-row[data-rep=experience]').first();
    await exp.locator('[data-f=title]').fill('Mathematics Teacher');
    await exp.locator('[data-f=company]').fill('Riverdale High School');
    await exp.locator('[data-f=start]').fill('Aug 2022');
    await exp.locator('[data-f=current]').check();
    await exp.locator('[data-f=details]').fill('Improved assessment scores by 18%.\nMentored two new teachers.');
    await page.click('[data-add-rep=education]');
    const edu = page.locator('.rep-row[data-rep=education]').first();
    await edu.locator('[data-f=qualification]').fill('BSc Mathematics with QTS');
    await edu.locator('[data-f=school]').fill('University of Texas at Austin');
    await edu.locator('[data-f=end]').fill('2022');
    await page.check('input[name=template][value=classic]');
    await page.click('#modal [type=submit]');
    await closed();
    await page.waitForTimeout(400);
    ok(await page.locator('.resume-card').count() === 1, 'resume: created from the editor');
    ok((await page.textContent('.resume-card')).includes('Mathematics Teacher Resume'), 'resume: card shows name');
    await page.click('[data-action=previewResume]');
    await page.waitForSelector('#modal .resume-sheet');
    const sheet = await page.textContent('#modal .resume-sheet');
    ok(sheet.includes('Taylor Morgan') && sheet.includes('Riverdale High School') && sheet.includes('BSc Mathematics with QTS'), 'resume: preview includes details');
    ok(await page.locator('#modal .resume-sheet.tpl-classic').count() === 1, 'resume: selected classic template');
    ok(sheet.includes('QTS, 2023') && sheet.includes('Differentiated instruction'), 'resume: skills and certifications rendered');
    ok(await page.locator('#modal .rs-entry ul.rs-bullets li').count() === 2, 'resume: experience lines become bullet points');
    ok(sheet.includes('Taylor Morgan') && sheet.includes('Work Experience') && sheet.includes('Professional Summary'), 'resume: standard ATS section headings');
    await page.selectOption('#previewTpl', 'professional');
    await page.waitForSelector('#modal .resume-sheet.tpl-professional');
    await page.waitForTimeout(300);
    ok(await page.evaluate(async () => window.__jt.store.state.resumes[0].template === 'professional'), 'templates: switching in preview saves the template');
    ok((await page.textContent('.resume-card')).includes('Professional template'), 'templates: card shows the new template');
    await page.evaluate(() => { window.__blobs = []; const orig = URL.createObjectURL; URL.createObjectURL = (b) => { window.__blobs.push(b); return orig.call(URL, b); }; });
    await page.click('#modal [data-action=downloadResumeText]');
    await page.waitForTimeout(150);
    const txt = await page.evaluate(async () => (window.__blobs.at(-1) ? window.__blobs.at(-1).text() : ''));
    ok(txt.startsWith('Taylor Morgan') && txt.includes('\nWORK EXPERIENCE\n') && txt.includes('- Mentored two new teachers.') && !txt.includes('<'), 'resume: plain-text export');
    await page.click('#modal [data-action=downloadResume]');
    await page.waitForTimeout(150);
    const html = await page.evaluate(async () => window.__blobs.at(-1).text());
    ok(html.includes('tpl-professional') && html.includes('.resume-sheet.tpl-professional') && !/<(table|img)\b/.test(html), 'resume: HTML download carries template styles');
    await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    await page.click('#modal [data-action=printResume]');
    await page.waitForTimeout(150);
    ok((await page.evaluate(() => window.__printed)) === 1, 'resume: print action invokes browser print');
    ok(await page.evaluate(() => document.body.classList.contains('printing-resume')), 'resume: print mode active');
    await page.emulateMedia({ media: 'print' });
    ok(await page.locator('#resumePrint').isVisible(), 'resume: print-only sheet is visible in print media');
    ok((await page.textContent('#resumePrint')).includes('Taylor Morgan'), 'resume: print sheet contains resume');
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    ok(!(await page.evaluate(() => document.body.classList.contains('printing-resume'))), 'resume: print mode cleaned up');
    await page.keyboard.press('Escape');
    await closed();
    await page.click('[data-action=duplicateResume]');
    await page.waitForTimeout(300);
    ok(await page.locator('.resume-card').count() === 2, 'resume: duplicate');
    await page.locator('.resume-card:has-text("(copy)") [data-action=deleteResume]').click();
    await page.click('#confirm-yes');
    await page.waitForTimeout(300);
    ok(await page.locator('.resume-card').count() === 1, 'resume: delete');
    await page.reload(); await page.waitForSelector('body[data-ready]');
    ok(await page.locator('.resume-card').count() === 1, 'resume: persists after reload');
    const backup = await page.evaluate(async () => {
      const b = window.__jt.backup;
      const data = await b.buildBackup({ includeFiles: false });
      return { count: data.counts.resumes, name: data.data.resumes[0]?.name };
    });
    ok(backup.count === 1 && backup.name === 'Mathematics Teacher Resume', 'resume: included in JSON backup');
    await page.click('[data-action=newResume]');
    await page.fill('#f_fullName', 'Validation Test');
    await page.click('#modal [type=submit]');
    ok((await page.textContent('#e_name')).includes('required'), 'resume: validation requires a name');
    await page.click('#modal [data-close]');
    ok(errs.length === 0, 'no page errors: ' + errs.join(' / '));
  } catch (e) {
    log.push('ERROR after "' + globalThis.__last + '": ' + e.message.split('\n')[0]);
  }
  return log.join('\n');
}
