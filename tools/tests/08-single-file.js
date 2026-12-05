// Playwright E2E: the release file (JobTrack-Pro.html) is self-contained, locked down and keeps data when copied.
async (page) => {
  const log = [];
  const ok = (c, m) => (globalThis.__last = m, log.push((c ? 'PASS ' : 'FAIL ') + m));
  const errs = [];
  const net = [];
  const onErr = (e) => errs.push(e.message);
  const onConsole = (m) => { if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) errs.push(m.text()); };
  const onReq = (r) => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); };
  page.on('pageerror', onErr); page.on('console', onConsole); page.on('request', onReq);
  try {
    await page.goto(__RELEASE__);
    await page.evaluate(async () => { localStorage.clear(); await new Promise((r) => { const q = indexedDB.deleteDatabase('jobtrack-pro'); q.onsuccess = q.onerror = q.onblocked = r; }); });
    await page.reload(); await page.waitForSelector('body[data-ready]');
    const shape = await page.evaluate(() => ({
      external: document.querySelectorAll('script[src], link[rel=stylesheet], link[rel=manifest], img[src^="http"], img[src^="icons/"]').length,
      inlineScripts: document.querySelectorAll('script:not([src])').length,
      csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '',
      hooks: typeof window.__jt,
      logo: document.querySelector('.brand img').naturalWidth,
    }));
    ok(shape.external === 0 && shape.inlineScripts === 3, 'release file: all code and styles are inline, nothing loaded from other files');
    ok(/default-src 'none'/.test(shape.csp) && /connect-src 'none'/.test(shape.csp) && /script-src 'sha256-/.test(shape.csp) && !/unsafe-eval/.test(shape.csp), 'release file: strict content security policy with script hashes');
    ok(shape.hooks === 'undefined', 'release file: test hooks are not included');
    ok(shape.logo > 0, 'release file: inline logo renders');
    ok((await page.textContent('#modal')).includes('One file, no internet needed'), 'release file: welcome explains the single file');
    await page.click('#wStart');
    await page.waitForSelector('#f_title');
    await page.click('#modal [data-close]');
    await page.waitForFunction(() => !document.querySelector('#modal').open);
    await page.click('#addBtn');
    await page.fill('#f_title', 'Copied File Role');
    await page.fill('#f_company', 'Portable School');
    await page.click('#modal [type=submit]');
    await page.waitForFunction(() => !document.querySelector('#modal').open);
    await page.waitForTimeout(300);
    // Chromium-based browsers share storage between local files, so a moved or renamed copy sees the same data.
    await page.goto(__RELEASE_COPY__ + '#/applications');
    await page.waitForSelector('body[data-ready]');
    await page.waitForTimeout(200);
    ok((await page.textContent('#view')).includes('Copied File Role'), 'Chrome/Edge: a renamed copy in another folder shows the same data');
    await page.goto(__RELEASE__ + '#/settings');
    await page.waitForSelector('body[data-ready]');
    ok((await page.textContent('#install')).includes('JobTrack-Pro.html'), 'settings shows which file is open');
    ok(net.length === 0, 'release file made no network requests: ' + net.slice(0, 3).join(', '));
    ok(errs.length === 0, 'no page errors or CSP violations: ' + errs.join(' / '));
  } catch (e) {
    log.push('ERROR after "' + globalThis.__last + '": ' + e.message.split('\n')[0]);
  } finally {
    page.off('pageerror', onErr); page.off('console', onConsole); page.off('request', onReq);
  }
  return log.join('\n');
}
