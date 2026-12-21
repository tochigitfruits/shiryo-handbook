// 農場の奥の画面（お世話・相談・交流・設備・共進会・肥育・図鑑など）と、学ぶの図鑑・道場を、
// スマホの幅で開いて表示崩れ・例外・おかしな文字（NaN など）を探す（牛指導マスター）
// 見つけたことはテストの失敗にはせず、「見つかった点」として結果に載せる
// オンライン交流（Cloudflare Workers）への通信はテストでは止めている（書き込みをしないため）
const { test, freshGoto, expectNotStuck, settleServiceWorker, safeEval, checkLayout, shot, explore, VIEWPORTS } = require('./harness');
test.use({ soft: true });

async function finishTour(page) {
  for (let k = 0; k < 60 && await page.locator('.tourov').count(); k++) { await page.locator('.tourov [data-t="next"]').click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(100); }
  await page.evaluate(() => document.querySelectorAll('.tourov').forEach(e => e.remove())).catch(() => {});
}
// 全画面のお知らせ（.annov など）が重なっていたら、閉じるボタンを順に押す
async function closeOverlays(page) {
  for (let k = 0; k < 30; k++) {
    const b = page.locator('.annov button, .ov button.pri, dialog[open] button').first();
    if (!(await b.count())) break;
    await b.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(150);
  }
}
async function start(page, watch) {
  await freshGoto(page, '/');
  await expectNotStuck(page, watch, '読み込み中…', 20000);
  await settleServiceWorker(page, watch);
  await expectNotStuck(page, watch, '読み込み中…', 10000);
  const agree = page.locator('#agree');
  if (await agree.isVisible().catch(() => false)) { watch.st.action = '「使い始める」を押した'; await agree.click(); }
  await page.locator('.tabs a[data-tab="farm"]').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800); await finishTour(page); await closeOverlays(page);
}
async function go(page, watch, route) {
  watch.st.action = `#${route} を開いた`;
  await safeEval(page, r => { location.hash = '#' + r; }, route);
  await page.waitForTimeout(700);
  await finishTour(page); await closeOverlays(page);
  const t = (await page.locator('#view').evaluate(e => e.innerText.trim()).catch(() => '')) || '';
  if (/データを読み込めませんでした/.test(t)) watch.add('データの読み込み失敗', `#${route}：${t.slice(0, 200)}`);
  return t;
}
// 育った牧場にする（Lvを上げ、ポイントを足し、肥育牛舎を持たせる）。保存データを書き換えて開き直す
async function grow(page, watch) {
  watch.st.action = '牧場を育てた状態にした';
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('shiryo.v1') || '{}'); const f = s.farm; if (!f) return;
    f.xp = 999999; f.lp = 99999; f.fac = f.fac || {}; const d = new Date().toISOString().slice(0, 10);
    ['feedlot-s', 'barn-m', 'tractor', 'rollbaler-s', 'mixer-s', 'bucket-milker', 'pipeline', 'compost-shed', 'fan', 'tool-brush', 'tool-clipper'].forEach(k => { if (!f.fac[k]) f.fac[k] = d; });
    localStorage.setItem('shiryo.v1', JSON.stringify(s));
  });
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); await finishTour(page); await closeOverlays(page);
}

const FARM = ['farm', 'farm/care', 'farm/consult', 'farm/map', 'farm/herd', 'farm/breed/herd', 'farm/breed/main', 'farm/feed', 'farm/shop',
  'farm/maint', 'farm/field', 'farm/show', 'farm/fat', 'farm/fat/r', 'farm/swap', 'farm/swap/p', 'farm/swap/present', 'farm/swap/help', 'farm/swap/lend',
  'farm/swap/cow', 'farm/play', 'farm/pasture', 'farm/subsidy', 'farm/corp', 'farm/report', 'farm/honors', 'farm/items', 'farm/zukan', 'farm/card',
  'farm/rec', 'farm/set', 'farm/news'];
const LEARN = ['learn', 'learn/g', 'learn/g/machine/zukan', 'learn/weeds', 'learn/b', 'learn/k'];
const SMALL = VIEWPORTS.filter(v => /320|390/.test(v.name));

for (const vp of SMALL) {
  test.describe(`農場の奥：${vp.name}`, () => {
    test.use(vp.use);
    test(`農場の奥の画面・始めたばかり・${vp.name}`, async ({ page, watch }) => {
      test.setTimeout(420000);
      await start(page, watch);
      for (const r of [...FARM, ...LEARN]) {
        const t = await go(page, watch, r);
        if (t.length < 20) watch.add('画面が空', `#${r} を開いても画面がほとんど空です（${t.length} 文字）`);
        await checkLayout(page, `#${r}・始めたばかり・${vp.name}`, { mobile: vp.mobile });
        if (vp.name.includes('390')) await shot(page, `${r}・始めたばかり・${vp.name}`);
      }
    });
    test(`農場の奥の画面・育った牧場・${vp.name}`, async ({ page, watch }) => {
      test.setTimeout(420000);
      await start(page, watch); await grow(page, watch);
      for (const r of FARM) {
        await go(page, watch, r);
        await checkLayout(page, `#${r}・育った牧場・${vp.name}`, { mobile: vp.mobile });
        if (vp.name.includes('390')) await shot(page, `${r}・育った牧場・${vp.name}`);
      }
    });
  });
}

// 押して確かめる（スマホ 390）：部品を順に押して、例外が出ないか
test.describe('農場の奥：押して確かめる', () => {
  test.use(VIEWPORTS.find(v => v.name.includes('390')).use);
  for (const group of [['farm/consult', 'farm/care', 'farm/play'], ['farm/shop', 'farm/maint', 'farm/items'], ['farm/fat', 'farm/show', 'farm/breed/herd'],
    ['farm/swap', 'farm/subsidy', 'farm/corp'], ['learn/g/machine/zukan', 'learn/weeds', 'learn/b']]) {
    test(`押して確かめる：${group.join('・')}`, async ({ page, watch }) => {
      test.setTimeout(420000);
      await start(page, watch); await grow(page, watch);
      for (const r of group) {
        await go(page, watch, r);
        const key = `#${r}`;
        await explore(page, watch, {
          name: key, maxClicks: 18, maxRestores: 12,
          stateKey: async pg => pg.evaluate(() => location.hash || '#farm'),
          restore: async pg => { await pg.evaluate(x => { location.hash = x; }, key); await pg.waitForTimeout(300); },
          afterClick: async pg => { await finishTour(pg); await closeOverlays(pg); return false; },
        });
      }
    });
  }
});
