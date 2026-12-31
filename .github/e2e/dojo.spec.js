// 交付金マスター道場の出題と採点、雑草の問題の正誤表示、人工授精師道場、品種のちがう授精（受精卵移植）と初妊牛の品種選びを確かめる（牛指導マスター）
const { test, expect, freshGoto, expectNotStuck, settleServiceWorker, safeEval, shot } = require('./harness');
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
 
  // 間違いは最後に置く（あとで同じ要点に2回続けて正解すると「克服」になり、復習ノートの練習ボタンが消えるため）
  for (const [lv, wrongs] of [[1, 0], [5, 3], [10, 0], [9, 1]]) {
    await go(page, `learn/s/lv/${lv}`); await page.click('#kfTest');
    for (let i = 0; i < 10; i++) {
      await expect(page.locator('.progress')).toContainText(`${i + 1} / 10`);
      const q = await page.evaluate(() => { const c = KOFU_UI.cur(); return { t: c.type || 'c', ans: c.ans, n: (c.opts || []).length }; });
      const miss = i >= 10 - wrongs;
      if (q.t === 'n') { await page.fill('#kfIn', String(miss ? q.ans + 1 : q.ans)); await page.click('#kfGo'); }
      else { expect(q.n).toBe(4); await page.click(`#kfOpts [data-k="${miss ? (q.ans + 1) % 4 : q.ans}"]`); }
      await expect(page.locator('.vd b')).toHaveText(miss ? '不正解' : '正解'); await expect(page.locator('.vd')).toBeInViewport();
     
      await page.click('#kfNx');
    }
    await expect(page.locator('.bk-res')).toContainText(`${10 - wrongs} / 10問 正解`);
    await expect(page.locator('.bk-res h2')).toContainText(wrongs > 2 ? 'もう一歩' : '合格');
   
  }
  await go(page, 'learn/s'); await page.waitForTimeout(200);
  const b = await page.evaluate(() => JSON.parse(localStorage.getItem('shiryo.v1')).kofu); expect(b.n).toBe(40); expect(b.ok).toBe(36);
  await go(page, 'learn/s/note'); await page.locator('[data-key]').first().click(); await expect(page.locator('#kfOpts, #kfIn').first()).toBeVisible();
  await go(page, 'learn/s/sum');
});

test('雑草あてクイズ：○✕がはっきり出る', async ({ page, watch }) => {
  await start(page, watch); await go(page, 'learn/g/weed');
  const seen = new Set();
  for (let i = 0; i < 10; i++) {
    await page.locator('[data-qi]').nth(i % 2).click();
    const v = await page.locator('.vd b').textContent(); seen.add(v);
    await expect(page.locator('.vd')).toBeInViewport();
    await expect(page.locator('.opt.mk.ok')).toHaveCount(1); await expect(page.locator('.opt.mk.ng')).toHaveCount(v === '正解' ? 0 : 1);
   
    await page.click('#qzNext');
  }
  expect(seen.size).toBeGreaterThan(0); await expect(page.locator('h2').first()).toContainText('雑草あてクイズ');
});

test('農場：品種のちがう授精は受精卵移植、初妊牛は品種を選べる', async ({ page, watch }) => {
  await start(page, watch);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('shiryo.v1')); s.farm.xp = 999999; s.farm.lp = 99999; s.farm.fac = s.farm.fac || {}; s.farm.fac['barn-m'] = '2026-01-01'; s.jusei = { v: 1, pass: { 8: 1, 13: 1 } }; localStorage.setItem('shiryo.v1', JSON.stringify(s)); });
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); await clear(page);
  const r = await page.evaluate(() => ({ jer: FARM_DEV.calfOf('hol', 'S06', false), bs: FARM_DEV.calfOf('hol', 'S07', true), hol: FARM_DEV.calfOf('hol', 'S01', false), red: FARM_DEV.calfOf('hol', 'S08', false), own: FARM_DEV.calfOf('jer', 'S01', true), jj: FARM_DEV.calfOf('jer', 'S06', false), f1: FARM_DEV.calfOf('hol', 'S04', false) }));
  expect(r.jer).toMatchObject({ et: true, breed: 'jer', kin: false, rcp: '母牛' }); expect(r.bs).toMatchObject({ et: true, breed: 'bs', kin: false });
  expect(r.hol).toMatchObject({ et: false, breed: 'hol', kin: true }); expect(r.red.et).toBe(false);
  expect(r.own).toMatchObject({ et: false, sire: 'S06', breed: 'jer', kin: true }); expect(r.jj).toMatchObject({ et: false, breed: 'jer' }); expect(r.f1).toMatchObject({ et: false, breed: 'f1' });
  await go(page, 'farm/breed/herd'); await expect(page.locator('[data-et="S06"]')).toBeVisible(); await expect(page.locator('[data-et="S01"]')).toHaveCount(0);
  await page.locator('[data-et="S06"]').scrollIntoViewIfNeeded();
  await go(page, 'farm/herd'); await page.selectOption('#hbr', 'jer'); await expect(page.locator('#hbuy')).toHaveText('250LPで導入する');
  await page.locator('#hbuy').scrollIntoViewIfNeeded();
  await page.click('#hbuy'); await page.locator('.askbox button.pri, dialog[open] button.pri').first().click(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => FARM_DEV.f.herd.filter(c => c.breed === 'jer' && c.preg > 0).length)).toBe(1);
});

