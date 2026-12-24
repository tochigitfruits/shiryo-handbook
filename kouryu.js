/* 交流：贈り物・手伝い・機械の貸し借り（大人用だけ。子ども用のサイトはこのファイルを読まない）
   farm.js が KOURYU.bind(H) で牧場のデータと道具を渡す。サーバーは worker/ の /v1/pr/*・/v1/help/*・/v1/lend/*。
   - 贈り物は、送る側が学習ポイント（spend：PP→LP→つけの順）で買って送る。相手には品の効果だけが届く（LP は渡さない）。
   - LP→PP：LP100 → 相手に PP70。払うのは LP だけ（PP では払えない）。上限はサーバーでも確かめる。
   - 値段は「同じ効果を自分で得る費用」×1.3 を、今の設定値（data/farm.json・data/story.json）から計算する。 */
'use strict';
window.KOURYU = (() => {
let H = null;
const esc = s => SH.esc(s);
const MONTH_CONC = 25;                  // 「飼料1か月分」の配合飼料（クリスマスのトナカイのそり便も同じ量）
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
  const sentIds = new Set((kr.pout || []).map(x => x.id)); const helpIds = new Set((kr.hout || []).map(x => x.id));
  k.pend = k.pend.filter(p => { if (p.k === 'pr' && sentIds.has(p.id)) prPaid(p); if (p.k === 'help' && helpIds.has(p.id)) helpPaid(p); return false; });
  // 頼んだ手伝いを引き受けてもらえた
  for (const h of (kr.hout || []).filter(x => x.k === 'ask' && x.st === 'ok')) {
    try { await H.api('/v1/help/fin', { id: h.id }); wxAdd(1); f().ev.gw = clamp(f().ev.gw - 1, 0, 100); H.msg(`🙋 ${h.tn || '提携牧場'}が手伝いを引き受けてくれました（次のお世話の日の作業枠 +1・地域の信頼 −1）`); logAdd(`${h.tn || '提携牧場'}に手伝ってもらった`); h.st = 'done'; }
    catch (e) { if (e.code === 'net') break; if (e.code === 'gone') h.st = 'done'; }
  }
  await lendSync(kr);
  // 手伝いに来てもらう（承認不要）：届いたら受け取る
  for (const h of (kr.hin || []).filter(x => x.k === 'go')) {
    if ((f().wx || 0) >= WX_MAX) break;
    try { await H.api('/v1/help/take', { id: h.id }); wxAdd(1); H.msg(`🤝 ${h.fn || '提携牧場'}が手伝いに来てくれます（次のお世話の日の作業枠 +1）`); logAdd(`${h.fn || '提携牧場'}が手伝いに来てくれた`); kr.hin = kr.hin.filter(x => x !== h); }
    catch (e) { if (e.code === 'net') break; }
  }
  f().net.kr = { pr: (kr.pin || []).length, ask: (kr.hin || []).filter(x => x.k === 'ask').length, day: kr.day, dn: (d.partners || []).filter(p => (p.dn || []).length).length };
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
    case 'month': addRough(40, 0.6); ff.stock.conc += MONTH_CONC; lines.push('粗飼料 +40・配合飼料 +25'); break;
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
  else if (p.own === 'cheese') { const k = kr0(); k.stock.cheese = Math.max(0, (k.stock.cheese || 0) - 2); }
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
    ${t('#farm/swap/help', '🙋', '手伝い', !kr ? '準備中' : (n => n ? `頼まれごと ${n}件` : '行く・頼む')(kr.hin.filter(x => x.k === 'ask').length), kr && kr.hin.some(x => x.k === 'ask'))}
    ${tnBase() ? (tn => t('#farm/swap/tonari', '🏡', 'お隣さん（いちマス）', tn.taken != null ? '登録のやり直しが必要' : tn.inN ? `届けもの ${tn.inN}件` : tn.rqN ? `申し込み ${tn.rqN}件` : 'いちごの園と送り合う', tn.inN || tn.rqN || tn.taken != null))(tn0()) : ''}
    ${t('#farm/swap/mach', '🚜', '機械を貸す', !kr ? '準備中' : (n => n ? `故障中の牧場 ${n}軒` : Object.keys(f().borrow || {}).length ? '借りている機械あり' : '故障したときに')(d.partners.filter(p => (p.dn || []).length).length), false)}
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
  if (!st.to && st.arg) st.to = st.arg;
  if (sub === 'present') return renderPresent(d, el, redraw, st);
  if (sub === 'help') return renderHelp(d, el, redraw, st);
  if (sub === 'mach') return renderLend(d, el, redraw, st);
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
      const own = it.own === 'rough' ? ff.stock.rough >= it.n : it.own === 'cheese' ? (kr0().stock.cheese || 0) >= 2 : false;
      const key = it.id + (a ? ':' + a : '');
      return `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0">${itemPic(it)}<div style="flex:1;min-width:0" class="small"><b>${esc(it.label)}${a ? `（${esc(shopIt(a).label || a)}）` : ''}</b><br>${esc(it.eff())}${lock ? `<br><span class="muted">${it.corp ? '法人の牧場にだけ送れます' : '今月はもう送れません（1か月に2回まで）'}</span>` : ''}</div>
        <div style="display:flex;flex-direction:column;gap:4px;flex:0 0 auto"><button class="btn${lock || done || !canBuy(c) ? '' : ' pri'}" data-buy="${key}" ${lock || done || !canBuy(c) ? 'disabled' : ''} style="min-width:64px;padding:6px 8px;line-height:1.2">${c}LP<br><span class="small">で送る</span></button>${it.own && own && !lock && !done ? `<button class="btn" data-own="${key}" style="min-width:64px;padding:6px 8px;line-height:1.2;font-size:12px">${it.own === 'cheese' ? '作った<br>チーズ2つで' : `在庫から<br>（−${it.n}）`}</button>` : ''}</div></div>`; };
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
    go(b, p, `${p.tn}へ「${it.label}」を${it.own === 'cheese' ? '「🎮 チーズ工房」で作ったチーズ2つで' : `自分の在庫から（粗飼料 −${it.n}）`}送ります。\n送ったあとは取り消せません。`); });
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
/* ---------- 手伝い ---------- */
const canHelp = () => H.workCap().n >= 2;      // 自分の作業枠が1つ以上残るときだけ
function helpPaid(p) { if (p.kk === 'go') { wxAdd(-1); f().ev.gw = clamp(f().ev.gw + 1, 0, 100); logAdd(`${p.tn || '提携牧場'}へ手伝いに行った（地域の信頼 +1）`); } else logAdd(`${p.tn || '提携牧場'}に手伝いを頼んだ`); H.A.save(); }
function renderHelp(d, el, redraw, st) {
  const kr = d.kr; const P = d.partners; const asks = kr.hin.filter(x => x.k === 'ask'); const w = H.workCap();
  const goneToday = id => kr.hout.some(x => x.to === id && x.k === 'go' && x.day === kr.day); const askedToday = id => kr.hout.some(x => x.to === id && x.k === 'ask' && x.day === kr.day);
  const nGo = kr.hout.filter(x => x.k === 'go' && x.day === kr.day).length, nAsk = kr.hout.filter(x => x.k === 'ask' && x.day === kr.day).length;
  const h = [];
  h.push(`<div class="card small"><b>次のお世話の日の作業枠：${w.n}</b>　<span class="muted">${esc(w.why.join('、'))}</span><br>手伝いの増減は、次のお世話の日（その日の作業）だけに効きます。</div>`);
  h.push(`<div class="card"><b>🙋 頼まれている手伝い（${asks.length}件）</b>${asks.length ? asks.map(x => `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><div style="flex:1;min-width:0" class="small"><b>${esc(x.fn || '提携牧場')}</b>から<br><span class="muted">${ymd(x.exp)}まで</span></div><button class="btn pri" data-hacc="${esc(x.id)}" ${canHelp() ? '' : 'disabled'}>引き受ける</button><button class="btn" data-hdec="${esc(x.id)}">断る</button></div>`).join('') + `<p class="small muted">引き受けると、自分の作業枠 −1、相手の作業枠 +1。地域の信頼 +2。${canHelp() ? '' : '<br><b>今は作業枠に余裕がないため、引き受けられません。</b>'}</p>` : '<p class="small muted">頼まれている手伝いはありません。</p>'}</div>`);
  if (!P.length) h.push('<div class="card small">提携牧場ができると、手伝いに行ったり頼んだりできます。<a href="#farm/swap/p">提携する</a></div>');
  else {
    const to = st.to && P.some(p => p.id === st.to) ? st.to : P[0].id;
    h.push(`<div class="card"><b>手伝いに行く・頼む</b><label class="small">相手</label><select id="hto">${P.map(p => `<option value="${esc(p.id)}"${p.id === to ? ' selected' : ''}>${esc(p.n || '（名前なし）')}</option>`).join('')}</select>
      <div class="row" style="margin-top:6px"><button class="btn pri" id="hgo" ${canHelp() && !goneToday(to) && nGo < 2 ? '' : 'disabled'}>🤝 手伝いに行く</button><button class="btn" id="hask" ${!askedToday(to) && nAsk < 2 ? '' : 'disabled'}>🙋 手伝いを頼む</button></div>
      <p class="small muted">手伝いに行く：承認は要りません。自分の作業枠 −1、相手の作業枠 +1、地域の信頼 +1。<br>手伝いを頼む：相手が引き受けると成立。自分の作業枠 +1・相手の作業枠 −1。頼んだ側は地域の信頼が少し下がります（−1）。頼みは3日で期限切れ。<br>同じ相手へは、それぞれ1日1回・1日2軒までです。</p><div id="hmsg" class="small"></div></div>`);
  }
  if (kr.hout.length) h.push(`<details class="card small"><summary>送った手伝い（7日分）</summary>${kr.hout.map(x => `<div style="margin-top:4px">${esc(x.day)} ${x.k === 'go' ? '手伝いに行く' : '手伝いを頼む'} → ${esc(x.tn || x.to)}：<b>${{ wait: x.k === 'go' ? '相手の次の同期で届きます' : '返事待ち', ok: '引き受けてもらえました', done: x.k === 'go' ? '届きました' : '手伝ってもらいました', no: '断られました', exp: '期限切れ' }[x.st] || esc(x.st)}</b></div>`).join('')}</details>`);
  el.innerHTML = h.join('');
  const sel = el.querySelector('#hto'); if (sel) sel.onchange = () => { st.to = sel.value; renderHelp(d, el, redraw, st); };
  const send = async (btn, kk) => { const to = sel.value; const p = { k: 'help', kk, id: tid(), to, tn: pname(d, to) };
    if (!await H.askOk(kk === 'go' ? `${p.tn}へ手伝いに行きます。\n次のお世話の日、自分の作業枠が1つ減り、相手の作業枠が1つ増えます。` : `${p.tn}に手伝いを頼みます。\n相手が引き受けると、次のお世話の日の作業枠が1つ増えます（地域の信頼 −1）。`)) return;
    btn.disabled = true; const k = kr0(); k.pend.push(p); H.A.save();
    try { await H.api('/v1/help/send', { id: p.id, to, k: kk }); k.pend = k.pend.filter(x => x.id !== p.id); helpPaid(p); H.NET.at = 0; H.A.toast(kk === 'go' ? `${p.tn}へ手伝いに行きます` : `${p.tn}に手伝いを頼みました`); redraw(); }
    catch (e) { if (e.code !== 'net') { k.pend = k.pend.filter(x => x.id !== p.id); H.A.save(); } btn.disabled = false; el.querySelector('#hmsg').innerHTML = `<span style="color:var(--red)">${esc(notReady(e) ? '準備中です（サーバーの更新待ち）' : e.message)}</span>`; } };
  const hg = el.querySelector('#hgo'); if (hg) hg.onclick = () => send(hg, 'go');
  const ha = el.querySelector('#hask'); if (ha) ha.onclick = () => send(ha, 'ask');
  el.querySelectorAll('[data-hacc]').forEach(b => b.onclick = async () => { const x = asks.find(y => y.id === b.dataset.hacc); if (!x || !canHelp()) return;
    if (!await H.askOk(`${x.fn || '提携牧場'}の手伝いを引き受けます。\n次のお世話の日、自分の作業枠が1つ減ります（地域の信頼 +2）。`)) return;
    b.disabled = true;
    try { await H.api('/v1/help/accept', { id: x.id }); wxAdd(-1); f().ev.gw = clamp(f().ev.gw + 2, 0, 100); logAdd(`${x.fn || '提携牧場'}の手伝いを引き受けた（地域の信頼 +2）`); H.A.save(); H.NET.at = 0; H.A.toast('引き受けました'); redraw(); }
    catch (e) { b.disabled = false; H.A.toast(notReady(e) ? '準備中です' : e.message); } });
  el.querySelectorAll('[data-hdec]').forEach(b => b.onclick = async () => { if (!await H.askOk('この頼みを断りますか？')) return; b.disabled = true;
    try { await H.api('/v1/help/decline', { id: b.dataset.hdec }); H.NET.at = 0; redraw(); } catch (e) { b.disabled = false; H.A.toast(e.message); } });
}

