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

test.use({ viewport: { width: 390, height: 3200 } });
for (const [n, rs] of [['a', ['sub', 'sub/next', 'sub/p/kojo-shiryo', 'sub/p/hata-shiryo', 'sub/p/sanchi-ikusei', 'sub/p/sanchi']], ['b', ['ask/c/c06', 'ask/c/kr01', 'ask/c/kr02', 'ask/c/kr03', 'ask/c/kr04', 'ask/c/c02', 'about']]]) test('写真' + n, async ({ page, watch }) => {
  await start(page, watch);
  for (const r of rs) { await go(page, watch, r); await shot(page, 'zz-' + r); }
  if (n === 'a') { await go(page, watch, 'sub/sim'); await page.click('[data-year="R9"]'); await page.selectOption('[data-p="lines.0.crop"]', 'perSown'); await page.waitForTimeout(300); await page.check('[data-c="lines.0.high"]'); await page.waitForTimeout(300); await shot(page, 'zz-sim'); }
});