/* 人工授精師道場 */
async function run(page, lv, n, wrongs) {
  await go(page, `learn/a/lv/${lv}`); await page.click('#jsTest');
  for (let i = 0; i < n; i++) {
    await expect(page.locator('.progress')).toContainText(`${i + 1} / ${n}`);
    const q = await page.evaluate(() => { const c = JUSEI_UI.cur(); return { ans: c.ans, n: c.opts.length }; });
    expect(q.n).toBe(4); const miss = i < wrongs;
    await page.click(`#jsOpts [data-k="${miss ? (q.ans + 1) % 4 : q.ans}"]`);
    await expect(page.locator('.vd b')).toHaveText(miss ? '不正解' : '正解'); await expect(page.locator('.vd')).toBeInViewport();
    await page.click('#jsNx');
  }
  await expect(page.locator('.bk-res')).toContainText(`${n - wrongs} / ${n}問 正解`);
}
const prep = async (page, extra) => {
  await page.evaluate(x => { const s = JSON.parse(localStorage.getItem('shiryo.v1')); s.farm.xp = 999999; s.farm.lp = 99999; s.farm.fac = s.farm.fac || {}; s.farm.fac['barn-m'] = '2026-01-01'; Object.assign(s.farm, x || {}); localStorage.setItem('shiryo.v1', JSON.stringify(s)); }, extra);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); await clear(page);
};
const HERDS = () => ({ jer: FARM_DEV.calfOf('hol', 'S06', false), bs: FARM_DEV.calfOf('hol', 'S07', true), jj: FARM_DEV.calfOf('jer', 'S06', true), jh: FARM_DEV.calfOf('jer', 'S01', true), f1: FARM_DEV.calfOf('hol', 'S04', false) });

