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
  'farm/swap/cow', 'farm/swap/tonari', 'farm/play', 'farm/pasture', 'farm/subsidy', 'farm/corp', 'farm/report', 'farm/honors', 'farm/items', 'farm/zukan', 'farm/card',
  'farm/rec', 'farm/set', 'farm/news'];
const LEARN = ['learn', 'learn/g', 'learn/g/machine/zukan', 'learn/weeds', 'learn/b', 'learn/k', 'learn/a'];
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

// お隣さん（いちマス）：いちマスのサーバーの代わりに、テストの中で同じ決まりの窓口を立てて確かめる
// （署名の検証・受け取ったときの効き目・堆肥を届けたときの効き目・別の鍵で登録されていたときの案内）
const { webcrypto } = require('crypto');
const TN = 'https://ichigo.tochigitfruits.workers.dev';
function b64u2buf(s) { return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }
async function tnMock(page, opt) {
  const S = { key: null, calls: [], bad: [], taken: !!opt.taken, sent: [], inbox: [
    { id: 'Taaaaaaaa1', fr: 'I-XY34EF', fn: 'テスト園', k: 'ichigo', d: Date.now() - 864e5, exp: Date.now() + 13 * 864e5 },
    { id: 'Taaaaaaaa2', fr: 'I-XY34EF', fn: 'テスト園', k: 'aisatsu', d: Date.now() - 864e5, exp: Date.now() + 13 * 864e5 },
    { id: 'Taaaaaaaa3', fr: 'I-XY34EF', fn: 'テスト園', k: 'inawara', d: Date.now() - 864e5, exp: Date.now() + 13 * 864e5 }] };
  await page.route(TN + '/**', async route => {
    const req = route.request(); const u = new URL(req.url()); const body = req.postData() || '';
    const h = req.headers(); const p = u.pathname; S.calls.push(p);
    const res = (st, o) => route.fulfill({ status: st, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(Object.assign({ now: Date.now() }, o)) });
    if (h['x-farm-app'] !== 'ushi') S.bad.push(`${p}：X-Farm-App が ${h['x-farm-app']}`);
    const j = body ? JSON.parse(body) : {};
    if (p === '/v1/tonari/hello') { if (S.taken) return res(409, { ok: false, error: 'taken', msg: 'このIDは別の鍵で登録されています', code: 'U-' + h['x-farm-id'] }); S.key = j.p; }
    if (!S.key) return res(401, { ok: false, error: 'unknown', msg: 'まだ登録されていません' });
    try {
      const key = await webcrypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: S.key.x, y: S.key.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const ok = await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64u2buf(h['x-farm-sig'] || ''), new TextEncoder().encode(`POST\n${p}\n${h['x-farm-time']}\n${body}`));
      if (!ok) { S.bad.push(`${p}：署名が合わない`); return res(401, { ok: false, error: 'sig', msg: '署名が正しくありません' }); }
    } catch (e) { S.bad.push(`${p}：署名を確かめられない ${e.message}`); return res(401, { ok: false, error: 'sig', msg: '署名が正しくありません' }); }
    const code = 'U-' + h['x-farm-id'];
    if (p === '/v1/tonari/hello') return res(200, { ok: true, code });
    if (p === '/v1/tonari/sync') return res(200, { ok: true, code, max: 3, maxReq: 5, links: [{ code: 'I-XY34EF', n: 'テスト園', lv: 4, ti: '見習い', app: 'ichigo' }],
      reqIn: [{ code: 'I-QQ11', n: '申し込み園', lv: 2, ti: '', app: 'ichigo' }], reqOut: [], inbox: S.inbox, sent: S.sent, next: {},
      kinds: [{ k: 'taihi', label: '堆肥', to: 'ichigo', gap: 7, hold: 14 }, { k: 'aisatsu', label: 'あいさつ', to: '*', gap: 7, hold: 14 }],
      recv: [{ k: 'ichigo', label: 'いちご' }, { k: 'aisatsu', label: 'あいさつ' }], apps: [{ app: 'ichigo', pre: 'I', label: 'いちご指導マスター' }, { app: 'ushi', pre: 'U', label: '牛指導マスター' }] });
    if (p === '/v1/tonari/take') { const it = S.inbox.find(x => x.id === j.id); if (!it) return res(404, { ok: false, error: 'gone', msg: '受け取り済みです' }); S.inbox = S.inbox.filter(x => x !== it); return res(200, { ok: true, k: it.k, fr: it.fr, fn: it.fn }); }
    if (p === '/v1/tonari/send') { if (!/^T[A-Za-z0-9]{8,24}$/.test(j.id)) S.bad.push(`send：id の形が違う ${j.id}`); S.sent.push({ id: j.id, to: j.to, k: j.k, st: 'wait', d: Date.now() }); return res(200, { ok: true }); }
    return res(200, { ok: true });
  });
  return S;
}
const ev = page => page.evaluate(() => { const f = JSON.parse(localStorage.getItem('shiryo.v1') || '{}').farm || {}; return { fam: f.ev && f.ev.fam, gw: f.ev && f.ev.gw }; });
test.describe('お隣さん（いちマス）', () => {
  test.use(VIEWPORTS.find(v => v.name.includes('390')).use);
  test('お隣さん：受け取り・届ける・署名', async ({ page, watch }) => {
    test.setTimeout(180000);
    await start(page, watch); await grow(page, watch);
    const S = await tnMock(page, {});
    await go(page, watch, 'farm/swap/tonari'); await page.waitForTimeout(1500);
    const t = await page.locator('#view').innerText();
    if (!/U-[A-Z0-9]+/.test(t)) watch.add('お隣さん', `自分のお隣さんコードが出ない：${t.slice(0, 200)}`);
    if (!/テスト園/.test(t) || !/申し込み園/.test(t)) watch.add('お隣さん', 'お隣さん・届いた申し込みが出ない');
    const e0 = await ev(page);
    await page.locator('[data-tk="Taaaaaaaa1"]').click(); await page.waitForTimeout(800);
    const e1 = await ev(page);
    if (e1.fam !== Math.min(100, e0.fam + 2)) watch.add('お隣さん', `いちごを受け取っても家族のゆとりが +2 にならない（${e0.fam}→${e1.fam}）`);
    await page.locator('[data-tk="Taaaaaaaa3"]').click(); await page.waitForTimeout(800);
    const e2 = await ev(page);
    if (e2.fam !== e1.fam || e2.gw !== e1.gw) watch.add('お隣さん', '知らない届けもので数値が変わった');
    await page.locator('[data-snd="taihi"]').first().click(); await page.locator('.askov [data-a="1"]').click(); await page.waitForTimeout(1500);
    const e3 = await ev(page);
    if (e3.gw !== Math.min(100, e2.gw + 1)) watch.add('お隣さん', `堆肥を届けても地域の信頼が +1 にならない（${e2.gw}→${e3.gw}）`);
    if (!S.sent.some(x => x.k === 'taihi' && x.to === 'I-XY34EF')) watch.add('お隣さん', '堆肥が窓口に届いていない');
    if (S.bad.length) watch.add('お隣さん', S.bad.join('／'));
    if (!S.calls.includes('/v1/tonari/hello') || !S.calls.includes('/v1/tonari/sync')) watch.add('お隣さん', `hello・sync が呼ばれていない：${S.calls.join(',')}`);
    await checkLayout(page, '#farm/swap/tonari・お隣さんあり・スマホ（390）', { mobile: true });
    await shot(page, 'farm/swap/tonari・お隣さんあり');
  });
  test('お隣さん：別の鍵で登録されているとき', async ({ page, watch }) => {
    test.setTimeout(120000);
    await start(page, watch);
    await tnMock(page, { taken: true });
    await go(page, watch, 'farm/swap/tonari'); await page.waitForTimeout(1500);
    const t = await page.locator('#view').innerText();
    if (!/別の鍵で登録されています/.test(t) || !/U-[A-Z0-9]+/.test(t)) watch.add('お隣さん', `409 のときの案内が出ない：${t.slice(0, 200)}`);
  });
});
