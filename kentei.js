/* 牛群検定マスター道場（飼料ハンドブックに統合）
   問題は kentei_q.js（window.KENTEI）。記録はハンドブックの記録（S.kentei）に入れるので、引き継ぎにも含まれる。
   正解は学習ポイントになる（1日の上限あり。上限のあとも練習はできる）。 */
'use strict';
window.KENTEI_UI = (() => {
const esc = SH.esc; const K = window.KENTEI;
const V = () => document.getElementById('view');
const $ = id => document.getElementById(id);
let A, ctx = null;
const LVN = ['', '成績表の基本', '体細胞数の記号', '体細胞数の推移', '乳量の変化', '繁殖ステージ', '乳脂率', '乳蛋白質率', 'P/F比とMUN', '牛群の繁殖成績', '総合診断'];
const LVD = ['', '並び順・太線・見る順番', '△▲と283千個', '新規・慢性・改善', '▽▼と「病」マーク', '授精月日と分娩予定日', '粗飼料の食い込み', 'エネルギーの過不足', '飼料バランスを読む', '分娩間隔・空胎日数・搾乳日数', '見る順番どおりに診断'];
const LVE = ['', '成績表が読めるようになる（まずはここから）', '乳質が良くなりやすい', '高い体細胞が下がりやすい', '病気のときの乳量低下が小さい', '受胎率+5%', '給餌の効果+5%', '過肥になりにくい', '購入飼料費−5%', '受胎率さらに+5%', '乳代ボーナス+10%'];
/* 習得（別の日に2回合格）のごほうび：学習ポイント 30+10×Lv と、内容に合ったアイテム */
const REWARD = { 3: { 'vet-call': 1 }, 5: { 'ai-program': 1 }, 6: { 'field-tip': 1 }, 8: { 'feed-guard': 1 }, 9: { 'sexed-free': 1 }, 10: { 'show-pro': 1, 'golden-brush': 1 } };
const rewardLp = l => 30 + 10 * l;
const NQ = 6, PASS = 5, DAILY_LP = 30;
const RANK = [[0, '入門'], [3, '10級'], [6, '8級'], [10, '5級'], [15, '3級'], [20, '1級'], [26, '初段'], [33, '二段'], [41, '三段'], [50, '師範代'], [65, '牛群検定マスター']];
const rankOf = n => RANK.filter(r => n >= r[0]).pop()[1];
function st() {
  const s = A.S();
  s.kentei = s.kentei || { clear: {}, miss: {}, best: 0, lpDay: '', lpN: 0, n: 0, ok: 0 };
  const k = s.kentei;
  if (!k.pass) { k.pass = {}; Object.entries(k.clear).forEach(([l, c]) => { if (c >= PASS) k.pass[l] = { n: 1, d: '' }; }); }   // これまでの合格は1回目として数える
  return k;
}
const weak = () => { const k = st(); return Object.keys(k.miss).filter(x => K.KEYS[x] && k.miss[x].n > 0 && (k.miss[x].st || 0) < 2); };
function init(app) { A = app; }
const back = (href = '#learn/k', label = '道場へ') => `<a class="back" href="${href}">← ${label}</a>`;

function view(h) {
  const sub = h[2] || '';
  if (sub === 'run' && ctx) return ask();
  ctx = null;
  if (sub === 'note') return notebook();
  if (sub === 'src') return sources();
  if (sub === 'keys') return keysList();
  home();
}
function lpLeft() { const k = st(); return k.lpDay === SH.today() ? Math.max(0, DAILY_LP - k.lpN) : DAILY_LP; }
function home() {
  const k = st(); const w = weak().length; const cleared = Object.values(k.pass).filter(x => x.n >= 2).length;
  V().innerHTML = `<div class="row" style="gap:16px"><a class="back" href="#farm">← 農場へ</a><a class="back" href="#learn">← まなぶへ</a></div><h2>🐄 牛群検定マスター道場</h2>
  <div class="card"><p>毎月届く<b>牛群検定成績表</b>の読み方を、問題を解きながら身につけます。成績表は毎回ちがう数値で出るので、暗記ではなく「読み方」が試されます。</p>
  <p class="small muted">正解すると学習ポイントが入ります（今日あと ${lpLeft()}LP まで。上限のあとも練習はできます）。習得 ${cleared}/10・道場の最高 ${k.best}問（${rankOf(k.best)}）</p>
  <p class="small"><b>別の日に2回合格すると「習得」</b>です（まぐれ合格を防ぐため）。習得すると、ごほうび（学習ポイントとアイテム）がもらえ、<b>牧場の経営にも効果</b>が出ます。</p></div>
  <h3>レベル別けいこ（各${NQ}問・${PASS}問正解で合格）</h3>
  <div class="grid2">${LVN.slice(1).map((n, i) => { const l = i + 1; const c = k.clear[l];
    return `<button class="tile ${(k.pass[l] || {}).n >= 2 ? 'kclear' : ''}" data-lv="${l}" style="text-align:left"><b style="display:block">Lv.${l}　${esc(n)}</b><span style="display:block">${esc(LVD[l])}</span><span style="display:block">🐄 経営：${esc(LVE[l])}</span><span style="display:block">🎁 ${rewardLp(l)}LP${REWARD[l] ? '＋アイテム' : ''}</span><span style="display:block;color:var(--green);font-weight:700">${(p => p.n >= 2 ? '習得 ✔' : p.n === 1 ? (p.d === SH.today() ? '合格1回（明日以降にもう1回で習得）' : '合格1回（もう1回で習得）') : c == null ? '未挑戦' : `最高 ${c}/${NQ}`)(k.pass[l] || { n: 0 })}</span></button>`; }).join('')}</div>
  <h3>道場モード</h3>
  <div class="card"><p class="small">全レベルから一問一答で連続出題。<b>3回まちがえたら終了</b>。正解数で段位が決まります。</p><button class="btn pri block" id="dojo">⛩ 道場に入る</button></div>
  <h3>復習と資料</h3>
  <div class="card"><p class="small">まちがえた問題の「肝（ポイント）」がたまります。${w ? `いま克服していない肝：<b>${w}こ</b>` : 'いまは苦手な肝はありません。'}</p>
  <div class="row"><a class="btn" href="#learn/k/note">📒 復習ノート</a><button class="btn" id="wk" ${w ? '' : 'disabled'}>苦手だけ出題</button></div>
  <div class="row" style="margin-top:8px"><a class="btn" href="#learn/k/keys">📖 肝の一覧（基礎資料）</a><a class="btn" href="#learn/k/src">出典・参考資料</a></div></div>
  <p class="muted small">成績表は学習用に自動生成した架空のデータです（実際の様式A を簡略化）。判定の目安は家畜改良事業団の解説記事などの公開資料によります。実際の経営判断は、検定組合・獣医師・指導機関に相談してください。</p>`;
  V().querySelectorAll('[data-lv]').forEach(b => b.onclick = () => startLevel(+b.dataset.lv));
  $('dojo').onclick = startDojo;
  $('wk').onclick = () => startKeys(weak(), '苦手の復習');
}
/* 出題リスト（同じ型が続かないように） */
function makeSet(pool, n) {
  const out = []; let bag = [];
  while (out.length < n) { if (!bag.length) bag = K.R.sh(pool); const g = bag.pop(); if (out.length && out[out.length - 1].g === g && pool.length > 1) continue; out.push({ g, q: g.fn() }); }
  return out.map(x => x.q);
}
function go() { if (location.hash !== '#learn/k/run') location.hash = '#learn/k/run'; else ask(); }
function startLevel(l) { ctx = { mode: 'lv', lv: l, i: 0, ok: 0, n: 0, qs: makeSet(K.GEN.filter(g => g.lv === l), NQ) }; go(); }
function startDojo() { ctx = { mode: 'dojo', i: 0, ok: 0, n: 0, lives: 3, maxLv: 2 }; nextDojo(); go(); }
function nextDojo() {
  ctx.maxLv = Math.min(10, 2 + Math.floor(ctx.ok / 2));      // 正解が増えると上のレベルまで混ざる
  const pool = K.GEN.filter(g => g.lv <= ctx.maxLv && g !== ctx.last); const g = K.R.p(pool); ctx.last = g; ctx.cur = g.fn();
}
function startKeys(keys, title) {
  const qs = []; let guard = 0;
  while (qs.length < Math.min(8, Math.max(4, keys.length * 2)) && guard++ < 400) { const q = K.R.p(K.GEN).fn(); if (keys.includes(q.key)) qs.push(q); }
  if (!qs.length) return home();
  ctx = { mode: 'key', title, i: 0, ok: 0, n: 0, qs }; go();
}
const curQ = () => ctx.mode === 'dojo' ? ctx.cur : ctx.qs[ctx.i];
function kimo(key) { const x = K.KEYS[key]; const s = K.SRC[x.s]; return `<div class="kimo"><b>肝：${esc(x.t)}</b><div class="small">${esc(x.b)}</div>${s ? `<a class="small" href="${esc(s[1])}" target="_blank" rel="noopener">出典：${esc(s[0])}</a>` : ''}</div>`; }
function ask() {
  const q = curQ(); const isP = q.type === 'p';
  const headTxt = ctx.mode === 'dojo' ? `⛩ 道場モード　${ctx.ok}問正解（${rankOf(ctx.ok)}）　${'❤'.repeat(ctx.lives)}${'♡'.repeat(3 - ctx.lives)}` : `${ctx.mode === 'lv' ? `Lv.${ctx.lv}　${LVN[ctx.lv]}` : ctx.title}　${ctx.i + 1} / ${ctx.qs.length}問`;
  V().innerHTML = `<a class="back" href="#learn/k" id="quit">← やめる</a><div class="progress">${esc(headTxt)}</div>
  <div class="card"><p class="q">${q.q}</p></div>
  <div class="${isP ? 'kpick' : ''}" id="sh">${q.sheet}</div>
  ${isP ? `<div class="row" style="margin-top:8px;align-items:center"><button class="btn pri" id="kgo" disabled>これで答える</button><span class="small muted" id="cnt">表の行をタッチして選ぶ（もう一度タッチで取り消し）</span></div>` : '<div id="kopts"></div>'}
  <div id="kfb"></div>`;
  ctx.done = false;
  if (isP) {
    const sel = new Set();
    V().querySelectorAll('tr.row').forEach(tr => tr.onclick = () => { if (ctx.done) return; const c = tr.dataset.code; sel.has(c) ? sel.delete(c) : sel.add(c); tr.classList.toggle('sel', sel.has(c)); $('kgo').disabled = !sel.size; $('cnt').textContent = sel.size ? `${sel.size}頭を選択中` : '表の行をタッチして選ぶ'; });
    $('kgo').onclick = () => { if (ctx.done) return; const ok = sel.size === q.rows.length && q.rows.every(r => sel.has(r));
      V().querySelectorAll('tr.row').forEach(tr => { const c = tr.dataset.code; tr.classList.remove('sel'); if (q.rows.includes(c)) tr.classList.add('right'); else if (sel.has(c)) tr.classList.add('wrong'); });
      $('kgo').disabled = true; answer(ok); };
  } else {
    const box = $('kopts');
    q.opts.forEach((o, i) => { const b = document.createElement('button'); b.className = 'btn opt'; b.innerHTML = o;
      b.onclick = () => { if (ctx.done) return; box.querySelectorAll('.opt').forEach((x, j) => { if (j === q.ans) x.classList.add('ok'); else if (j === i) x.classList.add('ng'); x.disabled = true; }); answer(i === q.ans); };
      box.append(b); });
  }
  window.scrollTo(0, 0);
}
function answer(ok) {
  const q = curQ(); const k = st(); ctx.done = true; ctx.n++; k.n++;
  const m = k.miss[q.key] = k.miss[q.key] || { n: 0, st: 0 };
  let lpNote = '';
  if (ok) {
    ctx.ok++; k.ok++; if (m.n > 0) m.st = Math.min(2, (m.st || 0) + 1);
    const t = SH.today(); if (k.lpDay !== t) { k.lpDay = t; k.lpN = 0; }
    if (k.lpN < DAILY_LP && window.FARM) { k.lpN++; FARM.onAnswer(true, false); lpNote = '（+1LP）'; }
  } else { m.n++; m.st = 0; if (ctx.mode === 'dojo') ctx.lives--; }
  A.save();
  const last = ctx.mode === 'dojo' ? ctx.lives <= 0 : ctx.i + 1 >= ctx.qs.length;
  $('kfb').innerHTML = `<div class="say" style="margin-top:10px">${ok ? `⭕ 正解 ${lpNote}` : '❌ ざんねん'}</div><div class="card"><p>${q.ex}</p>${kimo(q.key)}</div>
  <button class="btn pri block" id="knx">${last ? '結果を見る' : '次の問題'}</button>`;
  $('knx').onclick = () => { if (last) return result(); if (ctx.mode === 'dojo') nextDojo(); else ctx.i++; ask(); };
  $('knx').scrollIntoView({ block: 'nearest' });
}
function result() {
  const k = st(); const c = ctx; let head, body, extra = '';
  if (c.mode === 'lv') { const pass = c.ok >= PASS; if (k.clear[c.lv] == null || c.ok > k.clear[c.lv]) k.clear[c.lv] = c.ok;
    head = pass ? `Lv.${c.lv} 合格！` : `Lv.${c.lv} もう一歩`; body = `${c.ok} / ${NQ}問 正解（${PASS}問で合格）`;
    if (pass) {
      const p = k.pass[c.lv] = k.pass[c.lv] || { n: 0, d: '' }; const t0 = SH.today();
      if (p.n === 0) { p.n = 1; p.d = t0; extra = '合格1回目。別の日にもう一度合格すると「習得」です（ごほうびと牧場への効果がつきます）。'; }
      else if (p.n === 1 && p.d !== t0) {
        p.n = 2; p.d = t0; head = `Lv.${c.lv} 習得！`;
        const items = REWARD[c.lv] || {}; if (window.FARM) FARM.grant(rewardLp(c.lv), items);
        const it = Object.entries(items).map(([id, n]) => `${window.FARM ? FARM.itemLabel(id) : id}×${n}`).join('、');
        extra = `🎁 ごほうび：学習ポイント ${rewardLp(c.lv)}LP${it ? '・' + it : ''}。${c.lv > 1 ? `🐄 牧場への効果：${LVE[c.lv]}` : ''}`;
      } else if (p.n === 1) extra = '今日はすでに合格しています。習得には、明日以降にもう一度合格してください。';
    } }
  else if (c.mode === 'dojo') { const rec = c.ok > k.best; if (rec) k.best = c.ok; head = `道場の結果：${rankOf(c.ok)}`; body = `${c.ok}問 正解${rec ? '（最高記録を更新！）' : `（最高 ${k.best}問）`}`; }
  else { head = c.title; body = `${c.ok} / ${c.qs.length}問 正解`; }
  // ハンドブックの学習1回として数える（5問以上で今日のお世話・ミッションにもなる）
  const s = A.S(); s.sessions.push({ date: SH.today(), n: c.n, ok: c.ok, cats: {}, k: 1 });
  const t = SH.today(); if (k.sesDay !== t) { k.sesDay = t; k.sesN = 0; }
  const bonus = k.sesN < 3; k.sesN++;                       // 完了ボーナスは1日3回まで（くり返しで稼げないように）
  const msgs = window.FARM ? FARM.onSession(c.n, c.ok, bonus) : [];
  A.save(); const w = weak().length; ctx = null;
  V().innerHTML = back() + `<div class="card" style="text-align:center"><h2>${esc(head)}</h2><div class="big">${esc(body)}</div>${extra ? `<p>${esc(extra)}</p>` : ''}</div>
  ${msgs.map(m => `<div class="say" style="margin-top:8px">${esc(m)}</div>`).join('')}
  <div class="row" style="margin-top:10px"><a class="btn pri" href="#learn/k">道場へ</a>${w ? '<a class="btn" href="#learn/k/note">復習ノート</a>' : ''}<a class="btn" href="#farm">農場へ</a></div>`;
  if (location.hash !== '#learn/k/done') history.replaceState(null, '', '#learn/k/done');
}
function notebook() {
  const k = st(); const keys = Object.keys(k.miss).filter(x => K.KEYS[x] && k.miss[x].n > 0).sort((a, b) => (k.miss[a].st || 0) - (k.miss[b].st || 0) || k.miss[b].n - k.miss[a].n);
  V().innerHTML = back() + `<h2>📒 復習ノート</h2><p class="small">まちがえた問題の肝です。同じ肝に2回続けて正解すると「克服」になります。</p>
  ${keys.length ? keys.map(x => { const m = k.miss[x]; const done = (m.st || 0) >= 2; return `<div class="card ${done ? 'kdone' : ''}"><div class="small" style="text-align:right;font-weight:700;color:${done ? 'var(--green)' : 'var(--red)'}">${done ? '克服 ✔' : `まちがい ${m.n}回`}</div>${kimo(x)}${done ? '' : `<button class="btn" data-key="${x}" style="margin-top:6px">この肝を練習</button>`}</div>`; }).join('') : '<div class="card muted">まだ記録はありません。</div>'}`;
  V().querySelectorAll('[data-key]').forEach(b => b.onclick = () => startKeys([b.dataset.key], '肝の練習'));
}
function keysList() {
  const byLv = {}; K.GEN.forEach(g => { const q = g.fn(); (byLv[g.lv] = byLv[g.lv] || new Set()).add(q.key); });
  V().innerHTML = back() + `<h2>📖 肝の一覧（基礎資料）</h2><p class="small">牛群検定成績表を読むときのポイントを、レベル順にまとめています。</p>
  ${Object.keys(byLv).map(l => `<h3>Lv.${l}　${esc(LVN[l])}</h3>${[...byLv[l]].map(x => `<div class="card">${kimo(x)}</div>`).join('')}`).join('')}`;
}
function sources() {
  V().innerHTML = back() + `<h2>出典・参考資料</h2><div class="card">${Object.values(K.SRC).map(s => `<p class="small"><a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a></p>`).join('')}</div>
  <p class="muted small">判定の目安は上の公開資料によります。成績表は学習用の架空データです。</p>`;
}
function summary() { const k = A && A.S().kentei; if (!k) return null; return { c: Object.values(k.pass || {}).filter(x => x.n >= 2).length, b: k.best, n: k.n, ok: k.ok, w: Object.entries(k.miss).filter(([, m]) => m.n > 0).map(([x, m]) => [x, m.n]) }; }
return { effects: LVE, init, view, summary, KEYS: K.KEYS, cur: () => (ctx ? curQ() : null) };
})();