/* ---------- 機械の貸し借り ---------- */
const LENDABLE = ['tractor', 'tractor-m', 'tractor-l', 'auto-tractor', 'frontloader', 'rollbaler-s', 'harvest-set', 'harvester', 'drone', 'mixer', 'mixer-sp', 'bucket-milker'];   // 持ち運べる機械（worker と同じ）
const WEAR_MAX = 105;        // 返ってきた機械の傷みの上限（返った直後に壊れないように）
const lendOk = id => { const ff = f(); return LENDABLE.includes(id) && ff.fac[id] && !(ff.borrow && ff.borrow[id]) && !(ff.lent && ff.lent[id]) && !(ff.mt[id] && (ff.mt[id].down || ff.mt[id].job)); };
const downSys = () => { const ff = f(); return new Set(Object.keys(ff.mt || {}).filter(id => ff.mt[id] && ff.mt[id].down).map(H.sysOf)); };
function lentBack(mid, days, fromName) {
  const ff = f(); const L = ff.lent && ff.lent[mid]; if (!L) return;
  ff.fac[mid] = L.fac || today(); const st = ff.mt[mid] = ff.mt[mid] || { w: 0, life: 100 };
  const add = Math.round(days * H.mtRate(H.MT[mid], H.mon(H.fToday())) * 10) / 10; st.w = Math.min(WEAR_MAX, st.w + add);
  delete ff.lent[mid];
  H.msg(`🚜 ${fromName || '提携牧場'}に貸していた${H.mtLabel(mid)}が返ってきました（使った日数 ${days}日・傷み +${add}）`); logAdd(`${H.mtLabel(mid)}が返ってきた（${days}日）`);
}
function borrowEnd(mid, why) {
  const ff = f(); const b = ff.borrow && ff.borrow[mid]; if (!b) return;
  if (!(b.own && ff.mt[mid] && !ff.mt[mid].down)) delete ff.fac[mid];
  delete ff.borrow[mid];
  if (why) H.msg(why);
}
async function lendSync(kr) {
  const ff = f(); ff.lent = ff.lent || {}; ff.borrow = ff.borrow || {};
  // 貸した側：返ってきた・引き上げた
  for (const l of kr.lout || []) {
    const L = ff.lent[l.mid];
    if ((l.st === 'back' || l.st === 'recl') && L && L.tid === l.id) { lentBack(l.mid, l.days || 0, l.tn); try { await H.api('/v1/lend/fin', { id: l.id }); } catch (e) { /* 次の同期で */ } }
    else if ((l.st === 'wait' || l.st === 'use') && !L && ff.fac[l.mid]) { ff.lent[l.mid] = { tid: l.id, to: l.to, tn: l.tn, d: today(), fac: ff.fac[l.mid] }; delete ff.fac[l.mid]; }   // 送ったときに通信が切れていた
  }
  // 借りた側：届いた機械を受け取る・引き上げられた機械を外す
  const live = new Set((kr.lin || []).filter(l => l.st === 'use' || l.st === 'wait').map(l => l.id));
  Object.keys(ff.borrow).forEach(mid => { const b = ff.borrow[mid]; if (!live.has(b.tid)) borrowEnd(mid, `🚜 ${b.fn || '提携牧場'}から借りていた${H.mtLabel(mid)}は、持ち主のもとへ戻りました`); });
  for (const l of kr.lin || []) {
    if (l.st === 'use' && !ff.borrow[l.mid] && !Object.values(ff.borrow).some(b => b.tid === l.id)) { try { await H.api('/v1/lend/back', { id: l.id, days: 0 }); } catch (e) { /* なし */ } continue; }   // 受け取りの返事が届かなかった：使わずに返す
    if (l.st !== 'wait') continue;
    if (ff.fac[l.mid] || ff.borrow[l.mid] || !downSys().has(H.sysOf(l.mid))) { try { await H.api('/v1/lend/take', { id: l.id }); await H.api('/v1/lend/back', { id: l.id, days: 0 }); H.msg(`🚜 ${l.fn || '提携牧場'}が${H.mtLabel(l.mid)}を貸してくれましたが、もう要らないので、お礼を言って返しました`); } catch (e) { if (e.code === 'net') break; } continue; }
    try { await H.api('/v1/lend/take', { id: l.id }); ff.borrow[l.mid] = { tid: l.id, fr: l.fr, fn: l.fn, d: today(), days: 0, own: !!(ff.mt[l.mid] && ff.mt[l.mid].down) }; ff.fac[l.mid] = today();
      H.msg(`🚜 ${l.fn || '提携牧場'}が${H.mtLabel(l.mid)}を貸してくれました。修理が終わるまで使えます`); logAdd(`${l.fn || '提携牧場'}から${H.mtLabel(l.mid)}を借りた`); }
    catch (e) { if (e.code === 'net') break; }
  }
  await autoReturn();
}
/* 借りた機械：同じ系統の故障が直ったら（または壊れて無くなったら）返す */
async function autoReturn() {
  const ff = f(); const dn = downSys();
  for (const mid of Object.keys(ff.borrow || {})) { const b = ff.borrow[mid]; if (dn.has(H.sysOf(mid)) && !b.ret) continue; await giveBack(mid); }
}
async function giveBack(mid) {
  const ff = f(); const b = ff.borrow[mid]; if (!b) return false; b.ret = 1;
  try { await H.api('/v1/lend/back', { id: b.tid, days: b.days || 0 }); }
  catch (e) { if (e.code === 'net' || notReady(e)) { H.A.save(); return false; } }
  kr0().thank = { to: b.fr, tn: b.fn, mid, d: today() };
  borrowEnd(mid, `🚜 ${b.fn || '提携牧場'}から借りていた${H.mtLabel(mid)}を返しました（${b.days || 0}日使いました）。お礼の贈り物を送れます`);
  logAdd(`${b.fn || '提携牧場'}へ${H.mtLabel(mid)}を返した`); H.A.save(); return true;
}
/* お世話1日ごと（farm.js の finishCare から）：借りた機械を使った日数 */
function onCare() { const ff = f(); Object.values(ff.borrow || {}).forEach(b => { b.days = (b.days || 0) + 1; }); }
const isBorrowed = id => !!(f().borrow && f().borrow[id]);
function renderLend(d, el, redraw, st) {
  const kr = d.kr; const ff = f(); ff.lent = ff.lent || {}; ff.borrow = ff.borrow || {}; const P = d.partners;
  const SYSN = { tractor: 'トラクタ', hay: '牧草の収穫', feed: '給餌（ミキサー）', milk: '搾乳' };
  const sysName = sys => SYSN[sys] || H.mtLabel(sys);
  const h = [];
  const bw = Object.keys(ff.borrow);
  if (bw.length) h.push(`<div class="card"><b>借りている機械</b>${bw.map(mid => { const b = ff.borrow[mid]; return `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><div style="flex:1;min-width:0" class="small"><b>${esc(H.mtLabel(mid))}</b>（${esc(b.fn || '提携牧場')}から・${b.days || 0}日使用）<br><span class="muted">自分の機械の修理が終わると、自動で返します</span></div><button class="btn" data-gb="${esc(mid)}">今すぐ返す</button></div>`; }).join('')}</div>`);
  const ls = Object.keys(ff.lent);
  if (ls.length) h.push(`<div class="card"><b>貸している機械</b>${ls.map(mid => { const L = ff.lent[mid]; const s = (kr.lout || []).find(x => x.id === L.tid) || {};
    return `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><div style="flex:1;min-width:0" class="small"><b>${esc(H.mtLabel(mid))}</b> → ${esc(L.tn || L.to)}<br><span class="muted">${s.st === 'wait' ? '相手の受け取り待ち' : s.st === 'use' ? `使ってもらっています（${ymd(s.tk)}から）` : '返ってくるところです'}。貸している間は使えません</span></div>${s.recl ? `<button class="btn" data-recl="${esc(L.tid)}">${s.st === 'wait' ? '取りやめる' : '返してもらう'}</button>` : ''}</div>`; }).join('')}<p class="small muted">相手の修理が終わると返ってきます。使ってもらった日数だけ傷みが進みます。受け取られてから14日たつと、返してもらえます。</p></div>`);
  const dnP = P.filter(p => (p.dn || []).length);
  h.push(`<div class="card"><b>🚜 故障している提携牧場</b>${dnP.length ? dnP.map(p => { const mine = Object.keys(ff.fac).filter(id => lendOk(id) && p.dn.includes(H.sysOf(id)));
      const lentTo = Object.values(ff.lent).some(L => L.to === p.id);
      return `<div style="border-top:1px solid var(--line);padding:6px 0" class="small">${who(p)}<br>故障中：${p.dn.map(x => esc(sysName(x))).join('、')}
        ${mine.length && !lentTo ? `<div class="row" style="margin-top:4px">${mine.map(id => `<button class="btn pri" data-lend="${esc(id)}" data-to="${esc(p.id)}">${esc(H.mtLabel(id))}を貸す</button>`).join('')}</div>` : `<div class="muted">${lentTo ? 'この牧場には貸しています' : '貸せる同じ系統の機械がありません（持ち運べる機械だけ貸せます）'}</div>`}</div>`; }).join('')
    : '<p class="small muted">今、機械が故障している提携牧場はありません。</p>'}<div id="lmsg" class="small"></div>
    <p class="small muted">相手の機械が故障しているとき、同じ系統の自分の機械を貸せます（トラクタ・牧草の収穫・ミキサー・バケットミルカなど、持ち運べるもの）。相手は修理が終わるまで使えます。貸すと地域の信頼 +2。</p></div>`);
  el.innerHTML = h.join('');
  el.querySelectorAll('[data-lend]').forEach(b => b.onclick = async () => { const mid = b.dataset.lend, to = b.dataset.to; if (!lendOk(mid)) return; const tn = pname(d, to);
    if (!await H.askOk(`${tn}に${H.mtLabel(mid)}を貸します。\n貸している間は、自分の牧場では使えません。返ってくるとき、使ってもらった日数だけ傷みが進みます。`)) return;
    b.disabled = true; const id = tid();
    try { await H.api('/v1/lend/send', { id, to, mid }); ff.lent[mid] = { tid: id, to, tn, d: today(), fac: ff.fac[mid] }; delete ff.fac[mid]; ff.ev.gw = clamp(ff.ev.gw + 2, 0, 100); logAdd(`${tn}に${H.mtLabel(mid)}を貸した（地域の信頼 +2）`); H.A.save(); H.NET.at = 0; H.A.toast(`${H.mtLabel(mid)}を貸しました`); redraw(); }
    catch (e) { b.disabled = false; el.querySelector('#lmsg').innerHTML = `<span style="color:var(--red)">${esc(notReady(e) ? '準備中です（サーバーの更新待ち）' : e.message)}</span>`; } });
  el.querySelectorAll('[data-recl]').forEach(b => b.onclick = async () => { if (!await H.askOk('貸している機械を返してもらいますか？')) return; b.disabled = true;
    try { const r = await H.api('/v1/lend/recl', { id: b.dataset.recl }); const L = ff.lent[r.mid]; lentBack(r.mid, r.days || 0, L && L.tn); try { await H.api('/v1/lend/fin', { id: b.dataset.recl }); } catch (e) { /* なし */ } H.A.save(); H.NET.at = 0; redraw(); }
    catch (e) { b.disabled = false; H.A.toast(e.message); } });
  el.querySelectorAll('[data-gb]').forEach(b => b.onclick = async () => { if (!await H.askOk('借りている機械を今すぐ返しますか？')) return; b.disabled = true;
    if (await giveBack(b.dataset.gb)) { H.NET.at = 0; location.hash = `#farm/swap/present/${kr0().thank.to}`; } else { b.disabled = false; H.A.toast('今は通信できません'); } });
}

