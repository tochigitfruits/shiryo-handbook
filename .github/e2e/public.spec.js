// 公開中のページ（GitHub Pages）を開いて確かめる（オンライン交流への通信は止めている）
const { test, expect, expectNotStuck, settleServiceWorker, safeEval, checkServedFiles } = require('./harness');
const ROOT = require('path').resolve(__dirname, '..', '..');
test.use({ siteOrigin: 'https://tochigitfruits.github.io' });

test('公開ページ：牛指導マスター', async ({ page, watch }) => {
  const res = await page.goto('https://tochigitfruits.github.io/shiryo-handbook/', { waitUntil: 'load' });
  expect(res && res.status(), '公開ページが開ける').toBeLessThan(400);
  await checkServedFiles(page, watch, ROOT);
  await expect(page).toHaveTitle(/牛指導マスター/);
  await expectNotStuck(page, watch, '読み込み中…', 20000);
  await settleServiceWorker(page, watch, { required: true });
  const agree = page.locator('#agree');
  if (await agree.isVisible().catch(() => false)) await agree.click();
  await expect(page.locator('.tabs a[data-tab="farm"]')).toBeVisible();
  for (const r of ['farm', 'ask', 'sub', 'lib', 'learn']) {
    watch.st.action = `#${r} を開いた`;
    await safeEval(page, x => { location.hash = '#' + x; }, r);
    await page.waitForTimeout(500);
    const t = await safeEval(page, () => { const v = document.querySelector('#view'); return v ? v.innerText.trim() : ''; });
    if (t.length < 20 || /データを読み込めませんでした/.test(t)) watch.add('画面が空', `#${r}：${t.slice(0, 120)}`);
  }
});
