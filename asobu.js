/* 🎮 あそぶ：子ども版から移したミニゲーム8本（games/）。大人用だけ（子ども用のサイトはこのファイルを読まない）
   - ゲームは games/game_*.html。終わると結果を localStorage の shiryo.gq に置き、牧場を開いたときにここで取り込む。
   - 何回でも遊べる。ごほうびは「良い成績（★2つ以上）」のときだけ、1日3つまで・同じゲームからは1日1回。
     学習より得にならない小さな量にする（1日に3つ全部もらっても、クイズの1日分の学習ポイントより少ない）。
   - ゲームごとの最高点・遊んだ回数は牧場のデータ（f.mg）に残す（控え・引っ越しにも入る）。 */
'use strict';
window.ASOBU = (() => {
let H = null;
const esc = s => SH.esc(s);
const QKEY = 'shiryo.gq';
const DAY_MAX = 3;          // ごほうびは1日3つまで
const GOOD = 2;             // ★2つ以上でごほうび
const CHEESE_MAX = 4;       // ゲームで作ったチーズを持っておける数
const GAMES = [
  { id: 'ushi', label: '牛を暑さから守れ！', emoji: '🐄', img: 'mg-t-ushi', about: '夏の牛舎で、その日の天気に合った暑さ対策を選ぶ', rw: 'heat' },
  { id: 'makiba', label: '牧場の刈り取り名人', emoji: '🌾', img: 'mg-t-makiba', about: '刈る・乾かす・ロールにする・運ぶ。段取りで収穫量が変わる', rw: 'rough' },
  { id: 'taihi', label: '堆肥工場', emoji: '♨️', img: 'mg-t-taihi', about: '水分・温度・切り返しを見て、においの少ない堆肥に仕上げる', rw: 'gw' },
  { id: 'cheese', label: 'チーズ工房', emoji: '🧀', img: 'mg-t-cheese', about: '牛乳がチーズになるまでの工程を、順番どおりに', rw: 'cheese' },
  { id: 'wagyu', label: '和牛育て名人', emoji: '🥩', img: 'mg-t-wagyu', about: '種雄牛を選び、時期に合った飼料で肥育する', rw: 'mood' },
  { id: 'buta', label: '豚の健康パトロール', emoji: '🐖', img: 'mg-t-buta', about: '60秒の見回りで、具合の悪い豚と対応を見つける', rw: 'mood' },
  { id: 'houboku', label: '放牧の牛追い', emoji: '🐄', img: 'mg-t-houboku', about: '放牧の牛を、夕方までに牛舎へ追い込む', rw: 'mood' },
  { id: 'pairs', label: '牛・豚の神経衰弱', emoji: '🃏', img: 'mg-t-pairs', about: '品種と特徴のカードをそろえる', rw: 'mood' }
];
const RW = {
  heat: '次のお世話の日、暑さによる乳量の落ち込みが半分に',
  rough: '粗飼料 +3',
  gw: '地域の信頼 +1',
  cheese: '贈り物用のチーズ（2つで提携牧場へ「手作りチーズ」を送れる）',
  mood: 'やる気が少し上がる（物語のない牧場では、次のお世話の日の作業枠 +1）'
};
const LVN = { easy: '入門', normal: '初級', hard: '中級', super: '上級' };
function bind(h) { H = h; }
const f = () => H.f;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function mg() { const ff = f(); ff.mg = ff.mg || {}; const m = ff.mg; m.g = m.g || {}; m.day = m.day || { d: '', ids: [] }; m.last = m.last || []; return m; }
function dayState() { const m = mg(); const t = H.today(); if (m.day.d !== t) m.day = { d: t, ids: [] }; return m.day; }
function give(rw) {
  const ff = f(); const S = H.SY();
  switch (rw) {
    case 'heat': ff.heatEase = ff.careDays; return '次のお世話の日、暑さによる乳量の落ち込みが半分になります';
    case 'rough': { const s = ff.stock; const n = 3, q = 0.7; const tot = s.rough + n; s.roughQ = tot > 0 ? ((s.roughQ || 0.5) * Math.max(0, s.rough) + q * n) / tot : q; s.rough = tot; return '粗飼料 +3'; }
    case 'gw': ff.ev.gw = clamp(ff.ev.gw + 1, 0, 100); return '地域の信頼 +1';
    case 'cheese': { ff.kr = ff.kr || {}; ff.kr.stock = ff.kr.stock || {}; const c = ff.kr.stock.cheese || 0; if (c >= CHEESE_MAX) { ff.ev.fam = clamp(ff.ev.fam + 1, 0, 100); return `チーズは${CHEESE_MAX}つまで。家族で食べました（家族のゆとり +1）`; } ff.kr.stock.cheese = c + 1; return `贈り物用のチーズ +1（${c + 1}つ）`; }
    case 'mood': if (S && S.moodAdd) { S.moodAdd(3); return 'やる気が少し上がりました'; } ff.wx = clamp((ff.wx || 0) + 1, -2, 3); return '次のお世話の日の作業枠 +1';
  }
  return '';
}
/* ゲームの結果を取り込む（牧場を開いたとき・「あそぶ」を開いたとき） */
function collect() {
  if (!f() || f().dead) return [];
  let q = []; try { q = JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch (e) { q = []; }
  if (!Array.isArray(q) || !q.length) return [];
  try { localStorage.removeItem(QKEY); } catch (e) { /* なし */ }
  const m = mg(); const out = [];
  q.forEach(x => {
    const g = GAMES.find(y => y.id === x.g); if (!g || typeof x.s !== 'number' || !isFinite(x.s)) return;
    const r = m.g[g.id] = m.g[g.id] || { best: 0, plays: 0 };
    const s = Math.max(0, Math.min(1e6, Math.round(x.s))); const lv = LVN[x.lv] ? x.lv : 'normal';
    r.plays++; const isBest = s > (r.best || 0); if (isBest) { r.best = s; r.bestLv = lv; } r.d = dayOf(x.t || Date.now());
    const o = { id: g.id, label: g.label, s, st: Math.max(0, Math.min(3, x.st | 0)), lv, best: isBest && r.plays > 1, rw: '' };
    const ds = dayState();
    if (o.st >= GOOD && dayOf(x.t || Date.now()) === H.today()) {
      if (ds.ids.includes(g.id)) o.note = 'このゲームのごほうびは、今日はもらいました';
      else if (ds.ids.length >= DAY_MAX) o.note = `今日のごほうびは${DAY_MAX}つまでです`;
      else { ds.ids.push(g.id); o.rw = give(g.rw); }
    } else if (o.st < GOOD) o.note = '★2つ以上で、牧場にごほうびが届きます';
    out.push(o);
  });
  m.last = out.concat(m.last).slice(0, 8);
  H.A.save();
  return out;
}
function view() {
  const got = collect(); const m = mg(); const ds = dayState();
  const show = got.length ? got : (m.last || []).slice(0, 8);
  const res = show.length ? `<div class="card" style="border-color:var(--green)"><b>🎮 ${got.length ? '遊んだ結果' : '最近の結果'}</b>${show.map(o => `<div class="small" style="border-top:1px solid var(--line);padding:4px 0"><b>${esc(o.label)}</b>（${esc(LVN[o.lv])}）${o.s}点 ${'⭐'.repeat(o.st)}${o.best ? ' 🏅自己ベスト' : ''}<br>${o.rw ? `🎁 ${esc(o.rw)}` : `<span class="muted">${esc(o.note || '')}</span>`}</div>`).join('')}</div>` : '';
  H.V().innerHTML = H.back() + `<h2>🎮 あそぶ</h2>
  <p class="small">畜産の場面を題材にしたミニゲームです（「学ぶ」のクイズとは別）。何回でも遊べます。難しさは 初級・中級・上級 の3段階。</p>
  ${res}
  <div class="card small">🎁 ごほうび：今日 <b>${ds.ids.length}/${DAY_MAX}</b>（★2つ以上のとき・同じゲームからは1日1回）。学習の代わりにはならない、小さな量です。</div>
  ${GAMES.map(g => { const r = m.g[g.id] || {}; const done = ds.ids.includes(g.id);
    return `<a class="card tap row" href="games/game_${g.id}.html" style="align-items:center;flex-wrap:nowrap;text-decoration:none;color:inherit;gap:10px">${H.pic(g.img, g.emoji, 'spr md', g.label)}<div style="flex:1;min-width:0"><b>${esc(g.label)}</b><div class="small">${esc(g.about)}</div>
      <div class="small muted">ごほうび：${esc(RW[g.rw])}${done ? '（今日はもらいました）' : ''}</div>${r.plays ? `<div class="small">最高 ${r.best}点${r.bestLv ? `（${esc(LVN[r.bestLv])}）` : ''}・${r.plays}回</div>` : ''}</div><span style="font-size:22px">▶</span></a>`; }).join('')}
  <p class="muted small">ゲームは子ども向けの「ちくさん ゲーム」を大人向けにしたものです。数値はゲーム用の目安です。</p>`;
}
function tile() { const ds = f() ? dayState() : { ids: [] }; return `ごほうび ${ds.ids.length}/${DAY_MAX}`; }
return { bind, view, collect, tile, GAMES, DAY_MAX };
})();