/* ---------- お隣さん（いちマス）：いちご指導マスターの園とつながる（FARM_DESIGN.md 12.19） ----------
   窓口はいちマスのサーバー（data/farm.json の tonariApi）の /v1/tonari/*。牛マスのサーバーは使わない。
   署名は牧場の鍵（牛マスの交流と同じ）。送るのは 牧場ID・牧場名・Lv・称号・公開鍵だけ。
   効き目（ゲームの中だけ）：いちごを受け取る → 家族のゆとり +2／堆肥を送る → 地域の信頼 +1／あいさつを受け取る → やる気 +3 */
const TN_HDR = { 'X-Farm-App': 'ushi' };
const TN_EFF = { ichigo: '家族のゆとり +2', aisatsu: 'やる気 +3', taihi: '地域の信頼 +1（送ったとき）' };
const TN_EMO = { ichigo: '🍓', taihi: '🟫', aisatsu: '👋' };
const TNET = { data: null, at: 0, busy: null };
const tnBase = () => String((F() && F().tonariApi) || '').replace(/\/+$/, '');
function tn0() { const ff = f(); ff.tn = ff.tn || {}; const t = ff.tn; t.log = t.log || []; return t; }
const tnCall = (p, body) => H.apiAt(tnBase(), '/v1/tonari/' + p, body || {}, TN_HDR);
function tnLog(s) { const t = tn0(); t.log.unshift({ d: today(), t: s }); t.log = t.log.slice(0, 30); }
/* 画面を開いたとき：hello（名前などの更新）→ sync。1分に1回まで。圏外では呼ばない */
function tnSync(force) {
  if (!tnBase() || navigator.onLine === false) return Promise.resolve(null);
  if (!force && TNET.data && Date.now() - TNET.at < 60000) return Promise.resolve(TNET.data);
  if (TNET.busy) return TNET.busy;
  TNET.busy = (async () => {
    try {
      const t = tn0();
      const k = await H.ensureKey();
      try { const r = await tnCall('hello', { p: H.profile(k) }); t.code = r.code; t.taken = null; }
      catch (e) { if (e.code === 'taken') { t.taken = (e.data && e.data.code) || t.code || ''; H.A.save(); return null; } throw e; }
      const d = await tnCall('sync', {});
      t.code = d.code; t.inN = (d.inbox || []).length; t.rqN = (d.reqIn || []).length; t.at = Date.now();
      TNET.data = d; TNET.at = Date.now(); H.A.save();
      return d;
    } finally { TNET.busy = null; }
  })();
  return TNET.busy;
}
/* 受け取った届けものの効き目 */
function tnApply(k) {
  const ff = f(); const S = story();
  if (k === 'ichigo') { ff.ev.fam = clamp(ff.ev.fam + 2, 0, 100); return '家族のゆとり +2'; }
  if (k === 'aisatsu') { if (S && S.on && S.on()) { S.moodAdd(3); return 'やる気 +3'; } ff.ev.fam = clamp(ff.ev.fam + 1, 0, 100); return '家族のゆとり +1（物語を止めている牧場では、やる気の代わりに）'; }
  return '';      // 知らない種類：名前だけ出して、効き目は付けない
}
const tnLabel = (d, k) => { const x = [...(d.kinds || []), ...(d.recv || [])].find(y => y.k === k); return x ? x.label : k; };
const tnApp = (d, app) => { const a = (d.apps || []).find(x => x.app === app); return a ? a.label : app; };
const listHas = (list, app) => list === '*' || String(list || '').split(',').map(s => s.trim()).includes(app);
const tnNm = x => esc(x.n || '（名前なし）');
const tnId = () => ('T' + H.uid() + H.uid() + H.uid()).replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
function renderTonari(el, st) {
  st = st || {};
  if (!tnBase()) { el.innerHTML = '<div class="card"><b>準備中です</b><p class="small">いちご指導マスター（いちマス）の園と「お隣さん」になれるようになります。</p></div>'; return; }
  if (navigator.onLine === false) { el.innerHTML = '<div class="card"><b>今は通信できません</b><p class="small">電波のよい所で、もう一度開いてください。学習やお世話は、そのまま使えます。</p></div>'; return; }
  el.innerHTML = '<div class="card small muted">通信中…</div>';
  const redraw = force => tnSync(force).then(d => draw(d)).catch(e => { el.innerHTML = `<div class="card"><b>${e.code === 'net' ? '今は通信できません' : 'うまくいきませんでした'}</b><p class="small">${esc(e.message)}</p><button class="btn" id="tnre">もう一度</button></div>`; el.querySelector('#tnre').onclick = () => redraw(true); });
  const draw = d => {
    const t = tn0();
    if (!d && t.taken != null) { el.innerHTML = `<div class="card" style="border-color:var(--red)"><b>別の鍵で登録されています</b><p class="small">運営に、お隣さんの登録のやり直しを頼んでください。そのとき、下のお隣さんコードを伝えてください。</p><div style="font:700 24px ui-monospace,monospace;letter-spacing:2px;margin:4px 0">${esc(t.taken || ('U-' + f().uid))}</div><p class="small muted">記録の復元をすると、牧場IDは元に戻りますが、鍵はこの端末のものに替わります。運営が古い鍵の登録を消すと、次に開いたときに今の鍵で登録されます。お隣さんの関係と、受け取っていない届けものは残ります。</p></div>`; return; }
    if (!d) { el.innerHTML = '<div class="card small muted">今は通信できません。</div>'; return; }
    const h = [];
    const busy = (b, on) => { if (b) b.disabled = on; };
    h.push(`<p class="small">いちご指導マスター（いちマス）の園と「お隣さん」になると、季節の届けものを送り合えます。牛マスの提携牧場とは別のつながりです。</p>`);
    // 届いたもの
    h.push(`<div class="card"><b>📦 届いているもの（${d.inbox.length}件）</b>${d.inbox.length ? d.inbox.map(x => `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><span style="font-size:30px;flex:0 0 auto">${TN_EMO[x.k] || '📦'}</span><div style="flex:1;min-width:0" class="small"><b>${esc(tnLabel(d, x.k))}</b>（${esc(x.fn || x.fr)}から）<br>${TN_EFF[x.k] && x.k !== 'taihi' ? esc(TN_EFF[x.k]) + '<br>' : ''}<span class="muted">あと${daysLeft(x.exp)}日で期限切れ</span></div><button class="btn pri" data-tk="${esc(x.id)}" style="flex:0 0 auto">受け取る</button></div>`).join('') : '<p class="small muted">今届いているものはありません。</p>'}<div id="tnres"></div></div>`);
    // お隣さん
    const kinds = d.kinds || [];
    h.push(`<div class="card"><b>🏡 お隣さん（${d.links.length}/${d.max || 3}軒）</b>${d.links.length ? d.links.map(p => {
      const ks = kinds.filter(k => listHas(k.to, p.app)); const nx = (d.next || {})[p.code] || {};
      return `<div style="border-top:1px solid var(--line);padding:6px 0"><div class="row" style="align-items:center;flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${tnNm(p)}</b> <span class="small muted">${esc(tnApp(d, p.app))}・Lv${esc(p.lv)}${p.ti ? '・' + esc(p.ti) : ''}・${esc(p.code)}</span></div><button class="btn" data-rm="${esc(p.code)}" style="flex:0 0 auto">解除</button></div>
        <div class="row" style="margin-top:4px">${ks.map(k => nx[k.k] ? `<button class="btn" disabled style="line-height:1.2">${TN_EMO[k.k] || ''}${esc(k.label)}<br><span class="small">${esc(ymd(nx[k.k]))}から送れます</span></button>` : `<button class="btn pri" data-snd="${esc(k.k)}" data-to="${esc(p.code)}">${TN_EMO[k.k] || ''}${esc(k.label)}を届ける</button>`).join('') || '<span class="small muted">この相手に送れるものはありません</span>'}</div></div>`; }).join('')
      : '<p class="small muted">まだお隣さんはいません。下の欄から申し込めます。</p>'}
      <p class="small muted">同じ相手に同じものを送れるのは${kinds.length ? kinds[0].gap : 7}日に1回です。届けものは${kinds.length ? kinds[0].hold : 14}日たつと消えます（送り主には戻りません）。堆肥を届けると、地域の信頼 +1。解除すると、受け取っていない届けものは消えます。</p><div id="tnmsg" class="small"></div></div>`);
    if (d.reqIn.length) h.push(`<div class="card"><b>📨 届いた申し込み（${d.reqIn.length}件）</b>${d.reqIn.map(p => `<div style="border-top:1px solid var(--line);padding:6px 0"><b>${tnNm(p)}</b> <span class="small muted">${esc(tnApp(d, p.app))}・Lv${esc(p.lv)}・${esc(p.code)}</span><div class="row" style="margin-top:4px"><button class="btn pri" data-ac="${esc(p.code)}">承認する</button><button class="btn" data-dc="${esc(p.code)}">断る</button></div></div>`).join('')}</div>`);
    if (d.reqOut.length) h.push(`<div class="card"><b>申し込み中（${d.reqOut.length}/${d.maxReq || 5}件）</b>${d.reqOut.map(p => `<div class="row" style="align-items:center;flex-wrap:nowrap;border-top:1px solid var(--line);padding:6px 0"><div style="flex:1;min-width:0"><b>${tnNm(p)}</b> <span class="small muted">${esc(p.code)}・相手の承認待ち</span></div><button class="btn" data-rm="${esc(p.code)}" data-cancel="1">取り消す</button></div>`).join('')}</div>`);
    h.push(`<div class="card"><b>あなたのお隣さんコード</b><div style="font:700 26px ui-monospace,monospace;letter-spacing:2px;margin:4px 0">${esc(d.code)}</div><div class="row"><button class="btn" id="tncp">コピー</button></div>
      <p class="small">このコードを、いちマスを使っている人に伝えると、相手のアプリから申し込んでもらえます。</p>
      <b>相手のお隣さんコードで申し込む</b><div class="row" style="flex-wrap:nowrap;margin-top:6px"><input type="text" id="tnto" maxlength="18" autocapitalize="characters" autocomplete="off" placeholder="例：I-XY34EF" aria-label="相手のお隣さんコード" value="${esc(st.arg || '')}" style="flex:1;min-width:0"><button class="btn pri" id="tnreq">申し込む</button></div><div id="tnrq" class="small"></div>
      <p class="small muted">相手が承認すると成立します（お互いに申し込んだときも成立）。お隣さんは${d.max || 3}軒まで。いちマスのサーバーに送るのは、牧場ID・牧場名・Lv・称号だけです。</p></div>`);
    if ((d.sent || []).length || t.log.length) h.push(`<details class="card small"><summary>お隣さんとのやりとり</summary>${(d.sent || []).map(x => `<div style="margin-top:4px">${esc(ymd(x.d))} ${esc(tnLabel(d, x.k))} → ${esc(x.to)}：<b>${{ wait: '受け取り待ち', taken: '受け取られました' }[x.st] || esc(x.st)}</b></div>`).join('')}${t.log.slice(0, 10).map(x => `<div style="margin-top:4px">${esc(x.d)} ${esc(x.t)}</div>`).join('')}</details>`);
    el.innerHTML = h.join('');
    const q = s => el.querySelector(s); const err = (box, e) => { if (box) box.innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`; };
    const after = () => { TNET.at = 0; redraw(true); };
    const cp = q('#tncp'); if (cp) cp.onclick = () => { try { navigator.clipboard.writeText(d.code); H.A.toast('コピーしました'); } catch (e) { H.A.toast(d.code); } };
    q('#tnreq').onclick = async () => { const v = q('#tnto').value.trim(); if (!v) return; const b = q('#tnreq'); busy(b, true);
      try { const r = await tnCall('request', { to: v }); st.arg = ''; tnLog(r.st === 'ok' ? `${v.toUpperCase()}とお隣さんになった` : `${v.toUpperCase()}に申し込んだ`); H.A.save(); H.A.toast(r.st === 'ok' ? 'お隣さんになりました' : '申し込みました。相手の承認を待っています'); after(); }
      catch (e) { busy(b, false); err(q('#tnrq'), e); } };
    el.querySelectorAll('[data-ac]').forEach(b => b.onclick = async () => { busy(b, true); try { await tnCall('accept', { code: b.dataset.ac }); tnLog(`${b.dataset.ac}とお隣さんになった`); H.A.save(); H.A.toast('お隣さんになりました'); after(); } catch (e) { busy(b, false); H.A.toast(e.message); } });
    el.querySelectorAll('[data-dc]').forEach(b => b.onclick = async () => { busy(b, true); try { await tnCall('decline', { code: b.dataset.dc }); after(); } catch (e) { busy(b, false); H.A.toast(e.message); } });
    el.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const c = b.dataset.rm; const can = b.dataset.cancel;
      if (!await H.askOk(can ? `${c}への申し込みを取り消します。` : `${c}とのお隣さんを解除します。\nお互いの受け取っていない届けものは消えます。`)) return;
      busy(b, true); try { await tnCall('remove', { code: c }); if (!can) tnLog(`${c}とのお隣さんを解除した`); H.A.save(); after(); } catch (e) { busy(b, false); H.A.toast(e.message); } });
    el.querySelectorAll('[data-snd]').forEach(b => b.onclick = async () => { const k = b.dataset.snd, to = b.dataset.to; const p = d.links.find(x => x.code === to) || {};
      if (!await H.askOk(`${p.n || to}へ「${tnLabel(d, k)}」を届けます。${k === 'taihi' ? '\n届けると、地域の信頼 +1。' : ''}\n送ったあとは取り消せません。`)) return;
      busy(b, true); const m = q('#tnmsg');
      try { await tnCall('send', { id: tnId(), to, k });
        let up = ''; if (k === 'taihi') { f().ev.gw = clamp(f().ev.gw + 1, 0, 100); up = '（地域の信頼 +1）'; }
        tnLog(`${p.n || to}へ${tnLabel(d, k)}を届けた${up}`); H.A.save(); H.A.toast(`${tnLabel(d, k)}を届けました${up}`); after(); }
      catch (e) { busy(b, false); if (e.code === 'wait' && e.data && e.data.next) { if (m) m.textContent = `${ymd(e.data.next)}から送れます`; } else err(m, e); } });
    el.querySelectorAll('[data-tk]').forEach(b => b.onclick = async () => { const x = d.inbox.find(y => y.id === b.dataset.tk); if (!x) return; busy(b, true);
      try { const r = await tnCall('take', { id: x.id }); const nm = tnLabel(d, r.k); const eff = tnApply(r.k);
        tnLog(`${r.fn || x.fn || r.fr}から${nm}を受け取った${eff ? `（${eff}）` : ''}`); tn0().inN = Math.max(0, (tn0().inN || 1) - 1); H.A.save();
        q('#tnres').innerHTML = `<div class="card" style="margin-top:8px;border-color:var(--green)"><b>${esc(r.fn || x.fn || r.fr)}から「${esc(nm)}」を受け取りました</b><p class="small">${eff ? esc(eff) : 'この届けものの効き目は、アプリの更新後に付きます'}</p></div>`;
        const row = b.closest('.row'); if (row) row.remove(); d.inbox = d.inbox.filter(y => y !== x); TNET.at = 0; }
      catch (e) { if (e.code === 'gone') { const row = b.closest('.row'); if (row) row.remove(); H.A.toast(e.message); } else { busy(b, false); H.A.toast(e.message); } } });
  };
  redraw(false);
}
function tnHomeCard() { const t = f().tn; if (!t || !tnBase()) return ''; const c = [];
  if (t.inN) c.push(`<a class="card tap evcard evtop good" href="#farm/swap/tonari" style="display:block;text-decoration:none;color:inherit"><b>🏡 お隣さん（いちマス）から届けものが届いています（${t.inN}件）</b><div class="small muted">14日で消えます。タップして受け取る →</div></a>`);
  if (t.rqN) c.push(`<a class="card tap evcard evtop" href="#farm/swap/tonari" style="display:block;text-decoration:none;color:inherit"><b>🏡 いちマスの園から、お隣さんの申し込みが届いています（${t.rqN}件）</b><div class="small muted">承認するか決めてください →</div></a>`);
  return c.join(''); }

/* 農場トップのお知らせ（同期の結果から） */
function homeCard() {
  const tc = tnHomeCard();
  const n = f().net && f().net.kr; if (!n || !H.apiBase()) return tc;
  const c = [tc];
  const th = kr0().thank; if (th && th.d >= SH.addDays(today(), -7)) c.push(`<a class="card tap evcard evtop good" href="#farm/swap/present/${esc(th.to)}" style="display:block;text-decoration:none;color:inherit"><b>🚜 ${esc(th.tn || '提携牧場')}から借りた${esc(H.mtLabel(th.mid))}を返しました</b><div class="small muted">お礼の贈り物を送る →</div></a>`);
  if (n.ask) c.push(`<a class="card tap evcard evtop" href="#farm/swap/help" style="display:block;text-decoration:none;color:inherit"><b>🙋 提携牧場から手伝いを頼まれています（${n.ask}件）</b><div class="small muted">引き受けるか決めてください →</div></a>`);
  if (n.pr) c.push(`<a class="card tap evcard evtop good" href="#farm/swap/present" style="display:block;text-decoration:none;color:inherit"><b>🎁 提携牧場から贈り物が届いています（${n.pr}件）</b><div class="small muted">14日で期限切れになります。タップして受け取る →</div></a>`);
  return c.join('');
}
function tile() { const n = f().net && f().net.kr; return n && (n.pr || n.ask) ? `<b style="color:var(--red)">${n.pr ? `贈り物 ${n.pr}件` : ''}${n.pr && n.ask ? '・' : ''}${n.ask ? `頼まれごと ${n.ask}件` : ''}</b>` : ''; }

return { MONTH_CONC, bind, items, ext, afterSync, render, renderTonari, onCare, isBorrowed, autoReturn, hubHtml, homeCard, tile, onBreak, ITEMS, price, item, MSGS, apply };
})();
