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
    ok(await page.locator('.rt-card').count() === 20, 'templates: gallery shows twenty templates (nineteen one-column plus Two Column)');
    const ats = await page.evaluate(() => {
      const ids = ['modern', 'classic', 'professional', 'executive', 'minimal', 'compact', 'heritage', 'boardroom', 'timeline', 'technical', 'clean', 'plain', 'scholar', 'formal', 'refined', 'collegiate', 'engineer', 'hybrid', 'credentials'];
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
      if (fonts.size < 6) bad.push('fonts not varied (' + fonts.size + ')');
      return bad;
    });
    ok(ats.length === 0, 'templates: all nineteen one-column templates are single-column text with standard headings ' + ats.join('; '));
    const looks = await page.evaluate(() => {
      const s = (id) => document.querySelector(`.rt-card[data-template-card=${id}] .resume-sheet.tpl-${id}`);
      const heads = (id) => [...s(id).querySelectorAll('h2')].map((h) => h.textContent.trim());
      const first = s('timeline').querySelector('.rs-entry');
      return {
        scholar: heads('scholar').indexOf('Education') < heads('scholar').indexOf('Work Experience') && s('scholar').querySelector('.rs-head').textContent.includes('Curriculum Vitae'),
        others: heads('plain').indexOf('Work Experience') < heads('plain').indexOf('Education'),
        timeline: first.firstElementChild.matches('.rs-when') && first.firstElementChild.textContent.includes('Present') && !first.querySelector('.rs-meta').textContent.includes('Present'),
      };
    });
    ok(looks.scholar && looks.others, 'templates: Scholar is a CV with Education before Work Experience; the others keep the standard order');
    ok(looks.timeline, 'templates: Timeline shows each entry\'s dates above its title');
    const order = await page.evaluate(() => {
      const heads = (id) => [...document.querySelectorAll(`.rt-card[data-template-card=${id}] .resume-sheet h2`)].map((h) => h.textContent.trim());
      const firstJob = (id) => document.querySelector(`.rt-card[data-template-card=${id}] .rs-section[data-sec=experience] .rs-entry`);
      return {
        collegiate: heads('collegiate').slice(0, 3).join('|'), engineer: heads('engineer').slice(0, 3).join('|'),
        hybrid: heads('hybrid').slice(0, 3).join('|'), credentials: heads('credentials').slice(0, 3).join('|'),
        orgFirst: firstJob('collegiate').querySelector('h3').textContent + ' / ' + firstJob('collegiate').querySelector('.rs-meta').textContent,
        titleFirst: firstJob('modern').querySelector('h3').textContent,
      };
    });
    ok(order.collegiate === 'Professional Summary|Education|Work Experience' && order.engineer === order.collegiate, 'templates: Collegiate and Engineer put Education before Work Experience');
    ok(order.orgFirst.startsWith('Riverdale High School / Mathematics Teacher') && order.titleFirst === 'Mathematics Teacher', 'templates: Collegiate leads each entry with the employer, other templates with the job title (' + order.orgFirst + ')');
    ok(order.hybrid === 'Professional Summary|Skills|Work Experience', 'templates: Hybrid puts Skills straight after the summary (' + order.hybrid + ')');
    ok(order.credentials === 'Professional Summary|Licenses & Certifications|Work Experience', 'templates: Credentials puts Licenses & Certifications straight after the summary (' + order.credentials + ')');
    const two = await page.evaluate(() => {
      const sheet = document.querySelector('.rt-card[data-template-card=twocolumn] .resume-sheet.tpl-twocolumn');
      if (!sheet) return { missing: true };
      const main = sheet.querySelector('.rs-main'); const side = sheet.querySelector('.rs-side');
      const mr = main.getBoundingClientRect(); const sr = side.getBoundingClientRect();
      const text = sheet.textContent;
      return {
        mainFirst: !!(main.compareDocumentPosition(side) & Node.DOCUMENT_POSITION_FOLLOWING),
        sideLeft: sr.right <= mr.left + 1 && Math.abs(sr.top - mr.top) < 2,
        noTables: !sheet.querySelector('table, img, svg, canvas'),
        order: ['Professional Summary', 'Work Experience', 'Education', 'Skills'].map((h) => text.indexOf(h)),
        mainHeads: [...main.querySelectorAll('h2')].map((h) => h.textContent),
        sideHeads: [...side.querySelectorAll('h2')].map((h) => h.textContent),
      };
    });
    ok(!two.missing && two.sideLeft && two.noTables && two.mainHeads.includes('Work Experience') && two.sideHeads.includes('Education') && two.sideHeads.includes('Skills'), 'two column: sidebar on the left with education and skills; experience in the main column');
    ok(two.mainFirst && two.order.every((v, i, a) => v >= 0 && (i === 0 || v > a[i - 1])), 'two column: main content comes first in the page, so text is read summary, experience, education, skills');
    // Full-size template preview from the gallery
    await page.click('.rt-card[data-template-card=classic] .rt-thumb-btn');
    await page.waitForSelector('#modal [data-template-preview=classic] .resume-sheet.tpl-classic');
    const pw = await page.evaluate(() => { const s = document.querySelector('#modal .resume-sheet'); return { w: s.getBoundingClientRect().width, title: document.querySelector('#modal-title').textContent }; });
    ok(pw.w > 600 && pw.title === 'Classic template', 'template preview: clicking a thumbnail opens a full-size preview (' + Math.round(pw.w) + 'px wide)');
    await page.click('#modal .modal-foot [data-action=previewTemplate] >> nth=1');
    await page.waitForSelector('#modal [data-template-preview=professional]');
    ok((await page.textContent('#modal-title')) === 'Professional template', 'template preview: Next shows the next template');
    await page.click('#modal .modal-foot [data-action=previewTemplate] >> nth=0');
    await page.click('#modal .modal-foot [data-action=previewTemplate] >> nth=0');
    await page.waitForSelector('#modal [data-template-preview=modern]');
    await page.click('#modal .modal-foot [data-action=previewTemplate] >> nth=0');
    await page.waitForSelector('#modal [data-template-preview=twocolumn]');
    ok((await page.textContent('#modal-title')) === 'Two Column template', 'template preview: Previous wraps around from the first to the last template');
    await page.click('#modal .modal-foot [data-action=newResume]');
    await page.waitForSelector('#f_fullName');
    ok(await page.isChecked('input[name=template][value=twocolumn]'), 'template preview: "Use Two Column" opens the editor with it selected');
    await page.click('#modal [data-close]');
    await closed();
    await page.click('.rt-card[data-template-card=minimal] .rt-actions [data-action=previewTemplate]');
    await page.waitForSelector('#modal [data-template-preview=minimal]');
    ok(true, 'template preview: each card also has a Preview button');
    await page.keyboard.press('Escape');
    await closed();
    await page.click('.rt-card[data-template-card=executive] [data-action=newResume]');
    await page.waitForSelector('#f_fullName');
    ok(await page.isChecked('input[name=template][value=executive]'), 'templates: "Use template" preselects it in the editor');
    ok(await page.locator('input[name=template]').count() === 20, 'templates: editor offers twenty templates');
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
    // A second, older job added afterwards, then moved above the first and back down again.
    await page.click('[data-add-rep=experience]');
    const exp2 = page.locator('.rep-row[data-rep=experience]').nth(1);
    await exp2.locator('[data-f=title]').fill('Student Teacher');
    await exp2.locator('[data-f=company]').fill('Northside School');
    await exp2.locator('[data-move-rep="-1"]').click();
    const order1 = await page.$$eval('.rep-row[data-rep=experience] [data-f=title]', (els) => els.map((e) => e.value));
    ok(order1.join('|') === 'Student Teacher|Mathematics Teacher', 'reorder: Move up puts the entry first (' + order1.join(', ') + ')');
    ok(await page.evaluate(() => document.activeElement?.dataset.moveRep === '-1'), 'reorder: focus stays on the move button');
    await page.locator('.rep-row[data-rep=experience]').first().locator('[data-move-rep="1"]').click();
    const order2 = await page.$$eval('.rep-row[data-rep=experience] [data-f=title]', (els) => els.map((e) => e.value));
    ok(order2.join('|') === 'Mathematics Teacher|Student Teacher', 'reorder: Move down puts it back (' + order2.join(', ') + ')');
    await page.locator('.rep-row[data-rep=experience]').first().locator('[data-move-rep="-1"]').click();
    ok((await page.$$eval('.rep-row[data-rep=experience] [data-f=title]', (els) => els.map((e) => e.value))).join('|') === order2.join('|'), 'reorder: Move up on the first entry does nothing');
    // Optional sections
    await page.click('[data-add-rep=projects]');
    const pr = page.locator('.rep-row[data-rep=projects]').first();
    await pr.locator('[data-f=title]').fill('Maths Mastery Curriculum');
    await pr.locator('[data-f=company]').fill('Riverdale High School');
    await pr.locator('[data-f=details]').fill('Designed a Year 7 scheme of work used by 6 teachers');
    await page.click('[data-add-rep=volunteering]');
    const vo = page.locator('.rep-row[data-rep=volunteering]').first();
    await vo.locator('[data-f=title]').fill('Reading Volunteer');
    await vo.locator('[data-f=company]').fill('Austin Public Library');
    await page.fill('#f_awards', 'Teacher of the Year nominee, 2024');
    await page.fill('#f_references', 'Available on request');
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
    ok(await page.evaluate(() => [...document.querySelectorAll('#modal .rs-entry')].find((e) => e.querySelector('h3')?.textContent === 'Mathematics Teacher')?.querySelectorAll('ul.rs-bullets li').length) === 2, 'resume: experience lines become bullet points');
    ok(sheet.includes('Taylor Morgan') && sheet.includes('Work Experience') && sheet.includes('Professional Summary'), 'resume: standard ATS section headings');
    const heads = await page.$$eval('#modal .resume-sheet h2', (h) => h.map((x) => x.textContent));
    ok(heads.join('|') === 'Professional Summary|Work Experience|Projects|Volunteer Experience|Education|Skills|Certifications|Awards|Languages|References', 'sections: optional sections appear in a standard order (' + heads.join(', ') + ')');
    ok(sheet.indexOf('Mathematics Teacher') < sheet.indexOf('Student Teacher') && sheet.includes('Maths Mastery Curriculum') && sheet.includes('Reading Volunteer') && sheet.includes('Available on request'), 'sections: saved order and optional content shown on the resume');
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
    ok(txt.includes('\nPROJECTS\nMaths Mastery Curriculum\n') && txt.includes('\nVOLUNTEER EXPERIENCE\n') && txt.includes('\nAWARDS\n- Teacher of the Year nominee, 2024') && txt.includes('\nREFERENCES\nAvailable on request'), 'sections: plain-text export includes the optional sections');
    // Word (.docx) export: a valid package with built-in headings, real bullets, and nothing ATS software struggles with.
    await page.click('#modal [data-action=downloadResumeWord]');
    await page.waitForTimeout(200);
    const docx = await page.evaluate(async () => {
      const blob = window.__blobs.at(-1);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const view = new DataView(bytes.buffer);
      const files = {};
      for (let i = 0; i + 30 < bytes.length && view.getUint32(i, true) === 0x04034b50;) {
        const size = view.getUint32(i + 18, true); const nameLen = view.getUint16(i + 26, true); const extra = view.getUint16(i + 28, true);
        const name = new TextDecoder().decode(bytes.slice(i + 30, i + 30 + nameLen));
        files[name] = new TextDecoder().decode(bytes.slice(i + 30 + nameLen + extra, i + 30 + nameLen + extra + size));
        i += 30 + nameLen + extra + size;
      }
      const parse = (xml) => new DOMParser().parseFromString(xml, 'application/xml');
      const bad = Object.entries(files).filter(([n, t]) => n.endsWith('.xml') || n.endsWith('.rels')).filter(([, t]) => parse(t).getElementsByTagName('parsererror').length).map(([n]) => n);
      const doc = parse(files['word/document.xml'] || '<x/>');
      const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      const paras = [...doc.getElementsByTagNameNS(W, 'p')].map((p) => ({ style: p.getElementsByTagNameNS(W, 'pStyle')[0]?.getAttributeNS(W, 'val') || p.getElementsByTagNameNS(W, 'pStyle')[0]?.getAttribute('w:val') || '', text: [...p.getElementsByTagNameNS(W, 't')].map((t) => t.textContent).join('') }));
      return {
        type: blob.type, names: Object.keys(files).sort(), bad,
        headings: paras.filter((p) => p.style === 'Heading1').map((p) => p.text),
        title: paras.find((p) => p.style === 'Title')?.text,
        bullets: paras.filter((p) => p.style === 'ListBullet').map((p) => p.text),
        h2: paras.filter((p) => p.style === 'Heading2').map((p) => p.text),
        forbidden: /<w:(tbl|drawing|pict|txbxContent|headerReference|footerReference)\b/.test(files['word/document.xml'] || ''),
        font: /w:ascii="Calibri"/.test(files['word/styles.xml'] || ''),
      };
    });
    ok(docx.type.includes('wordprocessingml') && ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/numbering.xml', 'word/styles.xml'].every((n) => docx.names.includes(n)) && docx.bad.length === 0, 'word: .docx package has every required part and valid XML ' + docx.bad.join(','));
    ok(docx.title === 'Taylor Morgan' && docx.headings.join('|') === heads.join('|'), 'word: name as Title and the same section headings as Heading 1 (' + docx.headings.join(', ') + ')');
    ok(docx.h2.slice(0, 2).join('|') === 'Mathematics Teacher|Student Teacher' && docx.bullets.includes('Mentored two new teachers.') && docx.bullets.includes('Teacher of the Year nominee, 2024'), 'word: entries in saved order with real bulleted lists');
    ok(!docx.forbidden && docx.font, 'word: no tables, images, text boxes, headers or footers; template font (Calibri) applied');
    const round = await page.evaluate(async () => {
      const blob = [...window.__blobs].reverse().find((b) => String(b.type).includes('wordprocessingml'));
      const mod = window.__jt?.resumeImport || await import('/js/resume-import.js');
      const rec = await mod.parseDocx(await blob.arrayBuffer(), 'x');
      return { name: rec.fullName, job: rec.experience[0]?.title, bullet: rec.experience[0]?.details || '' };
    });
    ok(round.name === 'Taylor Morgan' && round.job === 'Mathematics Teacher' && round.bullet.includes('Mentored two new teachers'), 'upload: a downloaded Word resume can be read back');
    // Templates that move sections keep the same order in the Word and plain-text downloads.
    for (const [tpl, label] of [['credentials', 'Credentials'], ['hybrid', 'Hybrid'], ['collegiate', 'Collegiate']]) {
      await page.selectOption('#previewTpl', tpl);
      await page.waitForSelector(`#modal .resume-sheet.tpl-${tpl}`);
      await page.waitForTimeout(250);
      const screen = await page.$$eval('#modal .resume-preview h2', (h) => h.map((x) => x.textContent.trim()));
      await page.click('#modal [data-action=downloadResumeWord]');
      await page.waitForTimeout(150);
      await page.click('#modal [data-action=downloadResumeText]');
      await page.waitForTimeout(150);
      const got = await page.evaluate(async () => {
        const blobs = window.__blobs.slice(-2);
        const bytes = new Uint8Array(await blobs[0].arrayBuffer());
        const view = new DataView(bytes.buffer);
        let doc = '';
        for (let i = 0; i + 30 < bytes.length && view.getUint32(i, true) === 0x04034b50;) {
          const size = view.getUint32(i + 18, true); const nameLen = view.getUint16(i + 26, true); const extra = view.getUint16(i + 28, true);
          const name = new TextDecoder().decode(bytes.slice(i + 30, i + 30 + nameLen));
          if (name === 'word/document.xml') doc = new TextDecoder().decode(bytes.slice(i + 30 + nameLen + extra, i + 30 + nameLen + extra + size));
          i += 30 + nameLen + extra + size;
        }
        const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
        const xml = new DOMParser().parseFromString(doc, 'application/xml');
        const word = [...xml.getElementsByTagNameNS(W, 'p')].filter((p) => p.getElementsByTagNameNS(W, 'pStyle')[0]?.getAttributeNS(W, 'val') === 'Heading1').map((p) => p.textContent);
        const text = await blobs[1].text();
        return { word, text };
      });
      const textOrder = screen.map((h) => got.text.indexOf('\n' + h.toUpperCase() + '\n'));
      ok(got.word.join('|') === screen.join('|') && textOrder.every((v, i, a) => v >= 0 && (!i || v > a[i - 1])), `downloads: ${label} Word and plain text use the same section order as the screen (${got.word.slice(0, 3).join(', ')})`);
    }
    await page.selectOption('#previewTpl', 'professional');
    await page.waitForSelector('#modal .resume-sheet.tpl-professional');
    await page.waitForTimeout(250);
    // Print: tips about browser headers and footers before the print window opens.
    await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    await page.click('#modal [data-action=printResume]');
    await page.waitForSelector('#confirm[open]');
    const tips = await page.textContent('#confirm');
    ok(tips.includes('Headers and footers') && tips.includes('Save as PDF') && tips.includes('Download PDF') && (await page.evaluate(() => window.__printed)) === 0, 'download: PDF explains Save as PDF and turning off headers and footers');
    await page.click('#confirm-yes');
    await page.waitForTimeout(150);
    ok((await page.evaluate(() => window.__printed)) === 1, 'resume: print action invokes browser print');
    ok(await page.evaluate(() => document.body.classList.contains('printing-resume')), 'resume: print mode active');
    await page.emulateMedia({ media: 'print' });
    ok(await page.locator('#resumePrint').isVisible(), 'resume: print-only sheet is visible in print media');
    ok((await page.textContent('#resumePrint')).includes('Taylor Morgan'), 'resume: print sheet contains resume');
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    ok(!(await page.evaluate(() => document.body.classList.contains('printing-resume'))), 'resume: print mode cleaned up');
    await page.click('#modal [data-action=printResume]');
    await page.waitForSelector('#confirm[open]');
    await page.check('#confirm-check');
    await page.click('#confirm-yes');
    await page.waitForTimeout(150);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.click('#modal [data-action=printResume]');
    await page.waitForTimeout(200);
    ok((await page.evaluate(() => window.__printed)) === 3 && !(await page.isVisible('#confirm')), "print tips: \"Don't show this again\" prints straight away next time");
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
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
    await closed();
    const sampleTxt = 'Taylor Upload\nMathematics Teacher\nAustin, TX | taylor.upload@example.com\n\nPROFESSIONAL SUMMARY\nReads clearly.\n\nWORK EXPERIENCE\nMathematics Teacher\nRiverdale High School | Austin, TX | Aug 2022 – Present\n- Improved scores by 18%\n\nEDUCATION\nBSc Mathematics\nUniversity of Texas | Austin, TX | 2018 – 2022\n';
    await page.setInputFiles('#resumeFile', { name: 'taylor.txt', mimeType: 'text/plain', buffer: Buffer.from(sampleTxt) });
    await page.waitForSelector('#f_fullName');
    ok(await page.inputValue('#f_fullName') === 'Taylor Upload', 'upload: text resume fills the name');
    ok(await page.inputValue('#f_email') === 'taylor.upload@example.com', 'upload: email is read from the contact line');
    ok(await page.inputValue('.rep-row[data-rep=experience] [data-f=title]') === 'Mathematics Teacher', 'upload: job title is read');
    ok((await page.inputValue('.rep-row[data-rep=experience] [data-f=details]')).includes('Improved scores'), 'upload: bullets are read');
    ok(await page.inputValue('.rep-row[data-rep=education] [data-f=qualification]') === 'BSc Mathematics', 'upload: education is read');
    await page.fill('#f_name', 'Uploaded resume');
    await page.click('#modal [type=submit]');
    await closed();
    await page.waitForTimeout(300);
    ok((await page.textContent('.resume-card')).includes('Uploaded resume'), 'upload: imported resume can be saved');
    await page.setInputFiles('#resumeFile', { name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
    await page.waitForTimeout(250);
    ok((await page.textContent('#toasts')).includes('PDF'), 'upload: a PDF is refused and the user is told to save as Word or text');
    await page.click('.resume-card:has-text("Mathematics Teacher Resume") [data-action=editResume]');
    await page.waitForSelector('#resumeLive .resume-sheet');
    ok((await page.textContent('#resumeLive')).includes('Taylor Morgan'), 'editor: live preview shows the resume while you edit');
    await page.fill('#f_summary', 'A short summary.');
    await page.waitForTimeout(50);
    ok((await page.textContent('#resumeLive')).includes('A short summary.'), 'editor: live preview updates as you type');
    ok(/About [1-3] pages?/.test(await page.textContent('#resumeFit')), 'editor: page length is shown (' + (await page.textContent('#resumeFit')) + ')');
    await page.fill('#f_customTitle', 'Publications');
    await page.fill('#f_customBody', 'A classroom research note, 2024');
    await page.waitForTimeout(50);
    ok((await page.textContent('#resumeLive')).includes('Publications'), 'editor: an extra section appears in the preview');
    await page.evaluate(async () => {
      const s = window.__jt?.store || await import('/js/store.js');
      await s.save('applications', { title: 'Literacy Coach', company: 'North School', status: 'applied', description: 'This role needs phonics leadership and family partnership.' });
    });
    await page.click('#modal [data-close]');
    await closed();
    await page.click('.resume-card:has-text("Mathematics Teacher Resume") [data-action=editResume]');
    await page.waitForSelector('#resumeMatch');
    await page.locator('#modal .check-list input').first().check();
    await page.waitForTimeout(50);
    ok((await page.textContent('#resumeMatch')).toLowerCase().includes('phonics'), 'editor: job match lists a description word that is not on the resume');
    await page.click('#modal [data-close]');
    await closed();
    // Pages: a long resume is laid out as A4 pages in the preview, the editor and print.
    await page.evaluate(async () => {
      const s = window.__jt?.store || await import('/js/store.js');
      const line = (n) => `Led a measurable improvement, number ${n}, across the department and reported the result each term to the governors.`;
      const job = (title, company, start, end, n) => ({ id: 'p' + title, title, company, location: 'Austin, TX', start, end, details: Array.from({ length: n }, (_, i) => line(i + 1)).join('\n') });
      await s.save('resumes', {
        name: 'Long resume', fullName: 'Maximiliana Alexandra Fitzgerald-Okonkwo', role: 'Head of Mathematics', email: 'max@example.com', template: 'heritage', accent: '#2a3170',
        summary: 'Mathematics leader with fifteen years in secondary schools.',
        experience: [job('Head of Mathematics', 'Riverdale High School', '2019', '', 7), job('Deputy Head of Mathematics', 'Northside School', '2014', '2019', 16), job('Mathematics Teacher', 'Hillview Academy', '2010', '2014', 6)],
        education: [{ id: 'e1', qualification: 'MA Education', school: 'University of Texas at Austin', start: '2008', end: '2010' }],
        projects: [], volunteering: [], skills: 'Curriculum design, Coaching, Assessment', certifications: '', languages: '', awards: '', references: '', appIds: [],
      }, { silent: true });
      window.dispatchEvent(new Event('jt:rerender'));
    });
    await page.waitForTimeout(200);
    await page.click('.resume-card:has-text("Long resume") [data-action=previewResume]');
    await page.waitForSelector('#modal .rs-page');
    const paged = await page.evaluate(() => {
      const pages = [...document.querySelectorAll('#modal .resume-preview .rs-page')];
      const text = pages.map((p) => p.textContent).join(' ');
      const tall = pages.filter((p) => Math.abs(p.offsetHeight - (p.offsetWidth * 297) / 210) > 2).length;
      const order = [1, 7, 8, 16].map((n) => text.indexOf(`number ${n},`));
      const h1 = pages[0].querySelector('h1');
      const r = document.createRange(); r.selectNodeContents(h1);
      return {
        count: pages.length, tall,
        cont: [...document.querySelectorAll('#modal .rs-cont')].map((c) => c.textContent),
        titles: [...document.querySelectorAll('#modal .rs-page h3')].filter((h) => h.textContent === 'Deputy Head of Mathematics').length,
        headings: [...document.querySelectorAll('#modal .rs-page h2')].filter((h) => h.textContent === 'Work Experience').length,
        ordered: order.every((v, i, a) => v >= 0 && (!i || v > a[i - 1])),
        nameLines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size,
      };
    });
    ok(paged.count >= 2 && paged.tall === 0, 'pages: a long resume is shown as ' + paged.count + ' separate A4 pages, none taller than a page');
    ok(paged.cont.includes('Deputy Head of Mathematics (continued)') && paged.titles === 1, 'pages: a role split across pages carries on as "(continued)" and its title is not repeated (' + paged.cont.join(', ') + ')');
    ok(paged.headings === 1 && paged.ordered, 'pages: section headings are not repeated and the text stays in reading order');
    ok(paged.nameLines === 1, 'pages: a long name is shrunk to fit on one line');
    await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
    await page.click('#modal [data-action=printResume]');
    await page.waitForTimeout(200);
    if (await page.isVisible('#confirm')) await page.click('#confirm-yes');
    await page.waitForTimeout(150);
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => {
      const pages = [...document.querySelectorAll('#resumePrint .rs-page')];
      return { count: pages.length, breaks: pages.map((p) => getComputedStyle(p).breakAfter) };
    });
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    ok(printed.count === paged.count && printed.breaks.slice(0, -1).every((b) => b === 'page') && printed.breaks.at(-1) !== 'page', 'pages: print uses the same ' + printed.count + ' pages, with a page break after each one but the last');
    await page.selectOption('#previewTpl', 'twocolumn');
    await page.waitForSelector('#modal .resume-sheet.tpl-twocolumn');
    ok(await page.locator('#modal .rs-page').count() === 0 && await page.locator('#modal .resume-sheet').count() === 1, 'pages: Two Column stays one flowing sheet');
    await page.keyboard.press('Escape');
    await closed();
    await page.click('.resume-card:has-text("Long resume") [data-action=editResume]');
    await page.waitForSelector('#resumeLive .resume-sheet');
    await page.check('input[name=template][value=heritage]');
    await page.waitForTimeout(100);
    const live = await page.evaluate(() => ({ pages: document.querySelectorAll('#resumeLive .rs-page').length, fit: document.querySelector('#resumeFit').textContent }));
    ok(live.pages === paged.count && live.fit === `About ${paged.count} pages`, 'pages: the editor preview shows the same pages and counts them (' + live.fit + ')');
    // Editor help: where each entry lands, and a note for an entry split across pages.
    const help = await page.evaluate(() => ({
      tags: [...document.querySelectorAll('.rep-row[data-rep=experience]')].map((r) => { const t = r.querySelector('[data-rep-page]'); return t.hidden ? '' : t.textContent; }),
      notes: [...document.querySelectorAll('#resumePageNotes li')].map((li) => li.textContent),
      shown: !document.querySelector('#resumePageNotes').hidden,
    }));
    ok(help.tags.join('|') === 'Page 1|Pages 1–2|Page 2', 'editor: each entry shows the page it is on (' + help.tags.join(', ') + ')');
    ok(help.shown && help.notes.length === 1 && help.notes[0].startsWith('"Deputy Head of Mathematics" continues on page 2.'), 'editor: a split entry is explained under the preview (' + help.notes.join(' / ') + ')');
    // The live preview follows the field being edited.
    const frameTop = () => page.evaluate(() => document.querySelector('.resume-live-frame').scrollTop);
    const top0 = await frameTop();
    await page.locator('.rep-row[data-rep=experience]').nth(2).locator('[data-f=title]').focus();
    await page.waitForTimeout(700);
    const follow = await page.evaluate(() => {
      const frame = document.querySelector('.resume-live-frame').getBoundingClientRect();
      const mark = document.querySelector('#resumeLive .rs-focus');
      const r = mark?.getBoundingClientRect();
      return { title: mark?.querySelector('h3')?.textContent, inView: !!r && r.top >= frame.top && r.top < frame.bottom, page: mark?.closest('.rs-page') === document.querySelectorAll('#resumeLive .rs-page')[1] };
    });
    ok(top0 === 0 && (await frameTop()) > 0 && follow.inView && follow.page && follow.title === 'Mathematics Teacher', 'editor: focusing an entry on page 2 scrolls the live preview to it and outlines it');
    await page.locator('.rep-row[data-rep=experience]').nth(2).locator('[data-f=details]').fill('One short line.');
    await page.waitForTimeout(150);
    ok((await page.evaluate(() => document.querySelector('#resumeLive .rs-focus h3')?.textContent)) === 'Mathematics Teacher', 'editor: the outline stays on the entry while you type');
    await page.focus('#f_summary');
    await page.waitForTimeout(700);
    ok(await page.evaluate(() => document.querySelector('#resumeLive .rs-focus')?.dataset.sec === 'summary' && document.querySelector('.resume-live-frame').scrollTop < 60), 'editor: focusing the summary scrolls back up to it');
    // Template help: what the chosen template does with the form.
    const tplHelp = async (id) => {
      await page.check(`input[name=template][value=${id}]`);
      await page.waitForTimeout(80);
      return page.evaluate(() => ({
        note: document.querySelector('#resumeTplNote').hidden ? '' : document.querySelector('#resumeTplNote').textContent,
        accentUnused: document.querySelector('.accent-field').classList.contains('is-unused'),
        accentHelp: document.querySelector('.accent-field .help').textContent,
        side: [...document.querySelectorAll('[data-side-tag]')].filter((t) => !t.hidden).length,
      }));
    };
    const tPlain = await tplHelp('plain');
    ok(tPlain.accentUnused && tPlain.accentHelp.startsWith('Plain prints in black') && !tPlain.note && tPlain.side === 0, 'editor: Plain says the accent colour is not used');
    const tScholar = await tplHelp('scholar');
    ok(tScholar.note.includes('Education before Work Experience') && tScholar.accentUnused, 'editor: Scholar explains its CV order (' + tScholar.note + ')');
    const tTwo = await tplHelp('twocolumn');
    ok(tTwo.note.includes('left sidebar') && tTwo.side === 2 && !tTwo.accentUnused, 'editor: Two Column marks the sections that go in the sidebar');
    const tCred = await tplHelp('credentials');
    ok(tCred.note.includes('Licenses & Certifications') && !tCred.accentUnused, 'editor: Credentials explains where certifications print');
    const tCollege = await tplHelp('collegiate');
    ok(tCollege.note.includes('Education comes first') && tCollege.accentUnused, 'editor: Collegiate explains its order and that it prints in black');
    const tModern = await tplHelp('modern');
    ok(!tModern.note && !tModern.accentUnused && tModern.side === 0 && tModern.accentHelp.startsWith('Used for headings'), 'editor: a standard template shows no extra notes');
    await page.click('#modal [data-close]');
    await closed();
    ok(errs.length === 0, 'no page errors: ' + errs.join(' / '));
  } catch (e) {
    log.push('ERROR after "' + globalThis.__last + '": ' + e.message.split('\n')[0]);
  }
  return log.join('\n');
}
