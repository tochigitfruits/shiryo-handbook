const { test, expect, freshGoto, expectNotStuck, settleServiceWorker, safeEval, shot } = require('./harness');
test.use({ viewport: { width: 390, height: 844 } });
test('v245 画面', async ({ page, watch }) => {
  await freshGoto(page, '/'); await expectNotStuck(page, watch, '読み込み中…', 20000); await settleServiceWorker(page, watch);
  const agree = page.locator('#agree'); if (await agree.isVisible().catch(() => false)) await agree.click(); await page.waitForTimeout(800);
  for (let k = 0; k < 60 && await page.locator('.tourov').count(); k++) { await page.locator('.tourov [data-t="next"]').click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(80); }
  for (let k = 0; k < 20; k++) { const b = page.locator('.annov button, .ov button.pri, dialog[open] button').first(); if (!(await b.count())) break; await b.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(120); }
  let n = 0;
  for (const r of ['sub', 'sub/next', 'sub/p/kojo-shiryo', 'sub/p/hata-shiryo', 'sub/p/cluster-r9', 'sub/sim', 'ask/c/kr01', 'ask/c/kr05', 'ask/c/hk09', 'ask/c/hk10', 'ask/c/hk11', 'ask/c/hk12', 'ask/c/ht04', 'learn/s/lv/9', 'learn/s/sum', 'about']) {
    await safeEval(page, x => { location.hash = '#' + x; }, r); await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 0));
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0, j = 0; y < Math.min(h, 3300); y += 700, j++) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(120); await shot(page, `z${String(n).padStart(2, '0')}-${j}`); }
    n++;
  }
});
