// いろいろな画面の幅・入力・オフライン・再読み込みで動かして、表示崩れや不具合の疑いを探す（牛指導マスター）
// ここで見つけたことはテストの失敗にはせず、「見つかった点」として結果に載せる
// オンライン交流（Cloudflare Workers）への通信はテストでは止めている（書き込みをしないため）
const { test, expect, freshGoto, expectNotStuck, settleServiceWorker, safeEval, checkLayout, shot, tryInputs, corruptStorage, note, VIEWPORTS } = require('./harness');
test.use({ soft: true });

async function start(page, watch) {
  await freshGoto(page, '/');
  await expectNotStuck(page, watch, '読み込み中…', 20000);
  await settleServiceWorker(page, watch);
  await expectNotStuck(page, watch, '読み込み中…', 10000);
  const agree = page.locator('#agree');
  if (await agree.isVisible().catch(() => false)) { watch.st.action = '「使い始める」を押した'; await agree.click(); }
  await page.locator('.tabs a[data-tab="farm"]').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
}
async function finishTour(page) {
  for (let k = 0; k < 60 && await page.locator('.tourov').count(); k++) { await page.locator('.tourov [data-t="next"]').click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(100); }
  await page.evaluate(() => document.querySelectorAll('.tourov').forEach(e => e.remove())).catch(() => {});
}
async function go(page, watch, route) {
  watch.st.action = `#${route} を開いた`;
  await safeEval(page, r => { location.hash = '#' + r; }, route);
  await page.waitForTimeout(600);
  await finishTour(page);
  return (await page.locator('#view').evaluate(e => e.innerText.trim()).catch(() => '')) || '';
}
const ROUTES = ['farm', 'ask', 'sub', 'sub/sim', 'sub/diag', 'lib', 'lib/var', 'learn', 'learn/k', 'about'];

for (const vp of VIEWPORTS) {
  test.describe(`画面の幅：${vp.name}`, () => {
    test.use(vp.use);
    test(`表示の確認：牛指導マスター・${vp.name}`, async ({ page, watch }) => {
      await start(page, watch);
      for (const r of ROUTES) {
        await go(page, watch, r);
        await checkLayout(page, `#${r}・${vp.name}`, { mobile: vp.mobile });
        await shot(page, `${r}・${vp.name}`);
      }
    });
  });
}

test('入力の境界値：交付金の計算・診断', async ({ page, watch }) => {
  await start(page, watch);
  for (const r of ['sub/sim', 'sub/diag', 'sub/next', 'lib/sehi', 'learn/b']) {
    await go(page, watch, r);
    const n = await tryInputs(page, watch, { name: `#${r}`, root: '#view' });
    if (n) await checkLayout(page, `#${r}・ふつうでない値を入れたあと`, { root: '#view' });
  }
});

test('オフラインで使う', async ({ page, context, watch }) => {
  await start(page, watch);
  const sw = await settleServiceWorker(page, watch);
  // オンラインのうちに各画面を一度開いておく（ふつうの使い方と同じ）
  for (const r of ROUTES) await go(page, watch, r);
  watch.st.action = 'ネットを切って開き直した';
  const n0 = watch.issues.length;
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' }).catch(e => note('bug', 'オフラインで開けない', `ネットを切って開き直すと読み込めません（Service Worker：${sw}）：${String(e.message).split('\n')[0]}`, 'オフライン'));
  await page.waitForTimeout(1500);
  const bad = [];
  for (const r of ROUTES) {
    const t = await go(page, watch, r).catch(() => '');
    if (/データを読み込めませんでした/.test(t) || t.length < 20) bad.push(`#${r}`);
  }
  if (bad.length) note('bug', 'オフラインで出ない画面', `ネットを切ると、${bad.join('、')} が出ません（一度開いた画面です）`, 'オフライン');
  await shot(page, 'オフライン・about');
  // 切れているあいだの読み込み失敗は当然なので、問題としては数えない
  watch.issues.splice(n0).filter(i => i.kind !== '読み込み失敗').forEach(i => watch.issues.push(i));
  await context.setOffline(false);
});

test('再読み込み・戻る・保存データ', async ({ page, watch }) => {
  await start(page, watch);
  const wrong = [];
  for (const r of ['ask', 'sub/sim', 'lib/var', 'learn/k']) {
    await go(page, watch, r);
    watch.st.action = `#${r} で再読み込みした`;
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1200); await finishTour(page);
    const h = await page.evaluate(() => location.hash);
    const t = await page.locator('#view').evaluate(e => e.innerText.trim().length).catch(() => 0);
    if (h !== `#${r}` || t < 20) wrong.push(`#${r}（再読み込み後：${h || 'なし'}、${t} 文字）`);
  }
  if (wrong.length) note('bug', '再読み込みで同じ画面に戻らない', wrong.join('、'), '再読み込み');
  // ブラウザの「戻る」
  await go(page, watch, 'farm'); await go(page, watch, 'lib'); await go(page, watch, 'lib/var');
  watch.st.action = 'ブラウザの「戻る」を押した';
  await page.goBack().catch(() => {}); await page.waitForTimeout(600);
  const h1 = await page.evaluate(() => location.hash);
  if (h1 !== '#lib') note('ux', '「戻る」で前の画面に戻らない', `資料→品種と開いてから「戻る」を押すと ${h1 || '最初の画面'} になります`, '戻る');
  // 端末に残したデータを壊して開き直す
  watch.st.action = '保存データを壊して開き直した';
  const k = await corruptStorage(page);
  await freshGoto(page, '/'); await page.waitForTimeout(2500);
  const t = await page.locator('#view').evaluate(e => e.innerText.trim().length).catch(() => 0);
  const tabs = await page.locator('.tabs a[data-tab="farm"]').isVisible().catch(() => false);
  if (t < 20 && !tabs) note('bug', '保存データが壊れると開けない', `端末に残したデータ（${k} 件）が壊れていると、画面がほとんど空になります`, '保存データ');
  await shot(page, '保存データを壊したあと');
});
