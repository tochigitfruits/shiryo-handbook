// 交付金マスター道場の出題と採点、雑草の問題の正誤表示、品種のちがう授精（受精卵移植）と初妊牛の品種選びを確かめる（牛指導マスター）
const { test, expect, freshGoto, expectNotStuck, settleServiceWorker, safeEval } = require('./harness');
const snap = (page, n) => page.screenshot({ path: require('path').join(__dirname, 'shots', n + '.jpg'), type: 'jpeg', quality: 60, scale: 'css' }).catch(() => {});
test.use({ viewport: { width: 390, height: 844 } });

async function clear(page) {
  for (let k = 0; k < 60 && await page.locator('.tourov').count(); k++) { await page.locator('.tourov [data-t="next"]').click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(80); }
  for (let k = 0; k < 20; k++) { const b = page.locator('.annov button, .ov button.pri, dialog[open] button').first(); if (!(await b.count())) break; await b.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(120); }
}
async function start(page, watch) {
  await freshGoto(page, '/');
  await expectNotStuck(page, watch, '読み込み中…', 20000);
  await settleServiceWorker(page, watch);
  await expectNotStuck(page, watch, '読み込み中…', 10000);
  const agree = page.locator('#agree'); if (await agree.isVisible().catch(() => false)) await agree.click();
  await page.locator('.tabs a[data-tab="farm"]').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(600); await clear(page);
}
const go = async (page, r) => { await safeEval(page, x => { location.hash = '#' + x; }, r); await page.waitForTimeout(500); await clear(page); };

test('交付金マスター道場：出題・採点・記録', async ({ page, watch }) => {
  await start(page, watch); await go(page, 'learn');
  await page.click('a[href="#learn/s"]'); await expect(page.locator('h2')).toContainText('交付金マスター道場');
  await snap(page, 'zz-dojo-home');
  for (const [lv, wrongs] of [[1, 0], [5, 3], [9, 1], [10, 0]]) {
    await go(page, `learn/s/lv/${lv}`); if (lv === 9) await snap(page, 'zz-dojo-lv9'); await page.click('#kfTest');
    for (let i = 0; i < 10; i++) {
      await expect(page.locator('.progress')).toContainText(`${i + 1} / 10`);
      const q = await page.evaluate(() => { const c = KOFU_UI.cur(); return { t: c.type || 'c', ans: c.ans, n: (c.opts || []).length }; });
      const miss = i < wrongs;
      if (q.t === 'n') { await page.fill('#kfIn', String(miss ? q.ans + 1 : q.ans)); await page.click('#kfGo'); }
      else { expect(q.n).toBe(4); await page.click(`#kfOpts [data-k="${miss ? (q.ans + 1) % 4 : q.ans}"]`); }
      await expect(page.locator('.vd b')).toHaveText(miss ? '不正解' : '正解'); await expect(page.locator('.vd')).toBeInViewport();
      if (i === 0) await snap(page, `zz-dojo-q${lv}`);
      await page.click('#kfNx');
    }
    await expect(page.locator('.bk-res')).toContainText(`${10 - wrongs} / 10問 正解`);
    await expect(page.locator('.bk-res h2')).toContainText(wrongs > 2 ? 'もう一歩' : '合格');
    if (lv === 5) await snap(page, 'zz-dojo-res');
  }
  await go(page, 'learn/s'); await page.waitForTimeout(200);
  const b = await page.evaluate(() => JSON.parse(localStorage.getItem('shiryo.v1')).kofu); expect(b.n).toBe(40); expect(b.ok).toBe(36);
  await go(page, 'learn/s/note'); await snap(page, 'zz-dojo-note'); await page.locator('[data-key]').first().click(); await expect(page.locator('#kfOpts, #kfIn').first()).toBeVisible();
  await go(page, 'learn/s/sum'); await snap(page, 'zz-dojo-sum');
});

test('雑草あてクイズ：○✕がはっきり出る', async ({ page, watch }) => {
  await start(page, watch); await go(page, 'learn/g/weed');
  const seen = new Set();
  for (let i = 0; i < 10; i++) {
    await page.locator('[data-qi]').nth(i % 2).click();
    const v = await page.locator('.vd b').textContent(); seen.add(v);
    await expect(page.locator('.vd')).toBeInViewport();
    await expect(page.locator('.opt.mk.ok')).toHaveCount(1); await expect(page.locator('.opt.mk.ng')).toHaveCount(v === '正解' ? 0 : 1);
    await snap(page, `zz-weed-${v === '正解' ? 'ok' : 'ng'}`);
    await page.click('#qzNext');
  }
  expect(seen.size).toBeGreaterThan(0); await expect(page.locator('h2').first()).toContainText('雑草あてクイズ');
});

test('農場：品種のちがう授精は受精卵移植、初妊牛は品種を選べる', async ({ page, watch }) => {
  await start(page, watch);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('shiryo.v1')); s.farm.xp = 999999; s.farm.lp = 99999; s.farm.fac = s.farm.fac || {}; s.farm.fac['barn-m'] = '2026-01-01'; localStorage.setItem('shiryo.v1', JSON.stringify(s)); });
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); await clear(page);
  const r = await page.evaluate(() => ({ jer: FARM_DEV.calfOf('hol', 'S06', false), bs: FARM_DEV.calfOf('hol', 'S07', true), hol: FARM_DEV.calfOf('hol', 'S01', false), red: FARM_DEV.calfOf('hol', 'S08', false), own: FARM_DEV.calfOf('jer', 'S01', true), jj: FARM_DEV.calfOf('jer', 'S06', false), f1: FARM_DEV.calfOf('hol', 'S04', false) }));
  expect(r.jer).toMatchObject({ et: true, breed: 'jer', kin: false, rcp: '母牛' }); expect(r.bs).toMatchObject({ et: true, breed: 'bs', kin: false });
  expect(r.hol).toMatchObject({ et: false, breed: 'hol', kin: true }); expect(r.red.et).toBe(false);
  expect(r.own).toMatchObject({ et: false, sire: 'S06', breed: 'jer', kin: true }); expect(r.jj).toMatchObject({ et: false, breed: 'jer' }); expect(r.f1).toMatchObject({ et: false, breed: 'f1' });
  await go(page, 'farm/breed/herd'); await expect(page.locator('[data-et="S06"]')).toBeVisible(); await expect(page.locator('[data-et="S01"]')).toHaveCount(0);
  await page.locator('[data-et="S06"]').scrollIntoViewIfNeeded(); await snap(page, 'zz-breed');
  await go(page, 'farm/herd'); await page.selectOption('#hbr', 'jer'); await expect(page.locator('#hbuy')).toHaveText('250LPで導入する');
  await page.locator('#hbuy').scrollIntoViewIfNeeded(); await snap(page, 'zz-herd');
  await page.click('#hbuy'); await page.locator('.askbox button.pri, dialog[open] button.pri').first().click(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => FARM_DEV.f.herd.filter(c => c.breed === 'jer' && c.preg > 0).length)).toBe(1);
});