test('人工授精師道場：2つの修業試験に合格すると、農場で受精卵移植が使える', async ({ page, watch }) => {
  await start(page, watch); await prep(page);
  // 合格前：品種のちがう乳用種は選べず、理由と行き先が出る。授精は同じ品種の種雄牛で進む
  let r = await page.evaluate(HERDS);
  expect(r.jer).toMatchObject({ et: false, breed: 'hol', sire: 'S01' }); expect(r.bs).toMatchObject({ et: false, breed: 'hol', sire: 'S01' });
  expect(r.jj).toMatchObject({ et: false, breed: 'jer', sire: 'S06' }); expect(r.jh).toMatchObject({ et: false, breed: 'jer', sire: 'S06' }); expect(r.f1).toMatchObject({ et: false, breed: 'f1' });
  await go(page, 'farm/breed/herd');
  await expect(page.locator('#etLock')).toContainText('受精卵移植まで行える免許'); await expect(page.locator('[data-etlock="S06"]')).toBeVisible();
  await expect(page.locator('[data-s="S06"]')).toHaveCount(0); await expect(page.locator('[data-s="S01"]')).toBeVisible();
  await page.click('#etLock a[href="#learn/a"]'); await expect(page.locator('h2')).toContainText('人工授精師道場'); await expect(page.locator('#jsEt')).toContainText('まだ使えません');
  // 受精卵移植の修業試験は、人工授精の修業試験のあと
  await go(page, 'learn/a/lv/13'); await expect(page.locator('#jsLock')).toBeVisible(); await expect(page.locator('#jsTest')).toHaveCount(0);
  await run(page, 1, 10, 0); await expect(page.locator('.bk-res h2')).toContainText('合格');
  await run(page, 8, 20, 5); await expect(page.locator('.bk-res h2')).toContainText('もう一歩');
  await run(page, 8, 20, 4); await expect(page.locator('.bk-res h2')).toContainText('人工授精の修業試験 合格'); await expect(page.locator('#jsOpen')).toHaveCount(0);
  expect((await page.evaluate(HERDS)).jer.et).toBe(false);
  await run(page, 13, 20, 0); await expect(page.locator('#jsOpen')).toContainText('受精卵移植が使えるようになりました');
  // 合格後
  r = await page.evaluate(HERDS); expect(r.jer).toMatchObject({ et: true, breed: 'jer' }); expect(r.bs).toMatchObject({ et: true, breed: 'bs' }); expect(r.jh).toMatchObject({ et: false, breed: 'jer' });
  await go(page, 'farm/breed/herd'); await expect(page.locator('#etLock')).toHaveCount(0); await expect(page.locator('[data-et="S06"]')).toBeVisible(); await page.click('[data-s="S06"]');
  expect(await page.evaluate(() => FARM_DEV.f.sire)).toBe('S06');
  await go(page, 'learn/a/note'); await page.locator('[data-key]').first().click(); await expect(page.locator('#jsOpts')).toBeVisible();
  await go(page, 'learn/a/sum'); await expect(page.locator('h2')).toContainText('要点のまとめ');
  await go(page, 'learn/a/lv/5'); await page.click('#jsPrac'); await page.locator('#jsOpts [data-k]').first().click(); await page.click('#jsStop'); await expect(page.locator('.bk-res')).toContainText('1問');
  const j = await page.evaluate(() => JSON.parse(localStorage.getItem('shiryo.v1')).jusei); expect(j.pass['8']).toBe(1); expect(j.pass['13']).toBe(1); expect(j.n).toBe(71);
});

test('農場：受精卵移植が使えないときも、妊娠中の牛・主役の交配・導入は止まらない', async ({ page, watch }) => {
  await start(page, watch);
  // 前の版で、群の設定がジャージー・主役が受精卵移植で妊娠中のデータ
  await prep(page, { sire: 'S06' });
  await go(page, 'farm/breed/herd'); await expect(page.locator('#etLock')).toContainText('群の設定は');
  const c = await page.evaluate(() => { const f = FARM_DEV.f, F = FARM_DEV.F; f.cow.preg = F.time.gestation - 1; f.cow.bred = { sire: 'S06', sexed: false, ok: true, day: 0, checked: true, et: 1 }; f.cow.dry = true; const n = f.seen.breeds.filter(x => x === 'jer').length, p = f.cow.parity; for (let i = 0; i < 4 && f.cow.parity === p; i++) FARM_DEV.day({ q: 0, buy: [], story: false }); return { n, p, p2: f.cow.parity, seen: f.seen.breeds.includes('jer') }; });
  expect(c.p2).toBe(c.p + 1); expect(c.seen).toBe(true);
  // 主役の交配：ホルスタインは授精でき、ジャージーは選べない
  await page.evaluate(() => { const f = FARM_DEV.f; f.cow.preg = 0; f.cow.bred = null; f.cow.dry = false; f.cow.dim = 100; f.cow.cyc = 21; f.pendingBreed = SH.today(); FARM_DEV.save(); });
  await go(page, 'farm'); await go(page, 'farm/breed/main');
  await expect(page.locator('h2').first()).toContainText('の交配'); await expect(page.locator('[data-etlock="S06"]')).toBeVisible(); await expect(page.locator('[data-s="S06"]')).toHaveCount(0);
  await page.click('[data-s="S01"]'); await page.waitForTimeout(300);
  expect(await page.evaluate(() => FARM_DEV.f.cow.bred && FARM_DEV.f.cow.bred.sire)).toBe('S01');
  // 初妊牛の導入は、これまでどおり品種を選べる
  await go(page, 'farm/herd'); await page.selectOption('#hbr', 'jer'); await expect(page.locator('#hbuy')).toBeEnabled();
  await page.click('#hbuy'); await page.locator('.askbox button.pri, dialog[open] button.pri').first().click(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => FARM_DEV.f.herd.some(c => c.breed === 'jer'))).toBe(true);
  // ジャージーの牛がいれば、群の種雄牛にジャージーを選べる
  await go(page, 'farm/breed/herd'); await expect(page.locator('[data-s="S06"]')).toBeVisible();
});

