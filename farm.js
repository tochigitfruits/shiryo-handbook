/* 農場・毎日のお世話（FARM_DESIGN.md 第3版）
   app.js が公開する window.APP を使う。設定値は data/farm.json、手当て問題は data/care.json。 */
'use strict';
window.FARM = (() => {
const esc = SH.esc;
let A, D, F, C;                 // APP, データ, farm.json, care.json
const KIDS = !!window.FARM_KIDS;   // 子ども用「とちぎの牧場づくり」：クイズなし・ゲームのポイントで育てる
const BASE = window.FARM_BASE || '';   // 画像などの置き場所（子ども用は別サイトから読む）
const $ = id => document.getElementById(id);
const V = () => document.getElementById('view');
const today = () => SH.today();
/* 牧場の暦：お世話1日で F.time.farmDays 日進む（季節・月の締め・共進会・できごと・表彰に使う）。体調は実際の日数で判定 */
/* 確認と入力は画面内のダイアログで（アプリ内ブラウザでは confirm / prompt が出ないことがあるため） */
function askBox(msg, withInput, def) {
  return new Promise(res => {
    const ov = document.createElement('div'); ov.className = 'askov';
    ov.innerHTML = `<div class="askbox" role="dialog" aria-modal="true"><p>${esc(msg).replace(/\n/g, '<br>')}</p>${withInput ? '<input type="text" class="askin" maxlength="40">' : ''}<div class="row"><button class="btn" data-a="0">やめる</button><button class="btn pri" data-a="1">${withInput ? '決定' : 'はい'}</button></div></div>`;
    document.body.appendChild(ov); const inp = ov.querySelector('.askin'); if (inp) { inp.value = def || ''; setTimeout(() => inp.focus(), 50); }
    const done = v => { ov.remove(); res(v); };
    ov.querySelector('[data-a="0"]').onclick = () => done(withInput ? null : false);
    ov.querySelector('[data-a="1"]').onclick = () => done(withInput ? inp.value : true);
    if (inp) inp.onkeydown = ev => { if (ev.key === 'Enter') done(inp.value); };
  });
}
/* 販売店からの注意：先に必要な設備がないまま買おうとしたとき。止めはしない（それでも買える） */
function dealerWarn(s) {
  return new Promise(res => {
    const need = reqList(s).map(id => (F.shop.find(x => x.id === id) || {}).label || id); const n1 = `「${need[0]}」${need.length > 1 ? (KIDS ? '（か、もっと上のもの）' : '（または、その上位の機種）') : ''}`;
    const ov = document.createElement('div'); ov.className = 'askov';
    ov.innerHTML = `<div class="askbox dealer" role="dialog" aria-modal="true"><div class="row" style="align-items:center;flex-wrap:nowrap;gap:10px;margin-bottom:8px">${pic('dealer', '🧑‍🔧', 'spr md', '販売店')}<b>${KIDS ? 'お店の人から' : '販売店から'}</b></div>
      <p>${KIDS ? `「${esc(s.label)}」は、${esc(n1)}がないと つかえません。いまの牧場には まだありません。` : `「${esc(s.label)}」は、${esc(n1)}がないと使えません。今の牧場には、まだ入っていません。`}<br><b style="color:var(--red)">${KIDS ? 'このまま買っても、それを入れるまで うごかせません。' : 'このまま導入しても、それを入れるまでは動かせません（効果も出ません）。'}</b></p>
      <div class="row"><button class="btn pri" data-a="0">${KIDS ? 'やめておく' : 'やめておく'}</button><button class="btn" data-a="1">${KIDS ? 'それでも買う' : 'それでも買う'}</button></div></div>`;
    document.body.appendChild(ov); ov.querySelector('[data-a="0"]').onclick = () => { ov.remove(); res(false); }; ov.querySelector('[data-a="1"]').onclick = () => { ov.remove(); res(true); };
    setTimeout(() => ov.querySelector('[data-a="0"]').focus(), 50);
  });
}
/* 設備を入れる。先に必要な設備がなければ「置いてあるだけ」（f.wait）にして、効果は出さない。必要な設備が入ったら自動で使えるようにする */
function facAdd(s, used) {
  if (!reqHas(s)) { f.wait = f.wait || {}; f.wait[s.id] = { d: today(), used: used ? 1 : 0 }; return false; }
  f.fac[s.id] = today();
  if (used) { f.used[s.id] = today(); if (MT[s.id]) f.mt[s.id] = { w: TI().usedWear || 35, life: TI().usedLife || 60 }; }
  else { delete f.used[s.id]; if (MT[s.id]) f.mt[s.id] = { w: 0, life: 100 }; }
  return true;
}
function waitSync() {
  if (!f.wait) return; let ch = true;
  while (ch) { ch = false; Object.keys(f.wait).forEach(id => { const s = F.shop.find(x => x.id === id); if (!s) { delete f.wait[id]; return; }
    if (reqHas(s)) { const w = f.wait[id]; delete f.wait[id]; facAdd(s, w.used); f.msg.push(`${s.label}が${KIDS ? 'つかえる' : '使える'}ようになりました`); ch = true; } }); }
}
const waiting = id => !!(f.wait && f.wait[id]) || !!(f.lent && f.lent[id]);     // 先に必要な設備の待ち・提携牧場に貸し出し中
const askOk = msg => askBox(msg, false); const askText = (msg, def) => askBox(msg, true, def);
const fToday = () => (f && f.cal ? SH.addDays(f.cal.base, f.cal.d) : today());
function calLabel() { const t = fToday(); return `牧場の暦 ${Number(t.slice(0, 4)) - Number(f.cal.base.slice(0, 4)) + 1}年目 ${mon(t)}月`; }
const rnd = Math.random;
const gwUp = v => v > 0 ? Math.max(1, Math.round(v / 2)) : v;   // 地域の信頼は上がり幅を半分に（できごとが増えたため）
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r1 = x => Math.round(x * 10) / 10;
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const hash = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const uid = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const ym = d => d.slice(0, 7);
const mon = d => Number(d.slice(5, 7));
const STK = ['calf', 'heifer', 'preg', 'milker', 'elite'];
const STN = ['子牛', '育成牛', '初妊牛', '搾乳牛', '高能力牛'];
const S = () => A.S();
let f = null;                   // S.farm
const SY = () => (window.STORY && STORY.on() ? STORY : null);   // story.js（大人用のみ）
const smul = k => (SY() ? STORY.mult(k) : 1);                   // ニュース・できごとによる倍率（fuel / shopPrice / subsidy / calfPrice）

/* ---------- 画像（届いた分だけ使う） ---------- */
function asset(key) { const it = D.assets && D.assets.items[key]; return it && it.ready ? `${BASE}img/a/${key}.${it.webp ? 'webp' : 'png'}` : null; }   // webp：描き直した絵（tools/art）
function pic(key, emoji, cls = 'spr', alt = '') {
  const src = (key && f && f.st && f.st.av === 'f' && asset(key + '-f')) || asset(key); // 「自分の絵：女性」のときは女性版（あれば）
  return src ? `<img class="${cls}" src="${src}" alt="${esc(alt)}">` : `<span class="${cls} emo" role="img" aria-label="${esc(alt)}">${emoji || '❔'}</span>`;
}
function cowPic(c, mood, cls = 'cowimg') {
  const st = c.main ? mainStage(c) : herdStage(c);
  const br = F.breeds[c.breed] || F.breeds.hol;
  const k = `cow-${STK[st]}-${mood}`;
  if (c.breed === 'hol' && mood !== 'ok' && asset(k)) return `<img class="${cls} real" src="${asset(k)}" alt="${STN[st]}">`;
  if (c.main && c.breed === 'hol' && mood === 'ok') {     // 元気な日は、日替わりのしぐさや季節の姿
    const m = mon(fToday()); const sea = m >= 3 && m <= 5 ? 'spring' : m <= 8 && m >= 6 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
    const cand = ['walk', 'sleep', 'drink', 'graze', 'lie', 'curious', 'butterfly', 'scratch', 'sunbathe', 'yawn', 'lick', sea, sea, sea].map(v => `cow-${STK[st]}-${v}`).filter(x => asset(x));
    if (cand.length) { const x = cand[Math.floor(hash(fToday() + c.id) * cand.length)]; return `<img class="${cls} real" src="${asset(x)}" alt="${STN[st]}">`; }
  }
  if (!c.main && c.breed === 'hol') {     // 群の牛は個体ごとの柄（個性）で描く
    const age = st === 0 ? 'calf' : st <= 2 ? 'heifer' : 'cow';
    const v2 = 13 + Math.floor(hash(c.id + 'v2') * 24); const look = v2 <= 24 && asset(`hv${v2}-${age}`) ? v2 : c.look || (1 + Math.floor(hash(c.id) * 12));   // 13〜24は、できた柄から群の半分ほどに使う
    if (c.preg > 0 && c.parity === 0 && asset('heifer-preg')) return `<img class="${cls}" src="${asset('heifer-preg')}" alt="初妊牛">`;
    const k2 = `hv${String(look).padStart(2, '0')}-${age}`;
    if (asset(k2)) return `<img class="${cls}" src="${asset(k2)}" alt="${STN[st]}">`;
  }
  const special = { wag: st === 0 ? 'wagyu-calf' : 'wagyu-cow', jer: st === 0 ? 'jersey-calf' : 'jersey', f1: st === 0 ? 'f1-calf' : 'f1-steer', bs: st === 0 && asset('breed-bs-calf') ? 'breed-bs-calf' : 'brownswiss', red: st === 0 && asset('breed-red-calf') ? 'breed-red-calf' : 'red-hol' }[c.breed];
  if (special && asset(special)) return `<img class="${cls} m-${mood}" src="${asset(special)}" alt="${esc(br.label)}">`;
  return `<img class="${cls} m-${mood}" src="${BASE}img/cow-${st + 1}.png" style="${br.filter ? 'filter:' + br.filter : ''}" alt="${esc(br.label)}${STN[st]}">`;
}

/* ---------- 準備 ---------- */
function init(app) {
  A = app; D = app.D; F = D.farmCfg; C = D.care;
  if (window.STORY) STORY.bind({ get f() { return f; }, D, A, F, KIDS, applyEff, spendF, spend, giveItems, useItem, hasItem, pic, back, farmLv, setAil, pickAil, awayStep, helperCost, today, fToday, mon, home: () => viewHome() });   // ニュース・暮らしのできごと（story.js）
  if (window.KOURYU && !KIDS) KOURYU.bind({ get f() { return f; }, get F() { return F; }, A, D, api, apiAt: (...a) => apiAt(...a), ensureKey: () => ensureKey(), profile: k => profile(k), sync, apiBase, spend, spendLP, earnPP, money, today, fToday, uid, pic, back, askOk, farmLv, SY, mtLabel, MT, mtRate, mon, sysOf, facAdd, keep, ymd, NET, lpStr, workCap, msg: t => f.msg.push(t) });   // 交流（贈り物・手伝い・機械の貸し借り）
  if (window.ASOBU && !KIDS) ASOBU.bind({ get f() { return f; }, A, today, pic, back, SY, V });   // 🎮 あそぶ（ミニゲーム）
  ensure(); loginTick(); tick();
}
/* 開いた日数：日が変わって最初に開いたときに1つ増える（古いセーブは fill() で、お世話の日数かクイズをした日数の多いほうから始める） */
function loginTick() { const t = today(); if (f.lastOpen !== t) { f.loginDays = (f.loginDays || 0) + 1; f.lastOpen = t; A.save(); } }
function totalCorrect() { return Object.values(A.catCorrect()).reduce((a, b) => a + b, 0); }
function heiferPreg(name, daysLeft, br) {      // 初妊牛（妊娠中の育成牛）。おなかの子は同じ品種
  const used = new Set(all ? all().filter(Boolean).map(c => c.name) : []);
  const nm = name || CALF_NAMES.find(n => !used.has(n)) || 'みらい';
  return newCow({ name: nm, age: F.time.breedAge + F.time.gestation - daysLeft, preg: F.time.gestation - daysLeft, bred: { sire: br && br !== 'hol' ? (F.sires.find(s => s.breed === br && !s.retired) || F.sires[0]).id : 'S01', ok: true, checked: true, day: 0 }, bcs: 3.25, breed: br || 'hol' });
}
function newCow(o) {
  const t = {}; F.traits.forEach(([k]) => { t[k] = r1(gauss() * 0.5); });
  return Object.assign({ look: 1 + Math.floor(rnd() * 12), id: 'C' + uid(), name: '', breed: 'hol', sex: 'F', born: today(), age: 0, gp: 0, bcs: 3.25, coat: 60, hoof: 85, scc: 1, parity: 0, dim: 0, preg: 0, bred: null, dry: false, cyc: 0, t, anc: {}, F: 0, prize: null, calv: [] }, o || {});
}
/* 牛群検定の合格レベル（成績表を読める力が経営に効く） */
const kl = l => { const k = S().kentei; return !!(k && k.pass && k.pass[l] && k.pass[l].n >= 2); };   // 習得＝別の日に2回合格
const hasRobot = () => !!(f.fac.robot || f.fac['robot-gift']);
function fill() {
  f.ev = f.ev || { last: 0, pending: null, queue: [], gw: 50, luck: null, beastUntil: 0, mods: {}, log: [], newYear: '' };
  if (f.ev.fam == null) f.ev.fam = 50;
  f.ev.done = f.ev.done || [];
  f.feedMode = f.feedMode || 'auto';
  f.loans = f.loans || [];
  f.ev.child = f.ev.child || { path: null, joined: false };
  f.honors = f.honors || {};
  f.items = f.items || {}; f.tools = f.tools || {}; f.mt = f.mt || {}; f.used = f.used || {};
  if (f.tierV == null) {   // 機械の段階を入れる前のセーブ：搾乳の設備がなければ、それまで使っていたバケットミルカを持っていることにする
    f.tierV = 1;
    if (f.careDays > 0 && !['bucket-milker', 'pipeline', 'parlor', 'robot', 'robot-gift'].some(k => f.fac[k] || (f.mt[k] && f.mt[k].down))) f.fac['bucket-milker'] = f.created || today();
  }
  if (!KIDS) fatFill();
  f.away = f.away || []; if (!KIDS && F.pasture && F.subsidy) { pasState(); subState(); } f.memos = f.memos || {}; f.outbox = f.outbox || [];
  if (f.partners && f.partners.length) {      // カード時代の提携牧場 → 初回同期でオンラインの申し込みに（メモは引き継ぐ）
    f.partners.forEach(p => { if (p.memo && !f.memos[p.id]) f.memos[p.id] = p.memo; });
    f.linkMig = { ids: f.partners.map(p => p.id).filter(id => id && id !== f.uid), until: SH.addDays(today(), 60) };
  }
  ['partners', 'cardsUsed', 'sent', 'sentLog'].forEach(k => { delete f[k]; });
  if (!f.ann || !Array.isArray(f.ann.seen)) f.ann = { seen: annKeys().filter(x => !x.upd).map(x => x.key), lv: farmLv(), q: [] };   // お知らせカードを入れる前のセーブ：今あるものは「お知らせ済み」にして、昔の分は出さない
  if (!Array.isArray(f.ann.q)) f.ann.q = [];
  if (f.corp && f.corp.morale == null) f.corp.morale = 50;
  if (f.corp === undefined) f.corp = null;
  if (f.loginDays == null) { f.loginDays = Math.max(1, f.careDays || 0, new Set((S().sessions || []).map(x => x.date)).size); f.lastOpen = today(); }
  if (!f.cal) {
    const k = 10 / F.time.farmDays;
    all().filter(Boolean).forEach(c => { c.age = Math.round(c.age * k); c.dim = Math.round((c.dim || 0) * k); if (c.preg > 0) c.preg = Math.min(F.time.gestation - 1, Math.round(c.preg * k)); c.cyc = 0; });
    f.cal = { base: today(), d: 0, v: 2 };
    if (!f.herd.some(c => c.preg > 0 || c.parity >= 1)) { const hp = heiferPreg(null, 14); f.herd.push(hp); f.names[hp.id] = hp.name; f.ev.queue.push({ id: 'gift-heifer', at: 0 }); f.ev.giftHeifer = hp.name; }
    if (S().farm === f) A.save();
  }
  return f;
}
function ensure() {
  const s = S();
  if (s.farm && s.farm.v) { f = s.farm; return fill(); }
  const t = today(); const total = totalCorrect(); const st = s.stage || 0;
  f = {
    v: 1, uid: uid(), created: t, name: '', show: false, lastCare: t, lastDay: '', careDays: 0, careLog: [],
    lp: F.lp.start + Math.min(total, F.lp.startCap), debt: 0, xp: Math.min(total, 300),
    stock: { rough: 8, roughQ: 0.6, conc: 4 }, cow: null, herd: [], ail: null, rests: [], past: [], hall: [], deaths: 0, cured: 0, ailStat: {},
    fac: {}, fields: [{ crop: 'grass', q: 0.5, done: {} }], sire: 'S01', sexed: false, sires: [], guests: [], friends: [], codes: {},
    seen: { sires: [], breeds: ['hol'], ails: [] }, shows: [], qual: 0, medals: [], consult: { d: '', ok: null, id: '' }, trust: 0,
    month: { m: ym(t), milk: 0, feedLp: 0, own: 0, all: 0, inLp: 0, outLp: 0, scc: [], calv: 0 }, reports: [], names: {}, today: { d: '', log: [] }, dead: null, msg: []
  };
  const cow = newCow({ main: true, name: 'はな', gp: total, age: [0, 20, 45, 75, 110][st] });
  if (st >= 3) { cow.parity = st === 4 ? 2 : 1; cow.dim = 8; cow.calv = [-40]; }
  else if (st === 2) { cow.preg = 10; cow.bred = { sire: 'S01', ok: true, day: 0 }; }
  f.cow = cow; f.names[cow.id] = cow.name;
  f.cal = { base: t, d: 0, v: 2 };
  const hp = heiferPreg('さくら', 14); f.herd.push(hp); f.names[hp.id] = hp.name;
  s.farm = f; fill(); A.save();
  return f;
}

/* ---------- 体調（空き日数） ---------- */
function mastery() {
  const items = D.quiz.items; if (!items.length) return 0;
  return items.filter(q => { const x = S().quiz[q.id]; return x && x.b >= 3; }).length / items.length;
}
function mult() { if (KIDS) return 2; const m = mastery(); return F.health.mult.find(([lim]) => m < lim)[1]; }
function restDaysBetween(a, b) {   // (a, b] のうちおやすみ届の日数
  let n = 0;
  (f.rests || []).forEach(r => {
    const from = r.from > a ? r.from : SH.addDays(a, 1); const to = r.to < b ? r.to : b;
    if (to >= from) n += SH.daysBetween(from, to) + 1;
  });
  return n;
}
function onRest() { const t = today(); return (f.rests || []).find(r => r.from <= t && t <= r.to); }
function gap() { const t = today(); return Math.max(0, SH.daysBetween(f.lastCare, t) - restDaysBetween(f.lastCare, t)); }
function thresholds() { const m = mult() * (1 + 0.5 * staff()); return F.health.gap.map(g => Math.round(g * m)); }
function level() {
  if (f.dead) return 4;
  const g = gap(); const th = thresholds();
  let lv = 0; th.forEach((x, i) => { if (g >= x) lv = i + 1; });
  return lv;
}
function lendHome(a, early) {   // 預託放牧（ほかの人の牧場へ14日）から帰る
  const c = a.cow; const stay = early ? clamp(14 - Math.round((new Date(a.until) - new Date(today())) / 864e5), 0, 14) : 14; let note = '';
  c.age += stay;
  if (a.bad) { c.coat = clamp((c.coat || 60) - 10, 0, 100); c.bcs = clamp(c.bcs - 0.25, 2, 4.5); note = early ? '。預け先になじめませんでしたが、早めに連れて帰ったので、毛づやが少し落ちただけで済みました' : '。預け先になじめず、やせて帰ってきました（BCS・毛づや↓）'; if (early) c.bcs = clamp(c.bcs + 0.25, 2, 4.5); }
  else if (!early) { c.coat = clamp((c.coat || 60) + (a.fit === 'good' ? 18 : 10), 0, 100); if (a.fit === 'good') note = '。預け先との相性がよく、毛づやがとても良くなりました'; }
  f.msg.push(`🚚 ${c.name}が、${a.to}での預託放牧から${early ? '早めに' : ''}帰ってきました${note}`);
  const hold = !early && all().length >= cap(); if (hold) holdAdd(c, 'back', false); else f.herd.push(c);
  if (!early) annPush({ k: 'back', name: c.name, to: a.to, cid: c.id, hold: hold ? 1 : 0 });
}
function tick() {
  if (!f || f.dead) return;
  ledRoll(); if (SY()) STORY.tick();
  if (!KIDS && F.pasture && F.subsidy) { pasReturn(); subTick(); }
  const back = (f.away || []).filter(a => a.until < today());
  if (back.length) { back.forEach(a => lendHome(a, false)); f.away = f.away.filter(a => a.until >= today()); A.save(); }
  const lv = level();
  if (lv >= 4) {
    if (useItem('life-saver')) {
      f.lastCare = SH.addDays(today(), -thresholds()[2]); setAil(pickAil(), 3);
      f.msg.push(`🚑 「命の恩人（緊急往診）」で、${f.cow.name}は危ないところを持ち直しました。手当てを急ぎましょう`); A.save(); return;
    }
    if (KIDS) {   // 子ども用：死なせない。重い病気になり、入院費がかかる
      const fee = F.lp.treat * 6;
      f.lastCare = SH.addDays(today(), -thresholds()[2]); setAil(pickAil(), 3); f.heavy = (f.heavy || 0) + 1; spendF(fee, '診療・薬代');
      f.cow.bcs = clamp((f.cow.bcs || 3.25) - 0.5, 2, 4.5); f.cow.coat = 20;
      f.msg.push(`🏥 長いあいだお世話ができず、${f.cow.name}は重い病気になりました。獣医さんが入院させて助けてくれました（入院費 ${fee}LP）。手当てをして元気にしましょう`); A.save(); return;
    }
    die(); return;
  }
  if (lv >= 1) {
    const need = F.health.need[lv];
    if (!f.ail) setAil(pickAil(), need);
    else if (f.ail.need < need) { f.ail.left += need - f.ail.need; f.ail.need = need; }
    A.save();
  }
}
// 牛の段階に合う症状だけ（子牛に乳熱は出さない）
const AIL_STAGE = { nitrate: 0, spoiled: 0, overfat: 1, tetany: 1, milkfever: 3 };
function pickAil(cause) {
  const st = f && f.cow ? mainStage(f.cow) : 0;
  const ok = C.ailments.filter(a => (AIL_STAGE[a.id] ?? 0) <= st);
  const list = ok.filter(a => !cause || a.cause.includes(cause));
  const L = list.length ? list : ok;
  return L[Math.floor(rnd() * L.length)].id;
}
function setAil(id, need) { if (f.fac && f.fac.sensor) need = Math.max(1, need - 1); f.ail = { id, need, left: need, since: today(), tries: 0 }; }
function die() {
  const c = f.cow; if (SY()) STORY.bump('death');
  f.past.push({ name: c.name, stage: STN[mainStage(c)], born: c.born, died: today(), age: Math.round(c.age), parity: c.parity, prize: c.prize });
  f.deaths++; f.dead = { d: today(), name: c.name };
  f.herd = []; f.guests = []; f.calfHold = []; f.xp = 0; f.ail = null;
  f.stock.rough = Math.floor(f.stock.rough / 2); f.stock.conc = Math.floor(f.stock.conc / 2);
  A.save();
}
function healthLabel(lv) { return ['元気', '元気がない', '不調', '病気', '死亡'][lv]; }

/* ---------- 牛の段階・状態 ---------- */
function mainStage(c) {
  const cc = A.catCorrect();
  if (c.parity >= 1) return (c.parity >= 2 && c.gp >= 250 && D.qa.categories.filter(k => !k.extra).every(k => (cc[k.id] || 0) >= 20)) ? 4 : 3;
  if (c.preg > 0) return 2;
  return c.gp >= 15 ? 1 : 0;
}
function herdStage(c) { if (c.parity >= 1) return c.parity >= 3 ? 4 : 3; if (c.preg > 0) return 2; return c.age >= F.time.heiferAge ? 1 : 0; }
function stageOf(c) { return c.main ? mainStage(c) : herdStage(c); }
function canBreed(c) {
  if (c.sex !== 'F' || c.breed === 'f1' || c.preg > 0 || c.dry) return false;
  if (c.parity >= 1) return c.dim >= F.time.vwp;
  return c.main ? c.gp >= 50 : c.age >= F.time.breedAge;
}
function phase(c) {
  if (c.parity >= 1) return c.dry ? 'dry' : c.dim < F.time.earlyDim ? 'early' : c.dim < F.time.midDim ? 'mid' : 'late';
  if (c.preg >= F.time.gestation - F.time.dry) return 'dry';
  return stageOf(c) === 0 ? 'calf' : 'heifer';
}
const lactating = c => c.parity >= 1 && !c.dry;
function all() { return [f.cow, ...f.herd].filter(Boolean); }
function cap() { let n = 3; F.shop.forEach(s => { if (s.cap && f.fac[s.id]) n = Math.max(n, s.cap); }); return n + (f.corp ? f.corp.staff * F.corp.staffCap : 0); }
function staff() {
  const tr = f.ev && f.ev.trainee && f.ev.trainee.good && f.ev.trainee.until > f.careDays ? 1 : 0;
  return (f.corp ? f.corp.staff : 0) + (f.ev && f.ev.child.joined ? 1 : 0) + tr;
}
/* 持ち物（回数で消えるアイテム） */
function hasItem(id) { return f.items && f.items[id] > 0; }
function useItem(id) { if (!hasItem(id)) return false; f.items[id]--; return true; }
const allItems = () => (F.items || []).concat(window.STORY ? STORY.items() : [], window.KOURYU && !KIDS ? KOURYU.items() : []);
function itemDef(id) { return allItems().find(x => x.id === id) || { label: id, emoji: '🎁' }; }
/* 規模に見合った設備 */
/* 規模の決まり。系統（line）のある決まりは、持っている一番上の段階の上限（fit[1]）か、何もないときの base を超えたら足りない。
   返すのは決まりの写しで、label は「次に入れるとよい機械」、need はその ID */
function scaleIssues() {
  const n = all().length;
  return (F.scale || []).map(r => {
    if (!r.line) return (r.minHead ? n >= r.minHead : measure('lact') >= r.minLact) && !r.needAny.some(k => f.fac[k]) ? r : null;
    if ((r.okAny || []).some(k => f.fac[k])) return null;
    const m = measure(r.by); const b = lineBest(r.line); const capN = b ? fitHi(b) : r.base;
    if (m <= capN) return null;
    const nx = lineItems(r.line).find(x => (fitHi(x) >= m) && !f.fac[x.id]) || lineItems(r.line).slice(-1)[0];
    return Object.assign({}, r, { label: nx.label, need: nx.id, small: !!b });
  }).filter(Boolean);
}
const scaleHas = kind => scaleIssues().some(r => r.kind === kind);
/* ---------- 機械の段階（系統・相性・中古）：data/farm.json の tiers と shop の line / tier / by / fit / used / mc ---------- */
const TI = () => F.tiers || { lines: {}, by: {}, taskLine: {} };
function measure(by) { return by === 'fields' ? f.fields.length : by === 'lact' ? all().filter(lactating).length : all().length; }
const fitHi = s => (s.fit && s.fit[1] != null ? s.fit[1] : Infinity);
const lineItems = line => F.shop.filter(x => x.line === line && !x.gift).sort((a, b) => a.tier - b.tier);
function lineBest(line) { return lineItems(line).filter(x => f.fac[x.id]).slice(-1)[0] || null; }   // 使える（故障中でない）一番上の段階
function lineOwned(line) { return lineItems(line).some(x => f.fac[x.id]); }
/* 相性：'ok' ちょうど良い / 'small' 小さすぎ / 'big' 大きすぎ（fit のない品目は null） */
function fitOf(s) { if (!s.fit) return null; const m = measure(s.by); return m < s.fit[0] ? 'big' : m > fitHi(s) ? 'small' : 'ok'; }
function measureLabel(by, n = measure(by)) { const b = TI().by[by]; return b ? (KIDS ? `${b[2]}${n}${b[3]}` : `${b[0]}${n}${b[1]}`) : String(n); }
function upkeepOf(s) { return Math.max(1, Math.round(s.cost * (TI().upkeepRate || 0.015))); }
/* 今使っている機械（系統の一番上の段階と、系統のない fit つきの品目） */
function inUse() { return F.shop.filter(s => s.fit && f.fac[s.id] && (!s.line || lineBest(s.line) === s)); }
function bigList() { return inUse().filter(s => fitOf(s) === 'big'); }
function fitNote(s, st) {   // 設備画面の印のあとに添える短い説明
  const ml = measureLabel(s.by);
  return st === 'ok' ? `（${ml}）` : st === 'small' ? `${ml}。${KIDS ? 'しごとに時間がかかります' : '作業に時間がかかります'}` : `${ml}。${KIDS ? `毎月 ${upkeepOf(s)}LP かかります` : `毎月の維持費 ${upkeepOf(s)}LP`}`;
}
const fitRange = s => { const b = TI().by[s.by]; if (!s.fit || !b) return ''; const u = KIDS ? b[3] : b[1]; return `${KIDS ? b[2] : b[0]}${s.fit[0]}${s.fit[1] != null ? `〜${s.fit[1]}${u}` : `${u}以上`}`; };
/* 前提（req は ID か ID の配列。配列はどれか1つ） */
const reqList = s => (s.req ? (Array.isArray(s.req) ? s.req : [s.req]) : []);
const reqHas = s => !s.req || reqList(s).some(k => f.fac[k] || (f.mt[k] && f.mt[k].down));   // 故障中でも「持っている」に数える
const reqLabel = s => reqList(s).map(id => `「${(F.shop.find(x => x.id === id) || {}).label || id}」`).join(KIDS ? 'か' : 'か');
/* 小さすぎる機械での作業：やる気が少し下がる（story があるときだけ。お世話1日に1回まで） */
function slowMood() { if (!SY() || f.slowD === f.careDays) return; f.slowD = f.careDays; STORY.bump('slowMachine'); }
/* 中古 */
const isUsed = id => !!(f.used && f.used[id]);
function usedOwned() { return Object.keys(f.used || {}).filter(id => f.fac[id] || (f.mt[id] && f.mt[id].down)); }
function usedSync() {
  f.used = f.used || {}; Object.keys(f.used).forEach(id => { if (!f.fac[id] && !(f.mt[id] && f.mt[id].down)) delete f.used[id]; });
  const s = SY() && STORY.st(); if (!s) return;
  if (usedOwned().length) s.flags['used-machine'] = s.flags['used-machine'] || f.careDays || 1; else delete s.flags['used-machine'];
}
function usedEventMult() { const T = TI(); return Math.min(T.usedEventMax || 3, 1 + (T.usedEvent || 0.75) * usedOwned().length); }
const usedCost = s => Math.round(shopCost(s) * (TI().usedRate || 0.6));
/* 機械ずかん（machine.js）の「持っている」印：持っている品目の mc */
function ownedMachines() {
  const ff = f || (A && A.S && A.S().farm); if (!ff || !ff.fac || !F) return [];
  return [...new Set(F.shop.filter(s => s.mc && (ff.fac[s.id] || (ff.mt && ff.mt[s.id] && ff.mt[s.id].down))).flatMap(s => s.mc))];
}
function helperCost(days = 1) { return Math.round((F.helper.base + F.helper.perHead * all().length) * days); }
function farmLv() { let lv = 1; F.levels.forEach((x, i) => { if (f.xp >= x) lv = i + 1; }); return lv; }
function title() { const sc = f.careDays + totalCorrect() / 5; let t = F.titles[0][1]; F.titles.forEach(([n, l]) => { if (sc >= n) t = l; }); return t; }
function milkKg(c, feedScore, extra = {}) {
  if (!lactating(c)) return 0;
  const br = { jer: 0.7, bs: 0.85, red: 0.95 }[c.breed] || 1;
  const peak = (30 + 4 * c.t.milk) * br * (c.parity === 1 ? 0.85 : 1);
  const pk = 12; const curve = c.dim < pk ? 0.8 + 0.2 * c.dim / pk : Math.max(0.35, 1 - 0.0095 * (c.dim - pk));   // 分娩後約50日で最高、約305日で最高の4割ほど
  const m = mon(fToday());
  const heat0 = (m === 7 || m === 8) ? (f.fac.tunnel ? 1.03 : f.fac.mist ? 1 : f.fac.fan ? 0.95 : 0.85) * (extra.heatOK ? 1.03 : 1) : 1;
  const heat = heat0 < 1 && f.heatEase === f.careDays ? 1 - (1 - heat0) / 2 : heat0;   // 🎮「牛を暑さから守れ！」のごほうび：次のお世話の日だけ、暑さの落ち込みが半分
  const bcsF = c.bcs < 2.5 ? 0.9 : c.bcs > 4 ? 0.93 : 1;
  const hoofF = c.hoof < 40 ? 0.95 : 1;
  const q = 0.85 + 0.15 * (f.stock.roughQ || 0.5);
  const smk = scaleIssues().find(r => r.kind === 'milking');   // 搾乳の設備が足りない：無い −5%・小さすぎ −3%
  const scaleF = (smk ? (smk.small ? 0.97 : 0.95) : 1) * ((m === 7 || m === 8) && scaleHas('heat') ? 0.95 : 1);
  return Math.max(0, scaleF * (f.fac.parlor ? 1.05 : f.fac.pipeline ? 1.02 : 1) * peak * curve * (0.75 + 0.25 * feedScore) * q * bcsF * hoofF * heat * (f.ail ? (kl(4) ? 0.8 : 0.7) : 1) * (extra.milkOK === false ? 0.92 : 1));
}

/* ---------- 学習ポイント ---------- */
/* 農業所得：牧場の売上（乳代・設備収入・家畜の販売・共進会の賞金）− 経営費（飼料・治療・授精・ヘルパー・人件費など）。
   学習で得たLPと設備投資は含めない */
function earnF(n, tag) { if (n <= 0) return; earn(n, tag); f.month.fin = (f.month.fin || 0) + n; }
function spendF(n, tag) { if (n <= 0) return; spend(n, tag); f.month.fout = (f.month.fout || 0) + n; }
const manOf = lp => Math.round(lp * F.honorsCfg.manPerLp);
function incomeYear() {
  const rs = f.reports.filter(r => r.fi != null).slice(0, 12);
  const sum = rs.reduce((a, r) => a + r.fi, 0);
  return { n: rs.length, man: rs.length ? manOf(sum * 12 / rs.length) : 0 };
}
/* 1日ごとの収支メモ（翌日の最初に、前の日の収支を知らせる） */
function led(side, tag, n) { const t = today(); if (!f.led || f.led.d !== t) ledRoll(); const o = f.led[side]; const k = tag || 'その他'; o[k] = Math.round(((o[k] || 0) + n) * 10) / 10; }
function ledRoll() { const t = today(); if (f.led && f.led.d === t) return; if (f.led && (Object.keys(f.led.in).length || Object.keys(f.led.out).length)) f.ledPrev = { d: f.led.d, in: f.led.in, out: f.led.out, seen: false }; f.led = { d: t, in: {}, out: {} }; }
function earn(n, tag) { if (n <= 0) return; led('in', tag, n); let x = n; if (f.debt > 0) { const p = Math.min(f.debt, x); f.debt -= p; x -= p; } f.lp += x; f.month.inLp += n; }
/* プレゼントポイント（PP）：運営からのプレゼントで届くポイント。使い道は学習ポイントと同じだが、残高は分けて数える（学習で稼いだ分が分かるように）。
   支払いは PP → LP → つけ の順。受け取ったときに、つけがあれば先に返す */
function earnPP(n, tag) { if (n <= 0) return; if (KIDS) return earn(n, tag); led('in', tag || 'プレゼント', n); let x = n; if (f.debt > 0) { const p = Math.min(f.debt, x); f.debt -= p; x -= p; } f.pp = (f.pp || 0) + x; f.month.inPp = (f.month.inPp || 0) + n; f.ppTotal = (f.ppTotal || 0) + n; }
/* ---------- 期間限定イベント（data/farm.json の limitedEvents。FARM_DESIGN.md 12.17） ----------
   時刻は +09:00 付きの文字列なので、端末のタイムゾーンによらず日本時間で判定する（通信なし・端末の時計）。
   from〜to のあいだにホームを表示した人だけが対象（f.lev[id] に記録）。対象になったとき1回だけ gift を配り、お知らせのオーバーレイを出す。
   対象の人は until まで、ホームの上にカードが出て、学習でもらえるLPが lpx 倍（増えた分は tag の名前で別に入れる＝掛け算を重ねない） */
const evT = s => Date.parse(s);
/* 期間限定の飾り（shop の until）：その時刻からは全体図・設備の一覧に出さない（f.fac のデータは残す） */
const facOn = s => !s || !s.until || Date.now() < evT(s.until);
const levList = () => KIDS ? [] : (F.limitedEvents || []).filter(e => e && e.id && e.from && e.to && evT(e.from) < evT(e.to));
function levCheck() {   // ホームを表示したときに呼ぶ
  if (KIDS || !f || f.dead) return; const now = Date.now(); f.lev = f.lev || {};
  levList().forEach(e => { if (f.lev[e.id] || now < evT(e.from) || now >= evT(e.to)) return; f.lev[e.id] = { at: now }; levGift(e); A.save(); });
}
function levActive() { if (KIDS || !f || !f.lev) return []; const now = Date.now(); return levList().filter(e => f.lev[e.id] && now >= evT(e.from) && now < evT(e.until || e.to)); }
function levBoost(n) { if (!(n > 0)) return 0; let add = 0; levActive().forEach(e => { const x = Number(e.lpx) || 1; if (x > 1) { const v = n * (x - 1); earn(v, e.tag || 'イベント'); add += v; } }); return add; }
function levGift(e) {   // 記念品：{pp, items: [ID…] か {ID: 個数}, fac: [設備ID…], gw, msg}。中身が空なら何もしない
  const g = e.gift; if (!g || f.lev[e.id].g) return; f.lev[e.id].g = 1; const got = [];
  if (g.pp > 0) { earnPP(g.pp, e.tag || 'プレゼント・景品'); got.push(`プレゼントポイント${g.pp}PP`); }
  const its = Array.isArray(g.items) ? g.items.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}) : g.items || {};
  Object.entries(its).forEach(([k, n]) => { if (!(n > 0)) return; f.items[k] = (f.items[k] || 0) + n; const it = (F.items || []).find(x => x.id === k); got.push(`${it ? it.label : k}×${n}`); });
  (g.fac || []).forEach(id => { const s = F.shop.find(x => x.id === id); if (!s || f.fac[id]) return; facAdd(s); got.push(s.label); });
  if (g.gw && f.ev) { f.ev.gw = clamp(f.ev.gw + g.gw, 0, 100); got.push(`地域の信頼 +${g.gw}`); }
  if (got.length) f.msg.push(`🎁 ${e.tag || '記念品'}：${g.msg ? g.msg + '　' : ''}${got.join('・')}を受け取りました`);
}
/* 公開デーのスタンプラリー（limitedEvents の rally。FARM_DESIGN.md 12.17）：ゲーム集の神経衰弱を ?um=<鍵> 付きで開き、クリアで出る4けたの合言葉を入れるとPP。
   合言葉は agri-games/labs/lab_hinshu.html の rallyCodes と同じ計算（同期・外部ライブラリなし）。鍵は登録済みなら牧場ID、未登録なら端末ごとの乱数（f.lev[id].r.k に固定）。
   もらえるのは一番高いレベルの分だけ（上のレベルを入れたら差額）。まちがいは maxMiss 回まで。対象（f.lev[id]）で、until まで、大人版だけ */
function rallyCodes(um, date) {
  const out = {}, used = {};
  ['easy', 'normal', 'hard', 'super'].forEach(k => {
    let n = 0, c;
    do {
      const s = 'openday-rally|' + (date || '2026-12-19') + '|' + k + '|' + um + (n ? '#' + n : '');
      let h = 0x811c9dc5;
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b) >>> 0; h ^= h >>> 16; h >>>= 0;
      c = String(h % 10000).padStart(4, '0'); n++;
    } while (used[c]);
    used[c] = 1; out[k] = c;
  });
  return out;
}
const RALLY_LV = [{ id: 'easy', label: 'イージー', pp: 20 }, { id: 'normal', label: 'ノーマル', pp: 40 }, { id: 'hard', label: 'ハード', pp: 70 }, { id: 'super', label: 'スーパーハード', pp: 100 }];
const rallyLvs = r => RALLY_LV.map(d => Object.assign({}, d, (r.levels || {})[d.id] || {}));
function rallyOpen(e) { const r = e && e.rally; return !!(r && !KIDS && f && !f.dead && f.lev && f.lev[e.id] && Date.now() < evT(r.until || e.until || e.to)); }
function rallyState(e) {
  const L = f.lev[e.id]; if (!L.r) { L.r = { k: f.reg && f.uid ? String(f.uid) : 'D' + uid() + uid().slice(0, 2), lv: '', pp: 0, miss: 0 }; A.save(); }
  return L.r;
}
function rallyUrl(e) { const st = rallyState(e); return String(e.rally.url || '').replace('{um}', encodeURIComponent(st.k)); }
function rallyInner(e, msg) {
  const r = e.rally, st = rallyState(e), lvs = rallyLvs(r), max = Number(r.maxMiss) || 10, got = lvs.find(x => x.id === st.lv), top = lvs[lvs.length - 1];
  const lock = st.miss >= max;
  const line = lvs.map(x => `${x.label} ${x.pp}PP`).join('／');
  return `<div class="rally-h"><b>🎴 スタンプラリー：神経衰弱に挑戦</b></div>
    <div class="small">ゲーム集の「品種しんけいすいじゃく」をクリアすると、合言葉（4けたの数字）が出ます。ここに入れると、レベルに応じてPPがもらえます（${esc(line)}。一番高いレベルの分だけ）。</div>
    <div class="row" style="margin:6px 0"><a class="btn rally-go" href="${esc(rallyUrl(e))}" target="_blank" rel="noopener">🎴 神経衰弱をひらく（新しいタブ）</a></div>
    ${got ? `<div class="small rally-got">受け取り済み：<b>${esc(got.label)}</b>（${got.pp}PP）${got.id === top.id ? '　最高レベルです' : ''}</div>` : ''}
    ${lock ? `<div class="small rally-lock" style="color:var(--red)">まちがいが${max}回になったので、合言葉はもう入力できません</div>`
      : `<div class="row" style="flex-wrap:nowrap;margin-top:6px"><input type="text" class="rally-in" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="0000" aria-label="合言葉（4けたの数字）" style="flex:1;min-width:0;font:700 20px ui-monospace,monospace;letter-spacing:4px"><button type="button" class="btn pri rally-ok">受け取る</button></div>`}
    <div class="small rally-msg" role="status">${esc(msg || '')}</div>`;
}
function rallyBox(e) { return rallyOpen(e) ? `<div class="rally" data-rally="${esc(e.id)}" style="margin-top:8px;padding:8px;border:2px dashed var(--line);border-radius:10px;background:var(--card,#fff)">${rallyInner(e)}</div>` : ''; }
function rallyNote(e) { return rallyOpen(e) && e.rally.note ? e.rally.note : ''; }
function rallySubmit(e, raw) {   // 戻り値：表示する一言
  if (!rallyOpen(e)) return 'スタンプラリーの受付は終わりました';
  const r = e.rally, st = rallyState(e), max = Number(r.maxMiss) || 10;
  if (st.miss >= max) return `まちがいが${max}回になったので、合言葉はもう入力できません`;
  const v = String(raw || '').normalize('NFKC').replace(/\s/g, '');
  if (!/^\d{4}$/.test(v)) return '4けたの数字を入れてください';
  const lvs = rallyLvs(r), codes = rallyCodes(st.k, r.date), hit = lvs.find(x => codes[x.id] === v);
  if (!hit) { st.miss++; A.save(); return st.miss >= max ? `合言葉がちがいます。まちがいが${max}回になったので、もう入力できません` : `合言葉がちがいます（あと${max - st.miss}回まちがえると入力できなくなります）`; }
  const cur = lvs.find(x => x.id === st.lv), curPP = cur ? cur.pp : 0;
  if (hit.pp <= curPP) return `もう受け取り済みです（${cur.label}まで受け取っています）`;
  const add = hit.pp - curPP; earnPP(add, r.tag || 'スタンプラリー'); st.lv = hit.id; st.pp = hit.pp; A.save();
  const m = `🎴 ${hit.label}の合言葉です。${add}PPを受け取りました${curPP ? `（${cur.label}との差額）` : ''}`;
  A.toast(m); return m;
}
function rallyAct(box) {
  const e = levList().find(x => x.id === box.dataset.rally); if (!e) return;
  const inp = box.querySelector('.rally-in'); const m = rallySubmit(e, inp ? inp.value : '');
  document.querySelectorAll(`.rally[data-rally="${e.id}"]`).forEach(b => { if (rallyOpen(e)) b.innerHTML = rallyInner(e, b === box ? m : ''); else b.innerHTML = `<div class="small rally-msg">${esc(m)}</div>`; });
}
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('.rally-ok'); if (b) { const box = b.closest('.rally'); if (box) rallyAct(box); } });
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.classList && ev.target.classList.contains('rally-in')) { ev.preventDefault(); ev.stopPropagation(); const box = ev.target.closest('.rally'); if (box) rallyAct(box); } }, true);
/* お年玉くじ（limitedEvents の kuji：{pps: [PP…]（どれも同じ確率）, tag, n: 袋の数}）：袋を1つ選ぶと1回だけPPが当たる。
   対象（f.lev[id]）で、イベントの終わり（until か to）まで・大人版だけ。結果は引いたときに決めて f.lev[id].k に残す（開き直しても引き直せない） */
function kujiOpen(e) { return !!(e && e.kuji && !KIDS && f && !f.dead && f.lev && f.lev[e.id] && Date.now() < evT(e.until || e.to)); }
function kujiInner(e) {
  const k = f.lev[e.id].k;
  if (k) return `<div class="kuji-got" role="status" style="text-align:center"><div class="small">お年玉くじの結果</div><div style="font-size:26px;font-weight:800;color:var(--red)">🎉 ${k.pp}PP</div><div class="small">プレゼントポイントに入りました</div></div>`;
  return `<div style="text-align:center"><b>お年玉くじ</b><div class="small">ぽち袋を1つ選んでください（1回だけ）</div></div>
    <div style="display:flex;justify-content:center;gap:8px;margin-top:8px">${Array.from({ length: e.kuji.n || 3 }, (_, i) => `<button type="button" class="btn kuji-go" aria-label="${i + 1}番のぽち袋を選ぶ" style="flex:1 1 0;max-width:96px;min-height:92px;padding:6px;font-size:16px;flex-direction:column;gap:2px"><span style="display:block"><svg viewBox="0 0 40 52" width="40" height="52" aria-hidden="true"><rect x="2" y="2" width="36" height="48" rx="4" fill="#fff" stroke="#3a2a22" stroke-width="2"/><path d="M3 3h34v9H3z" fill="#c9423a"/><path d="M3 30h34M3 34h34" stroke="#c9423a" stroke-width="2"/><path d="M20 32c-9-9-12 3 0 0 12 3 9-9 0 0l-5 9m5-9 5 9" fill="none" stroke="#c9a02e" stroke-width="2.2" stroke-linecap="round"/></svg></span>${i + 1}番</button>`).join('')}</div>`;
}
function kujiBox(e) { return kujiOpen(e) ? `<div class="kuji" data-kuji="${esc(e.id)}" style="margin-top:8px;padding:10px;border:2px dashed var(--line);border-radius:10px;background:var(--card,#fff)">${kujiInner(e)}</div>` : ''; }
function kujiDraw(e) {
  const L = kujiOpen(e) && f.lev[e.id]; if (!L) { A.toast('お年玉くじは終わりました'); return; } if (L.k) return;
  const P = e.kuji.pps, pp = P[Math.floor(Math.random() * P.length)];
  L.k = { pp, at: Date.now() }; earnPP(pp, e.kuji.tag || 'くじ'); A.save(); A.toast(`🎉 ${pp}PPが当たりました`);
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('.kuji-go'); if (!b) return; ev.preventDefault(); ev.stopPropagation();
  const id = b.closest('.kuji').dataset.kuji, e = levList().find(x => x.id === id); if (!e) return; kujiDraw(e);
  document.querySelectorAll(`.kuji[data-kuji="${id}"]`).forEach(x => { if (kujiOpen(e)) x.innerHTML = kujiInner(e); else x.remove(); });
  document.querySelectorAll('.money-now').forEach(x => { x.textContent = moneyStr() + (f.debt ? `　つけ ${lpStr(f.debt)}` : ''); });   // ホームの残高
}, true);
/* 公開デーのチラシ（limitedEvents の flyers）：1枚目は縮小した絵、2枚目からはボタン。押すと全画面で拡大（＋－・ピンチで細かい字も読める。閉じるとお知らせに戻る）。
   絵は事前キャッシュしない（開いたときに読み込む）。読み込めないときは、絵の代わりにボタン（オーバーレイでは絵文字）を出す */
function flyerRow(e, big) {
  const L = (!KIDS && Array.isArray(e.flyers) ? e.flyers : []).filter(x => x && x.img); if (!L.length) return '';
  const a = x => `data-flyer-src="${esc(x.img)}" data-flyer-alt="${esc(x.alt || x.label || '公開デーのチラシ')}"`;
  const [th, ...rest] = L;
  return `<div class="flyers" style="margin:6px 0;text-align:center">
    <img class="flyer-th" src="${esc(th.img)}" alt="${esc(th.alt || '公開デーのチラシ')}" ${a(th)} decoding="async" style="display:block;margin:0 auto 6px;${big ? 'width:min(60vw,240px);max-height:30vh' : 'width:120px;max-height:170px'};object-fit:contain;border:1px solid var(--line);border-radius:6px;background:#fff;cursor:zoom-in" data-fb="${esc(th.label || '📄 チラシを見る')}">
    <div class="row" style="justify-content:center;gap:6px;flex-wrap:wrap">${rest.map(x => `<button type="button" class="btn flyer-btn" ${a(x)}>${esc(x.label || '📄 チラシを見る')}</button>`).join('')}</div></div>`;
}
document.addEventListener('error', ev => {   // チラシの絵が読み込めないとき
  const im = ev.target; if (!im || !im.classList || !im.classList.contains('flyer-th')) return;
  const ann = im.closest('.annbox'), pc = ann && ann.querySelector('.annpic');
  if (pc) pc.style.display = '';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn flyer-btn flyer-fb'; b.textContent = im.dataset.fb || '📄 チラシを見る';
  b.dataset.flyerSrc = im.dataset.flyerSrc; b.dataset.flyerAlt = im.dataset.flyerAlt; const row = im.parentNode.querySelector('.row'); im.remove(); if (row) row.prepend(b);
}, true);
function flyerOpen(src, alt) {
  const ov = document.createElement('div'); ov.className = 'mch-zoom flyz'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '拡大表示');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.88);display:flex;flex-direction:column;align-items:center;cursor:auto;justify-content:flex-start;padding:calc(8px + env(safe-area-inset-top)) 6px calc(8px + env(safe-area-inset-bottom))';
  ov.innerHTML = `<div class="row" style="gap:6px;justify-content:center;margin-bottom:6px;flex:0 0 auto"><button type="button" class="btn fz-m" aria-label="縮小" style="white-space:nowrap">－</button><button type="button" class="btn fz-p" aria-label="拡大" style="white-space:nowrap">＋</button><button type="button" class="btn pri fz-x" style="white-space:nowrap">✕ 閉じる</button></div>
    <div class="fz-sc" style="flex:1 1 auto;width:100%;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y pinch-zoom;text-align:center"><img alt="${esc(alt || '公開デーのチラシ')}" style="width:min(96vw,720px);max-height:none;max-width:none;background:#fff;border-radius:6px"></div>
    <p class="fz-err" style="display:none">画像を読み込めませんでした。通信できるところで、もう一度開いてください</p>`;
  const im = ov.querySelector('img'); let sc = 1;
  const draw = () => { im.style.width = sc === 1 ? 'min(96vw,720px)' : Math.round(96 * sc) + 'vw'; };
  im.onerror = () => { im.style.display = 'none'; ov.querySelector('.fz-err').style.display = ''; };
  im.src = src;
  ov.addEventListener('click', ev => { ev.stopPropagation();
    if (ev.target.closest('.fz-x')) { ov.remove(); return; }
    if (ev.target.closest('.fz-p')) { sc = Math.min(4, sc + 1); draw(); }
    if (ev.target.closest('.fz-m')) { sc = Math.max(1, sc - 1); draw(); } });
  ov.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Escape') ov.remove(); });
  document.body.appendChild(ov); const x = ov.querySelector('.fz-x'); if (x) x.focus({ preventScroll: true });
}
document.addEventListener('click', ev => {
  const t = ev.target.closest && ev.target.closest('[data-flyer-src]'); if (!t) return;
  ev.preventDefault(); ev.stopPropagation(); flyerOpen(t.dataset.flyerSrc, t.dataset.flyerAlt);
}, true);
function levCard() {
  return levActive().map(e => `<div class="card evcard evtop good major lev${e.occ ? ' occ occ-' + esc(e.occ) : ''}" id="lev-${esc(e.id)}"><div class="evhead">${esc(e.head)}</div><div class="evbody">${pic(e.img, e.emoji || '📣', 'spr md', e.tag || '')}<div><div class="small lev-body">${esc(e.body || '')}${rallyNote(e) ? esc('\n\n' + rallyNote(e)) : ''}</div>${flyerRow(e, false)}${(Number(e.lpx) || 1) > 1 && e.badge ? `<div class="evtitle lev-badge">🎁 ${esc(e.badge)}</div>` : ''}</div></div>${rallyBox(e)}${kujiBox(e)}</div>`).join('');
}
function spend(n, tag) { if (n <= 0) return; led('out', tag, n); f.month.outLp += n; let x = n; const pp = f.pp || 0; if (pp > 0) { const p = Math.min(pp, x); f.pp = pp - p; x -= p; } if (f.lp >= x) f.lp -= x; else { f.debt += x - f.lp; f.lp = 0; } }
/* 学習ポイントだけで払う（LP→PP に替えて提携牧場へ送るとき。PP やつけでは払えない） */
function spendLP(n, tag) { if (n <= 0 || f.lp < n) return false; led('out', tag, n); f.month.outLp += n; f.lp -= n; return true; }
const money = () => f.lp + (f.pp || 0);      // 支払いに使える残高（LP＋PP）
const moneyStr = () => (f.pp || 0) > 0 ? `${lpStr(f.lp)} ＋ 🎁${Math.floor(f.pp).toLocaleString()}PP` : lpStr(f.lp);
const lpStr = n => `${Math.round(n)}LP`;
/* 子ども用：名前に使えない言葉（性的な言葉・暴力的な言葉・差別的な言葉・下品な言葉）。
   NG_RAW は書かれた形のまま照合（ひらがなにすると「ぼくそう」などに当たってしまう語）、NG_KANA はカタカナ・全角半角・空白の違いを無視して照合 */
const NG_RAW = ['エロ', 'クソ', '糞', 'ホモ', 'レズ', 'チョン', 'シナ人', '土人', 'ナチ', 'アホ', 'バカ', '馬鹿', 'ゴミ', 'クズ', 'デブ', 'ブス', 'ハゲ', 'ガイジ', 'シャブ', 'テロ'];
const NG_KANA = ['せっくす', 'sex', 'えっち', 'えろい', 'えろす', 'ちんこ', 'ちんぽ', 'ちんちん', 'まんこ', 'おまんこ', 'おっぱい', 'ぱいぱい', 'うんこ', 'うんち', 'おしっこ', 'しっこ', 'ぺにす', 'ゔぁぎな', 'ばぎな', '陰茎', '陰部', '性器', '膣', '射精', '精子', '精液', '性交', '交尾', '売春', '買春', '風俗', 'れいぷ', '強姦', '痴漢', '変態', 'へんたい', 'わいせつ', '猥褻', 'あだると', 'ぽるの', 'porn', 'ぬーど', '裸', 'はだか', 'ぱんつ', 'ぱんてぃ', 'ろりこん', 'fuck', 'ふぁっく', 'shit', 'bitch', 'びっち', 'dick', 'pussy', 'cock', 'nigger', 'nigga', 'asshole', '死ね', '氏ね', 'タヒね', 'しねよ', 'しんでしまえ', 'ころす', '殺', '自殺', 'じさつ', 'ひとごろし', 'くたばれ', 'きえろ', '消えろ', 'うざい', 'きもい', 'ぶさいく', 'ばかやろ', 'あほんだら', 'くそやろ', 'くそがき', 'がいじ', '麻薬', '大麻', '覚醒剤', '覚せい剤', 'どらっぐ', 'ひとらー', '爆弾', '戦争'];
const kanaNorm = t => String(t).normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)).replace(/[\s　・._\-ー〜~!！?？*＊、。,]/g, '');
const NG_KANA_N = NG_KANA.map(kanaNorm);
const NG_EXACT = ['しね', 'ばか', 'あほ', 'くそ', 'かす', 'ごみ', 'くず', 'えろ', 'きも', 'でぶ', 'ぶす', 'はげ', 'ちん', 'うん'];   // 名前がこの言葉だけのとき
function badName(t) { if (!t) return false; const raw = String(t).normalize('NFKC'); if (NG_RAW.some(w => raw.includes(w.normalize('NFKC')))) return true; const k = kanaNorm(t); if (NG_EXACT.includes(k)) return true; return NG_KANA_N.some(w => k.includes(w)); }
/* 子ども用では、名前に使えない言葉を受けつけない（入力）。ほかの牧場から届いた名前は kidsMask で伏せ字にする（表示） */
function nameOk(t) { if (!KIDS || !badName(t)) return true; A.toast('その名前は使えません。べつの名前にしてください'); return false; }
function kidsMask(t) { return KIDS && badName(t) ? '＊＊＊' : t; }

/* ---------- app.js からの通知 ---------- */
function onAnswer(ok, first) {
  if (!f || f.dead) return;
  if (SY()) STORY.onAnswer(ok);
  if (ok) { const b = F.lp.correct + (first ? F.lp.firstCorrect : 0); earn(b, 'クイズの正解'); levBoost(b); awayBonus(); f.month.q = (f.month.q || 0) + 1; if (!f.ail) { f.cow.gp++; f.xp++; } }
}
/* 久しぶりのボーナス：前にお世話・クイズをした日から2日あいたら1.5倍、3日以上なら2倍（正解の基本ポイントに上乗せ。その日の最初の20問まで）。
   毎日来られない人でも、来た日にまとめて解けば1週間の稼ぎが毎日の人に近づくように */
function awayGapDays() {
  const t = today(); const prev = f.careLog.filter(d => d < t).slice(-1)[0];
  if (!prev) return 0;
  return Math.max(0, SH.daysBetween(prev, t) - restDaysBetween(prev, t));
}
function awayMult() { const g = awayGapDays(); return g >= 3 ? 2 : g >= 2 ? 1.5 : 1; }
function awayBonus() {
  const t = today(); const ab = f.awayB && f.awayB.d === t ? f.awayB : (f.awayB = { d: t, n: 0, m: awayMult() });
  if (ab.m <= 1 || ab.n >= F.lp.awayMax) return;
  ab.n++; earn(F.lp.correct * (ab.m - 1), '久しぶりのボーナス');
}
function careMark() {
  const t = today();
  f.lastCare = t;
  if (!f.careLog.includes(t)) { f.careLog.push(t); f.careLog = f.careLog.slice(-400); }
  medalCheck();
}
function onSession(n, ok, bonus = true) {
  if (!f || f.dead) return [];
  const msgs = [];
  if (n >= 5) { careMark(); if (bonus) { earn(F.lp.session, 'クイズの正解'); levBoost(F.lp.session); } f.today.quiz = today(); }
  if (f.ail) msgs.push(`牛は「${ailName(f.ail.id)}」で弱っています。農場で手当てすると、また育つようになります。`);
  if (f.awayB && f.awayB.d === today() && f.awayB.m > 1 && f.awayB.n > 0 && !f.awayB.told) { f.awayB.told = 1; msgs.push(`久しぶりのボーナス：今日の最初の${F.lp.awayMax}問は、正解のポイントが${f.awayB.m}倍です（あと${Math.max(0, F.lp.awayMax - f.awayB.n)}問）`); }
  if (n > 0) levActive().forEach(e => { if ((Number(e.lpx) || 1) > 1 && e.badge) msgs.push(`🎁 ${e.badge}：学習でもらえるLPが${e.lpx}倍になっています`); });
  missionCheck(msgs); A.save();
  return msgs;
}
function onGame(correct) { if (!f || f.dead) return; careMark(); earn(correct, 'ゲーム'); levBoost(correct); A.save(); }
/* 子ども用：ミニゲームの得点を牧場のポイントにする（クイズの正解と同じ扱い） */
function kidsEarn(n) {
  if (!f || n <= 0) return; careMark(); earn(n, 'ゲーム'); f.month.q = (f.month.q || 0) + n; f.today.quiz = today();
  if (!f.ail) { const g = Math.round(n * 0.6); f.cow.gp += g; f.xp += g; }   // 普及指導員用のクイズ（1日15〜20問）と同じくらいの進み
  missionCheck(); A.save();
}
function ailName(id) { return (C.ailments.find(a => a.id === id) || {}).name || id; }
function streakCare() {
  const set = new Set(f.careLog); let n = 0; let d = today();
  if (!set.has(d)) d = SH.addDays(d, -1);
  for (let i = 0; i < 800; i++) {
    const r = (f.rests || []).some(x => x.from <= d && d <= x.to);
    if (set.has(d)) n++; else if (!r) break;
    d = SH.addDays(d, -1);
  }
  return n;
}
function medalCheck() {
  const n = streakCare();
  F.streakMedals.forEach(m => { if (n >= m && !f.medals.includes('s' + m)) { f.medals.push('s' + m); f.msg.push(`🏅 連続${m}日のお世話メダルを獲得しました`); } });
}
function missionCheck(msgs) {
  const t = today(); const m = missions();
  if (m.every(x => x.ok) && f.today.bonus !== t) { f.today.bonus = t; earn(5, 'ミッション'); (msgs || f.msg).push('🎯 今日のミッションをすべて達成。5LPのボーナスです'); }
}
function missions() {
  const t = today();
  if (KIDS) { const k = S().kids || {}; return [
    { label: '毎日のお世話', ok: f.lastDay === t, href: '#farm/care' },
    { label: 'ゲームで10ポイントかせぐ', ok: ((k.pts || {})[t] || 0) >= 10, href: '#farm/games' },
    { label: '1日1回のルーレット', ok: (k.rou || {}).d === t, href: '#farm/roulette' }
  ]; }
  const quizN = S().sessions.filter(s => s.date === t).reduce((a, s) => a + s.n, 0);
  return [
    { label: '毎日のお世話', ok: f.lastDay === t, href: '#farm/care' },
    { label: 'クイズを5問以上', ok: quizN >= 5, href: '#learn' },
    { label: '農家の相談に答える', ok: f.consult.d === t && f.consult.ok !== null, href: '#farm/consult' }
  ];
}

/* ================= 画面 ================= */
function view(h) {
  ensure(); loginTick(); tick();
  const sub = h[1] || '';
  if (window.ASOBU && !KIDS && sub !== 'play' && !f.dead) { const got = ASOBU.collect(); got.forEach(o => f.msg.push(`🎮 ${o.label}：${o.s}点${o.rw ? `（ごほうび：${o.rw}）` : ''}`)); }
  if (f.dead && sub !== 'rec' && sub !== 'set' && sub !== 'move') return viewDead();
  const map = { honors: viewHonors, care: viewCare, treat: viewTreat, herd: viewHerd, cow: () => viewCowDetail(h[2]), fcow: () => viewFatDetail(h[2]), breed: () => viewBreed(h[2]), shop: viewShop, field: () => viewField(h[2]), show: viewShow, swap: () => viewSwap(h[2], h[3]), gift: () => viewGift(h[2]),
    maint: viewMaint, news: viewNews, report: viewReport, zukan: viewZukan, pasture: viewPasture, subsidy: viewSubsidy, event: viewEvent, feed: viewFeed, corp: viewCorp, map: viewMap, fat: () => viewFat(h[2]), move: viewMove, play: () => (window.ASOBU && !KIDS ? ASOBU.view() : viewHome()), items: viewItems, set: viewSet, consult: viewConsult, card: viewCard, rec: () => A.viewRec(), succ: viewSucc, story: () => (SY() ? STORY.view(h) : viewHome()) };
  (map[sub] || viewHome)();
}
const back = (href = '#farm', label = '農場へ') => `<a class="back" href="${href}">← ${label}</a>`;

function scene() {
  const lv = level(); const mood = lv === 0 ? (f.today.happy === fToday() ? 'happy' : 'ok') : lv === 1 ? 'low' : 'sick';
  const barnId = ['freestall', 'barn-l', 'barn-m'].find(id => f.fac[id]) || 'barn-s';
  const herd = f.herd.slice(0, 12).map((c, i) => `<a class="hcow" href="#farm/cow/${c.id}" style="left:${8 + (i % 6) * 15}%;bottom:${i < 6 ? 6 : 24}%">${cowPic(c, 'ok', 'himg')}</a>`).join('');
  const guests = f.guests.map((g, i) => `<span class="hcow guest" style="right:${4 + i * 14}%;bottom:30%">${cowPic(g, g.adapt === 'stress' ? 'low' : 'ok', 'himg')}<i>${g.adapt === 'stress' ? '💧' : '🚩'}</i></span>`).join('');
  const fc = fatOn() && fatHas() ? fatAllCattle() : [];   // 肥育牛：右上（牛舎の向かい）に3頭まで。押すと肥育牛舎へ
  const fats = fc.slice(0, 3).map((c, i) => `<a class="hcow fcow" href="#farm/fcow/${c.id}" aria-label="肥育牛 ${esc(c.name)}" style="right:${3 + i * 13}%;bottom:44%">${pic('fat-' + fatStage(c).id, '🐂', 'himg', '肥育牛')}</a>`).join('') + (fc.length > 3 ? `<a class="fmore" href="#farm/fat">+${fc.length - 3}頭</a>` : '');
  const ev = F.seasons.find(e => e.m.includes(mon(fToday())));
  const rest = onRest();
  return `<div class="scene s-${['', 'spring', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter', 'winter'][mon(fToday())] || 'winter'}">
    <div class="barn">${pic(barnId, '🛖', 'bspr', '牛舎')}</div>
    <a class="mapbtn" href="#farm/map" aria-label="牧場の全体図を見る">🗺️ 全体図</a>
    <div class="decos">${['solar', 'biogas', 'compost-plant', 'bunker', 'robot', 'parlor', 'tunnel', 'cafe', 'shop', 'tourist'].filter(k => f.fac[k]).slice(0, 5).map(k => { const it = F.shop.find(x => x.id === k); return `<span class="deco">${pic(it.img, it.emoji, 'dspr', it.label)}</span>`; }).join('')}</div>
    ${herd}${guests}${fats}
    <a class="maincow ${'m-' + mood}" href="#farm/cow/${f.cow.id}">${cowPic(f.cow, mood)}${f.cow.breed === 'hol' && asset(`cow-${STK[mainStage(f.cow)]}-${mood}`) ? '' : mood === 'sick' ? '<i class="fx">🤒</i>' : mood === 'low' ? '<i class="fx">💧</i>' : mood === 'happy' ? '<i class="fx">✨</i>' : ''}</a>
    ${f.fac['robot-rake'] ? `<div class="robo">${pic('robot-pusher', '🤖', 'dspr', 'ロボット集草機')}</div>` : ''}
    ${rest ? `<div class="helper">${pic('helper', '🧑‍🌾', 'dspr', '酪農ヘルパー')}</div>` : ''}
    ${ev ? `<div class="evb">${pic(ev.img, ev.emoji, 'tiny', ev.label)}${esc(ev.label)}</div>` : ''}
  </div>`;
}
/* 学習のあしあと：分野ごとの正解数で増える飾り（設備とは別に表示） */
function studyTrail() {
  const cc = A.catCorrect();
  const its = D.qa.categories.filter(k => F.catDeco[k.id]).map(k => { const n = cc[k.id] || 0; const tier = F.catTiers.filter(x => n >= x).length; if (!tier) return '';
    const next = F.catTiers[tier];
    return `<button class="trail" data-trail="${esc(k.label)}：正解 ${n}問${next ? `（あと${next - n}問で次の絵）` : '（最高段階）'}">${pic(F.catDeco[k.id][tier - 1], F.catEmoji[k.id].repeat(tier), 'tspr', k.label)}</button>`; }).filter(Boolean);
  return its.length ? `<div class="card trailbox"><div class="small"><b>📚 学習のあしあと</b> <span class="muted">クイズの正解で増える飾り（設備ではありません）</span></div><div class="trails">${its.join('')}</div><div class="small muted" id="trailMsg">絵をタップすると、分野と正解数が出ます。</div></div>` : '';
}
function viewHome() {
  giftRefresh(); levCheck();
  const lv = level(); const th = thresholds(); const g = gap(); const c = f.cow; const st = mainStage(c);
  const rest = onRest(); const ms = missions(); const t = today();
  if (f.needSucc) { location.hash = '#farm/succ'; return; }
  const msgs = f.msg.splice(0); if (msgs.length) { newsAdd(msgs); A.save(); }
  const ph = F.feed.phase[phase(c)].label;
  const showOpen = showWindow();
  const fieldTodo = fieldTasksOpen().length;
  let status = `${healthLabel(lv)}${f.ail ? `（${esc(ailName(f.ail.id))}）` : ''}`;
  if (rest) status += `・おやすみ届中（〜${rest.to}）`;
  const death = th[3] - g;
  V().innerHTML = `${ledgerPop()}
  ${KIDS ? '' : `<div class="search" style="position:static"><form id="qf"><input type="search" id="qq" placeholder="聞かれたことを検索（例：WCS 水分）" enterkeyhint="search"></form></div>`}
  ${levCard()}
  ${welcomeCard()}
  ${fatGiftCard()}
  ${f.restore && apiBase() ? `<div class="card evcard evtop good major"><div class="evhead">🛟 牧場の復元が届いています</div><div class="evbody"><span style="font-size:40px">🛟</span><div><div class="evtitle">${esc(f.restore.n || '元の牧場')}（Lv${f.restore.lv || '?'}）</div><div class="small">${f.restore.at ? esc(ymd(f.restore.at)) + ' の控え。' : ''}復元すると、この端末の今の牧場と記録は置きかわります。</div></div></div><button class="btn pri block" id="rsGo" style="margin-top:6px">復元する</button></div>` : ''}${(f.net && f.net.gifts || []).length && apiBase() ? (g0 => (o => `<a class="card tap evcard evtop good major${o ? ' occ occ-' + o.id : ''}" href="#farm/gift"><div class="evhead">${o ? `${o.emoji} ${esc(o.head || o.label)}！` : '🎁 プレゼントが届きました！'}</div><div class="evbody">${o ? giftPic(g0, 'spr md') : '<span style="font-size:44px">🎁</span>'}<div><div class="evtitle">${f.net.gifts.length}件 届いています</div><div class="small">${esc(g0.m || '')}</div>${g0.pp ? `<div class="small"><b>${esc(giftPtLabel(g0.pp))}</b></div>` : ''}</div></div><div class="evgo">タップして受け取る →</div></a>`)(giftOcc(g0)))(f.net.gifts[0]) : ''}
  ${!KIDS && window.KOURYU && apiBase() ? KOURYU.homeCard() : ''}
  ${f.pendingBreed === today() && canBreed(f.cow) ? `<a class="card tap evcard evtop good" href="#farm/breed/main" style="display:block;text-decoration:none;color:inherit"><b>💕 ${KIDS ? 'お父さん牛をえらびましょう' : '発情を見つけました。種雄牛を選びます'}</b><div class="small muted">今日のうちに決めます →</div></a>` : ''}
  ${(() => { const tut = showTutOk(); if (!tut && !(showOpen && f.showWatch !== showKey())) return ''; const img = asset('show-venue');
    return `<a class="showtop" href="#farm/show">${img ? `<img src="${img}" alt="">` : ''}<span class="st-in"><b>🏆 共進会が開催されます</b><span>${tut ? '見学できます。牛を見て、順位を予想してみましょう →' : `${esc(F.show.levels[f.qual].label)}・${mon(fToday())}月${F.show.lastDay}日まで。出品も見学もできます →`}</span></span></a>`; })()}
  ${tutCard()}
  ${tourNewCard()}
  ${holdCard()}
  ${!KIDS && F.pasture && F.subsidy && f.sub && f.sub.adv ? `<a class="card tap evcard evtop bad" href="#farm/subsidy" style="display:block;text-decoration:none;color:inherit"><b>🧑‍🌾 補助金：${esc(subAdvCfg().title)}</b><div class="small">要望調査の答えについて、取り下げるかどうかを決めてください →</div></a>` : ''}
  ${eventCard()}${SY() ? STORY.cardHtml() : ''}
  ${scene()}
  <div class="card stat">
    <div class="row" style="align-items:center;gap:6px"><b style="font-size:17px">${esc(c.name)}</b><span class="badge b-ok">${STN[st]}</span><span class="badge ${lv ? 'b-prop' : 'b-ok'}">${status}</span></div>
    <div class="small muted">${esc(f.name || 'わたしの牧場')}・Lv${farmLv()}・${title()}・${ph}${lactating(c) ? `・乳量 ${r1(c.milkToday || 0)}kg/日` : ''}</div>
    <div class="small">📅 ${calLabel()}　<span class="muted">（お世話1日で4日進む）</span></div>
    <div class="small">🤝 地域の信頼：${gwLabel()}　👪 家族のゆとり：${famLabel()}${f.corp ? `　🏛️ 法人（やる気：${moraleLabel()}）` : ''}</div>
    ${f.honors.nogyoshi || f.honors.award || f.honors.emperor ? `<div class="small">${f.honors.nogyoshi ? '🎖️農業士 ' : ''}${f.honors.award ? '🏆とちぎ元気大賞 ' : ''}${f.honors.emperor ? '🏅天皇杯' : ''}</div>` : ''}
    <div class="small">💰 <span class="money-now">${moneyStr()}${f.debt ? `　<span style="color:var(--red)">つけ ${lpStr(f.debt)}</span>` : ''}</span>　🌾 粗飼料 ${Math.floor(f.stock.rough)}　🥣 配合 ${Math.floor(f.stock.conc)}　🐄 ${all().length}/${cap()}頭</div>
    ${f.show && !rest ? `<div class="small" style="color:${death <= 7 ? 'var(--red)' : 'var(--sub)'}">あと${death}日お世話がないと、${esc(c.name)}は${KIDS ? '重い病気になって' : '死んで'}しまいます</div>` : ''}
    ${!KIDS && mult() > 1 ? `<div class="small muted">ベテラン管理：知識の定着が進んでいるので、不調になるまで${th[0]}日の余裕があります</div>` : ''}
  </div>
  ${msgs.length ? `<div class="card ncard"><div class="nhead">📬 お知らせ（${msgs.length}件）</div>${msgs.map(m => `<div class="nrow">${esc(m)}</div>`).join('')}</div>` : ''}
  ${(f.news || []).length ? '<a class="small" href="#farm/news" style="display:block;text-align:right;margin:2px 4px 6px">📬 過去のお知らせを見る →</a>' : ''}
  ${SY() ? STORY.homeHtml() : ''}
  ${newYearCard()}
  ${(() => { const iss = KIDS ? scaleIssues() : []; return iss.length ? `<a class="card tap evcard bad" href="#farm/shop" style="display:block;text-decoration:none;color:inherit">⚠️ 規模に対して足りない設備：${iss.map(r => esc(r.label)).join('、')}<div class="small muted">${esc(iss[0].why)}</div></a>` : ''; })()}
  ${f.corp && f.corp.kessan ? '<a class="card tap evcard bad" href="#farm/corp" style="display:block;text-decoration:none;color:inherit">📒 決算の時期です。会計ソフトで決算をしましょう（3問）→</a>' : ''}
  ${f.feedMode === 'manual' && (() => { const n = dailyNeed(); return f.stock.rough < n.r * 3 || f.stock.conc < n.c * 3; })() ? '<a class="say" href="#farm/feed" style="display:block;margin:8px 0;text-decoration:none">⚠️ 飼料の在庫が3日分を切っています。「🛒 飼料」で買い足しましょう</a>' : ''}
  ${f.ail ? `<a class="btn pri block big-btn" href="#farm/treat">🩺 手当てする（あと${f.ail.left}${KIDS ? '回' : '問'}）</a>`
    : f.lastDay === t ? `<div class="card small">今日のお世話は済みました。${f.today.sum ? esc(f.today.sum) : ''}</div>`
    : `<a class="btn pri block big-btn" href="#farm/care">🧺 今日のお世話（約1分）</a>`}
  ${KIDS ? '<a class="btn block big-btn" href="#farm/games" style="margin-top:8px;background:#fff3c4;border-color:#e0a800">🎮 ゲームでポイントをかせぐ</a>' : studyTrail()}
  <h3>今日のミッション</h3>
  <div class="card">${ms.map(m => `<a class="mis ${m.ok ? 'ok' : ''}" href="${m.href}">${m.ok ? '✅' : '⬜'} ${esc(m.label)}</a>`).join('')}</div>
  <div class="grid3">
    ${KIDS ? `<a class="tile s" href="#farm/games"><b>🎮 ゲーム</b><span>ポイントをかせぐ</span></a>
    <a class="tile s" href="#farm/roulette"><b>🎡 ルーレット</b><span>${((S().kids || {}).rou || {}).d === t ? '今日は回したよ' : '1日1回まわせる'}</span></a>` : `<a class="tile s" href="#learn"><b>✏️ クイズ</b><span>学習ポイントを稼ぐ</span></a>
    <a class="tile s" href="#learn/k"><b>🐄 牛群検定</b><span>${(() => { const k = S().kentei; const c = k ? Object.values(k.pass || {}).filter(x => x.n >= 2).length : 0; return c ? `習得 ${c}/10` : '成績表を読む道場'; })()}</span></a>
    <a class="tile s" href="#farm/play"><b>🎮 あそぶ</b><span>${window.ASOBU ? ASOBU.tile() : 'ミニゲーム'}</span></a>
    <a class="tile s" href="#farm/consult"><b>📞 相談</b><span>${f.consult.d === t && f.consult.ok !== null && f.consult.ok !== undefined ? '回答済み・練習もできます' : '1件届いています'}</span></a>`}
    <a class="tile s" href="#farm/field"><b>🌱 圃場</b><span>${fieldTodo ? `作業${fieldTodo}件` : '今月の作業なし'}</span></a>
    <a class="tile s" href="#farm/herd"><b>📒 牛台帳</b><span>${all().length}頭</span></a>
    ${KIDS ? '' : `<a class="tile s" href="#farm/breed/herd"><b>🧬 種雄牛</b><span>交配と血統</span></a>
    <a class="tile s" href="#farm/feed"><b>🛒 飼料</b><span>${f.feedMode === 'manual' ? '自分で選ぶ' : '自動で購入'}</span></a>`}
    <a class="tile s" href="#farm/shop"><b>🏗️ 設備</b><span>買い物・拡張</span></a>
    ${fatHas() ? `<a class="tile s" href="#farm/fat"><b>🐂 肥育牛舎</b><span>${f.fat.list.length}/${fatCap()}頭${fatHasL() ? `・大 ${fatPens().length}/${fatPenMax()}房` : ''}${f.fat.list.some(c => !c.va && (c.stage === 'mid' || c.stage === 'late')) || fatPens().some(p => !p.va && p.cattle.length && ['mid', 'late'].includes(fatPenStage(p).id)) ? '・<b style="color:var(--red)">要決定</b>' : ''}</span></a>` : ''}
    <a class="tile s" href="#farm/maint"><b>🔧 保守・修理</b><span>${(n => n ? `<b style="color:var(--red)">故障 ${n}件</b>` : '点検・修理')(Object.values(f.mt).filter(x => x.down).length)}</span></a>
    <a class="tile s" href="#farm/show"><b>🏆 共進会</b><span>${showOpen ? '<b style="color:var(--red)">開催中</b>' : '次回 ' + nextShow()}</span></a>
    ${(() => { const tt = tileText(); return !KIDS && window.KOURYU ? `<a class="tile s" href="#farm/swap"><b>🤝 交流</b><span id="tX">${tt.tX}</span></a>` : `<a class="tile s" href="#farm/swap/p"><b>🤝 提携する</b><span id="tP">${tt.tP}</span></a>
    <a class="tile s" href="#farm/swap/lend"><b>🚚 預託放牧</b><span id="tL">${tt.tL}</span></a>
    <a class="tile s" href="#farm/swap/give"><b>🐄 牛を${KIDS ? 'ゆずる' : '譲る'}</b><span id="tG">${tt.tG}</span></a>
    <a class="tile s" href="#farm/swap/in"><b>📥 受け入れる</b><span id="tI">${tt.tI}</span></a>`; })()}
    ${KIDS || !F.pasture || !F.subsidy ? '' : `<a class="tile s" href="#farm/pasture"><b>🏞️ 公共牧場</b><span>${(n => n ? n + '頭 預け中' : '育成牛を預ける')((f.away || []).filter(a => a.pub).length)}</span></a>
    <a class="tile s" href="#farm/subsidy"><b>📝 補助金</b><span>${f.sub && f.sub.adv ? '<b style="color:var(--red)">普及指導員から連絡</b>' : (a => a ? { applied: '審査中', granted: '<b style="color:var(--red)">交付決定</b>', built: '<b style="color:var(--red)">実績報告を</b>' }[a.st] : subReqOpen() != null ? '<b style="color:var(--red)">要望調査が来ています</b>' : '要望調査・申請')(f.sub && f.sub.app)}</span></a>`}
    <a class="tile s" href="#farm/corp"><b>📈 経営</b><span>${f.corp ? '法人・従業員' : 'レポート・法人化'}</span></a>
    ${Object.values(f.items).some(n => n > 0) ? `<a class="tile s" href="#farm/items"><b>🎒 持ち物</b><span>${Object.values(f.items).reduce((a, n) => a + n, 0)}個</span></a>` : ''}
    <a class="tile s" href="#farm/zukan"><b>📖 図鑑</b><span>集めた記録</span></a>
    <a class="tile s" href="#farm/card"><b>🖼️ 記念カード</b><span>画像で保存</span></a>
  </div>
  ${KIDS ? '' : '<a class="btn block" href="#farm/rec" style="margin-top:10px">📊 学習記録・集計コード・専門員の方へ</a>'}`;
  V().querySelectorAll('[data-trail]').forEach(b => b.onclick = () => { $('trailMsg').textContent = b.dataset.trail; });
  bindNewYear(); bindLedger(); bindHold(); bindWelcome(); bindFatGift(); homeSync(); if (SY()) STORY.bindHome();
  const tourGo = () => { if (tourSt || !document.querySelector('.grid3')) return; if (document.getElementById('agree')) { setTimeout(tourGo, 600); return; } tourStart(); };
  if (f.tourAgain) { f.tourAgain = 0; setTimeout(tourGo, 350); } else if (!f.tour && f.careDays === 0 && !f.needSucc) setTimeout(tourGo, 350);
  if ($('tourNewGo')) { $('tourNewGo').onclick = () => { tourStart(); }; $('tourNewX').onclick = () => { f.tourV = TOUR_V; A.save(); viewHome(); }; }
  const rsg = $('rsGo'); if (rsg) rsg.onclick = async () => {
    if (!await askOk('運営が用意した控えで、この端末の牧場と記録を置きかえます。よろしいですか？')) return;
    rsg.disabled = true; rsg.textContent = '復元しています…';
    try { await restoreClaim(); } catch (e) { rsg.disabled = false; rsg.textContent = '復元する'; A.toast(e.message || 'うまくいきませんでした'); }
  };
  const tsk = $('tutskip'); if (tsk) tsk.onclick = ev => { ev.preventDefault(); f.tut = Object.assign(f.tut || {}, { skip: 1 }); A.save(); viewHome(); };
  if ($('qf')) $('qf').onsubmit = e => { e.preventDefault(); const q = $('qq').value.trim(); A.setAsk(q); location.hash = '#ask'; };
  annRun();
}

/* 前の日の収支のお知らせ（その日の最初に1回だけ） */
function ledgerPop() {
  const L = f.ledPrev; if (!L || L.seen) return '';
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const i = sum(L.in), o = sum(L.out), net = Math.round(i - o);
  const rows = (obj, sign) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="lrow"><span>${esc(k)}</span><b>${sign}${Math.round(v * 10) / 10}</b></div>`).join('');
  const n = dailyNeed(); const dr = n.r > 0 ? Math.floor(f.stock.rough / n.r) : 0; const dc = n.c > 0 ? Math.floor(f.stock.conc / n.c) : 0;
  const yest = L.d === SH.addDays(today(), -1);
  return `<div class="ledov" id="ledov"><div class="ledbox"><div class="small muted">${yest ? 'きのう' : '前回'}（${Number(L.d.slice(5, 7))}月${Number(L.d.slice(8, 10))}日）の収支</div>
  <div class="lednet ${net >= 0 ? 'plus' : 'minus'}">${net >= 0 ? '+' : '−'}${Math.abs(net)}<small>LP</small></div>
  <div class="ledcols"><div><div class="lhead">入ったポイント　+${Math.round(i)}</div>${rows(L.in, '+') || '<div class="lrow muted"><span>なし</span></div>'}</div>
  <div><div class="lhead">出たポイント　−${Math.round(o)}</div>${rows(L.out, '−') || '<div class="lrow muted"><span>なし</span></div>'}</div></div>
  <div class="small muted" style="margin-top:8px">${KIDS ? 'えさ' : '餌'}の残り：粗飼料 約${dr}日分・配合 約${dc}日分${f.feedMode === 'manual' ? '' : `（足りない分は自動で購入し、${KIDS ? 'えさ' : '餌'}代として引かれます）`}<br>今のポイント：${moneyStr()}${f.debt ? `・つけ ${lpStr(f.debt)}` : ''}</div>
  <button class="btn pri block" id="ledok" style="margin-top:10px">とじる</button></div></div>`;
}
function bindLedger() { const b = $('ledok'); if (!b) return; b.onclick = () => { f.ledPrev.seen = true; A.save(); const o = $('ledov'); if (o) o.remove(); }; }

/* ---------- 毎日のお世話 ---------- */
let care = null;
function signFor() {
  const c = f.cow; const m = mon(fToday());
  if (care.estrus) return F.signs.find(s => s.id === 'estrus');
  const cand = [];
  if (all().some(x => x.hoof < 40)) cand.push('lame');
  if (all().some(x => lactating(x) && x.scc >= 3)) cand.push('udder');
  if (c.coat < 30) cand.push('dirty');
  if ((m === 7 || m === 8) && rnd() < 0.6) cand.push('heat');
  if ((f.stock.roughQ || 1) < 0.45 && !(f.fac['robot-rake'] && rnd() < 0.6)) cand.push('leftover');
  const id = cand.length ? cand[Math.floor(rnd() * cand.length)] : (rnd() < 0.7 ? 'ok' : 'dirty');
  return F.signs.find(s => s.id === id);
}
function viewCare() {
  if (f.ail) { location.hash = '#farm/treat'; return; }
  const t = today();
  if (f.lastDay === t) { V().innerHTML = back() + `<div class="card">今日のお世話は済みました。${esc(f.today.sum || '')}</div>`; return; }
  if (!care || care.d !== t) {
    const c = f.cow;
    if (KIDS && f.pendingBreed && f.pendingBreed !== t) { if (canBreed(c)) kidsBreed('hol'); else f.pendingBreed = null; }
    c.cyc = canBreed(c) ? c.cyc : 0;
    const estrus = canBreed(c) && (c.cyc % F.time.estrusCycle === 0);
    care = { d: t, estrus, step: 0, sign: null, signOK: null, feeds: {}, milk: [], milkOK: null, clean: null, brush: false, trim: false };
    care.sign = signFor(); care.fatOn = fatList().length > 0; care.fatFeed = {}; care.grpOn = fatPens().length > 0; care.grpFeed = {};
    if (KIDS) { care.opts = [care.sign.a]; care.milkOK = true; care.milk = F.milking.steps.slice(); feedGroups().forEach(g => { care.feeds[g] = groupInfo(g).best; }); }   // 子ども用：えさ選びと搾乳の手順は自動
  }
  if (care.grpOn == null) { care.grpOn = fatPens().length > 0 && workUsed() + WORK_COST.fat <= workCap().n; care.grpFeed = {}; }   // その日の途中で房ができたとき
  workClamp();
  const c = f.cow; const s = care.sign;
  const ph = phase(c); const phase0 = F.feed.phase[ph];
  const anyLact = all().some(lactating);
  const opts = s.id === 'estrus' ? [s.a, ...s.wrong] : [s.a, ...s.wrong];
  care.opts = care.opts || A.shuffle(opts);
  if (!care.mOrder) care.mOrder = A.shuffle(F.milking.steps);
  V().innerHTML = back() + `<h2>今日のお世話</h2>
  ${f.careDays === 0 ? `<div class="card small tutcard"><b>🔰 はじめてのお世話</b><br>①から順に選んで、最後に「お世話を終える」を押します。${KIDS ? '' : '選んだ時点では、合っているかどうかは出ません。結果は、牛の体調や乳量、集乳車の評価に表れます。'}</div>` : ''}
  <div class="card"><h3 style="margin-top:0">① 見回り</h3>
    <div class="row" style="align-items:center;flex-wrap:nowrap">${pic(s.img, s.emoji, 'spr md', '')}<p style="margin:0">${esc(c.name)}の様子：<b>${esc(s.text)}</b></p></div>
    ${care.opts.map(o => `<button class="btn opt ${KIDS ? (care.signOK !== null && o === s.a ? 'ok' : '') + (care.signPick === o && o !== s.a ? ' ng' : '') : care.signPick === o ? 'pri' : ''}" data-sg="${esc(o)}" ${KIDS && care.signOK !== null ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
    ${!KIDS ? '' : care.signOK === false ? `<p class="small">正しくは「${esc(s.a)}」。</p>` : care.signOK && s.id === 'estrus' ? (KIDS ? '<p class="small">よく気づきました。お世話のあとで、獣医さんにお願いします。</p>' : '<p class="small">発情を見つけました。お世話のあとで種雄牛を選びます。</p>') : ''}
  </div>
  <div class="card"><h3 style="margin-top:0">② 給餌</h3>
    ${KIDS ? '<p class="small">🌾 牛の体に合ったごはんを、えらんであげました。</p>' : f.fac.autofeeder ? '<p class="small">自動給餌機が、牛ごとのステージに合った配合で給餌します。</p>' : `<p class="small">群に分けて配合を選びます（群の中では同じ配合になります）。</p>${feedGroups().map(g => { const gi = groupInfo(g); const ch = care.feeds[g]; return `<div style="margin-top:8px"><b>${FGN[g]}</b>（${gi.cs.length}頭：${Object.entries(gi.ph).map(([l, n]) => `${esc(l)}${n}`).join('・')}）
    ${F.feed.options.map(o => `<button class="btn opt ${ch === o.id ? 'pri' : ''}" data-fd="${g}:${o.id}">${esc(o.label)}</button>`).join('')}</div>`; }).join('')}`}
    <p class="muted small">在庫：粗飼料 ${Math.floor(f.stock.rough)}（品質 ${Math.round((f.stock.roughQ || 0) * 100)}）・配合 ${Math.floor(f.stock.conc)}。足りない分は購入（乾草 ${F.feed.price.hay}LP・配合 ${F.feed.price.conc}LP/頭日）。</p>
  </div>
  ${anyLact ? `<div class="card"><h3 style="margin-top:0">③ 搾乳</h3>
    ${KIDS ? '<p class="small">🥛 おっぱいをきれいにふいてから、やさしくしぼりました。</p>' : hasRobot() ? '<p class="small">搾乳ロボットが搾乳します。</p>' : `<p class="small">正しい順にタップ：</p>
    <div class="seq">${care.milk.map((m, i) => `<span class="chip on">${i + 1} ${esc(m)}</span>`).join('') || '<span class="muted small">（まだ）</span>'}</div>
    <div class="row">${care.mOrder.map(m => `<button class="btn" data-mk="${esc(m)}" ${care.milk.includes(m) || care.milkOK !== null ? 'disabled' : ''}>${esc(m)}</button>`).join('')}</div>
    ${care.milk.length ? '<button class="btn" id="mreset">やり直す</button>' : ''}`}
  </div>` : ''}
  <div class="card"><h3 style="margin-top:0">${anyLact ? '④' : '③'} 清掃・敷料</h3>
    <div class="row"><button class="btn ${care.clean === 'full' ? 'pri' : ''}" data-cl="full">除ふん＋敷料交換${KIDS ? '' : '（1枠）'}</button><button class="btn ${care.clean === 'half' ? 'pri' : ''}" data-cl="half">除ふんだけ</button></div></div>
  ${fatCareCard()}${fatPenCard()}
  <div class="card"><h3 style="margin-top:0">手入れ（任意）</h3>
    <div class="row"><button class="btn ${care.brush ? 'pri' : ''}" id="br">🪮 ブラッシング${KIDS ? '' : '（1枠）'}</button>${all().some(x => x.hoof < 70) ? `<button class="btn ${care.trim ? 'pri' : ''}" id="tr">🦶 削蹄${KIDS ? '' : '（2枠）'}</button>` : ''}</div>
    ${KIDS ? '' : (w => `<p class="small" id="workline" style="margin:8px 0 0"><b>今日の作業枠：${workUsed()} / ${w.n}</b>　<span class="muted">${w.why.join('、')}。敷料交換は1枠${fatList().length ? '、肥育牛の観察と給餌は1枠' : ''}${fatPens().length ? '、肥育牛舎（大）の観察と給餌は1枠' : ''}。見回り・給餌・搾乳・除ふんは枠を使いません。</span></p>`)(workCap())}</div>
  <button class="btn pri block big-btn" id="fin" ${careReady(anyLact) ? '' : 'disabled'}>お世話を終える</button>`;
  V().querySelectorAll('[data-sg]').forEach(b => b.onclick = () => { care.signPick = b.dataset.sg; care.signOK = b.dataset.sg === s.a; keep(viewCare); });
  V().querySelectorAll('[data-fd]').forEach(b => b.onclick = () => { const [g, id] = b.dataset.fd.split(':'); care.feeds[g] = id; keep(viewCare); });
  V().querySelectorAll('[data-mk]').forEach(b => b.onclick = () => {
    care.milk.push(b.dataset.mk);
    if (care.milk.length === F.milking.steps.length) care.milkOK = care.milk.every((m, i) => m === F.milking.steps[i]);
    keep(viewCare);
  });
  const mr = $('mreset'); if (mr) mr.onclick = () => { care.milk = []; care.milkOK = null; keep(viewCare); };
  V().querySelectorAll('[data-cl]').forEach(b => b.onclick = () => { if (b.dataset.cl === 'full' && care.clean !== 'full' && !workFits(WORK_COST.full)) return; care.clean = b.dataset.cl; keep(viewCare); });
  $('br').onclick = () => { if (!care.brush && !workFits(WORK_COST.brush)) return; care.brush = !care.brush; keep(viewCare); };
  const tr = $('tr'); if (tr) tr.onclick = () => { if (!care.trim && !workFits(WORK_COST.trim)) return; care.trim = !care.trim; keep(viewCare); };
  const fo = $('fatOn'); if (fo) fo.onclick = () => { if (!care.fatOn && !workFits(1)) { keep(viewCare); return; } care.fatOn = !care.fatOn; keep(viewCare); };
  V().querySelectorAll('[data-ff]').forEach(b => b.onclick = () => { const [id, k] = b.dataset.ff.split(':'); care.fatFeed[id] = k; keep(viewCare); });
  const go = $('grpOn'); if (go) go.onclick = () => { if (!care.grpOn && !workFits(1)) { keep(viewCare); return; } care.grpOn = !care.grpOn; keep(viewCare); };
  V().querySelectorAll('[data-gf]').forEach(b => b.onclick = () => { const [id, k] = b.dataset.gf.split(':'); care.grpFeed[id] = k; keep(viewCare); });
  fatBind(viewCare);
  $('fin').onclick = finishCare;
}
/* 群分け給与：搾乳牛群と乾乳・育成牛群で、別々に配合を選ぶ */
const fgrp = c => lactating(c) ? 'L' : 'D';
const FGN = { L: '搾乳牛群', D: '乾乳・育成牛群' };
function groupInfo(g) {
  const cs = all().filter(c => fgrp(c) === g); const cnt = {}; const ph = {};
  cs.forEach(c => { const p = F.feed.phase[phase(c)]; cnt[p.best] = (cnt[p.best] || 0) + 1; ph[p.label] = (ph[p.label] || 0) + 1; });
  const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (a === 'std' ? -1 : b === 'std' ? 1 : 0))[0];
  const why = cs.map(c => F.feed.phase[phase(c)]).find(p => p.best === best);
  return { cs, best, ph, why: why ? why.why : '' };
}
const feedGroups = () => ['L', 'D'].filter(g => all().some(c => fgrp(c) === g));
function feedOf(c) { return f.fac.autofeeder ? F.feed.phase[phase(c)].best : ((care && care.feeds && care.feeds[fgrp(c)]) || 'std'); }
function careReady(anyLact) {
  return care.signOK !== null && (f.fac.autofeeder || feedGroups().every(g => care.feeds[g])) && (!anyLact || hasRobot() || care.milkOK !== null) && care.clean;
}
function keep(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }
function feedScoreFor(c) {
  if (f.fac.autofeeder) return 1;
  const ids = F.feed.options.map(o => o.id);
  const d = Math.abs(ids.indexOf(feedOf(c)) - ids.indexOf(F.feed.phase[phase(c)].best));
  const sfd = scaleIssues().find(r => r.kind === 'feeding');   // ミキサーが足りない：無い −10%・小さすぎ −5%
  const mix = f.fac['mixer-sp'] ? 0.12 : f.fac.mixer ? 0.1 : f.fac['mixer-s'] ? 0.05 : 0;
  return Math.max(0, Math.min(1, [1, 0.6, 0.2][d] + mix + (f.fac.frontloader ? 0.03 : 0) + (f.fac['robot-rake'] ? 0.1 : 0) - (sfd ? (sfd.small ? 0.05 : 0.1) : 0) + (kl(6) ? 0.05 : 0)));
}
/* 作業枠：任意の作業（敷料交換・ブラッシング・削蹄）に使う、1日の手の数。やる気・家族・従業員で増減する */
const WORK_COST = { full: 1, brush: 1, trim: 2, fat: 1 };   // fat：肥育牛の観察と給餌（何頭でも1）
function workCap() {
  if (KIDS) return { n: 99, why: [] };
  let n = 3; const why = ['基本 3'];
  const lv = SY() ? STORY.moodLv() : null;
  if (lv != null) { const d = [-1, -1, 0, 1, 2][lv] || 0; if (d) { n += d; why.push(`やる気 ${d > 0 ? '+' : '−'}${Math.abs(d)}`); } }
  const fam = f.ev.fam;
  if (fam < 25) { n -= 1; why.push('家族が手伝ってくれない −1'); }
  else if (fam >= 70) { n += 1; why.push('家族の手伝い +1'); }
  if (f.ev.child.joined && fam >= 40) { n += 1; why.push('就農した子 +1'); }
  const tr = f.ev.trainee && f.ev.trainee.good && f.ev.trainee.until > f.careDays ? 1 : 0;
  const stf = (f.corp && f.corp.morale >= 30 ? f.corp.staff : 0) + tr;
  if (stf) { n += stf; why.push(`従業員・研修生 +${stf}`); }
  else if (f.corp && f.corp.staff) why.push('従業員はやる気が低く、手が増えない');
  if (f.wx) { n += f.wx; why.push(f.wx > 0 ? `提携牧場の手伝い・差し入れ +${f.wx}` : `提携牧場の手伝いに出る −${-f.wx}`); }   // 交流（次のお世話の日だけ）
  return { n: Math.max(1, n), why };
}
const workUsed = () => (care.clean === 'full' && !(f.bedFree > 0) ? WORK_COST.full : 0) + (care.brush ? WORK_COST.brush : 0) + (care.trim ? WORK_COST.trim : 0) + (care.fatOn && fatList().length ? WORK_COST.fat : 0) + (care.grpOn && fatPens().length ? WORK_COST.fat : 0);
const workClamp = () => { const n = workCap().n; if (workUsed() > n && care.trim) care.trim = false; if (workUsed() > n && care.brush) care.brush = false; if (workUsed() > n && care.fatOn) care.fatOn = false; if (workUsed() > n && care.grpOn) care.grpOn = false; if (workUsed() > n && care.clean === 'full') care.clean = 'half'; };
const workFits = add => { if (workUsed() + add <= workCap().n) return true; A.toast(`今日はもう手が回りません（作業枠 ${workUsed()}/${workCap().n}）`); return false; };
/* 預け先からのたより：預託放牧・公共牧場に預けている牛の様子が、写真つきで届く（data/farm.json の agistMail）。
   お世話 every 日ごとに1頭ぶん。写真と文は季節（放牧の時期か冬か）に合うものから選ぶ。様子を伝えるだけで、牛の状態は変えない */
function awayFit(a) {   // 預け先との相性（預けた時に決まる。預ける前には分からない）。割合は data/farm.json の agistMail.fit（ゲームの設定）
  if (a.fit) return a; const M = F.agistMail || {}; const R = M.fit || {}; const r = rnd();
  a.fit = r < (R.bad || 0) ? 'bad' : r < (R.bad || 0) + (R.good || 0) ? 'good' : 'ok';
  if (a.fit === 'bad') { const ks = Object.keys(M.bad || {}); if (ks.length) a.badK = ks[Math.floor(rnd() * ks.length)]; else a.fit = 'ok'; }
  return a;
}
const awayBadMax = a => a.pub ? 3 : 1;   // 悪い知らせの段階（公共牧場は3段階、短い預託放牧は1回だけ）
function agistPick(a) {   // 次に届くたよりの中身を決める（悪い知らせ → 授精・妊娠 → 良い知らせ → ふだんの様子）
  const M = F.agistMail; const c = a.cow; const days = a.pub ? f.careDays - a.fromD : 0;
  if (a.fit === 'bad') {
    if (!a.pub && (a.bad || 0) >= 1) return null;
    a.bad = Math.min(awayBadMax(a), (a.bad || 0) + 1);
    const x = M.bad[a.badK][a.bad - 1]; return { kind: 'bad', img: x.img, text: x.text, lv: a.bad };
  }
  if (a.pub && a.long && M.preg) {   // 県外の預託育成：授精と妊娠の様子だけ伝える（結果は帰ってきた時のまま）
    if (!a.aiMail && days >= 10) { a.aiMail = 1; return { kind: 'ai', ...M.preg.ai }; }
    if (a.aiMail === 1) { a.aiMail = 2; return { kind: 'pg', ...M.preg.pg }; }
  }
  if (a.pub && a.ai && !a.long && M.preg) {
    if (a.aiAt != null && !a.pg) {
      if (c.bred && c.bred.ok) { a.pg = 1; c.bred.checked = true; return { kind: 'pg', ...M.preg.pg }; }
      c.preg = 0; c.cyc = 0; c.bred = null; a.aiAt = null; a.aiTry = (a.aiTry || 0) + 1; return { kind: 'ng', ...M.preg.ng };
    }
    if (a.aiAt == null && !a.pg && (a.aiTry || 0) < 3 && days >= 6 && !(c.preg > 0) && c.parity === 0 && c.age + days >= F.time.breedAge) {
      const sr = sireById(f.sire) || F.sires[0]; breed(c, sr, f.sexed && !sr.beef, true); a.aiAt = f.careDays; return { kind: 'ai', ...M.preg.ai };
    }
  }
  if (a.fit === 'good' && (M.good || []).length && (a.mailed || 0) % 2 === 1) { const G = M.good.filter(y => asset(y.img) || !M.good.some(z => asset(z.img))); f.mailGood = (f.mailGood || 0) + 1; const x = G[(f.mailGood - 1) % G.length]; a.good = (a.good || 0) + 1; return { kind: 'good', img: x.img, text: x.text }; }
  const winter = [12, 1, 2, 3].includes(mon(fToday()));
  const okPic = x => asset(x.img) || !M.list.some(y => asset(y.img));   // 絵のそろったものだけ使う（1枚もない間は全部）
  const all0 = M.list.filter(x => (x.sea === 'w') === winter && okPic(x)); if (!all0.length) return null;
  f.mailRec = (f.mailRec || []).filter(k => all0.some(x => x.img === k)).slice(-(all0.length - 1));   // 牧場全体で、ひととおり届くまで同じ写真はくり返さない
  const pool = all0.filter(x => !f.mailRec.includes(x.img)); const x = pool[Math.floor(rnd() * pool.length)] || all0[0];
  f.mailRec.push(x.img); const tx = x.texts || [x.text]; return { kind: 'norm', img: x.img, text: tx[Math.floor(rnd() * tx.length)] };
}
function agistMail(log) {
  const M = F.agistMail; if (!M || !(f.away || []).length) return;
  let sent = false;
  f.away.forEach(a => { awayFit(a); a.mc = (a.mc || 0) + 1; });
  f.away.slice().sort((a, b) => (b.fit === 'bad') - (a.fit === 'bad')).forEach(a => {   // 悪い知らせは先に届ける
    if (sent || a.mc < (a.mailed ? M.every : M.first)) return;
    const x = agistPick(a); if (!x) return;
    const text = x.text.replace(/\{name\}/g, a.cow.name || '牛');
    a.mc = 0; a.mailed = (a.mailed || 0) + 1; a.lastImg = x.img; sent = true;
    annPush({ k: 'mail', kind: x.kind, lv: x.lv || 0, pub: a.pub ? 1 : 0, name: a.cow.name || '牛', to: a.to, img: x.img, text });
    log.push(`📧 ${a.to}から、${a.cow.name || '牛'}のたよりが届きました：${text}${x.kind === 'bad' ? '（早めに連れて帰ることもできます）' : ''}`);
  });
}
function finishCare() {
  const t = today(); const log = []; const sg = care.sign;
  agistMail(log);
  f.ev.dirty = care.clean === 'half' ? (f.ev.dirty || 0) + 1 : Math.max(0, (f.ev.dirty || 0) - 2);   // 敷料を替えない日が続くと、病気が広がりやすい
  if (care.clean === 'full' && f.bedFree > 0) { f.bedFree--; log.push(`🪵 提携牧場からの敷料で、敷料交換をしました（あと${f.bedFree}回）`); }
  if (f.wx) f.wx = 0;     // 手伝い・差し入れの作業枠は、その日のお世話で使い切る
  // 飼料の消費と購入
  let roughNeed = 0, concNeed = 0;
  all().forEach(c => {
    const need = c.parity >= 1 || c.preg > 0 ? 1 : stageOf(c) >= 1 ? 0.6 : 0.3;
    const r = F.feed.options.find(o => o.id === feedOf(c)).r;
    roughNeed += need * r; concNeed += need * (1 - r);
  });
  const ownUse = Math.min(f.stock.rough, roughNeed); const ownC = Math.min(f.stock.conc, concNeed);
  const manual = f.feedMode === 'manual';
  const buyR = manual ? 0 : roughNeed - ownUse; const buyC = manual ? 0 : concNeed - ownC;
  const fedFrac = manual ? (ownUse + ownC) / Math.max(0.01, roughNeed + concNeed) : 1;
  if (manual && fedFrac < 0.999) log.push(`⚠️ 飼料の在庫が足りず、必要量の${Math.round(fedFrac * 100)}%しか給与できませんでした。「🛒 飼料」で買い足してください`);
  f.stock.rough -= ownUse; f.stock.conc -= ownC;
  const cost = (buyR * F.feed.price.hay + buyC * F.feed.price.conc) * (f.fac['robot-rake'] ? 0.9 : 1) * feedPriceMult() * (kl(8) ? 0.95 : 1);
  if (buyR > 0) f.stock.roughQ = f.stock.rough > 0 ? (f.stock.roughQ * f.stock.rough + 0.6 * buyR) / (f.stock.rough + buyR) : 0.6;
  spendF(cost, 'えさ代'); f.month.feedLp += cost; f.month.own += ownUse; f.month.all += roughNeed;
  const poor = f.debt > F.lp.debtCap;
  if (cost > 0.5) log.push(`飼料を${lpStr(cost)}分購入しました${poor ? '（つけが多く、安い飼料しか買えません）' : ''}`);
  // 給与の見直しをしないまま続けると、牛の体に出る（起きてから原因を伝える）
  if (!KIDS && !f.fac.autofeeder) { f.fmiss = f.fmiss || {}; const ids = F.feed.options.map(o => o.id);
    feedGroups().forEach(g => { const gi = groupInfo(g); const ch = care.feeds[g];
      if (ch === gi.best) { f.fmiss[g] = 0; return; }
      const n = f.fmiss[g] = (f.fmiss[g] || 0) + 1; if (n !== 2 && !(n > 2 && n % 3 === 2)) return;
      const dir = ids.indexOf(ch) - ids.indexOf(gi.best); gi.cs.forEach(c => { c.bcs = clamp(c.bcs + (dir < 0 ? -0.1 : 0.1), 2.0, 4.5); });
      const lb = id => F.feed.options.find(o => o.id === id).label;
      if (!failWhy('feed')) { log.push(`⚠️ ${FGN[g]}の牛が${dir < 0 ? '痩せてきました' : '太ってきました'}。`); return; }
      log.push(`⚠️ ${FGN[g]}の牛が${dir < 0 ? '痩せてきました' : '太ってきました'}。${n}日続けて「${lb(ch)}」を与えたためです。この群（${Object.entries(gi.ph).map(([l, k]) => `${l}${k}`).join('・')}）には「${lb(gi.best)}」が合っていました。${gi.why}${dir < 0 ? '' : '太りすぎは、分娩前後の病気のもとになります。'}`); }); }
  // 1頭ずつ1お世話日を進める
  const born = [];
  let milkSum = 0; const mk = { pot: 0, n: 0, fs: 0, r: 0, comp: 0, br: 0, scc: 0 };
  all().forEach(c => {
    const fs = feedScoreFor(c) * (poor ? 0.6 : 1) * fedFrac;
    stepCow(c, fs, born, log);
    const kg = milkKg(c, fs, { milkOK: hasRobot() ? true : care.milkOK, heatOK: sg.id === 'heat' && care.signOK });
    if (lactating(c)) { mk.n++; mk.pot += milkKg(c, 1, { milkOK: true, heatOK: sg.id === 'heat' }); mk.fs += fs; mk.r += F.feed.options.find(o => o.id === feedOf(c)).r; mk.comp += c.t.comp || 0; mk.br += { jer: 1.0, bs: 0.2 }[c.breed] || 0; mk.scc += c.scc; }
    const mm = f.ev.mods.milk; const kg2 = (mm && f.careDays < mm.until ? kg * mm.mult : kg) * (SY() ? STORY.milkMult() : 1);   // やる気・自分の体調
    c.milkToday = kg2; milkSum += kg2;
    if (lactating(c)) f.month.scc.push(c.scc);
  });
  f.month.milk += milkSum * F.time.farmDays;
  if (!KIDS) {
    if (care.signOK === false) { const why = failWhy('sign');
      if (sg.id === 'estrus') log.push(`⚠️ ${f.cow.name}の発情を見逃しました。次の周期まで授精できません。`);
      if (why) log.push(`⚠️ 見回りでの見落としが続いています。今日の様子「${sg.text}」は「${sg.a}」のサインでした。`); }
    if (!hasRobot() && care.milkOK === false && mk.n) log.push(`⚠️ 乳の出が悪く、乳質も落ちぎみです。${failWhy('milk') ? `搾乳の手順が正しくなかったためです。正しくは ${F.milking.steps.join('→')}。${F.milking.why}` : ''}`);
  }
  // 見回りの効果
  if (care.signOK) {
    if (sg.id === 'udder') all().forEach(c => { if (c.scc >= 3) c.scc--; });
    if (sg.id === 'lame') all().forEach(c => { if (c.hoof < 40) c.hoof = 60; });
    if (sg.id === 'dirty') all().forEach(c => { c.coat += 5; });
  }
  // 子牛の誕生と出荷
  born.forEach(b => handleBirth(b, log));
  fatDay(log);
  f.herd.filter(c => c.breed === 'f1' && c.age >= F.time.f1Ship).forEach(c => { if (fatHas() && f.fat.keep && f.fat.list.length < fatCap()) { fatAdd(c, log); c.gone = true; return; } const p = f1Price(c); earnF(p, '牛の販売'); log.push(`F1の${c.name}を出荷しました（+${p}LP${c.cc ? `・父 ${sireById(c.sire)?.name || '黒毛和種'}` : ''}${c.weak ? '・難産の影響で発育がやや遅れ' : ''}）`); c.gone = true; });
  f.herd.filter(c => c.parity > F.time.maxParity).forEach(c => { earnF(F.sell.cow, '牛の販売'); log.push(`${c.name}が${F.time.maxParity}産を終えて引退しました（+${F.sell.cow}LP）`); c.gone = true; });
  f.herd = f.herd.filter(c => !c.gone);
  f.guests.forEach(g => {
    if (g.adapt === 'stress' && care.brush) { g.calm = (g.calm || 0) + 1; if (g.calm >= (g.need || 2)) { g.adapt = 'ok'; log.push(`預かり牛の${g.name}が牧場に馴染みました`); } }
    if (g.until < t) {
      if (g.adapt === 'stress') { f.ev.gw = clamp(f.ev.gw - 3, 0, 100); log.push(`預かり牛の${g.name}は、馴染めないまま${g.from || ''}へ帰りました（地域の信頼−3）`); }
      else { f.ev.gw = clamp(f.ev.gw + 2, 0, 100); log.push(`預かり牛の${g.name}は、元気に${g.from || ''}へ帰りました（地域の信頼+2）`); }
    }
  });
  f.guests = f.guests.filter(g => g.until >= t);
  const calmG = f.guests.filter(g => g.adapt !== 'stress'); const stressG = f.guests.filter(g => g.adapt === 'stress');
  if (calmG.length) { f.cow.gp += calmG.some(g => g.compat === 'good') ? 2 : 1; log.push('預かり牛と一緒に過ごし、発育が少し進みました'); }
  if (stressG.length) log.push(`預かり牛の${stressG.map(g => g.name).join('・')}が馴染めず、体調を崩しぎみです。ブラッシングで落ち着かせましょう`);
  // 状態からの不調（給与の誤りが続いたとき）
  if (f.cow.bcs >= 4.0 && !f.ail) { setAil('overfat', 1); log.push(`${f.cow.name}が太りすぎています（過肥）。手当てが必要です`); }
  else if ((f.stock.roughQ || 1) < 0.35 && rnd() < 0.3 && !f.ail) { setAil('spoiled', 1); log.push('品質の悪い粗飼料で食い止まりが起きました'); }
  f.lastDay = t; f.careDays++; f.cal.d += F.time.farmDays; f.xp += 2; careMark(); holdTick(log);
  mtTick(log); if (window.KOURYU && !KIDS) KOURYU.onCare(); if (SY()) STORY.day(); if (scaleIssues().some(r => r.small)) slowMood(); eventTick(log);
  f.today = Object.assign(f.today, { d: t, happy: t, sum: milkSum > 0 ? `乳量 合計${r1(milkSum)}kg/日` : '' });
  monthRoll(); missionCheck(log);
  if (care.estrus && (care.signOK || f.fac.sensor) && canBreed(f.cow)) {
    f.pendingBreed = t; if (!KIDS && !care.signOK) log.push('📡 センサーが発情を検知しました');
    if (KIDS) log.push(`💕 ${f.cow.name}が、お母さんになる準備ができました。お父さん牛をえらびましょう`);
  }
  A.save();
  newsAdd(log); A.save();
  if (!KIDS && apiBase()) { const go = () => sync(true).catch(() => {}); if (NET.busy) NET.busy.then(go, go); else go(); }     // その日のお世話のあとの数値を届ける（1日1回。同期の途中なら終わってから）
  const r = care; care = null;
  V().innerHTML = back() + `<h2>お世話完了</h2>
  ${milkSum > 0 ? truckCard(milkSum, mk, r) : ''}
  <div class="card"><div class="cow">${cowPic(f.cow, 'eat')}<div>${milkSum > 0 ? `<div class="big">${r1(milkSum)}kg</div><div class="muted small">今日の乳量（全頭・1日あたり）<br>` : `<div class="big">${STN[mainStage(f.cow)]}</div><div class="muted small">まだ搾乳する牛はいません<br>`}BCS ${f.cow.bcs.toFixed(2)}・乳質 ${F.sccLabel[f.cow.scc]}</div></div></div>
  ${log.map(l => `<div class="say" style="margin-top:6px">${esc(l)}</div>`).join('')}</div>
  ${showTutOk() ? '<a class="btn pri block big-btn" href="#farm/show">🏆 共進会が開催されます。見学に行く</a>' : ''}
  ${f.pendingBreed === t ? `<a class="btn pri block big-btn" href="#farm/breed/main">${KIDS ? '💕 お父さん牛をえらぶ' : '💕 発情を見つけました。種雄牛を選ぶ'}</a>` : ''}
  <div class="row">${KIDS ? '<a class="btn pri" href="#farm/games">🎮 ゲームでポイントをかせぐ</a>' : '<a class="btn pri" href="#learn">クイズで学習ポイントを稼ぐ</a>'}<a class="btn" href="#farm">農場へ</a></div>`;
  void r; window.scrollTo(0, 0);
}
/* ---------- 肥育部門（交雑種・第1段階）：data/farm.json の fat。f.fat = { keep, list, hist, seq }（子ども用には出さない） ---------- */
const FT = () => F.fat;
const fatOn = () => !KIDS && !!F.fat;
const fatHas = () => fatOn() && !!(f.fac['feedlot-s'] || f.fac['feedlot-1']);   // feedlot-1 は体験用（1頭）
const fatList = () => (fatOn() && f.fat ? f.fat.list : []);
function fatCap() { return !fatOn() ? 0 : f.fac['feedlot-s'] ? ((F.shop.find(s => s.id === 'feedlot-s') || {}).fatCap || 3) : f.fac['feedlot-1'] ? 1 : 0; }
function fatFill() {
  if (!F.fat) return;
  if (!f.fat || typeof f.fat !== 'object') f.fat = { keep: FT().keepDefault !== false, list: [], hist: [], seq: 0 };
  if (!Array.isArray(f.fat.list)) f.fat.list = []; if (!Array.isArray(f.fat.hist)) f.fat.hist = [];
  if (f.fat.keep == null) f.fat.keep = true; if (f.fat.seq == null) f.fat.seq = 0;
  /* 第2・第3段階：房（群管理）・素牛の導入・共励会（古いセーブには無いので補う） */
  if (!Array.isArray(f.fat.pens)) f.fat.pens = [];
  if (f.fat.nShip == null) f.fat.nShip = f.fat.hist.filter(x => !x.dead).length;
  if (!f.fat.show || typeof f.fat.show !== 'object') f.fat.show = { pref: [], nat: [], best: {} };
  ['pref', 'nat'].forEach(k => { if (!Array.isArray(f.fat.show[k])) f.fat.show[k] = []; }); if (!f.fat.show.best) f.fat.show.best = {};
}
const FL = () => F.shop.find(s => s.id === 'feedlot-l') || {};
const fatHasL = () => fatHas() && !!f.fac['feedlot-s'] && !!f.fac['feedlot-l'];
const fatPens = () => (fatOn() && f.fat && f.fat.pens ? f.fat.pens : []);
const fatPenMax = () => (fatHasL() ? FL().pens || 4 : 0);
const fatPenSize = () => FL().penSize || 5;
/* 肥育牛舎（大）の条件：牧場Lv・肥育牛舎（小）・出荷実績。満たしていなければ理由の文 */
function fatGateWhy(s) {
  if (!s || !s.fatShips) return '';
  if (!fatOn()) return '導入できません';
  const n = (f.fat && f.fat.nShip) || 0;
  if (!f.fac['feedlot-s']) return '肥育牛舎（小）を持っていると導入できます';
  if (n < s.fatShips) return `肥育牛の出荷が${s.fatShips}頭になると導入できます（今 ${n}頭）`;
  return '';
}
const fatMonth = (c, d = f.careDays) => (d - c.born) * F.time.farmDays / 30.4;
function fatStage(c, m = fatMonth(c)) { const S = FT().stages; return S.find(s => m < s.to) || S[S.length - 1]; }
const fatFeedLabel = id => (FT().feeds.find(x => x.id === id) || {}).label || '';
const fatSexLabel = c => (c.sex === 'M' ? '去勢' : 'めす');
const fatHasFan = () => !!(f.fac.fan || f.fac.mist || f.fac.tunnel);
function fatW7(c) { const r = c.growDays ? c.growOk / c.growDays : 1; return FT().w7[0] + (FT().w7[1] - FT().w7[0]) * r; }
function fatStdW(m) { const T = FT(); return m < 7 ? T.w0 + (T.w7Std - T.w0) * m / 7 : T.w7Std + T.adg * (m - 7) * 30.4; }
function fatWLabel(c) {
  if (f.fac['cattle-scale']) return `${Math.round(c.w)}kg`;
  const r = c.w / fatStdW(fatMonth(c)); return r < 0.95 ? '小さめ' : r > 1.05 ? '大きめ' : '標準';
}
const fatActive = x => !x.found || f.careDays < x.end;
const fatSickName = id => (FT().sick[id] || {}).label || '';
function fatAdd(calf, log) {
  const T = FT(); const born = f.careDays - Math.round(calf.age || F.time.f1Ship);
  const c = { id: 'H' + (++f.fat.seq) + uid().slice(0, 4), name: calf.name, sex: calf.sex === 'M' ? 'M' : 'F', sire: calf.sire, dam: calf.dam || null, anc: calf.anc || null, frame: calf.buy == null && calf.t ? calf.t.frame || 0 : 0, cc: calf.cc || null, weak: !!calf.weak, born, stage: 'grow', w: 0, okDays: 0, days: 0, va: null, sick: [], cost: 0, growOk: 0, growDays: 0,
    feed: 'rough', conc: 0, stA: 0, stB: 0, lost: 0, nSick: 0, vaAsk: 0, inDay: f.careDays };
  c.w = r1(T.w0 + (T.w7Std - T.w0) * fatMonth(c) / 7); c.stage = fatStage(c).id;
  if (calf.buy != null) { c.buy = calf.buy; c.w = T.buy.w; c.stage = fatStage(c).id; c.feed = fatStage(c).best; }   // 買った素牛（7か月齢・約290kg）
  if (f.fat.vac && T.sup) { c.vac = 1; c.cost += T.sup.vacLp; spendF(T.sup.vacLp, '診療・薬代'); }   // 導入時の混合ワクチン
  if (calf.pen) { c.mode = 'group'; c.ind = calf.ind || 0; calf.pen.cattle.push(c); return c; }
  f.fat.list.push(c); if (log) log.push(`🐂 交雑種の${c.name}（${fatSexLabel(c)}）を、出荷せずに肥育牛舎へ入れました`);
  return c;
}
/* お世話1日ぶん（finishCare から。f.careDays を進める前に呼ぶ）。care.fatOn：観察と給餌ができたか */
function fatDay(log) {
  if (!fatOn() || !f.fat || (!f.fat.list.length && !fatPens().length)) return;
  const m0 = mon(fToday()); const summer = m0 >= 7 && m0 <= 9; let total = 0;
  if (f.fat.list.length) {
    const obs = !!(care && care.fatOn);
    if (!obs) log.push('🐂 肥育牛：今日は手が回らず、飼料は前日のまま・観察なしでした');
    f.fat.list.slice().forEach(c => { const feed = obs ? (care.fatFeed && care.fatFeed[c.id]) || c.feed : c.feed; total += fatOne(c, feed, obs, summer, log, null); });
  }
  /* 肥育牛舎（大）：房ごとに飼料1つ。観察と給餌は大の舎全体で1枠 */
  if (fatPens().length) {
    const obsG = !!(care && care.grpOn);
    if (!obsG) log.push('🐂 肥育牛舎（大）：今日は手が回らず、飼料は前日のまま・観察なしでした');
    fatPens().slice().forEach(pen => {
      const feed = obsG ? (care.grpFeed && care.grpFeed[pen.id]) || pen.feed : pen.feed; pen.feed = feed;
      pen.cattle.slice().forEach(c => { total += fatOne(c, feed, obsG, summer, log, pen); });
      if (pen.cattle.length && fatMonth(pen.cattle[0], f.careDays + 1) >= FT().shipMax) fatShipPen(pen, log, true);
      if (!pen.cattle.length) f.fat.pens = f.fat.pens.filter(x => x !== pen);
    });
  }
  if (total > 0) spendF(total, '肥育の飼料代');
  fatShowDay();
}
/* 1頭ぶんの1日。pen：群管理の房（個別管理は null）。かかった飼料費を返す */
function fatOne(c, feed, obs, summer, log, pen) {
  const T = FT(); const SK = T.sick;
    // 見つける（前の日までにかかった病気。群管理は1日遅れる）
    c.sick.filter(x => !x.found).forEach(x => {
      const S = SK[x.id];
      if (obs && pen && f.careDays - x.d <= T.grp.delay) { x.delay++; return; }
      if (obs) { x.found = true; x.end = f.careDays + S.len; spendF(S.lp, '診療・薬代'); x.lp = S.lp; log.push(`🩺 肥育牛の${c.name}：${S.clue}。${S.label}でした。獣医師に治療してもらいました（${S.lp}LP）${x.delay ? `。発見が${x.delay}日遅れました` : ''}`); }
      else x.delay++;
    });
    const st = fatStage(c); c.feed = feed;
    const ok = feed === st.best;
    c.days++; if (ok) c.okDays++;
    if (st.id === 'grow') { c.growDays++; if (ok) c.growOk++; }
    const conc = feed === 'conc';
    c.conc += conc ? 1 : 0; c.stA = conc && (st.id === 'grow' || st.id === 'early') ? c.stA + 1 : 0; c.stB = conc && st.id !== 'late' ? c.stB + 1 : 0;
    // 増体（病気の間は落ちる）
    const slow = c.sick.filter(fatActive).reduce((a, x) => a * SK[x.id].slow, 1);
    const m1 = fatMonth(c, f.careDays + 1);
    if (m1 <= 7) { const g = (fatW7(c) - T.w0) / 7 * F.time.farmDays / 30.4; c.lost += g * (1 - slow); c.w = r1(T.w0 + (fatW7(c) - T.w0) * m1 / 7 - c.lost); }
    else c.w = r1(c.w + T.adg * F.time.farmDays * (ok ? 1 : T.badFeed) * slow);
    // 飼料費
    const vitaOn = !!(f.fat.vita && T.sup && (summer || c.days <= SK.resp.days));   // ビタミンA剤：導入の直後と暑い時期に補給する
    const cost = T.feedLp[st.id] * (f.fac['feed-tank'] ? T.tankMult : 1) * (pen ? T.grp.costMult : 1) + (vitaOn ? T.sup.vitaLp : 0); c.cost += cost;
    // 中期に入った日：ビタミンAの調整を決める
    const st1 = fatStage(c, m1); c.stage = st1.id;
    if (pen && pen.va && !c.va) c.va = pen.va;
    if (st1.id === 'mid' && pen && !pen.vaAsk) { pen.vaAsk = 1; c.vaAsk = 1; log.push(`🐂 肥育牛舎（大）の${pen.no}番の房が肥育の中期に入りました。ビタミンAの調整を決めてください（肥育牛舎の画面）`);
      annPush({ k: 'fat', kick: '🐂 肥育牛', img: 'fat-pen', emoji: '🐂', alt: '房の肥育牛', head: `${pen.no}番の房が肥育の中期に入りました`, sub: 'ビタミンAの調整を、房ごとに肥育牛舎の画面で決めてください', need: 1, sel: 'a.tile[href="#farm/fat"]', tone: 'good' }); }
    else if (pen && st1.id === 'mid') c.vaAsk = 1;
    if (st1.id === 'mid' && !c.vaAsk) { c.vaAsk = 1; log.push(`🐂 ${c.name}が肥育の中期に入りました。ビタミンAの調整を決めてください（肥育牛舎の画面）`);
      annPush({ k: 'fat', kick: '🐂 肥育牛', img: 'fat-mid', emoji: '🐂', alt: '中期の肥育牛', head: `${c.name}が肥育の中期に入りました`, sub: 'ビタミンAの調整（しない・中期だけ控える・出荷まで控える）を、肥育牛舎の画面で決めてください', need: 1, sel: 'a.tile[href="#farm/fat"]', tone: 'good' }); }
    // 病気（原因のある飼い方をしたときだけ起きやすい）
    const cand = [];
    if (c.days <= SK.resp.days) cand.push(['resp', SK.resp.p * (fatHasFan() ? SK.resp.fanMult : 1) * (c.vac && T.sup ? T.sup.vacMult : 1)]);
    if (c.stA >= SK.acid.streak) cand.push(['acid', SK.acid.p]);
    if (c.stB >= SK.bloat.streak) cand.push(['bloat', SK.bloat.p]);
    if (c.conc >= SK.uro.concDays && !f.fac['water-cup']) cand.push(['uro', SK.uro.p]);
    const vaCut = c.va === 'ship' ? (st.id === 'mid' || st.id === 'late') : c.va === 'mid' ? st.id === 'mid' : false;
    const pVa = (c.va === 'ship' && st.id === 'late' ? SK.va.p : 0) + (vaCut && summer && !fatHasFan() && !vitaOn ? SK.va.pSummer : 0);
    if (pVa) cand.push(['va', pVa]);
    if (c.stB >= (SK.hoof.streak || 5)) cand.push(['hoof', SK.hoof.p]);   // 蹄葉炎：穀物（濃厚飼料）の多給が原因
    let dead = null;
    cand.forEach(([id, p]) => { if (dead || c.sick.some(x => x.id === id && fatActive(x)) || !(rnd() < p)) return;
      c.sick.push({ id, d: f.careDays, found: false, delay: 0 }); c.nSick++;
      if (SK[id].die && rnd() < SK[id].die) dead = id; });
    if (dead) { fatDead(c, dead, log, pen); return cost; }
    if (m1 >= T.shipMax && !pen) fatShip(c, log, true);
  return cost;
}
function fatDead(c, id, log, pen) {
  f.fat.list = f.fat.list.filter(x => x !== c); if (pen) pen.cattle = pen.cattle.filter(x => x !== c);
  f.fat.hist.unshift({ id: c.id, name: c.name, sex: c.sex, sire: c.sire, m: ym(fToday()), mo: Math.floor(fatMonth(c)), dead: id, cost: r1(c.cost), mode: pen ? 'group' : 'solo' }); f.fat.hist = f.fat.hist.slice(0, 50);
  log.push(`⚠️ 肥育牛の${c.name}が${fatSickName(id)}で死んでしまいました。${id === 'bloat' ? '後期以外で濃厚飼料が主体を続けたことが原因です。' : '濃厚飼料が主体の期間が長く、給水設備もなかったことが原因です。'}`);
  annPush({ k: 'fat', kick: '🐂 肥育牛', img: 'fat-bloat', emoji: '😢', alt: '肥育牛', head: `肥育牛の${c.name}が死んでしまいました`, sub: `${fatSickName(id)}でした。原因のある飼い方を続けると起きやすくなります`, need: 0, tone: 'bad' });
}
/* 正規分布の累積（架空の種雄牛：標準化した値 c から、53頭の中での位置の代わりに使う） */
function ncdf(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
function sirePos(s, k) {   // 0（53頭で最下位）〜1（最上位）
  if (!s) return 0.5;
  const P = F.gebvPop; const all = P && (k === 'cw' ? P.cwAll : P.bmsAll);
  if (s.g && all) return all.filter(v => v < s.g[k]).length / (all.length - 1);
  return ncdf((s.c || {})[k] || 0);
}
function fatScore(c, mo) {
  const T = FT(); const P = T.pts; const s = sireById(c.sire);
  const blood = P.blood * (0.6 * fatPos(c, s, 'bms') + 0.4 * fatPos(c, s, 'cw'));   // 父の順位に、1頭ごとのばらつきを足す
  const va = c.va || 'none';
  const grp = c.mode === 'group';
  const feed = (P.feed * (c.days ? c.okDays / c.days : 0) + P.va[va]) * (grp ? T.grp.feedMult : 1);   // 群管理：1頭ごとの食べる量を合わせられない
  const fr = P.finish.find(([a, b]) => mo >= a && mo <= b); const fin = fr ? fr[2] : 0;
  const delay = c.sick.reduce((a, x) => a + (x.delay || 0), 0);
  const sick = Math.max(0, P.sick - P.perSick * c.nSick - P.perDelay * delay);
  const vaDef = c.sick.some(x => x.id === 'va');
  const ind = grp ? c.ind || 0 : 0;   // 群管理の個体差（導入時に決まる）
  const total = clamp(Math.round(blood + feed + fin + sick - (vaDef ? P.vaDefMinus : 0) + (c.sex === 'F' ? T.heiferPlus : 0) + ind), 0, 100);
  return { blood: r1(blood), feed: r1(feed), fin, sick, vaDef, total, delay, ind };
}
/* 1頭ごとのばらつき（平均0とした目安で、父の値との差）。買った牛・自家産とも導入時に決まっている */
function fatInd(c, s, k) { return c.cc && s && s.c ? (c.cc[k] || 0) - (s.c[k] || 0) : 0; }
function fatPos(c, s, k) { return clamp(sirePos(s, k) + fatInd(c, s, k) * ((FT().yld || {}).ind || 0), 0, 1); }
/* 遺伝で決まる分（父の育種価と53頭の平均との差の半分 ＋ 1頭ごとのばらつき）を、実際の単位で返す */
function fatGen(c, s, k) {
  const GP = F.gebvPop || {}; if (!s || !GP.sd) return 0;
  const sire = s.g && GP.mu ? (s.g[k] - GP.mu[k]) / 2 : ((s.c || {})[k] || 0) * GP.sd[k] / 2;
  return sire + fatInd(c, s, k) * GP.sd[k] / 2;
}
/* 歩留基準値と歩留等級（A・B・C）：ロース芯面積・バラの厚さ・皮下脂肪の厚さ・枝肉重量から、牛枝肉取引規格の式で出す */
function fatYield(c, s, cw, mo) {
  const Y = FT().yld; if (!Y) return null;
  const ratio = c.days ? c.okDays / c.days : 1;
  const rea = r1(Math.max(20, Y.base.rea + fatGen(c, s, 'rea') - (1 - ratio) * Y.reaFeed));
  const rib = r1(Math.max(3, Y.base.rib + fatGen(c, s, 'rib')));
  const sf = r1(Math.max(0.5, Y.base.sf + fatGen(c, s, 'sf') + Math.max(0, mo - 26) * Y.sfAge));
  const v = r1(Y.k[0] + Y.k[1] * rea + Y.k[2] * rib - Y.k[3] * (cw / 2) - Y.k[4] * sf);
  return { rea, rib, sf, v, letter: v >= Y.cut[0] ? 'A' : v >= Y.cut[1] ? 'B' : 'C' };
}
function fatGrade(score, letter) {   // [下限の点, 表示（B4 など）, 価格の倍率]
  const T = FT(); if (!T.numGrades || !T.yld || !letter) return T.grades.find(([lo]) => score >= lo);
  const n = T.numGrades.find(([lo]) => score >= lo); return [n[0], letter + n[1], Math.round(n[2] * T.yld.mult[letter] * 1000) / 1000];
}
function fatBms(score) { const B = FT().bms; if (!B) return null; return B.find(([lo]) => score >= lo)[1];
}
const fatGradePic = g => { const t = String(g || ''); const k = t[1] === '5' ? (t[0] === 'A' ? 'a5' : 'b5') : t[1] === '4' ? 'b4' : t[1] === '3' ? 'b3' : t[0] === 'C' || t[1] === '1' ? 'c2' : 'b2'; return asset('fat-g-' + k) ? 'fat-g-' + k : 'fat-carcass'; };
function fatShip(c, log, auto, o = {}) {
  const T = FT(); const mo = Math.floor(fatMonth(c)); const R = fatScore(c, mo);
  const sr = sireById(c.sire);
  /* 枝肉重量：体重×枝肉歩留 ＋ 遺伝の分（父の育種価の半分＋1頭ごとのばらつき）＋ 母ゆずりの体格（自家産のみ） */
  const cwSire = fatGen(c, sr, 'cw'); const cwDam = (c.frame || 0) * ((T.yld || {}).frameKg || 0);
  const cw = r1(c.w * T.yield * (c.sex === 'M' ? T.steerCw : 1) + cwSire + cwDam);
  const Y = fatYield(c, sr, cw, mo); const g = fatGrade(R.total, Y && Y.letter);
  const income = Math.round(cw * T.basePrice * g[2]);
  const calf = c.buy != null ? c.buy : f1Price({ cc: c.cc, weak: c.weak });   // 買った素牛は買った値段
  /* 肥育した日数：自家産は7か月齢（肥育の始め）から数える。育成の期間は入れない */
  const fdays = c.buy != null ? c.days * F.time.farmDays : Math.max(1, (fatMonth(c) - 7) * 30.4);
  const eco = Math.round((income - calf - c.cost) / Math.max(1, fdays) * 100) / 100;
  earnF(income, '肥育牛の販売');
  const ratio = c.days ? c.okDays / c.days : 0;
  const good = R.sick === T.pts.sick ? '病気を出さずに育てました' : ratio >= 0.9 ? '段階に合う飼料をよく選べました' : R.blood >= 28 ? '父の育種価が高く、血統の点が高くなりました' : mo >= 24 && mo <= 26 ? '仕上げの期間がちょうど良い月齢でした' : '最後まで育てて出荷できました';
  const fix = ratio < 0.8 ? '段階ごとの飼料の選び方を見直してみましょう' : c.va === 'ship' ? 'ビタミンAの調整のしかたを見直してみましょう' : R.sick < T.pts.sick ? '病気が出た原因を考えてみましょう' : R.fin < 20 ? '出荷する月齢を見直してみましょう' : R.blood < 20 ? '父にする種雄牛の選び方を見直してみましょう' : '今の飼い方を続けましょう';   // 答えは書かない（指導員が自分で考える）
  const rec = { id: c.id, name: c.name, sex: c.sex, sire: c.sire, m: ym(fToday()), mo, score: R.total, grade: g[1], mult: g[2], cw, w: Math.round(c.w), income, eco, calf, cost: r1(c.cost), days: c.days, parts: { blood: R.blood, feed: R.feed, fin: R.fin, sick: R.sick }, cwSire: r1(cwSire), cwDam: r1(cwDam), yld: Y, bms: Y ? fatBms(R.total) : null, vaDef: R.vaDef, sick: c.sick.map(x => x.id), va: c.va || 'none', mode: c.mode === 'group' ? 'group' : 'solo', good, fix, auto: !!auto, d: f.careDays };
  if (c.mode === 'group') { rec.ind = R.ind; if (o.pk) rec.pk = o.pk; }
  if (c.buy != null) rec.bought = 1;
  f.fat.hist.unshift(rec); f.fat.hist = f.fat.hist.slice(0, 50); f.fat.last = rec.id; f.fat.nShip = (f.fat.nShip || 0) + 1;
  f.fat.list = f.fat.list.filter(x => x !== c); fatPens().forEach(pen => { pen.cattle = pen.cattle.filter(x => x !== c); });
  if (o.quiet) return rec;
  const msg = `🚚 肥育牛の${c.name}を${auto ? '月齢30で' : ''}出荷しました：格付け ${g[1]}（${R.total}点）・枝肉 ${Math.round(cw)}kg・+${income}LP`;
  if (log) log.push(msg); else f.msg.push(msg);
  annPush({ k: 'fat', kick: '🚚 肥育牛の出荷', img: 'fat-ship', emoji: '🚚', alt: '出荷のトラック', head: `${c.name}を出荷しました：${g[1]}`, sub: `${R.total}点・枝肉 ${Math.round(cw)}kg・+${income}LP。結果は肥育牛舎の画面で見られます`, need: 0, tone: 'good' });
  return rec;
}
/* 房（5頭）をまとめて出荷。結果は房のまとめ＋1頭ごと（hist には1頭ずつ・mode 'group'） */
function fatShipPen(pen, log, auto) {
  const pk = 'P' + (++f.fat.seq);
  const recs = pen.cattle.slice().map(c => fatShip(c, log, auto, { quiet: true, pk }));
  f.fat.pens = f.fat.pens.filter(x => x !== pen);
  if (!recs.length) return null;
  const sum = fatPenSum(recs); f.fat.last = recs[0].id;
  const msg = `🚚 肥育牛舎（大）の${pen.no}番の房（${recs.length}頭）を${auto ? '月齢30で' : ''}出荷しました：${sum.gtxt}・平均${sum.avg}点・合計 +${sum.income}LP`;
  if (log) log.push(msg); else f.msg.push(msg);
  annPush({ k: 'fat', kick: '🚚 肥育牛の出荷', img: 'fat-ship', emoji: '🚚', alt: '出荷のトラック', head: `${pen.no}番の房（${recs.length}頭）を出荷しました`, sub: `${sum.gtxt}・平均${sum.avg}点・合計 +${sum.income}LP。結果は肥育牛舎の画面で見られます`, need: 0, tone: 'good' });
  return recs;
}
function fatPenSum(recs) {
  const cnt = {}; recs.forEach(r => { cnt[r.grade] = (cnt[r.grade] || 0) + 1; });
  const gtxt = Object.keys(cnt).sort((a, b) => (b[1] + (b[0] === 'A' ? 'z' : b[0] === 'B' ? 'y' : 'x') < a[1] + (a[0] === 'A' ? 'z' : a[0] === 'B' ? 'y' : 'x') ? -1 : 1)).map(g => `${g} ${cnt[g]}頭`).join('・');
  return { cnt, gtxt, avg: r1(recs.reduce((a, r) => a + r.score, 0) / recs.length), income: recs.reduce((a, r) => a + r.income, 0), eco: Math.round(recs.reduce((a, r) => a + r.eco, 0) / recs.length * 100) / 100 };
}
/* ---------- 素牛の導入：候補は毎日3組（父・性別はその日の種で決まる） ---------- */
function fatOffers() {
  const T = FT(); const S = F.sires.filter(x => x.real && x.beef && !x.retired);
  return Array.from({ length: T.buy.offers }, (_, i) => {
    const k = `${f.cal.base}:${f.careDays}:${i}`; const s = S[Math.floor(hash(k + ':sire') * S.length) % S.length];
    const sex = hash(k + ':sex') < 0.5 ? 'M' : 'F'; const cc = {}; F.carcass.forEach(([q]) => { cc[q] = (s.c || {})[q] || 0; });
    const price = Math.max(1, Math.round(T.buy.base * clamp(F.beefCfg.base + F.beefCfg.k * beefIdx(cc), F.beefCfg.min, F.beefCfg.max) * smul('calfPrice')));
    return { i, sire: s.id, sex, cc, price, done: !!(f.fat.buyDay === f.careDays && (f.fat.bought || []).includes(i)) };
  });
}
/* where：'s'（小の舎へ1頭）／'l'（大の舎へ1房5頭）。うまくいけば true */
function fatBuy(i, where) {
  const T = FT(); const o = fatOffers()[i]; if (!o || o.done) return false;
  const n = where === 'l' ? fatPenSize() : 1; const cost = o.price * n;
  if (where === 'l' ? !(fatHasL() && fatPens().length < fatPenMax()) : !(fatHas() && f.fat.list.length < fatCap())) return false;
  if (money() < cost || f.debt) return false;
  spendF(cost, '素牛の購入');
  if (f.fat.buyDay !== f.careDays) { f.fat.buyDay = f.careDays; f.fat.bought = []; } f.fat.bought.push(i);
  const age = Math.ceil(T.buy.age * 30.4 / F.time.farmDays);
  if (where === 'l') {
    const used = fatPens().map(x => x.no); let no = 1; while (used.includes(no)) no++;
    const pen = { id: 'G' + (++f.fat.seq), no, day: f.careDays, feed: 'rough', va: null, vaAsk: 0, cattle: [] };
    f.fat.pens.push(pen); f.fat.pens.sort((a, b) => a.no - b.no);
    for (let k = 0; k < n; k++) { const ind = Math.round(hash(`${f.cal.base}:${f.careDays}:${pen.id}:${k}:ind`) * (2 * T.grp.ind)) - T.grp.ind;
      fatAdd({ name: 'もと' + (f.fat.seq + 1), sex: o.sex, sire: o.sire, cc: o.cc, age, buy: o.price, pen, ind }, null); }
    pen.feed = fatStage(pen.cattle[0]).best;
    f.msg.push(`🚛 素牛を5頭買って、肥育牛舎（大）の${no}番の房に入れました（−${cost}LP）`);
  } else {
    const c = fatAdd({ name: 'もと' + (f.fat.seq + 1), sex: o.sex, sire: o.sire, cc: o.cc, age, buy: o.price }, null);
    f.msg.push(`🚛 素牛の${c.name}を買って、肥育牛舎（小）に入れました（−${cost}LP）`);
  }
  return true;
}
/* ---------- 枝肉共励会（このゲームの中の架空の大会。県大会10月・全国大会3月。1大会1頭） ---------- */
function fatShowNow(t = fToday()) {
  const C = FT().show; const m = mon(t); const kind = m === C.pref.month ? 'pref' : m === C.nat.month ? 'nat' : null;
  if (!kind) return null;
  const y = Number(t.slice(0, 4)); const adj = Math.floor(hash(`${f.cal.base}:${y}:${kind}:show`) * (2 * C.adj + 1)) - C.adj;
  return { kind, key: `${y}-${kind}`, y, adj, C: C[kind] };
}
const fatPrefWon = () => !!(f.fat && f.fat.show && f.fat.show.pref.some(r => r.prize != null && r.prize <= 2));
const fatShowDone = sh => !!(sh && f.fat.show[sh.kind].some(r => r.key === sh.key));
const fatShowable = c => fatStage(c).id === 'late' && fatMonth(c) >= FT().shipMin;
/* 今出品できるか：null（大会の月でない）／{ ok, why, sh } */
function fatShowState() {
  const sh = fatShowNow(); if (!sh || !fatHas()) return null;
  if (fatShowDone(sh)) return { ok: false, sh, why: `今回の${sh.C.short}には出品しました（1大会につき1頭）。` };
  if (sh.kind === 'nat' && !fatPrefWon()) return { ok: false, sh, why: 'まだ県大会で入賞していないので、今回は出品を見送りましょう。まずは県大会で優良賞をめざします。' };
  return { ok: true, sh, why: '' };
}
function fatAllCattle() { return fatList().concat(...fatPens().map(p => p.cattle)); }
function fatShowDay() {
  const st = fatShowState(); if (!st || !st.ok) return;
  if (f.fat.showAnn === st.sh.key || !fatAllCattle().some(fatShowable)) return;
  f.fat.showAnn = st.sh.key;
  annPush({ k: 'fat', kick: '🏆 枝肉共励会', img: st.sh.C.img, emoji: '🏆', alt: '共励会の会場', head: `今月は${st.sh.C.label}です。出品できます`, sub: '後期で月齢22以上の牛を1頭、肥育牛舎の画面から出品して出荷できます（このゲームの中の大会です）', need: 1, sel: 'a.tile[href="#farm/fat"]', tone: 'good' });
}
function fatShowMonth(m) {   // monthRoll から：大会の前の月に知らせる
  if (!fatHas()) return;
  const nx = SH.addDays(m + '-01', 40); const sh = fatShowNow(nx); if (!sh) return;
  const nat = sh.kind === 'nat' && !fatPrefWon();
  annPush({ k: 'fat', kick: '🏆 枝肉共励会', img: sh.C.img, emoji: '🏆', alt: '共励会の会場', head: `来月は${sh.C.label}です。出荷の時期を合わせましょう`, sub: nat ? '全国大会は、県大会で優良賞以上を取ったことがあると出品できます（このゲームの中の大会です）' : '後期で月齢22以上の牛を1頭出品できます（このゲームの中の大会です）', need: 0, sel: 'a.tile[href="#farm/fat"]', tone: 'good' });
}
/* 出品して出荷：格付け・賞を決めて記録。群管理の牛は房から1頭だけ先に出す */
function fatShowEnter(c) {
  const st = fatShowState(); if (!st || !st.ok || !fatShowable(c)) return null;
  const sh = st.sh; const C = sh.C; const S = FT().show;
  spendF(C.fee, '共励会の出品料');
  const rec = fatShip(c, null, false, { quiet: true });
  const cut = C.cut.map(x => x + sh.adj);
  const pi = cut.findIndex(x => rec.score >= x); const prize = pi < 0 ? null : pi;
  const econ = rec.eco >= C.econ;
  const lp = (prize != null ? C.lp[prize] : 0) + (econ ? C.econLp : 0);
  const gw = (prize != null ? C.gw[prize] : 0) + (econ ? C.econGw : 0);
  if (lp) earnF(lp, '共励会の賞金');
  if (gw) f.ev.gw = clamp(f.ev.gw + gw, 0, 100);
  const P = rec.parts; const T = FT();
  const loss = [['blood', T.pts.blood - P.blood], ['feed', (T.pts.feed + T.pts.va.mid) - P.feed], ['fin', 20 - P.fin], ['sick', T.pts.sick - P.sick]].sort((a, b) => b[1] - a[1])[0];
  const nextCut = prize === 0 ? null : prize == null ? cut[2] : cut[prize - 1];
  const nextName = prize === 0 ? '' : prize == null ? S.prizes[2] : S.prizes[prize - 1];
  const tip = { blood: '一番点を落としたのは血統です。',
    feed: '一番点を落としたのは飼料です。',
    fin: '一番点を落としたのは仕上げ期間です。',
    sick: '一番点を落としたのは病気です。' }[loss[0]];
  const say = prize === 0 ? `最優秀賞です。${loss[1] > 0 ? tip : 'どこも点を落としていません。'}` : tip;
  const sayG = '';
  const r = { key: sh.key, y: calYear(sh.y), kind: sh.kind, id: rec.id, name: rec.name, sire: rec.sire, sex: rec.sex, grade: rec.grade, score: rec.score, parts: rec.parts, ind: rec.ind, mode: rec.mode, cw: rec.cw, income: rec.income, eco: rec.eco, prize, econ, lp, gw, fee: C.fee, adj: sh.adj, cut, say: say + sayG };
  f.fat.show[sh.kind].unshift(r); f.fat.show.last = r.key;
  const b = f.fat.show.best[sh.kind]; if (prize != null && (!b || b.prize == null || prize < b.prize || (prize === b.prize && r.score > b.score))) f.fat.show.best[sh.kind] = { prize, score: r.score, name: r.name, y: r.y };
  const pz = prize != null ? S.prizes[prize] : '入賞なし';
  f.msg.push(`🏆 ${C.label}に${rec.name}を出品しました：${rec.grade}・${rec.score}点・${pz}${econ ? `・${S.econLabel}` : ''}`);
  annPush({ k: 'fat', kick: '🏆 枝肉共励会', img: prize != null ? S.prizeImg[prize] : econ ? S.econImg : C.img, emoji: '🏆', alt: '共励会', head: `${C.short}：${rec.name}は${pz}${econ ? `・${S.econLabel}` : ''}`, sub: `${rec.grade}・${rec.score}点。結果は肥育牛舎の画面で見られます`, need: 0, tone: prize != null || econ ? 'good' : 'bad' });
  return r;
}
const FAT_SRC_SIRE = '育種価：家畜改良事業団 2026年8月の評価。価格・レベルはゲームの設定です。';
function sireGText(s) {
  if (!s) return '';
  if (s.g) return `枝肉重量 ${s.g.cw > 0 ? '+' : ''}${r1(s.g.cw)}kg・脂肪交雑（BMS） ${s.g.bms > 0 ? '+' : ''}${Math.round(s.g.bms * 100) / 100}・ロース芯面積 ${s.g.rea > 0 ? '+' : ''}${r1(s.g.rea)}cm²`;
  return s.c ? `${F.carcass.map(([k, l]) => `${l}${s.c[k] > 0 ? '+' : ''}${s.c[k]}`).join('・')}（平均を0とした目安）` : '';
}
/* 毎日のお世話の「肥育牛」カード */
function fatCareCard() {
  const L = fatList(); if (!L.length) return '';
  const T = FT();
  return `<div class="card" id="fatcard"><h3 style="margin-top:0">🐂 肥育牛（${L.length}頭）</h3>
    <div class="row"><button class="btn ${care.fatOn ? 'pri' : ''}" id="fatOn">観察と給餌（1枠）</button></div>
    ${care.fatOn ? '<p class="small">1頭ずつ様子を見て、飼料を選びます（前の日と同じなら、選び直さなくてかまいません）。</p>' : '<p class="small" id="fatnone" style="color:var(--red)"><b>今日は手が回らず、飼料は前日のまま・観察なしになります。</b>病気の発見が遅れます。</p>'}
    ${L.map(c => { const st = fatStage(c); const m = fatMonth(c); const ch = (care.fatFeed[c.id] || c.feed); const hid = c.sick.find(x => !x.found); const tr = c.sick.find(x => x.found && fatActive(x));
      const state = !care.fatOn ? '（観察なし）' : hid ? `<span style="color:var(--red)">様子がおかしい：${esc(T.sick[hid.id].clue)}</span>${asset('fat-s-' + hid.id) ? `<span style="display:block;width:72px">${pic('fat-s-' + hid.id, '', 'spr md', T.sick[hid.id].clue)}</span>` : ''}` : tr ? `治療中（${esc(fatSickName(tr.id))}）` : '元気';
      return `<div class="fatrow" data-fat="${c.id}" style="margin-top:8px;border-top:1px solid var(--line);padding-top:6px"><div class="small"><b>${esc(c.name)}</b>（${fatSexLabel(c)}）${esc(st.label)}・${Math.floor(m)}か月齢・${fatWLabel(c)}・${state}</div>
      ${care.fatOn ? `<div class="row">${T.feeds.map(o => `<button class="btn opt ${ch === o.id ? 'pri' : ''}" data-ff="${c.id}:${o.id}">${esc(o.label)}</button>`).join('')}</div>` : `<div class="small muted">飼料：${esc(fatFeedLabel(c.feed))}（前日のまま）</div>`}
      ${st.id !== 'grow' && st.id !== 'early' && !c.va ? `<div class="small" style="margin-top:4px">ビタミンAの調整：${[['none', 'しない'], ['mid', '中期だけ控える'], ['ship', '出荷まで控える']].map(([k, l]) => `<button class="btn" data-fva="${c.id}:${k}">${l}</button>`).join('')}</div>` : ''}
      ${st.id === 'late' && m >= T.shipMin ? `<button class="btn" data-fship="${c.id}" style="margin-top:4px">🚚 出荷する</button>` : ''}</div>`; }).join('')}</div>`;
}
const VA_L = { none: 'しない', mid: '中期だけ控える', ship: '出荷まで控える' };
function fatPenW(pen) {   // 牛衡機があっても、房の平均体重だけ
  const L = pen.cattle; if (!L.length) return ''; const avg = L.reduce((a, c) => a + c.w, 0) / L.length;
  if (f.fac['cattle-scale']) return `平均 ${Math.round(avg)}kg`;
  const r = avg / fatStdW(fatMonth(L[0])); return `平均 ${r < 0.95 ? '小さめ' : r > 1.05 ? '大きめ' : '標準'}`;
}
function fatPenState(pen, obs) {
  if (!obs) return '（観察なし）';
  const T = FT(); const L = pen.cattle;
  const hid = L.filter(c => c.sick.some(x => !x.found && f.careDays - x.d > T.grp.delay)).length;   // 群では見つけるのが1日遅れる
  const tr = L.filter(c => c.sick.some(x => x.found && fatActive(x))).length;
  return hid ? `<span style="color:var(--red)">様子がおかしい牛が${hid}頭</span>` : tr ? `治療中 ${tr}頭` : '元気';
}
const fatPenStage = pen => fatStage(pen.cattle[0]);
const fatPenShipOk = pen => pen.cattle.length && fatPenStage(pen).id === 'late' && fatMonth(pen.cattle[0]) >= FT().shipMin;
const fatPenVaBtns = pen => { const st = fatPenStage(pen); return st.id !== 'grow' && st.id !== 'early' && !pen.va ? `<div class="small" style="margin-top:4px">ビタミンAの調整（房ごと）：${Object.entries(VA_L).map(([k, l]) => `<button class="btn" data-gva="${pen.id}:${k}">${l}</button>`).join('')}</div>` : ''; };
/* 毎日のお世話の「肥育牛舎（大）」カード：房ごとに飼料を1つ */
function fatPenCard() {
  const P = fatPens().filter(p => p.cattle.length); if (!P.length) return '';
  const T = FT(); const n = P.reduce((a, p) => a + p.cattle.length, 0);
  return `<div class="card" id="grpcard"><h3 style="margin-top:0">🐂 肥育牛舎（大）（${P.length}房・${n}頭）</h3>
    <div class="row"><button class="btn ${care.grpOn ? 'pri' : ''}" id="grpOn">観察と給餌（1枠）</button></div>
    ${care.grpOn ? '<p class="small">房ごとに飼料を1つ選びます。群管理では1頭ごとの食べる量を合わせられないため、飼料の点が8割になります。</p>' : '<p class="small" id="grpnone" style="color:var(--red)"><b>今日は手が回らず、飼料は前日のまま・観察なしになります。</b>病気の発見が遅れます。</p>'}
    ${P.map(pen => { const st = fatPenStage(pen); const ch = care.grpFeed[pen.id] || pen.feed;
      return `<div class="fatrow" data-pen="${pen.id}" style="margin-top:8px;border-top:1px solid var(--line);padding-top:6px"><div class="small"><b>${pen.no}番の房</b>（${pen.cattle.length}頭）${esc(st.label)}・${Math.floor(fatMonth(pen.cattle[0]))}か月齢・${fatPenW(pen)}・${fatPenState(pen, care.grpOn)}</div>
      ${care.grpOn ? `<div class="row">${T.feeds.map(o => `<button class="btn opt ${ch === o.id ? 'pri' : ''}" data-gf="${pen.id}:${o.id}">${esc(o.label)}</button>`).join('')}</div>` : `<div class="small muted">飼料：${esc(fatFeedLabel(pen.feed))}（前日のまま）</div>`}
      ${fatPenVaBtns(pen)}</div>`; }).join('')}</div>`;
}
function fatBind(redraw) {
  V().querySelectorAll('[data-gva]').forEach(b => b.onclick = async () => { const [id, k] = b.dataset.gva.split(':'); const pen = fatPens().find(x => x.id === id); if (!pen) return;
    if (!await askOk(`${pen.no}番の房（${pen.cattle.length}頭）のビタミンAの調整を「${VA_L[k]}」にします。決めたら変えられません。`)) return; pen.va = k; pen.cattle.forEach(c => { c.va = k; }); A.save(); keep(redraw); });
  V().querySelectorAll('[data-gship]').forEach(b => b.onclick = async () => { const pen = fatPens().find(x => x.id === b.dataset.gship); if (!pen) return;
    if (!await askOk(`${pen.no}番の房の${pen.cattle.length}頭（${Math.floor(fatMonth(pen.cattle[0]))}か月齢）をまとめて出荷します。`)) return; fatShipPen(pen, null, false); A.save(); location.hash = '#farm/fat/r'; });
  V().querySelectorAll('[data-fshow]').forEach(b => b.onclick = async () => { const c = fatAllCattle().find(x => x.id === b.dataset.fshow); const st = fatShowState(); if (!c || !st || !st.ok) return;
    if (!await askOk(`${c.name}（${Math.floor(fatMonth(c))}か月齢）を${st.sh.C.label}に出品して出荷します。\n出品料 ${st.sh.C.fee}LP。1大会につき1頭だけです。`)) return;
    if (fatShowEnter(c)) { A.save(); location.hash = '#farm/fat/q'; } });
  V().querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => { const [i, w] = b.dataset.buy.split(':'); const o = fatOffers()[+i]; if (!o) return; const s2 = sireById(o.sire);
    const n = w === 'l' ? fatPenSize() : 1;
    if (!await askOk(`父 ${s2.name}の素牛（${fatSexLabel(o)}・7か月齢）を${n}頭買って、${w === 'l' ? '肥育牛舎（大）の空いている房' : '肥育牛舎（小）'}に入れます（${o.price * n}LP）。`)) return;
    if (fatBuy(+i, w)) { A.save(); keep(redraw); } else A.toast('今は買えません'); });
  V().querySelectorAll('[data-fva]').forEach(b => b.onclick = async () => { const [id, k] = b.dataset.fva.split(':'); const c = fatList().find(x => x.id === id); if (!c) return;
    if (!await askOk(`${c.name}のビタミンAの調整を「${{ none: 'しない', mid: '中期だけ控える', ship: '出荷まで控える' }[k]}」にします。決めたら変えられません。`)) return; c.va = k; A.save(); keep(redraw); });
  V().querySelectorAll('[data-fship]').forEach(b => b.onclick = async () => { const c = fatList().find(x => x.id === b.dataset.fship); if (!c) return;
    if (!await askOk(`${c.name}（${Math.floor(fatMonth(c))}か月齢）を出荷します。`)) return; fatShip(c, null, false); A.save(); location.hash = '#farm/fat/r'; });
}
/* 肥育牛舎の画面（#farm/fat）・出荷の結果（#farm/fat/r） */
function viewFat(sub) {
  if (!fatOn()) { location.hash = '#farm'; return; }
  const T = FT();
  if (sub === 'r') {
    const r = f.fat.hist.find(x => x.id === f.fat.last) || f.fat.hist.find(x => !x.dead);
    if (!r) { location.hash = '#farm/fat'; return; }
    if (r.pk) { fatPenResult(r.pk); return; }
    const s = sireById(r.sire);
    V().innerHTML = back('#farm/fat', '肥育牛舎へ') + `<h2>🚚 出荷の結果</h2>
    <div class="card" id="fatres"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic(fatGradePic(r.grade), '🥩', 'spr md', '枝肉の格付け')}<div style="flex:1"><b>${esc(r.name)}</b>（${r.sex === 'M' ? '去勢' : 'めす'}・${r.mo}か月齢・父 ${esc(s ? s.name : '黒毛和種')}）<div class="big" id="fatgrade">${esc(r.grade)}</div><div class="small">${r.score}点</div></div></div>
    <table class="small" style="width:100%;margin-top:6px"><tr><td>血統</td><td>${r.parts.blood} / ${T.pts.blood}点</td></tr><tr><td>飼料</td><td>${r.parts.feed} / ${T.pts.feed + T.pts.va.mid}点</td></tr><tr><td>仕上げ期間</td><td>${r.parts.fin} / 20点</td></tr><tr><td>病気</td><td>${r.parts.sick} / ${T.pts.sick}点</td></tr>
    ${r.vaDef ? `<tr><td>ビタミンA欠乏症</td><td>−${T.pts.vaDefMinus}点</td></tr>` : ''}${r.sex === 'F' ? `<tr><td>めす</td><td>+${T.heiferPlus}点</td></tr>` : ''}</table>
    <p class="small">出荷体重 ${r.w}kg・枝肉重量 <b>${Math.round(r.cw)}kg</b>${r.sex === 'M' ? '（去勢は枝肉重量が大きめ）' : ''}${r.cwSire ? `・うち遺伝のぶん ${r.cwSire > 0 ? '+' : ''}${Math.round(r.cwSire)}kg` : ''}${r.cwDam ? `・母ゆずりの体格のぶん ${r.cwDam > 0 ? '+' : ''}${Math.round(r.cwDam)}kg` : ''}${r.yld ? `<br><span id="fatyld">ロース芯面積 ${r.yld.rea}cm²・バラの厚さ ${r.yld.rib}cm・皮下脂肪の厚さ ${r.yld.sf}cm → 歩留基準値 <b>${r.yld.v}</b>（歩留等級 <b>${r.yld.letter}</b>）</span>${r.bms ? `<br><span id="fatbms">脂肪交雑 BMS No.<b>${r.bms}</b>（肉質等級 <b>${String(r.grade).slice(1)}</b>）</span>` : ''}` : ''}<br>収入 <b>+${r.income}LP</b>（格付けの倍率 ×${r.mult}）・かかった飼料費 ${Math.round(r.cost)}LP・子牛のまま売った場合 ${r.calf}LP<br>経済肥育額（1日あたり）<b>${r.eco}LP</b></p>
    <div class="say">👍 ${esc(r.good)}</div><div class="say" style="margin-top:6px">💡 ${esc(r.fix)}</div></div>
    <p class="muted small">格付けは、歩留等級（A・B・C）と肉質等級（5〜1）の組み合わせです。${T.yld ? esc(T.yld.note) : ''}<br>出典：${T.yld ? T.yld.src.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join('／') : ''}<br>${esc(T.src)}</p>`;
    return;
  }
  if (sub === 'q') { fatShowResult(); return; }
  const L = f.fat.list; const capN = fatCap();
  const hist = f.fat.hist.slice(0, 10);
  V().innerHTML = back() + `<h2>🐂 肥育牛舎</h2>
  ${fatHas() ? '' : '<div class="card small">肥育牛舎（小）がありません。「🏗️ 設備」で導入すると、交雑種の子牛を肉牛として育てられます。</div>'}
  <div class="card"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic(f.fac['feedlot-s'] ? 'feedlot-s' : 'feedlot-1', '🐂', 'spr md', '肥育牛舎')}<div style="flex:1"><b>${L.length} / ${capN}頭</b>（空き ${Math.max(0, capN - L.length)}頭）
    <div class="small muted">体重計：${f.fac['cattle-scale'] ? 'あり（体重が数字で分かる）' : 'なし（小さめ・標準・大きめの目安）'}・飼料タンク：${f.fac['feed-tank'] ? 'あり' : 'なし'}・給水設備：${f.fac['water-cup'] ? 'あり' : 'なし'}</div></div></div>
    <label class="btn" style="margin-top:6px"><input type="checkbox" id="fatkeep" ${f.fat.keep ? 'checked' : ''}> 交雑種の子牛は肥育牛舎に入れる</label>
    ${T.sup ? `<div class="row" style="align-items:center;flex-wrap:nowrap;margin-top:8px">${pic('fat-vaccine', '💉', 'spr md', '混合ワクチン')}<label class="btn" style="flex:1;text-align:left;display:block"><input type="checkbox" id="fatvac" ${f.fat.vac ? 'checked' : ''}> 肥育牛舎に入れるとき、混合ワクチンを打つ<span class="small muted" style="display:block;font-weight:400">（1頭 ${T.sup.vacLp}LP。導入時の呼吸器病が出にくくなる）</span></label></div>
    <div class="row" style="align-items:center;flex-wrap:nowrap;margin-top:6px">${pic('fat-vita', '🧴', 'spr md', 'ビタミンA剤')}<label class="btn" style="flex:1;text-align:left;display:block"><input type="checkbox" id="fatvita" ${f.fat.vita ? 'checked' : ''}> 導入の直後と暑い時期（7〜9月）に、ビタミンA剤を補給する<span class="small muted" style="display:block;font-weight:400">（その間 1頭1日 ${T.sup.vitaLp}LP。暑さによるビタミンA欠乏症を防ぐ）</span></label></div>` : ''}
    <p class="small muted">オフのときや満員のときは、今までどおり子牛のまま出荷します。</p></div>
  ${L.map(c => { const st = fatStage(c); const s = sireById(c.sire); const m = fatMonth(c);
    return `<div class="card" data-fatc="${c.id}"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic('fat-' + st.id, '🐂', 'spr md', st.label)}<div style="flex:1"><a href="#farm/fcow/${c.id}" style="color:inherit"><b>${esc(c.name)}</b></a>（${fatSexLabel(c)}）
      <div class="small">${esc(st.label)}・${Math.floor(m)}か月齢・体重 ${fatWLabel(c)}</div>
      <div class="small">父 ${esc(s ? s.name : '黒毛和種')}${s ? `：${esc(sireGText(s))}` : ''}</div>
      <div class="small muted">ビタミンA ${c.va ? { none: 'しない', mid: '中期だけ控える', ship: '出荷まで控える' }[c.va] : st.id === 'grow' || st.id === 'early' ? '中期に決める' : '<b style="color:var(--red)">まだ決めていない</b>'}
      <br>病歴 ${c.sick.length ? c.sick.map(x => esc(fatSickName(x.id))).join('・') : 'なし'}・かかった飼料費 ${Math.round(c.cost)}LP</div></div></div>
      ${st.id !== 'grow' && st.id !== 'early' && !c.va ? `<div class="small" style="margin-top:4px">ビタミンAの調整：${[['none', 'しない'], ['mid', '中期だけ控える'], ['ship', '出荷まで控える']].map(([k, l]) => `<button class="btn" data-fva="${c.id}:${k}">${l}</button>`).join('')}</div>` : ''}
      ${st.id === 'late' && m >= T.shipMin ? `<button class="btn pri block" data-fship="${c.id}" style="margin-top:6px">🚚 出荷する</button>${fatShowBtn(c)}` : st.id === 'late' ? `<div class="small muted">月齢${T.shipMin}から出荷できます（月齢${T.shipMax}で自動出荷）</div>` : ''}</div>`; }).join('') || (fatHas() ? '<div class="card small muted">今は肥育牛がいません。交雑種の子牛が出荷の日齢になるか、素牛を買うと、ここに入ります。</div>' : '')}
  ${fatHas() ? fatLargeHtml() + fatBuyHtml() + fatShowHtml() : ''}
  ${L.length ? `<p class="muted small" id="fatsiresrc">父の${esc(FAT_SRC_SIRE)}母はホルスタインなので、子の期待育種価は父の半分（両親の平均）です。</p>` : ''}
  <h3>出荷の履歴</h3>
  ${hist.length ? `<div class="card small">${hist.map(r => `<div style="border-top:1px solid var(--line);padding:4px 0">${esc(r.m.replace('-', '年').replace(/^(\d+)年0?(\d+)$/, '$1年$2月'))}　<b>${esc(r.name)}</b>　${r.mode === 'group' ? '<span class="muted">（群）</span>' : ''}${r.dead ? `死亡（${esc(fatSickName(r.dead))}）` : `${esc(r.grade)}・${r.score}点・枝肉 ${Math.round(r.cw)}kg・経済肥育額 ${r.eco}LP/日`}</div>`).join('')}</div>` : '<div class="card small muted">まだ出荷していません。</div>'}
  <p class="muted small">${esc(T.src)}</p>`;
  $('fatkeep').onchange = e => { f.fat.keep = e.target.checked; A.save(); };
  if ($('fatvac')) $('fatvac').onchange = e => { f.fat.vac = e.target.checked; A.save(); };
  if ($('fatvita')) $('fatvita').onchange = e => { f.fat.vita = e.target.checked; A.save(); };
  fatBind(() => viewFat(sub));
}
const fatShowBtn = c => { const st = fatShowState(); return st && st.ok ? `<button class="btn block" data-fshow="${c.id}" style="margin-top:6px">🏆 共励会に出品して出荷</button>` : ''; };
const fatYm = m => m.replace(/^(\d+)-0?(\d+)$/, '$1年$2月');
/* 肥育牛舎（大）：房ごとに1行。開くと5頭の一覧 */
function fatLargeHtml() {
  if (!fatHasL()) return '';
  const P = fatPens(); const T = FT(); const n = P.reduce((a, p) => a + p.cattle.length, 0);
  return `<h3>肥育牛舎（大）</h3><div class="card" id="fatlarge"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic('feedlot-l', '🏚️', 'spr md', '肥育牛舎（大）')}<div style="flex:1"><b>${P.length} / ${fatPenMax()}房</b>（${n}頭）
    <div class="small muted">群管理：1房5頭を同じ日に入れて、飼料・ビタミンA・出荷を房ごとに決めます。1頭あたりの飼料費は1割安く、観察と給餌は房がいくつあっても1枠です。ただし1頭ごとの食べる量を合わせられないので飼料の点が8割になり、病気の発見が1日遅れ、牛ごとの出来にばらつきが出ます。</div></div></div></div>
  ${P.map(pen => { const st = fatPenStage(pen); const c0 = pen.cattle[0]; const s0 = sireById(c0.sire);
    return `<details class="card" data-penc="${pen.id}"><summary class="small"><b>${pen.no}番の房</b>：${pen.cattle.length}頭・${Math.floor(fatMonth(c0))}か月齢・${esc(st.label)}・${fatPenW(pen)}・${fatPenState(pen, true)}</summary>
      <div class="small muted" style="margin-top:4px">父 ${esc(s0 ? s0.name : '黒毛和種')}・飼料 ${esc(fatFeedLabel(pen.feed))}・ビタミンA ${pen.va ? VA_L[pen.va] : st.id === 'grow' || st.id === 'early' ? '中期に決める' : '<b style="color:var(--red)">まだ決めていない</b>'}</div>
      ${pen.cattle.map(c => `<div class="small" data-penrow="${c.id}" style="border-top:1px solid var(--line);padding:4px 0"><b>${esc(c.name)}</b>（${fatSexLabel(c)}）病歴 ${c.sick.length ? c.sick.map(x => esc(fatSickName(x.id))).join('・') : 'なし'}${fatPenShipOk(pen) ? fatShowBtn(c) : ''}</div>`).join('')}
      ${fatPenVaBtns(pen)}
      ${fatPenShipOk(pen) ? `<button class="btn pri block" data-gship="${pen.id}" style="margin-top:6px">🚚 この房の${pen.cattle.length}頭をまとめて出荷する</button>` : st.id === 'late' ? `<div class="small muted">月齢${T.shipMin}から出荷できます（月齢${T.shipMax}で自動出荷）</div>` : ''}</details>`; }).join('') || '<div class="card small muted">今は房に牛がいません。下の「素牛を導入する」で5頭ずつ入れられます。</div>'}`;
}
/* 素牛の導入：候補3組（父の名号・型・育種価・性別が買う前に見える） */
function fatBuyHtml() {
  const O = fatOffers(); const roomS = f.fat.list.length < fatCap(); const roomL = fatHasL() && fatPens().length < fatPenMax(); const n5 = fatPenSize();
  return `<h3>🚛 素牛を導入する</h3><div class="card" id="fatbuy"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic('fat-buy', '🚛', 'spr md', '家畜運搬車')}<div style="flex:1" class="small">7か月齢・約${FT().buy.w}kgの交雑種の子牛を買って入れます。候補は毎日変わります。${fatHasL() ? `肥育牛舎（小）には1頭ずつ、肥育牛舎（大）には1房（${n5}頭）まとめて入れます。` : ''}</div></div>
    ${O.map(o => { const s2 = sireById(o.sire);
      return `<div data-offer="${o.i}" style="border-top:1px solid var(--line);padding:6px 0;margin-top:6px"><div class="small"><b>父 ${esc(s2.name)}</b>（${esc(s2.type || '')}）・${fatSexLabel(o)}・1頭 <b>${o.price}LP</b></div>
        <div class="small muted">脂肪交雑（BMS） ${s2.g.bms > 0 ? '+' : ''}${Math.round(s2.g.bms * 100) / 100}・枝肉重量 ${s2.g.cw > 0 ? '+' : ''}${r1(s2.g.cw)}kg</div>
        ${o.done ? '<div class="small muted">この候補は買いました</div>' : `<div class="row">${`<button class="btn" data-buy="${o.i}:s" ${roomS && money() >= o.price && !f.debt ? '' : 'disabled'}>小の舎へ1頭</button>`}${fatHasL() ? `<button class="btn" data-buy="${o.i}:l" ${roomL && money() >= o.price * n5 && !f.debt ? '' : 'disabled'}>大の舎へ${n5}頭（${o.price * n5}LP）</button>` : ''}</div>`}</div>`; }).join('')}
    <p class="small muted" style="margin:6px 0 0">${roomS ? '' : '肥育牛舎（小）は満員です。'}${fatHasL() && !roomL ? '肥育牛舎（大）に空いている房がありません。' : ''}${esc(FAT_SRC_SIRE)}子牛を自分で育てるより高く買いますが、標準の出荷でももうけが出ます。</p></div>`;
}
/* 枝肉共励会の案内と記録 */
function fatShowHtml() {
  const S = FT().show; const st = fatShowState(); const R = f.fat.show;
  const rows = R.pref.concat(R.nat).sort((a, b) => (a.key < b.key ? 1 : -1));
  const pz = r => r.prize != null ? S.prizes[r.prize] : '入賞なし';
  return `<h3>🏆 枝肉共励会</h3><div class="card" id="fatshow"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic(st ? st.sh.C.img : 'show-pref', '🏆', 'spr md', '共励会の会場')}<div style="flex:1" class="small">
    ${st ? `<b>今月は${esc(st.sh.C.label)}です。</b>${st.ok ? `後期で月齢${FT().shipMin}以上の牛の「🏆 共励会に出品して出荷」から1頭出品できます（出品料 ${st.sh.C.fee}LP）。` : `<span id="fatshowwhy">${esc(st.why)}</span>`}` : `県大会は毎年${S.pref.month}月、全国大会は${S.nat.month}月です。大会の月に、後期で月齢${FT().shipMin}以上の牛を1頭出品できます。`}
    <div class="muted">このゲームの中の大会です。全国大会は、県大会で優良賞以上を取ったことがあると出品できます。</div></div></div>
</div>
  <h3>共励会の記録</h3>${rows.length ? `<div class="card small" id="fatshowrec">${R.best.nat || R.best.pref ? `<div>${['nat', 'pref'].filter(k => R.best[k]).map(k => `${pic(S.prizeImg[R.best[k].prize], '🏆', 'tiny')} ${esc(S[k].short)}の最高：${esc(S.prizes[R.best[k].prize])}（${R.best[k].y}年目・${esc(R.best[k].name)}）`).join('<br>')}</div>` : ''}
    ${rows.slice(0, 12).map(r => { const s2 = sireById(r.sire); return `<div style="border-top:1px solid var(--line);padding:4px 0">${r.y}年目 ${esc(S[r.kind].short)}　<b>${esc(r.name)}</b>（父 ${esc(s2 ? s2.name : '黒毛和種')}）${esc(r.grade)}・${r.score}点・<b>${pz(r)}</b>${r.econ ? `・${S.econLabel}` : ''}</div>`; }).join('')}</div>` : '<div class="card small muted">まだ出品していません。</div>'}`;
}
/* 房の出荷の結果：まとめ＋1頭ごと */
function fatPenResult(pk) {
  const T = FT(); const recs = f.fat.hist.filter(x => x.pk === pk); const sum = fatPenSum(recs); const s0 = sireById(recs[0].sire);
  V().innerHTML = back('#farm/fat', '肥育牛舎へ') + `<h2>🚚 房の出荷の結果</h2>
  <div class="card" id="fatpenres"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic('fat-pen', '🐂', 'spr md', '房の肥育牛')}<div style="flex:1"><b>${recs.length}頭</b>（${recs[0].mo}か月齢・父 ${esc(s0 ? s0.name : '黒毛和種')}・群管理）
    <div class="small">格付け：<b id="fatpengrades">${esc(sum.gtxt)}</b></div><div class="small">平均 <b>${sum.avg}点</b>・合計収入 <b>+${sum.income}LP</b>・平均の経済肥育額 <b>${sum.eco}LP/日</b></div></div></div>
    <table class="small" style="width:100%;margin-top:6px">${recs.map(r => `<tr data-penres="${r.id}"><td><b>${esc(r.name)}</b>（${r.sex === 'M' ? '去勢' : 'めす'}）</td><td>${esc(r.grade)}</td><td>${r.score}点</td><td>+${r.income}LP</td></tr>`).join('')}</table>
    <p class="small muted">群管理では飼料の点が8割になり（1頭ごとの食べる量を合わせられないため）、牛ごとに −${T.grp.ind}〜+${T.grp.ind}点の個体差が出ます。</p>
    <div class="say">💡 ${esc(recs[0].fix)}</div></div>
  <p class="muted small">${esc(T.src)}</p>`;
}
/* 共励会の結果 */
function fatShowResult() {
  const T = FT(); const S = T.show; const R = f.fat.show; const r = R.pref.concat(R.nat).find(x => x.key === R.last);
  if (!r) { location.hash = '#farm/fat'; return; }
  const C = S[r.kind]; const s2 = sireById(r.sire);
  const imgs = (r.prize != null ? pic(S.prizeImg[r.prize], '🏆', 'spr md', S.prizes[r.prize]) : '') + (r.econ ? pic(S.econImg, '🏅', 'spr md', S.econLabel) : '');
  V().innerHTML = back('#farm/fat', '肥育牛舎へ') + `<h2>🏆 ${esc(C.label)}の結果</h2>
  <div class="card" id="fatshowres"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic(C.img, '🏟️', 'spr md', '共励会の会場')}<div style="flex:1"><b>${esc(r.name)}</b>（${r.sex === 'M' ? '去勢' : 'めす'}・父 ${esc(s2 ? s2.name : '黒毛和種')}${r.mode === 'group' ? '・群管理' : ''}）
    <div class="big" id="fatshowprize">${r.prize != null ? esc(S.prizes[r.prize]) : '入賞なし'}${r.econ ? `・${esc(S.econLabel)}` : ''}</div><div class="small">格付け ${esc(r.grade)}・${r.score}点</div></div></div>
    ${imgs ? `<div class="row" style="justify-content:center">${imgs}</div>` : ''}
    <table class="small" style="width:100%;margin-top:6px"><tr><td>血統</td><td>${r.parts.blood} / ${T.pts.blood}点</td></tr><tr><td>飼料</td><td>${r.parts.feed} / ${T.pts.feed + T.pts.va.mid}点</td></tr><tr><td>仕上げ期間</td><td>${r.parts.fin} / 20点</td></tr><tr><td>病気</td><td>${r.parts.sick} / ${T.pts.sick}点</td></tr>${r.mode === 'group' ? `<tr><td>個体差</td><td>${r.ind > 0 ? '+' : ''}${r.ind || 0}点</td></tr>` : ''}</table>
    <p class="small">今年の基準：${r.cut.map((x, i) => `${S.prizes[i]} ${x}点`).join('・')}（出品牛の出来 ${r.adj > 0 ? '+' : ''}${r.adj}）<br>経済肥育額 ${r.eco}LP/日（${S.econLabel}の基準 ${C.econ}LP）<br>出荷の収入 +${r.income}LP・出品料 −${r.fee}LP${r.lp ? `・賞金 +${r.lp}LP` : ''}${r.gw ? `・地域の信頼 +${r.gw}` : ''}</p>
    <div class="say">💡 ${esc(r.say)}</div></div>
  <p class="muted small">${esc(S.src)}</p>`;
}
/* 開発用（localhost）：テストから肥育を速く回す */
function devFatAdd(o = {}) {
  fatFill(); const s = sireById(o.sire) || F.sires.find(x => x.real);
  const cc = {}; F.carcass.forEach(([k]) => { cc[k] = (s.c || {})[k] || 0; });
  return fatAdd({ name: o.name || 'ひいく' + (f.fat.seq + 1), sex: o.sex || 'M', sire: s.id, cc, age: F.time.f1Ship }, null).id;
}
function devFatRun(days, o = {}) {
  const log = [];
  for (let i = 0; i < days && (f.fat.list.length || fatPens().length); i++) {
    const fd = {}; f.fat.list.forEach(c => { const b = fatStage(c).best; fd[c.id] = o.feed === 'best' || !o.feed ? b : o.feed; if (o.va && !c.va && c.stage !== 'grow' && c.stage !== 'early') c.va = o.va; });
    const gd = {}; fatPens().forEach(p => { if (!p.cattle.length) return; const st = fatPenStage(p); gd[p.id] = o.feed === 'best' || !o.feed ? st.best : o.feed; if (o.va && !p.va && st.id !== 'grow' && st.id !== 'early') { p.va = o.va; p.cattle.forEach(c => { c.va = o.va; }); } });
    const prev = care; care = { fatOn: o.obs !== false, fatFeed: fd, grpOn: o.obs !== false, grpFeed: gd };
    fatDay(log); care = prev;
    f.careDays++; f.cal.d += F.time.farmDays;
    if (o.shipAt) f.fat.list.slice().forEach(c => { if (fatMonth(c) >= o.shipAt && fatStage(c).id === 'late') fatShip(c, log, false); });
    if (o.shipAt) fatPens().slice().forEach(p => { if (p.cattle.length && fatMonth(p.cattle[0]) >= o.shipAt && fatPenStage(p).id === 'late') fatShipPen(p, log, false); });
    if (o.stopAt && fatAllCattle().some(c => fatMonth(c) >= o.stopAt)) break;
  }
  return log;
}
/* 開発用：房を直接つくる（素牛5頭。父・性別を指定） */
function devFatPen(o = {}) {
  fatFill(); const s = sireById(o.sire) || F.sires.find(x => x.real); const T = FT();
  const used = fatPens().map(x => x.no); let no = 1; while (used.includes(no)) no++;
  const pen = { id: 'G' + (++f.fat.seq), no, day: f.careDays, feed: 'rough', va: null, vaAsk: 0, cattle: [] }; f.fat.pens.push(pen);
  const cc = {}; F.carcass.forEach(([k]) => { cc[k] = (s.c || {})[k] || 0; });
  for (let k = 0; k < (o.n || fatPenSize()); k++) { const ind = Math.round(hash(`${f.cal.base}:${f.careDays}:${pen.id}:${k}:ind`) * (2 * T.grp.ind)) - T.grp.ind;
    fatAdd({ name: 'もと' + (f.fat.seq + 1), sex: o.sex || 'M', sire: s.id, cc, age: Math.ceil(T.buy.age * 30.4 / F.time.farmDays), buy: o.buy ?? 60, pen, ind }, null); }
  pen.feed = fatStage(pen.cattle[0]).best; return pen.id;
}
/* 開発用：牧場の暦を、指定の月の1日まで進める（肥育牛の日齢は変えない） */
function devFatToMonth(m) { let g = 0; while (mon(fToday()) !== m && g++ < 400) f.cal.d += 1; return fToday(); }
/* ---------- 保守点検と修理：点検しないと故障が増え、故障のたびに寿命が縮む。業者は時期で混み、年末年始は休み ---------- */
const MT = { fan: 'cool', mist: 'cool', tunnel: 'cool', mixer: 'feed', autofeeder: 'feed', 'calf-feeder': 'feed', 'cow-brush': 'feed', 'robot-rake': 'feed', parlor: 'milk', robot: 'milk', 'robot-gift': 'milk', 'bucket-milker': 'milk', pipeline: 'milk', 'mixer-s': 'feed', 'mixer-sp': 'feed',
  sensor: 'elec', solar: 'elec', biogas: 'plant', 'compost-plant': 'plant', tractor: 'field', 'tractor-m': 'field', 'tractor-l': 'field', frontloader: 'field', 'rollbaler-s': 'field', 'harvest-set': 'field', harvester: 'field', 'auto-tractor': 'field', 'field-rake': 'field', drone: 'field' };
const sysOf = id => ((F.shop.find(x => x.id === id) || {}).line) || id;    // 機械の系統（同じ系統なら代わりに使える。worker の MACH_SYS と同じ）
function mtRate(cat, m) { return cat === 'cool' ? (m >= 6 && m <= 9 ? 3.0 : 0.3) : cat === 'field' ? ([4, 5, 6, 8, 9, 10].includes(m) ? 2.0 : 0.4) : { milk: 1.6, feed: 1.4, elec: 0.8, plant: 1.2 }[cat]; }
function mtLabel(id) { return (F.shop.find(x => x.id === id) || {}).label || id; }
function mtQuote(id, kind) {
  const s = F.shop.find(x => x.id === id) || {}; const price = s.cost || 1500; const cat = MT[id]; const t = fToday(); const m = mon(t); const md = t.slice(5);
  let mult = 1, wait = 1; const notes = [];
  if (cat === 'cool') { if (m === 7 || m === 8) { mult = 1.5; wait = 4; } else if (m === 6 || m === 9) { mult = 1.2; wait = 2; } else if (m >= 11 || m <= 3) mult = 0.8; }
  if (cat === 'field') { if ([5, 6, 9, 10].includes(m)) { mult = 1.3; wait = 3; } else if (m === 12 || m <= 2) mult = 0.8; }
  if (mult > 1) notes.push('繁忙期のため、割増料金・順番待ちです'); if (mult < 1) notes.push('閑散期の料金です');
  if (md >= '12-28' || md <= '01-04') { const y = Number(t.slice(0, 4)) + (md >= '12-28' ? 1 : 0); wait += Math.max(1, Math.ceil(SH.daysBetween(t, `${y}-01-05`) / F.time.farmDays)); notes.push('年末年始は業者が休みのため、年明けの対応になります'); }
  const base = kind === 'fix' ? Math.max(10, price * 0.15) : Math.max(3, price * 0.03);
  return { cost: Math.round(base * mult), wait, notes };
}
function mtTick(log) {
  const m = mon(fToday());
  Object.keys(f.mt).forEach(id => { const st = f.mt[id]; if (st.job && st.job.due <= f.careDays) {
    if (st.job.kind === 'fix') { f.fac[id] = st.down || today(); st.down = null; st.w = 20; log.push(`🔧 ${mtLabel(id)}の修理が終わり、また使えるようになりました`); }
    else { st.w = 0; st.svc = f.careDays; log.push(`🔧 ${mtLabel(id)}の保守点検が終わりました`); }
    st.job = null; } });
  Object.keys(MT).forEach(id => { if (!f.fac[id] || (f.borrow && f.borrow[id])) return; const st = f.mt[id] = f.mt[id] || { w: 0, life: 100 };   // 借りている機械は、返すときに持ち主の側で傷みを進める
    st.w += mtRate(MT[id], m);
    if (!(st.w >= 110 || (st.w > 60 && rnd() < (st.w - 60) / 40 * 0.1))) return;
    st.down = f.fac[id]; delete f.fac[id]; st.life -= 25; if (st.job) st.job = null; const why = failWhy('mt');
    if (st.life > 0 && window.KOURYU && !KIDS && KOURYU.onBreak(id, log)) return;      // 提携牧場からの「修理代の肩代わり」
    if (st.life <= 0) { delete f.mt[id]; usedSync(); log.push(`⚠️ ${mtLabel(id)}が壊れました。傷みがひどく、もう修理できません（買い直しになります）。${why ? '点検をしないまま故障をくり返すと、寿命が大きく縮みます。' : ''}`); return; }
    log.push(`⚠️ ${mtLabel(id)}が故障して、使えなくなりました。${why ? '保守点検をしないまま使い続けたためです。定期的な点検で、故障と寿命の縮みを防げます。' : ''}`); });
}
function viewMaint() {
  const ids = Object.keys(MT).filter(id => (f.fac[id] && !(f.borrow && f.borrow[id])) || (f.mt[id] && f.mt[id].down));
  const lendNote = [...Object.keys(f.lent || {}).map(id => `${mtLabel(id)}（${f.lent[id].tn || '提携牧場'}に貸し出し中）`), ...Object.keys(f.borrow || {}).map(id => `${mtLabel(id)}（${f.borrow[id].fn || '提携牧場'}から借りている）`)];
  const row = id => { const st = f.mt[id] || { w: 0, life: 100 }; const s = F.shop.find(x => x.id === id) || {}; const down = !!st.down;
    const q = mtQuote(id, down ? 'fix' : 'svc'); const job = st.job;
    return `<div class="card row" style="align-items:center;flex-wrap:nowrap;${down ? 'border-color:var(--red)' : ''}">${pic(s.img, s.emoji, 'spr md', s.label)}<div style="flex:1"><b>${esc(s.label)}</b>${isUsed(id) ? ` <span class="badge">${KIDS ? '中古' : '中古'}</span>` : ''}${down ? ' <span class="badge b-prop">故障中</span>' : ''}
      <div class="small muted">${down ? '使えません' : `前回の点検：${st.svc != null ? `お世話${f.careDays - st.svc}日前` : 'まだ一度もしていません'}`}${KIDS && !down ? `・調子：${st.w < 35 ? '😊 よい' : st.w < 60 ? '🙂 そろそろ点検' : '😟 あぶない'}` : ''}</div>
      ${job ? `<div class="small">業者に依頼中（あとお世話${Math.max(1, job.due - f.careDays)}日）</div>` : `<div class="small">見積もり：<b>${q.cost}LP</b>・お世話${q.wait}日後${q.notes.length ? `<br><span style="color:var(--amber)">${q.notes.join('。')}</span>` : ''}</div>`}</div>
      ${job ? '' : `<button class="btn ${down ? 'pri' : ''}" data-mt="${id}" data-k="${down ? 'fix' : 'svc'}" ${money() >= q.cost ? '' : 'disabled'}>${down ? '修理を頼む' : '点検を頼む'}</button>`}</div>`; };
  const downs = ids.filter(id => f.mt[id] && f.mt[id].down), oks = ids.filter(id => !downs.includes(id));
  V().innerHTML = back() + `<h2>🔧 保守・修理</h2><p class="small">機械や設備の点検と修理を、業者に頼みます。料金と待ち日数は、頼む時期によって変わります。</p>
  ${downs.length ? `<h3>故障中</h3>${downs.map(row).join('')}` : ''}${oks.length ? `<h3>使っている設備</h3>${oks.map(row).join('')}` : ''}${ids.length ? '' : '<div class="card muted">点検が必要な機械や設備は、まだありません。</div>'}
  ${lendNote.length ? `<div class="card small">🚜 貸し借り：${lendNote.map(esc).join('、')}<br><a href="#farm/swap/mach">機械を貸す・借りるを見る</a></div>` : ''}
  ${!KIDS && window.KOURYU && Object.values(f.mt).some(x => x.down) ? '<p class="small">故障して困ったときは、提携牧場が同じ系統の機械を貸してくれることがあります（相手の「交流 → 機械を貸す」に、あなたの故障が表示されます）。</p>' : ''}
  <p class="muted small">ゲーム設定の目安です。</p>`;
  V().querySelectorAll('[data-mt]').forEach(b => b.onclick = () => { const id = b.dataset.mt, kind = b.dataset.k; const q = mtQuote(id, kind); const st = f.mt[id] = f.mt[id] || { w: 0, life: 100 };
    spendF(q.cost, '保守・修理'); st.job = { kind, due: f.careDays + q.wait }; A.save(); keep(viewMaint); });
}
/* できごとのお礼・副賞（非売品）。できごとに関係のある物を、重みに合わせて */
const EV_REWARD = { 'school-letter': { items: { 'thanks-letter': 1 } }, 'thanks-festival': { items: { 'helper-ticket': 1 } }, 'newfarmer-thanks': { items: { 'helper-ticket': 2 } }, 'student-thanks': { items: { 'helper-ticket': 1, 'field-tip': 1 } },
  'vet-visit': { items: { 'vet-call': 1 } }, 'compost-swap': { items: { 'field-tip': 1 } }, 'helper-day': { items: { 'field-tip': 1 } }, 'furusato-thanks': { items: { 'feed-guard': 1 } }, tv: { items: { 'family-ticket': 1 }, p: 0.5 },
  nogyoshi: { items: { 'ai-program': 2 } }, 'genki-shorei': { items: { 'field-tip': 2 } }, 'genki-sho': { items: { insurance: 1, 'feed-guard': 1 } }, 'award-tochigi': { items: { insurance: 2, 'welfare-pack': 1 } }, emperor: { items: { 'life-saver': 1, 'golden-brush': 2, 'show-pro': 2 } },
  'mini-vet-round': { items: { 'vet-call': 1 }, p: 0.25 }, 'mini-ai-talk': { items: { 'ai-program': 1 }, p: 0.2 }, 'mini-trimmer': { items: { 'golden-brush': 1 }, p: 0.15 }, 'mini-visitor': { items: { 'helper-ticket': 1 }, p: 0.2 }, 'mini-kouhou': { items: { 'thanks-letter': 1 }, p: 0.3 } };
function giveItems(items) { Object.entries(items).forEach(([k, n]) => { f.items[k] = (f.items[k] || 0) + n; }); return Object.entries(items).map(([k, n]) => `${itemDef(k).label}${n > 1 ? `×${n}` : ''}`).join('、'); }
/* 失敗から学ぶ（大人用）：同じ失敗が3回目になってから、原因を伝える。2回目まではできごとだけ */
function failN(key) { return (f.fails || {})[key] || 0; }
function failWhy(key, count = true) { if (KIDS) return true; f.fails = f.fails || {}; if (count) f.fails[key] = (f.fails[key] || 0) + 1; return (f.fails[key] || 0) >= 3; }
/* 集乳車：お世話のあとに毎回来て、今日の出荷乳量を見せる（評価は大人用だけ） */
function truckTier() { const n = all().length; return n <= 8 ? 0 : n <= 16 ? 1 : 2; }   // 飼える上限は大型フリーストール20頭＋法人の従業員3人×2頭＝26頭
function truckKey() { return ['milk-truck', 'milk-truck-m', 'milk-truck-l'].slice(0, truckTier() + 1).reverse().find(k => asset(k)) || 'milk-truck'; }
function truckCard(milkSum, mk, r) {
  const tier = truckTier(); const m = mon(fToday());
  let ev = '';
  if (!KIDS && mk.n) {
    const mark = v => ['△', '○', '◎'][v];
    const ratio = mk.pot ? milkSum / mk.pot : 1; const v1 = ratio >= 0.97 ? 2 : ratio >= 0.9 ? 1 : 0;
    const why = [];
    if (!hasRobot() && r.milkOK === false && failWhy('milk', false)) why.push('搾乳の手順');
    if (mk.fs / mk.n < 0.9 && failWhy('feed', false)) why.push('配合が牛のステージに合っていない');
    if (v1 < 2 && (f.stock.roughQ || 0.5) < 0.5 && failWhy('tk-rough')) why.push('粗飼料の品質');
    if (v1 < 2 && (m === 7 || m === 8) && !(f.fac.tunnel || f.fac.mist) && failWhy('tk-heat')) why.push('暑さへの備え');
    if (f.ail) why.push('主役の牛の不調');
    const scc = Math.round(mk.scc / mk.n); const pf = F.sccFactor[scc]; const mp = (f.ev && f.ev.mods.milkPrice) || 1; const v2 = pf * mp >= 1 ? 2 : pf * mp >= 0.92 ? 1 : 0;
    const fat = clamp(3.9 + 0.12 * mk.comp / mk.n + mk.br / mk.n + (mk.r / mk.n - 0.5) * 1.0 + ((f.stock.roughQ || 0.6) - 0.6) * 0.3 - ((m === 7 || m === 8) ? (f.fac.tunnel || f.fac.mist ? 0.05 : 0.2) : 0), 3.2, 5.4);
    const v3 = fat >= 3.8 ? 2 : fat >= 3.5 ? 1 : 0;
    ev = `<table class="tkev"><tr><th>乳量</th><td class="tm v${v1}">${mark(v1)}</td><td>1頭あたり ${r1(milkSum / mk.n)}kg（今の牛群で出せる量の${Math.round(ratio * 100)}%）${v1 < 2 && why.length ? `<br><span class="muted">下げた要因：${why.join('・')}</span>` : ''}</td></tr>
      <tr><th>乳価</th><td class="tm v${v2}">${mark(v2)}</td><td>乳質「${esc(F.sccLabel[scc])}」で、乳代の係数 ×${r1(pf * mp * 100) / 100}${mp !== 1 ? '（今月は相場の変動あり）' : ''}${v2 < 2 && failWhy('tk-scc') ? '<br><span class="muted">搾乳の手順と牛床の清潔さで、体細胞数を下げると上がります</span>' : ''}</td></tr>
      <tr><th>乳脂肪分</th><td class="tm v${v3}">${mark(v3)}</td><td>${fat.toFixed(2)}%${v3 < 2 && failWhy('tk-fat') ? `<br><span class="muted">${(m === 7 || m === 8) ? '夏は下がりやすい時期です。' : ''}粗飼料の割合と品質を上げると、乳脂肪分は上がります</span>` : ''}</td></tr></table>
      <p class="muted small" style="margin:4px 0 0">ゲーム上の目安です。乳代は月末にまとめて入ります（今月の出荷 ${Math.round(f.month.milk)}kg）。</p>`;
  }
  return `<div class="card truckev"><div class="tkroad"><span class="tkcar t${tier}">${pic(truckKey(), '🚛', 'tkimg', '集乳車')}</span></div>
    <div class="tkhead">🚛 集乳車が来ました</div><div class="tkbig">${r1(milkSum)}<small>kg</small></div><div class="muted small" style="text-align:center">今日の出荷乳量（搾乳牛 ${mk.n}頭）</div>${ev}</div>`;
}
function stepCow(c, fs, born, log) {
  const T = F.time;
  c.age += stageOf(c) === 0 ? (f.fac['calf-feeder'] ? 1.5 : f.fac.hutch ? 1.2 : 1) : 1;
  // BCS
  const ids = F.feed.options.map(o => o.id);
  const ch = feedOf(c);
  const diff = ids.indexOf(ch) - ids.indexOf(F.feed.phase[phase(c)].best);
  c.bcs = clamp(c.bcs + 0.04 * diff * (kl(7) && diff > 0 ? 0.5 : 1) + (phase(c) === 'early' ? -0.02 : 0) + (fs < 0.5 ? -0.02 : 0), 2.0, 4.5);
  c.coat = clamp(c.coat - 2 + (f.fac['cow-brush'] ? 5 : 0) + (care.brush ? 15 : 0) + (care.clean === 'full' ? 3 : -4), 0, 100);
  c.hoof = care.trim ? 100 : clamp(c.hoof - 1.5, 0, 100);
  if (lactating(c)) {
    if (!hasRobot() && care.milkOK === false && (!f.fac.parlor || rnd() < 0.5)) c.scc = Math.min(4, c.scc + 1);
    if (scaleHas('milking') && rnd() < 0.15) c.scc = Math.min(4, c.scc + 1);
    if (kl(2) && c.scc >= 2 && rnd() < 0.2) c.scc--;          // 記号を読めて早く気づく
    if (kl(3) && c.scc >= 3 && rnd() < 0.3) c.scc--;          // 新規・慢性を見分けて対処
    else if (care.milkOK || hasRobot()) { if (rnd() < 0.5) c.scc = Math.max(0, c.scc - 1); }
    if (care.clean === 'half' && rnd() < 0.4) c.scc = Math.min(4, c.scc + 1);
  }
  // 繁殖
  if (canBreed(c)) {
    c.cyc++;
    if (!c.main && c.cyc % T.estrusCycle === 0) {   // 群の牛は授精師が既定の種雄牛で授精
      const s = sireById(f.sire) || F.sires[0];
      breed(c, s, f.sexed && !s.beef, true);
    }
  }
  if (c.preg > 0) {
    c.preg++;
    if (c.bred && !c.bred.checked && c.preg >= T.pregCheck) {
      c.bred.checked = true;
      if (!c.bred.ok) { c.preg = 0; c.cyc = 0; c.bred = null; if (c.main) log.push(`妊娠鑑定：${c.name}は受胎していませんでした。次の発情を見つけましょう`); }
      else if (c.main) log.push(`妊娠鑑定：${c.name}は受胎していました（${sireById(c.bred.sire)?.name || ''}）`);
    }
    if (c.preg > 0 && c.preg >= T.gestation - T.dry && lactating(c)) { c.dry = true; if (c.main) log.push(`${c.name}を乾乳しました。分娩に備えます`); }
    if (c.preg >= T.gestation) born.push(c);
  }
  if (lactating(c)) c.dim++;     // 受胎しないままでも泌乳は続く（乳量は下がる）。授精はいつでもできる
}
/* 交雑種（F1）の出荷価格：父（黒毛和種）の枝肉形質で変わる */
function beefIdx(c) { const w = F.beefCfg.w; return Object.keys(w).reduce((a, k) => a + w[k] * ((c || {})[k] || 0), 0); }
function f1Price(c) { const B = F.beefCfg; return Math.max(1, Math.round(F.sell.f1 * clamp(B.base + B.k * beefIdx(c.cc), B.min, B.max) * (c.weak ? B.dyst.calf : 1) * smul('calfPrice'))); }
const calfP = () => Math.max(1, Math.round(F.sell.holM * smul('calfPrice')));   // 子牛（ホルスタイン雄）の売値
function pedText(s) { return s.ped ? `父 ${F.beefLines[s.ped[0]].label} × 母の父 ${F.beefLines[s.ped[1]].label} × 祖母の父 ${F.beefLines[s.ped[2]].label}` : ''; }
function sireById(id) { return F.sires.find(s => s.id === id) || f.sires.find(s => s.id === id); }
/* 乳用種どうしの交配で、母牛と品種がちがうとき（赤白ホルスタインはホルスタインの仲間）。
   精液だけでは雑種になるので、純粋な子牛は「受精卵移植（ET）」で生む。遺伝は種雄牛と同じ品種の供卵牛から受けつぎ、産む母牛（受卵牛）とは血がつながらない */
const brGrp = b => (b === 'red' ? 'hol' : b);
const needET = (dam, s) => !KIDS && !s.beef && brGrp(s.breed) !== brGrp(dam.breed);
/* 受精卵移植は、人工授精師道場（#learn/a）の修業試験を2つとも合格すると使える（免許の課程が人工授精と別のため）。
   まだのときは、母牛と同じ品種の種雄牛に置きかえる（授精が止まったり、雑種になったりしないように）。
   すでに受精卵移植で妊娠している牛（bred.et）は、そのまま純粋な子牛を産む */
const etOK = () => { const j = !KIDS && S().jusei; return KIDS || !!(j && j.pass && j.pass[8] && j.pass[13]); };
const sameSire = c => F.sires.find(x => !x.beef && !x.retired && brGrp(x.breed) === brGrp(c.breed)) || F.sires[0];
function breed(c, s, sexed, auto) {
  // 授精師に任せる群の牛：ホルスタイン以外の母牛には、同じ品種の種雄牛を使う（群の設定がちがう品種でも、雑種や別の品種にしない）
  if (auto && needET(c, s) && brGrp(c.breed) !== 'hol') s = F.sires.find(x => x.breed === c.breed && !x.retired) || s;
  if (needET(c, s) && !etOK()) s = sameSire(c);
  const okp = (kl(5) ? 1.05 : 1) * (kl(9) ? 1.05 : 1) * (f.corp && f.corp.ai ? 1.1 : 1) * F.time.conception * (c.hoof < 40 ? 0.8 : 1) * (c.bcs < 2.5 || c.bcs > 4 ? 0.8 : 1) * (f.ail && c.main ? 0.7 : 1);
  c.preg = 1; c.bred = { sire: s.id, sexed: !!sexed, ok: rnd() < okp, day: f.careDays, checked: false };
  if (needET(c, s)) c.bred.et = 1;
  if (!f.seen.sires.includes(s.id)) f.seen.sires.push(s.id);
}
function handleBirth(dam, log) {
  const s = sireById(dam.bred && dam.bred.sire) || F.sires[0];
  const et = !!(dam.bred && dam.bred.et);
  const calf = makeCalf(dam, s, dam.bred && dam.bred.sexed, et);
  if (s.beef && s.c) {
    calf.cc = {}; F.carcass.forEach(([k]) => { calf.cc[k] = r1((s.c[k] || 0) + gauss() * 0.3); });
    const D = F.beefCfg.dyst; const pd = clamp(D.base + D.perBw * (s.bw || 0) + (dam.parity === 0 ? D.heifer : 0), 0, D.max);
    if (rnd() < pd) { calf.weak = true; dam.bcs = clamp(dam.bcs - 0.25, 2, 4.5); log.push(`⚠️ ${dam.name}は難産でした（子牛が大きめ）。母牛は消耗しています。${dam.parity === 0 ? '初産の牛には、生時体重が小さい種雄牛が向いています。' : ''}`); }
  }
  dam.parity++; dam.dim = 0; dam.dry = false; dam.preg = 0; dam.cyc = 0; dam.bred = null;
  dam.calv.push(f.careDays); f.month.calv++; if (SY()) STORY.bump('calf');
  log.push(`🎉 ${dam.name}が分娩しました（${dam.parity}産目）。${calf.sex === 'F' ? '雌' : '雄'}の${F.breeds[calf.breed].label}の子牛です${et ? '（受精卵移植）' : ''}`);
  if (!f.seen.breeds.includes(calf.breed)) f.seen.breeds.push(calf.breed);
  const an = { k: 'birth', name: calf.name, dam: dam.name, sex: calf.sex, breed: calf.breed, cid: calf.id };
  if (calf.sex === 'M' && calf.breed !== 'f1') { const p = calfP(); earnF(p, '牛の販売'); log.push(`雄の子牛は子牛市場へ出荷しました（+${p}LP）`); an.sold = p; }
  else if (all().length >= cap()) { holdAdd(calf, 'birth', true, log); an.hold = 1; }   // 牛舎がいっぱい：外で待たせ、行き先を決めてもらう
  else { f.herd.push(calf); f.names[calf.id] = calf.name; log.push(`子牛に「${calf.name}」と名付けました（牛台帳で変更できます）`); }
  annPush(an);
  if (dam.main && dam.parity > F.time.maxParity) {
    f.hall.push({ name: dam.name, parity: dam.parity - 1, prize: dam.prize, d: today() });
    log.push(`${dam.name}は${F.time.maxParity}産を終えて殿堂入りしました。後継牛を選んでください`);
    f.needSucc = true;
  }
}
const CALF_NAMES = ['もも', 'さくら', 'すみれ', 'こはる', 'ゆき', 'みるく', 'つばき', 'ひなた', 'あおい', 'かえで', 'なずな', 'すず', 'わかば', 'ことり', 'まる', 'ふく', 'いちご', 'ぽぽ'];
function makeCalf(dam, s, sexed, et) {
  const beef = !!s.beef; const rcp = et ? dam : null;
  if (et) { const t0 = {}; F.traits.forEach(([key]) => { t0[key] = 0; }); dam = { id: 'ET' + uid(), breed: s.breed, t: t0, anc: {}, name: `供卵牛（${F.breeds[s.breed].label}）` }; }   // 供卵牛：同じ品種の平均的な牛
  const sex = beef ? (rnd() < 0.5 ? 'F' : 'M') : (rnd() < (sexed ? F.time.sexedFemale : 0.5) ? 'F' : 'M');
  const breed = beef ? 'f1' : s.breed === dam.breed ? dam.breed : (dam.breed === 'hol' ? s.breed : dam.breed);
  const As = Object.assign({ [s.id]: 0 }, shiftAnc(s.anc || {}, 0));
  const Ad = Object.assign({ [dam.id]: 0 }, shiftAnc(dam.anc || {}, 0));
  let Fi = 0; Object.keys(As).forEach(a => { if (a in Ad) Fi += Math.pow(0.5, As[a] + Ad[a] + 1); });
  const k = 1 + Math.floor(Math.min(f.friends.length, 8) / 2);       // 交流が多いほど良い組合せが出やすい（上限あり）
  let best = null;
  for (let i = 0; i < k; i++) {
    const t = {}; F.traits.forEach(([key]) => { t[key] = r1(((s.t[key] || 0) + dam.t[key]) / 2 + gauss() * 0.5 * (1 - Fi)); });
    const sc = F.traits.reduce((a, [key]) => a + t[key], 0);
    if (!best || sc > best.sc) best = { t, sc };
  }
  const t = best.t;
  let sx = sex; const bo = !beef && f.calfBoost && f.calfBoost.length ? f.calfBoost.shift() : null;   // 提携牧場から届いた精液ストロー・受精卵
  if (bo) { F.traits.forEach(([key]) => { t[key] = r1(t[key] + bo.t); }); if (bo.fem) sx = 'F'; }
  const dep = Fi * 100 * F.inbreeding.milkPerPct; t.milk = r1(t.milk - dep); t.long = r1(t.long - Fi * 3);
  const anc = {}; Object.entries(As).forEach(([a, g]) => { if (g < 3) anc[a] = Math.min(anc[a] ?? 9, g + 1); }); Object.entries(Ad).forEach(([a, g]) => { if (g < 3) anc[a] = Math.min(anc[a] ?? 9, g + 1); });
  f.names[s.id] = s.name; f.names[dam.id] = dam.name;
  const used = new Set(all().concat((f.calfHold || []).map(h => h.cow)).map(c => c.name));
  const name = CALF_NAMES.find(n => !used.has(n)) || 'こうし' + (f.herd.length + 1);
  return newCow(Object.assign({ name, sex: sx, breed, t, anc, F: Fi, sire: s.id, dam: dam.id, age: 0 }, rcp ? { rcp: rcp.name } : {}, bo ? { gift: bo.from || '提携牧場' } : {}));
}
function shiftAnc(anc) { return Object.assign({}, anc); }
function monthRoll() {
  const m = ym(fToday());
  if (f.month.m === m) return;
  if (KIDS && f.debt > F.lp.debtCap) {   // 子ども用の救済：つけがふくらんだら、地域が助けてくれる
    const help = Math.round(f.debt - F.lp.debtCap / 2); f.debt -= help; f.relief = (f.relief || 0) + 1;
    f.msg.push(`🤝 つけがふくらんでいたので、JAと近所の牧場が助けてくれました（つけが ${help}LP へりました）。ゲームでポイントをためて、少しずつ返しましょう`);
  }
  const mo = f.month;
  const sccAvg = mo.scc.length ? Math.round(mo.scc.reduce((a, b) => a + b, 0) / mo.scc.length) : 1;
  const mp = (f.ev && f.ev.mods.milkPrice) || 1; if (f.ev) f.ev.mods.milkPrice = null;
  const bonus = Math.min(1, 0.5 + (mo.q || 0) / (2 * F.lp.incomeQ)) * mo.milk * F.milkLp * F.sccFactor[sccAvg] * (f.fac['dairy-plant'] ? 1.3 : 1) * (f.corp ? F.corp.milkBonus : 1) * mp * (kl(10) ? 1.1 : 1);
  earnF(bonus, '乳代');
  // 設備の収入は、その月の学習量に応じて入る（経営者が学ばないと事業は回らない）
  const incFull = F.shop.filter(x => x.inc && f.fac[x.id]).reduce((a, x) => a + x.inc, 0);
  const qRate = Math.min(1, (mo.q || 0) / F.lp.incomeQ);
  const inc = Math.round(incFull * qRate);
  if (incFull) { earnF(inc, '設備の収入'); f.msg.push(`🏭 設備からの収入 ${inc}LP / 満額${incFull}LP（今月の正解 ${mo.q || 0}問。${F.lp.incomeQ}問で満額）`); }
  if (f.corp) {
    const C2 = F.corp; const fixed = C2.insOwner + f.corp.staff * C2.staffPay + (f.corp.acct === 'tax' ? C2.taxAcct : C2.software);
    if (f.corp.staff > 0) f.corp.morale = clamp((f.corp.morale ?? 50) - 4, 0, 100);
    spendF(fixed, '法人の固定費'); f.msg.push(`🏛️ 法人の固定費 ${fixed}LP（社会保険・人件費・${f.corp.acct === 'tax' ? '税理士' : '会計ソフト'}）`);
    const fy = `${m.slice(0, 4)}-04`;   // 3月決算：3月をまたいだら4月以降に決算作業
    if (f.corp.acct === 'self' && mo.m < fy && m >= fy) f.corp.kessan = m;
  }
  (f.loans || []).forEach(l => { if (l.left > 0) { spend(l.monthly, 'ローンの返済'); l.left--; } });
  const big = bigList(); usedSync();   // 規模に対して大きすぎる機械は、維持費（燃料・保険・置き場・点検）がかさむ
  if (big.length) { const up = big.reduce((a, x) => a + upkeepOf(x), 0); spendF(up, '機械の維持費'); f.msg.push(`🚜 ${KIDS ? 'いまの牧場には大きすぎる機械のおかね' : '規模に対して大きすぎる機械の維持費'} ${up}LP（${big.map(x => x.label).join('、')}）`); }
  if ((f.loans || []).some(l => l.left === 0)) { f.msg.push('🏦 融資の返済が終わった設備があります'); f.loans = f.loans.filter(l => l.left > 0); }
  f.reports.unshift({ fi: Math.round((mo.fin || 0) - (mo.fout || 0)), m: mo.m, milk: Math.round(mo.milk), bonus: Math.round(bonus), feed: Math.round(mo.feedLp), self: mo.all ? Math.round(mo.own / mo.all * 100) : 0, scc: sccAvg, calv: mo.calv, inLp: Math.round(mo.inLp + bonus), outLp: Math.round(mo.outLp), herd: all().length });
  f.reports = f.reports.slice(0, 24);
  f.msg.push(`📈 ${mo.m}の乳代ボーナス ${Math.round(bonus)}LP（出荷乳量 ${Math.round(mo.milk)}kg・乳質「${F.sccLabel[sccAvg]}」）`);
  f.month = { m, milk: 0, feedLp: 0, own: 0, all: 0, inLp: 0, outLp: 0, scc: [], calv: 0, fin: 0, fout: 0 };
  if (!KIDS && F.pasture && F.subsidy) { subMonth(m); pasYear(fyOf(m + '-01')); }
  honorsMonth(m);
  if (fatOn() && f.fat) fatShowMonth(m);
}
/* ---------- 認定・表彰（抽選ではなく、決まった時期に審査） ---------- */
function nogyoshiCheck() {
  const C = F.honorsCfg.nogyoshi; const y = incomeYear();
  return [
    { ok: y.n >= C.minMonths && y.man >= C.incomeMan, label: `年間の農業所得 ${C.incomeMan.toLocaleString()}万円以上`, now: y.n >= C.minMonths ? `年換算 約${y.man.toLocaleString()}万円（記録${y.n}か月）` : `記録${y.n}か月（${C.minMonths}か月分たまると判定）` },
    { ok: (f.ev.contrib || 0) >= C.contrib, label: `地域の依頼・活動に${C.contrib}回以上協力`, now: `${f.ev.contrib || 0}回` },
    { ok: f.ev.gw >= C.gw, label: `地域の信頼 ${C.gw}以上`, now: `${f.ev.gw}` },
    { ok: f.trust >= C.trust, label: `相談の信頼度 ${C.trust}以上（若い農業者の指導）`, now: `${f.trust}` }];
}
function genkiScore() {
  const G = F.honorsCfg.genki; const y = incomeYear(); const bp = bestPrize();
  const incFac = F.shop.filter(x => x.inc && f.fac[x.id]).length;
  const parts = [
    ['経営（農業所得）', 25, Math.min(25, Math.round(25 * Math.max(0, y.man) / G.incomeFullMan))],
    ['生産技術（共進会）', 20, [20, 17, 14, 10, 6, 3][bp] || 0],
    ['六次化・環境', 20, Math.min(20, incFac * 4)],
    ['地域貢献', 20, Math.min(20, Math.max(0, Math.round((f.ev.gw - 40) / 2)) + Math.min(5, f.ev.contrib || 0))],
    ['労働と生活', 15, Math.round(15 * f.ev.fam / 100)]];
  return { parts, total: Math.min(100, parts.reduce((a, p) => a + p[2], 0)) };
}
function emperorOk() {
  const C = F.honorsCfg.emperor; const h = f.honors; const y = Number(fToday().slice(0, 4));
  return !!h.award && Number(String(h.awardFy || 0)) < y && farmLv() >= C.lv && bestPrize() <= C.prize && f.ev.gw >= C.gw && f.ev.fam >= C.fam && incomeYear().man >= C.incomeMan;
}
const queueEv = id => { if (!f.ev.queue.some(q => q.id === id)) f.ev.queue.push({ id, at: f.careDays }); };
/* 認定・表彰は、狙うものではなく、届くもの（牧場の暦の季節に審査。要件は画面に出さない） */
function honorsMonth(m) {
  const H = F.honorsCfg; const h = f.honors; const y = Number(m.slice(0, 4)); const mo = Number(m.slice(5, 7));
  if (mo === H.nogyoshi.month && !h.nogyoshi && h.ngY !== y) { h.ngY = y; if (nogyoshiCheck().every(c => c.ok) && rnd() < H.nogyoshi.p) queueEv('nogyoshi'); }
  if (mo === H.genki.openMonth && h.gkInv !== y) { h.gkInv = y; queueEv('genki-invite'); }
  if (mo === H.genki.resultMonth && h.genkiApp && h.genkiApp.y === y && !h.genkiApp.done) {
    const t = H.genki.tiers.find(([min]) => h.genkiApp.score >= min);
    let id = t ? t[1] : 'genki-none'; if (id === 'award-tochigi' && h.award) id = 'genki-sho';
    h.genkiApp.done = true; h.genkiApp.res = id === 'genki-none' ? '入賞なし' : id === 'genki-sho' ? 'とちぎ元気賞' : t[2];
    if (id === 'award-tochigi') h.awardFy = y;
    (h.genkiLog = h.genkiLog || []).unshift({ y: calYear(y), res: h.genkiApp.res }); queueEv(id);
  }
  if (mo === H.emperor.month && !h.emperor && h.emY !== y) { h.emY = y; if (emperorOk() && rnd() < H.emperor.p) queueEv('emperor'); }
}
const calYear = y => y - Number(f.cal.base.slice(0, 4)) + 1;
function viewHonors() {
  const h = f.honors;
  const list = [h.nogyoshi && `🎖️ 農業士（${esc(h.nogyoshi)} 認定）`, h.award && `🏆 とちぎ元気大賞（${esc(h.award)}）`, h.emperor && `🏅 天皇杯（${esc(h.emperor)}）`].filter(Boolean);
  const shows = (f.shows || []).slice().sort((a, b) => a.p - b.p || (a.key < b.key ? 1 : -1));
  const cnt = {}; shows.forEach(x => { cnt[x.p] = (cnt[x.p] || 0) + 1; });
  const fs = fatOn() && f.fat && f.fat.show ? f.fat.show.pref.concat(f.fat.show.nat).filter(r => r.prize != null || r.econ) : [];
  if (fs.length) { const S = FT().show; list.push(...fs.slice(0, 6).map(r => `${pic(r.prize != null ? S.prizeImg[r.prize] : S.econImg, '🏆', 'tiny')} 枝肉共励会 ${esc(S[r.kind].short)}（${r.y}年目）${r.prize != null ? esc(S.prizes[r.prize]) : ''}${r.econ ? `${r.prize != null ? '・' : ''}${S.econLabel}` : ''}　${esc(r.name)}`)); }
  const any = list.length || shows.length;
  V().innerHTML = back('#farm/corp', '経営へ') + `<h2>🎖️ 認定・表彰</h2>
  ${list.length ? `<div class="card">${list.join('<br>')}</div>` : ''}
  ${shows.length ? `<div class="card"><b>🏆 共進会の入賞</b>
    <div class="small" style="margin:4px 0 6px">${Object.keys(cnt).sort().map(p => `${pic(F.show.prizeImg[p], '🎀', 'tiny')} ${esc(F.show.prizes[p])} ${cnt[p]}回`).join('　')}</div>
    ${shows.slice(0, 12).map(x => `<div class="small">${pic(F.show.prizeImg[x.p], '🎀', 'tiny')} <b>${esc(F.show.prizes[x.p])}</b>　${esc(x.lv)}・${esc(x.cls)}　${esc(x.cow)}</div>`).join('')}
    ${shows.length > 12 ? `<div class="small muted">ほか${shows.length - 12}回</div>` : ''}</div>` : ''}
  ${any ? '' : '<div class="card"><p class="small muted">まだありません。</p></div>'}
  ${(h.genkiLog || []).length ? `<div class="card small"><b>これまでの応募の結果</b><br>${h.genkiLog.map(x => `${x.y}年目：${esc(x.res)}`).join('<br>')}</div>` : ''}
  ${list.length ? `<p class="muted small">${esc(F.honorsCfg.note)}</p>` : ''}`;
}


/* ---------- 突発イベント ---------- */
function feedPriceMult() { const m = f.ev && f.ev.mods.feedPrice; return m && f.careDays < m.until ? m.mult : 1; }
function luckNow() { const l = f.ev.luck; return l && l.y === fToday().slice(0, 4) ? l.v : 0; }
function bestPrize() { return f.shows.length ? Math.min(...f.shows.map(x => x.p)) : 9; }
function condOk(c) {
  const lv = farmLv(), ch = f.ev.child, h = f.honors;
  switch (c) {
    case 'childJoin': return ch.path && !ch.joined && f.ev.fam >= 60 && lv >= 5;
    case 'childLeave': return ch.joined && f.ev.fam < 40;
    case 'lowMorale': return f.corp && f.corp.staff > 0 && f.corp.morale < 30;
    case 'veryLowMorale': return f.corp && f.corp.staff >= 2 && f.corp.morale < 15;
    case 'dirtyBarn': return (f.ev.dirty || 0) >= 5;
    case 'isNogyoshi': return !!h.nogyoshi;
  }
  return true;
}
function evWeight(e) {
  const m = mon(fToday()); const gw = f.ev.gw; const lk = luckNow();
  if (e.type === 'later') return 0;
  if (e.m && !e.m.includes(m)) return 0;
  if (e.need && !f.fac[e.need]) return 0;
  if (e.needAny && !e.needAny.some(k => f.fac[k])) return 0;
  if (e.needLv && farmLv() < e.needLv) return 0;
  if (e.needTrust && f.trust < e.needTrust) return 0;
  if (e.famMin != null && f.ev.fam < e.famMin) return 0;
  if (e.famMax != null && f.ev.fam > e.famMax) return 0;
  if (e.once && f.ev.done.includes(e.id)) return 0;
  if (e.scale && !scaleHas(e.scale)) return 0;
  if ((e.type === 'staff' || e.type === 'staff-neg') && !(f.corp && f.corp.staff > 0)) return 0;
  if (e.cond && !condOk(e.cond)) return 0;
  let w = (e.w || 1) * (SY() ? STORY.accW(e) : 1);   // やる気が低いと事故系が起きやすい
  if (e.mitAny && e.mitAny.some(k => f.fac[k])) w *= 0.2;
  if (e.id === 'tv' && f.fac.cafe) w *= 2;
  if (e.id === 'machine') {   // 中古は故障しやすい。点検をしていれば起きにくく、傷んだまま使うと起きやすい
    const ws = Object.keys(f.mt || {}).filter(id => f.fac[id]).map(id => f.mt[id].w || 0); const mx = ws.length ? Math.max(...ws) : 0;
    w *= usedEventMult() * (mx > 60 ? 2 : mx <= 30 ? 0.2 : 1);
  }
  if (e.id === 'child-join') w *= { agri: 2, univ: 1, free: 0.6 }[f.ev.child.path] || 1;
  if (e.id === 'smell' && all().length >= 12 && !f.fac['compost-plant'] && !f.fac.biogas) w *= 2;
  if (e.type === 'pos') w *= (0.5 + gw / 100) * (1 + lk);
  if (e.type === 'neg') w *= 1 - lk / 2;
  if (e.type === 'beast') w *= (gw < 40 ? 1.8 : 1) * (e.mit && f.fac[e.mit] ? 0.1 : 1) * (f.ev.beastUntil > f.careDays ? 0.4 : 1) * (1 - lk / 2);
  if (e.type === 'social') { if (gw >= 30) return 0; w *= 1 - lk / 2; }
  return w;
}
function eventTick(log) {
  const E = F.eventCfg; const ev = f.ev;
  if (ev.pending) return;
  const sy = SY();   // story：1日1枚の枠を共有。①期日が来た結果 ②既存の待ち行列 ③ニュース ④暮らし ⑤既存の抽選
  if (sy && (sy.busy() || sy.due(log))) return;
  const due = ev.queue.findIndex(q => q.at <= f.careDays);
  if (due >= 0) { const q = ev.queue.splice(due, 1)[0]; ev.pending = { id: q.id, d: today() }; log.push(`📣 牧場に${KIDS ? 'できごと' : '出来事'}がありました。農場の画面で確認してください`); return; }
  if (sy && sy.draw(log, ev.last, E.minGap)) { ev.last = f.careDays; return; }
  // 始めたばかりは小さなできごとを多めに：最初の3日は毎日、その後1週間は2日に1回、あとは週2回ほど
  const d = f.careDays; const intro = d <= 3 ? 1 : d <= 10 ? 2 : 0;
  if (intro) { if (d - ev.last < intro) return; }
  else { if (d < E.startAfter || d - ev.last < E.minGap || f.ail) return; if (rnd() >= E.p) return; }
  const small = intro ? true : rnd() < (E.mini || 0); ev.seen = ev.seen || [];
  const list = F.events.filter(e => (e.type === 'mini') === small).map(e => [e, evWeight(e) * (ev.seen.includes(e.id) ? 1 : 3)]).filter(([, w]) => w > 0);
  const tot = list.reduce((a, [, w]) => a + w, 0); if (!tot) return;
  let r = rnd() * tot; const pick = list.find(([, w]) => (r -= w) < 0) || list[0];
  ev.pending = { id: pick[0].id, d: today() }; ev.last = f.careDays; if (!ev.seen.includes(pick[0].id)) ev.seen.push(pick[0].id);
  log.push(`📣 牧場に${KIDS ? 'できごと' : '出来事'}がありました。農場の画面で確認してください`);
}
function applyEff(eff, k = 1) {
  const out = [];
  if (!eff) return out;
  if (eff.lpLv) eff = Object.assign({}, eff, { lp: eff.lpLv * farmLv() });
  if (eff.lpHead) eff = Object.assign({}, eff, { lp: (eff.lp || 0) + eff.lpHead * all().length });   // 1頭あたりの料金（削蹄師など）
  if (eff.lp) { if (eff.lp > 0) earn(eff.lp * k, 'できごと'); else spend(-eff.lp * k, 'できごと'); out.push(`学習ポイント ${eff.lp > 0 ? '+' : '−'}${Math.round(Math.abs(eff.lp) * k)}LP`); }
  if (eff.feedPrice) { f.ev.mods.feedPrice = { mult: 1 + (eff.feedPrice[0] - 1) * k, until: f.careDays + eff.feedPrice[1] }; out.push(`購入飼料が${Math.round((eff.feedPrice[0] - 1) * k * 100)}%値上がり（お世話${eff.feedPrice[1]}日）`); }
  if (eff.milkPrice) { f.ev.mods.milkPrice = eff.milkPrice; out.push(`来月の乳代ボーナス×${eff.milkPrice}`); }
  if (eff.fam) { f.ev.fam = clamp(f.ev.fam + eff.fam, 0, 100); out.push(`家族のゆとり ${eff.fam > 0 ? '+' : ''}${eff.fam}`); }
  if (eff.loseHerd && f.herd.length) { const i = Math.floor(rnd() * f.herd.length); out.push(`${f.herd[i].name}を失った`); f.herd.splice(i, 1); }
  if (eff.staffLoseAll && f.corp && f.corp.staff > 0) { out.push(`従業員が${f.corp.staff}人とも辞めた`); f.corp.staff = 0; f.corp.morale = 40; f.corp.noHire = f.careDays + 30; }
  if (eff.contrib) f.ev.contrib = (f.ev.contrib || 0) + eff.contrib;
  if (eff.staffLose && f.corp && f.corp.staff > 0) { f.corp.staff--; f.corp.morale = 45; out.push('従業員が1人減った'); }
  if (eff.sloppy) { all().forEach(c => { if (lactating(c)) c.scc = Math.min(4, c.scc + 1); c.coat = clamp(c.coat - 15, 0, 100); }); if (!f.ail && rnd() < 0.4) setAil(pickAil(), 1); out.push('乳質と毛づやが落ちた'); }
  if (eff.helperDays) { const c = helperCost(eff.helperDays); spendF(c, 'ヘルパー'); out.push(`酪農ヘルパー費用 −${c}LP`); }
  if (eff.rough) { f.stock.rough = Math.max(0, f.stock.rough + eff.rough * k); out.push(`粗飼料 ${eff.rough > 0 ? '+' : '−'}${Math.round(Math.abs(eff.rough * k))}`); }
  if (eff.roughQ) { f.stock.roughQ = clamp(f.stock.roughQ + eff.roughQ * k, 0.2, 1); out.push(eff.roughQ > 0 ? '粗飼料の品質が上がった' : '粗飼料の品質が下がった'); }
  if (eff.conc) { f.stock.conc = Math.max(0, f.stock.conc + eff.conc * k); out.push(`配合飼料 ${eff.conc > 0 ? '+' : '−'}${Math.round(Math.abs(eff.conc * k))}`); }
  if (eff.fieldQ) { f.fields.forEach(fl => { if (fl.crop) fl.q = clamp(fl.q + eff.fieldQ * k, 0.2, 1); }); out.push('圃場の生育の出来が下がった'); }
  if (eff.milk) { f.ev.mods.milk = { mult: 1 - (1 - eff.milk[0]) * k, until: f.careDays + eff.milk[1] }; out.push(eff.milk[0] >= 1 ? `乳量が${eff.milk[1]}日ほど上がる` : `乳量が${eff.milk[1]}日ほど下がる`); }
  if (eff.coat) all().forEach(c => { c.coat = clamp(c.coat + eff.coat, 0, 100); });
  if (eff.hoof) all().forEach(c => { c.hoof = clamp(c.hoof + eff.hoof, 0, 100); });
  if (eff.gw) { const g = gwUp(eff.gw); f.ev.gw = clamp(f.ev.gw + g, 0, 100); out.push(`地域の信頼 ${g > 0 ? '+' : ''}${g}`); }
  return out;
}
function hireBlock() {
  if (!f.corp) return '';
  if ((f.corp.noHire || 0) > f.careDays) return `従業員が一斉に辞めた評判が広がり、応募がありません（あと${f.corp.noHire - f.careDays}日ほど）`;
  if (f.ev.gw < 30) return '地域の評判が悪く、求人を出しても応募がありません（地域の信頼を上げましょう）';
  if (f.corp.staff > 0 && f.corp.morale < 30) return '今いる従業員のやる気がとても低く、「あそこはやめておけ」と言われています（福利厚生でやる気を上げましょう）';
  return '';
}
function moraleLabel() { const g = f.corp ? f.corp.morale : 50; return g >= 70 ? '高い' : g >= 50 ? 'ふつう' : g >= 30 ? '下がっている' : 'とても低い'; }
function famLabel() { const g = f.ev.fam; return g >= 75 ? 'たっぷり' : g >= 55 ? 'ある' : g >= 40 ? 'ふつう' : g >= 30 ? '少ない' : 'ない'; }
function gwLabel() { const g = f.ev.gw; return g >= 75 ? 'とても厚い' : g >= 55 ? '厚い' : g >= 40 ? 'ふつう' : g >= 30 ? '薄い' : 'とても薄い'; }
function finishFor(e, head) {
  return (k, extra, effOverride) => {
    const out = applyEff(effOverride || e.eff, k);
    const rw = EV_REWARD[e.id]; if (rw && (!rw.p || rnd() < rw.p)) out.push(`🎁 お礼に「${giveItems(rw.items)}」をもらいました（非売品）`);
    if (e.once) f.ev.done.push(e.id);
    if (e.id === 'nogyoshi') f.honors.nogyoshi = today();
    if (e.id === 'award-tochigi') f.honors.award = today();
    if (e.id === 'emperor' || e.id === 'nogyoshi' || e.id === 'award-tochigi') f.ev.done = f.ev.done.filter(x => x !== e.id);
    if (e.id === 'emperor') f.honors.emperor = today();
    if (e.id === 'child-join') f.ev.child.joined = true;
    if (e.id === 'child-leave') f.ev.child.joined = false;
    f.ev.log.unshift({ d: today(), id: e.id, t: e.title }); f.ev.log = f.ev.log.slice(0, 30);
    f.ev.pending = null; evq = null; A.save();
    V().innerHTML = back() + head + `<div class="card">${extra ? `<p>${esc(extra)}</p>` : ''}${out.length ? `<p class="small">${out.map(esc).join('・')}</p>` : ''}<p class="muted small">${e.type && e.type.startsWith('staff') ? `従業員のやる気：${moraleLabel()}` : e.type && e.type.startsWith('family') ? `家族のゆとり：${famLabel()}` : `地域の信頼：${gwLabel()}`}</p></div><a class="btn pri block" href="#farm">農場へ</a>`;
  };
}
function applyChoice(e, c, finish, note) {
  if (c.cost) spendF(c.cost, 'できごと');
  if (c.costStaff) spendF(c.costStaff * Math.max(1, staff()), 'できごと');
  if (c.morale && f.corp) f.corp.morale = clamp(f.corp.morale + c.morale, 0, 100);
  if (c.path) f.ev.child.path = c.path;
  if (c.fx === 'license' && f.corp) { f.corp.ai = true; note = (note ? note + ' ' : '') + '資格を取った従業員のおかげで、受胎率が上がります。'; }
  if (c.fx === 'trainee') {
    const good = rnd() < F.trainee.goodRate;
    f.ev.trainee = { good, until: f.careDays + F.trainee.days };
    if (good) note = (note ? note + ' ' : '') + 'やる気のある研修生で、しばらく従業員1人分の戦力になってくれます。';
    else { f.ev.fam = clamp(f.ev.fam - 15, 0, 100); if (!f.ail && rnd() < 0.3) setAil(pickAil(), 1); note = (note ? note + ' ' : '') + '研修生がなかなか仕事を覚えず、家族の心労が大きくなっています。'; }
  }
  if (c.fx === 'genki') { f.honors.genkiApp = { y: Number(fToday().slice(0, 4)), score: genkiScore().total, done: false }; note = (note ? note + ' ' : '') + '応募書類を出しました。結果は11月に届きます。'; }
  if (c.gain) earn(c.gain, 'できごと');
  if (c.gw) f.ev.gw = clamp(f.ev.gw + gwUp(c.gw), 0, 100);
  if ((c.gw || 0) > 0) f.ev.contrib = (f.ev.contrib || 0) + 1;
  if (c.fam) f.ev.fam = clamp(f.ev.fam + c.fam, 0, 100);
  if (c.effC) applyEff(c.effC);
  if (c.later) { const [a, z] = [3, 10]; f.ev.queue.push({ id: c.later, at: f.careDays + a + Math.floor(rnd() * (z - a)) }); }
  if (c.beastDown) f.ev.beastUntil = f.careDays + c.beastDown;
  const good = (c.gw || 0) > 0 || (c.fam || 0) > 0;
  const base = e.type === 'staff' ? ((c.morale || 0) > 0 ? '従業員のやる気が上がりました。' : '従業員は不満そうです。') : e.type === 'family' ? (good ? '家族が喜んでくれました。' : '家族は少しさびしそうでした。') : (good ? 'ありがとうございます、と喜ばれました。' + (c.later ? 'あとで良いことがあるかもしれません。' : '') : '「そうですか…」と少し残念そうでした。');
  evq = null;
  finish(1, (note ? note + ' ' : '') + base, {});
}
function awayStep(e, c, head, finish, done) {   // done(note)：story から使うとき（やめる＝null）
  const cost = helperCost(c.away); const st = e.type === 'staff' ? staff() - (f.corp ? f.corp.staff : 0) : staff(); const hOff = SY() && STORY.helperOff();
  V().innerHTML = back() + head + `<div class="card"><b>牛舎を${c.away}日離れます。牛の世話はどうしますか？</b>
    ${st ? `<button class="btn opt" data-a="staff">従業員に任せる（追加費用なし）</button>` : ''}
    ${e.type === 'family' && hasItem('family-ticket') ? `<button class="btn opt" data-a="fticket">🧳 家族旅行の招待券を使う（無料＋家族のゆとり+10・残り${f.items['family-ticket']}）</button>` : ''}
    ${hOff ? '<p class="small" style="color:var(--red)">今は酪農ヘルパーを頼めません（人手不足）。</p>' : `${hasItem('helper-ticket') ? `<button class="btn opt" data-a="ticket">🎫 ヘルパー無料券を使う（残り${f.items['helper-ticket']}枚）</button>` : ''}
    <button class="btn opt" data-a="helper">酪農ヘルパーを頼む（${cost}LP）${money() < cost ? '<br><span class="small" style="color:var(--red)">学習ポイントが足りないので、つけになります</span>' : ''}</button>`}
    <button class="btn opt" data-a="self">自分でなんとかする（費用なし。管理が手薄になり、牛が体調を崩すおそれ）</button>
    <button class="btn" data-a="back">やめる</button></div>`;
  V().querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'back') { if (done) done(null); else viewEvent(); return; }
    let note = '';
    if (a === 'staff') note = '従業員がしっかり牛を見てくれました。';
    else if (a === 'ticket') { useItem('helper-ticket'); note = 'ヘルパー無料券で酪農ヘルパーに来てもらい、牛は元気です。'; }
    else if (a === 'fticket') { useItem('family-ticket'); f.ev.fam = clamp(f.ev.fam + 10, 0, 100); note = '招待券のおかげで、家族と心おきなく出かけられました。'; }
    else if (a === 'helper') { spendF(cost, 'ヘルパー'); note = `酪農ヘルパーに${cost}LPで来てもらい、牛は元気です。`; }
    else {
      const risk = 0.35 + 0.15 * (c.away - 1);
      all().forEach(x => { x.coat = clamp(x.coat - 10, 0, 100); });
      f.ev.mods.milk = { mult: 0.85, until: f.careDays + c.away + 1 };
      if (!f.ail && rnd() < risk) { setAil(pickAil(), Math.min(3, c.away)); note = '管理が手薄になり、牛が体調を崩してしまいました。手当てが必要です。'; }
      else note = '何とか乗り切りましたが、乳量と毛づやが落ちました。';
    }
    if (done) return done(note);
    applyChoice(e, c, finish, note);
  });
}
function eventCard() {
  const p = f.ev.pending; if (!p) return '';
  const e = F.events.find(x => x.id === p.id); if (!e) { f.ev.pending = null; return ''; }
  const bad = ['neg', 'beast', 'social', 'family-neg', 'staff-neg'].includes(e.type); const mini = e.type === 'mini';
  return `<a class="card tap evcard evtop ${bad ? 'bad' : 'good'} ${mini ? 'mini' : 'major'}" href="#farm/event">
    <div class="evhead">${mini ? '📣 小さな' + (KIDS ? 'できごと' : '出来事') : (bad ? '⚠️ ' : '🎉 ') + (KIDS ? 'できごと' : '出来事') + '発生！'}</div>
    <div class="evbody">${pic(e.img, e.emoji, mini ? 'spr md' : 'spr lg', e.title)}<div><div class="evtitle">${esc(e.title)}</div><div class="small">${esc(e.text)}</div></div></div>
    <div class="evgo">タップして開く →</div></a>`;
}
function evHead(e) {
  const bad = ['neg', 'beast', 'social', 'family-neg', 'staff-neg'].includes(e.type); const mini = e.type === 'mini';
  return `<div class="card evtop evpage ${bad ? 'bad' : 'good'} ${mini ? 'mini' : 'major'}"><div class="evhead">${mini ? '📣 小さな' + (KIDS ? 'できごと' : '出来事') : (bad ? '⚠️ ' : '🎉 ') + (KIDS ? 'できごと' : '出来事') + '発生！'}</div>
  <div style="text-align:center;padding:10px 14px 12px">${pic(e.img, e.emoji, 'spr lg', e.title)}<div class="evtitle" style="font-size:22px;margin-top:6px">${esc(e.title)}</div><p style="margin:6px 0 0">${esc(e.text)}</p></div></div>`;
}
let evq = null;
function viewEvent() {
  const p = f.ev.pending; if (!p) { location.hash = '#farm'; return; }
  const e = F.events.find(x => x.id === p.id);
  const mitId = e.mit && f.fac[e.mit] ? e.mit : (e.mitAny || []).find(k => f.fac[k]);
  const mit = !!mitId;
  const head = evHead(e);
  const finish = finishFor(e, head);
  if (e.choices) {
    const fam = e.type === 'family'; const stf = e.type === 'staff';
    V().innerHTML = back() + head + `<div class="card"><p class="small muted">${stf ? `従業員のやる気：${moraleLabel()}（低いと突然辞めたり、作業が雑になったりします）` : fam ? `家族のゆとり：${famLabel()}（低いと家族が疲れ、高いと手伝ってくれます）` : `地域の信頼：${gwLabel()}（高いほど良いできごとが起こりやすく、低いと獣害やいたずらが増えます）`}</p>${e.choices.map((c, i) => `<button class="btn opt" data-c="${i}">${esc(c.label)}${c.away ? `<br><span class="small muted">牛舎を離れる：ヘルパー${helperCost(c.away)}LP か、管理が手薄になるリスク</span>` : ''}</button>`).join('')}</div>`;
    V().querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const c = e.choices[+b.dataset.c];
      if (c.away) return awayStep(e, c, head, finish);
      applyChoice(e, c, finish);
    });
    return;
  }
  if (mit) return finish(0.3, `${F.shop.find(s => s.id === mitId).label}のおかげで、被害は小さく済みました。`);
  if (e.type === 'beast' && useItem('beast-guard')) return finish(0, '「獣害撃退セット」で追い払い、被害はありませんでした。');
  if (e.id === 'feed-up' && useItem('feed-guard')) return finish(0, '「飼料の長期契約」のおかげで、値上がりの影響を受けずに済みました。');
  if (['neg', 'beast', 'social', 'staff-neg'].includes(e.type) && !e.choices && hasItem('insurance')) {
    V().innerHTML = back() + head + `<div class="card"><p>「農業共済の特別補償」が残り${f.items.insurance}回あります。今回の被害に使いますか？</p>
      <button class="btn pri block" id="ins">使う（被害なし）</button><button class="btn block" id="noins" style="margin-top:6px">今回は使わない</button></div>`;
    $('ins').onclick = () => { useItem('insurance'); finish(0, '共済の特別補償で、被害は全額補われました。'); };
    $('noins').onclick = () => { f.ev._skipIns = true; viewEventCore(); };
    return;
  }
  return viewEventCore();
}
function viewEventCore() {
  const p = f.ev.pending; const e = F.events.find(x => x.id === p.id);
  const head = evHead(e);
  const finish = finishFor(e, head);
  if (e.prep && KIDS) {   // 子ども用：問題なし。ボタンで備える
    V().innerHTML = back() + head + `<button class="btn pri block" id="ok">${e.good ? '申しこむ' : 'しっかり備える'}</button>`;
    $('ok').onclick = () => e.good ? finish(1, e.prepText, e.prepEff) : finish(0.5, e.prepText || '備えが功を奏しました。');
    return;
  }
  if (e.prep && !evq) {
    const q = A.shuffle(D.quiz.items.filter(x => x.cat === e.prep))[0];
    evq = { q, order: A.shuffle(q.c.map((_, i) => i)), pick: null };
  }
  if (e.prep) {
    const { q, order, pick } = evq; const done = pick !== null; const ok = done && order[pick] === q.a;
    V().innerHTML = back() + head + `<div class="card"><p class="small"><b>${e.good ? '申請の判断' : '備えの判断'}</b>：${e.good ? '正解すると採択されます。' : '正解すると被害を半分に抑えられます。'}</p><p class="q">${esc(q.q)}</p>
      ${order.map((oi, k) => `<button class="btn opt ${done && oi === q.a ? 'ok' : ''} ${done && k === pick && oi !== q.a ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${esc(q.c[oi])}</button>`).join('')}
      ${done ? `<p>${esc(q.ex)}</p><button class="btn pri block" id="nx">結果を見る</button>` : ''}</div>`;
    V().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { evq.pick = +b.dataset.k; A.record(q, evq.order[evq.pick] === q.a); A.save(); viewEvent(); });
    const nx = $('nx'); if (nx) nx.onclick = () => e.good ? finish(1, ok ? e.prepText : '要件の理解が不十分で、一部しか認められませんでした。', ok ? e.prepEff : e.eff) : finish(ok ? 0.5 : 1, ok ? e.prepText || '備えが功を奏しました。' : '備えが間に合わず、被害が出ました。');
    return;
  }
  V().innerHTML = back() + head + `<button class="btn pri block" id="ok">${['pos', 'later'].includes(e.type) ? '受け取る' : e.type === 'mini' ? (KIDS ? 'わかった' : '分かった') : '対応する'}</button>`;
  const mit = !!(e.mit && f.fac[e.mit]) || (e.mitAny || []).some(k => f.fac[k]);
  const sc = e.scale && scaleIssues().find(r => r.kind === e.scale);
  $('ok').onclick = () => finish(1, sc ? !failWhy('sc-' + e.scale) ? '' : `原因：今の頭数に対して「${sc.label}」がありませんでした。${sc.why}` : e.mit && !mit && failWhy('mit-' + e.id) ? `「${F.shop.find(s => s.id === e.mit).label}」があれば被害を減らせます（設備から導入できます）。` : '');
}
/* 正月の初詣 */
function newYearCard() {
  const t = fToday(); const y = t.slice(0, 4);
  if (mon(t) !== 1 || Number(t.slice(8, 10)) > F.newYear.days || f.ev.newYear === y) return '';
  return `<div class="card evcard good"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic('shrine', '⛩️', 'spr md', '初詣')}<div><b>⛩️ 初詣</b><div class="small">お賽銭を入れて、今年の牧場の無事を祈りますか？（多いほど、1年間良いできごとが少し起こりやすくなります）</div></div></div>
  <div class="row" style="margin-top:6px">${F.newYear.offers.map(o => `<button class="btn" data-sai="${o}">${o}LP</button>`).join('')}<button class="btn" data-sai="0">今年はやめておく</button></div></div>`;
}
function bindNewYear() {
  V().querySelectorAll('[data-sai]').forEach(b => b.onclick = () => {
    const o = +b.dataset.sai; const y = fToday().slice(0, 4);
    f.ev.newYear = y;
    if (o > 0) { spend(o); f.ev.luck = { y, v: Math.min(0.5, o / 100) }; const om = F.newYear.omikuji[Math.min(F.newYear.omikuji.length - 1, Math.floor(rnd() * (o >= 50 ? 2 : o >= 15 ? 3 : 5)))]; f.msg.push(`⛩️ お参りしました。おみくじ「${om}」`); }
    A.save(); viewHome();
  });
}

/* ---------- 飼料を買う ---------- */
function dailyNeed() {
  let r = 0, c = 0;
  all().forEach(x => { const need = x.parity >= 1 || x.preg > 0 ? 1 : stageOf(x) >= 1 ? 0.6 : 0.3; r += need * 0.6; c += need * 0.4; });
  return { r, c };
}
function viewFeed() {
  tutMark('feed');
  const n = dailyNeed(); const days = k => n[k] ? Math.floor(f.stock[k === 'r' ? 'rough' : 'conc'] / n[k]) : '－';
  V().innerHTML = back() + `<h2>🛒 飼料</h2>
  <div class="card"><b>買い方</b><div class="row" style="margin-top:6px"><button class="btn ${f.feedMode === 'auto' ? 'pri' : ''}" data-fm="auto">自動で買う</button><button class="btn ${f.feedMode === 'manual' ? 'pri' : ''}" data-fm="manual">自分で選んで買う</button></div>
  <p class="small muted">${esc(F.feed.note)}</p></div>
  <div class="card small">在庫：粗飼料 <b>${Math.floor(f.stock.rough)}</b>（品質 ${Math.round(f.stock.roughQ * 100)}・約${days('r')}日分）・配合飼料 <b>${Math.floor(f.stock.conc)}</b>（約${days('c')}日分）<br>💰 ${moneyStr()}${f.debt ? `（つけ ${lpStr(f.debt)}）` : ''}</div>
  ${F.feedShop.map(it => `<div class="card"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic(it.img, it.emoji, 'spr md', it.label)}<div style="flex:1"><b>${esc(it.label)}</b><div class="small muted">${esc(it.desc)}・${it.price}LP/1${it.q ? `・品質 ${Math.round(it.q * 100)}` : ''}</div></div></div>
    <div class="row" style="flex-wrap:nowrap">${F.feedBulk.map(([q, d]) => `<button class="btn" data-buy="${it.id}:${q}" style="flex:1;min-width:0;font-size:13px;padding:6px 4px">${q}日分<br>${Math.round(it.price * q * d * feedPriceMult() * 10) / 10}LP${d < 1 ? `<br><span class="small">${Math.round((1 - d) * 100)}%引</span>` : ''}</button>`).join('')}</div></div>`).join('')}
  <p class="muted small">ゲーム設定の価格です。品質の良い粗飼料ほど乳量と体調が良くなり、品質の低いものが多いと食い止まりが起きやすくなります。</p>`;
  V().querySelectorAll('[data-fm]').forEach(b => b.onclick = () => { f.feedMode = b.dataset.fm; A.save(); keep(viewFeed); });
  V().querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
    const [id, q] = b.dataset.buy.split(':'); const it = F.feedShop.find(x => x.id === id); const qty = +q;
    const d = F.feedBulk.find(([k]) => k === qty)[1]; const cost = it.price * qty * d * feedPriceMult();
    if (money() < cost) { A.toast('学習ポイントが足りません。クイズで稼ぎましょう'); return; }
    spendF(cost, 'えさ代'); f.month.feedLp += cost;
    if (it.kind === 'rough') { f.stock.roughQ = (f.stock.roughQ * f.stock.rough + it.q * qty) / (f.stock.rough + qty); f.stock.rough += qty; } else f.stock.conc += qty;
    A.save(); A.toast(`${it.label}を${qty}買いました`); keep(viewFeed);
  });
}

/* ---------- 手当て ---------- */
let tq = null;
function ailPool(a) {
  const own = C.items.filter(x => x.ail === a.id).map(x => Object.assign({ care: true }, x));
  const qz = D.quiz.items.filter(q => a.cards.includes(q.qa));
  return own.concat(qz);
}
function viewTreat() {
  if (!f.ail) { location.hash = '#farm'; return; }
  const a = C.ailments.find(x => x.id === f.ail.id) || C.ailments[0];
  if (KIDS) return viewTreatKids(a);
  if (!tq || tq.ail !== a.id) tq = { ail: a.id, used: new Set(), cur: null, pick: null };
  if (!tq.cur) {
    const pool = A.shuffle(ailPool(a)).filter(q => !tq.used.has(q.id));
    const q = pool[0] || A.shuffle(ailPool(a))[0];
    tq.used.add(q.id);
    tq.cur = { q, order: A.shuffle(q.c.map((_, i) => i)) }; tq.pick = null;
  }
  const { q, order } = tq.cur; const done = tq.pick !== null; const ok = done && order[tq.pick] === q.a;
  const cost = F.lp.treat * f.ail.need;
  V().innerHTML = back() + `<h2>🩺 手当て：${esc(a.name)}</h2>
  <div class="card"><div class="row" style="flex-wrap:nowrap;align-items:center">${pic('vet', '🧑‍⚕️', 'spr md', '獣医')}${pic(a.img, '🤒', 'spr md', a.name)}</div>
  <p>${esc(a.story)}</p><p class="small muted">${esc(a.learn)}　残り <b>${f.ail.left}問</b> 正解で回復します。診療・薬代 ${lpStr(cost)}（回復時）</p>
  ${hasItem('vet-call') && f.ail.left >= 2 ? `<button class="btn" id="vetc">🩺 獣医の往診券を使う（1問減らす・残り${f.items['vet-call']}枚）</button>` : ''}</div>
  <div class="card"><p class="q">${esc(q.q)}</p>
  ${order.map((oi, k) => `<button class="btn opt ${done && oi === q.a ? 'ok' : ''} ${done && k === tq.pick && oi !== q.a ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${esc(q.c[oi])}</button>`).join('')}
  ${done ? `<div class="say">${ok ? '⭕ 正解' : '❌ 正解は「' + esc(q.c[q.a]) + '」'}</div><p>${esc(q.ex)}</p>${q.qa ? `<a class="small" href="#ask/c/${q.qa}">カードを開く</a>` : ''}${q.review === 'draft' ? ' <span class="badge b-draft">確認中</span>' : ''}` : ''}</div>
  ${done ? `<button class="btn pri block" id="nx">${ok && f.ail.left <= 0 ? '回復！' : ok ? '次の問題' : '別の問題で再挑戦'}</button>` : ''}`;
  V().querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    tq.pick = Number(b.dataset.k); const good = order[tq.pick] === q.a;
    const st = f.ailStat[a.id] || [0, 0]; if (f.ail.tries === 0) { st[0]++; if (good) st[1]++; } f.ailStat[a.id] = st;
    f.ail.tries++;
    if (q.care) { /* care.json の問題 */ } else A.record(q, good);
    if (good) f.ail.left--;
    A.save(); viewTreat();
  });
  const vc = $('vetc'); if (vc) vc.onclick = () => { if (useItem('vet-call')) { f.ail.left--; A.save(); viewTreat(); } };
  const nx = $('nx'); if (nx) nx.onclick = () => {
    if (f.ail.left <= 0) {
      spendF(cost, '診療・薬代'); f.cured++; if (!f.seen.ails.includes(a.id)) f.seen.ails.push(a.id);
      f.ail = null; tq = null; careMark(); f.today.happy = today();
      f.msg.push(`${f.cow.name}は元気になりました。診療・薬代 ${cost}LP。今日もクイズで学習を続けましょう`);
      A.save(); location.hash = '#farm'; return;
    }
    tq.cur = null; viewTreat();
  };
}

/* 子ども用の手当て：問題なし。1回ずつ手当てして回復させる */
function viewTreatKids(a) {
  const cost = F.lp.treat * f.ail.need;
  const acts = ['🌡️ 体温をはかる', '💧 水とえさを見直す', '🛏️ 寝床をきれいにする', '💊 獣医さんの薬をあげる', '🖐️ やさしくマッサージする'];
  V().innerHTML = back() + `<h2>🩺 手当て：${esc(a.name)}</h2>
  <div class="card"><div class="row" style="flex-wrap:nowrap;align-items:center">${f.ail.need >= 3 && asset('kids-hospital') ? pic('kids-hospital', '🏥', 'spr lg', '入院') : pic('vet', '🧑‍⚕️', 'spr md', '獣医') + pic(a.img, '🤒', 'spr md', a.name)}</div>
  <p>${esc(a.story)}</p><p class="small muted">あと <b>${f.ail.left}回</b> の手当てで回復します。診療・薬代 ${lpStr(cost)}（回復したとき）</p></div>
  <button class="btn pri block big-btn" id="kt">${acts[(f.ail.tries || 0) % acts.length]}</button>`;
  $('kt').onclick = () => {
    f.ail.tries++; f.ail.left--;
    if (f.ail.left <= 0) {
      spendF(cost, '診療・薬代'); f.cured++; if (!f.seen.ails.includes(a.id)) f.seen.ails.push(a.id);
      f.ail = null; careMark(); f.today.happy = today();
      f.msg.push(`${f.cow.name}は元気になりました。診療・薬代 ${cost}LP。毎日のお世話をつづけましょう`);
      A.save(); location.hash = '#farm'; return;
    }
    A.save(); viewTreatKids(a);
  };
}

/* ---------- 相談（1日1件） ---------- */
/* ---------- 農家からの相談 ----------
   ・カード型：「きかれた」のカードから。質問は農家の言い方（asks2）で、誤答はカードごとの「よくある勘違い」（wrong）
   ・計算型：交付金・補給金・マルキンなどを、面積や価格を変えて出題（consult_calc.js。経営シミュレーションと同じ単価） */
const CONSULT_LEAD = ['ちょっと教えてほしいんだけど。', '前から気になっていたことがあってね。', '近所でも話が出ていてね。', 'うちのことで相談なんだけど。', '今度のことで、聞いておきたくてね。'];
function consultItem(seed) {
  const r = hash(seed + 'k'); const CC = window.CONSULT_CALC; const WU = window.WEEDS_UI;
  if (WU && WU.get() && r >= 0.8) { const o = WU.consult(seed, hash); if (o) return o; }
  if (WU && WU.get() && r >= 0.68 && r < 0.8) { const o = WU.consultName(seed, hash); if (o) return o; }
  if (CC && r < 0.45) { const o = CC.gen(seed); if (o) return { kind: 'calc', num: (m => m && m.length === 1 ? Number(m[0].replace(/[,円]/g, '')) : null)(String(o.ans).match(/[\d,]+円/g)), q: o.lead + o.q, answer: o.ans, wrong: o.wrong, why: o.why, card: o.card, sim: o.sim, cat: 'seido', label: '交付金・補給金の計算' }; }
  const cards = D.qa.cards.filter(c => c.ask && c.ask.length);
  const c = cards[Math.floor(hash(seed) * cards.length)];
  const qs = [c.q, ...(c.asks2 || [])]; const qt = qs[Math.floor(hash(seed + 'q') * qs.length)];
  let wrong;
  if (c.wrong && c.wrong.length >= 2) { const w = c.wrong.slice(); const i = Math.floor(hash(seed + 'w') * w.length); w.splice(i, 1); wrong = w.slice(0, 2); }
  else {   // 誤答がまだないカード：同じ分野で質問が近いカードの答え
    const bg = t => { const o = new Set(); const u = t.replace(/[、。？?（）・\s]/g, ''); for (let i = 0; i < u.length - 1; i++) o.add(u.slice(i, i + 2)); return o; };
    const qb = bg(c.q + (c.ask || []).join('')); const sim = x => { const b = bg(x.q + (x.ask || []).join('')); let n = 0; b.forEach(k => { if (qb.has(k)) n++; }); return n / Math.sqrt(b.size * qb.size || 1); };
    wrong = D.qa.cards.filter(x => x.cat === c.cat && x.id !== c.id && x.answer !== c.answer).map(x => [sim(x), x]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(p => p[1].answer);
  }
  return { kind: 'card', q: (qt === c.q ? CONSULT_LEAD[Math.floor(hash(seed + 'lead') * CONSULT_LEAD.length)] : '') + qt, answer: c.short || c.answer, full: c.answer, wrong, why: c.detail || [], card: c.id, img: c.img, cat: c.cat, label: A.catLabel(c.cat), cq: c.q, legal: !!(c.legal || c.cat === 'hourei'), caution: c.caution || '' };
}
let cprac = null;   // 練習の相談（ポイントなし・保存しない）
function viewConsult() {
  if (KIDS) { location.hash = '#farm'; return; }
  const t = today();
  if (f.consult.d !== t || f.consult.v !== 2) {
    const was = f.consult.d === t ? f.consult.ok : null;
    f.consult = { v: 2, d: t, seed: t + f.uid, ok: was, order: null }; A.save();
  }
  // 雑草の相談は雑草図鑑のデータを使う。先に読み込んでから出題を決める（読めないときは、ほかの相談だけにする）
  if (window.WEEDS_UI && !WEEDS_UI.get() && !viewConsult.noWeeds) {
    V().innerHTML = back() + '<p class="loading">読み込み中…</p>';
    WEEDS_UI.load().catch(() => { viewConsult.noWeeds = true; }).then(() => { if ((location.hash || '').startsWith('#farm/consult')) viewConsult(); });
    return;
  }
  const prac = cprac && f.consult.ok !== null ? cprac : null;
  const st = prac || f.consult; const it = consultItem(st.seed);
  const research = (to, scope) => { A.save(); A.research({ back: '#farm/consult', label: '📞 農家に回答する（相談に戻る）', scope }); location.hash = to; };
  if (it.kind === 'weed' || it.kind === 'weedname') {
    const nm = it.kind === 'weedname';
    const who = ['farmer-m', 'farmer-f', 'farmer-old'][Math.floor(hash(st.seed) * 3)];
    const done = st.ok !== null && st.ok !== undefined;
    V().innerHTML = back() + `<h2>📞 農家からの相談${prac ? '（練習）' : ''}</h2>
    <div class="card"><div class="row" style="flex-wrap:nowrap;align-items:center">${pic(who, '🧑‍🌾', 'spr md', '農家')}<p class="q" style="margin:0">「${esc(it.q)}」</p></div>
    ${WEEDS_UI.consultPic(it)}
    <p class="small muted">${esc(it.label)}・${prac ? '練習なので、ポイントと信頼度は変わりません' : `信頼度 ${f.trust}`}</p>
    ${done ? `${SH.verdict(st.ok, st.ok ? '' : `正解は「${nm ? WEEDS_UI.nameOf(it) : 'その作物と草に登録のある剤'}」`)}<div class="say">${st.ok ? `${nm ? '「へえ、そういう名前なのか。助かったよ」' : '「なるほど、助かったよ。ラベルもよく読んで使うよ」'}${prac ? '' : `信頼度が上がりました（+${F.lp.consult}LP）`}` : '「うーん、ちょっと調べてまた教えて」'}</div>
      ${nm ? WEEDS_UI.nameResult(it, st.ans || '') : WEEDS_UI.consultResult(it, st.ans || '')}
      <button class="btn pri block" id="more" style="margin-top:6px">📞 もう1件うける（練習・ポイントなし）</button>`
    : `<label class="small" for="cwIn"><b>${nm ? '草の名前を入力' : '使える除草剤の名前（商品名）を入力'}</b>　${nm ? '別名でもかまいません' : '名前の一部でもかまいません'}</label>
      <input id="cwIn" type="text" value="${esc(st.draft || '')}" placeholder="${nm ? '例：〇〇グサ' : '例：〇〇乳剤'}" autocomplete="off" enterkeyhint="done" style="width:100%;font-size:17px;padding:10px;margin:4px 0 8px">
      <button class="btn block" id="cwLook">🔍 調べてから回答する（雑草図鑑へ）</button>
      <button class="btn pri block" id="cwGo" style="margin-top:6px">この名前で答える</button>`}</div>`;
    const inp = $('cwIn');
    if (inp) {
      inp.oninput = () => { st.draft = inp.value; };
      $('cwLook').onclick = () => { nm ? WEEDS_UI.researchId(it.cid) : WEEDS_UI.research(it.cid); research('#learn/weeds', ['#learn/weeds', '#ask', '#lib']); };
      $('cwGo').onclick = () => {
        const t = inp.value.trim(); if (!t) { A.toast(nm ? '草の名前を入力してください' : '農薬の名前を入力してください'); return; }
        const j = nm ? WEEDS_UI.nameJudge(it, t) : WEEDS_UI.consultJudge(it, t);
        if (j.why === 'short') { A.toast(nm ? 'もう少し長く入力してください' : 'もう少し長く、商品名で入力してください'); return; }
        st.ans = t; st.ok = j.ok; st.draft = '';
        if (!prac) { if (j.ok) { earn(F.lp.consult, '相談'); levBoost(F.lp.consult); f.trust++; } missionCheck(); A.save(); }
        viewConsult();
      };
    }
    const ca = $('cwAll'); if (ca) ca.onclick = () => { WEEDS_UI.research(it.cid, it.wid); location.hash = '#learn/weeds'; };
    const mo2 = $('more'); if (mo2) mo2.onclick = () => { cprac = { seed: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6), ok: null, order: null }; window.scrollTo(0, 0); viewConsult(); };
    return;
  }
  if (!st.order || !st.order.includes(it.answer)) { st.order = A.shuffle([it.answer, ...it.wrong]); st.pick = null; if (!prac) A.save(); }
  const who = ['farmer-m', 'farmer-f', 'farmer-old'][Math.floor(hash(st.seed) * 3)];
  const done = st.ok !== null && st.ok !== undefined;
  const numQ = it.kind === 'calc' && it.num !== null && it.num !== undefined && !(done && st.pick !== null && st.pick !== undefined);
  const simBtn = done && it.sim && window.APP_SIM ? '<button class="btn block" id="toSim">📊 経営シミュレーションで確かめる</button>' : '';
  V().innerHTML = back() + `<h2>📞 農家からの相談${prac ? '（練習）' : ''}</h2>
  <div class="card"><div class="row" style="flex-wrap:nowrap;align-items:center">${pic(who, '🧑‍🌾', 'spr md', '農家')}<p class="q" style="margin:0">「${esc(it.q)}」</p></div>
  <p class="small muted">${esc(it.label)}・どう答える？${prac ? '（練習なので、ポイントと信頼度は変わりません）' : `（信頼度 ${f.trust}）`}</p>
  ${numQ ? (done ? `<p><b>あなたの答え：</b>${st.ans != null && st.ans !== '' ? Number(st.ans).toLocaleString('ja-JP') + '円' : '—'}<br><b>正解：</b>${esc(it.answer)}</p>`
    : `<label class="small" for="cnIn"><b>金額を入力（円）</b>　「120万」のように万でも入力できます</label>
      <input id="cnIn" type="text" inputmode="decimal" value="${esc(st.draft || '')}" placeholder="例：1200000 または 120万" autocomplete="off" enterkeyhint="done" style="width:100%;font-size:17px;padding:10px;margin:4px 0 8px">
      <button class="btn block" id="cLook">🔍 調べてから回答する（交付金へ）</button>
      <button class="btn pri block" id="cnGo" style="margin-top:6px">この金額で答える</button>`)
  : st.order.map((o, i) => `<button class="btn opt ${done && o === it.answer ? 'ok' : ''} ${done && st.pick === i && o !== it.answer ? 'ng' : ''}" data-i="${i}" ${done ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
  ${done ? `<div class="say">${st.ok ? `⭕ 「なるほど、助かったよ」${prac ? '' : `信頼度が上がりました（+${F.lp.consult}LP）`}` : '△ 「うーん、ちょっと調べてまた教えて」'}</div>
    ${it.img && asset(it.img) ? `<div style="text-align:center;margin-top:6px">${pic(it.img, '', 'spr lg', '')}</div>` : ''}
    ${it.full && it.full !== it.answer ? `<p class="small" style="margin:8px 0 0"><b>答え：</b>${esc(it.full)}</p>` : ''}
    ${it.legal && A.legalBox ? A.legalBox() : ''}${it.caution ? `<div class="notice small">⚠ ${esc(it.caution)}</div>` : ''}
    ${it.why.length ? `<div class="card small" style="margin-top:8px"><b>${it.kind === 'calc' ? '計算の根拠' : '詳しく'}</b><ul style="margin:4px 0;padding-left:1.2em">${it.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>${it.sim ? '<p class="muted" style="margin:0">単価は経営シミュレーションと同じ（令和8年度の公表値、令和9年度は案）。</p>' : ''}</div>` : ''}
    ${simBtn}<a class="btn block" href="#ask/c/${it.card}">${it.kind === 'calc' ? '関連するカードを見る' : 'カードで確認する'}</a>
    <button class="btn pri block" id="more" style="margin-top:6px">📞 もう1件うける（練習・ポイントなし）</button>` : ''}</div>`;
  V().querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
    const i = Number(b.dataset.i); const ok = st.order[i] === it.answer;
    st.pick = i; st.ok = ok;
    if (!prac) {
      if (ok) { earn(F.lp.consult, '相談'); levBoost(F.lp.consult); f.trust++; }
      else if (!S().take.some(x => x.id === it.card)) S().take.push({ id: it.card, q: it.cq || D.qa.cards.find(x => x.id === it.card).q, d: today(), memo: it.kind === 'calc' ? `相談（計算）で答えられなかった：${it.q.slice(0, 40)}` : '相談で答えられなかった', done: false });
      missionCheck(); A.save();
    }
    viewConsult();
  });
  const cl = $('cLook'); if (cl) cl.onclick = () => research('#sub', ['#sub', '#ask', '#lib']);
  const cn = $('cnIn');
  if (cn) {
    cn.oninput = () => { st.draft = cn.value; };
    $('cnGo').onclick = () => {
      const raw = cn.value.replace(/[,，\s　円¥￥]/g, '').replace(/[０-９．]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
      const m = raw.match(/^(\d+(?:\.\d+)?)(万)?$/);
      if (!m) { A.toast('金額を数字で入力してください（例：1200000、120万）'); return; }
      const v = Math.round(Number(m[1]) * (m[2] ? 10000 : 1)); const ok = v === it.num;
      st.ans = v; st.ok = ok; st.draft = ''; st.pick = null;
      if (!prac) {
        if (ok) { earn(F.lp.consult, '相談'); levBoost(F.lp.consult); f.trust++; }
        else if (!S().take.some(x => x.id === it.card)) S().take.push({ id: it.card, q: D.qa.cards.find(x => x.id === it.card).q, d: today(), memo: `相談（計算）で答えられなかった：${it.q.slice(0, 40)}`, done: false });
        missionCheck(); A.save();
      }
      viewConsult();
    };
  }
  const mo = $('more'); if (mo) mo.onclick = () => { cprac = { seed: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6), ok: null, order: null }; window.scrollTo(0, 0); viewConsult(); };
  const ts = $('toSim'); if (ts) ts.onclick = () => window.APP_SIM(it.sim, it.q);
}

/* ---------- 牛台帳・個体 ---------- */
function cowRow(c) {
  const st = stageOf(c);
  return `<a class="card tap herd-row" href="#farm/cow/${c.id}" style="display:flex;gap:10px;align-items:center;text-decoration:none;color:inherit">${cowPic(c, 'ok', 'himg')}
  <div style="flex:1"><b>${esc(c.name)}</b>${c.main ? ' <span class="badge b-ok">主役</span>' : ''} <span class="small muted">${esc(F.breeds[c.breed].label)}・${c.sex === 'F' ? '雌' : '雄'}・${STN[st]}</span>
  <div class="small">${c.parity ? `${c.parity}産・` : ''}${esc(F.feed.phase[phase(c)].label)}${lactating(c) ? `・${r1(c.milkToday || 0)}kg` : ''}${c.preg ? `・妊娠${Math.min(c.preg, F.time.gestation) * F.time.farmDays}日${c.bred && c.bred.checked === false ? '（鑑定前）' : `（分娩まであと約${Math.max(1, F.time.gestation - c.preg) * F.time.farmDays}日＝お世話${Math.max(1, F.time.gestation - c.preg)}回）`}` : ''}・BCS ${c.bcs.toFixed(2)}${c.F ? `・近交 ${(c.F * 100).toFixed(1)}%` : ''}${c.prize ? `・🏆${esc(c.prize)}` : ''}</div></div></a>`;
}
let herdBuyBr = 'hol';   // 初妊牛の導入で選んでいる品種
function viewHerd() {
  const HB = F.heiferBuy; const room = all().length < cap();
  const hbs = KIDS ? HB.breeds.slice(0, 1) : HB.breeds; const hbOk = hbs.filter(x => farmLv() >= x.lv); const hbLock = hbs.filter(x => farmLv() < x.lv);
  const hbP = id => (hbs.find(x => x.id === id) || {}).price || HB.price; if (!hbOk.some(x => x.id === herdBuyBr)) herdBuyBr = 'hol'; const price = hbP(herdBuyBr);
  V().innerHTML = back() + `<h2>📒 牛台帳（${all().length}/${cap()}頭）</h2>${all().map(cowRow).join('')}
  ${fatOn() && fatAllCattle().length ? `<h3>肥育牛（${fatAllCattle().length}頭）</h3><div class="card small" id="herdfat">${fatAllCattle().map(c => { const sr = sireById(c.sire); return `<a href="#farm/fcow/${c.id}" style="display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding:6px 0;text-decoration:none;color:inherit">${pic('fat-' + fatStage(c).id, '🐂', 'tiny', '肥育牛')}<span style="flex:1"><b>${esc(c.name)}</b>　${c.sex === 'M' ? '去勢' : 'めす'}・${Math.floor(fatMonth(c))}か月齢・${esc(fatStage(c).label)}${c.mode === 'group' ? '・群' : ''}<br><span class="muted">父 ${esc(sr ? sr.name : '黒毛和種')}</span></span><span class="muted">›</span></a>`; }).join('')}<div class="muted" style="padding-top:4px">世話と出荷は「🐂 肥育牛舎」で行います。</div></div>` : ''}
  <div class="card"><b>🐄 初妊牛を導入する</b><p class="small">${esc(HB.note)}</p>
    ${hbs.length > 1 ? `<label class="small" for="hbr"><b>品種</b></label><select id="hbr" style="width:100%;margin:4px 0 8px">${hbOk.map(x => `<option value="${x.id}" ${x.id === herdBuyBr ? 'selected' : ''}>${esc(F.breeds[x.id].label)}（${hbP(x.id)}LP）</option>`).join('')}</select>${hbLock.length ? `<p class="small muted" style="margin:0 0 8px">牧場Lvが上がると選べる品種：${hbLock.map(x => `${esc(F.breeds[x.id].label)}（Lv${x.lv}）`).join('、')}</p>` : ''}` : ''}
    <button class="btn ${room && money() >= price ? 'pri' : ''} block" id="hbuy" ${room && money() >= price ? '' : 'disabled'}>${price}LPで導入する</button>
    ${room ? (money() >= price ? '' : '<p class="small muted">学習ポイントが足りません。</p>') : '<p class="small muted">牛舎がいっぱいです（設備で牛舎を広げると導入できます）。</p>'}</div>
  ${f.hall.length ? `<h3>殿堂入り</h3><div class="card small">${f.hall.map(h => `${pic('hall-of-fame', '💐', 'tiny')} ${esc(h.name)}（${h.parity}産${h.prize ? '・' + esc(h.prize) : ''}）`).join('<br>')}</div>` : ''}
  ${f.past.length ? `<h3>畜魂碑</h3><div class="card small">${f.past.map(p => `${esc(p.name)}（${esc(p.stage)}・${p.born}〜${p.died}）`).join('<br>')}</div>` : ''}`;
  const hbr = $('hbr'); if (hbr) hbr.onchange = () => { herdBuyBr = hbr.value; keep(viewHerd); };
  const hb = $('hbuy'); if (hb) hb.onclick = async () => {
    const br = herdBuyBr;
    if (!await askOk(`${br === 'hol' ? '' : F.breeds[br].label + 'の'}初妊牛を${price}LPで導入しますか？`)) return;
    const c = heiferPreg(null, 6 + Math.floor(rnd() * 15), br); spend(price, '牛の導入'); f.herd.push(c); f.names[c.id] = c.name;
    if (!f.seen.breeds.includes(br)) f.seen.breeds.push(br);
    A.save(); A.toast(`${c.name}を導入しました`); viewHerd();
  };
}
/* 肥育牛の牛カード（#farm/fcow/<id>）：乳牛の牛カードと同じ並び（絵と基本 → 遺伝的な特徴 → 血統 → ボタン） */
function fatPenOf(c) { return fatPens().find(p => p.cattle.includes(c)); }
function viewFatDetail(id) {
  const c = fatOn() ? fatAllCattle().find(x => x.id === id) : null;
  if (!c) { location.hash = fatOn() && fatHas() ? '#farm/fat' : '#farm/herd'; return; }
  const st = fatStage(c); const s = sireById(c.sire); const pen = fatPenOf(c); const m = fatMonth(c);
  const nm = x => esc(f.names[x] || (sireById(x) || {}).name || '不明');
  const g = c.cc || (s && s.c) || {};
  const tr = F.carcass.map(([k, l]) => { const v = g[k] || 0; return `<div class="meter"><span>${esc(l)}</span><div class="bar"><i style="width:${clamp(50 + v * 15, 2, 100)}%"></i></div><span class="small">${v > 0 ? '+' : ''}${v}</span></div>`; }).join('');
  const trF = c.buy == null && !c.gift ? (v => `<div class="meter"><span>体格（母ゆずり）</span><div class="bar"><i style="width:${clamp(50 + v * 15, 2, 100)}%"></i></div><span class="small">${v > 0 ? '+' : ''}${v}</span></div>`)(r1(c.frame || 0)) : '';
  const anc = Object.entries(c.anc || {}).sort((a, b) => a[1] - b[1]);
  const sg = s && s.g ? `<table class="small" style="width:100%;border-collapse:collapse;margin-top:4px"><tr class="muted"><td>形質</td><td style="text-align:right">育種価</td><td style="text-align:right">順位</td></tr>${F.carcass.map(([k, l]) => `<tr style="border-top:1px solid var(--line)"><td>${esc(l)}</td><td style="text-align:right">${s.g[k] > 0 ? '+' : ''}${Math.round(s.g[k] * 100) / 100}</td><td style="text-align:right">${s.r && s.r[k] ? `${s.r[k]}位/${(F.gebvPop || {}).n || 53}頭` : ''}</td></tr>`).join('')}</table>` : '';
  V().innerHTML = back('#farm/herd', '牛台帳へ') + `<h2>${esc(c.name)}</h2>
  <div class="card"><div class="cow">${pic('fat-' + st.id, '🐂', 'cowimg', st.label)}<div class="small">耳標 ${esc(c.id)}<br>${esc(F.breeds.f1.label)}・${fatSexLabel(c)}・${esc(st.label)}<br>
  ${Math.floor(m)}か月齢・体重 ${fatWLabel(c)}<br>${c.buy != null ? '買った素牛' : c.gift ? 'いただいた牛' : '自分の牧場で生まれた牛'}・${pen ? `群管理（${pen.no}番の房）` : '個別管理'}<br>
  ビタミンA ${c.va ? { none: '調整しない', mid: '中期だけ控える', ship: '出荷まで控える' }[c.va] : '未決定'}<br>病歴 ${c.sick.length ? c.sick.map(x => esc(fatSickName(x.id))).join('・') : 'なし'}</div></div></div>
  <h3>遺伝的な特徴</h3><div class="card">${tr}${trF}<p class="muted small">この牛の枝肉形質の見込み（ゲーム上の値・平均0）。父の能力に、1頭ごとのばらつきが加わっています。${esc((F.beefCfg || {}).sfNote || '')}${c.buy == null && !c.gift ? '体格は母ゆずりで、枝肉重量に効きます。' : ''}</p></div>
  ${sg ? `<h3>父（種雄牛）の評価</h3><div class="card"><b>${esc(s.name)}</b>${s.type ? `（${esc(s.type)}）` : ''}${sg}<p class="muted small">${esc(FAT_SRC_SIRE)}</p></div>` : ''}
  <h3>血統（3代）</h3><div class="card small">父：${s ? esc(s.name) : '黒毛和種'}（黒毛和種）<br>${c.dam ? `母：${nm(c.dam)}（ホルスタイン種）<br>${anc.filter(([a, gn]) => gn >= 2 && a !== c.sire).map(([a, gn]) => `${gn === 2 ? '祖' : '曽祖'}：${nm(a)}`).join('<br>')}` : c.buy != null || c.gift ? '母：ホルスタイン種（よその牧場で生まれたので、記録はありません）' : '母：ホルスタイン種（記録なし）'}</div>
  <div class="row"><button class="btn" id="rn">名前を変える</button><a class="btn pri" href="#farm/fat">肥育牛舎へ（世話・出荷）</a></div>`;
  $('rn').onclick = async () => { const n = await askText('名前', c.name); if (n && n.trim() && nameOk(n)) { c.name = n.trim().slice(0, 12); A.save(); viewFatDetail(c.id); } };
}
function fatBarnInfo(kind) {   // 全体図で肥育牛舎を押したとき：中の牛を並べて、牛カードへ
  const old = document.querySelector('.askov.facov'); if (old) old.remove();
  const L = kind === 'l' ? fatPens().flatMap(p => p.cattle) : fatList(); const label = kind === 'l' ? '肥育牛舎（大）' : '肥育牛舎';
  const ov = document.createElement('div'); ov.className = 'askov facov';
  ov.innerHTML = `<div class="askbox" role="dialog" aria-modal="true" aria-label="${label}"><b>🐂 ${label}（${L.length}頭）</b>
    <div style="max-height:50vh;overflow:auto;margin:8px 0">${L.map(c => `<a href="#farm/fcow/${c.id}" data-a="c" style="display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding:6px 0;text-decoration:none;color:inherit">${pic('fat-' + fatStage(c).id, '🐂', 'tiny', '肥育牛')}<span style="flex:1" class="small"><b>${esc(c.name)}</b>　${fatSexLabel(c)}・${Math.floor(fatMonth(c))}か月齢・${esc(fatStage(c).label)}</span><span class="muted">›</span></a>`).join('') || '<p class="small muted">今は牛がいません。</p>'}</div>
    <div class="row"><a class="btn" href="#farm/fat" data-a="s">肥育牛舎の画面へ</a><button class="btn pri" data-a="x">とじる</button></div></div>`;
  document.body.appendChild(ov); const done = () => ov.remove();
  ov.onclick = e => { if (e.target === ov) done(); }; ov.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', done));
  ov.querySelector('[data-a="x"]').focus();
}
function viewCowDetail(id) {
  const c = all().find(x => x.id === id) || f.cow;
  const nm = x => esc(f.names[x] || (sireById(x) || {}).name || '不明');
  const tr = F.traits.map(([k, l]) => { const v = c.t[k] || 0; return `<div class="meter"><span>${esc(l)}</span><div class="bar"><i style="width:${clamp(50 + v * 15, 2, 100)}%"></i></div><span class="small">${v > 0 ? '+' : ''}${v}</span></div>`; }).join('');
  const anc = Object.entries(c.anc || {}).sort((a, b) => a[1] - b[1]);
  V().innerHTML = back('#farm/herd', '牛台帳へ') + `<h2>${esc(c.name)}</h2>
  <div class="card"><div class="cow">${cowPic(c, 'ok')}<div class="small">耳標 ${esc(c.id)}<br>${esc(F.breeds[c.breed].label)}・${c.sex === 'F' ? '雌' : '雄'}・${STN[stageOf(c)]}<br>
  ${c.parity}産・${esc(F.feed.phase[phase(c)].label)}<br>BCS ${c.bcs.toFixed(2)}・毛づや ${Math.round(c.coat)}・蹄 ${Math.round(c.hoof)}<br>乳質 ${F.sccLabel[c.scc]}${c.F ? `<br>近交係数 ${(c.F * 100).toFixed(1)}%` : ''}${c.prize ? `<br>🏆 ${esc(c.prize)}` : ''}</div></div></div>
  <h3>遺伝的な特徴</h3><div class="card">${tr}<p class="muted small">ゲーム上の育種価（平均0）。共進会の審査は体貌と骨格・肢蹄・乳用強健性・乳器で決まります。</p></div>
  <h3>血統（3代）</h3><div class="card small">${c.sire ? `父：${nm(c.sire)}<br>` : ''}${c.dam ? `母：${nm(c.dam)}<br>` : ''}${c.rcp ? `産んだ牛（受卵牛）：${esc(c.rcp)}・受精卵移植のため血のつながりはありません<br>` : ''}${anc.filter(([, g]) => g >= 2).map(([a, g]) => `${g === 2 ? '祖' : '曽祖'}：${nm(a)}`).join('<br>') || (c.sire ? '' : '記録なし')}</div>
  <div class="row"><button class="btn" id="rn">名前を変える</button>${!c.main && c.sex === 'F' && c.breed !== 'f1' ? '<button class="btn" id="mk">主役にする</button>' : ''}${!c.main ? '<button class="btn" id="sl">出荷する</button>' : ''}</div>`;
  $('rn').onclick = async () => { const n = await askText('名前', c.name); if (n && n.trim() && nameOk(n)) { c.name = n.trim().slice(0, 12); f.names[c.id] = c.name; A.save(); viewCowDetail(c.id); } };
  const mk = $('mk'); if (mk) mk.onclick = async () => { if (!await askOk(`${c.name}を主役にします。今の主役は群に入ります。`)) return; swapMain(c); A.save(); location.hash = '#farm'; };
  const sl = $('sl'); if (sl) sl.onclick = async () => {
    const price = c.breed === 'f1' ? f1Price(c) : c.parity ? F.sell.cow : stageOf(c) >= 1 ? F.sell.heifer : calfP();
    if (!await askOk(`${c.name}を${price}LPで出荷しますか？`)) return;
    earnF(price, '牛の販売'); f.herd = f.herd.filter(x => x !== c); A.save(); location.hash = '#farm/herd';
  };
}
function swapMain(c) {
  const old = f.cow; old.main = false; c.main = true;
  c.gp = Math.max(c.gp, Math.round(old.gp * 0.5));
  f.herd = f.herd.filter(x => x !== c); if (!f.needSucc) f.herd.push(old);
  f.cow = c; f.needSucc = false;
}
function viewSucc() {
  const cand = f.herd.filter(c => c.sex === 'F' && c.breed !== 'f1');
  V().innerHTML = `<h2>後継牛を選ぶ</h2><p class="small">${esc(f.cow.name)}は殿堂入りしました。次の主役を選んでください。</p>${cand.map(c => `<button class="card tap btn block" data-c="${c.id}" style="text-align:left">${cowPic(c, 'ok', 'himg')} ${esc(c.name)}（${STN[herdStage(c)]}）</button>`).join('') || '<p>群に雌牛がいません。新しい子牛を導入します。</p><button class="btn pri block" id="nc">子牛を導入する</button>'}`;
  V().querySelectorAll('[data-c]').forEach(b => b.onclick = () => { swapMain(f.herd.find(x => x.id === b.dataset.c)); A.save(); location.hash = '#farm'; });
  const nc = $('nc'); if (nc) nc.onclick = () => { f.cow = newCow({ main: true, name: 'はな' }); f.needSucc = false; A.save(); location.hash = '#farm'; };
}

/* ---------- 種雄牛・交配 ---------- */
function prospectF(dam, s) {
  const As = Object.assign({ [s.id]: 0 }, s.anc || {}); const Ad = Object.assign({ [dam.id]: 0 }, dam.anc || {});
  let Fi = 0; Object.keys(As).forEach(a => { if (a in Ad) Fi += Math.pow(0.5, As[a] + Ad[a] + 1); }); return Fi;
}
/* 子ども用：お父さん牛は「乳牛の子」か「肉用牛の子」かの2つからえらぶ */
function kidsSires() {
  const lv = farmLv(); const ok = F.sires.filter(s => s.lv <= lv && !s.retired);
  const cur = sireById(f.sire);
  return { hol: cur && cur.breed === 'hol' ? cur : ok.filter(s => s.breed === 'hol').slice(-1)[0] || F.sires[0], wag: ok.filter(s => s.beef).slice(-1)[0] || F.sires.find(s => s.beef) };
}
function kidsBreed(kind) {
  const s = kidsSires()[kind]; spendF(s.price, '繁殖'); breed(f.cow, s, false, true); f.names[s.id] = s.name; f.pendingBreed = null;
  f.msg.push(`💕 ${f.cow.name}のお父さん牛は「${s.name}」にきまりました（${s.price}LP）。しばらくすると、おなかに赤ちゃんができたかどうかが分かります`);
  A.save();
}
function viewBreedKids() {
  if (!(f.pendingBreed === today() && canBreed(f.cow))) { location.hash = '#farm'; return; }
  const ks = kidsSires();
  const card = (kind, emoji, img, ttl, txt) => `<div class="card"><div class="row" style="flex-wrap:nowrap;align-items:center">${pic(img, emoji, 'spr md', ttl)}<div style="flex:1"><b>${ttl}</b><div class="small">${txt}</div><div class="small muted">${esc(ks[kind].name)}・${ks[kind].price}LP</div></div></div><button class="btn pri block" data-k="${kind}">このお父さん牛にする（${ks[kind].price}LP）</button></div>`;
  V().innerHTML = back() + `<h2>💕 お父さん牛をえらぶ</h2><p class="small">${esc(f.cow.name)}が、お母さんになる準備ができました。どんな子牛がほしいか、えらびましょう。</p>
  ${card('hol', '🐄', 'sire-milk', 'ホルスタイン（乳牛）の子', '白と黒の乳牛の子が生まれます。メスなら牧場で育てて、大きくなったらミルクを出してくれます。')}
  ${ks.wag ? card('wag', '🐂', 'sire-wagyu', '和牛（肉用牛）の子', 'お父さんが和牛の子が生まれます。お肉になる牛として育ててもらうために、大きくなったら出荷（売ること）して、ポイントになります。') : ''}
  <p class="muted small">えらばないで次の日になると、ホルスタインのお父さん牛に自動できまります。</p>`;
  V().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kidsBreed(b.dataset.k); location.hash = '#farm'; });
}
function viewBreed(mode) {
  if (KIDS) return viewBreedKids();
  const main = mode === 'main' && f.pendingBreed === today() && canBreed(f.cow);
  const lv = farmLv();
  const list = F.sires.filter(s => s.lv <= lv && !s.retired).concat(f.sires);
  const locked = F.sires.filter(s => s.lv > lv && !s.retired);
  const dam = f.cow; const etk = etOK(); const curS = !main && sireById(f.sire);
  const noET = '<b>受精卵移植には、受精卵移植まで行える免許がいります。</b>「学ぶ」の人工授精師道場で、2つの修業試験に合格すると使えます。';
  if (main && !etk && !list.some(s => !s.beef && !needET(dam, s))) list.unshift(sameSire(dam));   // 同じ品種の種雄牛が必ず1頭は選べるように
  // 受精卵移植がまだ使えないとき：主役の交配では品種のちがう乳用種、群の設定では同じ品種の牛がいない乳用種を選べない
  const lockOf = s => !etk && !s.beef && (main ? needET(dam, s) : brGrp(s.breed) !== 'hol' && !all().some(c => brGrp(c.breed) === brGrp(s.breed)));
  V().innerHTML = back() + `<h2>🧬 ${main ? `${esc(dam.name)}の交配` : '種雄牛と血統'}</h2>
  ${main ? '<p class="small">発情を見つけました。授精する種雄牛を選んでください。</p>' : `<p class="small">群の牛は、授精師がここで選んだ種雄牛で授精します（主役の牛は見回りで発情を見つけたときに選びます）。</p>`}
  <p class="small">🧫 <b>母牛と品種がちがう乳用種</b>（ホルスタインにジャージーなど）は、精液を付けると雑種になります。そのため、その品種の<b>受精卵を移植</b>して、純粋な子牛を産ませます。</p>
  ${etk ? '' : `<div class="notice small" id="etLock">🔒 ${noET}<br><a class="btn" href="#learn/a" style="margin-top:6px">🎓 人工授精師道場へ</a>${curS && !curS.beef && brGrp(curS.breed) !== 'hol' ? `<br>群の設定は${esc(curS.name)}（${esc(F.breeds[curS.breed].label)}）です。ほかの品種の牛には、その牛と同じ品種の種雄牛で授精します。` : ''}</div>`}
  <label class="btn"><input type="checkbox" id="sx" ${f.sexed ? 'checked' : ''}> 性選別精液を使う（+${F.semen.sexed}LP）</label>
  <p class="muted small">${esc(F.semen.sexedNote)}。${esc(F.inbreeding.note)}</p>
  ${list.map(s => {
    const Fi = prospectF(dam, s); const et = needET(dam, s), lock = lockOf(s);
    const sel = !main && f.sire === s.id;
    return `<div class="card ${sel ? 'sel' : ''}"><div class="row" style="flex-wrap:nowrap;align-items:center">${pic({ hol: 'sire-' + (s.type.includes('体型') ? 'type' : s.type.includes('長命') ? 'long' : 'milk'), wag: 'sire-wagyu', jer: 'sire-jersey' }[s.breed] || 'sire-milk', '🐂', 'spr md', s.name)}
    <div style="flex:1"><b>${esc(s.name)}</b><div class="small muted">${esc(F.breeds[s.breed].label)}・${esc(s.type)}${s.from ? `・${esc(s.from)}` : ''}・${s.price}LP</div>
    ${s.beef ? `<div class="small">子は交雑種（F1）。肉用子牛として出荷します${s.c ? `（出荷の目安 ${f1Price({ cc: s.c })}LP）` : ''}${fatHas() ? '。肥育牛舎があれば、出荷せずに肥育できます' : ''}。</div>${s.real ? `<div class="small" data-gebv="${s.id}">育種価：${esc(sireGText(s))}</div><div class="small muted">家畜改良事業団の評価で供用中53頭のうち総合${s.rank}位</div>` : ''}${s.ped ? `<div class="small">血統：${pedText(s)}</div><div class="small">${F.carcass.map(([k, l]) => `${l}${s.c[k] > 0 ? '+' : ''}${s.c[k]}`).join('・')}</div><div class="small" style="color:${s.bw >= 1 ? 'var(--red)' : 'var(--sub)'}">生時体重 ${s.bw > 0 ? '+' : ''}${s.bw}（${s.bw >= 1 ? '大きめ。初産の牛は難産に注意' : s.bw <= -0.5 ? '小さめ。初産の牛に向く' : '標準'}）</div>` : ''}` : `<div class="small">${F.traits.map(([k, l]) => `${l}${(s.t[k] || 0) > 0 ? '+' : ''}${s.t[k] || 0}`).join('・')}</div>`}
    ${lock ? `<div class="small" data-etlock="${s.id}">🔒 ${main ? `${esc(dam.name)}（${esc(F.breeds[dam.breed].label)}）とは品種がちがうので` : `群に${esc(F.breeds[s.breed].label)}の牛がいないので`}、受精卵移植になります。まだ使えません</div>`
      : et && !etk ? `<div class="small muted">${esc(dam.name)}（${esc(F.breeds[dam.breed].label)}）とは品種がちがうので、この牛には使えません</div>`
      : et ? `<div class="small" data-et="${s.id}">🧫 ${esc(dam.name)}（${esc(F.breeds[dam.breed].label)}）には、${esc(F.breeds[s.breed].label)}の受精卵を移植します${main ? `（+${F.semen.et}LP）` : ''}。子牛は純粋な${esc(F.breeds[s.breed].label)}で、${esc(dam.name)}の血は入りません</div>`
      : `<div class="small" style="color:${Fi > F.inbreeding.warn ? 'var(--red)' : 'var(--sub)'}">${esc(dam.name)}との子の近交係数 ${(Fi * 100).toFixed(1)}%${Fi > F.inbreeding.warn ? '（高い）' : ''}</div>`}</div></div>
    ${lock ? '<a class="btn block" href="#learn/a">🎓 道場で学んで使えるようにする</a></div>' : `<button class="btn ${main ? 'pri' : ''} block" data-s="${s.id}">${main ? (et ? `この受精卵を移植する（${s.price + F.semen.et}LP）` : 'この種雄牛で授精する') : sel ? '選択中' : '群の授精に使う'}</button></div>`}`;
  }).join('')}
  ${list.some(s => s.real) ? `<p class="muted small" id="gebvsrc">肉用種雄牛の${esc(FAT_SRC_SIRE)}母はホルスタインなので、子には父の育種価の半分が伝わります（子の期待育種価＝両親の平均）。</p>` : ''}
  ${list.some(s => s.ped || s.real) ? `<details class="card small"><summary><b>黒毛和種の系統と枝肉形質の見方</b></summary>${Object.values(F.beefLines).map(l => `<p><b>${l.label}</b>（${l.from}）：${l.note}</p>`).join('')}<p>枝肉形質は平均を0とした目安です。F1の出荷価格には、枝肉重量と脂肪交雑が大きく効きます。${esc(F.beefCfg.sfNote)}</p><p class="muted">${esc(F.beefCfg.note)}</p></details>` : ''}
  ${locked.length ? `<p class="muted small">牧場Lvが上がると選べる種雄牛：${locked.map(s => `${esc(s.name)}（Lv${s.lv}）`).join('、')}</p>` : ''}
  <p class="muted small">交流（QR）で読み込んだ牛の血統は「◯◯牧場の息牛」として候補に加わります。外部の血統は近交を下げ、交流した牧場が多いほど優れた子が生まれやすくなります。</p>`;
  $('sx').onchange = e => { f.sexed = e.target.checked; A.save(); };
  V().querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
    const s = sireById(b.dataset.s); if (lockOf(s)) return;
    if (main) {
      const freeSexed = !s.beef && useItem('sexed-free');
      const sexed = (f.sexed || freeSexed) && !s.beef;
      const et = needET(dam, s);
      spendF(s.price + (sexed && !freeSexed ? F.semen.sexed : 0) + (et ? F.semen.et : 0), '繁殖');
      const prog = useItem('ai-program');
      breed(dam, s, sexed); if (prog && dam.bred && !dam.bred.ok && rnd() < 0.2 / (1 - F.time.conception)) dam.bred.ok = true;
      if (freeSexed) f.msg.push('記念品の性選別精液を使いました'); if (prog) f.msg.push('定時授精プログラムで受胎率を上げました'); f.pendingBreed = null; f.names[s.id] = s.name;
      f.msg.push(`${dam.name}に${et ? `${F.breeds[s.breed].label}の受精卵（父 ${s.name}）を移植` : `${s.name}で授精`}しました。約${F.time.pregCheck * F.time.farmDays}日後に妊娠鑑定です（お世話${F.time.pregCheck}回後）`);
      A.save(); location.hash = '#farm';
    } else { f.sire = s.id; f.names[s.id] = s.name; A.save(); keep(() => viewBreed(mode)); }
  });
}

/* ---------- 設備 ---------- */
const foldH3 = (key, count) => SH.fold(V(), 'farm.fold.' + key, { count });
const unfold = el => SH.unfold(el);
function viewShop() {
  waitSync();
  const lv = farmLv();
  const iss = scaleIssues();
  const short = s => s.label.replace(/（.*$/, '');
  const fitBadge = st => st === 'ok' ? 'b-ok' : st === 'small' ? 'b-prop' : 'b-draft';
  /* 系統の見出し：段階の並び（持っている物に ✅、今使っている物を太字）と、今の規模の目安 */
  const lineHead = line => { const L = TI().lines[line] || { label: line, emoji: '' }; const its = lineItems(line); const best = lineBest(line); const by = its[0].by;
    const okIds = its.filter(x => fitOf(x) === 'ok').map(short);
    return `<div class="small" style="margin:10px 0 4px;padding:6px 10px;border-left:4px solid var(--green);background:var(--green2);border-radius:6px"><b>${L.emoji} ${esc(L.label)}の段階</b>：${its.map(x => { const t = esc(short(x)) + (f.fac[x.id] || (f.mt[x.id] && f.mt[x.id].down) ? ' ✅' : ''); return best === x ? `<b>${t}</b>` : t; }).join(' → ')}
      <br><span class="muted">${KIDS ? 'いまの牧場' : '今の規模'}（${esc(measureLabel(by))}）${okIds.length ? `${KIDS ? 'にちょうどよいのは' : 'に合うのは'}：${okIds.map(esc).join('・')}` : ''}</span></div>`; };
  V().innerHTML = back() + `<h2>🏗️ 設備・機械</h2>
  ${KIDS ? '' : '<!--'}<div class="card small"><b>規模と設備</b>：頭数が増えると、それに見合う設備が必要になります（堆肥の保管・搾乳・給餌・暑熱）。${iss.length ? `<br><span style="color:var(--red)">今足りないもの：${iss.map(r => esc(r.label)).join('、')}</span>` : '<br>今の規模に必要な設備はそろっています。'}<br><span class="muted">頭数の目安：10頭で堆肥舎（家畜排せつ物法）、搾乳牛3頭でバケットミルカ・6頭でパイプラインミルカ・11頭でパーラー、10頭で小型のミキサー・13頭でけん引式・21頭で自走式、8頭で送風機、20頭で堆肥化施設</span></div>${KIDS ? '' : '-->'}<div class="card small"><b>🚜 ${KIDS ? '機械は大きさをえらぶ' : '機械は規模に合わせて選ぶ'}</b>：${KIDS ? '牧場が小さいうちは小さい機械で十分です。小さすぎると しごとに時間がかかり、大きすぎると 毎月おかねがかかります。中古は安いけれど、こわれやすいです。' : '小さすぎる機械は作業に時間がかかり（圃場作業の出来・搾乳・給餌の効果が下がる）、大きすぎる機械は毎月の維持費がかさみます。トラクタ・ロールベーラ・ミキサーは中古（約6割の価格）も選べますが、故障しやすくなります。'}</div>
  <p class="small">💰 ${moneyStr()}${f.debt ? `（つけ ${lpStr(f.debt)}。返済が先です）` : ''}・牧場Lv${lv}</p>${(f.pp || 0) > 0 && !KIDS ? '<p class="small muted" style="display:flex;gap:8px;align-items:center">' + pic('item-pp', '🎁', 'spr md', 'プレゼントポイント') + '<span>🎁PP（プレゼントポイント）は運営からのプレゼントで届いたポイントです。学習ポイントと同じように使え、支払いではPPから先に使います。</span></p>' : ''}
  ${(() => { let lastGrp = null, lastLine = null; return F.shop.filter(s => (!s.gift || (s.kind === 'fac' && f.fac[s.id] && facOn(s))) && !(KIDS && s.kidsHide)).map(s => {
    if (s.gift) { lastLine = null; return `<div class="card row" style="align-items:center;flex-wrap:nowrap">${pic(s.img, s.emoji, 'spr md', s.label)}<div style="flex:1"><b>${esc(s.label)}</b><div class="small muted">${esc(s.desc)}</div></div><span class="badge b-ok">非売品</span></div>`; }
    const isDown = !!(f.mt[s.id] && f.mt[s.id].down); const wt = waiting(s.id); const owned = isDown || wt || (s.tool ? (f.tools[s.id] || 0) > 0 : s.multi ? (f.fields.length - 1) >= s.multi : !!f.fac[s.id]);
    const cost = shopCost(s);
    const gate = owned ? '' : fatGateWhy(s);   // 肥育牛舎（大）：条件を満たすまで買えない
    const reqOk = lv >= s.lv && !gate;   // 先に必要な設備がなくても買える（買うときに販売店が注意する）
    const can = !owned && reqOk && money() >= cost && !f.debt;
    const loan = !owned && reqOk && f.corp && cost >= 2000 && !f.debt && money() >= Math.ceil(cost * 0.1);
    const uc = s.used && !owned && reqOk ? usedCost(s) : 0;
    const lentNow = !!(f.lent && f.lent[s.id]);
    const why = lentNow ? `提携牧場（${(f.lent[s.id].tn || '')}）に貸し出し中です。返ってくると、また使えます。` : wt ? `${KIDS ? 'おいてあるだけです。' : '置いてあるだけです。'}「${(F.shop.find(x => x.id === reqList(s)[0]) || {}).label || ''}」${reqList(s).length > 1 ? (KIDS ? '（か、もっと上のもの）' : '（または、その上位の機種）') : ''}${KIDS ? 'を入れると つかえます' : 'を導入すると使えるようになります'}` : owned || can ? '' : lv < s.lv ? `牧場Lv${s.lv}から${KIDS ? 'かえます' : '導入できます'}（今 Lv${lv}）` : gate ? gate : f.debt ? `つけ（${lpStr(f.debt)}）を返すまで${KIDS ? 'かえません' : '導入できません'}` : `あと ${(cost - Math.floor(money())).toLocaleString()}LP ${KIDS ? 'たりません' : '足りません'}`;
    let head = s.grp !== lastGrp ? `<h3>${esc(s.grp || 'その他')}</h3>` : ''; if (s.grp !== lastGrp) lastLine = null; lastGrp = s.grp;
    if (s.line && s.line !== lastLine) head += lineHead(s.line); lastLine = s.line || null;
    const needed = KIDS && iss.some(r => (r.need || (r.needAny || [])[0]) === s.id) && !owned;
    const its = s.line ? lineItems(s.line) : []; const best = s.line ? lineBest(s.line) : null;
    const idle = s.line && owned && !isDown && best && best !== s;   // 上の段階を持っているので使っていない
    const nx = s.line && owned && best === s ? its.find(x => x.tier > s.tier && !f.fac[x.id]) : null;
    const fs = s.fit && (!owned || (!idle && !isDown)) ? fitOf(s) : null;
    const tierTag = s.line ? `<span class="badge b-fy">${KIDS ? 'だんかい' : '段階'}${s.tier}/${its.length}</span>` : '';
    return head + `<div class="card row" style="align-items:center;flex-wrap:nowrap;${reqOk || owned ? '' : 'opacity:.55'}" data-shop="${s.id}">${pic(s.img, s.emoji, 'spr md', s.label)}<div style="flex:1">${tierTag}<b>${esc(s.label)}</b>${isUsed(s.id) ? ' <span class="badge b-draft">中古</span>' : ''}<div class="small muted">${esc(s.desc)}</div>${needed ? `<div class="small" style="color:var(--red)">⚠️ ${KIDS ? 'いまの牧場には必要な設備です' : '今の規模では必要な設備です'}</div>` : ''}
    ${fs ? `<div class="small" data-fit="${fs}"><span class="badge ${fitBadge(fs)}">${fs === 'ok' ? (KIDS ? 'ちょうどよい' : 'ちょうど良い') : fs === 'small' ? '小さすぎ' : '大きすぎ'}</span>${esc(fitNote(s, fs))}</div>` : ''}${idle ? `<div class="small muted">${KIDS ? `いまは「${esc(short(best))}」をつかっています` : `今は「${esc(short(best))}」を使っています（予備）`}</div>` : ''}
    <div class="small"><b>${cost.toLocaleString()}LP</b>・牧場Lv${s.lv}〜${s.req ? `・要${esc(reqLabel(s))}` : ''}${s.fit ? `<span class="muted">・目安 ${esc(fitRange(s))}</span>` : ''}</div>${why ? `<div class="small" data-why style="color:var(--red);font-weight:bold">${wt ? '⚠️' : '🔒'} ${esc(why)}</div>` : ''}${!owned && !reqHas(s) ? `<div class="small" data-needreq style="color:var(--red)">${KIDS ? 'これだけでは つかえません' : 'これだけでは使えません'}（要「${esc((F.shop.find(x => x.id === reqList(s)[0]) || {}).label || '')}」${reqList(s).length > 1 ? (KIDS ? 'か、もっと上のもの' : 'または上位の機種') : ''}）</div>` : ''}${nx ? `<div class="small muted">${KIDS ? 'つぎのだんかい' : '次の段階'}：${esc(nx.label)}（Lv${nx.lv}〜）</div>` : ''}</div>
    <div style="display:flex;flex-direction:column;gap:4px"><button class="btn ${can ? 'pri' : ''}" data-b="${s.id}" ${can ? '' : 'disabled'}>${isDown ? '故障中' : (f.lent && f.lent[s.id]) ? '貸し出し中' : wt ? (KIDS ? 'おいてある' : '未稼働') : owned ? (s.tool ? '所持' : '導入済み') : s.tool ? '購入' : '導入'}</button>${uc ? `<button class="btn" data-used="${s.id}" style="flex-direction:column;font-size:13px;padding:4px 8px;line-height:1.3" ${money() >= uc && !f.debt ? '' : 'disabled'}>${KIDS ? '中古でかう' : '中古で買う'}<span>${uc.toLocaleString()}LP</span></button>` : ''}${loan && !can ? `<button class="btn" data-loan="${s.id}">融資で導入</button>` : ''}${!KIDS && F.subsidy && !owned && !gate && subGranted(s.id) ? `<button class="btn pri" data-subbuy="${s.id}" ${money() >= cost && !f.debt ? '' : 'disabled'}>補助で導入</button>` : ''}</div></div>`;
  }).join(''); })()}`;
  foldH3('shop', d => { const n = d.querySelectorAll('[data-shop]').length; const own = [...d.querySelectorAll('[data-shop]')].filter(e => { const x = e.dataset.shop; return f.fac[x] || (f.tools[x] || 0) > 0 || (f.mt[x] && f.mt[x].down); }).length; return `${n}${KIDS ? 'こ' : '件'}${own ? `（${KIDS ? 'もっている' : '導入済み'} ${own}）` : ''}`; });
  V().querySelectorAll('[data-used]').forEach(b => b.onclick = async () => {
    const s = F.shop.find(x => x.id === b.dataset.used); const uc = usedCost(s);
    if (!reqHas(s) && !await dealerWarn(s)) return;
    if (!await askOk(KIDS ? `${s.label}を中古でかいます（${uc}LP）。\n中古は安いけれど、こわれやすいです。` : `${s.label}を中古で導入します（${uc.toLocaleString()}LP。新品の約6割）。\n中古は傷みが進んでいるため、故障しやすく、寿命も短めです。`)) return;
    const sa = !KIDS && f.sub && f.sub.app && f.sub.app.id === s.id ? f.sub.app : null;
    if (sa) { f.sub.done.unshift({ id: sa.id, label: sa.label, fy: sa.fy, res: '取り下げ（中古で導入）' }); f.sub.app = null; }
    spend(uc, '設備'); const okU = facAdd(s, true); waitSync();
    usedSync(); f.msg.push(`${s.label}を中古で導入しました${okU ? '' : '（まだ使えません）'}`); A.save(); keep(viewShop);
  });
  V().querySelectorAll('[data-loan]').forEach(b => b.onclick = async () => {
    const s = F.shop.find(x => x.id === b.dataset.loan); const cost = shopCost(s);
    if (!s.tool && s.id !== 'field' && !reqHas(s) && !await dealerWarn(s)) return;
    const down = Math.ceil(cost * 0.1); const rest = cost - down; const monthly = Math.ceil(rest * (1 + F.corp.loanRate) / F.corp.loanMonths);
    if (!await askOk(`${s.label}を融資で導入します。\n頭金 ${down}LP、残りは毎月 ${monthly}LP × ${F.corp.loanMonths}か月で返済します。`)) return;
    if (f.sub && f.sub.app && f.sub.app.id === s.id) { f.sub.done.unshift({ id: s.id, label: s.label, fy: f.sub.app.fy, res: '取り下げ（融資で導入）' }); f.sub.app = null; }
    spend(down, '設備'); f.loans.push({ id: s.id, label: s.label, monthly, left: F.corp.loanMonths });
    if (s.id === 'field') f.fields.push({ crop: '', q: 0.5, done: {} }); else if (s.tool) f.tools[s.id] = s.dur; else { facAdd(s, false); waitSync(); }
    f.msg.push(`${s.label}を融資で導入しました（毎月${monthly}LPを返済）`); A.save(); keep(viewShop);
  });
  V().querySelectorAll('[data-subbuy]').forEach(b => b.onclick = async () => {
    const s = F.shop.find(x => x.id === b.dataset.subbuy); const a = subGranted(s.id); if (!a) return;
    if (!reqHas(s) && !await dealerWarn(s)) return;
    if (!await askOk(`${s.label}を補助事業で導入します。\nいったん全額 ${a.cost.toLocaleString()}LP を支払い、実績報告のあとに ${a.amt.toLocaleString()}LP が入ります。`)) return;
    spend(a.cost, '設備'); facAdd(s, false); waitSync();
    a.st = 'built'; f.msg.push(`${s.label}を補助事業で導入しました。補助金の画面で実績報告を出してください`); A.save(); location.hash = '#farm/subsidy';
  });
  V().querySelectorAll('[data-b]').forEach(b => b.onclick = async () => {
    const s = F.shop.find(x => x.id === b.dataset.b);
    if (!s.tool && s.id !== 'field' && !reqHas(s) && !await dealerWarn(s)) return;
    const sa = !KIDS && f.sub && f.sub.app && f.sub.app.id === s.id ? f.sub.app : null;
    if (sa) { if (!await askOk(`${s.label}は補助金を${sa.st === 'applied' ? '申請中' : '交付決定済み'}です。\nこのボタンで導入すると、補助を使わない導入になり、申請は取り下げになります。${sa.st === 'applied' ? '（交付決定の前の導入は補助の対象外）' : '補助を使うなら「補助で導入」を押してください。'}`)) return;
      f.sub.done.unshift({ id: sa.id, label: sa.label, fy: sa.fy, res: sa.st === 'applied' ? '取り下げ（交付決定前に導入）' : '取り下げ' }); f.sub.app = null; }
    spend(shopCost(s), '設備');
    let okB = true; if (s.id === 'field') f.fields.push({ crop: '', q: 0.5, done: {} }); else if (s.tool) f.tools[s.id] = s.dur; else { okB = facAdd(s, false); waitSync(); }
    usedSync(); f.msg.push(`${s.label}を導入しました${okB ? '' : '（まだ使えません）'}`); A.save(); keep(viewShop);
  });
}

function shopCost(s) { return Math.round((s.multi ? s.cost * Math.pow(s.costStep || 1, f.fields.length - 1) : s.cost) * smul('shopPrice')); }

/* ---------- 圃場 ---------- */
function fieldTasksOpen() {
  const m = mon(fToday()); const out = [];
  f.fields.forEach((fl, i) => { const cr = F.crops[fl.crop]; if (!cr) return; cr.tasks.forEach(tk => { if (tk.m.includes(m) && !fl.done[`${fToday().slice(0, 4)}-${tk.id}`]) out.push({ i, tk }); }); });
  return out;
}
let fq = null;
function viewField(arg) {
  if (fq) return viewFieldQuiz();
  const m = mon(fToday());
  V().innerHTML = back() + `<h2>🌱 圃場</h2><p class="small">作業は実際の月に合わせて出ます。${KIDS ? '作業をすると、収量と品質が上がります。' : 'その分野の問題に答えると、収量と品質が上がります。'}機械がない作業はコントラクター委託（${F.contractor}LP）。</p>
  ${f.fields.map((fl, i) => {
    const cr = F.crops[fl.crop];
    const tasks = cr ? cr.tasks.map(tk => { const done = fl.done[`${fToday().slice(0, 4)}-${tk.id}`]; const open = tk.m.includes(m) && !done; return `<div class="small">${done ? '✅' : open ? '🔔' : '・'} ${tk.m.join('・')}月 ${esc(tk.label)}${open ? ` <button class="btn" data-t="${i}:${tk.id}">作業する</button>` : ''}</div>`; }).join('') : '';
    return `<div class="card"><div class="row" style="align-items:center;flex-wrap:nowrap">${pic(cr ? { corn: 'corn-2', italian: 'italian', wcs: 'wcs-paddy', grass: 'grass-2' }[fl.crop] : 'tilled', cr ? cr.emoji : '🟫', 'spr md')}
    <div style="flex:1"><b>圃場${i + 1}：${cr ? esc(cr.label) : '未作付け'}</b><div class="small muted">生育の出来 ${Math.round(fl.q * 100)}</div></div></div>
    ${tasks}<select data-crop="${i}" style="margin-top:6px"><option value="">作物を選ぶ</option>${Object.entries(F.crops).map(([k, v]) => `<option value="${k}" ${fl.crop === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></div>`;
  }).join('')}
  <p class="muted small">自給飼料は購入乾草より安く、飼料自給率が上がります。収穫した粗飼料は在庫に入り、毎日の給餌で使われます。</p>`;
  V().querySelectorAll('[data-crop]').forEach(s => s.onchange = async () => { const fl = f.fields[+s.dataset.crop]; if (fl.crop && !await askOk('作物を変えると、今の生育はリセットされます。')) { s.value = fl.crop; return; } fl.crop = s.value; fl.q = 0.5; A.save(); keep(viewField); });
  V().querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
    const [i, id] = b.dataset.t.split(':'); const fl = f.fields[+i]; const tk = F.crops[fl.crop].tasks.find(x => x.id === id);
    if (KIDS) { fq = { i: +i, tk, qs: [], n: 0, ok: 1.6 }; return finishField(); }
    const pool = A.shuffle(D.quiz.items.filter(q => q.cat === tk.cat)).slice(0, 2);
    fq = { i: +i, tk, qs: pool.map(q => ({ q, order: A.shuffle(q.c.map((_, k) => k)), pick: null })), n: 0, ok: 0 };
    viewFieldQuiz();
  });
  void arg;
}
function viewFieldQuiz() {
  const it = fq.qs[fq.n]; const q = it.q; const done = it.pick !== null;
  V().innerHTML = `<h2>🌱 ${esc(fq.tk.label)}</h2><div class="progress">${fq.n + 1} / ${fq.qs.length}　${esc(A.catLabel(q.cat))}</div>
  <div class="card"><p class="q">${esc(q.q)}</p>${it.order.map((oi, k) => `<button class="btn opt ${done && oi === q.a ? 'ok' : ''} ${done && k === it.pick && oi !== q.a ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${esc(q.c[oi])}</button>`).join('')}
  ${done ? `<p>${esc(q.ex)}</p>` : ''}</div>${done ? '<button class="btn pri block" id="nx">次へ</button>' : ''}`;
  V().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { it.pick = +b.dataset.k; const ok = it.order[it.pick] === q.a; if (ok) fq.ok++; A.record(q, ok); A.save(); viewFieldQuiz(); });
  const nx = $('nx'); if (nx) nx.onclick = () => { fq.n++; if (fq.n < fq.qs.length) return viewFieldQuiz(); finishField(); };
}
function finishField() {
  const fl = f.fields[fq.i]; const tk = fq.tk; const cr = F.crops[fl.crop]; const msgs = [];
  fl.q = clamp(fl.q + (fq.ok - 0.8) * 0.2, 0.2, 1);
  if (useItem('field-tip')) { fl.q = clamp(fl.q + 0.3, 0.2, 1); msgs.push('名人のアドバイスで出来が大きく上がりました'); }
  const robo = f.fac['field-rake'] && ['grass', 'italian', 'wcs'].includes(fl.crop) && tk.id.startsWith('harvest');
  const tl = tk.machine && TI().taskLine[tk.machine];   // 作業に使う機械の系統（トラクタ・牧草の収穫）。系統のどれか1台があれば委託しない
  const fee = tk.machine && !(tl ? lineOwned(tl) : f.fac[tk.machine]) && !robo && !f.fac['auto-tractor'] ? Math.round(F.contractor * smul('fuel')) : 0;
  const mb = tl && !fee ? lineBest(tl) : tk.machine && !fee ? F.shop.find(x => x.id === tk.machine && f.fac[x.id]) : null;
  if (mb && fitOf(mb) === 'small') { fl.q = clamp(fl.q - (TI().smallQ || 0.05), 0.2, 1); msgs.push(KIDS ? `${mb.label}は、いまのはたけの広さには小さく、しごとに時間がかかりました` : `${mb.label}では今の圃場の広さに対して小さく、作業に時間がかかりました`); slowMood(); }
  if (mb && (TI().bigQ || {})[mb.id] && !f.fac['auto-tractor']) fl.q = clamp(fl.q + TI().bigQ[mb.id], 0.2, 1);
  if (f.fac['auto-tractor']) fl.q = clamp(fl.q + 0.1, 0.2, 1);
  if (f.fac.drone && tk.cat === 'zasso') fl.q = clamp(fl.q + 0.1, 0.2, 1);
  const seed = tk.id === 'sow' ? 5 : 0;
  spendF(fee + seed, '圃場');
  if (fee) msgs.push(`コントラクターに委託（${fee}LP）`); if (seed) msgs.push(`種子・肥料代 ${seed}LP`);
  if (tk.id.startsWith('harvest')) {
    let units = cr.yield * (0.6 + 0.6 * fl.q) * (f.fac['compost-plant'] ? 1.2 : f.fac['compost-shed'] ? 1.1 : 1) * (f.fac.frontloader && (f.fac['compost-plant'] || f.fac['compost-shed']) ? 1.05 : 1) * (robo ? 1.15 : 1);
    if (robo) msgs.push('自動集草ロボットが草を集めました（委託料なし・収量+15%）');
    const t = fToday();
    if (fl.crop === 'corn' && mon(t) === 9 && hash(t + 'ty') < 0.35) { units *= 0.7; msgs.push('台風で一部が倒伏し、収量が減りました'); }
    const q = clamp(fl.q * (f.fac.bunker ? 1.1 : 1), 0.2, 1);
    f.stock.roughQ = (f.stock.roughQ * f.stock.rough + q * units) / (f.stock.rough + units || 1);
    f.stock.rough += units;
    msgs.push(`${cr.label}を収穫：粗飼料 ${Math.round(units)}（品質 ${Math.round(q * 100)}）を在庫に`);
    if (fl.crop !== 'grass') fl.q = 0.5;
  } else msgs.push(`生育の出来が ${Math.round(fl.q * 100)} になりました`);
  fl.done[`${fToday().slice(0, 4)}-${tk.id}`] = 1;
  if (fq.ok === 0 && fl.crop !== 'corn' && tk.cat === 'sehi' && rnd() < 0.3 && !f.ail) { setAil(pickAil('sehi'), 1); msgs.push('施肥の判断を誤り、草のミネラルバランスが崩れたようです。牛の手当てが必要です'); }
  f.msg.push(...msgs); missionCheck(); A.save(); fq = null; location.hash = '#farm/field'; viewField();
}

/* ---------- 共進会 ---------- */
function showKey() { const t = fToday(); return `${t.slice(0, 4)}-${mon(t)}`; }
function showWindow() { const t = fToday(); return F.show.months.includes(mon(t)) && Number(t.slice(8, 10)) <= F.show.lastDay && !f.shows.some(s => s.key === showKey()); }
function nextShow() {
  const m = mon(fToday()); const d = Number(fToday().slice(8, 10)); const entered = f.shows.some(s => s.key === showKey());
  for (let k = 0; k <= 12; k++) { const m2 = ((m - 1 + k) % 12) + 1; if (F.show.months.includes(m2) && (k > 0 || (d <= F.show.lastDay && !entered))) return `${m2}月`; }
  return '';
}
function genScore(c) { const w = F.show.weights; return clamp(70 + 8 * (w.frame * c.t.frame + w.feet * c.t.feet + w.ds * c.t.ds + w.udder * c.t.udder) / 100, 40, 100); }
function mgmtScore(c) {
  const tgt = c.parity >= 1 ? 3.375 : 3.125;
  const parts = { bcs: clamp(100 - 60 * Math.abs(c.bcs - tgt), 0, 100), coat: c.coat, hoof: c.hoof, scc: c.parity ? 100 - c.scc * 15 : 100, health: f.ail && c.main ? 60 : 100 };
  return { v: (parts.bcs * 0.35 + parts.coat * 0.2 + parts.hoof * 0.2 + parts.scc * 0.15 + parts.health * 0.1), parts };
}
/* ---------- 共進会：審査用の牛の絵（教本の線画ふう。体型の特徴を形で描き分ける） ---------- */
const SV = { O: '#33291f', W: '#fbf8f2', G: '#d9d2c6', B: '#26221f', P: '#eeb0b4', PD: '#d98890', H: '#4a3d33', HL: '#2a1c12' };
const svE = q => clamp((1 - q) * 1.5, 0, 1);   // 欠点の強さ（0＝理想、1＝はっきりした欠点）
const svN = v => Math.round(v * 10) / 10;
function svSpl(p, closed) {   // 点列をなめらかな曲線に（Catmull-Rom）
  const n = p.length; const g = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  let d = `M${svN(p[0][0])},${svN(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2); const k = 6.5;
    d += `C${svN(b[0] + (c[0] - a[0]) / k)},${svN(b[1] + (c[1] - a[1]) / k)} ${svN(c[0] - (e[0] - b[0]) / k)},${svN(c[1] - (e[1] - b[1]) / k)} ${svN(c[0])},${svN(c[1])}`; }
  return d + (closed ? 'Z' : '');
}
function svBlob(cx, cy, rx, ry, seed) { const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const r = 0.72 + 0.5 * hash(seed + 'b' + i); pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); } return svSpl(pts, true); }
function cowSvg(e, view) {
  const x = e.x; const S = SV; const id = 'c' + e.no + view + Math.floor(hash(e.name + e.no) * 1e5);
  const fat = clamp((e.bcs - 3.45) / 0.8, 0, 1); const thin = clamp((3.0 - e.bcs) / 0.5, 0, 1);
  const sc = 0.9 + x.st * 0.12; const sd = 'L' + e.look; const dirty = e.coat < 55; const long = e.hoof < 60 ? (60 - e.hoof) / 60 * 7 : 0;
  const P = d => `<path d="${d}"/>`;
  const outline = (d, w) => `<path d="${d}" fill="none" stroke="${S.O}" stroke-width="${w || 2.4}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const hint = (d, o) => `<path d="${d}" fill="none" stroke="${S.O}" stroke-width="1.2" stroke-linecap="round" opacity="${o || 0.35}"/>`;
  const wrap = (w, cx, inner, flip) => `<svg viewBox="0 0 ${w} 230" class="jsvg"><ellipse cx="${cx}" cy="213" rx="${w * 0.36}" ry="5" fill="#000" opacity=".09"/><g transform="${flip ? `translate(${w} 0) scale(-1 1) ` : ''}translate(${cx} 212) scale(${sc}) translate(${-cx} -212)">${inner}</g></svg>`;
  if (view === 'L' || view === 'R') {
    const sag = svE(x.tl) * 11; const sl = 4 - svE(x.rp) * 10; const nk = svE(x.ag); const dp = x.dp;
    const by = 134 + dp * 7 + fat * 5 - thin * 2, cy = 134 + dp * 5 + fat * 3;
    const torso = svSpl([[72, 46 - nk * 2], [88, 50 - nk * 5], [108, 58], [130, 59 + sag * 0.6], [152, 60 + sag], [188, 60 + sag * 0.7], [210, 59], [232, 60 + sl * 0.5], [250, 62 + sl], [258, 70 + sl], [262, 94 + sl * 0.5], [258, 120], [248, 136], [224, 130 + fat * 2], [176, by + 4], [128, cy + 2], [98 - fat * 3, 138 + fat * 4], [82 - nk * 2, 120 + nk * 7], [72 - nk * 2, 96 + nk * 5], [68, 76]], true);
    const ls = x.ls; const hx = ls * 3.5, fx = -ls * 9 + (ls < 0 ? -ls * 3 : 0);
    const rleg = dx => svSpl([[226 + dx, 110], [226 + dx, 128], [236 + dx + hx * 0.5, 146], [243 + dx + hx, 158], [240 + dx + hx * 0.6 + fx * 0.3, 176], [238 + dx + fx * 0.8, 194], [234 + dx + fx, 203], [250 + dx + fx, 203], [251 + dx + fx * 0.8, 192], [253 + dx + hx * 0.6 + fx * 0.3, 174], [259 + dx + hx, 156], [258 + dx + hx * 0.4, 138], [262 + dx, 112], [250 + dx, 100]], true);
    const fleg = dx => svSpl([[100 + dx, 108], [101 + dx, 138], [103 + dx, 160], [101 + dx, 170], [104 + dx, 180], [104 + dx, 195], [101 + dx, 203], [117 + dx, 203], [116 + dx, 194], [116 + dx, 180], [118 + dx, 169], [117 + dx, 158], [124 + dx, 138], [124 + dx, 110]], true);
    const hoof = (tx, hx2, far) => `<path d="M${tx - 3 - long},211 Q${tx - 3 - long * 0.6},204 ${tx + 1},202.5 L${hx2},202.5 L${hx2 + 2},211 Z" fill="${far ? '#3a2f27' : S.H}" stroke="${S.O}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${hx2 + 1}" cy="199" r="1.6" fill="${S.H}"/>`;
    const ub = 151 + svE(x.ud) * 20; const fa = svE(x.fa); const f0 = 172 + fa * 22;
    const udder = e.parity ? `<path d="${svSpl([[f0 - 6, 134 + fa], [f0 - 2 + fa * 2, 140 + fa * (ub - 146)], [f0 + 12, ub - 2 + fa * 2], [206, ub], [226, ub + 1], [244, ub - 3], [254, ub - 14], [258, 130], [240, 120], [200, 128]], true)}" fill="url(#u${id})" stroke="${S.O}" stroke-width="2.2" stroke-linejoin="round"/>
      ${hint(`M${f0 + 10},${ub - 14} q10,-8 26,-6`, 0.3)}${[[f0 + 16, 0], [228, 1]].map(([tx, k]) => { const o = -1 - svE(x.tp) * 3.5 * (k ? -0.4 : 1); return `<path d="M${tx - 2.6},${ub - 1} q${o * 0.5},7 ${o},10 q2.6,2 5,-0.4 q0.6,-5 0.4,-10 Z" fill="${S.PD}" stroke="${S.O}" stroke-width="1.6" stroke-linejoin="round"/>`; }).join('')}`
      : `<path d="${svSpl([[226, 130], [228, 138], [238, 140], [248, 134], [242, 126]], true)}" fill="url(#u${id})" stroke="${S.O}" stroke-width="2"/>`;
    const head = svSpl([[74, 42], [62, 44], [53, 56], [45, 72], [37, 88], [33, 98], [36, 106], [46, 108], [57, 102], [68, 92], [77, 80], [82, 62]], true);
    const pts = [[[132, 92, 30, 22], [196, 104, 26, 24], [240, 84, 18, 16], [84, 84, 13, 22], [108, 150, 9, 16]], [[158, 82, 40, 17], [112, 118, 18, 16], [236, 112, 20, 24], [80, 78, 12, 16], [246, 160, 8, 14]], [[118, 96, 22, 28], [180, 84, 26, 15], [216, 120, 22, 18], [244, 80, 12, 11], [84, 96, 10, 14]]][e.look % 3];
    const far = `<g>${[[rleg(-13), 221 + fx, 237 + fx], [fleg(11), 112, 128]].map(([d, a, b]) => `<path d="${d}" fill="${S.G}" stroke="${S.O}" stroke-width="2"/>${hoof(a + 1, b, 1)}`).join('')}</g>`;
    const tail = `<path d="${svSpl([[251, 62 + sl], [262, 74 + sl], [266, 100], [265, 130], [267, 150]])}" fill="none" stroke="${S.O}" stroke-width="6.4" stroke-linecap="round"/><path d="${svSpl([[251, 62 + sl], [262, 74 + sl], [266, 100], [265, 130], [267, 150]])}" fill="none" stroke="${S.W}" stroke-width="3" stroke-linecap="round"/><path d="${svSpl([[264, 148], [262, 162], [266, 178], [272, 166], [271, 150]], true)}" fill="${S.B}" stroke="${S.O}" stroke-width="1.6"/>`;
    const inner = `<defs><linearGradient id="u${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c5c6"/><stop offset="1" stop-color="${S.P}"/></linearGradient>
      <clipPath id="k${id}">${P(torso)}${P(rleg(0))}${P(fleg(0))}</clipPath><clipPath id="h${id}">${P(head)}</clipPath>
      <mask id="mt${id}"><rect width="320" height="230" fill="#fff"/><g fill="#000">${P(rleg(0))}${P(fleg(0))}</g></mask><mask id="ml${id}"><rect width="320" height="230" fill="#fff"/><g fill="#000">${P(torso)}</g></mask></defs>
      ${far}${tail}${udder}
      <g fill="${S.W}">${P(torso)}${P(rleg(0))}${P(fleg(0))}</g>
      <g clip-path="url(#k${id})"><g fill="${S.B}">${pts.map((p, i) => P(svBlob(p[0], p[1], p[2], p[3], sd + i))).join('')}</g>
        ${dirty ? `<g fill="#9c7a4c" opacity=".55">${P(svBlob(246, 128, 12, 14, 'd1'))}${P(svBlob(180, by - 6, 16, 7, 'd2'))}${P(svBlob(250 + hx, 162, 6, 10, 'd3'))}</g>` : ''}
        <path d="M96,${cy + 6} Q170,${by - 14} 250,138 L250,160 L96,160 Z" fill="#5a4636" opacity=".13"/><path d="M226,108 q10,40 22,96 l12,0 q-2,-60 2,-96 Z" fill="#5a4636" opacity=".07"/></g>
      <g mask="url(#mt${id})">${outline(torso)}</g><g mask="url(#ml${id})">${outline(rleg(0))}${outline(fleg(0))}</g>
      ${hoof(232 + fx, 250 + fx)}${hoof(99, 117)}
      ${hint(`M106,62 q-10,26 -2,52`)}${hint(`M212,62 q-6,10 -2,22 M226,112 q4,-18 20,-26`)}${hint(`M222,${131 + fat * 2} q8,-12 6,-26`, 0.3)}
      ${thin ? [150, 164, 178, 192].map(rx => hint(`M${rx},${84 + sag} q-6,20 -3,${36}`, 0.25 + thin * 0.35)).join('') + hint(`M204,64 q8,-4 14,3 M244,${66 + sl} q8,0 12,8`, 0.7) : ''}
      ${fat > 0.3 ? hint(`M236,${61 + sl * 0.6} q8,-6 14,2`, 0.6) + hint(`M92,${134 + fat * 3} q6,8 16,6`, 0.5) : ''}
      ${e.prep >= 3 ? `<path d="M112,57 L208,58" stroke="${S.O}" stroke-width="1" stroke-dasharray="1 3" opacity=".6"/>` : ''}
      <path d="${svSpl([[72, 44], [84, 33], [97, 36], [90, 47], [78, 51]], true)}" fill="${S.B}" stroke="${S.O}" stroke-width="2"/><path d="M80,45 q7,-6 12,-6" fill="none" stroke="#7a5d55" stroke-width="1.4"/>
      <path d="${head}" fill="${S.W}"/><g clip-path="url(#h${id})"><path d="${svSpl([[86, 40], [60, 40], [54, 58], [58, 80], [72, 96], [90, 80]], true)}" fill="${S.B}"/><path d="${svSpl([[30, 92], [40, 90], [47, 98], [44, 110], [30, 108]], true)}" fill="#e7a9ac"/></g>
      ${outline(head, 2.2)}
      <path d="M36,103 q6,1.5 11,-1" fill="none" stroke="${S.O}" stroke-width="1.3" stroke-linecap="round"/><ellipse cx="37.5" cy="95.5" rx="1.9" ry="1.3" transform="rotate(-30 37.5 95.5)" fill="${S.O}"/>
      <path d="M57,61 q4,-3.4 8,0 q-4,3 -8,0 Z" fill="#17120f"/><circle cx="62" cy="60.3" r="0.9" fill="#fff"/><path d="M56,59.5 q5,-4.6 10,-0.5" fill="none" stroke="${S.O}" stroke-width="1"/>
      <path d="M46,74 L60,101 M53,88 L77,52 M50,105 q-6,8 -2,16" fill="none" stroke="${S.HL}" stroke-width="1.7" stroke-linecap="round"/>`;
    return wrap(320, 160, inner, view === 'R');
  }
  const C = 110;
  if (view === 'B') {
    const bw = 50 + x.dp * 7 + fat * 7 - thin * 4; const hw = 34 + x.rw * 4 + fat * 2; const hi = svE(x.hk) * 11; const pw = 13 + x.rw * 3;
    const torso = svSpl([[C, 54], [C + pw, 57 - thin * 2], [C + hw, 64 - thin], [C + bw, 92], [C + bw - 1, 118], [C + 47, 126], [C + 36, 135], [C, 137], [C - 36, 135], [C - 47, 126], [C - bw + 1, 118], [C - bw, 92], [C - hw, 64 - thin], [C - pw, 57 - thin * 2]], true);
    const leg = s => svSpl([[C + s * 46, 116], [C + s * 47, 138], [C + s * (41 - hi * 0.6), 152], [C + s * (41 - hi), 162], [C + s * (37 - hi * 0.6), 178], [C + s * (37 + hi * 0.2), 194], [C + s * (39 + hi * 0.5), 203], [C + s * (24 + hi * 0.5), 203], [C + s * (26 + hi * 0.2), 194], [C + s * (27 - hi * 0.6), 178], [C + s * (25 - hi), 162], [C + s * (25 - hi * 0.6), 150], [C + s * 19, 136], [C + s * 18, 116]], true);
    const hoof = s => { const a = C + s * (40 + hi * 0.5), b = C + s * (23 + hi * 0.5), m = (a + b) / 2; return `<g transform="rotate(${s * hi * 1.3} ${m} 206)"><path d="M${a},211 Q${a},203 ${m},202.5 Q${b},203 ${b},211 Z" fill="${S.H}" stroke="${S.O}" stroke-width="1.8" stroke-linejoin="round"/><path d="M${m},203 L${m},211" stroke="${S.O}" stroke-width="1.1"/><circle cx="${m - 4}" cy="198.5" r="1.7" fill="${S.H}"/><circle cx="${m + 4}" cy="198.5" r="1.7" fill="${S.H}"/></g>`; };
    const uy = 104 + svE(x.rh) * 26; const uw = 12 + x.rw * 11; const ub = 151 + svE(x.ud) * 20; const cl = 1 - svE(x.cl); const tw = 9 + svE(x.tp) * 9;
    const udder = e.parity ? `<path d="${svSpl([[C - uw, uy], [C - uw - 8, uy + (ub - uy) * 0.45], [C - 26, ub - 8], [C - 14, ub], [C - 4, ub - 1 - cl * 2], [C, ub - cl * 10], [C + 4, ub - 1 - cl * 2], [C + 14, ub], [C + 26, ub - 8], [C + uw + 8, uy + (ub - uy) * 0.45], [C + uw, uy], [C, uy - 4]], true)}" fill="url(#u${id})" stroke="${S.O}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M${C},${uy + 6} L${C},${ub - cl * 10}" stroke="${S.PD}" stroke-width="${0.8 + cl * 2.6}" opacity="${0.2 + cl * 0.8}" stroke-linecap="round"/>${hint(`M${C - uw + 2},${uy + 8} q-6,14 -2,${(ub - uy) * 0.5} M${C + uw - 2},${uy + 8} q6,14 2,${(ub - uy) * 0.5}`, 0.25)}
      ${[-1, 1].map(s => { const o = s * svE(x.tp) * 4; return `<path d="M${C + s * tw - 2.6},${ub - 2} q${o * 0.5},7 ${o},10 q2.6,2 5.2,0 q${-o * 0.4},-5 0,-10 Z" fill="${S.PD}" stroke="${S.O}" stroke-width="1.6" stroke-linejoin="round"/>`; }).join('')}`
      : `<path d="${svSpl([[C - 12, 138], [C - 9, 150], [C, 153], [C + 9, 150], [C + 12, 138]], true)}" fill="url(#u${id})" stroke="${S.O}" stroke-width="2"/>`;
    const pts = [[[C - 30, 92, 20, 26], [C + 34, 124, 14, 18]], [[C + 26, 88, 22, 22], [C - 34, 130, 13, 14]], [[C + 6, 66, 28, 12], [C + 40, 112, 10, 20], [C - 30, 176, 8, 12]]][e.look % 3];
    const blobs = pts.map((p, i) => P(svBlob(p[0], p[1], p[2], p[3], sd + 'r' + i))).join('');
    const tp = [[C, 55], [C + 10, 60], [C + 30, 80], [C + 52, 112], [C + 56, 140], [C + 56, 152]];
    const inner = `<defs><linearGradient id="u${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c5c6"/><stop offset="1" stop-color="${S.P}"/></linearGradient>
      <clipPath id="k${id}">${P(torso)}${P(leg(-1))}${P(leg(1))}</clipPath>
      <mask id="mt${id}"><rect width="220" height="230" fill="#fff"/><g fill="#000">${P(leg(-1))}${P(leg(1))}</g></mask><mask id="ml${id}"><rect width="220" height="230" fill="#fff"/><g fill="#000">${P(torso)}</g></mask></defs>
      <clipPath id="kt${id}">${P(torso)}</clipPath><clipPath id="kl${id}">${P(leg(-1))}${P(leg(1))}</clipPath>
      <path d="${torso}" fill="${S.W}"/><g clip-path="url(#kt${id})"><g fill="${S.B}">${blobs}</g><path d="M${C - 60},112 Q${C},140 ${C + 60},112 L${C + 60},160 L${C - 60},160 Z" fill="#5a4636" opacity=".12"/></g>
      <g mask="url(#mt${id})">${outline(torso)}</g>
      ${udder}
      <g fill="${S.W}">${P(leg(-1))}${P(leg(1))}</g><g clip-path="url(#kl${id})"><g fill="${S.B}">${blobs}</g>${dirty ? `<g fill="#9c7a4c" opacity=".55">${P(svBlob(C - 36, 140, 10, 12, 'd4'))}${P(svBlob(C + 34 - hi, 168, 6, 10, 'd5'))}</g>` : ''}</g>
      <g mask="url(#ml${id})">${outline(leg(-1))}${outline(leg(1))}</g>
      ${hoof(-1)}${hoof(1)}
      ${hint(`M${C - hw + 3},68 q4,8 12,8 M${C + hw - 3},68 q-4,8 -12,8`, 0.3 + thin * 0.4)}${hint(`M${C - pw},60 q3,6 8,6 M${C + pw},60 q-3,6 -8,6`, 0.3 + thin * 0.4)}${hint(`M${C - 3},66 q3,6 0,12 M${C + 3},66 q-3,6 0,12`, 0.4)}
      <path d="${svSpl(tp)}" fill="none" stroke="${S.O}" stroke-width="6" stroke-linecap="round"/><path d="${svSpl(tp)}" fill="none" stroke="${S.W}" stroke-width="2.8" stroke-linecap="round"/><path d="${svSpl([[C + 53, 150], [C + 51, 164], [C + 56, 180], [C + 62, 166], [C + 60, 151]], true)}" fill="${S.B}" stroke="${S.O}" stroke-width="1.6"/>`;
    return wrap(220, C, inner);
  }
  // 前から
  const bw = 48 + x.dp * 7 + fat * 7 - thin * 4; const cw = 15 + x.cw * 12 + fat * 2; const ki = svE(x.ff) * 6; const nk = svE(x.ag);
  const chest = svSpl([[C, 84], [C + 16 + nk * 4, 88], [C + cw + 15, 100], [C + cw + 19, 122], [C + cw + 12, 142], [C + cw - 4, 150], [C, 152 + fat * 7], [C - cw + 4, 150], [C - cw - 12, 142], [C - cw - 19, 122], [C - cw - 15, 100], [C - 16 - nk * 4, 88]], true);
  const leg = s => svSpl([[C + s * (cw + 15), 118], [C + s * (cw + 14), 140], [C + s * (cw + 10 - ki * 0.5), 160], [C + s * (cw + 10 - ki), 170], [C + s * (cw + 8 - ki * 0.6), 182], [C + s * (cw + 8 + ki * 0.2), 195], [C + s * (cw + 10 + ki * 0.6), 203], [C + s * (cw - 6 + ki * 0.6), 203], [C + s * (cw - 4 + ki * 0.2), 195], [C + s * (cw - 4 - ki * 0.6), 182], [C + s * (cw - 6 - ki), 170], [C + s * (cw - 5 - ki * 0.5), 158], [C + s * (cw - 7), 140], [C + s * (cw - 8), 118]], true);
  const hoof = s => { const a = C + s * (cw + 11 + ki * 0.6), b = C + s * (cw - 7 + ki * 0.6), m = (a + b) / 2; return `<g transform="rotate(${s * ki * 2.4} ${m} 206)"><path d="M${a},211 Q${a},203 ${m},202 Q${b},203 ${b},211 Z" fill="${S.H}" stroke="${S.O}" stroke-width="1.8" stroke-linejoin="round"/><path d="M${m},202.5 L${m},211" stroke="${S.O}" stroke-width="1.3"/></g>`; };
  const head = svSpl([[C - 15, 30], [C + 15, 30], [C + 22, 44], [C + 19, 62], [C + 14, 80], [C + 13, 92], [C, 98], [C - 13, 92], [C - 14, 80], [C - 19, 62], [C - 22, 44]], true);
  const ear = s => svSpl([[C + s * 19, 36], [C + s * 34, 28], [C + s * 48, 34], [C + s * 38, 43], [C + s * 21, 45]], true);
  const pts = [[[C - cw - 4, 124, 13, 16]], [[C + cw + 4, 118, 14, 18]], [[C - cw - 6, 108, 10, 11], [C + cw + 2, 138, 10, 10]]][e.look % 3];
  const inner = `<defs><clipPath id="k${id}">${P(chest)}${P(leg(-1))}${P(leg(1))}</clipPath><clipPath id="h${id}">${P(head)}</clipPath>
    <mask id="mt${id}"><rect width="220" height="230" fill="#fff"/><g fill="#000">${P(leg(-1))}${P(leg(1))}</g></mask><mask id="ml${id}"><rect width="220" height="230" fill="#fff"/><g fill="#000">${P(chest)}</g></mask></defs>
    <ellipse cx="${C}" cy="110" rx="${bw}" ry="42" fill="${S.G}" stroke="${S.O}" stroke-width="2.2"/>
    <g fill="${S.W}">${P(chest)}${P(leg(-1))}${P(leg(1))}</g>
    <g clip-path="url(#k${id})"><g fill="${S.B}">${pts.map((p, i) => P(svBlob(p[0], p[1], p[2], p[3], sd + 'f' + i))).join('')}</g><path d="M${C - 60},128 Q${C},160 ${C + 60},128 L${C + 60},166 L${C - 60},166 Z" fill="#5a4636" opacity=".12"/></g>
    <g mask="url(#mt${id})">${outline(chest)}</g><g mask="url(#ml${id})">${outline(leg(-1))}${outline(leg(1))}</g>
    ${hoof(-1)}${hoof(1)}${hint(`M${C},${150 + fat * 7} L${C},128`, 0.3)}${hint(`M${C - cw - 2},168 q3,3 6,0 M${C + cw + 2},168 q-3,3 -6,0`, 0.5)}
    <g transform="translate(${C} 70) scale(1.16) translate(${-C} -70)">${[-1, 1].map(s => `<path d="${ear(s)}" fill="${S.B}" stroke="${S.O}" stroke-width="2"/><path d="M${C + s * 24},39 q${s * 10},-5 ${s * 18},-3" fill="none" stroke="#7a5d55" stroke-width="1.4"/>`).join('')}
    <path d="${head}" fill="${S.W}"/><g clip-path="url(#h${id})">${[-1, 1].map(s => `<path d="${svSpl([[C + s * 5, 26], [C + s * 26, 28], [C + s * 26, 60], [C + s * 17, 76], [C + s * 7, 62], [C + s * 4, 44]], true)}" fill="${S.B}"/>`).join('')}<path d="${svSpl([[C - 15, 84], [C, 80], [C + 15, 84], [C + 14, 100], [C - 14, 100]], true)}" fill="#e7a9ac"/></g>
    ${outline(head, 2.2)}
    ${[-1, 1].map(s => `<path d="M${C + s * 11},50 q${s * 4},-3.2 ${s * 8},0.4 q${s * -4},3 ${s * -8},-0.4 Z" fill="#17120f"/><circle cx="${C + s * 14}" cy="49.6" r="0.9" fill="#fff"/><ellipse cx="${C + s * 6}" cy="88" rx="2.2" ry="1.5" transform="rotate(${s * 25} ${C + s * 6} 88)" fill="${S.O}"/>`).join('')}
    <path d="M${C - 7},94 q7,2.4 14,0" fill="none" stroke="${S.O}" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M${C - 16},74 Q${C},70 ${C + 16},74 M${C - 15},76 L${C - 21},40 M${C + 15},76 L${C + 21},40" fill="none" stroke="${S.HL}" stroke-width="1.7" stroke-linecap="round"/></g>`;
  return wrap(220, C, inner);
}
let prep = null; let showRun = null;
/* 出品前の世話：何を、どの順で、どれだけするかは自分で決める。なぞる作業は出来ばえを見えないところで判定する */
const PREP_ACTS = [
  { k: 'wash', label: '洗う', img: 'washing', emoji: '🫧', trace: 1, col: 'rgba(120,190,240,.45)', w: 26, kid: '体ぜんたいを、ごしごし なぞって洗います。' },
  { k: 'clip', label: '毛刈り', img: 'clipping', emoji: '✂️', trace: 1, col: 'rgba(150,150,150,.4)', w: 16, kid: '体の毛を、バリカンでなぞって刈ります。背中の線の毛は のこします。' },
  { k: 'top', label: 'トップラインを整える', img: 'topline', emoji: '📏', trace: 1, col: 'rgba(240,170,60,.7)', w: 6, kid: '背中の線を、首のうしろから おしりまで、まっすぐ なぞります。' },
  { k: 'brush', label: 'ブラッシング', img: 'brush', emoji: '🪮', trace: 1, col: 'rgba(250,225,150,.5)', w: 18, kid: '頭のほうから おしりのほうへ、毛の流れにそって なぞります。' },
  { k: 'lead', label: '引き運動と立ち姿の練習', img: 'showman', emoji: '🚶' },
  { k: 'fill', label: '乾草と水を与える', img: 'hay', emoji: '🌾', lv: ['少しだけ', 'ほどよく', '腹いっぱい'] },
  { k: 'spray', label: 'つや出しスプレー', img: '', emoji: '✨' },
  { k: 'trim', label: '削蹄する', img: 'hoof-trim', emoji: '🦶', adult: 1 },
  { k: 'conc', label: '濃厚飼料を多めに与える', img: '', emoji: '🥣', adult: 1 }
];
function prepActs() { return PREP_ACTS.filter(a => !(KIDS && a.adult)); }
/* 仕上げの点（−20〜+19）。順番・やりすぎ・やらない方がいいことで変わる */
function prepScore(acts) {
  let pt = 0; const n = {}; const flags = {}; const T = k => (f.tools[k] || 0) > 0;
  const mB = T('tool-brush') ? 1.3 : 1, mC = T('tool-clipper') ? 1.3 : 1, mT = T('tool-blower') ? 1.3 : 1;
  acts.forEach(a => { const c = n[a.k] = (n[a.k] || 0) + 1; const acc = a.acc == null ? 1 : a.acc;
    if (a.k === 'wash') { if (c === 1) pt += 4 * acc * (T('tool-brush') ? 1.15 : 1); else { pt -= 3; flags.over = 1; } if (acc < 0.6) flags.rough = 1; }
    else if (a.k === 'clip') { if (c === 1) pt += 5 * acc * mC * (n.wash ? 1 : 0.5); else { pt -= 4; flags.over = 1; } if (!n.wash) flags.order = 1; if (acc < 0.6) flags.clip = 1; }
    else if (a.k === 'top') { if (c === 1) pt += 4 * acc * mT * (n.clip ? 1 : 0.6); else { pt -= 2; flags.over = 1; } if (acc < 0.6) flags.top = 1; }
    else if (a.k === 'brush') { if (c === 1) pt += 3 * acc * mB; else if (c >= 3) { pt -= 1; flags.over = 1; } if (acc < 0.5) flags.rough = 1; }
    else if (a.k === 'lead') { if (c === 1) pt += 2 + (T('tool-halter') ? 1 : 0); else { pt -= 2; flags.tired = 1; } }
    else if (a.k === 'fill') { if (c > 1) { pt -= 3; flags.belly = 1; } else if (a.lv === 1) pt += 3; else if (a.lv === 0) pt += 1; else { pt -= 3; flags.belly = 1; } }
    else if (a.k === 'spray') { if (c === 1) pt += 1; else { pt -= 3; flags.over = 1; } }
    else if (a.k === 'trim') { pt -= 5; flags.gait = 1; }
    else if (a.k === 'conc') { pt -= 4; flags.belly = 1; } });
  if (acts.length > 6) { pt -= (acts.length - 6) * 2; flags.tired = 1; }
  if (!n.wash || !n.clip || !n.top) flags.miss = 1;
  return { pt: clamp(pt, -20, 24), flags };
}
/* 道具の消耗：使った回数と使い方で傷み、壊れたら買い直し */
function prepWear(acts) {
  const n = k => acts.filter(a => a.k === k).length; const firstClip = acts.findIndex(a => a.k === 'clip'); const dirty = firstClip >= 0 && !acts.slice(0, firstClip).some(a => a.k === 'wash');
  const ub = n('wash') + n('brush');
  const wear = { 'tool-brush': ub + Math.max(0, ub - 2), 'tool-clipper': n('clip') + (dirty ? 2 : 0) + (n('clip') > 1 ? 1 : 0), 'tool-blower': n('top'), 'tool-halter': n('lead') };
  const why = { 'tool-brush': '1回の仕上げで何度も使うと、毛が早くへたります。', 'tool-clipper': '洗わずに刈ると、汚れで刃が早く傷みます。重ね刈りも消耗を早めます。', 'tool-blower': '使った回数ぶんの寿命です。', 'tool-halter': '使った回数ぶんの寿命です。' };
  Object.keys(wear).forEach(id => { if (!(f.tools[id] > 0) || !wear[id]) return; f.tools[id] -= wear[id];
    if (f.tools[id] <= 0) { delete f.tools[id]; f.msg.push(`🔧 ${mtLabel(id)}が壊れました。次に使うには買い直しが必要です。${failWhy(id) ? why[id] : ''}`); } });
}
function prepJudge(k, strokes, sc) {   // なぞった線の出来ばえ（0〜1）。画面には出さない
  const inv = p => [160 + (p[0] - 160) / sc, 212 + (p[1] - 212) / sc];
  const S2 = strokes.map(st => st.map(inv)).filter(st => st.length > 1);
  if (!S2.length) return 0;
  const X0 = 100, X1 = 258, Y0 = 62, Y1 = 138; const gx = 8, gy = 4; const cell = new Set(); let len = 0, fwd = 0, back = 0, topIn = 0, inBody = 0;
  S2.forEach(st => { for (let i = 1; i < st.length; i++) { const [x0, y0] = st[i - 1], [x1, y1] = st[i]; const d = Math.hypot(x1 - x0, y1 - y0); len += d;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    if (mx > X0 && mx < X1 && my > Y0 - 8 && my < Y1) { inBody += d; if (x1 > x0) fwd += Math.abs(x1 - x0); else back += Math.abs(x1 - x0); if (my < 72) topIn += d;
      if (my > Y0) cell.add(Math.floor((mx - X0) / (X1 - X0) * gx) + ':' + Math.floor((my - Y0) / (Y1 - Y0) * gy)); } } });
  const cov = cell.size / (gx * gy);
  if (k === 'wash') return clamp(cov / 0.85, 0, 1);
  if (k === 'brush') return clamp(cov / 0.7, 0, 1) * (fwd + back ? fwd / (fwd + back) : 0);
  if (k === 'clip') return clamp(clamp(cov / 0.75, 0, 1) * (0.7 + 0.3 * (fwd + back ? back / (fwd + back) : 0)) - 1.5 * (inBody ? topIn / inBody : 0), 0, 1);
  // トップライン：背の線にそって、水平にまっすぐ
  const pts = S2.flat().filter(p => p[0] > 108 && p[0] < 252 && p[1] > 40 && p[1] < 84); if (pts.length < 4) return 0;
  const xs = pts.map(p => p[0]); const span = (Math.max(...xs) - Math.min(...xs)) / 144; const my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const sd = Math.sqrt(pts.reduce((a, p) => a + (p[1] - my) ** 2, 0) / pts.length);
  return clamp(span / 0.85, 0, 1) * clamp(1 - sd / 7, 0, 1) * clamp(1 - Math.abs(my - 58) / 16, 0, 1) * (len > 260 ? 0.7 : 1);
}
function viewPrepTrace() {
  const T = prep.trace; const A2 = PREP_ACTS.find(a => a.k === T.k); const c = all().find(x => x.id === prep.cow) || f.cow; const e = showEntrant(c, 0, 0);
  V().innerHTML = `<h2>${A2.emoji} ${esc(A2.label)}</h2><p class="small">${KIDS ? A2.kid : '画面をなぞって作業します。終わったら「作業を終える」を押します。'}</p>
  <div class="trace" id="trc">${cowSvg(e, 'L')}<canvas id="tcv"></canvas></div>
  <div class="row"><button class="btn" id="tclr">やり直す</button><button class="btn pri" id="tok">作業を終える</button></div><button class="btn block" id="tcan" style="margin-top:6px">やめる（何もしない）</button>`;
  const box = $('trc'), cv = $('tcv'); const r = box.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = A2.col; g.lineWidth = A2.w * r.width / 320;
  let cur = null; const pos = ev => { const b = cv.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top]; };
  cv.onpointerdown = ev => { ev.preventDefault(); cv.setPointerCapture(ev.pointerId); const p = pos(ev); cur = { px: [p], vb: [[p[0] / r.width * 320, p[1] / r.height * 230]] }; T.strokes.push(cur.vb); };
  cv.onpointermove = ev => { if (!cur) return; const p = pos(ev); const q = cur.px[cur.px.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3) return;
    g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(p[0], p[1]); g.stroke(); cur.px.push(p); cur.vb.push([p[0] / r.width * 320, p[1] / r.height * 230]); };
  cv.onpointerup = cv.onpointercancel = () => { cur = null; };
  $('tclr').onclick = () => { T.strokes = []; g.clearRect(0, 0, r.width, r.height); };
  $('tok').onclick = () => { prep.acts.push({ k: T.k, acc: prepJudge(T.k, T.strokes, 0.9 + e.x.st * 0.12) }); prep.trace = null; viewShow(); };
  $('tcan').onclick = () => { prep.trace = null; viewShow(); };
}
function viewShow() {
  if (showRun && showRun.done) showRun = null;
  if (showRun) return showStage();
  const open = showWindow(); const L = F.show.levels[f.qual];
  if (!prep || prep.key !== showKey()) prep = { key: showKey(), acts: [], cow: f.cow.id, order: A.shuffle(prepActs().map(a => a.k)) };
  if (open && prep.trace) return viewPrepTrace();
  const cand = all().filter(c => c.sex === 'F' && c.breed !== 'f1' && stageOf(c) >= 1);
  if (cand.length && !cand.some(c => c.id === prep.cow)) prep.cow = cand[0].id;
  const hist = f.shows.slice(-8).reverse(); const pc = cand.find(c => c.id === prep.cow);
  const cnt = k => prep.acts.filter(a => a.k === k).length;
  V().innerHTML = back() + `<h2>🏆 共進会</h2>
  <p class="small">年4回（${F.show.months.join('・')}月の1〜${F.show.lastDay}日）。審査は体型（体貌と骨格・肢蹄・乳用強健性・乳器）と、管理（BCS・毛づや・蹄・乳質）、当日の仕上げで決まります。</p>
  ${open ? `<div class="card">${asset('show-handler') ? `<span style="float:right;width:84px;margin:0 0 4px 8px">${pic('show-handler', '', 'sbj', '出品者と牛')}</span>` : ''}<b>${esc(L.label)} 開催中</b>（出品料 ${L.fee}LP）
    <label class="small">出品する牛</label><select id="sc">${cand.map(c => `<option value="${c.id}" ${prep.cow === c.id ? 'selected' : ''}>${esc(c.name)}（${c.parity ? '経産' : '未経産'}・${STN[stageOf(c)]}）</option>`).join('')}</select>
    ${pc ? `<div class="prepstage">${cowSvg(showEntrant(pc, 0, 0), 'L')}</div>` : ''}
    <p class="small" style="margin-top:8px"><b>出品までの世話</b>　${KIDS ? 'やることをえらんで、牛をきれいに仕上げましょう。' : '何を、どの順で、どれだけするかは自分で決めます。'}</p>
    <div class="prepacts">${prep.order.map(k => { const a = PREP_ACTS.find(q => q.k === k); return `<button class="btn" data-pa="${k}">${a.img ? pic(a.img, a.emoji, 'tiny') : a.emoji} ${esc(a.label)}${cnt(k) ? `<em>${cnt(k)}</em>` : ''}</button>`; }).join('')}</div>
    ${prep.ask ? `<div class="card small" style="margin:6px 0"><b>${esc(PREP_ACTS.find(a => a.k === prep.ask).label)}</b>：どれくらい？<div class="row">${PREP_ACTS.find(a => a.k === prep.ask).lv.map((l, i) => `<button class="btn" data-lv="${i}">${l}</button>`).join('')}</div></div>` : ''}
    ${prep.acts.length ? `<p class="small">したこと：${prep.acts.map((a, i) => `${i + 1}.${esc(PREP_ACTS.find(q => q.k === a.k).label)}${a.lv != null ? `（${PREP_ACTS.find(q => q.k === a.k).lv[a.lv]}）` : ''}`).join(' → ')}　<a href="#" id="pclr">最初からやり直す</a></p>` : '<p class="small muted">まだ何もしていません。</p>'}
    ${hasItem('show-pro') ? '<p class="small">🎒 仕上げのアイテムを持っています。出品のときに使われます。</p>' : ''}
    ${asset('show-ready') && ['wash', 'clip', 'top'].every(k => cnt(k)) ? `<div style="text-align:center">${pic('show-ready', '', 'sbres', '')}</div>` : ''}
    <button class="btn pri block" id="go" style="margin-top:8px" ${cand.length ? '' : 'disabled'}>🚚 会場へ出発する（出品）</button>${cand.length ? '' : '<p class="small">育成牛以上の雌牛が必要です。</p>'}</div>`
    : `<div class="card small">次回は${nextShow()}です。${f.shows.some(s => s.key === showKey()) ? '今回は出品済みです。' : ''}出品できるのは ${esc(L.label)} です。</div>`}
  ${showTutOk() ? `<div class="card"><b>👀 ${KIDS ? 'はじめて' : '初めて'}の共進会見学</b><div class="small">近くで地区共進会があります。未経産の部を見学して、牛の見方と順位の付け方を体験できます（${KIDS ? 'はじめて' : '初めて'}の1回・無料）。</div><button class="btn pri block" id="watchT" style="margin-top:6px">見学に行く</button></div>` : ''}
  ${showWatchOk() ? `<div class="card"><b>👀 見学に行く</b><div class="small">出品しなくても、会場でほかの牧場の牛を見て、順位の予想ができます（開催ごとに1回・無料）。</div><button class="btn block" id="watch" style="margin-top:6px">見学して順位を予想する</button></div>` : ''}
  ${hist.length ? `<h3>これまでの成績</h3>${hist.map(h => `<div class="card small">${pic(F.show.prizeImg[h.p], '🎀', 'tiny')} ${h.key} ${esc(h.lv)} ${esc(h.cls)}：<b>${esc(h.cow)}</b> ${esc(F.show.prizes[h.p])}（${h.rank}位/${h.n}頭・${h.score}点）<br><span class="muted">${esc(h.cm)}</span></div>`).join('')}` : ''}`;
  const sc = $('sc'); if (sc) sc.onchange = () => { prep.cow = sc.value; keep(viewShow); };
  V().querySelectorAll('[data-pa]').forEach(b => b.onclick = () => { const a = PREP_ACTS.find(q => q.k === b.dataset.pa); prep.ask = null;
    if (a.trace) { prep.trace = { k: a.k, strokes: [] }; window.scrollTo(0, 0); viewShow(); } else if (a.lv) { prep.ask = a.k; keep(viewShow); } else { prep.acts.push({ k: a.k }); keep(viewShow); } });
  V().querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { prep.acts.push({ k: prep.ask, lv: Number(b.dataset.lv) }); prep.ask = null; keep(viewShow); });
  const pc2 = $('pclr'); if (pc2) pc2.onclick = ev => { ev.preventDefault(); prep.acts = []; prep.ask = null; keep(viewShow); };
  const go = $('go'); if (go) go.onclick = () => runShow(all().find(c => c.id === prep.cow) || f.cow, L);
  const wb = $('watch'); if (wb) wb.onclick = () => runWatch(L);
  const wt = $('watchT'); if (wt) wt.onclick = () => runWatch(F.show.levels[0], true);
}
/* 出品牛：体型の4区分（遺伝的な力）から、目で見える特徴を作る。x の各値は 1＝理想、0＝欠点が強い */
const SHOW_FARMS = ['みどり牧場', 'あさひ牧場', '那須の丘牧場', 'さくら牧場', 'はるかぜ牧場', '大谷ファーム', '鬼怒川牧場', 'ひまわり牧場', '八溝ファーム', 'しらさぎ牧場', 'こもれび牧場', '日光ファーム', 'つばめ牧場', 'あおぞら牧場', '益子の里牧場', 'とちのき牧場'];
const SHOW_NAMES = ['ルビー', 'マーガレット', 'スター', 'ダリア', 'リリー', 'ジュエル', 'アイリス', 'メロディ', 'クイーン', 'ローズ', 'エース', 'パール', 'デイジー', 'ノエル', 'ミント', 'サニー'];
function showFeat(t, seed) {
  const n = k => (hash(seed + k) - 0.5) * 0.26; const q = (v, k) => clamp(0.5 + v / 3.2 + n(k), 0, 1);
  const lq = q(t.feet, 'ls');
  return { st: q(t.frame, 'st'), tl: q(t.frame, 'tl'), rp: q(t.frame, 'rp'), dp: q(t.ds, 'dp'), ag: q(t.ds, 'ag'), cw: q(t.ds, 'cw'),
    ud: q(t.udder, 'ud'), fa: q(t.udder, 'fa'), rh: q(t.udder, 'rh'), rw: q(t.udder, 'rw'), cl: q(t.udder, 'cl'), tp: q(t.udder, 'tp'),
    hk: q(t.feet, 'hk'), ff: q(t.feet, 'ff'), lq, ls: (hash(seed + 'sg') < 0.5 ? -1 : 1) * svE(lq) };
}
function showEntrant(c, no, nPrep) {
  return { no, own: true, name: c.name, farm: f.name || 'わたしの牧場', parity: c.parity, look: c.look || 1, t: c.t, x: showFeat(c.t, c.id), bcs: c.bcs, coat: c.coat, hoof: c.hoof, prep: nPrep };
}
function showRival(S, parity, i) {
  const mgv = clamp(78 + gauss() * 8, 45, 100); const day = clamp(72 + gauss() * 9, 55, 100);
  const g = clamp((S - 0.3 * mgv - 0.2 * day) / 0.5, 42, 100); const T = (g - 70) / 8; const w = F.show.weights;
  const nz = { frame: gauss() * 0.45, feet: gauss() * 0.45, ds: gauss() * 0.45, udder: gauss() * 0.45 };
  const off = Object.keys(nz).reduce((a, k) => a + w[k] * nz[k], 0) / 100; const t = {}; Object.keys(nz).forEach(k => { t[k] = T + nz[k] - off; });
  const tgt = parity ? 3.375 : 3.125; const sd = 'R' + i + Math.round(S * 100);
  const bcs = clamp(tgt + (hash(sd + 'b') < 0.5 ? -1 : 1) * (100 - mgv) / 60 * (0.4 + hash(sd + 'c') * 0.6), 2.4, 4.4);
  return { no: 0, own: false, name: SHOW_NAMES[Math.floor(rnd() * SHOW_NAMES.length)], farm: '', parity, look: 1 + Math.floor(rnd() * 12), t, x: showFeat(t, sd), bcs,
    coat: clamp(mgv + gauss() * 8, 20, 100), hoof: clamp(mgv + gauss() * 8, 20, 100), prep: day >= 85 ? 3 : day >= 72 ? 2 : day >= 62 ? 1 : 0, g, mg: mgv, day, score: Math.round((g * 0.5 + mgv * 0.3 + day * 0.2) * 10) / 10 };
}
function runShow(c, L) {
  spendF(L.fee, '共進会');
  const g = genScore(c); const mg = mgmtScore(c);
  const recent = Math.min(7, f.careLog.filter(d => SH.daysBetween(d, today()) <= 7).length);
  const pro = useItem('show-pro'); const ps = prepScore(prep.acts || []); prepWear(prep.acts || []);
  const day = clamp(60 + recent * 3 + ps.pt + (pro ? 12 : 0), 0, 100); const nPrep = day >= 85 ? 3 : day >= 72 ? 2 : day >= 62 ? 1 : 0;
  const score = Math.round((g * 0.5 + mg.v * 0.3 + day * 0.2) * 10) / 10;
  const farms = A.shuffle(SHOW_FARMS.slice());
  const rivals = Array.from({ length: L.n }, (_, i) => Object.assign(showRival(L.mu + gauss() * L.sd, c.parity ? 1 : 0, i), { farm: farms[i % farms.length] })).sort((a, b) => b.score - a.score);
  const rank = 1 + rivals.filter(x => x.score > score).length; const n = L.n + 1;
  let p = rank === 1 ? 0 : rank === 2 ? 1 : rank / n <= 0.3 ? 2 : rank / n <= 0.6 ? 3 : rank / n <= 0.85 ? 4 : 5;
  const weak = [];
  const tr = [['frame', '体貌と骨格'], ['feet', '肢蹄'], ['ds', '乳用強健性'], ['udder', '乳器']].sort((a, b) => c.t[a[0]] - c.t[b[0]])[0];
  weak.push(`体型では${tr[1]}が課題。交配する種雄牛で改良を`);
  const mp = Object.entries(mg.parts).sort((a, b) => a[1] - b[1])[0];
  weak.push({ bcs: `BCS ${c.bcs.toFixed(2)}。${c.parity ? '経産は3.25〜3.5' : '未経産は3.0〜3.25'}を目安に給与を調整`, coat: '毛づやが不足。毎日のブラッシングと清潔な牛床を', hoof: '肢蹄の状態が不十分。定期的な削蹄を', scc: '乳質（体細胞）を下げる搾乳手順を', health: '体調を整えてから出品を' }[mp[0]]);
  const fl = ps.flags; const fin = [];   // 講評は様子だけ（何が原因かは言わない）
  if (fl.gait) fin.push('歩様に硬さが見られました'); if (fl.belly) fin.push('腹まわりの状態が整っていませんでした'); if (fl.tired) fin.push('牛に疲れが見えました');
  if (fl.clip || fl.order) fin.push('毛刈りにむらがありました'); if (fl.top) fin.push('背線の仕上げが乱れていました'); if (fl.rough) fin.push('被毛の汚れが残っていました');
  if (fl.over && !fin.length) fin.push('手を入れすぎた印象がありました'); if (fl.miss && !fin.length) fin.push('当日の仕上げに物足りなさがありました');
  if (fin.length) weak.unshift(fin.slice(0, 2).join('。')); else if (ps.pt >= 15) weak.unshift('仕上げが行き届いていました');
  const cm = (p <= 1 ? '堂々とした出品でした。' : '') + weak.slice(0, 3).join('。') + '。';
  f.shows.push({ key: showKey(), lv: L.label, cls: c.parity ? '経産の部' : '未経産の部', cow: c.name, p, rank, n, score, cm });
  earnF(F.show.prizeLp[p], '共進会');
  let giftTx = ''; { const gi = [{ 'sexed-free': 1, 'show-pro': 1 }, { 'sexed-free': 1 }, { 'show-pro': 1 }, { 'golden-brush': 1 }][p];
    if (gi) giftTx = giveItems(gi); if (p === 0 && f.qual >= 1 && !f.fac['cow-brush'] && !(f.mt['cow-brush'] || {}).down) { f.fac['cow-brush'] = today(); giftTx += '、自動カウブラシ'; } }
  if (!c.prize || F.show.prizes.indexOf(c.prize) > p) c.prize = F.show.prizes[p];
  if (f.qual === 0 && p <= 2) { f.qual = 1; f.msg.push('次回から県共進会に出品できます'); }
  else if (f.qual === 1 && p <= 1) { f.qual = 2; f.msg.push('次回から全国共進会に出品できます'); }
  // くわしく見る5頭：自分の牛＋順位の散らばった4頭
  const own = Object.assign(showEntrant(c, 0, nPrep + (pro ? 1 : 0)), { g, mg: mg.v, day, score });
  const idx = [...new Set([0, Math.floor((L.n - 1) / 3), Math.floor((L.n - 1) * 2 / 3), L.n - 1])];
  const ents = A.shuffle([own, ...idx.map(i => rivals[i])]); ents.forEach((e, i) => { e.no = i + 1; });
  showRun = { step: 'parade', L: L.label, cls: c.parity ? '経産の部' : '未経産の部', n, ents, truth: ents.slice().sort((a, b) => b.score - a.score).map(e => e.no), pick: [], sel: ents.find(e => e.own).no, view: 'L', res: { p, rank, score, g, mg: mg.v, day, cm, cow: c.name, gift: giftTx } };
  A.save(); prep = null; showStage(); window.scrollTo(0, 0);
}
/* 見学：出品しなくても、会場で順位の予想だけできる（開催ごとに1回） */
function showWatchOk() { const t = fToday(); return F.show.months.includes(mon(t)) && Number(t.slice(8, 10)) <= F.show.lastDay && f.showWatch !== showKey(); }
/* ---------- お知らせの履歴（30日分・最大150件） ---------- */
function newsAdd(list) { f.news = f.news || []; const d = today(); list.forEach(m => f.news.unshift({ d, m })); f.news = f.news.filter(x => SH.daysBetween(x.d, d) <= 30).slice(0, 150); }
function viewNews() {
  const ns = f.news || []; const days = [...new Set(ns.map(x => x.d))];
  V().innerHTML = back() + `<h2>📬 過去のお知らせ</h2><p class="small muted">この30日分のお知らせと、お世話のあとの出来事です。</p>
  ${days.length ? days.map(d => `<h3>${d}</h3><div class="card ncard">${ns.filter(x => x.d === d).map(x => `<div class="nrow">${esc(x.m)}</div>`).join('')}</div>`).join('') : '<div class="card muted">まだお知らせはありません。</div>'}`;
}
/* ---------- 画面案内（チュートリアル）：画面を暗くして、説明するところだけ明るくする ---------- */
function tourSteps() {
  const nQ = D.quiz && D.quiz.items ? D.quiz.items.length : 0;
  if (KIDS) return [
    [null, 'ようこそ「とちぎの牧場づくり」へ！', '子牛を育てて、じぶんの牧場を大きくしていくゲームです。これから、画面の見かたを順番に説明します。'],
    ['.scene', 'あなたの牧場', 'まん中にいるのが、あなたの牛です。毎日お世話をすると、子牛 → 育成牛 → お母さん牛へと育っていきます。タップすると、牛のくわしい様子が見られます。'],
    ['a[href="#farm/care"].big-btn, .tabs a[data-tab="care"]', '毎日のお世話', '1日1回、見回り・ごはん・そうじをします。お世話を何日も休むと、牛の元気がなくなってしまいます。'],
    ['a.tile[href="#farm/games"]', 'ゲームでポイントをかせぐ', 'ミニゲームの点数が、牧場のポイント（LP）になります。ポイントで、えさや設備を買います。1日にもらえるポイントには上限があります。'],
    ['a.tile[href="#farm/roulette"]', '1日1回のルーレット', 'お世話に役立つものが当たります。つづけて来ると、少しいいものが入ります。'],
    ['a.tile[href="#farm/shop"]', '設備', '牛舎を大きくしたり、機械を入れたりして、牧場を育てます。同じ機械にも小さいもの・大きいものがあります。牧場の大きさに合うものを選びましょう。中古は安いかわりに、こわれやすくなります。'],
    ['a.tile[href="#farm/maint"]', '保守・修理', '機械は使うと傷みます。ときどき点検しないと、こわれて使えなくなります。'],
    ['a.tile[href="#farm/show"]', '共進会', '牛のコンテストです。牛をきれいに仕上げて出品したり、ほかの牧場の牛を見て順位を予想したりします。'],
    ['a.tile[href="#farm/swap/p"]', 'ともだちの牧場', '牧場IDを教え合うと、ともだちの牧場と提携して、牛を預けたり預かったりできます。'],
    ['a.tile[href="#farm/items"]', '持ち物', 'もらった道具やプレゼントは、ここに入ります。'],
    [null, 'お知らせカード', '子牛が生まれたときや、プレゼントが届いたとき、牧場のレベルが上がったときは、画面いっぱいのカードでお知らせします。カードを押すと、次に進みます。'],
    ['.top a[href="#farm/set"]', '設定', '画面の右上の歯車のマークが設定です。牧場の名前をつけたり、おやすみ届を出したりします。この案内も、設定からもう一度見られます。'],
    ['#reloadBtn', '読み直し', '歯車の左の丸い矢印を押すと、最新の内容に読み直します。ホーム画面に追加して使っているときの更新に使います。記録は消えません。'],
    [null, 'さあ、はじめましょう', 'まずは牧場に名前をつけて、今日のお世話をしてみましょう。上の「はじめての1日」が道案内をします。']];
  const sy = SY();
  return [
    [null, '牛マス（牛指導マスター）について', '畜産の普及指導の現場で、農家から聞かれることをすぐ調べ、覚えるための道具です。飼料作物のほか、飼養管理・衛生・経営・簿記・機械まで扱います。農場のゲームは飾りではなく、学んだ量と毎日の管理が、牛の育ちと経営に表れる仕組みです。画面の見方を順に説明します。'],
    ['#qq', '聞かれたことを調べる', '現場で聞かれた言葉をそのまま入れると、答えと根拠（出典・数値）のカードが出ます。下の「聞かれた」からも、分野別に探せます。'],
    ['.tabs a[data-tab="ask"]', '聞かれた', '農家からよく聞かれる質問と答えを、分野ごとにまとめています。雑草・施肥・品種・収穫・栄養・支援制度のほか、畜産の法令（家畜排せつ物法・水質汚濁防止法・悪臭防止法・肥料法など）も入っています。答えられなかった質問は「持ち帰り」に残せます。'],
    ['.tabs a[data-tab="sub"]', '交付金', '水田活用の交付金などを、条件を入れて確認できます。'],
    ['.tabs a[data-tab="lib"]', '資料', '県の指針や国の資料など、根拠になる資料をまとめています。'],
    ['.tabs a[data-tab="learn"]', '学ぶ', 'クイズのほか、牛群検定マスター道場、農業簿記道場、機械あてクイズ、肉質の超音波診断などの練習がここに並びます。'],
    ['a.tile[href="#learn"]', 'クイズ（学習の中心）', `全${nQ.toLocaleString()}問。県の指針・統計、国の資料、法令、畜産経営と飼養管理の研修内容から作っています。1回10問で、間違えた問題は日を空けて繰り返し出ます。各問題に解説と出典があります。正解すると学習ポイント（LP）が入り、その月の正解数が、設備の収入と乳代に効きます。`],
    ['a.tile[href="#learn/k"]', '牛群検定（成績表を読む道場）', '牛群検定成績表の読み方を、10段階で身につけます。体細胞数、乳成分、繁殖成績、検定日乳量などを、実際の成績表の形で読み取ります。別の日に2回合格すると「習得」になり、農場にも効果が出ます（乳房炎に早く気づく、受胎率が上がる、餌の無駄が減るなど）。'],
    ['a.tile[href="#farm/play"]', 'あそぶ', '畜産の場面を題材にしたミニゲーム8本です（クイズとは別）。何回でも遊べ、良い成績のときは1日3つまで、牧場に小さなごほうびが届きます。'],
    ['a.tile[href="#farm/consult"]', '農家からの相談', '1日1件、農家から相談が届きます。「聞かれた」のカードからの質問と、交付金・補給金・マルキンの計算（面積や価格、年度を変えて出題）があります。正しく答えると信頼度が上がり、答えたあとは練習としてもう1件ずつ続けられます。計算の相談は、経営シミュレーションに条件を読み込んで確かめられます。'],
    ['.scene', 'あなたの牧場', '真ん中が主役の牛です。子牛から育てて、分娩・搾乳へ進みます。育ち方は、毎日のお世話と学習の量で決まります。'],
    ['a[href="#farm/care"].big-btn, .card.small', '毎日のお世話', '1日1回、見回り・給餌・搾乳・清掃をします。選んだ時点では正誤は出ません。結果は、牛の体調や乳量、集乳車の評価に表れます。'],
    ...(sy ? [['#strelax', 'やる気と気分転換', '牧場主の「やる気」は5段階で、乳量に少し効きます。クイズの連続正解や子牛の誕生で上がり、トラブルで下がります。温泉・旅行・飲み会で回復できます。自分の絵を男性・女性から選ぶのもここです（絵が変わるだけです）。']] : []),
    ['a.tile[href="#farm/field"]', '圃場', '飼料作物を作ります。播種・施肥・収穫の時期と方法を自分で決めます。作業には機械が必要で、機械の大きさが圃場の枚数に合わないと、作業の質が落ちます。'],
    ['a.tile[href="#farm/feed"]', '飼料', '在庫を見て、買う飼料を決めます。自給飼料が足りない分は購入になり、価格はニュース（為替、海外の天候など）で動きます。'],
    ['a.tile[href="#farm/shop"]', '設備', '頭数に合わせて、牛舎や機械を整えます。同じ機械にも小型・中型・大型があり、規模に対して小さすぎると作業の質や乳量が下がり、大きすぎると維持費がかかります。中古は新品の6割で買えますが、故障しやすくなります。何が必要かは案内しません。足りないと、あとで問題が起きます。'],
    ['a.tile[href="#farm/maint"]', '保守・修理', '機械や設備は、点検しないと故障し、寿命が縮みます。業者の料金と待ち日数は、時期で変わります。'],
    ['a.tile[href="#farm/subsidy"]', '補助金', '設備の導入に補助を申請できます。要望調査、申請、交付決定、導入、実績報告まで、年度内に終える必要があります。予算には限りがあり、遅い申請は不採択になることがあります。'],
    ['a.tile[href="#farm/show"]', '共進会', '年4回。出品前の世話を自分で組み立てて出品するほか、ほかの牧場の牛を前後左右から見て、順位を予想する練習ができます。'],
    ['a.tile[href="#farm/swap"]', '交流', '牧場IDで、ほかの人の牧場と提携できます。提携した牧場とは、牛を預けたり譲ったりするほか、贈り物を送り合ったり、手伝いに行ったり、故障したときに機械を貸したりできます。'],
    ['a.tile[href="#farm/items"]', '持ち物', '道具やプレゼントのほか、できごとでしか手に入らない品（修了証、お守り、感謝の手紙など）がここに入ります。持っていると、あとのトラブルを防げるものもあります。'],
    ...(sy ? [[null, 'ニュースと暮らしのできごと', `牧場レベル${STORY.cfg().news.lv}からニュースが届き、お世話${STORY.cfg().life.start}日目から家族や地域のできごとが起きます。ニュースには「今のうちに備える」選択があり、当たるかどうかは後で分かります。できごとの選択も、選ぶ時点では結果を伏せています。数日から数十日あとに、「あの選択の結果」として届きます。安全講習など、小テストが付くものもあります。`]] : []),
    [null, 'お知らせカード', 'できごと、子牛の誕生、預託からの帰り、プレゼント、補助金の結果、レベルアップは、農場を開いたときに画面いっぱいのカードで知らせます。重なったときは1枚ずつ順に出ます。「くわしく見る」と出たものは、カードを閉じたあとに判断が必要です。'],
    ['.top a[href="#farm/set"]', '設定', '画面の右上の歯車のマークが設定です。牧場名、おやすみ届（出張や休暇のとき）、記録の引っ越しはここです。この案内も、設定からもう一度見られます。'],
    ['#reloadBtn', '読み直し', '歯車の左の丸い矢印を押すと、最新の内容に読み直します。ホーム画面に追加して使っているときの更新に使います。記録は消えません。'],
    [null, '始めましょう', 'まずは牧場名の登録と、今日のお世話から。上の「初めての1日」が順に案内します。']];
}
const TOUR_V = 3;   // 案内の版。内容を大きく変えたら上げる（前の版を見た人に「新しくなりました」を1回出す）
let tourSt = null;
function tourStart() {
  if (tourSt) tourEnd(); const steps = tourSteps().filter(x => !x[0] || document.querySelector(x[0]));
  const ov = document.createElement('div'); ov.className = 'tourov';
  ov.innerHTML = '<div class="tourhole"></div><div class="tourfinger">👆</div><div class="tourbox"><b class="tt"></b><p class="tx"></p><div class="row"><button class="btn" data-t="skip">スキップ</button><span class="tn"></span><button class="btn" data-t="back">' + (KIDS ? 'もどる' : '戻る') + '</button><button class="btn pri" data-t="next">次へ</button></div></div>';
  document.body.appendChild(ov); tourSt = { ov, steps, i: 0 };
  ov.querySelector('[data-t="skip"]').onclick = tourEnd;
  ov.querySelector('[data-t="back"]').onclick = () => { if (tourSt.i > 0) { tourSt.i--; tourShow(); } };
  ov.querySelector('[data-t="next"]').onclick = () => { if (tourSt.i >= steps.length - 1) tourEnd(); else { tourSt.i++; tourShow(); } };
  ov.querySelector('.tourhole').onclick = () => ov.querySelector('[data-t="next"]').click();
  window.addEventListener('hashchange', tourEnd, { once: true });
  tourShow();
}
function tourEnd() { if (!tourSt) return; tourSt.ov.remove(); tourSt = null; if (f && (!f.tour || f.tourV !== TOUR_V)) { f.tour = f.tour || today(); f.tourV = TOUR_V; A.save(); if (location.hash === '#farm' || !location.hash) viewHome(); } }
function tourNewCard() { return f.tour && (f.tourV || 1) < TOUR_V ? `<div class="card tutcard" id="tourNew"><b>🔰 画面の案内が新しくなりました</b><div class="small">${KIDS ? 'せっていは、右上の歯車のマークにうつりました。' : '設定は、画面の右上の歯車のマークに移りました。'}</div><div class="row" style="margin-top:6px"><button class="btn pri" id="tourNewGo">案内を見る</button><button class="btn" id="tourNewX">閉じる</button></div></div>` : ''; }
function tourShow() {
  const T = tourSt; if (!T) return; const [sel, title, text] = T.steps[T.i]; const ov = T.ov;
  const hole = ov.querySelector('.tourhole'), fg = ov.querySelector('.tourfinger'), box = ov.querySelector('.tourbox');
  ov.querySelector('.tt').textContent = title; ov.querySelector('.tx').textContent = text; ov.querySelector('.tn').textContent = `${T.i + 1}/${T.steps.length}`;
  ov.querySelector('[data-t="back"]').style.visibility = T.i ? '' : 'hidden'; ov.querySelector('[data-t="next"]').textContent = T.i >= T.steps.length - 1 ? (KIDS ? 'はじめる' : '始める') : '次へ';
  const el = sel && document.querySelector(sel); unfold(el);
  if (!el) { hole.style.cssText = 'left:50%;top:40%;width:0;height:0'; fg.style.display = 'none'; box.style.top = '50%'; box.style.bottom = ''; box.style.transform = 'translateY(-50%)'; return; }
  const fixed = !!el.closest('.tabs, .top'); if (!fixed) el.scrollIntoView({ block: 'center' });
  const place = () => { if (tourSt !== T) return; const r = el.getBoundingClientRect(); const p = 6; const vh = window.innerHeight;
    hole.style.cssText = `left:${r.left - p}px;top:${r.top - p}px;width:${r.width + p * 2}px;height:${r.height + p * 2}px`;
    fg.style.display = ''; const below = r.top + r.height / 2 < vh * 0.5;
    fg.style.left = (r.left + r.width / 2 - 18) + 'px'; fg.style.top = (below ? r.bottom + 2 : r.top - 44) + 'px'; fg.textContent = below ? '👆' : '👇';
    box.style.transform = ''; if (below) { box.style.top = Math.min(vh - 230, r.bottom + 50) + 'px'; box.style.bottom = ''; } else { box.style.top = ''; box.style.bottom = (vh - r.top + 52) + 'px'; } };
  setTimeout(place, fixed ? 0 : 60);
}
/* はじめての1日：操作の案内（何が正しいかは言わない）。3日目までに終えなければ自動で消える */
function tutSteps() {
  const t = f.tut || {};
  return [['name', '牧場の名前を登録する', '#farm/set', !!f.name], ['id', '自分の牧場IDを確認する', '#farm/set', !!t.id], ['care', '今日のお世話をする', '#farm/care', f.careDays >= 1], ['map', '全体図で牧場を' + (KIDS ? '見わたす' : '見渡す'), '#farm/map', !!t.map],
    ...(KIDS ? [] : [['feed', '飼料の画面で、在庫と買い方を見る', '#farm/feed', !!t.feed]]), ['show', '共進会を見学して、順位を予想する', '#farm/show', !!f.tutDone]];
}
function tutOn() { return !(f.tut && f.tut.done) && f.careDays <= 3 && !(f.tut && f.tut.skip); }
function tutMark(k) { if (!tutOn()) return; f.tut = f.tut || {}; if (!f.tut[k]) { f.tut[k] = 1; A.save(); } }
function tutCard() {
  if (!tutOn()) return '';
  const st = tutSteps(); const next = st.find(x => !x[3]);
  if (!next) { f.tut = Object.assign(f.tut || {}, { done: today() }); const got = giveItems({ 'helper-ticket': 1 }); A.save();
    return `<div class="card tutcard"><b>🔰 ${KIDS ? 'はじめて' : '初めて'}の1日が終わりました</b><div class="small">お祝いに「${esc(got)}」をもらいました（非売品）。これからは、毎日のお世話と学習で牧場を育てていきましょう。</div></div>`; }
  return `<div class="card tutcard"><b>🔰 ${KIDS ? 'はじめて' : '初めて'}の1日</b>　<span class="small muted">${st.filter(x => x[3]).length}/${st.length}</span>
    ${st.map(x => `<a class="tutrow ${x[3] ? 'ok' : x === next ? 'next' : ''}" href="${x[2]}">${x[3] ? '✅' : x === next ? '👉' : '⬜'} ${x[1]}</a>`).join('')}
    <div class="small muted" style="margin-top:4px">${next[0] === 'show' && f.careDays < 1 ? '' : ''}順番どおりでなくてもかまいません。<a href="#" id="tutskip">案内を閉じる</a></div></div>`;
}
/* はじめての人向け：最初のお世話のあと、共進会を見学できる（未経産の部・ポイントなし） */
function showTutOk() { return !f.tutDone && f.careDays >= 1; }   // 最初のお世話が終わったら、見学するまで出し続ける
function runWatch(L, tut) {
  const parity = tut ? 0 : rnd() < 0.6 ? 1 : 0; const n = L.n + 1; const farms = A.shuffle(SHOW_FARMS.slice());
  const all2 = Array.from({ length: n }, (_, i) => Object.assign(showRival(L.mu + gauss() * L.sd, parity, i), { farm: farms[i % farms.length] })).sort((a, b) => b.score - a.score);
  const idx = [...new Set([0, Math.floor((n - 1) / 4), Math.floor((n - 1) / 2), Math.floor((n - 1) * 3 / 4), n - 1])];
  const ents = A.shuffle(idx.map(i => all2[i])); ents.forEach((e, i) => { e.no = i + 1; });
  showRun = { tut: !!tut, watch: true, step: 'parade', L: L.label, cls: parity ? '経産の部' : '未経産の部', n, ents, truth: ents.slice().sort((a, b) => b.score - a.score).map(e => e.no), pick: [], sel: ents[0].no, view: 'L', res: null };
  A.save(); showStage(); window.scrollTo(0, 0);
}
const SHOW_VIEWS = [['L', '左から'], ['F', '前から'], ['R', '右から'], ['B', '後ろから']];
const SHOW_TIPS = {
  L: ['背線（背中の線）がまっすぐで強いか', '尻が腰角から坐骨へ、ゆるやかに下がっているか（坐骨が高いのは欠点）', '後ろ足の飛節の角度がほどよいか（曲がりすぎ＝曲飛、まっすぐすぎ＝直飛）', '乳房の底が飛節より上にあるか', '前乳房が腹になめらかについているか', '首が細く長く、体に深みがあるか'],
  F: ['胸の幅があるか', '前足がまっすぐ平行に立っているか（つま先が外を向くのは欠点）', '体に深みと幅があるか'],
  B: ['後乳房の付着が高く、幅が広いか', '乳房のまん中の溝（乳房の懸垂）がはっきりしているか', '乳頭が真下を向いているか', '飛節が内に寄っていないか（後ろ足が平行か）', '乳房の底が飛節より上にあるか'] };
SHOW_TIPS.R = SHOW_TIPS.L;
const SHOW_GOOD = { st: '体が大きく伸びがある', tl: '背線が強くまっすぐ', rp: '尻の角度がよい', dp: '体に深みがある', ag: '首が細く長く、鋭角性に富む', cw: '胸の幅が広い', ud: '乳房の底が高い', fa: '前乳房の付着が強い', rh: '後乳房の付着が高い', rw: '後乳房の幅が広い', cl: '乳房の懸垂が強い（溝がはっきり）', tp: '乳頭の配置がよい', hk: '後ろ足が平行でまっすぐ', ff: '前足がまっすぐ', lq: '飛節の角度がほどよい' };
const SHOW_BAD = { st: '体が小さめ', tl: '背線がゆるい', rp: '坐骨が高く、尻の角度がよくない', dp: '体の深みが足りない', ag: '首が太く、鋭角性に欠ける', cw: '胸の幅がせまい', ud: '乳房が深い（底が飛節に近い）', fa: '前乳房の付着が弱い', rh: '後乳房の付着が低い', rw: '後乳房の幅がせまい', cl: '乳房の懸垂が弱い（溝が浅い）', tp: '乳頭が外を向く', hk: '飛節が内に寄る', ff: '前足のつま先が外を向く', lq: '' };
function showComment(e) {
  const ks = Object.keys(SHOW_GOOD).filter(k => e.parity || !['ud', 'fa', 'rh', 'rw', 'cl', 'tp'].includes(k)).sort((a, b) => e.x[b] - e.x[a]);
  const best = ks.slice(0, 2).filter(k => e.x[k] >= 0.6).map(k => SHOW_GOOD[k]);
  const worst = ks.slice(-2).reverse().filter(k => e.x[k] < 0.62).map(k => k === 'lq' ? (e.x.ls > 0 ? '飛節が曲がりすぎ（曲飛）' : '飛節がまっすぐすぎ（直飛）') : SHOW_BAD[k]);
  const tgt = e.parity ? 3.375 : 3.125; const mgm = [];
  if (Math.abs(e.bcs - tgt) > 0.4) mgm.push(e.bcs > tgt ? '太りぎみ' : 'やせぎみ'); if (e.coat < 55) mgm.push('毛づやと汚れ'); if (e.hoof < 60) mgm.push('蹄の伸び');
  return `${best.length ? '長所：' + best.join('、') + '。' : ''}${worst.length ? '課題：' + worst.join('、') + '。' : ''}${mgm.length ? '管理：' + mgm.join('・') + '。' : ''}`;
}
const gr3 = v => v >= 80 ? '◎' : v >= 60 ? '○' : '△';
function showStage() {
  const R = showRun; const E = no => R.ents.find(e => e.no === no);
  const tag = e => `<b class="zk ${e.own ? 'own' : ''}">${e.no}</b>`;
  if (R.step === 'parade') {
    const still0 = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    V().innerHTML = `<h2>🏆 ${esc(R.L)} ${esc(R.cls)}</h2>
    ${asset('show-venue') ? `<div class="showban">${pic('show-venue', '', 'sbimg', '会場')}${asset(R.cls === '経産の部' ? 'show-walk' : 'show-walk-heifer') ? pic(R.cls === '経産の部' ? 'show-walk' : 'show-walk-heifer', '', 'sbwalk', '入場') : ''}</div>` : ''}
    ${R.noVideo ? `<div class="ring" id="ring">${pic('show-ring', '', 'ringbg', 'リング')}<span class="rjudge">${pic('judge', '🧑‍⚖️', 'rj', '審査員')}</span>
      ${R.ents.map(e => `<span class="rcow" data-no="${e.no}">${cowSvg(e, 'L')}${tag(e)}</span>`).join('')}</div>`
    : `<div class="ringv" id="ring"><video id="rv" src="${BASE}img/v/show-parade.mp4" poster="${BASE}img/v/show-parade.jpg" ${still0 ? '' : 'autoplay'} loop muted playsinline webkit-playsinline preload="auto"></video></div>
      <div class="jpick" style="pointer-events:none">${R.ents.map(e => `<span class="jp">${cowSvg(e, 'L')}${tag(e)}</span>`).join('')}</div>`}
    <div class="card small">${asset('show-truck') ? `<span style="float:right;width:84px;margin:0 0 4px 8px">${pic('show-truck', '', 'sbj', '')}</span>会場に着きました。` : ''}出品者が手綱で牛を引いて、リングの中をゆっくり歩き、決まった位置で止まって審査を待ちます。審査員は、歩く姿と立ち姿を${KIDS ? '見くらべ' : '見比べ'}て順位を決めます。<br>全${R.n}頭のうち、<b>${R.noVideo ? `ゼッケン${R.ents.map(e => e.no).join('・')}の5頭` : '上にならんだ5頭'}</b>${R.watch ? '' : `（${tag(E(R.sel))}が${esc(R.res.cow)}）`}を${KIDS ? 'くわしく' : '詳しく'}見て、順位を予想してみましょう。</div>
    <button class="btn pri block big-btn" id="nx">🔍 出品牛を${KIDS ? 'くわしく' : '詳しく'}見る</button>`;
    const rv = $('rv'); if (rv) { rv.onerror = () => { R.noVideo = true; showStage(); }; const pr = still0 ? null : rv.play(); if (pr && pr.catch) pr.catch(() => {}); }
    const ring = $('ring'); const cows = [...ring.querySelectorAll('.rcow')]; const t0 = performance.now();
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    const step = now => { if (!document.body.contains(ring)) return;
      cows.forEach((el, i) => { const a = (still ? 0 : (now - t0) / 9000) * Math.PI * 2 + i * Math.PI * 2 / cows.length; const sx = Math.cos(a), sy = Math.sin(a);
        el.style.left = (50 + sx * 23) + '%'; el.style.top = (66 + sy * 8) + '%'; el.style.zIndex = Math.round(50 + sy * 20);
        el.style.transform = `translate(-50%,-78%) scale(${(0.86 + sy * 0.14).toFixed(3)})`; el.firstElementChild.style.transform = sy < 0 ? 'scaleX(-1)' : ''; });
      if (!still) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    $('nx').onclick = () => { R.step = 'judge'; showStage(); };
    return;
  }
  if (R.step === 'judge') {
    const e = E(R.sel); const tgt = e.parity ? '3.25〜3.5' : '3.0〜3.25';
    V().innerHTML = `<h2>🔍 出品牛を見る</h2>
    <div class="row jchips">${R.ents.map(x => `<button class="btn ${x.no === R.sel ? 'pri' : ''}" data-e="${x.no}">${tag(x)}</button>`).join('')}</div>
    <div class="card jview"><div class="small"><b>ゼッケン${e.no}　${esc(e.name)}</b>${e.own ? '（あなたの牛）' : `　<span class="muted">${esc(e.farm)}</span>`}</div>
      <div class="jstage">${cowSvg(e, R.view)}</div>
      <div class="row jv">${SHOW_VIEWS.map(([k, l]) => `<button class="btn ${R.view === k ? 'pri' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="small">BCS ${e.bcs.toFixed(2)}<span class="muted">（目安 ${tgt}）</span>・毛づや ${gr3(e.coat)}・蹄 ${gr3(e.hoof)}・仕上げ ${'✨'.repeat(Math.min(4, e.prep)) || 'なし'}</div>
      ${e.parity ? '' : `<div class="small">未経産牛は乳房がまだ小さいので、乳器は血統の評価で見ます：<b>${gr3(50 + (e.t.udder || 0) * 20)}</b></div>`}
      <details class="small"><summary><b>${SHOW_VIEWS.find(v => v[0] === R.view)[1]}見るポイント</b></summary><ul style="margin:4px 0;padding-left:1.3em">${SHOW_TIPS[R.view].filter(t => e.parity || !/乳房|乳頭/.test(t)).map(t => `<li>${t}</li>`).join('')}</ul></details></div>
    <div class="card"><b>順位を予想する</b><div class="small muted">1位だと思う牛から順にタップします。配点は 体型50・管理30・当日の仕上げ20 です。</div>
      <div class="jpick">${R.ents.map(x => { const k = R.pick.indexOf(x.no); return `<button class="jp ${k >= 0 ? 'on' : ''}" data-pk="${x.no}">${cowSvg(x, 'L')}${tag(x)}${k >= 0 ? `<em>${k + 1}位</em>` : ''}</button>`; }).join('')}</div>
      <div class="row"><button class="btn" id="rs" ${R.pick.length ? '' : 'disabled'}>やり直す</button><button class="btn pri" id="ok" ${R.pick.length === R.ents.length ? '' : 'disabled'}>この予想で審査結果を見る</button></div>
      <button class="btn block" id="skip" style="margin-top:6px">予想しないで結果を見る</button></div>`;
    V().querySelectorAll('[data-e]').forEach(b => b.onclick = () => { R.sel = Number(b.dataset.e); keep(showStage); });
    V().querySelectorAll('[data-v]').forEach(b => b.onclick = () => { R.view = b.dataset.v; keep(showStage); });
    V().querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { const no = Number(b.dataset.pk); if (R.pick.includes(no)) R.pick = R.pick.filter(x => x !== no); else R.pick.push(no); R.sel = no; keep(showStage); });
    $('rs').onclick = () => { R.pick = []; keep(showStage); };
    $('ok').onclick = () => { R.step = 'result'; showStage(); };
    $('skip').onclick = () => { R.pick = []; R.step = 'result'; showStage(); };
    return;
  }
  if (R.watch && !R.done) { if (R.tut) f.tutDone = today(); else f.showWatch = showKey(); A.save(); }   // 見学は、結果を見たところで「参加した」とする
  R.done = true; const r = R.res; const hits = R.pick.length ? R.truth.filter((no, i) => R.pick[i] === no).length : 0;
  const bonus = R.pick.length && !R.tut ? hits * 2 + (hits === R.ents.length ? 5 : 0) : 0;
  if (bonus && !R.paid) { earn(bonus, '審査の予想'); R.paid = true; A.save(); }
  V().innerHTML = back('#farm/show', '共進会へ') + `<h2>${esc(R.L)} 審査結果${R.watch ? '（見学）' : ''}</h2>
  ${R.watch ? `<div class="card small">${asset('show-judge-mic') ? `<span style="float:right;width:72px;margin:0 0 4px 8px">${pic('show-judge-mic', '', 'sbj', '')}</span>` : ''}見学した${esc(R.cls)}（全${R.n}頭）の審査が終わりました。審査員の序列と講評を、自分の予想と${KIDS ? '見くらべ' : '見比べ'}ましょう。${R.tut ? '自分の牛が育成牛になると、未経産の部に出品できます。' : ''}</div>` : `<div class="card" style="text-align:center">${(k => asset(k) ? pic(k, '', 'sbres', '') : '')(r.p <= 1 ? 'show-champion' : r.p <= 3 ? 'show-photo' : 'show-sorry')}${pic(F.show.prizeImg[r.p], '🎀', 'spr lg', F.show.prizes[r.p])}<div class="big">${esc(F.show.prizes[r.p])}</div><div>${esc(r.cow)}・${r.rank}位 / ${R.n}頭・${r.score}点（+${F.show.prizeLp[r.p]}LP）</div>${r.gift ? `<div class="small" style="margin-top:4px">🎁 副賞：${esc(r.gift)}（非売品）</div>` : ''}</div>
  <div class="card small">${asset('show-judge-mic') ? `<span style="float:right;width:72px;margin:0 0 4px 8px">${pic('show-judge-mic', '', 'sbj', '')}</span>` : ''}<b>内訳</b><br>体型 ${Math.round(r.g)}・管理 ${Math.round(r.mg)}・当日の仕上げ ${Math.round(r.day)}<br><b>審査講評</b><br>${esc(r.cm)}</div>`}
  <h3>${KIDS ? 'くわしく' : '詳しく'}見た5頭の序列</h3>
  ${R.pick.length ? `<div class="card small">あなたの予想は <b>${hits}頭</b> の順位が当たりました${bonus ? `（+${bonus}LP）` : ''}。${hits === R.ents.length ? '完ぺきです。審査員と同じ目を持っています。' : hits >= 3 ? 'よく見えています。' : (KIDS ? '講評を読んで、もう一度 絵を見くらべてみましょう。' : '講評を読んで、もう一度 絵を見比べてみましょう。')}</div>` : ''}
  ${R.truth.map((no, i) => { const e = E(no); const pk = R.pick.indexOf(no); return `<div class="card jres ${e.own ? 'own' : ''}"><div class="jrl">${cowSvg(e, 'L')}</div><div class="small" style="flex:1"><b>${i + 1}位</b> ${tag(e)} ${esc(e.name)}${e.own ? '（あなたの牛）' : ''}　<b>${e.score}点</b>${R.pick.length ? `　<span class="${pk === i ? 'hit' : 'miss'}">予想 ${pk + 1}位${pk === i ? ' ⭕' : ''}</span>` : ''}<br><span class="muted">体型 ${Math.round(e.g)}・管理 ${Math.round(e.mg)}・仕上げ ${Math.round(e.day)}</span><br>${esc(showComment(e))}</div></div>`; }).join('')}
  <div class="row"><button class="btn" id="again">🔍 もう一度 絵を見る</button>${R.watch ? '' : '<a class="btn" href="#farm/card">記念カードを作る</a>'}</div>
  <a class="btn pri block" id="done" href="#farm">農場へ${KIDS ? 'もどる' : '戻る'}</a>`;
  $('again').onclick = () => { R.step = 'judge'; showStage(); };
  $('done').onclick = () => { showRun = null; };
}

/* ---------- LINEで送る ---------- */
function lineShare(text) {
  const url = 'https://line.me/R/share?text=' + encodeURIComponent(text);
  const w = window.open(url, '_blank'); if (!w) location.href = url;
}
function baseUrl() { return location.href.replace(/[#?].*$/, '').replace(/index\.html$/, ''); }
function sendIdText() {
  return `【牛指導マスター】\nプレゼント受け取り用の牧場IDです：${f.uid}`;
}
function giftBox() {
  return `<div class="card"><b>🎁 プレゼントを受け取る</b><p class="small">牧場ID <b style="font-family:ui-monospace,monospace">${esc(f.uid)}</b> を、贈ってくれる人にLINEで送ります。送り先はLINEで選べます。プレゼントは、アプリを開くと農場のいちばん上に届きます。</p>
  <div class="row"><button class="btn pri" id="sendLine">LINEで牧場IDを送る</button>${navigator.share ? '<button class="btn" id="sendOther">ほかのアプリで送る</button>' : ''}<button class="btn" id="cpid">IDをコピー</button></div></div>`;
}
function bindGiftBox() {
  const a = $('sendLine'); if (a) a.onclick = () => lineShare(sendIdText());
  const b = $('sendOther'); if (b) b.onclick = () => navigator.share({ text: sendIdText() }).catch(() => {});
  const c = $('cpid'); if (c) c.onclick = () => A.copy(f.uid);
}

/* ---------- プレゼント・研修会コードの読み込み（QR・画像・貼り付け） ---------- */
async function decodeAny(code) {
  const m = /(SHF1|SHC2|SHC1|SHT1)([zj]\.[A-Za-z0-9_-]+)/.exec(code || ''); if (!m) throw new Error('読み込めるコードではありません');
  if (m[1] !== 'SHT1') throw new Error('この形式は使えなくなりました。交流はオンラインで行えます（農場 →「🤝 提携する」）');
  return { kind: m[1], obj: await SH.decode('SH1' + m[2]), raw: m[0] };
}
/* 牧場ごとの鍵（オンライン交流のリクエストに署名する。秘密鍵は端末の中だけ） */
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const EC = { name: 'ECDSA', namedCurve: 'P-256' };
async function ensureKey() {
  if (f.key) return f.key;
  const kp = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  const pub = await crypto.subtle.exportKey('jwk', kp.publicKey); const priv = await crypto.subtle.exportKey('jwk', kp.privateKey);
  f.key = { x: pub.x, y: pub.y, d: priv.d }; A.save(); return f.key;
}
async function signText(t) {
  const k = await ensureKey();
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, d: k.d, ext: true }, EC, false, ['sign']);
  return b64u(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(t))));
}
async function readImage(file) {
  try {
    await loadJsQR(); const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
    const sc = Math.min(1, 1800 / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, cv.width, cv.height);
    const r = window.jsQR(x.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
    if (!r) throw new Error('画像からQRを読み取れませんでした。文字のコードを貼り付けてください');
    readCode(r.data);
  } catch (e) { $('res').innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}</p>`; }
}
/* 飼料・学習ポイントのプレゼント（プレゼントコードの stock と、はじめてのプレゼントで共通） */
function grantStock(g) {
  if (g.rough) { f.stock.roughQ = (f.stock.roughQ * f.stock.rough + (g.q || 0.8) * g.rough) / (f.stock.rough + g.rough); f.stock.rough += g.rough; }
  if (g.conc) f.stock.conc += g.conc;
  if (g.coat || g.hoof) all().forEach(c => { c.coat = clamp(c.coat + (g.coat || 0), 0, 100); c.hoof = clamp(c.hoof + (g.hoof || 0), 0, 100); });
  if (g.lp) earnPP(g.lp, 'プレゼント・景品');   // プレゼントで届くポイントは PP（学習ポイントと分けて数える）
}
/* はじめてのプレゼント（運営ファームから・1牧場1回・サーバーなし）。最初のお世話が済んでから農場トップに出す（はじめの案内の邪魔をしない） */
function welcomeOn() { return !!(F.welcome && !f.welcome && f.careDays >= 1 && !f.dead); }
function welcomeCard() {
  if (!welcomeOn()) return '';
  const w = F.welcome; const it = KIDS ? [w.lp ? `ポイント ${w.lp}` : '', w.rough || w.conc ? 'えさ' : ''].filter(Boolean).join(' と ')
    : [w.lp ? `プレゼントポイント ${w.lp}PP` : '', w.rough ? `粗飼料 ${w.rough}` : '', w.conc ? `配合飼料 ${w.conc}` : ''].filter(Boolean).join('・');
  return `<div class="card evcard evtop good major" id="welcome"><div class="evhead">${KIDS ? '🎁 プレゼントが とどいたよ！' : '🎁 プレゼントが届きました！'}</div><div class="evbody"><span style="font-size:44px">🎁</span><div><div class="evtitle">${esc(w.from || '運営ファーム')}${KIDS ? ' から' : 'より'}</div><div class="small">${esc(KIDS ? w.kidsMsg || w.msg || '' : w.msg || '')}</div><div class="small muted">${esc(it)}</div></div></div><div class="evgo"><button class="btn pri" id="welTake">${KIDS ? 'うけとる' : '受け取る'}</button></div></div>`;
}
function bindWelcome() {
  const b = $('welTake'); if (!b) return;
  b.onclick = () => {
    if (!welcomeOn()) return;
    const w = F.welcome; f.welcome = today();
    grantStock({ lp: w.lp || 0, rough: w.rough || 0, conc: w.conc || 0, q: w.q || 0.8 });
    f.msg.push(KIDS ? `🎁 ${w.from || '運営ファーム'}から、プレゼントを うけとりました` : `🎁 ${w.from || '運営ファーム'}からのプレゼントを受け取りました`); A.save(); viewHome();
  };
}
/* ---------- 肥育の体験プレゼント（ログイン3日以上・1牧場1回・サーバーなし）：data/farm.json の fatGift ---------- */
const fatGiftCfg = () => (fatOn() && F.fatGift) || null;
function fatGiftOn() { const g = fatGiftCfg(); return !!(g && !f.fatGift && !f.dead && f.careDays >= 1 && (f.loginDays || 0) >= (g.minLogin || 3)); }
function fatGiftCard() {
  const g = fatGiftCfg(); if (!g) return '';
  if (!fatGiftOn()) return '';
  const sr = sireById(g.cow.sire);
  return `<div class="card evcard evtop good major" id="fatGift"><div class="evhead">🎁 ログイン${g.minLogin || 3}日以上のプレゼントが届きました！</div><div class="evbody">${pic('fat-mid', '🐂', 'spr md', '肥育牛')}<div><div class="evtitle">🐂 肥育牛1頭と、1頭用の牛舎をプレゼントします</div><div class="small">${esc(g.from || '運営ファーム')}より：${esc(g.msg)}</div><div class="small muted">体験用の肥育牛1頭（${g.cow.month}か月齢・${g.cow.sex === 'M' ? '去勢' : 'めす'}・父 ${esc(sr ? sr.name : '')}）と、肥育牛舎（体験用・1頭）</div></div></div><div class="evgo"><button class="btn pri" id="fatGiftTake">受け取る</button></div></div>`;
}
function fatGiftTake() {
  if (!fatGiftOn()) return false;
  const g = fatGiftCfg(); const T = FT(); const o = g.cow; fatFill();
  f.fatGift = today();
  if (!f.fac['feedlot-s'] && !f.fac['feedlot-1']) f.fac['feedlot-1'] = today();
  const days = Math.round((o.month - 7) * 30.4 / F.time.farmDays);            // 素牛（7か月齢）で入れて、合う飼料で育ててきた、という状態にする
  const name = all().concat(f.fat.list).some(x => x.name === o.name) ? o.name + '2' : o.name;
  const c = { id: 'H' + (++f.fat.seq) + uid().slice(0, 4), name, sex: o.sex === 'M' ? 'M' : 'F', sire: o.sire, cc: null, weak: false, born: f.careDays - Math.ceil(o.month * 30.4 / F.time.farmDays), stage: 'mid', w: 0, okDays: days, days, va: o.va || 'mid', sick: [], cost: g.cost || 0, growOk: 0, growDays: 0,
    feed: 'bal', conc: 0, stA: 0, stB: 0, lost: 0, nSick: 0, vaAsk: 1, inDay: f.careDays - days, buy: g.buy || 0, gift: 1 };
  c.w = r1(fatStdW(fatMonth(c))); c.stage = fatStage(c).id; c.feed = fatStage(c).best;
  if (f.fat.list.length < fatCap()) { f.fat.list.push(c); f.msg.push(`🎁 体験用の肥育牛「${c.name}」と、肥育牛舎（体験用・1頭）を受け取りました。農場の「🐂 肥育牛舎」と、毎日のお世話で世話ができます`); }
  else { const lp = g.fullLp || 150; earnPP(lp, 'プレゼント・景品'); f.msg.push(`🎁 肥育牛舎がいっぱいだったので、体験用の肥育牛のかわりに${KIDS ? `ポイント${lp}` : `プレゼントポイント${lp}PP`}を受け取りました`); }
  A.save(); return true;
}
function bindFatGift() {
  const b = $('fatGiftTake'); if (b) b.onclick = () => { if (fatGiftTake()) viewHome(); };
}
/* ---------- お知らせカード：農場を開いたとき、新しく起きたことを全画面で1枚ずつ見せる ----------
   f.ann = { seen: [今も残っている「お知らせ済み」の key], lv: お知らせ済みの牧場Lv, q: [その場かぎりの知らせ（誕生・帰宅）] }
   残り続けるもの（できごと・ニュース・プレゼント）は「今ある key − seen」で、その場かぎりのものは q で、レベルは lv との差で決める。 */
const EV_BAD = ['neg', 'beast', 'social', 'family-neg', 'staff-neg'];
function evAnnounce(e) {   // できごとの見出し：announce があればそれ。なければ題名から文にする
  if (e.announce) return e.announce;
  const t = e.title || '';
  if (/(ました|ます|です)$/.test(t)) return t;
  if (/ている$/.test(t)) return t.replace(/ている$/, 'ています');
  if (/[れめきしけべせえ]た$/.test(t)) return t.replace(/た$/, 'ました');   // 「くれた」「決めた」「やってきた」「した」
  if (e.type === 'req') return KIDS ? `「${t}」の おねがいが来ました` : `「${t}」のお願いが来ました`;
  if (e.type === 'later') return KIDS ? `「${t}」の しらせが とどきました` : `「${t}」の知らせが届きました`;
  return KIDS ? `「${t}」が おきました` : `「${t}」が起きました`;
}
/* 変更点のお知らせ（data/farm.json の updates）：ログイン minLogin 日以上の人だけ、1回だけ。前の版を知らない（date より後に始めた）牧場と、子ども向けには出さない */
const updList = () => (KIDS || !f ? [] : (F.updates || []).filter(e => (f.loginDays || 0) >= (e.minLogin || 3) && !(f.created && f.created > e.date) && !(e.hide === 'et' && etOK())));
function annKeys() {   // 今、農場の画面に出ている（残り続ける）知らせ
  const out = [];
  updList().forEach(e => out.push({ key: 'upd:' + e.id, upd: 1, kick: '📣 アップデートのお知らせ', img: e.img, emoji: e.emoji || '📣', alt: '', head: e.head, sub: e.body || '', full: 1, list: e.list, need: 0, sel: '', tone: 'good' }));
  const p = f.ev && f.ev.pending; const e = p && F.events.find(x => x.id === p.id);
  if (e) { const mini = e.type === 'mini';
    out.push({ key: `ev:${p.id}:${p.d}`, kick: mini ? '📣 小さな' + (KIDS ? 'できごと' : '出来事') : (EV_BAD.includes(e.type) ? '⚠️ ' : '🎉 ') + (KIDS ? 'できごと' : '牧場の出来事'), img: e.img, emoji: e.emoji, alt: e.title, head: evAnnounce(e), sub: e.text, need: 1, sel: '.evcard[href="#farm/event"]', tone: EV_BAD.includes(e.type) ? 'bad' : 'good' }); }
  const sa = SY() && STORY.ann && STORY.ann(); if (sa) out.push(Object.assign({ need: 1, alt: sa.title, tone: 'news' }, sa));
  if (welcomeOn()) { const w = F.welcome; out.push({ key: 'welcome', kick: '🎁 プレゼント', img: 'ann-gift', emoji: '🎁', alt: 'プレゼント', head: KIDS ? 'プレゼントが とどきました' : 'プレゼントが届きました', sub: `${w.from || '運営ファーム'}${KIDS ? ' から' : 'より'}：${KIDS ? w.kidsMsg || w.msg || '' : w.msg || ''}`, need: 1, sel: '#welcome', tone: 'good' }); }
  if (fatGiftOn()) { const g = fatGiftCfg(); out.push({ key: 'fatgift', kick: '🎁 プレゼント', img: 'fat-mid', emoji: '🐂', alt: '肥育牛', head: '肥育牛と牛舎のプレゼント', sub: `ログイン${g.minLogin || 3}日以上のプレゼント：肥育牛1頭と、1頭用の牛舎が届きました`, need: 1, sel: '#fatGift', tone: 'good' }); }
  if (f.net && apiBase()) (f.net.gifts || []).forEach(g => { const it = giftItem(g) || {}; const o = giftOcc(g);
    out.push({ key: 'gift:' + g.id, kick: o ? `${o.emoji} ${o.label}` : '🎁 プレゼント', img: o && asset('occ-' + o.id) ? 'occ-' + o.id : it.img || 'ann-gift', emoji: (o && o.emoji) || it.emoji || '🎁', alt: (o && o.label) || it.label || 'プレゼント', head: KIDS ? 'プレゼントが とどきました' : (o && o.head) || 'プレゼントが届きました', sub: [giftWhat(g), g.m].filter(Boolean).join('：'), need: 1, sel: '[href="#farm/gift"].evtop', tone: 'good', occ: o ? o.id : '' }); });
  if (!showTutOk() && showWindow() && f.showWatch !== showKey()) out.push({ key: 'show:' + showKey(), kick: '🏆 共進会', img: 'show-venue', emoji: '🏆', alt: '共進会', head: KIDS ? '共進会が ひらかれます' : '共進会が開催されます', sub: KIDS ? '牛のコンテストです。見に行ってみましょう' : '牛を見て順位を予想したり、自分の牛を出品したりできます', need: 1, sel: 'a.showtop', tone: 'good' });
  levActive().forEach(e => out.push({ key: 'lev:' + e.id, kick: e.kick || '📣 お知らせ', img: e.img, emoji: e.emoji || '📣', alt: e.tag || '', head: e.head, sub: (e.body || '') + (rallyNote(e) ? '\n\n' + rallyNote(e) : ''), full: 1, rally: e.rally ? e.id : '', kuji: e.kuji ? e.id : '', flyer: !KIDS && Array.isArray(e.flyers) && e.flyers.length ? e.id : '', need: 0, sel: '', tone: 'good', occ: e.occ || '' }));
  if (!KIDS && F.pasture && F.subsidy && f.sub && f.sub.adv) out.push({ key: 'subadv:' + (f.sub.adv.fy || f.sub.adv.id || fyOf(fToday())), kick: '📝 補助金', img: 'advisor-stop', emoji: '🧑‍🌾', alt: '普及指導員', head: '普及指導員が補助金の件で来ました', sub: subAdvCfg().title || '', need: 1, sel: '.evcard[href="#farm/subsidy"]', tone: 'bad' });
  return out;
}
function annPush(o) { if (!f || !f.ann) return; o.id = 'q' + uid(); f.ann.q.push(o); f.ann.q = f.ann.q.slice(-20); }
function annQ(o) {   // その場かぎりの知らせ → カード
  if (o.k === 'sub') { const g = o.res === 'grant';
    return { key: o.id, kick: '📝 補助金', img: g ? 'sub-grant' : 'sub-reject', emoji: g ? '🎉' : '📄', alt: '補助金', head: g ? `補助金の交付決定が出ました` : o.res === 'cancel' ? '補助金が取り消しになりました' : '補助金は不採択になりました',
      sub: `${o.label}：${o.why}`, need: g ? 1 : 0, sel: g ? 'a.tile[href="#farm/subsidy"]' : '', tone: g ? 'good' : 'bad' }; }
  if (o.k === 'fat') return { key: o.id, kick: o.kick, img: o.img, emoji: o.emoji, alt: o.alt || '', head: o.head, sub: o.sub, need: o.need || 0, sel: o.sel || '', tone: o.tone || 'good' };
  const br = (F.breeds[o.breed] || {}).label || '';
  if (o.k === 'birth') return { key: o.id, kick: KIDS ? '🍼 あかちゃん誕生' : '🍼 子牛の誕生', img: 'birth', emoji: '🐮', alt: '子牛の誕生',
    head: o.sold ? `${o.dam}に子牛が生まれました` : `子牛の${o.name}が生まれました`,
    sub: o.sold ? (KIDS ? `おすの子牛は、子牛の市場に出しました（+${o.sold}LP）` : `雄の${br}の子牛は、子牛市場へ出荷しました（+${o.sold}LP）`) : o.hold ? (KIDS ? `お母さんは${o.dam}。でも牛舎がいっぱいです。どうするか決めましょう` : `母牛は${o.dam}。牛舎がいっぱいなので、行き先を決めてください`) : `${KIDS ? 'お母さん' : '母牛'}は${o.dam}。${o.sex === 'F' ? (KIDS ? 'めす' : '雌') : (KIDS ? 'おす' : '雄')}の${br}の子牛です`,
    need: o.hold ? 1 : 0, sel: o.hold ? `[data-hold="${o.cid}"]` : '', tone: 'good' };
  if (o.k === 'mail') { const bad = o.kind === 'bad';
    const head = bad ? `${o.name}の様子が気がかりです` : o.kind === 'good' ? `${o.name}について、うれしい知らせです` : o.kind === 'ai' ? `${o.name}に人工授精をしました` : o.kind === 'pg' ? `${o.name}の妊娠が確認できました` : o.kind === 'ng' ? `${o.name}は受胎していませんでした` : `${o.name}の様子が届きました`;
    return { key: o.id, kick: '📧 預け先からのたより', img: o.img, emoji: bad ? '⚠️' : '📧', alt: `${o.name}の写真`, head, sub: `${o.to}より：${o.text}${bad ? '　早めに連れて帰ることもできます。' : ''}`, need: bad ? 1 : 0, sel: bad ? `a.tile[href="${o.pub ? '#farm/pasture' : '#farm/swap/lend'}"]` : '', tone: bad ? 'bad' : 'good', photo: 1 }; }
  const ret = o.k === 'ret';
  return { key: o.id, kick: ret ? '🐄 牛が戻ってきました' : (KIDS ? '🚚 おかえりなさい' : '🚚 預託からの帰宅'), img: ret ? 'ann-cow-back' : 'pasture-home', emoji: '🐄', alt: '牛が帰ってきました',
    head: ret ? `${o.name}が牧場に戻ってきました` : KIDS ? `${o.name}が あずけ先から帰ってきました` : `${o.name}が預託から帰ってきました`,
    sub: (ret ? `${o.to}では受け取られませんでした。` : `${o.to}から帰ってきました。`) + (o.hold ? (KIDS ? '牛舎がいっぱいです。どうするか決めましょう' : '牛舎がいっぱいなので、行き先を決めてください') : ''),
    need: o.hold ? 1 : 0, sel: o.hold ? `[data-hold="${o.cid}"]` : '', tone: 'good' };
}
function annLevel(from, to) {   // 上がったレベルで使えるようになったもの
  const inR = x => x.lv > from && x.lv <= to;
  const un = F.shop.filter(s => !s.gift && !String(s.id).startsWith('dev-') && !(KIDS && s.kidsHide) && inR(s)).map(s => `${s.emoji || '🏗️'} ${s.label}`);
  if (!KIDS) F.sires.filter(s => !s.retired && inR(s)).forEach(s => un.push(`🧬 種雄牛 ${s.name}`));
  const nl = SY() && STORY.cfg() && STORY.cfg().news && STORY.cfg().news.lv; if (nl && nl > from && nl <= to) un.push('📰 ニュースが届くようになります');
  return { key: 'lv:' + to, lvup: 1, kick: KIDS ? '🎊 レベルアップ！' : '🎊 レベルアップ', img: 'levelup', emoji: '🎉', alt: 'レベルアップ', head: `牧場レベル ${to} になりました！`,
    sub: un.length ? (KIDS ? 'あたらしく えらべるようになったもの' : '新しく使えるようになったもの') : (KIDS ? 'これからも 牛をだいじに育てましょう' : 'これからも牧場を育てていきましょう'), list: un.slice(0, 6), more: Math.max(0, un.length - 6), lv: to, tone: 'lv' };
}
function annCollect() {
  const A2 = f.ann; const ks = annKeys();
  A2.seen = A2.seen.filter(k => ks.some(x => x.key === k));   // 片づいた知らせは忘れる（同じものがまた来たら、また出す）
  const lv = farmLv(); if (lv < A2.lv) A2.lv = lv;
  const out = A2.q.map(annQ).concat(ks.filter(x => !A2.seen.includes(x.key)));
  if (lv > A2.lv) out.push(annLevel(A2.lv, lv));
  return out;
}
const annOff = () => LOCALHOST && (/[?&]noannounce=1/.test(location.search) || localStorage.getItem('farm.noannounce') === '1');   // 開発用（localhost だけ）：古いテストのためにカードを止める
let ann = null;   // { list, i, el, t0, prevOverflow }
function annRun() {
  if (!f || !f.ann || f.dead || annOff()) return;
  if (document.getElementById('agree') || (!f.tour && f.careDays === 0)) return;   // 同意画面・はじめての案内の最中は出さない
  const list = annCollect(); if (!list.length) return;
  if (ann) { list.forEach(x => { if (!ann.list.some(y => y.key === x.key)) ann.list.push(x); }); annDraw(); return; }
  ann = { list, i: 0, el: null, prevOverflow: document.body.style.overflow };
  const el = document.createElement('div'); el.className = 'annov'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'annh');
  document.body.appendChild(el); ann.el = el; document.body.style.overflow = 'hidden';
  el.addEventListener('click', ev => { if (ev.target.closest && ev.target.closest('.rally, .flyers, .kuji')) return; ev.preventDefault(); annNext(); });   // スタンプラリーの欄（入力・リンク）は押しても次へ進まない
  el.addEventListener('keydown', ev => { if (ev.target.closest && ev.target.closest('.rally, .flyers, .kuji') && ev.key !== 'Escape') return; if (ev.key === 'Escape') { ev.preventDefault(); annNext(); } else if (ev.key === 'Tab') { ev.preventDefault(); const b = el.querySelector('.annbtn'); if (b) b.focus(); } });
  annDraw();
}
function annDraw() {
  if (!ann) return; const x = ann.list[ann.i]; const n = ann.list.length; const last = ann.i >= n - 1;
  const label = x.need ? 'くわしく見る' : last ? 'OK' : (KIDS ? 'つぎへ' : '次へ');
  const conf = x.lvup ? `<div class="annconf" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 7) * 0.18}s;--c:${['#e0b84a', '#c0604c', '#2f5d3a', '#1f4e79', '#f29bb5', '#8fcf9c'][i % 6]}"></i>`).join('')}</div>` : '';
  ann.el.className = `annov t-${x.tone || 'good'}${x.lvup ? ' lvup' : ''}${x.occ ? ' occ occ-' + x.occ : ''}`;
  ann.el.innerHTML = `${conf}<div class="annbox">
    <div class="annkick">${esc(x.kick || '')}</div>
    <div class="annpic"${x.flyer ? ' style="display:none"' : ''}>${pic(x.img, x.emoji, 'annimg', x.alt || '')}</div>
    ${x.flyer ? (() => { const e = levList().find(y => y.id === x.flyer); return e ? flyerRow(e, true) : ''; })() : ''}
    <h2 class="annh" id="annh">${esc(x.head)}</h2>
    ${x.sub ? `<p class="annsub${x.full ? ' full' : ''}">${esc(x.sub)}</p>` : ''}
    ${x.rally ? (() => { const e = levList().find(y => y.id === x.rally); return e ? rallyBox(e) : ''; })() : ''}
    ${x.kuji ? (() => { const e = levList().find(y => y.id === x.kuji); return e ? kujiBox(e) : ''; })() : ''}
    ${x.list && x.list.length ? `<ul class="annul">${x.list.map(s => `<li>${esc(s)}</li>`).join('')}${x.more ? `<li class="muted">ほか ${x.more}件</li>` : ''}</ul>` : ''}
    <div class="annfoot">${n > 1 ? `<span class="anncnt" aria-label="${n}件中${ann.i + 1}件目">${ann.i + 1} / ${n}</span>` : ''}<button type="button" class="btn pri block annbtn">${label}</button></div></div>`;
  ann.t0 = Date.now();
  const b = ann.el.querySelector('.annbtn'); if (b) b.focus({ preventScroll: true });
}
function annMark(x) {
  const A2 = f.ann;
  if (x.lvup) A2.lv = Math.max(A2.lv, x.lv);
  else if (x.key.startsWith('q')) A2.q = A2.q.filter(o => o.id !== x.key);
  else if (!A2.seen.includes(x.key)) A2.seen.push(x.key);
}
function annNext() {
  if (!ann || Date.now() - ann.t0 < 250) return;   // 続けて押しても、次のカードを読み飛ばさないように
  annMark(ann.list[ann.i]); A.save();
  if (ann.i < ann.list.length - 1) { ann.i++; annDraw(); return; }
  const need = ann.list.find(x => x.need && x.sel);
  annClose();
  const el = need && V().querySelector(need.sel);
  if (el) { unfold(el); if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); el.classList.add('annhl'); if (!el.hasAttribute('tabindex') && el.tagName !== 'A') el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); setTimeout(() => el.classList.remove('annhl'), 2600); }
}
function annClose() {   // 途中で閉じた（ほかの画面へ移った）ときは、まだ見ていないカードは次に農場を開いたときに出る
  if (!ann) return; ann.el.remove(); document.body.style.overflow = ann.prevOverflow || ''; ann = null;
}
window.addEventListener('hashchange', () => { if (ann && !/^#farm\/?$/.test(location.hash || '#farm')) annClose(); });
let swapIn = null;
function viewGift(code) {
  giftRefresh();
  /* コードを手で読み込む欄は、リンクやQRからコードつきで開いたときだけ出す（ふだんのプレゼントは運営から直接届くため）。欄そのものは残してあり、研修会などで使うときは下の hidden を外せば戻る */
  V().innerHTML = back() + `<h2>🎁 プレゼント</h2>
  ${giftBox()}
  ${(f.net && f.net.gifts || []).length ? `<div class="card"><b>🎁 届いているプレゼント（${f.net.gifts.length}件）</b>${f.net.gifts.map((g, i) => { const o = giftOcc(g); return `<div class="row${o ? ' occ occ-' + o.id : ''}" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0">${giftPic(g, 'spr md')}<div style="flex:1;min-width:0" class="small">${o ? `<span class="badge">${o.emoji} ${esc(o.label)}</span><br>` : ''}<b>${esc(giftWhat(g))}</b><br>${esc(g.m || '')}</div><button class="btn pri" data-gin="${i}">開く</button></div>`; }).join('')}</div>` : ''}
  ${!code && !(f.net && f.net.gifts || []).length ? '<div class="card small muted" id="nogift">いま届いているプレゼントはありません。</div>' : ''}
  <div class="card" id="codebox" ${code ? '' : 'hidden'}><b>届いたコードを読み込む</b>
    <div class="row" style="margin-top:6px"><button class="btn pri" id="cam">📷 カメラ</button><label class="btn">🖼 画像から<input type="file" id="imgPick" accept="image/*" hidden></label></div>
    <video id="vid" playsinline muted style="width:100%;display:none;border-radius:8px;margin-top:6px"></video><canvas id="cv" hidden></canvas>
    <textarea id="pc" rows="2" placeholder="または、届いた文字をそのまま貼り付け" style="margin-top:6px"></textarea><button class="btn block" id="rd" style="margin-top:6px">読み込む</button></div>
  <div id="res"></div>
  <p class="muted small">ほかの牧場との提携・牛の預け合いは、オンラインで行います（農場 →「🤝 提携する」）。</p>`;
  $('rd').onclick = () => readCode($('pc').value);
  $('cam').onclick = startCam;
  $('imgPick').onchange = e => { const fl = e.target.files[0]; if (fl) readImage(fl); };
  V().querySelectorAll('[data-gin]').forEach(b => b.onclick = () => { const g = f.net.gifts[+b.dataset.gin]; swapIn = { kind: 'SHT1', obj: g, raw: 'srv:' + g.id, srv: g.id }; showIn(); const r = $('res'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); });
  bindGiftBox();
  if (code) {
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    if (!standalone) $('res').insertAdjacentHTML('beforebegin', `<div class="say small" style="margin:8px 0">ホーム画面のアイコンからこのアプリを使っている場合、読み込みはアプリ側でしてください（ブラウザとアプリは記録が別です）。<br>下のボタンでコードをコピー → アプリの「農場 → 設定 → プレゼント・研修会コード」に貼り付けて「読み込む」。</div><button class="btn block" id="cpcode">コードをコピー</button>`);
    const cc = $('cpcode'); if (cc) cc.onclick = () => A.copy(decodeURIComponent(code));
    readCode(decodeURIComponent(code)); return;
  }
  if (swapIn) showIn();
}
async function loadJsQR() {
  if (window.jsQR) return;
  await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = BASE + 'vendor/jsQR.js'; s.onload = ok; s.onerror = ng; document.head.appendChild(s); });
}
let camStream = null;
async function startCam() {
  try {
    await loadJsQR();
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('vid'); v.srcObject = camStream; v.style.display = 'block'; await v.play();
    const cv = $('cv'); const ctx = cv.getContext('2d', { willReadFrequently: true });
    const loop = () => {
      if (!camStream || !document.body.contains(v)) return stopCam();
      if (v.readyState >= 2) {
        cv.width = v.videoWidth; cv.height = v.videoHeight; ctx.drawImage(v, 0, 0);
        const r = window.jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
        if (r && /SH(F1|C2|C1|T1)/.test(r.data)) { stopCam(); v.style.display = 'none'; readCode(r.data); return; }
      }
      requestAnimationFrame(loop);
    };
    loop();
  } catch (e) { A.toast('カメラを使えません。コードの貼り付けで読み込んでください'); }
}
function stopCam() { if (camStream) camStream.getTracks().forEach(t => t.stop()); camStream = null; }
async function readCode(code) {
  try { swapIn = await decodeAny(code); showIn(); const r = $('res'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); } catch (e) { swapIn = null; $('res').innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}</p>`; }
}
async function showIn() {
  const { obj, raw } = swapIn; const el = $('res'); if (!el) return;
  const key = today() + ':' + hash(raw);
  const used = !!f.codes[key];
  const gift = giftItem(obj);
  if (gift) {
    const ok = await SH.giftVerify(obj, F.giftPub);
    const bad = !ok ? 'このコードは正しくありません（発行用キーで作られたものではないか、書き換えられています）'
      : (F.revokedGifts || []).includes(obj.id) ? 'このコードは使えなくなりました（贈った人に新しいコードを頼んでください）'
      : obj.exp && today() > obj.exp ? `受け取り期限（${obj.exp}）を過ぎています`
      : obj.to && obj.to !== '*' && obj.to !== f.uid ? 'このプレゼントは別の牧場あてです（牧場IDが違います）'
      : obj.fr && !giftDateOk(obj) ? `このプレゼントは ${obj.fr} から受け取れます`
      : obj.c && !giftCondOk(obj) ? `このプレゼントは、条件（${giftCondLabel(obj.c) || '不明'}）を満たすと受け取れます`
      : (f.giftIds || []).includes(obj.id) ? 'このプレゼントは受け取り済みです' : '';
    if (bad) { el.innerHTML = `<div class="card small" style="color:var(--red)">${esc(bad)}</div>`; return; }
    const have = gift.kind === 'fac' && !!f.fac[gift.id];
    const grantNote = gift.kind === 'grant' ? `<p class="small">届く設備：${(gift.facs || gift.fac || []).map(id => esc((F.shop.find(x => x.id === id) || {}).label || id) + (f.fac[id] ? '（持っているのでプレゼントポイントに換算）' : '')).join('、')}</p>` : '';
    const oc = giftOcc(obj);
    el.innerHTML = `<div class="card${oc ? ' occ occ-' + oc.id : ''}" style="text-align:center">${oc ? `<p class="occHead">${oc.emoji} ${esc(oc.label)}</p>` : ''}${giftPic(obj, 'spr lg')}<h3>${oc ? oc.emoji : '🎁'} ${esc(giftWhat(obj))}</h3>
    <p class="small">${esc(obj.m || '')}</p>${gift.desc ? `<p class="small muted">${esc(gift.desc)}</p>` : ''}${obj.pp && !KIDS ? `<p class="small">🎁 <b>${esc(giftPtLabel(obj.pp))}</b>：学習ポイントと同じように設備の購入などに使えます（学習ポイントとは別に数え、支払いではこちらから先に使います）</p>` : ''}${grantNote}${obj.exp ? `<p class="small muted">受け取り期限：${esc(obj.exp)}</p>` : ''}
    <button class="btn pri block" id="ap" ${have ? 'disabled' : ''}>${have ? '受け取り済みです' : '受け取る'}</button></div>`;
    const ap = $('ap'); if (ap) ap.onclick = async () => {
      if (swapIn.srv) { ap.disabled = true; try { await api('/v1/gift/take', { id: obj.id }); } catch (e) { ap.disabled = false; A.toast(e.message || '受け取れませんでした'); return; } f.net.giftsRaw = (f.net.giftsRaw || []).filter(g => g.id !== obj.id); f.net.gifts = (f.net.gifts || []).filter(g => g.id !== obj.id); NET.at = 0; }
      f.giftIds = (f.giftIds || []).concat(obj.id || '');
      const ppN = Math.max(0, Math.min(100000, Math.floor(+obj.pp || 0)));
      if (ppN) earnPP(ppN, 'プレゼント・景品');
      if (gift.kind === 'pt') { /* ポイントだけ */ }
      else if (gift.kind === 'stock') grantStock(gift.grant || {});
      else if (gift.kind === 'item') {
        Object.entries(gift.items || {}).forEach(([k, n]) => { f.items[k] = (f.items[k] || 0) + n; });
        if (gift.grantLp) earnPP(gift.grantLp, 'プレゼント・景品');
      } else if (gift.kind === 'grant') {
        let back = 0;
        (gift.facs || gift.fac || []).forEach(id => { const it = F.shop.find(x => x.id === id); if (f.fac[id]) back += Math.round((it ? it.cost : 0) * 0.5); else f.fac[id] = today(); });
        if (back) { earnPP(back, 'プレゼント・景品'); f.msg.push(`すでに持っている設備は、プレゼントポイント${back}PPに換算しました`); }
      } else if (gift.kind === 'cows') {
        let sold = 0;
        (gift.cows || []).forEach(o => {
          if (!gift.over && all().length >= cap()) { sold += F.sell.heifer; return; }
          const t = o.good ? Object.fromEntries(F.traits.map(([k]) => [k, 1])) : undefined;
          let c;
          if (o.st === 'preg') { c = heiferPreg(o.name, 14); c.breed = o.breed; if (t) c.t = t; }
          else if (o.st === 'cow') c = newCow(Object.assign({ name: o.name, breed: o.breed, age: F.time.breedAge + F.time.gestation + 20, parity: 1, dim: 20, calv: [f.careDays - 20] }, t ? { t } : {}));
          else c = newCow(Object.assign({ name: o.name, breed: o.breed, age: 3, born: today() }, t ? { t } : {}));
          if (all().some(x => x.name === c.name)) c.name += '2';
          f.herd.push(c); f.names[c.id] = c.name; if (!f.seen.breeds.includes(o.breed)) f.seen.breeds.push(o.breed);
        });
        if (sold) { earnPP(sold, 'プレゼント・景品'); f.msg.push(`牛舎がいっぱいだったので、入りきらない牛は家畜市場で売り、プレゼントポイント${sold}PPにしました`); }
      } else if (gift.kind === 'sire') {
        if (!sireById(gift.sire.id)) f.sires.unshift(Object.assign({ from: '寄付記念' }, gift.sire));
        f.names[gift.sire.id] = gift.sire.name;
      } else f.fac[gift.id] = today();
      if (gift.kind !== 'pt') f.gifts = (f.gifts || []).concat({ id: gift.id, d: today() });
      if (ppN) f.ppLog = (f.ppLog || []).concat({ d: today(), n: ppN, oc: obj.oc || '' }).slice(-100);
      f.msg.push(`${oc ? oc.emoji : '🎁'} ${giftWhat(obj)}が牧場に届きました`); A.save(); swapIn = null; location.hash = '#farm';
    };
    return;
  }
  el.innerHTML = `<div class="card">${pic('seminar', '🎓', 'spr md')}<b>${esc(obj.n || '研修会')}</b><p class="small">${obj.lp ? `支援 ${obj.lp}LP・` : ''}${obj.s ? `限定種雄牛「${esc(obj.s.name)}」・` : ''}${obj.cat ? `テーマ「${esc(A.catLabel(obj.cat))}」の出題` : ''}</p>
  <button class="btn pri block" id="ap" ${used ? 'disabled' : ''}>${used ? '今日は受け取り済み' : '受け取る'}</button></div>`;
  const ap = $('ap'); if (ap) ap.onclick = () => {
    f.codes[key] = 1; if (obj.lp) earn(Math.min(100, obj.lp));
    if (obj.s && !sireById(obj.s.id)) f.sires.push(Object.assign({ price: 5, lv: 1, breed: 'hol', from: obj.n || '研修会', t: {} }, obj.s));
    A.save(); swapIn = null;
    if (obj.cat) A.startCat(obj.cat); else { A.toast('受け取りました'); location.hash = '#farm'; }
  };
}

/* ---------- オンライン交流（worker/ の API。FARM_DESIGN.md 12.7） ---------- */
const LOCALHOST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
function apiBase() {
  let u = F.api || '';
  if (LOCALHOST) {     // 開発用：localhost で開いたときだけ上書きできる（公開サイトでは無視）
    try { const q = new URLSearchParams(location.search).get('api'); if (q) localStorage.setItem('shiryo.api', q); u = localStorage.getItem('shiryo.api') || u; } catch (e) { /* なし */ }
  }
  return String(u).replace(/\/+$/, '');
}
const NET = { data: null, at: 0, off: 0, busy: null };
const ymd = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function netDown() { const e = new Error((KIDS ? 'いま' : '今') + 'は通信できません。電波のよい所で、もう一度開いてください。'); e.code = 'net'; return e; }
async function api(path, body) {
  const base = apiBase(); if (!base) throw new Error('オンライン交流は準備中です');
  return apiAt(base, path, body);
}
/* 署名つきで POST する（牛マスのサーバーと、お隣さん連動のいちマスのサーバーで共通。hdr はアプリの記号など） */
async function apiAt(base, path, body, hdr) {
  if (navigator.onLine === false) throw netDown();
  const txt = JSON.stringify(body || {});
  for (let i = 0; i < 2; i++) {
    const t = String(Date.now() + NET.off);
    const sig = await signText(`POST\n${path}\n${t}\n${txt}`);
    const ac = typeof AbortController === 'function' ? new AbortController() : null; const tm = ac && setTimeout(() => ac.abort(), 12000);
    let r, j;
    try { r = await fetch(base + path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'X-Farm-Id': f.uid, 'X-Farm-Time': t, 'X-Farm-Sig': sig }, hdr || {}), body: txt, signal: ac ? ac.signal : undefined, cache: 'no-store' }); j = await r.json(); }
    catch (e) { throw netDown(); } finally { if (tm) clearTimeout(tm); }
    if (j && typeof j.now === 'number') NET.off = j.now - Date.now();     // 端末の時計がずれていても通るように
    if (j && j.error === 'time' && i === 0) continue;
    if (!j || !j.ok) { const e = new Error((j && j.msg) || 'うまくいきませんでした'); e.code = (j && j.error) || 'err'; e.data = j || null; throw e; }
    return j;
  }
  throw new Error('端末の時刻を確かめてください');
}
const profile = k => ({ n: (f.name || 'わたしの牧場').slice(0, 20), lv: farmLv(), ti: title().slice(0, 20), x: k.x, y: k.y });
/* 利用状況（運営者がアプリの使われ方を知るため。牧場IDごと・回数と数値だけ）。
   送らないもの：牧場名・どの問題をまちがえたか・問題のID・メモ・検索で見つからなかった質問・所属などの自由記述。子ども用では送らない */
function usage() {
  const s = S(); const byId = {}; (D.quiz && D.quiz.items || []).forEach(x => { byId[x.id] = x.cat; });
  let qn = 0, qc = 0, qd = 0; const cat = {};
  Object.entries(s.quiz || {}).forEach(([id, r]) => {
    if (!r) return; const n = Math.max(0, Math.floor(r.n || 0)), c = Math.min(n, Math.max(0, Math.floor(r.c || 0))); if (!n) return;
    qn += n; qc += c; qd++;
    const k = byId[id]; if (k && /^[a-z]{2,16}$/.test(k)) { const a = cat[k] || (cat[k] = [0, 0]); a[0] += n; a[1] += c; }
  });
  const k = s.kentei || {}; const g = {};
  Object.entries(s.games || {}).forEach(([id, x]) => { if (/^[a-z]{2,12}$/.test(id) && x && Object.keys(g).length < 8) g[id] = Math.max(0, Math.floor(x.plays || 0)); });
  // 道場ごとの [回答数, 正解数, 合格したレベル数, 全レベル数]。クイズの回答数（qn）には入っていない
  const djo = (o, mx, ps) => { const n = Math.max(0, Math.floor((o && o.n) || 0)); return [n, Math.min(n, Math.max(0, Math.floor((o && o.ok) || 0))), Math.min(mx, ps), mx]; };
  const psN = p => Object.values(p || {}).filter(x => (x && typeof x === 'object' ? x.n : x) >= 1).length;
  const bk = s.boki || {}, ju = s.jusei || {}, kf = s.kofu || {};
  const dj = { kentei: djo(k, 15, psN(k.pass) + psN(k.adv)), boki: djo(bk, 12, psN(bk.pass)), jusei: djo(ju, 13, psN(ju.pass)), kofu: djo(kf, 10, psN(kf.pass)) };
  return { d: today(), dj, ld: Math.floor(f.loginDays || 1), cd: Math.floor(f.careDays || 0), lv: farmLv(), lp: Math.max(0, Math.round(f.lp || 0)), db: Math.max(0, Math.round(f.debt || 0)),
    qn, qc, qd, ss: (s.sessions || []).length, cat: Object.fromEntries(Object.entries(cat).slice(0, 24)), g,
    kl: Math.min(10, Object.values(k.pass || {}).filter(x => x && x.n >= 2).length), ka: Math.min(5, Object.values(k.adv || {}).filter(x => x && x.n >= 1).length) };
}
const syncBody = k => KIDS ? { p: profile(k) } : Object.assign({ p: profile(k), u: usage() }, window.KOURYU ? { x: KOURYU.ext() } : {});
/* 牛のデータは必要な項目だけ送る */
const cowCard = c => ({ id: c.id, n: String(c.name || '').slice(0, 20), b: c.breed, t: c.t, a: c.anc || {}, st: stageOf(c), p: String(c.prize || '').slice(0, 30), pa: c.parity || 0, lk: c.look || 0, ag: Math.round(c.age || 0), f: c.F || 0, bc: c.bcs, sr: typeof c.sire === 'string' ? c.sire : '', dm: typeof c.dam === 'string' ? c.dam : '' });
function cowFromCard(c, fromName) {
  const nc = newCow({ id: c.id, name: c.n, breed: c.b, sex: 'F', t: c.t, anc: c.a || {}, parity: c.pa || 0, age: c.ag || 60, F: c.f || 0, bcs: c.bc || 3.25, look: c.lk || 1, sire: c.sr || undefined, dam: c.dm || undefined, from: fromName });
  if (nc.parity >= 1) { nc.dim = 12; nc.calv = [f.careDays - 12]; }
  return nc;
}
/* 同期：農場トップ（1分に1回まで）と交流画面を開いたときだけ。ポーリングはしない */
function sync(force) {
  if (!apiBase()) return Promise.resolve(null);
  if (!force && NET.data && Date.now() - NET.at < 60000) return Promise.resolve(NET.data);
  if (NET.busy) return NET.busy;
  NET.busy = (async () => {
    try {
      const k = await ensureKey(); let d;
      try { d = await api('/v1/sync', syncBody(k)); }
      catch (e) {
        if (e.code !== 'taken' || f.reg) throw e;
        f.uid = uid() + uid().slice(0, 2); A.save();      // まだ登録前で、IDがほかの牧場と重なったときだけ作り直す
        d = await api('/v1/sync', syncBody(k));
      }
      f.reg = 1;
      if (f.linkMig && f.linkMig.ids.length) d = await migrateLinks(d);
      await afterSync(d);
      NET.data = d; NET.at = Date.now();
      backupSend();
      return d;
    } finally { NET.busy = null; }
  })();
  return NET.busy;
}
/* カード時代の提携牧場は、初回同期で相手への申し込みとして送る（相手も送れば成立） */
async function migrateLinks(d) {
  const known = new Set([...d.partners, ...d.reqOut].map(p => p.id));
  const inIds = new Set(d.reqIn.map(p => p.id));
  let ids = f.linkMig.ids.filter(id => !known.has(id)); let changed = false;
  for (let i = 0; i < ids.length && i < 32; i += 8) {
    const r = await api('/v1/link/request', { ids: ids.slice(i, i + 8) });
    Object.entries(r.res || {}).forEach(([id, st]) => { if (st !== 'nf' && st !== 'retry') { ids = ids.map(x => x === id ? null : x); changed = true; } });
  }
  ids.forEach(id => { if (id && inIds.has(id)) changed = true; });
  f.linkMig.ids = ids.filter(Boolean);
  if (!f.linkMig.ids.length || today() > f.linkMig.until) delete f.linkMig;
  A.save();
  return changed ? api('/v1/sync', {}) : d;
}
/* 牧場の控え（引き継ぎに失敗したときに運営が戻せるように）：1日1回。鍵とメモは送らない。子ども用では送らない */
async function backupSend() {
  if (KIDS || !f.reg || f.bkDay === today()) return;
  try {
    const s = JSON.parse(JSON.stringify(S()));
    if (s.farm) delete s.farm.key;
    (s.take || []).forEach(t => { t.memo = ''; });
    const code = await SH.encode({ at: new Date().toISOString(), s, bk: 1 });
    if (code.length > 880000) return;
    await api('/v1/backup/put', { d: code });
    f.bkDay = today(); A.save();
  } catch (e) { /* 送れなければ次の同期で */ }
}
/* 運営が用意した復元を受け取る：元の牧場IDがこの端末に付け替わり、控えで上書きする */
async function restoreClaim() {
  const r = await api('/v1/backup/claim', {});
  const obj = await SH.decode(r.data); const s = obj && obj.s;
  if (!s || !s.farm) throw new Error('控えの中身が読めません');
  s.farm.key = f.key; s.farm.uid = r.id; s.farm.reg = 1; s.farm.bkDay = today();
  localStorage.setItem('shiryo.v1', JSON.stringify(s));
  location.hash = '#farm'; location.reload();
}
async function afterSync(d) {
  if (KIDS) {   // ほかの牧場から届く名前に、使えない言葉があれば伏せ字にする
    [d.partners, d.reqIn, d.reqOut].forEach(L => (L || []).forEach(p => { if (p.n) p.n = kidsMask(p.n); }));
    (d.inbox || []).forEach(it => { if (it.fn) it.fn = kidsMask(it.fn); if (it.cow && it.cow.n) it.cow.n = kidsMask(it.cow.n); });
    (d.sent || []).forEach(x => { if (x.tn) x.tn = kidsMask(x.tn); });
    (d.gifts || []).forEach(g => { if (g.m) g.m = kidsMask(g.m); });
  }
  d.partners.forEach(p => { if (!f.friends.includes(p.id)) { f.friends.push(p.id); f.ev.gw = clamp(f.ev.gw + 2, 0, 100); } });
  // 送信の途中で通信が切れた牛：サーバーに届いていたら群から離す
  if (f.sending) { if (d.sent.some(s => s.id === f.sending.id)) finishSend(f.sending); else f.sending = null; }
  d.ret = 0;
  for (const s of d.sent) {
    const o = f.outbox.find(x => x.id === s.id); if (o) o.st = s.st;
    if (!s.back) continue;
    try {
      const r = await api('/v1/cow/back', { id: s.id });       // サーバー側で1回だけ成立
      const c = (o && o.cow) || cowFromCard(r.cow, f.name || 'わたしの牧場');
      f.msg.push(`🐄 ${c.name}は、${s.tn || '相手の牧場'}に${s.st === 'no' ? '断られた' : '14日間受け取られなかった'}ので、牧場に戻ってきました`);
      if (!all().some(x => x.id === c.id) && !(f.calfHold || []).some(h => h.cow.id === c.id)) { const hold = all().length >= cap(); if (hold) holdAdd(c, 'back', false); else f.herd.push(c); annPush({ k: 'ret', name: c.name, to: s.tn || '相手の牧場', cid: c.id, hold: hold ? 1 : 0 }); }
      if (o) { o.st = 'back'; delete o.cow; } s.st = 'back'; s.back = false; d.ret++;
    } catch (e) { if (e.code === 'net') break; }
  }
  if (KIDS) for (const it of d.inbox.slice()) {   // 子ども用：預託の牛は自動で預かる（2頭まで）
    if (it.m !== 'lend' || f.guests.length >= 2) continue;
    try {
      const r = await api('/v1/cow/take', { id: it.id, how: 'guest' }); const c = r.cow; const fromName = it.fn || '提携牧場';
      if (!f.friends.includes(r.fr)) f.friends.push(r.fr); f.names[c.id] = c.n;
      f.guests.push({ id: c.id, name: c.n, breed: c.b, sex: 'F', t: c.t, anc: c.a || {}, parity: c.pa || 0, age: [5, 30, 50, 60, 60][c.st] || 60, preg: 0, dry: false, bcs: 3.25, coat: 70, hoof: 80, scc: 1, gp: 0, look: c.lk || undefined, until: SH.addDays(today(), 14), from: fromName, compat: 'good', need: 0, adapt: 'ok' });
      f.msg.push(`🚚 ${fromName}から、${c.n}を14日間預かりました。なかよく育てましょう`);
      d.inbox = d.inbox.filter(x => x !== it);
    } catch (e) { if (e.code === 'net') break; }
  }
  if (window.KOURYU && !KIDS) { f.net = f.net || {}; try { await KOURYU.afterSync(d); } catch (e) { /* 交流の処理に失敗しても同期は続ける */ } }
  f.restore = d.restore && !KIDS ? d.restore : null;
  f.net = { p: d.partners.length, rq: d.reqIn.length, cw: d.inbox.length, d: today(), gifts: [], giftsRaw: (d.gifts || []).filter(g => !(f.giftIds || []).includes(g.id)), kr: (f.net && f.net.kr) || null }; giftRefresh();
  A.save();
}
function finishSend(s) {
  const c = f.herd.find(x => x.id === s.cid); f.sending = null;
  if (!c) { A.save(); return; }
  f.herd = f.herd.filter(x => x !== c);
  if (s.m === 'lend') f.away.push({ cow: c, until: SH.addDays(today(), 14), to: s.tn, tid: s.id });
  f.outbox.unshift({ id: s.id, m: s.m, to: s.to, tn: s.tn, cn: c.name, d: s.d, st: 'wait', cow: s.m === 'give' ? c : undefined });
  f.outbox = f.outbox.filter((o, i) => i < 15 || o.cow);
  A.save();
}
async function sendCow(c, p, mode) {
  if (f.sending) await sync(true);
  const tid = ('T' + uid() + uid() + uid()).replace(/[^A-Z0-9]/g, '');
  f.sending = { id: tid, cid: c.id, m: mode, to: p.id, tn: p.n, d: today() }; A.save();
  try { await api('/v1/cow/send', { id: tid, to: p.id, m: mode, cow: cowCard(c) }); }
  catch (e) { if (e.code !== 'net') { f.sending = null; A.save(); } throw e; }
  finishSend(f.sending);
}
/* 農場トップのタイル */
function tileText() {
  const n = f.net || {}; const on = !!apiBase();
  return {
    tP: !on ? '準備中' : n.rq ? `<b style="color:var(--red)">申し込み ${n.rq}件</b>` : n.p ? `提携 ${n.p}軒` : '牧場IDで申し込む',
    tL: (n => n ? `${n}頭 預け中` : '牛を預ける')(f.away.filter(a => !a.pub).length),
    tG: '提携牧場へ',
    tI: n.cw && on ? `<b style="color:var(--red)">${n.cw}頭 届いています</b>` : '届いた牛を見る',
    tX: !on ? '準備中' : (x => x || (n.rq ? `<b style="color:var(--red)">申し込み ${n.rq}件</b>` : n.cw ? `<b style="color:var(--red)">牛 ${n.cw}頭 届いています</b>` : n.p ? `提携 ${n.p}軒` : '提携・贈り物・手伝い'))(window.KOURYU && !KIDS ? KOURYU.tile() : '')
  };
}
/* 条件つきのプレゼント（全員あて）：条件 c（例 ld:3）を満たすまでは、届いていても見せない。判定は端末の中で行う */
const GIFT_COND = { ld: ['ログイン', '日'], cd: ['お世話', '日'], lv: ['牧場レベル', ''], qn: ['クイズの回答', '問'], fs: ['肥育牛の出荷', '頭'] };
function giftCondVal(k) {
  if (k === 'ld') return f.loginDays || 0; if (k === 'cd') return f.careDays || 0; if (k === 'lv') return farmLv();
  if (k === 'qn') { let n = 0; Object.values(S().quiz || {}).forEach(r => { if (r) n += Math.max(0, Math.floor(r.n || 0)); }); return n; }
  if (k === 'fs') return f.fat && f.fat.hist ? f.fat.hist.length : 0;
  return -1;
}
function giftCondOk(g) { if (!g || !g.c) return true; const m = /^([a-z]{2}):(\d{1,6})$/.exec(String(g.c)); if (!m || !GIFT_COND[m[1]]) return false; return giftCondVal(m[1]) >= +m[2]; }
function giftCondLabel(c) { const m = /^([a-z]{2}):(\d{1,6})$/.exec(String(c || '')); const L = m && GIFT_COND[m[1]]; return L ? (m[1] === 'lv' ? `${L[0]}${m[2]}以上` : `${L[0]}${m[2]}${L[1]}以上`) : ''; }
function giftRefresh() { if (!f.net) return; const raw = f.net.giftsRaw || f.net.gifts || []; if (!f.net.giftsRaw) f.net.giftsRaw = raw; f.net.gifts = raw.filter(g => !(f.giftIds || []).includes(g.id) && giftCondOk(g) && giftDateOk(g)); }
/* 受け取り開始日（fr）：その日（実際の日付）になるまでは、届いていても見せない */
function giftDateOk(g) { return !g || !g.fr || today() >= g.fr; }
/* プレゼントの品：ショップの gift か、「ポイントだけ」（g = 'pt'） */
const GIFT_PT = { id: 'pt', kind: 'pt', img: 'item-pp', emoji: '🎁', label: 'プレゼントポイント', desc: '' };
function giftItem(g) { return g && g.g === 'pt' ? Object.assign({}, GIFT_PT, { img: +g.pp >= 1000 ? 'item-pp-big' : 'item-pp' }) : g && g.g ? F.shop.find(s => s.id === g.g && s.gift) : null; }
/* 記念日（oc）：届いたカードの見た目・見出し・絵 */
function giftOcc(g) { return g && g.oc ? (F.occasions || []).find(o => o.id === g.oc) || null : null; }
const giftPtLabel = n => KIDS ? `ポイント ${n}` : `プレゼントポイント ${Number(n).toLocaleString()}PP`;
function giftWhat(g) { const it = giftItem(g) || {}; return [it.kind === 'pt' ? '' : it.label, g.pp ? giftPtLabel(g.pp) : ''].filter(Boolean).join(' ＋ ') || 'プレゼント'; }
function giftPic(g, cls) { const o = giftOcc(g), it = giftItem(g) || {}; return o && asset('occ-' + o.id) ? pic('occ-' + o.id, o.emoji, cls, o.label) : pic(it.img, (o && o.emoji) || it.emoji || '🎁', cls, it.label || 'プレゼント'); }
function homeSync() {
  if (!apiBase()) return;
  sync(false).then(d => {
    if (!d || (location.hash || '#farm') !== '#farm' || !$('tI')) return;
    if (d.ret || (f.restore && !$('rsGo')) || ((f.net.gifts || []).length && !V().querySelector('[href="#farm/gift"].evtop')) || (window.KOURYU && !KIDS && KOURYU.homeCard() && !V().querySelector('[href^="#farm/swap/present"].evtop, [href^="#farm/swap/help"].evtop, [href="#farm/swap/tonari"].evtop'))) { d.ret = 0; keep(viewHome); return; }
    const t = tileText(); Object.keys(t).forEach(k => { const e = $(k); if (e) e.innerHTML = t[k]; });
  }).catch(() => { /* 通信できなくても、ほかの機能には影響させない */ });
}
function syncProfile() {
  if (!apiBase() || !f.reg) return;
  NET.at = 0; ensureKey().then(k => api('/v1/farm', { p: profile(k) })).catch(() => {});
}
function inviteText() {
  return `【牛指導マスター】\n「${f.name || 'わたしの牧場'}」と提携しませんか？\n牧場ID：${f.uid}\nアプリの「農場 → ${KIDS ? '🤝 提携する' : '🤝 交流 → 提携牧場'}」で、このIDを入れて申し込んでください。このリンクを開くとIDが入ります：\n${baseUrl()}#farm/swap/p/${f.uid}`;
}
const ST_LABEL = (s) => ({
  wait: `受け取り待ち（${ymd(s.exp)}まで）`,
  taken: s.how === 'sire' ? '血統として使われました' : s.m === 'lend' ? '預かってもらっています' : '受け取られました',
  no: s.m === 'give' ? '断られました' : '断られました（14日後に帰ってきます）',
  exp: s.m === 'give' ? '受け取られませんでした' : '受け取られませんでした（14日後に帰ってきます）',
  back: '戻ってきました'
}[s.st] || s.st);
let swapTok = 0;
function viewSwap(sub, arg) {
  if (sub && /^SH|%/.test(sub)) return viewGift(sub);      // 以前のリンク（#farm/swap/<コード>）はプレゼントの読み込みへ
  const KR = !KIDS && !!window.KOURYU;     // 大人用：「交流」の下に 提携牧場・牛を送る・贈り物・手伝い・機械を貸す
  sub = ['p', 'lend', 'give', 'in', ...(KR ? ['cow', 'present', 'help', 'mach', 'tonari'] : [])].includes(sub) ? sub : '';
  V().innerHTML = (KR && sub ? back('#farm/swap', '交流へ') : back()) + `<h2>${{ p: KR ? '🤝 提携牧場' : '🤝 他の牧場と提携する', lend: '🚚 預託放牧に出す', give: '🐄 牛を' + (KIDS ? 'ゆずる' : '譲る'), in: '📥 届いた牛を受け入れる', cow: '🐄 牛を送る', present: '🎁 贈り物', help: '🙋 手伝い', mach: '🚜 機械を貸す', tonari: '🏡 お隣さん（いちマス）' }[sub] || (KR ? '🤝 交流' : '🤝 交流（提携牧場）')}</h2>
  ${sub && !KR ? '<p class="small"><a href="#farm/swap">交流のすべての項目を見る</a></p>' : ''}
  ${(sub === '' || sub === 'lend' || sub === 'cow') && f.away.some(a => !a.pub) ? `<div class="card" id="lendout"><b>預託放牧に出している牛</b>${f.away.filter(a => !a.pub).map(a => `<div class="row" style="align-items:center;margin-top:6px"><span style="flex:1" class="small">${esc(a.cow.name)}（${esc(a.to)}・${a.until}まで）${a.bad ? '<br><b style="color:var(--red)">⚠️ 気になる知らせが届いています</b>' : ''}</span><button class="btn${a.bad ? ' pri' : ''}" data-lback="${a.cow.id}">早めに連れて帰る</button></div>`).join('')}</div>` : ''}
  <div id="sw"><div class="card small muted">通信中…</div></div>
`;
  V().querySelectorAll('[data-lback]').forEach(b => b.onclick = async () => {
    const a = f.away.find(x => !x.pub && x.cow.id === b.dataset.lback); if (!a) return;
    if (all().length >= cap()) { A.toast('牛舎がいっぱいで、連れて帰れません'); return; }
    if (!await askOk(`${a.cow.name || '牛'}を早めに連れて帰ります。`)) return;
    lendHome(a, true); f.away = f.away.filter(x => x !== a); A.save(); viewSwap(sub, arg);
  });
  if (sub === 'tonari') { KOURYU.renderTonari($('sw'), { arg: String(arg || '').slice(0, 20) }); return; }     // いちマスのサーバーとだけ通信する
  if (!apiBase()) { $('sw').innerHTML = '<div class="card"><b>オンライン交流は準備中です</b><p class="small">準備ができると、牧場IDで提携して、牛を預けたり、' + (KIDS ? 'ゆずった' : '譲った') + 'りできるようになります。</p></div>'; return; }
  const tok = ++swapTok; const st = { arg: String(arg || '').slice(0, 16) };
  const draw = () => sync(true).then(d => { if (tok === swapTok && $('sw')) { const y = window.scrollY; renderSwap(sub, d, st, draw); window.scrollTo(0, y); } })
    .catch(e => { if (tok === swapTok && $('sw')) { $('sw').innerHTML = `<div class="card"><b>${e.code === 'net' ? (KIDS ? 'いまは通信できません' : '今は通信できません') : 'うまくいきませんでした'}</b><p class="small">${esc(e.message)}</p><button class="btn" id="retry">もう一度</button><p class="muted small">学習やお世話は、通信できなくてもそのまま使えます。</p></div>`; $('retry').onclick = () => { $('sw').innerHTML = '<div class="card small muted">通信中…</div>'; draw(); }; } });
  draw();
}
function renderSwap(sub, d, st, redraw) {
  if (!KIDS && window.KOURYU) {     // 大人用：交流のトップと、贈り物・手伝い・機械を貸す
    if (!sub) { $('sw').innerHTML = KOURYU.hubHtml(d); return; }
    if (['present', 'help', 'mach'].includes(sub)) { KOURYU.render(sub, d, $('sw'), redraw, st); return; }
  }
  const show = k => !sub || { p: 'id,req,rin,rout,ptn', lend: 'send', give: 'send', in: 'inbox', cow: 'inbox,send' }[sub].split(',').includes(k);
  const P = d.partners; const sendable = f.herd.filter(c => c.sex === 'F' && c.breed !== 'f1'); const mode = sub === 'give' ? 'give' : 'lend';
  const who = p => `<b>${esc(p.n || '（名前なし）')}</b> <span class="small muted">Lv${p.lv}・${esc(p.ti || '')}・ID ${esc(p.id)}</span>`;
  const h = [];
  if (show('inbox')) h.push(`<div class="card"><b>📥 届いている牛（${d.inbox.length}頭）</b>
    ${d.inbox.length ? d.inbox.map((it, i) => `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><div style="flex:1;min-width:0" class="small"><b>${esc(it.cow.n)}</b>（${esc(it.fn || '提携牧場')}から・${it.m === 'give' ? (KIDS ? 'ゆずる' : '譲る') : '預ける'}）<br><span class="muted">${ymd(it.exp)}まで受け取れます</span></div><button class="btn pri" data-see="${i}" style="flex:0 0 auto">見る</button></div>`).join('') : (KIDS ? '<p class="small muted">いま届いている牛はいません。</p>' : '<p class="small muted">今届いている牛はいません。</p>')}
    <div id="cowres"></div></div>`);
  if (show('rin') && (d.reqIn.length || sub === 'p')) h.push(`<div class="card"><b>📨 届いた申し込み（${d.reqIn.length}件）</b>
    ${d.reqIn.length ? d.reqIn.map(p => `<div style="border-top:1px solid var(--line);padding:6px 0">${pic('handshake', '🤝', 'tiny')} ${who(p)}<div class="row" style="margin-top:4px"><button class="btn pri" data-acc="${esc(p.id)}">承認する</button><button class="btn" data-dec="${esc(p.id)}">断る</button></div></div>`).join('') : '<p class="small muted">届いている申し込みはありません。</p>'}</div>`);
  if (show('id')) h.push(`<div class="card"><b>あなたの牧場ID</b><div style="font:700 26px ui-monospace,monospace;letter-spacing:2px;margin:4px 0">${esc(f.uid)}</div>
    <p class="small">このIDをLINEなどで相手に送り、相手のアプリで申し込んでもらいます。相手のIDをもらったときは、下の欄から申し込みます。</p>
    <div class="row"><button class="btn pri" id="idLine">LINEで送る</button>${navigator.share ? '<button class="btn" id="idShare">ほかのアプリで送る</button>' : ''}<button class="btn" id="idCopy">コピー</button></div></div>`);
  if (show('req')) h.push(`<div class="card"><b>相手の牧場IDで申し込む</b>
    <div class="row" style="flex-wrap:nowrap;margin-top:6px"><input type="text" id="pid" maxlength="16" autocapitalize="characters" autocomplete="off" placeholder="例：AB12CD" value="${esc(st.arg)}" style="flex:1;min-width:0"><button class="btn pri" id="preq">申し込む</button></div><div id="pmsg" class="small"></div>
    <p class="muted small">相手が承認すると提携が成立します（お互いに申し込んだときも成立）。提携は30軒まで。牧場名は任意です（本名・所属は入れないでください）。</p></div>`);
  if (show('rout') && d.reqOut.length) h.push(`<div class="card"><b>申し込み中（${d.reqOut.length}件）</b>${d.reqOut.map(p => `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><div style="flex:1;min-width:0">${who(p)}<div class="small muted">申し込み ${ymd(p.d)}・相手の承認待ち</div></div><button class="btn" data-can="${esc(p.id)}">取り消す</button></div>`).join('')}</div>`);
  if (show('ptn')) h.push(`<div class="card"><b>提携牧場（${P.length}/30軒）</b>
    ${P.length ? P.map(p => `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><div style="flex:1;min-width:0">${pic('handshake', '🤝', 'tiny')} ${who(p)}
      <div class="small muted">提携 ${ymd(p.d)}</div><div class="small">📝 ${f.memos[p.id] ? esc(f.memos[p.id]) : '<span class="muted">メモなし</span>'}</div></div>
      <div style="display:flex;flex-direction:column;gap:4px"><button class="btn" data-memo="${esc(p.id)}">メモ</button><button class="btn" data-unp="${esc(p.id)}">解除</button></div></div>`).join('') + '<p class="muted small">牧場名・Lv・称号は、相手がアプリを開くたびに最新になります。メモはこの端末だけに保存され、相手には送られません。</p>' : '<p class="small muted">まだ提携牧場はありません。</p>'}</div>`);
  if (show('send')) h.push(`<div class="card"><b>🚚 牛を送る</b>（預ける・${KIDS ? 'ゆずる' : '譲る'}）
    ${P.length ? `<br><label class="small">送り先</label><select id="sp">${P.map(p => `<option value="${esc(p.id)}">${esc(p.n)}${f.memos[p.id] ? `（${esc(f.memos[p.id])}）` : ''}</option>`).join('')}</select>
    ${sendable.length ? `<label class="small">送る牛（主役の牛は送れません）</label><select id="mc">${sendable.map(c => `<option value="${c.id}">${esc(c.name)}（${STN[stageOf(c)]}）</option>`).join('')}</select>
    <label class="small">送り方</label><select id="sm"><option value="lend"${mode === 'lend' ? ' selected' : ''}>預ける（預託放牧。14日後に帰ってくる）</option><option value="give"${mode === 'give' ? ' selected' : ''}>${KIDS ? 'ゆずる' : '譲る'}（相手の牧場の牛になる）</option></select>
    <button class="btn pri block" id="mkc" style="margin-top:6px">この牛を送る</button><div id="smsg" class="small"></div>` : '<p class="small muted">送れる牛がいません（群に雌牛が生まれると送れます）。</p>'}
    <p class="muted small">送った時点で、牛はあなたの牧場を離れます（取り消せません）。預けた牛は、相手が受け取らなくても14日後に帰ってきます。${KIDS ? 'ゆずった' : '譲った'}牛は、相手が断るか14日間受け取らないと戻ってきます。</p>` : '<p class="small muted">提携牧場ができると、牛を送れます。<a href="#farm/swap/p">提携する</a></p>'}
    ${f.away.some(a => !a.pub) ? `<p class="small">預託に出している牛：${f.away.filter(a => !a.pub).map(a => `${esc(a.cow.name)}（${esc(a.to)}・${a.until}まで）`).join('、')}</p>` : ''}
    ${d.sent.length ? `<details class="small"${sub ? ' open' : ''}><summary>送った牛（${d.sent.length}頭）</summary>${d.sent.map(s => `<div style="margin-top:4px">${ymd(s.d)} ${esc(s.cn)} → ${esc(s.tn || s.to)}（${s.m === 'give' ? (KIDS ? 'ゆずる' : '譲る') : '預ける'}）：<b>${esc(ST_LABEL(s))}</b></div>`).join('')}</details>` : ''}</div>`);
  if (!sub || sub === 'cow') h.push('<p class="muted small">提携・交流した牧場が多いほど、生まれる子牛の能力に良い組合せが出やすくなります（上限あり）。</p>');
  $('sw').innerHTML = h.join('');
  const act = async (btn, fn, okMsg) => { btn.disabled = true; try { await fn(); if (okMsg) A.toast(okMsg); redraw(); } catch (e) { btn.disabled = false; A.toast(e.message); } };
  const il = $('idLine'); if (il) il.onclick = () => lineShare(inviteText());
  const is = $('idShare'); if (is) is.onclick = () => navigator.share({ text: inviteText() }).catch(() => {});
  const ic = $('idCopy'); if (ic) ic.onclick = () => A.copy(inviteText());
  const pr = $('preq'); if (pr) pr.onclick = async () => {
    const id = $('pid').value.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!id) { $('pmsg').textContent = '牧場IDを入れてください'; return; }
    if (id === f.uid) { $('pmsg').textContent = '自分の牧場IDです'; return; }
    pr.disabled = true; $('pmsg').textContent = '送信中…';
    try { const r = await api('/v1/link/request', { to: id }); A.toast(r.st === 'ok' ? '提携が成立しました' : '申し込みました。相手が承認すると提携が成立します'); if (location.hash.startsWith('#farm/swap/p/')) history.replaceState(null, '', '#farm/swap/p'); st.arg = ''; redraw(); }
    catch (e) { pr.disabled = false; $('pmsg').innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`; }
  };
  V().querySelectorAll('[data-acc]').forEach(b => b.onclick = () => act(b, () => api('/v1/link/accept', { id: b.dataset.acc }), '提携が成立しました'));
  V().querySelectorAll('[data-dec]').forEach(b => b.onclick = async () => { if (await askOk('この申し込みを断りますか？')) act(b, () => api('/v1/link/decline', { id: b.dataset.dec }), '断りました'); });
  V().querySelectorAll('[data-can]').forEach(b => b.onclick = async () => { if (await askOk('申し込みを取り消しますか？')) act(b, () => api('/v1/link/remove', { id: b.dataset.can }), '取り消しました'); });
  V().querySelectorAll('[data-unp]').forEach(b => b.onclick = async () => { if (await askOk('提携を解除しますか？（この牧場とは牛を送り合えなくなります。メモは残ります）')) act(b, () => api('/v1/link/remove', { id: b.dataset.unp }), '提携を解除しました'); });
  V().querySelectorAll('[data-memo]').forEach(b => b.onclick = async () => { const id = b.dataset.memo; const v = await askText('メモ（この端末だけに保存。40文字まで）', f.memos[id] || ''); if (v === null) return; if (!nameOk(v)) return; if (v.trim()) f.memos[id] = v.trim().slice(0, 40); else delete f.memos[id]; A.save(); const y = window.scrollY; renderSwap(sub, d, st, redraw); window.scrollTo(0, y); });
  V().querySelectorAll('[data-see]').forEach(b => b.onclick = () => showCow(d.inbox[+b.dataset.see], redraw));
  const mk = $('mkc'); if (mk) mk.onclick = async () => {
    const c = f.herd.find(x => x.id === $('mc').value); const p = P.find(x => x.id === $('sp').value); const m = $('sm').value;
    if (!c || !p) return;
    if (!await askOk(m === 'give' ? `${c.name}を ${p.n} に${KIDS ? 'ゆずります' : '譲ります'}。送った時点で牧場からいなくなり、取り消せません。よろしいですか？` : `${c.name}を ${p.n} に預けます。14日後に帰ってきます。送ると取り消せません。よろしいですか？`)) return;
    mk.disabled = true; $('smsg').textContent = '送信中…';
    try { await sendCow(c, p, m); A.toast(m === 'give' ? `${c.name}を ${p.n} に送りました` : `${c.name}を ${p.n} に預けました`); redraw(); }
    catch (e) { mk.disabled = false; $('smsg').innerHTML = `<span style="color:var(--red)">${esc(e.message)}${e.code === 'net' ? '（牛は牧場に残っています）' : ''}</span>`; }
  };
  if (sub === 'in' && d.inbox.length === 1) showCow(d.inbox[0], redraw);
}
/* 届いた牛の受け入れ（預かる／群に迎える／血統を使う／断る）。受け取りはサーバー側で1回だけ成立 */
function showCow(it, redraw) {
  const el = $('cowres'); if (!el || !it) return;
  const c = it.cow; const fromName = it.fn || '提携牧場';
  const ghost = { id: c.id, name: c.n, breed: c.b, sex: 'F', t: c.t, anc: c.a || {}, parity: c.pa || 0, age: [5, 30, 50, 60, 60][c.st] || 60, preg: 0, dry: false, bcs: 3.25, coat: 70, hoof: 80, scc: 1, gp: 0, look: c.lk || undefined };
  const ch = hash(c.id + f.uid); const compat = ch < 0.25 ? 'hard' : ch < 0.75 ? 'mid' : 'good';
  const cl = { hard: '難しい（馴染むのに時間がかかる）', mid: 'ふつう', good: '良い（一緒にいると発育がよく進む）' }[compat];
  const give = it.m === 'give'; const full = give ? all().length >= cap() : f.guests.length >= 2;
  const gS = genScore(ghost); const mS = genScore(f.cow);
  el.innerHTML = `<div class="card" style="margin-top:8px"><div class="cow">${cowPic(ghost, 'ok', 'himg')}<div class="small"><b>${esc(c.n)}</b>（${esc(fromName)}から）<br>${esc((F.breeds[c.b] || F.breeds.hol).label)}・${STN[c.st] || ''}${c.p ? '・🏆' + esc(c.p) : ''}<br>あなたの牧場との相性：<b>${cl}</b></div></div>
  <div class="small">対抗審査（体型）：${esc(c.n)} ${Math.round(gS)}点 vs ${esc(f.cow.name)} ${Math.round(mS)}点 → ${gS > mS ? '相手の勝ち' : gS < mS ? 'あなたの勝ち' : '引き分け'}</div>
  <p class="small">${give ? `<b>${esc(fromName)}から、${KIDS ? 'ゆずって' : '譲って'}もらう牛です。</b>` : `<b>${esc(fromName)}から、14日間預かる牛です。</b>`}</p>
  <p class="small muted">どれか1つを選びます（受け取れるのは1回だけです）。</p>
  <button class="btn pri block" id="gu" style="margin-top:6px" ${full ? 'disabled' : ''}>${give ? '牧場に迎える（群に加える）' : '預託放牧で預かる（14日）'}</button><div class="row" style="margin-top:6px"><button class="btn" id="si">血統を交配に使う</button><button class="btn" id="dn">断る</button></div>
  ${full ? `<p class="muted small">${give ? '牛舎がいっぱいで迎えられません（設備で牛舎を広げてください）。' : '預かり牛は2頭までです。'}</p>` : ''}<div id="acc"></div></div>`;
  if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  const lock = v => ['gu', 'si', 'dn'].forEach(k => { const b = $(k); if (b) b.disabled = v || (k === 'gu' && full); });
  const take = async how => {
    try { const r = await api('/v1/cow/take', { id: it.id, how }); if (!f.friends.includes(r.fr)) f.friends.push(r.fr); f.names[r.cow.id] = r.cow.n; NET.at = 0; return r.cow; }
    catch (e) { $('acc').innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}</p>`; lock(false); return null; }
  };
  const gu = $('gu'); if (gu) gu.onclick = () => {
    const q = F.acclim[Math.floor(rnd() * F.acclim.length)]; const opts = KIDS ? [q.a] : A.shuffle([q.a, ...q.wrong]);
    lock(true);
    $('acc').innerHTML = `<div class="card" style="margin-top:8px"><b>受け入れの判断</b><p class="q">${esc(q.q)}</p>${opts.map(o => `<button class="btn opt" data-ac="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    if (KIDS) $('acc').querySelector('p.q').textContent = '牛を落ち着かせて、牧場に迎えます。';
    $('acc').querySelectorAll('[data-ac]').forEach(b => b.onclick = async () => {
      $('acc').querySelectorAll('[data-ac]').forEach(x => { x.disabled = true; });
      const ok = b.dataset.ac === q.a; const need = ok ? (compat === 'hard' ? 1 : 0) : (compat === 'hard' ? 3 : 2);
      const cc = await take(give ? 'herd' : 'guest'); if (!cc) return;
      if (give) {
        const nc = cowFromCard(cc, fromName);
        if (need) { nc.bcs = clamp(nc.bcs - 0.25 * need, 2, 4.5); nc.coat = 25; nc.scc = Math.min(4, 1 + need); }
        f.herd.push(nc); f.ev.gw = clamp(f.ev.gw + 2, 0, 100);
        f.msg.push(need ? `${cc.n}を迎えましたが、環境の変化でやせて毛づやも落ちています。毎日の給餌と手入れで立て直しましょう${ok ? '（相性が難しい牛でした）' : `（正しくは「${q.a}」）`}` : `${cc.n}を群に迎えました。落ち着いて馴染んでいます。${q.why}`);
        A.save(); location.hash = '#farm'; return;
      }
      f.guests.push(Object.assign(ghost, { until: SH.addDays(today(), 14), from: fromName, compat, need, adapt: need ? 'stress' : 'ok' }));
      f.msg.push(need ? `${cc.n}は環境の変化で落ち着かず、体調を崩しぎみです。毎日のお世話でブラッシングを${need}回すると馴染みます${ok ? '（相性が難しい牛でした）' : `（正しくは「${q.a}」）`}` : `${cc.n}は落ち着いて牧場に馴染みました。${q.why}`);
      A.save(); location.hash = '#farm';
    });
  };
  $('si').onclick = async () => {
    lock(true); const cc = await take('sire'); if (!cc) return;
    const t = {}; F.traits.forEach(([k]) => { t[k] = r1(((cc.t || {})[k] || 0) + 0.3 + gauss() * 0.3); });
    const anc = { [cc.id]: 1 }; Object.entries(cc.a || {}).forEach(([a2, g]) => { if (g < 3) anc[a2] = g + 1; });
    const sr = { id: 'P' + uid(), name: `${fromName}の${cc.n}の息牛`, breed: cc.b === 'wag' ? 'hol' : cc.b, type: '交流血統', price: 5, lv: 1, t, anc, from: fromName };
    f.sires.push(sr); f.sires = f.sires.slice(-12); A.save(); A.toast('種雄牛の候補に加えました'); location.hash = '#farm/breed/herd';
  };
  $('dn').onclick = async () => {
    if (!await askOk(`${c.n}を断りますか？${give ? '（牛は送り主の牧場に戻ります）' : '（預ける期間が終わると送り主に帰ります）'}`)) return;
    lock(true);
    try { await api('/v1/cow/decline', { id: it.id }); A.toast('断りました'); redraw(); }
    catch (e) { lock(false); $('acc').innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}</p>`; }
  };
}

/* ---------- 持ち物 ---------- */
function viewItems() {
  const own = allItems().filter(x => hasItem(x.id));
  V().innerHTML = back() + `<h2>🎒 持ち物</h2><p class="small">支援のお礼などでもらった、回数で使い切るアイテムです。「自動」は必要な場面で自動的に使われます。</p>
  ${own.length ? own.map(x => `<div class="card row" style="align-items:center;flex-wrap:nowrap">${pic(x.img, x.emoji, 'spr md', x.label)}<div style="flex:1"><b>${esc(x.label)}</b> ×${f.items[x.id]}<div class="small muted">${esc(x.desc)}</div><div class="small">${x.use === 'auto' ? '自動で使われます' : x.use === 'guard' ? '悪いできごとのときに自動で使われます' : x.use === 'keep' ? '記念の品' : ''}</div></div>
    ${(x.use === 'manual' || x.use === 'ask') && x.id !== 'vet-call' ? `<button class="btn pri" data-use="${x.id}" ${x.id === 'welfare-pack' && !(f.corp && f.corp.staff) ? 'disabled' : ''}>使う</button>` : ''}</div>`).join('') : '<div class="card muted">まだ持ち物はありません。</div>'}
  <p class="muted small">獣医の往診券は、手当ての画面で使えます。</p>`;
  V().querySelectorAll('[data-use]').forEach(b => b.onclick = () => {
    const id = b.dataset.use;
    if (window.STORY && STORY.isItem(id)) { const m = STORY.useItem(id); if (m) A.toast(m); A.save(); keep(viewItems); return; }
    if (!useItem(id)) return;
    if (id === 'welfare-pack' && f.corp) { f.corp.morale = clamp(f.corp.morale + 30, 0, 100); A.toast('従業員のやる気が上がりました'); }
    if (id === 'thanks-letter') { f.ev.fam = clamp(f.ev.fam + 8, 0, 100); f.ev.gw = clamp(f.ev.gw + 2, 0, 100); A.toast('家族みんなで読みました。家族のゆとりと地域の信頼が上がりました'); }
    if (id === 'openday-rice') { if (f.ev && f.ev.fam != null) { f.ev.fam = clamp(f.ev.fam + 6, 0, 100); A.toast('みんなでおいしくいただきました。家族のゆとりが上がりました'); } else { f.wx = (f.wx || 0) + 1; A.toast('みんなでおいしくいただきました。次のお世話の日は作業枠が1つ増えます'); } }
    if (id === 'xmas-sled') { const n = (window.KOURYU && KOURYU.MONTH_CONC) || 25; f.stock.conc += n; A.toast(`トナカイのそり便が届きました。配合飼料 +${n}（飼料1か月分）`); }
    if (id === 'golden-brush') { all().forEach(c => { c.coat = 100; }); A.toast('全頭の毛づやが満点になりました'); }
    A.save(); keep(viewItems);
  });
}

/* ---------- 牧場の全体図 ---------- */
let mapTab = 'out';
/* 全体図の設備を押したとき：その設備が何で、どんな効果があるかを小さな窓で見せる（data/farm.json の shop の説明をそのまま使う） */
function facInfo(id) {
  const it = F.shop.find(x => x.id === id); if (!it) return;
  const old = document.querySelector('.askov.facov'); if (old) old.remove();
  const ov = document.createElement('div'); ov.className = 'askov facov';
  const n = it.kind === 'tool' ? (f.tools[id] || 0) : 0;
  ov.innerHTML = `<div class="askbox" role="dialog" aria-modal="true" aria-label="${esc(it.label)}"><div class="row" style="align-items:center;flex-wrap:nowrap;gap:10px;margin-bottom:8px">${pic(it.img, it.emoji, 'spr md', it.label)}<div><b>${esc(it.label)}</b>${it.grp ? `<div class="small muted">${esc(it.grp)}${n > 1 ? `・${n}${KIDS ? 'こ' : '台'}` : ''}</div>` : ''}</div></div><p class="small">${esc(it.desc || '')}</p><div class="row"><a class="btn" href="#farm/shop" data-a="s">設備の画面へ</a><button class="btn pri" data-a="x">とじる</button></div></div>`;
  document.body.appendChild(ov);
  const done = () => ov.remove();
  ov.onclick = e => { if (e.target === ov) done(); }; ov.querySelector('[data-a="x"]').onclick = done; ov.querySelector('[data-a="s"]').onclick = done;
  ov.querySelector('[data-a="x"]').focus();
}
/* 放牧地の柵のイルミネーション（shop の fenceLights を持っている人だけ・until まで）。柵は背景の絵（img/bg/map-*.webp）に描かれていて、
   上下の横木が 68%・87.1%、左右の柱が 34.5%・96.25%（.fs-pad とほぼ同じ位置）。その線の上に電球を並べる。KIDS では出さない */
function fenceLights() {
  if (KIDS || !F.shop.some(s => s.fenceLights && f.fac[s.id] && facOn(s))) return '';
  const C = ['#ff4d4d', '#3ddc6a', '#ffd23f', '#ffffff', '#5ab4ff'], pts = [];
  const nx = 22, ny = 6;
  for (let i = 0; i <= nx; i++) { pts.push([i / nx * 100, 0]); pts.push([i / nx * 100, 100]); }
  for (let j = 1; j < ny; j++) { pts.push([0, j / ny * 100]); pts.push([100, j / ny * 100]); }
  return `<div class="fs-lights" aria-hidden="true">${pts.map(([x, y], n) => `<i style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--c:${C[n % C.length]};--d:${((n * 0.37) % 2.4).toFixed(2)}s"></i>`).join('')}</div>`;
}
function viewMap() {
  tutMark('map');
  const zones = [
    ['牛舎', ['barn-m', 'barn-l', 'freestall', 'freestall-xl', 'hutch', 'calf-feeder'], 'z-barn'],
    ['搾乳・牛群管理', ['bucket-milker', 'pipeline', 'parlor', 'robot', 'sensor', 'fan', 'mist', 'tunnel'], 'z-milk'],
    ['飼料・給与', ['bunker', 'mixer-s', 'mixer', 'mixer-sp', 'autofeeder'], 'z-feed'],
    ['ふん尿・エネルギー', ['compost-shed', 'compost-plant', 'biogas', 'solar'], 'z-env'],
    ['機械庫', ['tractor', 'tractor-m', 'tractor-l', 'auto-tractor', 'frontloader', 'rollbaler-s', 'harvest-set', 'field-rake', 'harvester', 'drone'], 'z-mach'],
    ['獣害対策', ['efence', 'bird-net', 'wire-mesh'], 'z-beast'],
    ['六次化・観光', ['dairy-plant', 'shop', 'cafe', 'tourist'], 'z-six']
  ].concat(fatOn() ? [['肥育', ['feedlot-s', 'feedlot-l', 'feed-tank', 'cattle-scale', 'water-cup'], 'z-barn']] : []);
  const lot = id => { const s = F.shop.find(x => x.id === id); if (!s) return ''; const own = !!f.fac[id];
    return `<div class="lot ${own ? 'own' : ''}" title="${esc(s.label)}">${own ? pic(s.img, s.emoji, 'lotimg', s.label) : farmLv() >= s.lv ? '<span class="lotlock">＋<br>未設置</span>' : `<span class="lotlock">🔒<br>Lv${s.lv}</span>`}<span class="lotname">${esc(s.label)}</span></div>`; };
  const gifts = F.shop.filter(s => s.gift && s.kind === 'fac' && f.fac[s.id] && facOn(s));
  const owned = F.shop.filter(s => !s.gift && !s.multi && !s.tool && !(KIDS && s.kidsHide) && f.fac[s.id]).length; const total = F.shop.filter(s => !s.gift && !s.multi && !s.tool && !(KIDS && s.kidsHide)).length;
  const herd = all().slice(0, 20).map(c => `<span class="mapcow">${cowPic(c, 'ok', 'mimg')}</span>`).join('');
  const sp = (id, cls, t) => { const it = F.shop.find(x => x.id === id); return it ? `<span class="ms tapfac ${cls || ''}" title="${esc(it.label)}" data-fac="${id}" role="button" tabindex="0">${pic(it.img, it.emoji, 'msi', it.label)}${t ? `<i>${t}</i>` : ''}</span>` : ''; };
  const raw = (key, emo, cls, label) => `<span class="ms ${cls || ''}" title="${esc(label || '')}">${pic(key, emo, 'msi', label || '')}</span>`;
  const has = id => !!f.fac[id] || F.shop.some(x => x.gift && x.kind === 'fac' && f.fac[x.id] && x.img === (F.shop.find(y => y.id === id) || {}).img);
  const cw = (c, cls, mark) => `<a class="mc ${cls || ''}" href="#farm/cow/${c.id}" title="${esc(c.name)}">${cowPic(c, 'ok', 'mimg')}${has('sensor') && stageOf(c) >= 3 ? '<u></u>' : ''}${mark || ''}</a>`;
  const cows = all(); const inside = cows.filter(c => lactating(c)); const calves = cows.filter(c => herdStage(c) === 0 && !(c.main && mainStage(c) > 0) && c.parity === 0 && !(c.preg > 0) && c.age < F.time.heiferAge);
  const outside = cows.filter(c => !inside.includes(c) && !calves.includes(c));
  const sea = ['', 'winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][mon(fToday())];
  const barnId = ['freestall-xl', 'freestall', 'barn-l', 'barn-m'].find(id => has(id)) || 'barn-s';
  const barnW = { 'barn-s': 30, 'barn-m': 36, 'barn-l': 42, freestall: 50, 'freestall-xl': 58 }[barnId];
  const crop = fl => { const cr = F.crops[fl.crop]; return pic(cr ? { corn: 'corn-2', italian: 'italian', wcs: 'wcs-paddy', grass: 'grass-2' }[fl.crop] : 'tilled', cr ? cr.emoji : '🟫', 'msi'); };
  const yard = ['bunker', 'compost-shed', 'compost-plant', 'biogas', 'solar'].filter(has);
  const mach = ['tractor', 'tractor-m', 'tractor-l', 'frontloader', 'rollbaler-s', 'harvest-set', 'harvester', 'auto-tractor', 'field-rake'].filter(has);
  const trK = (['tractor-l', 'tractor-m', 'tractor'].find(has) && F.shop.find(x => x.id === ['tractor-l', 'tractor-m', 'tractor'].find(has)).img) || 'tractor';   // 使っているトラクタの絵
  const six = ['dairy-plant', 'shop', 'cafe', 'tourist'].filter(has);
  const nCap = cap(); const stalls = Math.max(nCap, cows.length); const cols = stalls <= 6 ? 3 : stalls <= 16 ? 4 : stalls <= 30 ? 5 : 6;
  const stallCows = inside.concat(outside.filter(c => c.parity >= 1));   // 乾乳牛も牛舎の中
  const outCows = outside.filter(c => c.parity === 0);
  const half = Math.ceil(stalls / 2); const stall = n => { const c = stallCows[n]; return `<div class="stall ${c ? '' : 'empty'}">${c ? cw(c, '', c.dry ? '<em>乾</em>' : '') : ''}</div>`; };
  const row = (a, b) => { let h = ''; for (let n = a; n < b; n++) h += stall(n); return h; };
  const nFan = has('tunnel') ? 4 : has('fan') ? 2 : 0;
  /* 牧場（外）：1枚の風景として、設備を決まった場所に置く。座標は％（幅:高さ＝3:4） */
  const K = 0.75; const m = mon(fToday());
  const at = (key, emo, x, yb, w, cls, extra) => `<span class="fo ${cls || ''}" style="left:${x}%;top:${(yb - w * K).toFixed(1)}%;width:${w}%;z-index:${Math.round(yb)}" ${extra || ''}>${pic(key, emo, 'msi', '')}</span>`;
  const fa = (id, x, yb, w, cls) => { const it = F.shop.find(q => q.id === id); return at(it.img, it.emoji, x, yb, w, (cls || '') + ' tapfac', `title="${esc(it.label)}" data-fac="${id}" role="button" tabindex="0"`); };
  const cropKey = fl => { const c = fl.crop;
    if (c === 'corn') return m === 5 ? 'corn-1' : m === 6 || m === 7 ? 'corn-2' : m === 8 || m === 9 ? 'corn-3' : '';
    if (c === 'grass') return m <= 2 || m === 12 ? 'grass-1' : m === 5 || m === 6 || m === 9 ? 'grass-3' : 'grass-2';
    if (c === 'italian') return m >= 10 || m <= 5 ? 'italian' : '';
    if (c === 'wcs') return m >= 6 && m <= 9 ? 'wcs-paddy' : '';
    return ''; };
  const plots = f.fields.slice(0, 6).map((fl, n) => { const k = cropKey(fl); const u = k && asset(k);
    return `<div class="plot ${fl.crop ? '' : 'bare'} ${has('bird-net') && fl.crop === 'corn' ? 'net' : ''}" style="left:${5 + (n % 3) * 30.5}%;top:${14 + Math.floor(n / 3) * 11.5}%;${u ? `background-image:url(${u})` : ''}" title="${esc(fl.crop ? F.crops[fl.crop].label : '作付けなし')}"></div>`; }).join('');
  const nF = Math.min(6, f.fields.length); const rows = Math.ceil(nF / 3);
  const work = sea === 'winter' || !nF ? '' : sea === 'spring' ? '耕うん・播種' : sea === 'summer' ? '牧草の収穫' : 'とうもろこしの収穫';
  const rig = has('harvester') && sea === 'autumn' ? pic('harvester', '🚜', 'msi', '') : pic(trK, '🚜', 'msi', '') + (sea === 'summer' && (has('harvest-set') || has('rollbaler-s')) ? pic(has('harvest-set') ? 'baler' : 'mc-rollbaler-s', '', 'msi', '') : sea === 'spring' ? pic('broadcaster', '', 'msi', '') : '');
  const tractor = !['tractor', 'tractor-m', 'tractor-l'].some(has) ? '' : work
    ? `<span class="fo rig" style="top:${14 + 2.2}%;z-index:30" title="${work}">${rig}</span>${has('auto-tractor') && rows > 1 ? `<span class="fo rig r2" style="top:${25.5 + 2.2}%;z-index:40">${pic('auto-tractor', '🚜', 'msi', '')}</span>` : ''}`
    : at(trK, '🚜', 80, 55, 11, '', 'title="トラクタ（機械庫で待機中）"') + (has('auto-tractor') ? at('auto-tractor', '🚜', 70, 55.5, 11) : '');
  const anyMach = ['tractor', 'tractor-m', 'tractor-l', 'rollbaler-s', 'harvest-set', 'harvester', 'auto-tractor'].some(has);
  const barnW2 = { 'barn-s': 26, 'barn-m': 30, 'barn-l': 34, freestall: 40, 'freestall-xl': 44 }[barnId];
  const pad = outCows.slice(0, 14).map((c, n) => { const h1 = hash(c.id + 'x'), h2 = hash(c.id + 'y'); const yb = 77 + (n % 2) * 6 + h2 * 4; return `<a class="fo pc" href="#farm/cow/${c.id}" title="${esc(c.name)}" style="left:${(37 + Math.floor(n / 2) * 7.4 + ((n % 2) * 3.5) + h1 * 2).toFixed(1)}%;top:${(yb - 9 * K).toFixed(1)}%;width:9%;z-index:${Math.round(yb)};animation-delay:-${(h1 * 6).toFixed(1)}s">${cowPic(c, 'ok', 'mimg')}</a>`; }).join('');
  const gst = f.guests.map((g, n) => `<span class="fo pc" style="left:${84 - n * 9}%;top:${74 - 9 * K}%;width:9%;z-index:74">${cowPic(g, 'ok', 'mimg')}<em>🚩</em></span>`).join('');
  const hut = has('hutch') ? [0, 1].slice(0, Math.max(1, Math.min(2, Math.ceil(calves.length / 2)))).map(n => fa('hutch', 22, 78 + n * 9, 10)).join('') : '';
  const cv = calves.slice(0, 4).map((c, n) => `<a class="fo" href="#farm/cow/${c.id}" style="left:${has('hutch') ? 27 + (n % 2) * 4 : 23 + (n % 2) * 5}%;top:${(79 + Math.floor(n / 2) * 9 - 7 * K).toFixed(1)}%;width:7%;z-index:${80 + Math.floor(n / 2) * 9}">${cowPic(c, 'ok', 'mimg')}</a>`).join('');
  /* クリスマスツリー（xmas-tree・期間限定の飾り）は牛舎の入口の左前に置く（集乳車の通り道・子牛の場所・門をよける） */
  const outdoor = `<div class="fscene s-${sea} ${has('wire-mesh') ? 'mesh' : ''}">
    <div class="fs-sky"></div><div class="fs-hill"></div>
    <span class="fs-sun">${{ spring: '🌤️', summer: '☀️', autumn: '🌥️', winter: '❄️' }[sea]}</span><span class="fm-cap">${esc(calLabel())}${work ? '・' + work : ''}</span>
    ${nF ? `<div class="fs-fields ${has('efence') ? 'fenced' : ''}" style="left:3.5%;top:12.8%;width:93%;height:${rows * 11.5 + 1.4}%"></div>` : ''}${plots}
    ${tractor}${has('drone') && nF ? `<span class="fo fly" style="left:60%;top:8%;width:9%;z-index:60">${pic('drone', '🛸', 'msi', '')}</span>` : ''}
    ${has('field-rake') && nF && sea !== 'winter' ? at('robot-rake', '🤖', 12, 24.5 + (rows > 1 ? 11.5 : 0), 7) : ''}
    ${at('tree', '🌳', 0, 46, 9)}${at('tree', '🌳', 91, 72, 9)}
    <div class="fs-drive"></div><div class="fs-road"></div>
    <a class="fo barnspr" href="#farm/map" data-in="1" style="left:5%;top:${(67 - barnW2 * K).toFixed(1)}%;width:${barnW2}%;z-index:67" title="牛舎（タップで中を見る）">${pic(barnId, '🛖', 'msi', '牛舎')}<i>牛舎 ${stallCows.length}頭 ▶</i></a>
    ${f.fac['xmas-tree'] && facOn(F.shop.find(q => q.id === 'xmas-tree')) ? fa('xmas-tree', 0.5, 76, 10.5) : ''}
    ${has('solar') ? fa('solar', 49, 50, 11) : ''}
    ${has('bunker') ? fa('bunker', 60, 51, 15) : ''}
    ${anyMach ? at('machine-shed', '🏚️', 78, 51, 17, '', 'title="機械庫"') : ''}
    ${has('biogas') ? fa('biogas', 59, 61, 14) : ''}
    ${fatOn() && (has('feedlot-s') || has('feedlot-1')) ? `<a class="fo" href="#farm/fat" data-fatbarn="s" data-fatmap="1" style="left:46%;top:${(64 - 12 * K).toFixed(1)}%;width:12%;z-index:64" title="肥育牛舎（${f.fat.list.length}頭・タップで中を見る）">${pic('feedlot-s', '🐂', 'msi', '肥育牛舎')}</a>` : ''}
    ${fatOn() && has('feedlot-l') ? `<a class="fo" href="#farm/fat" data-fatbarn="l" data-fatmapl="1" style="left:31%;top:${(64 - 12 * K).toFixed(1)}%;width:15%;z-index:63" title="肥育牛舎（大）（${fatPens().length}房・タップで中を見る）">${pic('feedlot-l', '🏚️', 'msi', '肥育牛舎（大）')}</a>` : ''}
    ${has('compost-plant') ? fa('compost-plant', 75, 68, 22) + (has('compost-shed') ? fa('compost-shed', 62, 69.5, 12) : '') : has('compost-shed') ? fa('compost-shed', 77, 68, 18) : ''}
    <div class="fs-pad"></div>${fenceLights()}${pad}${gst}${hut}${cv}
    ${outCows.length > 14 ? `<span class="fm-tag fs-more">ほか${outCows.length - 14}頭</span>` : ''}${(f.away || []).length ? `<span class="fs-away">${(n => n ? `<span class="fm-tag">🚚 預託中 ${n}頭</span>` : '')(f.away.filter(a => !a.pub).length)}${(n => n ? `<span class="fm-tag">🏞️ 公共牧場 ${n}頭</span>` : '')(f.away.filter(a => a.pub).length)}</span>` : ''}
    ${at('gate', '🚪', 10, 91.5, 11, 'gate')}${f.corp ? at('corp-sign', '🏢', 2, 91, 8) : ''}
    ${has('dairy-plant') ? fa('dairy-plant', 26, 100, 15) : ''}${has('shop') ? fa('shop', 42, 100, 14) : ''}${has('cafe') ? fa('cafe', 57, 100, 14) : ''}${has('tourist') ? fa('tourist', 72, 100, 16) : ''}
    ${(w => `<span class="fo truck" style="--tl:${(16.5 - w / 2).toFixed(1)}%;--t0:${(92 - w * 0.62).toFixed(1)}%;--t1:${(69 - w * 0.2).toFixed(1)}%;width:${w}%;z-index:92" title="集乳車（牛舎のバルククーラーまで生乳を集めに来ます）">`)([18, 24, 30][truckTier()])}${pic(truckKey(), '🚛', 'msi', '集乳車')}</span>
  </div>`;
  const indoor = `<div class="fmap in">
    <div class="fm-roof">${Array.from({ length: nFan }, () => sp('fan', 'sm spin')).join('')}${has('mist') ? sp('mist', 'sm') : ''}${has('tunnel') ? sp('tunnel', 'sm') : ''}${nFan || has('mist') ? '' : '<span class="fm-tag">送風機などを設置するとここに付きます</span>'}</div>
    <div class="fm-stalls" style="grid-template-columns:repeat(${Math.min(6, Math.max(3, half))},1fr)">${row(0, half)}</div>
    <div class="fm-alley">${stallCows.length ? raw('trough-full', '🌾', 'sm', '飼槽') : raw('trough-empty', '🪵', 'sm', '飼槽（空）')}${['mixer-sp', 'mixer', 'mixer-s'].filter(has).slice(0, 1).map(id => sp(id, 'md')).join('')}${has('autofeeder') ? sp('autofeeder', 'md') : ''}${!stallCows.length ? '' : f.fac['robot-rake'] ? raw('robot-pusher', '🤖', 'sm', 'ロボット集草機') : raw('push-feed', '🧹', 'sm', '餌寄せ')}${f.fac['cow-brush'] ? sp('cow-brush', 'sm') : ''}<span class="fm-tag">${stallCows.length ? '飼槽通路' : '飼槽通路（牛がいないので給餌はお休み）'}</span></div>
    <div class="fm-stalls" style="grid-template-columns:repeat(${Math.min(6, Math.max(3, half))},1fr)">${row(half, stalls)}</div>
    <div class="fm-rooms"><div class="room"><b>搾乳</b>${has('robot') ? sp('robot', 'lg') : has('parlor') ? sp('parlor', 'lg') : has('pipeline') ? sp('pipeline', 'lg') : raw('bucket-milker', '🪣', 'md', 'バケットミルカー')}${raw('bulk-tank', '🥛', 'md', 'バルククーラー')}</div>
      <div class="room"><b>哺育</b>${has('hutch') ? '' : calves.map(c => cw(c, 'sm')).join('')}${has('calf-feeder') ? sp('calf-feeder', 'md') : raw('bottle', '🍼', 'sm', '哺乳びん')}</div>
      <div class="room"><b>管理</b>${has('sensor') ? sp('sensor', 'md') : raw('clipboard', '📋', 'sm', '記録')}${onRest() ? raw('helper', '🧑‍🌾', 'md', '酪農ヘルパー') : ''}</div></div>
  </div>`;
  /* 肥育牛舎の中：小（個別の房）と大（群飼いの房）。牛をタップすると肥育牛のカードへ */
  const fatIn = fatOn() && (has('feedlot-s') || has('feedlot-1'));
  const fc = c => `<a class="mc" href="#farm/fcow/${c.id}" title="${esc(c.name)}（${Math.floor(fatMonth(c))}か月齢・${esc(fatStage(c).label)}）">${pic('fat-' + fatStage(c).id, '🐂', 'mimg', '肥育牛')}</a>`;
  const fL = fatList(); const fN = Math.max(fatCap(), fL.length);
  const fPens = has('feedlot-l') ? fatPens() : []; const fAll = fL.length + fPens.reduce((s, p) => s + p.cattle.length, 0);
  const fAlley = n => `<div class="fm-alley">${n ? raw('trough-full', '🌾', 'sm', '飼槽') : raw('trough-empty', '🪵', 'sm', '飼槽（空）')}${has('feed-tank') ? sp('feed-tank', 'sm') : ''}${n ? raw('push-feed', '🧹', 'sm', '給餌') : ''}${has('water-cup') ? sp('water-cup', 'sm') : ''}${has('cattle-scale') ? sp('cattle-scale', 'sm') : ''}<span class="fm-tag">${n ? '飼槽通路' : '飼槽通路（牛がいないので給餌はお休み）'}</span></div>`;
  const fatDoor = fatIn ? `<div class="fmap in fat">
    <div class="fm-roof"><span class="fm-tag">🐂 ${has('feedlot-s') ? '肥育牛舎（小）' : '肥育牛舎（体験用）'}　${fL.length}/${fatCap()}頭</span></div>
    <div class="fm-stalls" style="grid-template-columns:repeat(${Math.min(6, Math.max(3, fN))},1fr)">${Array.from({ length: fN }, (_, n) => `<div class="stall ${fL[n] ? '' : 'empty'}">${fL[n] ? fc(fL[n]) : ''}</div>`).join('')}</div>
    ${fAlley(fL.length)}
    ${has('feedlot-l') ? `<div class="fm-roof"><span class="fm-tag">🏚️ 肥育牛舎（大）　${fPens.reduce((s, p) => s + p.cattle.length, 0)}頭・${fPens.filter(p => p.cattle.length).length}/${(F.shop.find(s => s.id === 'feedlot-l') || {}).pens || 4}房</span></div>
    <div class="fm-pens">${Array.from({ length: (F.shop.find(s => s.id === 'feedlot-l') || {}).pens || 4 }, (_, n) => { const pn = fPens[n]; const cs = pn ? pn.cattle : []; return `<div class="pen ${cs.length ? '' : 'empty'}"><b>${n + 1}番房${cs.length ? `・${Math.floor(fatMonth(cs[0]))}か月齢` : '（空き）'}</b>${cs.map(fc).join('')}</div>`; }).join('')}</div>
    ${fAlley(fPens.some(p => p.cattle.length))}` : ''}
  </div>` : '';
  const tab = mapTab === 'fat' && !fatIn ? 'in' : mapTab;
  V().innerHTML = back() + `<h2>🗺️ ${esc(f.name || 'わたしの牧場')} 全体図</h2>
  <p class="small">牧場Lv${farmLv()}・${title()}・設備 ${owned}/${total}・${cows.length}/${nCap}頭（牛舎 ${stallCows.length}・放牧地 ${outCows.length}・子牛 ${calves.length}）${f.corp ? '・法人' : ''}${f.honors.nogyoshi ? '・🎖️農業士' : ''}${f.honors.award ? '・🏆' : ''}${f.honors.emperor ? '・🏅' : ''}</p>
  <div class="row" style="margin-bottom:6px"><button class="btn ${tab === 'out' ? 'pri' : ''}" data-mt="out">🌳 牧場（外）</button><button class="btn ${tab === 'in' ? 'pri' : ''}" data-mt="in">🏠 牛舎の中</button>${fatIn ? `<button class="btn ${tab === 'fat' ? 'pri' : ''}" data-mt="fat">🐂 肥育牛舎の中</button>` : ''}<button class="btn ${tab === 'list' ? 'pri' : ''}" data-mt="list">📋 設備の一覧</button></div>
  ${tab === 'out' ? outdoor : tab === 'in' ? indoor : tab === 'fat' ? fatDoor : `<div class="map">
    ${zones.map(([name, ids, cls]) => `<div class="zone ${cls}"><b>${esc(name)}</b><div class="lots">${ids.map(lot).join('')}</div></div>`).join('')}
    ${gifts.length ? `<div class="zone z-gift"><b>いただいた贈り物</b><div class="lots">${gifts.map(s => `<div class="lot own">${pic(s.img, s.emoji, 'lotimg', s.label)}<span class="lotname">${esc(s.label.replace(/（.*?）/, ''))}</span></div>`).join('')}</div></div>` : ''}
  </div>`}
  <p class="muted small">${tab === 'fat' ? `肥育牛舎（小）は1頭ずつの房、（大）は同じ月齢の牛をまとめて飼う房です。牛をタップすると肥育牛のカードが開きます。${fAll ? '' : '肥育牛を導入すると、ここに入ります。'}` : tab === 'in' ? `牛床は${nCap}頭分。空いている牛床は、子牛が育つか初妊牛を導入すると埋まります。牛をタップすると台帳が開きます。` : tab === 'out' ? '設備を建てると、この絵の中に増えていきます。牛舎をタップすると中が見られます。' : ''}</p>
  <a class="btn block" href="#farm/shop" style="margin-top:8px">🏗️ 設備を見る</a>`;
  V().querySelectorAll('[data-mt]').forEach(b => b.onclick = () => { mapTab = b.dataset.mt; viewMap(); });
  V().querySelectorAll('[data-fac]').forEach(b => b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); facInfo(b.dataset.fac); });
  V().querySelectorAll('[data-fatbarn]').forEach(b => b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); mapTab = 'fat'; viewMap(); });
  V().querySelectorAll('.fmap [title]:not([data-fac]):not([data-in]), .fscene [title]:not([data-fac]):not([data-in])').forEach(b => { if (!b.title || b.closest('a')) return; b.style.cursor = 'pointer'; b.onclick = () => A.toast(b.title); });   // 設備の一覧にない物（飼槽・集乳車など）は、名前を小さく出す
  const bi = V().querySelector('[data-in]'); if (bi) bi.onclick = ev => { ev.preventDefault(); mapTab = 'in'; viewMap(); };
}

/* ---------- 法人化 ---------- */
let kq = null;
function viewCorp() {
  const C2 = F.corp; const lv = farmLv(); const n = all().length;
  if (KIDS && f.corp && f.corp.kessan) { f.corp.kessan = null; f.msg.push('📒 決算を無事に終えました'); A.save(); }
  if (f.corp && f.corp.kessan && !kq) {
    kq = { qs: A.shuffle(D.quiz.items.filter(q => q.cat === 'seido')).slice(0, C2.selfQs).map(q => ({ q, order: A.shuffle(q.c.map((_, i) => i)), pick: null })), n: 0, ok: 0 };
  }
  if (kq) {
    const it = kq.qs[kq.n]; const q = it.q; const done = it.pick !== null;
    V().innerHTML = back() + `<h2>📒 決算（会計ソフトで自分で）</h2><p class="small">年に一度の決算です。制度の理解が問われます。${kq.n + 1} / ${kq.qs.length}</p>
    <div class="card"><p class="q">${esc(q.q)}</p>${it.order.map((oi, k) => `<button class="btn opt ${done && oi === q.a ? 'ok' : ''} ${done && k === it.pick && oi !== q.a ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${esc(q.c[oi])}</button>`).join('')}${done ? `<p>${esc(q.ex)}</p>` : ''}</div>${done ? '<button class="btn pri block" id="nx">次へ</button>' : ''}`;
    V().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { it.pick = +b.dataset.k; const ok = it.order[it.pick] === q.a; if (ok) kq.ok++; A.record(q, ok); A.save(); viewCorp(); });
    const nx = $('nx'); if (nx) nx.onclick = () => {
      kq.n++; if (kq.n < kq.qs.length) return viewCorp();
      const miss = kq.qs.length - kq.ok; f.corp.kessan = null;
      if (miss >= 2) { spend(C2.penalty); f.msg.push(`📒 決算でミスが見つかり、追徴 ${C2.penalty}LP。税理士に頼むと安心です`); } else f.msg.push('📒 決算を無事に終えました');
      kq = null; A.save(); location.hash = '#farm';
    };
    return;
  }
  const can = !f.corp && lv >= C2.needLv && n >= C2.needHead;
  V().innerHTML = back() + `<h2>🏛️ 経営の形</h2>
  <div class="card">${pic('corp-sign', '🏛️', 'spr md', '法人')}<b>${f.corp ? `法人経営（${f.corp.since}〜）` : '家族経営（個人）'}</b>
  ${f.corp ? `<p class="small">従業員 ${f.corp.staff}人・決算：${f.corp.acct === 'tax' ? '税理士に依頼' : '会計ソフトで自分で'}・毎月の固定費 約${C2.insOwner + f.corp.staff * C2.staffPay + (f.corp.acct === 'tax' ? C2.taxAcct : C2.software)}LP</p>` : ''}</div>
  ${!f.corp ? `<div class="card small"><b>法人化すると</b><br><b>良い点</b><ul style="margin:4px 0;padding-left:1.2em">${C2.pros.map(x => `<li>${esc(x)}</li>`).join('')}</ul><b>負担</b><ul style="margin:4px 0;padding-left:1.2em">${C2.cons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p>法人化の目安（ゲーム設定）：牧場Lv${C2.needLv}以上・${C2.needHead}頭以上（今：Lv${lv}・${n}頭）。設立費用 ${C2.setup}LP。</p><p class="muted">${esc(C2.note)}</p>
    <label class="small">決算のやり方</label><select id="ac"><option value="tax">税理士に頼む（${C2.taxAcct}LP/月）</option><option value="self">会計ソフトで自分で（${C2.software}LP/月・年1回の決算問題）</option></select>
    <button class="btn pri block" id="go" style="margin-top:8px" ${can && money() >= C2.setup ? '' : 'disabled'}>法人化する（${C2.setup}LP）</button></div>`
  : `<div class="card"><b>従業員</b>（やる気：${moraleLabel()}）<p class="small">やる気は放っておくと毎月下がります。社員旅行・健康診断などの福利厚生で上がり、低いと突然辞めたり作業が雑になったりします。1人ごとに、毎月${C2.staffPay}LP（給与・社会保険）。飼える頭数+${C2.staffCap}、留守のときに牛を見てくれます（体調が崩れるまでの日数も延びます）。</p>
    <div class="row"><button class="btn" id="hire" ${f.corp.staff >= 3 || hireBlock() ? 'disabled' : ''}>1人雇う</button><button class="btn" id="fire" ${f.corp.staff ? '' : 'disabled'}>1人減らす</button></div>${hireBlock() ? `<p class="small" id="hireWhy" style="color:var(--red);margin:6px 0 0">今は雇えません：${hireBlock()}</p>` : ''}</div>
    <div class="card"><b>決算</b><div class="row" style="margin-top:6px"><button class="btn ${f.corp.acct === 'tax' ? 'pri' : ''}" data-ac="tax">税理士</button><button class="btn ${f.corp.acct === 'self' ? 'pri' : ''}" data-ac="self">会計ソフト</button></div></div>
    <div class="card small"><b>融資</b>（設備の画面で 2,000LP 以上の設備を「融資で導入」できます）<br>${f.loans.length ? f.loans.map(l => `${esc(l.label)}：毎月${l.monthly}LP・残り${l.left}か月`).join('<br>') : '返済中の融資はありません'}</div>
    <p class="muted small">${esc(C2.note)}</p>`}
  <a class="btn block" href="#farm/report">📈 経営レポート</a>
  <a class="btn block" href="#farm/honors" style="margin-top:6px">🎖️ 認定・表彰</a>`;
  const go = $('go'); if (go) go.onclick = async () => {
    if (!await askOk('法人化します。毎月の固定費がかかり、個人経営には戻せません。よろしいですか？')) return;
    spend(C2.setup); f.corp = { since: today(), staff: 0, acct: $('ac').value, kessan: null }; f.msg.push('🏛️ 法人化しました。社会保険の手続きと、毎月の固定費が始まります'); A.save(); location.hash = '#farm';
  };
  const hi = $('hire'); if (hi) hi.onclick = () => { if (hireBlock()) return; f.corp.staff++; A.save(); keep(viewCorp); };
  const fi = $('fire'); if (fi) fi.onclick = () => { f.corp.staff--; A.save(); keep(viewCorp); };
  V().querySelectorAll('[data-ac]').forEach(b => b.onclick = () => { f.corp.acct = b.dataset.ac; A.save(); keep(viewCorp); });
}

/* ---------- 経営レポート ---------- */
function viewReport() {
  const mo = f.month;
  const cur = { m: mo.m + '（途中）', milk: Math.round(mo.milk), feed: Math.round(mo.feedLp), self: mo.all ? Math.round(mo.own / mo.all * 100) : 0, scc: mo.scc.length ? Math.round(mo.scc.reduce((a, b) => a + b, 0) / mo.scc.length) : 1, calv: mo.calv, inLp: Math.round(mo.inLp), outLp: Math.round(mo.outLp), herd: all().length };
  const ints = all().flatMap(c => c.calv.slice(1).map((d, i) => (d - c.calv[i]) * F.time.farmDays));
  const ci = ints.length ? Math.round(ints.reduce((a, b) => a + b, 0) / ints.length) : null;
  const rows = [cur, ...f.reports];
  V().innerHTML = back() + `<h2>📈 経営レポート</h2>
  ${KIDS ? `<div class="card small">今月 ゲームでかせいだポイント <b>${mo.q || 0}</b>。ゲームをがんばった月ほど、設備の収入と乳代ボーナスが ふえます。</div>` : `<div class="card small">今月の正解 <b>${mo.q || 0}</b>問。設備の収入は ${F.lp.incomeQ}問で満額、乳代ボーナスも正解が少ないと減ります（学ぶほど経営が回ります）。</div>
  <div class="card small"><b>🐄 牛群検定の力</b>（合格したレベルの効果）<br>${window.KENTEI_UI ? KENTEI_UI.effects.map((e, i) => i ? `<span style="${kl(i) ? '' : 'opacity:.45'}">${kl(i) ? '✅' : '⬜'} Lv.${i} ${esc(e)}</span>` : '').filter(Boolean).join('<br>') : ''}<br><a href="#learn/k">道場へ →</a></div>`}
  <div class="card small">平均分娩間隔：${ci ? ci + '日' : 'データなし'}・飼料在庫：粗飼料 ${Math.floor(f.stock.rough)}／配合 ${Math.floor(f.stock.conc)}・圃場 ${f.fields.length}枚</div>
  <div class="tw"><table><tr><th>月</th><th class="num">出荷乳量</th><th class="num">飼料費</th><th class="num">自給率</th><th>乳質</th><th class="num">分娩</th><th class="num">収入</th><th class="num">支出</th></tr>
  ${rows.map(r => `<tr><td>${esc(r.m)}</td><td class="num">${r.milk}kg</td><td class="num">${r.feed}</td><td class="num">${r.self}%</td><td>${F.sccLabel[r.scc]}</td><td class="num">${r.calv}</td><td class="num">${r.inLp}</td><td class="num">${r.outLp}</td></tr>`).join('')}</table></div>
  <p class="muted small">ゲーム設定：お世話1日＝牛の時間で約10日。乳量・金額は学習のための目安で、実際の経営指標ではありません。収入・支出の単位はLP。</p>`;
}

/* ---------- 公共牧場への預託（夏の放牧） ---------- */
const fyOf = t => Number(t.slice(0, 4)) - (Number(t.slice(5, 7)) < 4 ? 1 : 0);   // 年度（4月始まり）
function pasState() {
  const P = F.pasture; f.pas = f.pas || { use: {}, closed: {}, last: {}, fy: fyOf(fToday()) };
  P.list.forEach(p => { if (f.pas.use[p.id] == null) f.pas.use[p.id] = p.use; });
  return f.pas;
}
function pasReturn() {   // 退牧（暦が放牧期間の終わりを過ぎたら帰ってくる）
  const P = F.pasture; const t = fToday();
  const back = (f.away || []).filter(a => a.pub && a.untilF < t);
  if (!back.length) return;
  back.forEach(a => pasHome(a, false));
  f.away = f.away.filter(a => !(a.pub && a.untilF < t)); A.save();
}
function pasHome(a, early) {
  const P = F.pasture; const c = a.cow; const days = Math.max(0, f.careDays - a.fromD); let aiNote = ''; const bl = a.bad || 0;
  c.age += days; c.gp = (c.gp || 0) + Math.round(days / 2);
  const full = days >= 10; const fit0 = !(c.preg > 0) && c.parity === 0 && c.age >= F.time.breedAge;
  if (a.aiAt != null && c.bred) {   // 預けている間に授精してもらった牛（たよりで知らせた分）
    if (c.bred.ok) { c.bred.checked = true; c.preg = clamp(f.careDays - a.aiAt, 1, F.time.gestation - 2); aiNote = '。牧場で人工授精をしてもらい、受胎して帰ってきました'; }
    else { c.preg = 0; c.cyc = 0; c.bred = null; aiNote = '。牧場で人工授精をしてもらいましたが、受胎は確かめられませんでした'; }
  } else if (c.preg > 0) { if (c.bred && !c.bred.ok) { c.preg = 0; c.cyc = 0; c.bred = null; } else { if (c.bred) c.bred.checked = true; c.preg = Math.min(c.preg + days, F.time.gestation - 2); } }
  if (a.long && !early) { const sr = sireById(f.sire) || F.sires[0]; if (!(c.preg > 0)) breed(c, sr, f.sexed && !sr.beef, true); if (c.bred) { c.bred.ok = true; c.bred.checked = true; } c.preg = F.time.gestation - (F.pasture.longBefore || 10); aiNote = '。種付けも済み、お産が近い妊娠牛になっています'; }
  else if (full && a.ai && !a.long && a.aiAt == null && !a.aiTry && fit0) {
    if (bl) aiNote = '。体調が整わず、人工授精は見送られました';
    else {   // 人工授精のある牧場：適期の牛は授精してもらえる（たよりが届く前に帰ってきた場合）
      const sr = sireById(f.sire) || F.sires[0]; breed(c, sr, f.sexed && !sr.beef, true);
      if (c.bred && c.bred.ok) { c.bred.checked = true; c.preg = clamp(days - 5, 1, F.time.gestation - 2); aiNote = '。牧場で人工授精をしてもらい、受胎して帰ってきました'; } else { c.preg = 0; c.cyc = 0; c.bred = null; }
    }
  }
  let note;
  if (bl) {   // 預け先に合わなかった牛：知らせの段階が進むほど、やせて帰ってくる（放牧の効果は出ない）
    if (bl >= 2) { c.bcs = clamp(c.bcs - (bl >= 3 ? 0.5 : 0.25), 2, 4.5); c.coat = clamp((c.coat || 60) - (bl >= 3 ? 20 : 10), 0, 100); }
    if (bl >= 3) c.hoof = clamp((c.hoof || 85) - 10, 0, 100);
    note = bl >= 3 ? `預け先に合わず、すっかりやせて帰ってきました（BCS・毛づや・蹄の状態↓）。治療費${P.sickCost}LPがかかりました` : bl === 2 ? '預け先に合わず、やせて帰ってきました（BCS・毛づや↓）' : '預け先になじめず、放牧の効果は出ませんでした';
    if (bl >= 3) spend(P.sickCost, '放牧中の治療費');
    if (early && bl < 3) note += '。早めに連れて帰ったので、軽く済みました';
  } else {
    if (full) { c.hoof = clamp((c.hoof || 85) + 15, 0, 100); c.coat = clamp((c.coat || 60) + 10, 0, 100); c.bcs = clamp(c.bcs, 3, 3.5); c.grazed = (c.grazed || 0) + 1; }
    note = full ? '足腰がしっかりしました（蹄の状態・毛づや↑）' : '預けた期間が短く、放牧の効果は出ませんでした';
    if (full && a.fit === 'good') { c.coat = clamp(c.coat + 8, 0, 100); c.gp += 3; note += '。預け先との相性がよく、体もひとまわり大きくなりました'; }
    if (full && rnd() < P.sick) { spend(P.sickCost, '放牧中の治療費'); note += `。放牧中に体調を崩し、治療費${P.sickCost}LPがかかりました`; }
  }
  f.msg.push(`🏞️ ${c.name || '牛'}が${a.to}から${early ? '早めに' : ''}帰ってきました。${note}${aiNote}`);
  const hold = !early && all().length >= cap();
  if (hold) holdAdd(c, 'back', false); else f.herd.push(c);   // 牛舎がいっぱい：外で待たせて、行き先を決めてもらう
  if (!early) annPush({ k: 'back', name: c.name || '牛', to: a.to, cid: c.id, hold: hold ? 1 : 0 });   // 自分で早めに連れて帰ったときは出さない
}
function pasYear(fy) {   // 年度が替わるとき：利用の少ない牧場は休止することがある（ゲーム設定）
  const P = F.pasture; const s = pasState(); if (s.fy === fy) return; 
  const open = () => P.list.filter(p => !s.closed[p.id] && !p.ext);
  P.list.forEach(p => { if (s.closed[p.id] || p.ext) return;
    s.use[p.id] = clamp(s.use[p.id] + (s.last[p.id] === s.fy ? 6 : -(2 + Math.floor(rnd() * 4))), 15, 95); });
  const weak = open().filter(p => s.use[p.id] < P.closeUse && s.last[p.id] !== s.fy && !(f.away || []).some(a => a.pub === p.id));
  if (weak.length && open().length > P.keepOpen && rnd() < 0.5) {
    const p = weak.sort((a, b) => s.use[a.id] - s.use[b.id])[0]; s.closed[p.id] = fy;
    f.msg.push(`🏞️ ${p.name}が、預託頭数の減少で今年度から休止になりました（ゲーム内の出来事）。利用が減ると、公共牧場は維持が難しくなります`);
  }
  s.fy = fy;
}
function pasTerms(pick, t) {   // 牧場ごとの入牧の時期・期間・預託料（公共牧場の画面と、牛舎に入りきらない牛の行き先で共通）
  const P = F.pasture; const m = mon(t); const yr = !!(pick && pick.allYear);
  const op = (pick && pick.open) || P.open; const end = (pick && pick.end) || `${String(P.endMonth).padStart(2, '0')}-31`; const fee = (pick && pick.fee) || P.fee;
  const inSeason = yr || (m >= op[0] && m <= op[1]);
  const untilF = yr ? SH.addDays(t, P.yearDays || 180) : `${t.slice(0, 4)}-${end}`;
  const endL = yr ? '約半年後' : `${Number(end.slice(0, 2))}月${Number(end.slice(3))}日ごろ`;
  const careLeft = Math.max(1, Math.ceil((new Date(untilF) - new Date(t)) / 864e5 / F.time.farmDays));
  return { yr, op, end, fee, inSeason, untilF, endL, careLeft, long: !!(pick && pick.long) };
}
function pasNeed(c) { const T = F.time; return Math.max(5, Math.max(0, T.breedAge - c.age) + (T.gestation - (F.pasture.longBefore || 10)) - (c.preg > 0 ? c.preg : 0)); }   // 県外：お産が近くなるまでの日数
function pasOffers(c, t = fToday()) {   // この牛を今受け入れてくれる公共牧場（生まれたばかりの子牛は calfOk の牧場だけ）
  if (KIDS || !F.pasture || !F.subsidy || !c || c.main || c.parity !== 0 || c.sex !== 'F' || c.breed === 'f1') return [];
  const P = F.pasture; const s = pasState(); const young = c.age < P.minAge;
  return P.list.filter(p => !s.closed[p.id] && (!young || (P.calfOk || []).includes(p.id))).map(p => {
    const T2 = pasTerms(p, t); if (!T2.inSeason) return null;
    const days = T2.long ? pasNeed(c) : T2.careLeft;
    return { p, cost: Math.round(days * T2.fee + P.check + p.trans), untilF: T2.long ? SH.addDays(t, days * F.time.farmDays) : T2.untilF, long: T2.long, endL: T2.long ? 'お産が近い妊娠牛になって' : T2.endL + 'に' };
  }).filter(Boolean);
}
/* ---------- 牛舎に入りきらない牛（子牛の誕生・帰ってきた牛）：行き先が決まるまで外で待たせる ---------- */
const holds = () => (f.calfHold = Array.isArray(f.calfHold) ? f.calfHold : []);
const holdCfg = () => Object.assign({ days: 2 }, F.calfHold || {});
function holdPrice(c) { return c.breed === 'f1' ? f1Price(c) : c.parity >= 1 ? F.sell.cow : F.sell.heifer; }
const holdPasOk = () => !KIDS && !!F.pasture && !!F.subsidy;
function holdAdd(c, why, inCare, log) {
  const D = holdCfg().days; holds().push({ cow: c, why, due: f.careDays + D + (inCare ? 1 : 0), d: today() }); f.names[c.id] = c.name;
  const what = why === 'birth' ? `子牛の${c.name}が生まれました。` : `${c.name || '牛'}が帰ってきました。`;
  (log || f.msg).push(KIDS ? `🐮 ${what}でも、牛舎がいっぱいです。農場の画面で、どうするか決めましょう（お世話${D}回のうちに決めないと、市場に売ります）`
    : `🐮 ${what}牛舎がいっぱいです（${all().length}/${cap()}頭）。農場の画面で${holdPasOk() ? '「公共牧場に預ける」か「売る」か' : '「売る」か'}を決めてください。お世話${D}日のうちに決めないと、市場へ出荷します`);
}
function holdTick(log) {   // 期限までに決まらなかった牛は、市場へ出荷する（ゲームが止まらないように）
  const L = holds(); if (!L.length) return;
  L.filter(h => f.careDays >= h.due).forEach(h => { const p = holdPrice(h.cow); earnF(p, '牛の販売');
    log.push(KIDS ? `⏰ ${h.cow.name || '牛'}の行き先が決まらなかったので、市場に売りました（+${p}LP）` : `⏰ ${h.cow.name || '牛'}の行き先が期限までに決まらなかったので、市場へ出荷しました（+${p}LP）`); });
  f.calfHold = L.filter(h => f.careDays < h.due);
}
function holdCard() {
  const L = holds(); if (!L.length) return ''; const room = all().length < cap(); const pasOk = holdPasOk();
  return L.map(h => { const c = h.cow; const offs = pasOffers(c); const price = holdPrice(c); const n = Math.max(1, h.due - f.careDays);
    const lpOk = o => money() >= o.cost && !f.debt;
    return `<div class="card evcard evtop bad" data-hold="${c.id}">${(k => asset(k) ? `<span style="float:right;width:84px;margin:0 0 4px 8px">${pic(k, '', 'sbj', '')}</span>` : '')(h.why !== 'birth' && asset('pasture-home') ? 'pasture-home' : 'calf-hold')}<b>🐮 ${h.why === 'birth' ? `子牛の${esc(c.name)}が生まれました` : `${esc(c.name || '牛')}が帰ってきました`}。牛舎がいっぱいです</b>
    <div class="small">${KIDS ? `牛舎に入れません（${all().length}/${cap()}頭）。決めないと、お世話を${n}回したときに市場に売ります。` : `牛舎に空きがありません（${all().length}/${cap()}頭）。行き先を決めてください。決めないと、お世話を${n}回終えたときに市場へ出荷します。`}</div>
    <div class="row" style="margin-top:6px">${room ? `<button class="btn pri" data-hin="${c.id}">牛舎に入れる</button>` : ''}${pasOk ? offs.map(o => `<button class="btn" data-hpas="${c.id}:${o.p.id}" ${lpOk(o) ? '' : 'disabled'}>公共牧場に預ける：${esc(o.p.name)}（${o.cost}LP）</button>`).join('') : ''}<button class="btn" data-hsell="${c.id}">売る（+${price}LP）</button></div>
    ${pasOk && !offs.length ? `<div class="small muted">今、${c.age < F.pasture.minAge ? '生まれたばかりの子牛を' : 'この牛を'}受け入れている公共牧場はありません。</div>` : ''}${pasOk && offs.length && !offs.some(lpOk) ? `<div class="small muted">${f.debt ? 'つけがある間は預けられません。' : '預託料のLPが足りません。'}</div>` : ''}</div>`; }).join('');
}
function bindHold() {
  const find = id => holds().find(h => h.cow.id === id); const drop = h => { f.calfHold = holds().filter(x => x !== h); };
  V().querySelectorAll('[data-hsell]').forEach(b => b.onclick = async () => {
    const h = find(b.dataset.hsell); if (!h) return; const p = holdPrice(h.cow);
    if (!await askOk(`${h.cow.name || '牛'}を市場に売ります（+${p}LP）。`)) return;
    if (!holds().includes(h)) return;
    earnF(p, '牛の販売'); drop(h); f.msg.push(`🐮 ${h.cow.name || '牛'}を市場へ出荷しました（+${p}LP）`); A.save(); viewHome();
  });
  V().querySelectorAll('[data-hin]').forEach(b => b.onclick = () => {
    const h = find(b.dataset.hin); if (!h) return; if (all().length >= cap()) { A.toast('牛舎がいっぱいです'); return; }
    drop(h); f.herd.push(h.cow); f.names[h.cow.id] = h.cow.name; f.msg.push(`🐮 ${h.cow.name || '牛'}を牛舎に入れました`); A.save(); viewHome();
  });
  V().querySelectorAll('[data-hpas]').forEach(b => b.onclick = async () => {
    const [id, pid] = b.dataset.hpas.split(':'); const h = find(id); if (!h) return;
    const o = pasOffers(h.cow).find(x => x.p.id === pid); if (!o) { A.toast('今は受け入れてもらえません'); viewHome(); return; }
    if (money() < o.cost || f.debt) { A.toast('預託料のLPが足りません'); return; }
    const s = pasState();
    if (s.use[o.p.id] >= 85 && rnd() < 0.4) { A.toast(`${o.p.name}は今年は満員で、受け入れてもらえませんでした。ほかの牧場を選んでください`); return; }
    if (!await askOk(`${o.p.name}に${h.cow.name || '牛'}を預けます（${o.cost}LP）。${o.endL}帰ってきます。`)) return;
    if (!holds().includes(h)) return;
    spendF(o.cost, '公共牧場の預託料'); drop(h);
    f.away.push({ cow: h.cow, until: '9999-12-31', untilF: o.untilF, long: o.long, fromD: f.careDays, to: o.p.name, pub: o.p.id, ai: !!o.p.ai });
    if (!o.p.ext) { s.last[o.p.id] = fyOf(fToday()); s.use[o.p.id] = clamp(s.use[o.p.id] + 1, 15, 95); }
    f.msg.push(`🏞️ ${h.cow.name || '牛'}を${o.p.name}に預けました`); A.save(); viewHome();
  });
}
function viewPasture() {
  if (KIDS || !F.pasture) return viewHome();
  const P = F.pasture; const s = pasState(); const t = fToday(); const m = mon(t);
  const cand = f.herd.filter(c => c.parity === 0 && c.age >= P.minAge && !lactating(c));
  const mine = (f.away || []).filter(a => a.pub);
  const st = viewPasture.st = viewPasture.st || { p: '', cows: {} };
  const pick = P.list.find(p => p.id === st.p && !s.closed[p.id]);
  const { op, fee, inSeason, untilF, endL, careLeft, long } = pasTerms(pick, t); void m;
  const ids = Object.keys(st.cows).filter(id => st.cows[id] && cand.some(c => c.id === id));
  const T = F.time; const need = pasNeed;
  const days = c => long ? need(c) : careLeft;
  const sel = cand.filter(c => ids.includes(c.id));
  const cost = pick ? Math.round(sel.reduce((a, c) => a + days(c) * fee + P.check, 0) + (ids.length ? pick.trans : 0)) : 0;
  V().innerHTML = back() + `<h2>🏞️ 公共牧場に預ける</h2>
  ${(k => asset(k) ? `<span style="float:right;width:96px;margin:0 0 4px 8px">${pic(k, '', 'sbj', '')}</span>` : '')(mine.length ? 'pasture-life' : 'pasture-send')}
  <div class="card small">公共牧場に、育成牛（まだお産をしていない牛）を預けられます。預けている間は<b>牛舎の枠が空き</b>、えさ代と世話がかかりません。夏の放牧は、牧場ごとの期間に入牧して秋に帰ります。<b>通年</b>の牧場は、いつでも預けられます（約半年）。<b>県外の預託育成牧場</b>は、種付けまで任せて、お産が近くなるまで長く預けます。<br><span class="muted">${esc(calLabel())}</span></div>
  ${mine.length ? `<div class="card"><b>預けている牛</b>${mine.map(a => `<div class="row" style="align-items:center;margin-top:6px"><span style="flex:1" class="small">${esc(a.cow.name || '牛')}（${esc(a.to)}）${a.bad ? '<br><b style="color:var(--red)">⚠️ 気になる知らせが届いています</b>' : a.pg ? '<br>妊娠を確認' : a.aiAt != null ? '<br>人工授精ずみ' : ''}</span><button class="btn${a.bad ? ' pri' : ''}" data-back="${a.cow.id}">早めに連れて帰る</button></div>`).join('')}<p class="muted small">早めに連れて帰っても、預託料は戻りません。</p></div>` : ''}
  <h3>牧場を選ぶ</h3>
  ${P.list.map(p => { const cl = s.closed[p.id]; const u = s.use[p.id];
    return `<label class="card row" style="align-items:center;flex-wrap:nowrap;${cl ? 'opacity:.5' : ''}"><input type="radio" name="pp" value="${p.id}" ${st.p === p.id && !cl ? 'checked' : ''} ${cl ? 'disabled' : ''}>
    <div style="flex:1"><b>${esc(p.name)}</b> <span class="small muted">${esc(p.city)}${p.op ? '・' + esc(p.op) : ''}</span>
    <div class="small">${p.ext ? `輸送費 ${p.trans}LP・預託料 ${p.fee}LP/日・<b>いつでも預けられる</b>・<b>妊娠牛で帰ってくる</b>` : cl ? '<b style="color:var(--red)">休止中</b>（預託頭数の減少のため・ゲーム内の出来事）' : `利用率 ${u}%（${u < P.closeUse ? '<b style="color:var(--red)">利用が少なく、休止のおそれ</b>' : u >= 85 ? '混んでいます' : '空きあり'}）・運搬費 ${p.trans}LP${p.allYear ? '・<b>通年受け入れ</b>' : `・${(p.open || P.open)[0]}〜${(p.open || P.open)[1]}月に入牧`}・預託料 ${p.fee || P.fee}LP/日${p.ai ? '・<b>人工授精あり</b>' : ''}`}</div>
    ${p.fact ? `<div class="small muted">${esc(p.fact)}</div>` : ''}</div></label>`; }).join('')}
  <h3>預ける牛を選ぶ</h3>
  ${!inSeason ? `<div class="card small">${pick ? esc(pick.name) + 'は、' : ''}今は入牧の時期ではありません（${op[0]}〜${op[1]}月に申し込めます）。冬は牧草が伸びないため、夏を中心に利用する牧場が多くなっています。通年受け入れの牧場なら、今でも預けられます。</div>`
    : !cand.length ? '<div class="card small">預けられる育成牛がいません（お産をしていない牛が対象です。主役の牛は預けられません）。</div>'
    : `<div class="card">${cand.map(c => `<label class="row small" style="align-items:center;margin:4px 0"><input type="checkbox" data-pc="${c.id}" ${st.cows[c.id] ? 'checked' : ''}> ${esc(c.name || '牛')}（${STN[herdStage(c)]}${c.preg > 0 ? '・妊娠中' : ''}）</label>`).join('')}
      <p class="small">${pick ? `${esc(pick.name)}に${ids.length}頭：<b>${cost}LP</b>（預託料 ${fee}LP×${long ? '牛ごとの日数（' + (sel.map(c => '約' + need(c) + '日').join('・') || '—') + '）' : `約${careLeft}日×頭数`}、衛生検査・ワクチン ${P.check}LP×頭数、運搬費 ${pick.trans}LP）` : '牧場を選んでください'}</p>
      <button class="btn pri block" id="pgo" ${pick && ids.length && money() >= cost && !f.debt ? '' : 'disabled'}>入牧を申し込む</button>
      ${pick && s.use[pick.id] >= 85 ? '<p class="muted small">混んでいる牧場は、受け入れを断られることがあります。</p>' : ''}</div>`}
  <details class="small"><summary>出典等</summary><p class="muted small">${esc(P.note)}<br>出典：${P.src.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join('／')}</p></details>`;
  V().querySelectorAll('[name="pp"]').forEach(r => r.onchange = () => { st.p = r.value; keep(viewPasture); });
  V().querySelectorAll('[data-pc]').forEach(b => b.onchange = () => { st.cows[b.dataset.pc] = b.checked; keep(viewPasture); });
  V().querySelectorAll('[data-back]').forEach(b => b.onclick = async () => {
    const a = f.away.find(x => x.pub && x.cow.id === b.dataset.back); if (!a) return;
    if (all().length >= cap()) { A.toast('牛舎がいっぱいで、連れて帰れません'); return; }
    if (!await askOk(`${a.cow.name || '牛'}を早めに連れて帰ります。預託料は戻りません。`)) return;
    pasHome(a, true); f.away = f.away.filter(x => x !== a); A.save(); keep(viewPasture);
  });
  const go = $('pgo'); if (go) go.onclick = async () => {
    if (s.use[pick.id] >= 85 && rnd() < 0.4) { A.toast(`${pick.name}は今年は満員で、受け入れてもらえませんでした。ほかの牧場を選んでください`); return; }
    if (!await askOk(`${pick.name}に${ids.length}頭を預けます（${cost}LP）。${long ? 'お産が近い妊娠牛になって' : endL + 'に'}帰ってきます。`)) return;
    spendF(cost, '公共牧場の預託料');
    ids.forEach(id => { const c = f.herd.find(x => x.id === id); f.herd = f.herd.filter(x => x.id !== id); f.away.push({ cow: c, until: '9999-12-31', untilF: long ? SH.addDays(t, need(c) * T.farmDays) : untilF, long, fromD: f.careDays, to: pick.name, pub: pick.id, ai: !!pick.ai }); });
    if (!pick.ext) { s.last[pick.id] = fyOf(t); s.use[pick.id] = clamp(s.use[pick.id] + ids.length, 15, 95); }
    f.msg.push(`🏞️ ${pick.name}に${ids.length}頭を預けました`); st.cows = {}; A.save(); keep(viewPasture);
  };
}

/* ---------- 補助金（要望調査→申請→交付決定→導入→実績報告） ---------- */
function subState() {
  f.sub = f.sub || { req: {}, app: null, done: [], ban: 0 }; const s = f.sub; s.req = s.req || {}; s.done = s.done || [];
  if (!s.lock) { s.lock = {}; s.judged = Object.assign({}, ...Object.keys(s.req).map(k => ({ [k]: 1 }))); }   // 以前のセーブ：更新前に出した要望は、申請の有無を問わない
  s.judged = s.judged || {}; s.appd = s.appd || {}; if (s.strike == null) s.strike = 0;
  return s;
}
/* 要望調査の現実味：要件を満たせない設備に手を挙げると普及指導員が来る。出したまま申請しないと、次の年度に不利 */
const subAdvCfg = () => Object.assign({ graceDays: 1, lvSlack: 1, lpShare: 0.5, appLpShare: 1, adoptDown: 0.5, strikeBan: 2, title: '普及指導員が来ました', lead: '今の状態で手を挙げるのは難しいです。このまま出して申請できなかったり、要件を満たせなかったりすると、次回の要望調査で不利になります。' }, F.subsidy.advisor || {});
const fracL = r => Math.abs(r - 0.5) < 0.01 ? '1/2' : Math.abs(r - 1 / 3) < 0.01 ? '1/3' : Math.abs(r - 0.25) < 0.01 ? '1/4' : Math.round(r * 100) + '%';
function subSelf(x) { const K = F.subsidy.kinds[subKind(x)]; return K ? x.cost - Math.round(x.cost * K.rate) : x.cost; }
const shopLabel = id => (F.shop.find(x => x.id === id) || {}).label || id;
function subReqIssues(x, ids) {   // 要望調査の時点で、手を挙げるのが難しい理由
  const C2 = subAdvCfg(); const out = []; const lv = farmLv(); const own = subSelf(x);
  if (lv + C2.lvSlack < x.lv) out.push(`牧場Lv${x.lv}から（今はLv${lv}）`);
  if (!reqHas(x) && !reqList(x).some(k => (ids || []).includes(k))) out.push(`先に${reqLabel(x)}の導入が必要`);
  if (x.cap && cap() >= x.cap) out.push('今の牛舎より小さい牛舎です');
  if (money() < own * C2.lpShare) out.push(`自己負担${own.toLocaleString()}LPの用意が足りない（手元${Math.floor(money()).toLocaleString()}LP）`);
  if (f.debt) out.push('つけが残っている（つけがある間は申請できません）');
  return out;
}
function subAppIssues(x) {   // 申請の時点で満たしていない要件
  const C2 = subAdvCfg(); const out = []; const lv = farmLv(); const own = subSelf(x);
  if (lv < x.lv) out.push(`牧場Lv${x.lv}が必要（今はLv${lv}）`);
  if (!reqHas(x)) out.push(`先に${reqLabel(x)}の導入が必要`);
  if (x.cap && cap() >= x.cap) out.push('今の牛舎より小さい牛舎です');
  if (money() < own * C2.appLpShare) out.push(`自己負担${Math.ceil(own * C2.appLpShare).toLocaleString()}LPを手元に用意する必要があります`);
  return out;
}
function subAdvTick(s) {   // 取り下げの期限が過ぎたら、要望はそのまま出したことになる
  const v = s.adv; if (!v || f.careDays <= v.until) return;
  const keepIds = v.ids.filter(id => (s.req[v.fy] || []).includes(id));
  if (keepIds.length) { s.lock[v.fy] = [...new Set((s.lock[v.fy] || []).concat(keepIds))];
    f.msg.push(`📝 補助金：普及指導員から指摘のあった要望（${keepIds.map(shopLabel).join('、')}）は、そのまま出されました。その年度に申請できないと、次の要望調査で不利になります`); }
  s.adv = null; A.save();
}
function subJudge(s) {   // 年度が終わったら：要望を出した設備を、その年度に申請したか
  const fy = fyOf(fToday()); const C2 = subAdvCfg();
  Object.keys(s.req).map(Number).filter(y => y < fy && !s.judged[y]).sort((a, b) => a - b).forEach(y => {
    s.judged[y] = 1; const ids = s.req[y] || []; if (!ids.length || s.ban >= y) return;   // 改善指導中で申請できなかった年度は問わない
    const miss = ids.filter(id => !f.fac[id] && !(s.appd[y] || []).includes(id) && !s.done.some(d => d.id === id && d.fy === y) && !(s.app && s.app.id === id && s.app.fy === y));
    if (!miss.length) { s.strike = 0; return; }
    s.strike++; const now = y + 1 === fy; const lb = miss.map(shopLabel).join('、');
    if (s.strike >= C2.strikeBan) { s.noReq = y + 1; s.down = y + 1; s.strike = 0;
      if (now) f.msg.push(`📝 補助金：要望を出した${lb}を、今回も申請しませんでした。続けて2回目のため、今年度の要望調査には出せません。今年度の申請も採択されにくくなります`); }
    else { s.down = y + 1;
      if (now) f.msg.push(`📝 補助金：要望を出した${lb}を、前年度に申請しませんでした。今年度の申請は採択されにくくなります。次も続くと、要望調査に出せなくなります`); }
  });
}
function subKind(s) { const K = F.subsidy.kinds; if (s.gift || s.tool || s.multi) return null; return s.cost >= K.cluster.min ? 'cluster' : s.cost >= K.local.min ? 'local' : null; }
function subBudget(kind, t = fToday()) { const b = F.subsidy.budget[kind]; const m = mon(t); return b.ok.includes(m) ? 'ok' : b.few.includes(m) ? 'few' : 'none'; }
function subReqOpen(t = fToday()) {   // 受付中の要望調査が対象にする年度（なければ null）
  const U = F.subsidy; const m = mon(t); const fy = fyOf(t);
  if (U.reqMonths.includes(m)) return fy + 1;
  if (U.addMonths.includes(m) && hash('subadd' + fy + f.cal.base) < U.addChance) return fy;
  return null;
}
function subGranted(id) { const a = subState().app; return a && a.id === id && a.st === 'granted' ? a : null; }
function subTick() {
  const s = subState(); subAdvTick(s); subJudge(s); const a = s.app; const t = fToday(); if (!a) return;
  if (a.st === 'applied' && f.careDays >= a.due) {
    const few = a.bud === 'few' && hash('subfew' + a.fy + a.id + a.at) >= F.subsidy.fewChance;
    const pen = !few && a.pen && hash('subpen' + a.fy + a.id + a.at) >= subAdvCfg().adoptDown;
    if (pen) { f.msg.push(`📝 補助金：${a.label}は不採択になりました。前年度に要望を出した設備を申請しなかったため、優先度が下がっていました`); annPush({ k: 'sub', res: 'reject', label: a.label, why: '前年度に要望を出した設備を申請しなかったため、優先度が下がっていました' }); s.done.unshift({ id: a.id, label: a.label, fy: a.fy, res: '不採択（優先度の低下）' }); s.app = null; }
    else if (few) { f.msg.push(`📝 補助金：${a.label}は、予算の残りが足りず不採択になりました。年度の早い時期に申請すると通りやすくなります`); annPush({ k: 'sub', res: 'reject', label: a.label, why: '予算の残りが足りませんでした。年度の早い時期に申請すると通りやすくなります' }); s.done.unshift({ id: a.id, label: a.label, fy: a.fy, res: '不採択（予算超過）' }); s.app = null; }
    else { a.st = 'granted'; annPush({ k: 'sub', res: 'grant', label: a.label, why: '設備の画面から「補助で導入」できます。年度内に導入と実績報告まで終えてください' }); f.msg.push(`📝 補助金：${a.label}の交付決定が出ました。設備の画面から「補助で導入」できます（年度内に導入と実績報告まで終えてください）`); }
    A.save();
  }
  if (s.app && fyOf(t) > s.app.fy) {
    const a2 = s.app; f.msg.push(`📝 補助金：${a2.label}は、年度内に${a2.st === 'built' ? '実績報告' : '導入'}が終わらず、取り消しになりました`);
    annPush({ k: 'sub', res: 'cancel', label: a2.label, why: `年度内に${a2.st === 'built' ? '実績報告' : '導入'}が終わりませんでした` }); s.done.unshift({ id: a2.id, label: a2.label, fy: a2.fy, res: '取り消し（年度内に完了せず）' }); s.app = null; A.save();
  }
}
function subMonth(m) {   // 月の締め：成果目標の確認
  const s = subState(); const U = F.subsidy;
  s.done.forEach(d => { if (!d.goal || d.checked || m < d.checkM) return; d.checked = true;
    const ok = d.goal === 'milk10' ? Math.max(...f.reports.slice(0, 3).map(r => r.milk || 0)) >= d.base * 1.1 : all().length + (f.away || []).length >= Math.ceil(d.base * 1.1);
    d.res = ok ? '成果目標を達成' : '成果目標が未達（改善指導）';
    if (ok) f.msg.push(`📝 補助金：${d.label}の成果目標（${U.goals.find(g => g.id === d.goal).label}）を達成しました`);
    else { s.ban = fyOf(fToday()) + 1; f.msg.push(`📝 補助金：${d.label}の成果目標が未達でした。改善の指導を受け、次の年度が終わるまで新しい申請ができません（ゲーム設定）`); } });
  s.done = s.done.slice(0, 12);
}
function viewSubsidy() {
  if (KIDS || !F.subsidy) return viewHome();
  const U = F.subsidy; const s = subState(); const t = fToday(); const fy = fyOf(t); const m = mon(t);
  const fyL = y => `${y - fyOf(f.cal.base) + 1}年度目`;
  const items = F.shop.filter(x => subKind(x) && !f.fac[x.id] && !(x.kidsHide && KIDS) && !fatGateWhy(x) && ((farmLv() >= x.lv && reqHas(x) && !(x.cap && cap() >= x.cap)) || (s.req[fy] || []).includes(x.id)));
  const ro = subReqOpen(t); const a = s.app; const banned = s.ban >= fy; const C2 = subAdvCfg();
  const noReq = s.noReq === fy; const down = s.down === fy; const lock = ro != null ? (s.lock[ro] || []).filter(id => !f.fac[id]) : [];
  const adv = s.adv; const advLeft = adv ? Math.max(0, adv.until - f.careDays) : 0;
  const bud = k => ({ ok: '<span class="badge b-ok">予算あり</span>', few: '<span class="badge">残りわずか</span>', none: '<span class="badge" style="background:#fde2e2">今年度は終了</span>' })[subBudget(k, t)];
  const st = viewSubsidy.st = viewSubsidy.st || { form: '', req: {} };
  const formIt = F.shop.find(x => x.id === st.form);
  const row = x => { const k = subKind(x); const K = U.kinds[k]; const inReq = (s.req[fy] || []).includes(x.id); const b = subBudget(k, t);
    const iss = subAppIssues(x);
    const why = a ? '申請中の案件があります' : banned ? '改善指導中のため申請できません' : f.debt ? 'つけがある間は申請できません' : K.needReq && !inReq ? '前年度の要望調査に出していません' : iss.length ? '要件を満たしていません：' + iss.join('・') : b === 'none' ? '今年度の予算は終わりました' : '';
    return `<div class="card row" style="align-items:center;flex-wrap:nowrap">${pic(x.img, x.emoji, 'spr md', x.label)}<div style="flex:1"><b>${esc(x.label)}</b><div class="small">${x.cost.toLocaleString()}LP → 補助 ${Math.round(x.cost * K.rate).toLocaleString()}LP（${k === 'cluster' ? '1/2' : '1/3'}）${inReq ? ' <span class="badge b-ok">要望済み</span>' : ''}</div>${why ? `<div class="small muted">${why}</div>` : ''}</div><button class="btn ${why ? '' : 'pri'}" data-ap="${x.id}" ${why ? 'disabled' : ''} style="white-space:nowrap">申請</button></div>`; };
  V().innerHTML = back() + `<h2>📝 補助金</h2>
  ${(k => asset(k) ? `<span style="float:right;width:96px;margin:0 0 4px 8px">${pic(k, '', 'sbj', '')}</span>` : '')(a && a.st === 'applied' ? 'sub-review' : a && a.st === 'granted' ? 'sub-grant' : a && a.st === 'built' ? 'sub-report' : noReq || down ? 'sub-penalty' : !a && s.done[0] && s.done[0].fy === fy && /^不採択/.test(s.done[0].res) ? 'sub-reject' : ro != null ? 'sub-survey' : 'sub-apply')}
  <div class="card small">設備の導入に、補助金を使えます。${esc(calLabel())}（${fyL(fy)}・年度は4月〜翌3月）<br>国の事業 ${bud('cluster')}　県・市町の事業 ${bud('local')}${banned ? '<br><b style="color:var(--red)">成果目標が未達だったため、改善指導中です</b>' : ''}${noReq ? '<br><b style="color:var(--red)" id="subpen">⚠️ 要望を出して申請しないことが続いたため、今年度の要望調査には出せません（申請も採択されにくくなっています）</b>' : down ? `<br><b style="color:var(--red)" id="subpen">⚠️ 前年度に要望を出した設備を申請しなかったため、今年度の申請は採択されにくくなっています${s.strike ? '（次も続くと、要望調査に出せなくなります）' : ''}</b>` : ''}</div>
  ${adv ? `<div class="card" id="advcard" style="border-color:var(--red)">${asset('advisor-stop') ? `<span style="float:right;width:84px;margin:0 0 4px 8px">${pic('advisor-stop', '', 'sbj', '普及指導員')}</span>` : ''}<b>🧑‍🌾 ${esc(C2.title)}</b><p class="small">${esc(C2.lead)}</p>
    <div class="small">${adv.ids.map(id => `<div>・<b>${esc(shopLabel(id))}</b>：${(adv.why[id] || []).map(esc).join('、')}</div>`).join('')}</div>
    <p class="small">あとお世話を${advLeft + 1}回終えるまでに取り下げれば、不利にはなりません。</p>
    <div class="row"><button class="btn pri" id="advoff">要望を取り下げる</button><button class="btn" id="advkeep">このまま出す</button></div></div>` : ''}
  ${a ? `<div class="card"><b>進行中：${esc(a.label)}</b><p class="small">${{ applied: `審査中です（あと${Math.max(0, a.due - f.careDays)}日ほど）。<b>交付決定の前に導入すると、補助の対象外になります。</b>`, granted: `交付決定済み。設備の画面で「補助で導入」を押してください（いったん全額${a.cost.toLocaleString()}LPを支払い、あとで${a.amt.toLocaleString()}LPが入ります）。年度内（3月まで）に導入と実績報告を終えます。`, built: '導入が終わりました。実績報告を出すと、補助金が支払われます。' }[a.st]}</p>
    ${a.st === 'granted' ? '<a class="btn pri" href="#farm/shop">設備の画面へ</a>' : a.st === 'built' ? `<button class="btn pri" id="rep">実績報告を出す（${Math.round(a.amt * smul('subsidy')).toLocaleString()}LPを受け取る）</button>` : ''}</div>` : ''}
  <h3>① 要望調査（前の年度に答える）</h3>
  ${ro != null && noReq ? `<div class="card small">${ro === fy ? '追加の要望調査' : '来年度に向けた要望調査'}が来ていますが、<b>今年度は要望を出せません</b>。前の年度に要望を出した設備を、続けて申請しなかったためです。</div>`
    : ro == null ? `<div class="card small">今は要望調査の時期ではありません。来年度に向けた調査は<b>${U.reqMonths[0]}月〜翌${U.reqMonths[U.reqMonths.length - 1]}月</b>に行われます。${(s.req[fy + 1] || []).length ? `<br>来年度分に出した設備：${s.req[fy + 1].map(id => esc(F.shop.find(x => x.id === id).label)).join('、')}` : ''}<br><span class="muted">年度の途中に、追加の要望調査が行われることもあります。</span></div>`
    : `<div class="card"><p class="small"><b>${ro === fy ? '追加の要望調査（今年度分）' : `来年度（${fyL(ro)}）に向けた要望調査`}が来ています。</b>導入したい設備を${U.reqMax}つまで選んで出します。出していない設備は、その年度の国の補助に申請できません。</p>
      <p class="small" style="background:#f3f7ee;border-radius:6px;padding:6px 8px">ここに並ぶのは<b>${esc(U.kinds.cluster.label)}</b>の対象（事業費${U.kinds.cluster.min.toLocaleString()}LP以上）で、補助率は<b>${fracL(U.kinds.cluster.rate)}以内</b>です。${U.kinds.local.min.toLocaleString()}〜${U.kinds.local.max.toLocaleString()}LPの設備は<b>${esc(U.kinds.local.label.replace(/（.*?）/, ""))}</b>（補助率${fracL(U.kinds.local.rate)}）で、要望調査はいらず、②の申請から直接申し込めます。補助率の1/3はゲームの設定です。</p>
      ${F.shop.filter(x => subKind(x) === 'cluster' && !f.fac[x.id]).map(x => lock.includes(x.id) ? `<label class="row small" style="align-items:flex-start;flex-wrap:nowrap;gap:6px;margin:3px 0"><input type="checkbox" data-rqlock="${x.id}" checked disabled style="flex:none;margin-top:3px"><span>${esc(x.label)}（事業費${x.cost.toLocaleString()}LP・取り下げの期限を過ぎました）</span></label>`
        : `<label class="row small" style="align-items:flex-start;flex-wrap:nowrap;gap:6px;margin:3px 0"><input type="checkbox" data-rq="${x.id}" ${(st.req[x.id] ?? (s.req[ro] || []).includes(x.id)) ? 'checked' : ''} style="flex:none;margin-top:3px"><span>${esc(x.label)}（事業費${x.cost.toLocaleString()}LP → 補助${Math.round(x.cost * U.kinds.cluster.rate).toLocaleString()}・自己負担${subSelf(x).toLocaleString()}LP${farmLv() < x.lv ? `・牧場Lv${x.lv}から` : ''}）</span></label>`).join('')}
      <button class="btn pri block" id="rqgo" style="margin-top:6px">要望調査に答える</button></div>`}
  <h3>② 申請（今年度）</h3>
  ${formIt && !a ? (() => { const k = subKind(formIt); const K = U.kinds[k]; return `<div class="card"><b>申請書：${esc(formIt.label)}</b>
    <p class="small">事業費 ${formIt.cost.toLocaleString()}LP・補助金 ${Math.round(formIt.cost * K.rate).toLocaleString()}LP・自己負担 ${(formIt.cost - Math.round(formIt.cost * K.rate)).toLocaleString()}LP<br><span class="muted">${esc(K.label)}</span></p>
    <label class="small">成果目標</label><select id="fg"><option value="">選んでください</option>${U.goals.map(g => `<option value="${g.id}">${esc(g.label)}</option>`).join('')}</select>
    <label class="small">見積書</label><select id="fq"><option value="">選んでください</option><option value="y">業者から取って添付する</option><option value="n">金額はだいたいで書く</option></select>
    <label class="small">発注・着工の時期</label><select id="fs"><option value="">選んでください</option><option value="after">交付決定を受けてから</option><option value="now">急ぐので申請と同時に</option></select>
    ${subAppIssues(formIt).length ? `<p class="small" style="color:var(--red)">要件を満たしていません：${subAppIssues(formIt).map(esc).join('・')}</p>` : ''}
    <div class="row" style="margin-top:8px"><button class="btn pri" id="fgo" ${subAppIssues(formIt).length ? 'disabled' : ''}>申請する</button><button class="btn" id="fno">やめる</button></div><p class="small" id="fmsg" style="color:var(--red)"></p></div>`; })() : ''}
  ${items.length ? items.map(row).join('') : '<div class="card small">今、補助の対象になる未導入の設備はありません（牧場Lvが上がると増えます）。</div>'}
  ${s.done.length ? `<h3>これまでの申請</h3><div class="card small">${s.done.map(d => `${fyL(d.fy)}　${esc(d.label)}：${esc(d.res)}`).join('<br>')}</div>` : ''}
  <details class="small"><summary>出典等</summary><p class="muted small">${esc(U.note)}<br>出典：${U.src.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join('／')}</p></details>`;
  V().querySelectorAll('[data-rq]').forEach(b => b.onchange = () => { st.req[b.dataset.rq] = b.checked; });
  const rq = $('rqgo'); if (rq) rq.onclick = () => {
    const ids = [...new Set(lock.concat([...V().querySelectorAll('[data-rq]')].filter(b => b.checked).map(b => b.dataset.rq)))];
    if (ids.length > U.reqMax) { A.toast(`選べるのは${U.reqMax}つまでです`); return; }
    s.req[ro] = ids; st.req = {};
    const bad = ids.filter(id => !lock.includes(id)).map(id => [id, subReqIssues(F.shop.find(x => x.id === id), ids)]).filter(([, w]) => w.length);
    if (bad.length) {   // 普及指導員が来る（取り下げの期限は、最初に指摘された日から数える）
      const until = adv && adv.fy === ro ? adv.until : f.careDays + C2.graceDays + (f.lastDay === today() ? 0 : 1);
      s.adv = { fy: ro, ids: bad.map(([id]) => id), why: Object.fromEntries(bad), until, d: today() };
      f.msg.push(`🧑‍🌾 補助金：要望調査の答えを見た普及指導員が来ました。${bad.map(([id]) => shopLabel(id)).join('、')}は、今の状態では難しいそうです。補助金の画面で、取り下げるか決めてください`);
    } else if (adv && adv.fy === ro) s.adv = null;
    A.save(); A.toast(bad.length ? '普及指導員から指摘がありました' : ids.length ? '要望調査に答えました' : '要望なしで答えました'); keep(viewSubsidy); window.scrollTo(0, 0);
  };
  const ao = $('advoff'); if (ao) ao.onclick = () => {
    const v = s.adv; s.req[v.fy] = (s.req[v.fy] || []).filter(id => !v.ids.includes(id)); s.adv = null;
    f.msg.push(`📝 補助金：${v.ids.map(shopLabel).join('、')}の要望を取り下げました（不利にはなりません）`); A.save(); A.toast('要望を取り下げました'); keep(viewSubsidy);
  };
  const ak = $('advkeep'); if (ak) ak.onclick = async () => {
    if (!await askOk('このまま要望を出します。その年度に申請しないと、次の要望調査で不利になります。')) return;
    s.adv.until = f.careDays - 1; subAdvTick(s); keep(viewSubsidy);
  };
  V().querySelectorAll('[data-ap]').forEach(b => b.onclick = () => { st.form = b.dataset.ap; viewSubsidy(); window.scrollTo(0, 0); const el = $('fg'); if (el) el.scrollIntoView({ block: 'center' }); });
  const fno = $('fno'); if (fno) fno.onclick = () => { st.form = ''; keep(viewSubsidy); };
  const fgo = $('fgo'); if (fgo) fgo.onclick = () => {
    const g = $('fg').value, q = $('fq').value, w = $('fs').value; const msg = $('fmsg');
    if (!g || !q || !w) { msg.textContent = '3つとも選んでください。'; return; }
    if (g === 'none') { msg.textContent = '差し戻し：成果目標のない計画は認められません。導入でどう良くなるかを数字で示します。'; return; }
    if (q === 'n') { msg.textContent = '差し戻し：事業費の根拠として、業者の見積書が必要です。'; return; }
    if (w === 'now') { msg.textContent = '差し戻し：交付決定の前に発注・着工した分は、補助の対象になりません。'; return; }
    const iss = subAppIssues(formIt); if (iss.length) { msg.textContent = '要件を満たしていません：' + iss.join('・'); return; }
    const k = subKind(formIt); const K = U.kinds[k];
    s.appd[fy] = [...new Set((s.appd[fy] || []).concat(formIt.id))];
    s.app = { id: formIt.id, label: formIt.label, kind: k, cost: formIt.cost, amt: Math.round(formIt.cost * K.rate), goal: g, fy, st: 'applied', at: f.careDays, due: f.careDays + U.review, bud: subBudget(k, t), pen: down,
      base: g === 'milk10' ? Math.max(1, ...f.reports.slice(0, 3).map(r => r.milk || 0)) : all().length + (f.away || []).length };
    st.form = ''; f.msg.push(`📝 補助金：${formIt.label}の申請書を出しました。審査の結果を待ちます`); A.save(); keep(viewSubsidy);
  };
  const rep = $('rep'); if (rep) rep.onclick = () => {
    a.amt = Math.round(a.amt * smul('subsidy')); earnF(a.amt, '補助金'); const d = new Date(t); d.setMonth(d.getMonth() + U.goalMonths);
    s.done.unshift({ id: a.id, label: a.label, fy: a.fy, res: `補助金 ${a.amt.toLocaleString()}LP を受け取り（成果目標の確認待ち）`, goal: a.goal, base: a.base, checkM: d.toISOString().slice(0, 7) });
    s.app = null; f.msg.push(`📝 補助金：実績報告が受理され、${a.amt.toLocaleString()}LPが支払われました。1年後に成果目標の達成を確認されます`); A.save(); keep(viewSubsidy);
  };
}

/* ---------- 図鑑 ---------- */
function viewZukan() {
  const cc = A.catCorrect();
  const grid = (arr) => `<div class="zkgrid">${arr.join('')}</div>`;
  V().innerHTML = back() + `<h2>📖 図鑑</h2>
  <h3>称号・メダル</h3><div class="card">称号：<b>${title()}</b>・牧場Lv${farmLv()}<br>${F.streakMedals.map(m => `<span class="zi ${f.medals.includes('s' + m) ? '' : 'off'}">${pic('streak-' + m, '🏅', 'tiny')}${m}日</span>`).join('')}</div>
  <h3>分野の施設</h3>${grid(D.qa.categories.filter(k => F.catDeco[k.id]).map(k => { const tier = F.catTiers.filter(x => (cc[k.id] || 0) >= x).length; return `<div class="zi ${tier ? '' : 'off'}">${pic(F.catDeco[k.id][Math.max(0, tier - 1)], F.catEmoji[k.id], 'tiny')}<span>${esc(k.label)} ${'★'.repeat(tier)}${'☆'.repeat(3 - tier)}</span></div>`; }))}
  <h3>品種</h3>${grid(Object.entries(F.breeds).map(([k, b]) => `<div class="zi ${f.seen.breeds.includes(k) ? '' : 'off'}">${esc(b.label)}</div>`))}
  <h3>使った種雄牛</h3>${grid(F.sires.filter(s => !s.retired || f.seen.sires.includes(s.id)).concat(f.sires).map(s => `<div class="zi ${f.seen.sires.includes(s.id) ? '' : 'off'}">${esc(s.name)}</div>`))}
  <h3>治した病気</h3>${grid(C.ailments.map(a => `<div class="zi ${f.seen.ails.includes(a.id) ? '' : 'off'}">${pic(a.img, '🩺', 'tiny')}${esc(a.name)}</div>`))}
  <h3>共進会の賞</h3>${grid(F.show.prizes.map((p, i) => `<div class="zi ${f.shows.some(s => s.p === i) ? '' : 'off'}">${pic(F.show.prizeImg[i], '🎀', 'tiny')}${esc(p)}</div>`))}
  <h3>最近の${KIDS ? 'できごと' : '出来事'}</h3><div class="card small">${(f.ev.log || []).slice(0, 10).map(x => `${x.d} ${esc(x.t)}`).join('<br>') || '<span class="muted">まだありません</span>'}</div>${SY() ? STORY.logHtml() : ''}
  ${(() => { const got = F.shop.filter(s => s.gift && ((f.gifts || []).some(g => g.id === s.id) || f.fac[s.id])); return got.length ? `<h3>いただいた贈り物</h3>${grid(got.map(s => `<div class="zi">${pic(s.img, s.emoji, 'tiny')}${esc(s.label)}</div>`))}` : ''; })()}
  <h3>交流</h3><div class="card small">交流した牧場 ${f.friends.length}軒・相談の信頼度 ${f.trust}・お世話 ${f.careDays}日・治療 ${f.cured}回</div>`;
  foldH3('zukan');
}

/* ---------- 記念カード ---------- */
function viewCard() {
  const c = f.cow; const last = f.shows[f.shows.length - 1];
  V().innerHTML = back() + `<h2>🖼️ 記念カード</h2><canvas id="cc" width="720" height="960" style="width:100%;border-radius:12px;border:1px solid var(--line)"></canvas>
  <div class="row" style="margin-top:8px"><button class="btn pri" id="dl">画像を保存</button>${navigator.share ? '<button class="btn" id="sh">送る</button>' : ''}</div>`;
  const cv = $('cc'); const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 960); g.addColorStop(0, '#cfe8ff'); g.addColorStop(0.55, '#e9f7e1'); g.addColorStop(1, '#8cc56f'); x.fillStyle = g; x.fillRect(0, 0, 720, 960);
  x.fillStyle = '#2f5d3a'; x.font = 'bold 44px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText(f.name || 'わたしの牧場', 360, 90);
  const img = new Image();
  img.onload = () => {
    x.drawImage(img, 160, 170, 400, 400 * img.height / img.width);
    x.fillStyle = '#1d2420'; x.font = 'bold 56px system-ui,sans-serif'; x.fillText(c.name, 360, 680);
    x.font = '32px system-ui,sans-serif';
    x.fillText(`${STN[mainStage(c)]}・${c.parity}産・${F.breeds[c.breed].label}`, 360, 740);
    if (last) x.fillText(`🏆 ${last.lv} ${F.show.prizes[last.p]}`, 360, 800);
    x.fillText(`お世話 ${f.careDays}日・${title()}`, 360, 860);
    x.font = '24px system-ui,sans-serif'; x.fillStyle = '#56605a'; x.fillText(today(), 360, 920);
  };
  const st = mainStage(c); img.src = asset(`cow-${STK[st]}-happy`) || `img/cow-${st + 1}.png`;
  const blob = () => new Promise(r => cv.toBlob(r, 'image/png'));
  $('dl').onclick = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = `kinen-${today()}.png`; a.click(); };
  const sh = $('sh'); if (sh) sh.onclick = async () => { const b = await blob(); const file = new File([b], 'kinen.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {}); else A.toast('この端末は画像の共有に対応していません。保存してから送ってください'); };
}

/* ---------- 設定・おやすみ届 ---------- */
function viewSet() {
  tutMark('id');
  const r = onRest(); const t = today();
  V().innerHTML = back() + `<h2>⚙️ 設定</h2>
  ${tutOn() ? `<div class="card small tutcard"><b>🔰 牧場の名前とID</b><br>牧場名を入れると、提携した相手や記念カードに表示されます（あとから変えられます）。その下の<b>牧場ID</b>は、ほかの牧場との提携やプレゼントの受け取りで使う、あなたの牧場の番号です。</div>` : ''}
  <div class="card"><b>🔰 画面の案内</b><p class="small">${KIDS ? 'はじめ' : '初め'}に出た画面の案内を、もう一度見られます。</p><div class="row"><button class="btn" id="tourBtn">チュートリアルを見る</button><a class="btn" href="#farm/news">📬 過去のお知らせ</a></div></div>
  <div class="card"><label class="small">牧場名（任意・本名や所属は入れない）</label><input type="text" id="fn" value="${esc(f.name)}" maxlength="20" placeholder="例：なかよし牧場"></div>
  ${SY() ? `<div class="card" id="avset"><b>自分の絵</b><p class="small muted">牧場主の絵を選べます。絵が変わるだけで、ゲームの中身は同じです。</p><div class="row"><button class="btn ${f.st && f.st.av === 'f' ? '' : 'pri'}" data-av="m">男性</button><button class="btn ${f.st && f.st.av === 'f' ? 'pri' : ''}" data-av="f">女性</button></div></div>` : ''}
  ${giftBox()}
  <div class="card"><label class="row" style="align-items:center"><input type="checkbox" id="sd" ${f.show ? 'checked' : ''}> 死亡までの日数を表示する</label><p class="muted small">オフでも、牛の様子（元気がない・不調・病気）は表示されます。</p></div>
  <div class="card"><b>おやすみ届</b>${pic('helper', '🧑‍🌾', 'tiny')}<p class="small">出張・休暇のあいだ、酪農ヘルパーが世話をします。期間中は体調が悪くなりません。回数の制限はありません（1回${F.health.restMax}日まで・延長できます）。</p>
  ${r ? `<p class="small">おやすみ届中：${r.from}〜${r.to}</p><div class="row"><button class="btn" id="ext">${F.health.restMax}日延長</button><button class="btn" id="end">今日で終える</button></div>`
    : `<label class="small">最終日</label><input type="date" id="rt" min="${t}" max="${SH.addDays(t, F.health.restMax - 1)}" value="${SH.addDays(t, 6)}"><button class="btn pri block" id="rs" style="margin-top:6px">おやすみ届を出す</button>`}</div>
  <div class="card small">今の猶予：${thresholds().join(' / ')}日（元気がない／不調／病気／死亡）。知識の定着率 ${Math.round(mastery() * 100)}%（復習で長い間隔まで進んだ問題の割合）が上がると猶予が延びます。</div>
  <a class="btn block" href="#farm/move">📲 記録の引き継ぎ（PC⇔スマホ）</a>
  <a class="btn block" href="#farm/rec" style="margin-top:8px">学習記録・集計コード</a>`;
  bindGiftBox();
  $('tourBtn').onclick = () => { f.tourAgain = 1; location.hash = '#farm'; };
  $('fn').onchange = e => { const v = e.target.value.trim().slice(0, 20); if (!nameOk(v)) { e.target.value = f.name || ''; return; } f.name = v; A.save(); syncProfile(); };
  $('sd').onchange = e => { f.show = e.target.checked; A.save(); };
  V().querySelectorAll('#avset [data-av]').forEach(b => b.onclick = () => { if (!f.st) return; f.st.av = b.dataset.av; A.save(); viewSet(); });
  const rs = $('rs'); if (rs) rs.onclick = () => { const to = $('rt').value; if (!to || to < t) return; f.rests.push({ from: t, to }); A.save(); A.toast('おやすみ届を出しました'); keep(viewSet); };
  const ext = $('ext'); if (ext) ext.onclick = () => { r.to = SH.addDays(r.to, F.health.restMax); A.save(); keep(viewSet); };
  const end = $('end'); if (end) end.onclick = () => { r.to = t; careMark(); A.save(); keep(viewSet); };
}

/* ---------- 記録の引き継ぎ（PC⇔スマホ） ---------- */
function saveSummary(st) {
  const q = Object.values(st.quiz || {}); const fm = st.farm || {};
  return { 正解: q.reduce((a, x) => a + (x.c || 0), 0), 学習回数: (st.sessions || []).length, 学習ポイント: Math.round(fm.lp || 0), 主役の牛: fm.cow ? fm.cow.name : '－', 頭数: fm.cow ? 1 + (fm.herd || []).length : 0, お世話: fm.careDays || 0, 最後の学習: ((st.sessions || []).slice(-1)[0] || {}).date || '－' };
}
let moveIn = null;
/* 合言葉での引き継ぎ：端末で暗号化してサーバーに10分だけ預ける。合言葉はサーバーに送らない */
const PASS_CH = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const bytesToB64u = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const b64uToBytes = s => { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
const passNorm = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
async function passKeys(pass) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode('shiryo-move-v1'), iterations: 150000, hash: 'SHA-256' }, base, 384));
  const id = [...bits.subarray(0, 16)].map(x => x.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey('raw', bits.subarray(16, 48), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { id, key };
}
async function moveApi(path, body) {
  const base = apiBase(); if (!base) throw new Error('合言葉での引き継ぎは準備中です。ファイルで送ってください');
  if (navigator.onLine === false) throw netDown();
  let j; try { const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }); j = await r.json(); } catch (e) { throw netDown(); }
  if (!j || !j.ok) throw new Error((j && j.msg) || 'うまくいきませんでした');
  return j;
}
async function movePut(code) {
  const rnd8 = crypto.getRandomValues(new Uint8Array(8)); const pass = [...rnd8].map(x => PASS_CH[x & 31]).join('');
  const { id, key } = await passKeys(pass); const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(code)));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  await moveApi('/v1/move/put', { id, data: bytesToB64u(all) });
  return pass;
}
async function moveGet(input) {
  const pass = passNorm(input); if (pass.length !== 8) throw new Error('合言葉は8文字です');
  const { id, key } = await passKeys(pass);
  const j = await moveApi('/v1/move/get', { id }); const all = b64uToBytes(j.data);
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, key, all.subarray(12))); }
  catch (e) { throw new Error('記録を開けませんでした。もう一度、合言葉を作り直してください'); }
}
function viewMove() {
  const mine = saveSummary(S());
  V().innerHTML = back('#farm/set', '設定へ') + `<h2>📲 記録の引き継ぎ</h2>
  <p class="small">スマホとPCなど、別の端末に学習記録と牧場をまるごと移します。自動では同期されません。<b>最後に使った端末から、次に使う端末へ</b>その都度移してください。読み込むと、受け取った側の記録は上書きされます。</p>
  <div class="card"><b>${KIDS ? 'かんたん' : '簡単'}：合言葉で移す</b>
    <p class="small">送る側で合言葉を作り、受け取る側でその合言葉を入れるだけです（通信が必要・合言葉は10分間、1回だけ有効）。</p>
    <button class="btn pri block" id="pwMake">この端末の記録を送る（合言葉を作る）</button><div id="pwOut"></div>
    <div class="row" style="margin-top:10px;flex-wrap:nowrap"><input id="pwIn" placeholder="合言葉（8文字）" autocapitalize="characters" autocomplete="off" style="flex:1;min-width:0"><button class="btn" id="pwGet">受け取る</button></div>
    <p class="muted small">記録はこの端末の中で暗号化してから預けます。合言葉はサーバーに送られないので、預け先では中身を読めません。受け取られるか10分たつと消えます。</p></div>
  <p class="small muted">通信できないときや、うまくいかないときは、下の方法でも移せます。</p>
  <div class="card"><b>① この端末の記録を送る</b><div class="small muted">${Object.entries(mine).map(([k, v]) => `${k} ${esc(v)}`).join('・')}</div>
    <div class="row" style="margin-top:6px"><button class="btn pri" id="mvFile">ファイルで送る</button><button class="btn" id="mvQr">QRで表示</button><button class="btn" id="mvCopy">文字でコピー</button></div><div id="mvOut"></div>
    <p class="muted small">ファイルはLINE（自分だけのトーク・Keep）、AirDrop、メールで自分あてに送れます。QRは、もう一方の端末のこの画面の「カメラで読む」で読み取ります。</p></div>
  <div class="card"><b>② 送られてきた記録を読み込む</b>
    <div class="row" style="margin-top:6px"><label class="btn pri">ファイルを選ぶ<input type="file" id="mvPick" accept=".txt,text/plain" hidden></label><button class="btn" id="mvCam">📷 カメラで読む</button></div>
    <video id="vid" playsinline muted style="width:100%;display:none;border-radius:8px;margin-top:6px"></video><canvas id="cv" hidden></canvas>
    <textarea id="mvText" rows="2" placeholder="または、コピーした文字（SHS1…）を貼り付け" style="margin-top:6px"></textarea><button class="btn block" id="mvRead" style="margin-top:6px">読み込む</button>
    <div id="mvRes"></div></div>`;
  const make = async () => (await SH.encode({ at: new Date().toISOString(), s: S() })).replace(/^SH1/, 'SHS1');
  const fname = () => `shiryo-kiroku-${today()}.txt`;
  $('pwMake').onclick = async () => {
    const b = $('pwMake'); b.disabled = true; $('pwOut').innerHTML = '<p class="small muted">合言葉を作っています…</p>';
    try { const p = await movePut(await make()); $('pwOut').innerHTML = `<div class="say" style="margin-top:8px;text-align:center"><div class="small">合言葉（10分間・1回だけ有効）</div><div style="font-size:28px;font-weight:700;letter-spacing:.12em">${p.slice(0, 4)}-${p.slice(4)}</div><div class="small">もう一方の端末で、この画面の「受け取る」に入れてください。</div></div>`; }
    catch (e) { $('pwOut').innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}</p>`; }
    b.disabled = false;
  };
  $('pwGet').onclick = async () => {
    const b = $('pwGet'); b.disabled = true; $('mvRes').innerHTML = '<p class="small muted">受け取っています…</p>';
    try { await readMove(await moveGet($('pwIn').value)); const r = $('mvRes'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); }
    catch (e) { $('mvRes').innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}</p>`; const r = $('mvRes'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); }
    b.disabled = false;
  };
  $('mvFile').onclick = async () => {
    const code = await make(); const file = new File([code], fname(), { type: 'text/plain' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: '牛指導マスターの記録' }).catch(() => {}); return; }
    SH.download(fname(), code, 'text/plain');
  };
  $('mvCopy').onclick = async () => A.copy(await make());
  $('mvQr').onclick = async () => {
    const code = await make();
    if (code.length > 2800) { $('mvOut').innerHTML = '<p class="small" style="color:var(--red)">記録が大きくQRに入りません。「ファイルで送る」を使ってください。</p>'; return; }
    try { const q = qrcode(0, 'L'); q.addData(code); q.make(); $('mvOut').innerHTML = `<div style="background:#fff;padding:10px;border-radius:8px;margin-top:8px">${q.createSvgTag({ cellSize: 3, margin: 2, scalable: true })}</div><p class="muted small">画面を明るくして、もう一方の端末で読み取ってください。</p>`; }
    catch (e) { $('mvOut').innerHTML = '<p class="small" style="color:var(--red)">QRを作れませんでした。「ファイルで送る」を使ってください。</p>'; }
  };
  $('mvPick').onchange = async e => { const fl = e.target.files[0]; if (fl) readMove(await fl.text()); };
  $('mvRead').onclick = () => readMove($('mvText').value);
  $('mvCam').onclick = async () => {
    try {
      await loadJsQR(); camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = $('vid'); v.srcObject = camStream; v.style.display = 'block'; await v.play();
      const cv = $('cv'); const ctx = cv.getContext('2d', { willReadFrequently: true });
      const loop = () => {
        if (!camStream || !document.body.contains(v)) return stopCam();
        if (v.readyState >= 2) { cv.width = v.videoWidth; cv.height = v.videoHeight; ctx.drawImage(v, 0, 0); const r = window.jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); if (r && /SHS1/.test(r.data)) { stopCam(); v.style.display = 'none'; readMove(r.data); return; } }
        requestAnimationFrame(loop);
      };
      loop();
    } catch (err) { A.toast('カメラを使えません。ファイルか文字で読み込んでください'); }
  };
}
async function readMove(text) {
  const el = $('mvRes');
  try {
    const m = /SHS1([zj]\.[A-Za-z0-9_-]+)/.exec(text || ''); if (!m) throw new Error('記録のデータではありません');
    const obj = await SH.decode('SH1' + m[1]); if (!obj.s || !obj.s.quiz) throw new Error('記録の中身が読めません');
    moveIn = obj;
    const a = saveSummary(S()), b = saveSummary(obj.s);
    el.innerHTML = `<div class="card" style="margin-top:8px"><b>どちらの記録を使いますか？</b><div class="tw"><table><tr><th></th><th>この端末</th><th>受け取った記録</th></tr>${Object.keys(a).map(k => `<tr><td>${k}</td><td>${esc(a[k])}</td><td>${esc(b[k])}</td></tr>`).join('')}</table></div>
      <p class="small muted">受け取った記録は ${esc(obj.at ? new Date(obj.at).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '不明')} に書き出されたものです。</p>
      <button class="btn pri block" id="mvApply">受け取った記録で上書きする</button><p class="small muted">上書きすると、この端末の今の記録は消えます。心配なら先に①で書き出しておいてください。</p></div>`;
    $('mvApply').onclick = async () => {
      if (!await askOk('この端末の記録を、受け取った記録で上書きします。よろしいですか？')) return;
      try { localStorage.setItem('shiryo.v1', JSON.stringify(moveIn.s)); } catch (e) { A.toast('保存できませんでした'); return; }
      location.hash = '#farm'; location.reload();
    };
  } catch (e) { el.innerHTML = `<p class="small" style="color:var(--red)">${esc(e.message)}</p>`; }
}

/* ---------- 死亡と再開 ---------- */
function viewDead() {
  const d = f.dead;
  V().innerHTML = `<div class="card" style="text-align:center">${pic('memorial', '🪦', 'spr lg', '畜魂碑')}
  <h2>${esc(d.name)}が死んでしまいました</h2><p class="small">長いあいだお世話ができず、${esc(d.name)}は力尽きました。群の牛は近所の牧場に引き取られました。<br>学習記録・施設・機械・メダルはそのまま残っています。</p></div>
  <div class="card"><b>新しい子牛を迎える</b><label class="small">名前</label><input type="text" id="nn" maxlength="12" value="はな">
  <label class="small">父となる種雄牛</label><select id="ns">${F.sires.filter(s => !s.beef && s.lv <= 1).map(s => `<option value="${s.id}">${esc(s.name)}（${esc(s.type)}）</option>`).join('')}</select>
  <button class="btn pri block" id="go" style="margin-top:8px">子牛から再開する</button></div>
  <p class="muted small">不在が続くときは、設定（右上の歯車のマーク）の「おやすみ届」を使うと牛は弱りません。</p>`;
  $('go').onclick = () => {
    const s = sireById($('ns').value); const dam = newCow({ id: 'D' + uid(), name: '導入元の母牛' });
    const calf = makeCalf(dam, s, true); calf.sex = 'F'; calf.breed = 'hol'; calf.main = true; calf.name = ($('nn').value.trim() || 'はな').slice(0, 12);
    f.cow = calf; f.names[calf.id] = calf.name; f.dead = null; f.lastCare = today(); f.ail = null; f.msg.push(`${calf.name}を迎えました。毎日のお世話とクイズで、また一緒に育てましょう`);
    A.save(); location.hash = '#farm'; route2();
  };
}
function route2() { if (location.hash === '#farm') view(['farm']); }

/* ---------- 集計用 ---------- */
function summary() {
  if (!f) return null;
  const best = f.shows.length ? Math.min(...f.shows.map(s => s.p)) : -1;
  const own = f.reports.slice(0, 3);
  return { lv: farmLv(), h: all().length, cd: f.careDays, de: f.deaths, cu: f.cured, as: f.ailStat, bp: best, fr: f.friends.length, sf: own.length ? Math.round(own.reduce((a, r) => a + r.self, 0) / own.length) : null, m: mult(), gw: f.ev ? f.ev.gw : null, fm: f.ev ? f.ev.fam : null, ev: f.ev ? f.ev.log.length : 0, cp: f.corp ? 1 : 0 };
}

function grant(lp, items) { if (!f || f.dead) return; if (lp) earn(lp, 'プレゼント・景品'); Object.entries(items || {}).forEach(([k, n]) => { f.items[k] = (f.items[k] || 0) + n; }); A.save(); }
function itemLabel(id) { return itemDef(id).label; }
/* 開発用：localhost で開いたときだけ、経営バランスのシミュレーションに使う */
function devSimDay(o) {
  const out = { ev: [] };
  for (let i = 0; i < o.q; i++) onAnswer(true, false);
  for (let i = 0; i < Math.floor(o.q / 10); i++) onSession(10, 10);
  earn(5);                                                    // 毎日のミッション
  if (o.consult) { earn(F.lp.consult); f.trust++; }
  if (f.ail) { spendF(F.lp.treat * 2); f.ail = null; }
  const c = f.cow; c.cyc = canBreed(c) ? c.cyc : 0;
  const estrus = canBreed(c) && (c.cyc % F.time.estrusCycle === 0);
  care = { d: today(), estrus, step: 0, sign: null, signOK: true, feeds: {}, milk: [], milkOK: true, clean: 'full', brush: true, trim: all().some(x => x.hoof < 70) };
  care.sign = signFor(); feedGroups().forEach(g => { care.feeds[g] = groupInfo(g).best; });
  care.fatOn = fatList().length > 0; care.fatFeed = {}; fatList().forEach(x => { care.fatFeed[x.id] = fatStage(x).best; });
  care.grpOn = fatPens().length > 0; care.grpFeed = {}; fatPens().forEach(p => { if (p.cattle.length) care.grpFeed[p.id] = fatStage(p.cattle[0]).best; });
  finishCare();
  if (f.pendingBreed) { const s = F.sires.filter(x => x.lv <= farmLv() && !x.beef).slice(-1)[0] || F.sires[0]; spendF(s.price); breed(f.cow, s, false); f.pendingBreed = null; }
  if (SY() && o.story !== false) out.st = STORY.devAuto(o);   // o.story===false：story のカードは残す（テスト用）
  let guard = 0;
  while (f.ev.pending && guard++ < 3) {
    const e = F.events.find(x => x.id === f.ev.pending.id); out.ev.push(e.id);
    const fin = finishFor(e, '');
    if (e.choices) { const ch = o.helpful ? e.choices.slice().sort((x, y) => (y.gw || 0) - (x.gw || 0))[0] : e.choices[e.choices.length - 1]; if (ch.away) { spendF(helperCost(ch.away)); } applyChoice(e, ch, fin); }
    else fin(e.prep ? 0.5 : 1);
  }
  if (showWindow()) {
    const cand = all().filter(x => x.sex === 'F' && x.breed !== 'f1' && stageOf(x) >= 1).sort((a, b) => genScore(b) - genScore(a))[0];
    if (cand) { prep = { cow: cand.id, acts: [{ k: 'wash', acc: 0.9 }, { k: 'clip', acc: 0.9 }, { k: 'top', acc: 0.9 }] }; runShow(cand, F.show.levels[f.qual]); out.show = f.shows[f.shows.length - 1].p; }
  }
  const keep = o.keep || 60;
  for (const id of o.buy) {
    if (id === 'heifer') { while (all().length < cap() && money() >= F.heiferBuy.price + keep) { const h = heiferPreg(null, 6 + Math.floor(rnd() * 15)); spend(F.heiferBuy.price); f.herd.push(h); out.heifer = (out.heifer || 0) + 1; } continue; }
    const it = F.shop.find(x => x.id === id); if (!it || f.fac[id]) continue;
    if (farmLv() < it.lv || !reqHas(it)) continue;
    if (money() >= shopCost(it) + keep) { spend(shopCost(it)); f.fac[id] = today(); out.buy = (out.buy || []).concat(id); }
    break;
  }
  return out;
}
if (LOCALHOST) window.FARM_DEV = { calfOf: (br, sid, auto) => { const d = newCow({ breed: br, name: '母牛' }); breed(d, sireById(sid), false, auto); const c = makeCalf(d, sireById(d.bred.sire), false, !!d.bred.et); return { et: !!d.bred.et, sire: d.bred.sire, breed: c.breed, rcp: c.rcp || '', kin: d.id in c.anc }; }, rallyCodes: (um, d) => rallyCodes(um, d), rally: id => { const e = levList().find(x => x.id === (id || 'openday2026')); return e && f.lev && f.lev[e.id] ? { open: rallyOpen(e), st: f.lev[e.id].r || null, url: e.rally ? rallyUrl(e) : '' } : null; }, lev: () => ({ list: levList().map(e => e.id), active: levActive().map(e => e.id), rec: f.lev || {} }), onSession: (n, ok) => onSession(n, ok), onAnswer: (ok, first) => onAnswer(ok, first), onGame: c => onGame(c), earnF: (n, t) => earnF(n, t), tier: () => ({ iss: scaleIssues(), big: bigList().map(x => x.id), inUse: inUse().map(x => [x.id, fitOf(x)]), usedMult: usedEventMult(), evW: id => evWeight(F.events.find(e => e.id === id)), milkKg: c => milkKg(c || f.cow, 1), feed: c => feedScoreFor(c || f.cow), month: () => { f.month.m = '1999-01'; monthRoll(); } }), get f() { return f; }, get prep() { return prep; }, get showRun() { return showRun; }, day: devSimDay, incomeYear: () => incomeYear(), lv: () => farmLv(), cal: () => calLabel(), all: () => all(), genki: () => genkiScore(), pasHome: (a, e) => pasHome(a, e), awayFit: a => awayFit(a), get F() { return F; }, earnPP: (n, t) => earnPP(n, t), earn: (n, t) => earn(n, t), spend: (n, t) => spend(n, t), money: () => money(), giftRefresh: () => giftRefresh(), addDays: n => SH.addDays(today(), n), save: () => A.save(), fat: { add: devFatAdd, run: devFatRun, ship: id => { const c = f.fat.list.find(x => x.id === id); return c ? fatShip(c, null, false) : null; }, score: id => { const c = f.fat.list.find(x => x.id === id); return c ? fatScore(c, Math.floor(fatMonth(c))) : null; }, month: id => { const c = fatAllCattle().find(x => x.id === id); return c ? fatMonth(c) : null; }, pen: devFatPen, offers: () => fatOffers(), buy: (i, w) => fatBuy(i, w), shipPen: id => { const p = fatPens().find(x => x.id === id); return p ? fatShipPen(p, null, false) : null; }, toMonth: devFatToMonth, showState: () => fatShowState(), show: id => { const c = fatAllCattle().find(x => x.id === id); return c ? fatShowEnter(c) : null; }, showMonth: m => fatShowMonth(m), all: () => fatAllCattle() } };
/* 修業試験を2つとも合格したとき（jusei.js から） */
function etOpen() { if (f && !KIDS) f.msg.push('🎓 人工授精師道場の修業試験に合格し、受精卵移植が使えるようになりました（種雄牛と血統）'); }
return { init, view, etOpen, onAnswer, onSession, onGame, kidsEarn, badName, summary, level, tick, grant, itemLabel, ownedMachines };
})();
