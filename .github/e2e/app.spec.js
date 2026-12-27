// 牛指導マスター（index.html）をリポジトリの中身で開いて、各タブ・各画面を確かめる
// オンライン交流（Cloudflare Workers）への通信はテストでは止めている（書き込みをしないため）
// 開発者向けのページ（admin.html・prompts.html・review.html・dev-*.html）は対象外
const { test, expect, explore, expectNotStuck, settleServiceWorker, freshGoto, safeEval } = require('./harness');

const hashOf = page => page.evaluate(() => (location.hash || '#farm') + (document.querySelector('dialog[open]') ? '|dlg' : ''));

async function start(page, watch) {
  await freshGoto(page, '/');
  await expect(page).toHaveTitle(/牛指導マスター/);
  await expectNotStuck(page, watch, '読み込み中…', 20000);
  await settleServiceWorker(page, watch, { required: true });
  await expectNotStuck(page, watch, '読み込み中…', 10000);
  const agree = page.locator('#agree');
  if (await agree.isVisible().catch(() => false)) { watch.st.action = '「使い始める」を押した'; await agree.click(); }
  await expect(page.locator('.tabs a[data-tab="farm"]')).toBeVisible();
}
async function go(page, watch, route) {
  watch.st.action = `#${route} を開いた`;
  await safeEval(page, r => { location.hash = '#' + r; }, route);
  await page.waitForTimeout(500);
  const t = await page.locator('#view').evaluate(e => e.innerText.trim()).catch(() => '');
  if (/データを読み込めませんでした/.test(t)) watch.add('データの読み込み失敗', `#${route}：${t.slice(0, 200)}`);
  else if (t.length < 20) watch.add('画面が空', `#${route} を開いても画面がほとんど空です（${t.length} 文字）`);
}

test('起動・同意・オフライン対応', async ({ page, watch }) => {
  await start(page, watch);
  await expect(page.locator('#asof'), '情報の基準日が表示される').not.toBeEmpty();
  await go(page, watch, 'farm');
});

// 農場の「画面の案内」（.tourov の重ね表示）が出たら、「次へ」で最後まで進めて閉じる（案内そのものも確かめる）
async function finishTour(page, watch) {
  if (!(await page.locator('.tourov').count())) return false;
  for (let k = 0; k < 60 && await page.locator('.tourov').count(); k++) {
    const step = ((await page.locator('.tourov .tn').textContent().catch(() => '')) || '').trim();
    watch.st.action = `画面の案内で「次へ」を押した（${step}）`;
    await page.locator('.tourov [data-t="next"]').click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(120);
  }
  if (await page.locator('.tourov').count()) {
    watch.add('案内が閉じない', '農場の「画面の案内」が「次へ」を60回押しても閉じません');
    await page.evaluate(() => document.querySelectorAll('.tourov').forEach(e => e.remove()));
  }
  return true;
}

const GROUPS = [
  ['農場', ['farm']],
  ['聞かれた', ['ask']],
  ['交付金', ['sub', 'sub/sim', 'sub/diag', 'sub/next']],
  ['資料', ['lib', 'lib/var', 'lib/sehi']],
  ['学ぶ', ['learn', 'learn/k', 'learn/b', 'learn/weeds']],
  ['交付金マスター道場', ['learn/s', 'learn/s/lv/9', 'learn/s/sum']],
  ['人工授精師道場', ['learn/a', 'learn/a/lv/3', 'learn/a/lv/13', 'learn/a/sum']],
  ['このアプリについて', ['about']],
];
for (const [name, routes] of GROUPS) {
  test(`タブ：${name}`, async ({ page, watch }) => {
    await start(page, watch);
    for (const r of routes) {
      await go(page, watch, r);
      const key = `#${r}`;
      await explore(page, watch, {
        name: `#${r}`, maxClicks: name === '農場' ? 45 : 25, maxRestores: 25,
        stateKey: async pg => { const h = await hashOf(pg); return h === key ? key : h; },
        restore: async pg => { await pg.evaluate(x => { location.hash = x; }, key); await pg.waitForTimeout(300); },
        afterClick: finishTour,
      });
    }
  });
}