/* 変更点のお知らせ：ログイン3日以上・1回だけ */
const setFarm = async (page, x, j) => {
  await page.evaluate(([x, j]) => { const s = JSON.parse(localStorage.getItem('shiryo.v1')); Object.assign(s.farm, x); s.farm.ann.seen = s.farm.ann.seen.filter(k => !k.startsWith('upd:')); if (j) s.jusei = j; localStorage.setItem('shiryo.v1', JSON.stringify(s)); }, [x, j]);
  await page.evaluate(() => { location.hash = '#farm'; }); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
};
async function cards(page) {   // 出たカードの見出しを全部集める
  const heads = [];
  for (let k = 0; k < 30 && await page.locator('.annov').count(); k++) { heads.push(await page.locator('#annh').innerText()); await page.waitForTimeout(300); await page.locator('.annbtn').click(); await page.waitForTimeout(150); }
  return heads;
}
const ET_HEAD = '受精卵移植は、試験に受かってからになりました', NEW_HEAD = 'ほかにも、こんなところが変わりました';
test('変更点のお知らせ：ログイン3日以上の人に1回だけ', async ({ page, watch }) => {
  await start(page, watch);
  const day = await page.evaluate(() => SH.today()); const base = { created: '2026-12-20', careDays: 5, tour: 1, lastOpen: day };
  // 2日：出ない
  await setFarm(page, { ...base, loginDays: 2 }); let h = await cards(page); expect(h).not.toContain(ET_HEAD); expect(h).not.toContain(NEW_HEAD);
  // 3日：2枚出る。文面が切れない。読み直しても、もう出ない
  await setFarm(page, { ...base, loginDays: 3 });
  await expect(page.locator('#annh')).toHaveText(ET_HEAD); await expect(page.locator('.annsub')).toContainText('そのまま生まれる'); await expect(page.locator('.annbtn')).toBeInViewport();
  h = await cards(page); expect(h.slice(0, 2)).toEqual([ET_HEAD, NEW_HEAD]);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); h = await cards(page); expect(h).not.toContain(ET_HEAD); expect(h).not.toContain(NEW_HEAD);
  // 前の日までで2日の人が今日開いたら3日目：出る
  await setFarm(page, { ...base, loginDays: 2, lastOpen: '2026-12-20' }); h = await cards(page); expect(h).toContain(ET_HEAD);
  // ログインの記録がない古いデータ：お世話の日数から数えて出る
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('shiryo.v1')); delete s.farm.loginDays; delete s.farm.ann; localStorage.setItem('shiryo.v1', JSON.stringify(s)); });
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); h = await cards(page); expect(h).toContain(ET_HEAD); expect(h).toContain(NEW_HEAD);
  // もう合格している人には、受精卵移植の分は出ない。あとから始めた牧場には出ない
  await setFarm(page, { ...base, loginDays: 9 }, { v: 1, pass: { 8: 1, 13: 1 } }); h = await cards(page); expect(h).not.toContain(ET_HEAD); expect(h).toContain(NEW_HEAD);
  await setFarm(page, { ...base, loginDays: 9, created: '2026-12-28' }, { v: 1 }); h = await cards(page); expect(h).not.toContain(ET_HEAD); expect(h).not.toContain(NEW_HEAD);
});
test('変更点のお知らせ：小さい画面でもボタンが押せる', async ({ page, watch }) => {
  await page.setViewportSize({ width: 320, height: 568 }); await start(page, watch); const day = await page.evaluate(() => SH.today());
  await setFarm(page, { created: '2026-12-20', careDays: 5, tour: 1, lastOpen: day, loginDays: 3 });
  for (const t of [ET_HEAD, NEW_HEAD]) { await expect(page.locator('#annh')).toHaveText(t); await page.waitForTimeout(300); await page.locator('.annbtn').scrollIntoViewIfNeeded(); await expect(page.locator('.annbtn')).toBeInViewport(); await shot(page, `お知らせ_${t === ET_HEAD ? 1 : 2}・スマホ小（320）`); await page.locator('.annbtn').click(); await page.waitForTimeout(150); }
});
