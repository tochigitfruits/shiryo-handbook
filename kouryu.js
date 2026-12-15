/* 交流：贈り物・手伝い・機械の貸し借り（大人用だけ。子ども用のサイトはこのファイルを読まない）
   farm.js が KOURYU.bind(H) で牧場のデータと道具を渡す。サーバーは worker/ の /v1/pr/*・/v1/help/*・/v1/lend/*。
   - 贈り物は、送る側が学習ポイント（spend：PP→LP→つけの順）で買って送る。相手には品の効果だけが届く（LP は渡さない）。
   - LP→PP：LP100 → 相手に PP70。払うのは LP だけ（PP では払えない）。上限はサーバーでも確かめる。
   - 値段は「同じ効果を自分で得る費用」×1.3 を、今の設定値（data/farm.json・data/story.json）から計算する。 */
'use strict';
window.KOURYU = (() => {
let H = null;
const esc = s => SH.esc(s);
const R = 1.3;                         // 自分で得る費用に対する倍率（1.2〜1.5 の目安の中ほど）
const HOLD_DAYS = 14;                  // 受け取り期限（サーバーと同じ）
const T4_MONTH = 2;                    // 特別な品：1か月に2回まで
const PP_RATE = 0.7, PP_LP_STEP = 10, PP_LP_ONE = 100, PP_SEND_DAY = 140, PP_SEND_MONTH = 700;   // LP100 → PP70。1回 LP100（PP70）まで
const GW_DAY_MAX = 3;                  // 贈り物で上がる地域の信頼：1日3まで
const WX_MAX = 3, WX_MIN = -2;         // 次のお世話の作業枠の増減の幅
const MSGS = ['いつもありがとうございます', 'お世話になっています', 'よかったら使ってください', 'この前のお礼です', 'お体に気をつけてください', '暑い日が続きますね', '寒くなってきましたね', 'お互いがんばりましょう', 'これからもよろしくお願いします', '子牛の誕生、おめでとうございます', '共進会、お疲れさまでした', '機械を貸してくださり、ありがとうございました'];
const TIER = { 1: '気軽', 2: 'ふだん', 3: 'しっかり', 4: '特別' };
const MACH = ['tractor', 'rollbaler-s', 'mixer-s'];      // 中古の機械として贈れるもの（新品の6割の中古価格×1.3）

const f = () => H.f, F = () => H.F;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const feedP = id => { const x = (F().feedShop || []).find(s => s.id === id); return x ? x.price : 1.5; };
const bulk = n => { let k = 1; (F().feedBulk || []).forEach(([m, r]) => { if (n >= m) k = r; }); return k; };
const story = () => H.SY();
const onsenCost = () => { const S = story(); const r = S && S.cfg() && S.cfg().relax && S.cfg().relax.onsen; return r ? (r.cost || 0) + (r.costLv || 0) * H.farmLv() : 2 * H.farmLv(); };
const onsenMood = () => { const S = story(); const r = S && S.cfg() && S.cfg().relax && S.cfg().relax.onsen; return (r && r.mood) || 8; };
const stepMood = () => { const S = story(); const c = S && S.cfg() && S.cfg().mood; return c && c.cut && c.cut.length > 1 ? c.cut[1] - c.cut[0] : 20; };
const shopIt = id => (F().shop || []).find(s => s.id === id) || {};
const usedRate = () => (F().tiers && F().tiers.usedRate) || 0.6;
const workBase = () => (F().helper ? F().helper.base : 10) * 0.5;   // 作業枠1つ分＝酪農ヘルパー基本料の半日分（ゲーム設定）
const sireTop = () => Math.max(...(F().sires || []).filter(s => !s.beef).map(s => s.price || 0), 3);
const GW_LP = 2.5, FAM_LP = 1.5, MORALE_LP = 2.5;      // できごとの費用から見た、1ポイントあたりの値段（12.2〜12.4 のできごと：学校見学 5LP＋留守で信頼+12、記念日 10LP で家族+10 など）

/* 贈り物の品。base は「同じ効果を自分で得る費用」（LP）。own は自分の在庫から送れる品 */
const ITEMS = [
  { id: 'onigiri', tier: 1, label: 'おにぎり', emoji: '🍙', img: 'it-gf-onigiri', eff: () => '次のお世話の日の作業枠 +1', base: () => workBase() },
  { id: 'card', tier: 1, label: '季節のカード', emoji: '💌', img: 'it-gf-card', eff: () => '地域の信頼 +2', base: () => 2 * GW_LP },
  { id: 'veg', tier: 1, label: '野菜', emoji: '🥬', img: 'it-gf-veg', eff: () => '家族のゆとり +3', base: () => 3 * FAM_LP },
  { id: 'drink', tier: 2, label: '栄養ドリンク', emoji: '🧃', img: 'it-gf-drink', eff: () => 'やる気 +1段階（物語のない牧場では、次のお世話の作業枠 +1）', base: () => onsenCost() * stepMood() / onsenMood() },
  { id: 'cheese', tier: 2, label: '手作りチーズ', emoji: '🧀', img: 'it-gf-cheese', eff: () => '家族のゆとり +8', base: () => 8 * FAM_LP, own: 'cheese' },
  { id: 'straw', tier: 2, label: '稲わら', emoji: '🌾', img: 'rice-straw', eff: () => '粗飼料 +10（品質は低め）', base: () => 10 * feedP('straw') * bulk(10), own: 'rough', q: 0.4, n: 10 },
  { id: 'grass', tier: 2, label: '牧草ロール', emoji: '🧻', img: 'it-gf-grass-roll', eff: () => '粗飼料 +10（品質が高く、在庫の品質も上がる）', base: () => 10 * feedP('goodhay') * bulk(10), own: 'rough', q: 0.85, n: 10 },
  { id: 'conc', tier: 2, label: '配合飼料の袋', emoji: '🥣', img: 'feed-bag', eff: () => '配合飼料 +10', base: () => 10 * feedP('conc') * bulk(10) },
  { id: 'month', tier: 3, label: '飼料1か月分', emoji: '📦', img: 'it-gf-feed-month', eff: () => '粗飼料 +40・配合飼料 +25（牧場の暦で約1か月分）', base: () => (40 * feedP('hay') + 25 * feedP('conc')) * bulk(30) },
  { id: 'bed', tier: 3, label: '敷料ひと山', emoji: '🪵', img: 'sawdust', eff: () => '敷料を替えない日の積み重なりを0に。敷料交換5回分は作業枠を使わない', base: () => 5 * workBase() },
  { id: 'svc', tier: 3, label: '保守点検の出張', emoji: '🔧', img: 'it-gf-service', eff: () => '傷みの大きい機械3台まで、傷みを0に戻す', base: () => 3 * 15 },
  { id: 'fix', tier: 3, label: '修理代の肩代わり', emoji: '🧰', img: 'it-gf-repair', eff: () => '故障中の機械を1台すぐ直す（故障がなければ、次の故障のときに使われる）', base: () => 150 },
  { id: 'staff', tier: 3, corp: true, label: '従業員への差し入れセット', emoji: '🍱', img: 'it-gf-staff', eff: () => '従業員のやる気 +10（法人の牧場だけ）', base: () => 10 * MORALE_LP },
  { id: 'semen', tier: 4, label: '精液ストロー', emoji: '🧪', img: 'it-gf-semen', eff: () => '次に生まれる子牛（乳用種）の能力 +0.3', base: () => sireTop() },
  { id: 'embryo', tier: 4, label: '受精卵', emoji: '🧫', img: 'it-gf-embryo', eff: () => '次に生まれる子牛（乳用種）の能力 +0.6・雌', base: () => sireTop() + ((F().semen && F().semen.sexed) || 9) },
  { id: 'mach', tier: 4, label: '中古の機械', emoji: '🚜', img: 'it-gf-used-machine', eff: () => '小型の機械を中古で（同じ系統を持っていれば、部品取りで傷みを0に）', base: a => Math.round((shopIt(a || 'tractor').cost || 300) * usedRate()) }
];
const item = id => ITEMS.find(x => x.id === id);
const price = (it, a) => Math.ceil(it.base(a) * R);
/* 子ども用でない・大人用の牧場ではいつでも使える持ち物（farm.js の allItems に加わる） */
function items() { return [{ id: 'kr-fix', label: '修理代の肩代わり', emoji: '🧰', img: 'it-gf-repair', use: 'auto', desc: '機械が故障したとき、すぐ直る（提携牧場からの贈り物）' }]; }

function bind(h) { H = h; }
const today = () => H.today();
const tid = () => ('K' + H.uid() + H.uid() + H.uid()).replace(/[^A-Za-z0-9]/g, '');
const ymd = ms => H.ymd(ms);
const daysLeft = exp => Math.max(0, Math.ceil((exp - Date.now() - (H.NET.off || 0)) / 864e5));
const pname = (d, id) => { const p = (d.partners || []).find(x => x.id === id); return p ? (p.n || '（名前なし）') : id; };
function kr0() { const ff = f(); ff.kr = ff.kr || {}; const k = ff.kr; k.pend = k.pend || []; k.log = k.log || []; k.gw = k.gw || { d: '', n: 0 }; k.stock = k.stock || {}; return k; }
function gwUp(n) { const k = kr0(); const t = today(); if (k.gw.d !== t) k.gw = { d: t, n: 0 }; const x = Math.max(0, Math.min(n, GW_DAY_MAX - k.gw.n)); if (!x) return 0; k.gw.n += x; f().ev.gw = clamp(f().ev.gw + x, 0, 100); return x; }
const wxAdd = n => { const ff = f(); ff.wx = clamp((ff.wx || 0) + n, WX_MIN, WX_MAX); };
function logAdd(t) { const k = kr0(); k.log.unshift({ d: today(), t }); k.log = k.log.slice(0, 40); }
/* サーバーが古い（新しい道が無い）ときは「準備中」 */
const notReady = e => e && (e.code === 'path' || /ありません/.test(e.message || ''));
const readyMsg = '<div class="card"><b>準備中です</b><p class="small">サーバーの更新が済むと使えるようになります。牛を送る・提携は、これまでどおり使えます。</p></div>';

/* ---------- 同期の前後 ---------- */
/* 提携牧場に見せる、自分の牧場の様子（故障中の機械・法人かどうか） */
function ext() { const ff = f(); return { dn: Object.keys(ff.mt || {}).filter(id => ff.mt[id] && ff.mt[id].down), cp: ff.corp ? 1 : 0 }; }
async function afterSync(d) {
  const kr = d.kr; const k = kr0();
  if (!kr) { f().net.kr = null; return; }
  // 送っている途中で通信が切れたもの：サーバーに届いていれば支払いを済ませる
  const sentIds = new Set((kr.pout || []).map(x => x.id));
  k.pend = k.pend.filter(p => { if (p.k === 'pr') { if (sentIds.has(p.id)) prPaid(p); return false; } return false; });
  // 手伝いに来てもらう（承認不要）：届いたら受け取る
  for (const h of (kr.hin || []).filter(x => x.k === 'go')) {
    if ((f().wx || 0) >= WX_MAX) break;
    try { await H.api('/v1/help/take', { id: h.id }); wxAdd(1); H.msg(`🤝 ${h.fn || '提携牧場'}が手伝いに来てくれます（次のお世話の日の作業枠 +1）`); logAdd(`${h.fn || '提携牧場'}が手伝いに来てくれた`); kr.hin = kr.hin.filter(x => x !== h); }
    catch (e) { if (e.code === 'net') break; }
  }
  f().net.kr = { pr: (kr.pin || []).length, ask: (kr.hin || []).filter(x => x.k === 'ask').length, day: kr.day };
}

/* ---------- 贈り物の効果（受け取った側） ---------- */
function addRough(n, q) { const s = f().stock; const tot = s.rough + n; s.roughQ = tot > 0 ? ((s.roughQ || 0.5) * Math.max(0, s.rough) + q * n) / tot : q; s.rough = tot; }
function apply(r) {
  const ff = f(); const it = item(r.g); const S = story(); const lines = [];
  switch (r.g) {
    case 'onigiri': wxAdd(1); lines.push('次のお世話の日の作業枠 +1'); break;
    case 'card': ff.ev.gw = clamp(ff.ev.gw + 2, 0, 100); lines.push('地域の信頼 +2'); break;
    case 'veg': ff.ev.fam = clamp(ff.ev.fam + 3, 0, 100); lines.push('家族のゆとり +3'); break;
    case 'drink': if (S && S.moodUp && S.moodUp()) lines.push('やる気が1段階上がりました'); else { wxAdd(1); lines.push('次のお世話の日の作業枠 +1'); } break;
    case 'cheese': ff.ev.fam = clamp(ff.ev.fam + 8, 0, 100); lines.push('家族のゆとり +8'); break;
    case 'straw': addRough(10, 0.4); lines.push('粗飼料 +10'); break;
    case 'grass': addRough(10, 0.85); lines.push('粗飼料 +10（良質）'); break;
    case 'conc': ff.stock.conc += 10; lines.push('配合飼料 +10'); break;
    case 'month': addRough(40, 0.6); ff.stock.conc += 25; lines.push('粗飼料 +40・配合飼料 +25'); break;
    case 'bed': ff.ev.dirty = 0; ff.bedFree = (ff.bedFree || 0) + 5; lines.push('敷料交換5回分は作業枠を使いません'); break;
    case 'svc': { const ids = Object.keys(ff.mt || {}).filter(id => ff.fac[id] && ff.mt[id] && !ff.mt[id].down && !(ff.borrow && ff.borrow[id])).sort((a, b) => ff.mt[b].w - ff.mt[a].w).slice(0, 3);
      ids.forEach(id => { ff.mt[id].w = 0; ff.mt[id].svc = ff.careDays; });
      lines.push(ids.length ? `点検：${ids.map(H.mtLabel).join('、')}の傷みが0に` : '点検する機械がありませんでした（気持ちだけ受け取りました）'); if (!ids.length) { ff.ev.gw = clamp(ff.ev.gw + 1, 0, 100); } break; }
    case 'fix': { const id = Object.keys(ff.mt || {}).find(x => ff.mt[x] && ff.mt[x].down);
      if (id) { fixNow(id); lines.push(`${H.mtLabel(id)}がすぐに直りました`); }
      else { ff.items['kr-fix'] = (ff.items['kr-fix'] || 0) + 1; lines.push('次に機械が故障したとき、すぐ直ります（持ち物に入りました）'); } break; }
    case 'staff': if (ff.corp) { ff.corp.morale = clamp(ff.corp.morale + 10, 0, 100); lines.push('従業員のやる気 +10'); } else { ff.ev.fam = clamp(ff.ev.fam + 8, 0, 100); lines.push('家族のゆとり +8（法人でないため、家族でいただきました）'); } break;
    case 'semen': case 'embryo': ff.calfBoost = (ff.calfBoost || []).concat([{ t: r.g === 'embryo' ? 0.6 : 0.3, fem: r.g === 'embryo', from: r.fn || '' }]).slice(-4); lines.push(r.g === 'embryo' ? '次に生まれる子牛の能力 +0.6・雌' : '次に生まれる子牛の能力 +0.3'); break;
    case 'mach': { const s = shopIt(r.a); const sys = H.sysOf(r.a);
      const have = Object.keys(H.MT).filter(id => H.sysOf(id) === sys && (ff.fac[id] || (ff.mt[id] && ff.mt[id].down) || (ff.lent && ff.lent[id])));
      if (have.length) { have.forEach(id => { if (ff.mt[id] && !ff.mt[id].down) ff.mt[id].w = 0; }); lines.push(`部品取りに使いました（${have.map(H.mtLabel).join('、')}の傷みが0に）`); }
      else if (s.id) { const now = H.facAdd(s, true); lines.push(now ? `${s.label}（中古）が入りました` : `${s.label}（中古）が届きました。先に必要な機械が入ると使えます`); }
      break; }
    case 'pp': H.earnPP(r.pp, '提携牧場から'); lines.push(`プレゼントポイント +${r.pp}PP`); break;
    default: lines.push('（この品の効果は、アプリの更新後に使えます）');
  }
  void it; return lines;
}
function fixNow(id) { const ff = f(); const st = ff.mt[id]; if (!st || !st.down) return false; ff.fac[id] = st.down; st.down = null; st.w = 20; if (st.job) st.job = null; return true; }
/* 機械が故障したとき（farm.js の mtTick から）：肩代わりがあればすぐ直す */
function onBreak(id, log) { const ff = f(); if (!(ff.items && ff.items['kr-fix'] > 0)) return false; ff.items['kr-fix']--; fixNow(id); log.push(`🧰 提携牧場からの「修理代の肩代わり」で、${H.mtLabel(id)}をすぐ直しました`); return true; }

/* ---------- 送る（支払いはサーバーに届いてから） ---------- */
function prPaid(p) {
  const ff = f();
  if (p.lp) { H.spendLP(p.lp, '提携牧場へのプレゼントポイント'); }
  else if (p.own === 'rough') { ff.stock.rough = Math.max(0, ff.stock.rough - p.n); }
  else if (p.own === 'cheese') { const k = kr0(); k.stock.cheese = Math.max(0, (k.stock.cheese || 0) - 1); }
  else if (p.cost) H.spend(p.cost, '贈り物');
  const up = gwUp(1);
  logAdd(`${p.tn || '提携牧場'}へ ${p.label}を送った${up ? '（地域の信頼 +1）' : ''}`);
  H.A.save(); return up;
}
async function prSend(p) {
  const k = kr0(); k.pend.push(Object.assign({ k: 'pr' }, p)); H.A.save();
  try { await H.api('/v1/pr/send', { id: p.id, to: p.to, g: p.g, a: p.a || undefined, own: p.own ? 1 : 0, pp: p.pp || undefined, msg: p.msg }); }
  catch (e) { if (e.code !== 'net') { k.pend = k.pend.filter(x => x.id !== p.id); H.A.save(); } throw e; }
  k.pend = k.pend.filter(x => x.id !== p.id);
  const up = prPaid(p); H.NET.at = 0; return up;
}

/* ---------- 画面 ---------- */
const who = p => `<b>${esc(p.n || '（名前なし）')}</b> <span class="small muted">Lv${p.lv}</span>`;
function hubHtml(d) {
  const kr = d.kr;
  const t = (href, icon, title, sub, red) => `<a class="tile" href="${href}"><b>${icon} ${title}</b><span>${red ? `<b style="color:var(--red)">${sub}</b>` : sub}</span></a>`;
  return `<p class="small">提携牧場と、牛を送り合ったり、贈り物や手伝いをしたりします。相手は提携が成立している牧場だけです。</p>
  <div class="grid2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
    ${t('#farm/swap/p', '🤝', '提携牧場', d.reqIn.length ? `申し込み ${d.reqIn.length}件` : `提携 ${d.partners.length}軒`, d.reqIn.length)}
    ${t('#farm/swap/cow', '🐄', '牛を送る', d.inbox.length ? `届いている牛 ${d.inbox.length}頭` : '預ける・譲る・受け入れる', d.inbox.length)}
    ${t('#farm/swap/present', '🎁', '贈り物', !kr ? '準備中' : kr.pin.length ? `届いている ${kr.pin.length}件` : '品を選んで送る', kr && kr.pin.length)}
    ${t('#farm/swap/help', '🙋', '手伝い', !kr ? '準備中' : '近日公開', false)}
    ${t('#farm/swap/mach', '🚜', '機械を貸す', !kr ? '準備中' : '近日公開', false)}
  </div>
  ${(kr0().log || []).length ? `<details class="small" style="margin-top:8px"><summary>交流の記録</summary>${kr0().log.slice(0, 15).map(x => `<div>${esc(x.d)} ${esc(x.t)}</div>`).join('')}</details>` : ''}
  <p class="muted small">提携・交流した牧場が多いほど、生まれる子牛の能力に良い組合せが出やすくなります（上限あり）。</p>`;
}
const tierNow = (kr, t) => (kr.pout || []).filter(x => x.tier === t && x.day && x.day.slice(0, 7) === kr.day.slice(0, 7)).length;
const ppNow = (kr, month) => (kr.pout || []).filter(x => x.g === 'pp' && x.day && (month ? x.day.slice(0, 7) === kr.day.slice(0, 7) : x.day === kr.day)).reduce((a, x) => a + (x.pp || 0), 0);
const sentToday = (kr, id) => (kr.pout || []).some(x => x.to === id && x.day === kr.day);
const itemPic = (it, cls = 'spr md') => H.pic(it.img, it.emoji, cls, it.label);
function render(sub, d, el, redraw, st) {
  if (!d.kr) { el.innerHTML = readyMsg; return; }
  if (sub === 'present') return renderPresent(d, el, redraw, st);
  el.innerHTML = '<div class="card"><b>近日公開</b><p class="small">手伝いと機械の貸し借りは、次の更新で使えるようになります。</p></div>';
}
function renderPresent(d, el, redraw, st) {
  const kr = d.kr; const ff = f(); const P = d.partners;
  const h = [];
  h.push(`<div class="card"><b>🎁 届いている贈り物（${kr.pin.length}件）</b>
    ${kr.pin.length ? kr.pin.map(x => { const it = item(x.g) || { label: x.g, emoji: '🎁' };
      return `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0">${x.g === 'pp' ? H.pic('item-pp', '🎁', 'spr md', 'プレゼントポイント') : itemPic(it)}<div style="flex:1;min-width:0" class="small"><b>${esc(x.g === 'pp' ? `プレゼントポイント ${x.pp}PP` : it.label + (x.g === 'mach' ? `（${shopIt(x.a).label || ''}）` : ''))}</b><br>${esc(x.fn || '提携牧場')}から「${esc(MSGS[x.msg] || '')}」<br><span class="muted">あと${daysLeft(x.exp)}日で期限切れ</span></div><button class="btn pri" data-take="${esc(x.id)}" style="flex:0 0 auto">受け取る</button></div>`; }).join('')
    : '<p class="small muted">今届いている贈り物はありません。</p>'}<div id="takeres"></div></div>`);
  if (!P.length) h.push('<div class="card small">提携牧場ができると、贈り物を送れます。<a href="#farm/swap/p">提携する</a></div>');
  else {
    const to = st.to && P.some(p => p.id === st.to) ? st.to : (P.find(p => !sentToday(kr, p.id)) || P[0]).id;
    const tp = P.find(p => p.id === to); const done = sentToday(kr, to);
    const t4 = tierNow(kr, 4); const ppD = ppNow(kr, false), ppM = ppNow(kr, true);
    const canBuy = c => H.money() >= c && !ff.debt;
    const row = (it, a) => { const c = price(it, a); const lock = (it.tier === 4 && t4 >= T4_MONTH) || (it.corp && !tp.cp);
      const own = it.own === 'rough' ? ff.stock.rough >= it.n : it.own === 'cheese' ? (kr0().stock.cheese || 0) > 0 : false;
      const key = it.id + (a ? ':' + a : '');
      return `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0">${itemPic(it)}<div style="flex:1;min-width:0" class="small"><b>${esc(it.label)}${a ? `（${esc(shopIt(a).label || a)}）` : ''}</b><br>${esc(it.eff())}${lock ? `<br><span class="muted">${it.corp ? '法人の牧場にだけ送れます' : '今月はもう送れません（1か月に2回まで）'}</span>` : ''}</div>
        <div style="display:flex;flex-direction:column;gap:4px;flex:0 0 auto"><button class="btn${lock || done || !canBuy(c) ? '' : ' pri'}" data-buy="${key}" ${lock || done || !canBuy(c) ? 'disabled' : ''} style="min-width:64px;padding:6px 8px;line-height:1.2">${c}LP<br><span class="small">で送る</span></button>${it.own && own && !lock && !done ? `<button class="btn" data-own="${key}" style="min-width:64px;padding:6px 8px;line-height:1.2;font-size:12px">${it.own === 'cheese' ? '作った<br>チーズで' : `在庫から<br>（−${it.n}）`}</button>` : ''}</div></div>`; };
    const groups = [1, 2, 3, 4].map(t => `<h3 style="margin:10px 0 2px">${TIER[t]}</h3>${ITEMS.filter(it => it.tier === t).flatMap(it => it.id === 'mach' ? MACH.map(a => row(it, a)) : [row(it)]).join('')}`).join('');
    const ppLeft = Math.min(PP_SEND_DAY - ppD, PP_SEND_MONTH - ppM);
    h.push(`<div class="card"><b>🎁 贈り物を送る</b>
      <label class="small">送り先</label><select id="prto">${P.map(p => `<option value="${esc(p.id)}"${p.id === to ? ' selected' : ''}>${esc(p.n || '（名前なし）')}${sentToday(kr, p.id) ? '（今日は送りました）' : ''}</option>`).join('')}</select>
      <label class="small">ひとこと</label><select id="prmsg">${MSGS.map((m, i) => `<option value="${i}"${i === (st.msg || 0) ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select>
      ${done ? `<p class="small" style="color:var(--amber)">${esc(tp.n || '')}には、今日はもう送りました（同じ相手へは1日1回）。</p>` : ''}
      <p class="small muted">支払いは 🎁PP → 学習ポイント の順です（つけがあるときは送れません）。相手には品の効果だけが届き、学習ポイントは届きません。届いた品は14日で期限切れになります。送ると地域の信頼が少し上がります（1日3まで）。</p>
      ${groups}
      <h3 style="margin:10px 0 2px">学習ポイントをプレゼントポイントに替えて送る</h3>
      <div class="small">学習ポイント${PP_LP_STEP}ごとに、相手にプレゼントポイント${PP_LP_STEP * PP_RATE}が届きます（LP100 → PP70）。1回 LP${PP_LP_ONE}まで。送れるのは学習ポイントからだけです。<br>今日あと ${Math.max(0, PP_SEND_DAY - ppD)}PP・今月あと ${Math.max(0, PP_SEND_MONTH - ppM)}PP 送れます（相手が受け取れるのは1日70PP・1か月350PPまで）。</div>
      <div class="row" style="flex-wrap:nowrap;margin-top:4px"><select id="pplp" style="flex:1">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => n * PP_LP_STEP).filter(lp => lp * PP_RATE <= ppLeft).map(lp => `<option value="${lp}">LP${lp} → PP${Math.round(lp * PP_RATE)}</option>`).join('') || '<option value="">上限に達しています</option>'}</select><button class="btn pri" id="ppgo" ${done || ppLeft < PP_LP_STEP * PP_RATE ? 'disabled' : ''}>送る</button></div>
      <p class="small">いま：学習ポイント ${Math.floor(ff.lp)}LP${ff.pp ? `・🎁${Math.floor(ff.pp)}PP` : ''}</p>
      <div id="prmsgres" class="small"></div></div>`);
    if ((kr.pout || []).length) h.push(`<details class="card small"><summary>送った贈り物（${kr.pout.length}件・30日分）</summary>${kr.pout.map(x => { const it = item(x.g) || { label: x.g }; return `<div style="margin-top:4px">${esc(x.day)} ${esc(x.g === 'pp' ? `${x.pp}PP` : it.label)} → ${esc(x.tn || x.to)}：<b>${{ wait: '受け取り待ち', taken: '受け取られました', exp: '期限切れ' }[x.st] || esc(x.st)}</b></div>`; }).join('')}</details>`);
  }
  el.innerHTML = h.join('');
  const sel = el.querySelector('#prto'); if (sel) sel.onchange = () => { st.to = sel.value; renderPresent(d, el, redraw, st); };
  const ms = el.querySelector('#prmsg'); if (ms) ms.onchange = () => { st.msg = +ms.value; };
  const go = async (btn, p, conf) => {
    if (!await H.askOk(conf)) return;
    btn.disabled = true; const m = el.querySelector('#prmsgres'); if (m) m.textContent = '送信中…';
    try { const up = await prSend(p); H.A.toast(`${p.tn}へ${p.label}を送りました${up ? '（地域の信頼 +1）' : ''}`); redraw(); }
    catch (e) { btn.disabled = false; if (m) m.innerHTML = `<span style="color:var(--red)">${esc(notReady(e) ? '準備中です（サーバーの更新待ち）' : e.message)}${e.code === 'net' ? '（届いたかどうかは次の同期で確かめます。届いていなければ代金はかかりません）' : ''}</span>`; }
  };
  const base = () => { const to = el.querySelector('#prto').value; return { id: tid(), to, tn: pname(d, to), msg: +el.querySelector('#prmsg').value }; };
  el.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { const [g, a] = b.dataset.buy.split(':'); const it = item(g); const c = price(it, a);
    if (H.money() < c || ff.debt) { H.A.toast('学習ポイントが足りません'); return; }
    const p = Object.assign(base(), { g, a, cost: c, label: it.label + (a ? `（${shopIt(a).label}）` : '') });
    go(b, p, `${p.tn}へ「${p.label}」を送ります（${c}LP）。\n相手に届く効果：${it.eff()}\n送ったあとは取り消せません。`); });
  el.querySelectorAll('[data-own]').forEach(b => b.onclick = () => { const [g] = b.dataset.own.split(':'); const it = item(g);
    const p = Object.assign(base(), { g, own: it.own, n: it.n || 1, label: it.label });
    go(b, p, `${p.tn}へ「${it.label}」を${it.own === 'cheese' ? '作ったチーズから' : `自分の在庫から（粗飼料 −${it.n}）`}送ります。\n送ったあとは取り消せません。`); });
  const pg = el.querySelector('#ppgo'); if (pg) pg.onclick = () => { const lp = +el.querySelector('#pplp').value; if (!lp) return;
    if (ff.lp < lp || ff.debt) { H.A.toast('学習ポイントが足りません（プレゼントポイントでは払えません）'); return; }
    const pp = Math.round(lp * PP_RATE); const p = Object.assign(base(), { g: 'pp', pp, lp, label: `プレゼントポイント ${pp}PP` });
    go(pg, p, `${p.tn}へ、学習ポイント${lp}をプレゼントポイント${pp}に替えて送ります。\n送ったあとは取り消せません。`); };
  el.querySelectorAll('[data-take]').forEach(b => b.onclick = async () => {
    const x = kr.pin.find(y => y.id === b.dataset.take); if (!x) return; b.disabled = true;
    try {
      const r = await H.api('/v1/pr/take', { id: x.id }); r.fn = r.fn || x.fn; const lines = apply(r); const it = item(r.g) || { label: r.g };
      const nm = r.g === 'pp' ? `プレゼントポイント ${r.pp}PP` : it.label;
      logAdd(`${r.fn || '提携牧場'}から ${nm}を受け取った`); H.A.save(); H.NET.at = 0;
      kr.pin = kr.pin.filter(y => y !== x); if (f().net && f().net.kr) f().net.kr.pr = kr.pin.length;
      el.querySelector('#takeres').innerHTML = `<div class="card" style="margin-top:8px;border-color:var(--green)"><b>${esc(r.fn || '提携牧場')}から「${esc(nm)}」を受け取りました</b><p class="small">${lines.map(esc).join('<br>')}</p><p class="small muted">「${esc(MSGS[r.msg] || '')}」</p><button class="btn pri" id="thanks">🎁 お返しをする</button></div>`;
      el.querySelector('#thanks').onclick = () => { st.to = r.fr; st.msg = 3; renderPresent(d, el, redraw, st); const c = el.querySelector('#prto'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); };
      const row = b.closest('.row'); if (row) row.remove();
      const tr = el.querySelector('#takeres'); if (tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    } catch (e) { b.disabled = false; H.A.toast(notReady(e) ? '準備中です' : e.message); }
  });
}
/* 農場トップのお知らせ（同期の結果から） */
function homeCard() {
  const n = f().net && f().net.kr; if (!n || !H.apiBase()) return '';
  const c = [];
  if (n.pr) c.push(`<a class="card tap evcard evtop good" href="#farm/swap/present" style="display:block;text-decoration:none;color:inherit"><b>🎁 提携牧場から贈り物が届いています（${n.pr}件）</b><div class="small muted">14日で期限切れになります。タップして受け取る →</div></a>`);
  return c.join('');
}
function tile() { const n = f().net && f().net.kr; return n && (n.pr || n.ask) ? `<b style="color:var(--red)">${n.pr ? `贈り物 ${n.pr}件` : ''}${n.pr && n.ask ? '・' : ''}${n.ask ? `頼まれごと ${n.ask}件` : ''}</b>` : ''; }

return { bind, items, ext, afterSync, render, hubHtml, homeCard, tile, onBreak, ITEMS, price, item, MSGS, apply };
})();
