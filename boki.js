/* 農業簿記道場（畜産指導マスターの「まなぶ」に入る独立した学習コーナー）
   問題は boki_q.js（window.BOKI）。画面はこのファイル（window.BOKI_UI）。見た目は boki.css（クラス名はすべて bk-）。
   呼び出し方は牛群検定道場と同じ：app.js で BOKI_UI.init(APP) を1回、ルート #learn/b… で BOKI_UI.view(h)。
   記録はハンドブックの記録 S.boki に入れる（引き継ぎ・集計コードにも含められる）：
     S.boki = { v:1, pass:{ lv:{ n:合格回数, d:最後に合格した日, f:初めて合格した日 } }, sc:{ lv:最高点 }, tries:{ lv:挑戦回数 },
                prac:{ lv:{ n, ok } }, miss:{ 肝:{ n:間違い回数, st:続けて正解した回数 } }, n:解いた数, ok:正解数 }
   古い記録（boki がない）は、最初に開いたときに空の記録をつくる。 */
'use strict';
window.BOKI_UI = (() => {
const esc = SH.esc; const K = window.BOKI;
const V = () => document.getElementById('view');
const $ = id => document.getElementById(id);
let A, ctx = null;
const NQ = 10, PASS = 8, MAXLV = 12, MAXFIX = 3, BASE = '#learn/b';
const lastSet = {};                                    // レベルごとの直前の出題（すぐの再挑戦で同じ型の並びを避ける）
function init(app) { A = app; }
function st() {
  const s = A.S();
  if (!s.boki || typeof s.boki !== 'object') s.boki = {};
  const b = s.boki; b.v = 1;
  ['pass', 'sc', 'tries', 'prac', 'miss'].forEach(k => { if (!b[k] || typeof b[k] !== 'object') b[k] = {}; });
  b.n = b.n || 0; b.ok = b.ok || 0;
  return b;
}
const passed = (b, l) => !!(b.pass[l] && b.pass[l].n >= 1);
const isOpen = (b, l) => l === 1 || passed(b, l - 1);
const back = (href = BASE, label = '簿記道場へ') => `<a class="back" href="${href}">← ${label}</a>`;
const LVN = l => K.LV[l].n;

function view(h) {
  const sub = h[2] || '';
  if (sub === 'run' && ctx) return ask();
  ctx = null;
  if (sub === 'lv') return levelPage(+h[3]);
  if (sub === 'note') return notebook();
  if (sub === 'gloss') return glossary();
  home();
}

/* ---------- ホーム：レベル一覧 ---------- */
function home() {
  const b = st(); const np = Object.keys(b.pass).filter(l => passed(b, +l)).length; const w = weak().length;
  V().innerHTML = `${back('#learn', 'まなぶへ')}<h2>📒 農業簿記道場</h2>
  <div class="card"><p>酪農・肉用牛経営の簿記を、<b>ことばの基本</b>から<b>貸借対照表（B/S）・損益計算書（P/L）を読んで判断する</b>ところまで、12段階で身につけます。数値は毎回変わるので、暗記ではなく計算と読み方が試されます。金額は<b>千円</b>単位、電卓を使ってかまいません。</p>
  <div class="bk-stat"><span>合格 <b>${np}</b>/${MAXLV}</span><span>解いた問題 <b>${b.n}</b></span><span>正解 <b>${b.ok}</b></span></div>
  <p class="small muted">各レベル${NQ}問・<b>${PASS}問正解で合格</b>。合格すると次のレベルが開きます。開いたレベルは「道場モード」でいつでも自由に稽古できます。</p></div>
  <h3>レベル</h3>
  <div class="bk-lvs">${Array.from({ length: MAXLV }, (_, i) => lvTile(b, i + 1)).join('')}</div>
  <h3>復習と資料</h3>
  <div class="row"><a class="btn" href="${BASE}/note">📒 復習ノート${w ? `（${w}）` : ''}</a><a class="btn" href="${BASE}/gloss">📖 用語集</a></div>
  <p class="muted small bk-foot">問題の数値は学習用に自動でつくった架空のものです。耐用年数・償却率・指標の目安などは、問題文で与えた仮の値です。実際の値や税務上の扱いは、法令・指導機関の資料で確かめてください。</p>`;
  V().querySelectorAll('[data-lv]').forEach(el => el.onclick = () => { if (!el.disabled) location.hash = `${BASE}/lv/${el.dataset.lv}`; });
}
function lvTile(b, l) {
  const open = isOpen(b, l), p = b.pass[l], sc = b.sc[l];
  const stt = !open ? '🔒 前のレベルに合格すると開きます' : p && p.n ? `合格 ${p.n}回・最高 ${sc}/${NQ}` : sc != null ? `最高 ${sc}/${NQ}（あと${PASS - sc}問で合格）` : '未挑戦';
  return `<button class="bk-lv ${p && p.n ? 'bk-done' : ''} ${open ? '' : 'bk-lock'}" data-lv="${l}" ${open ? '' : 'disabled'}><span class="bk-no">${l}</span><span class="bk-lvt"><b>${esc(LVN(l))}</b><small>${esc(K.LV[l].d)}</small><em>${esc(stt)}</em></span></button>`;
}

/* ---------- レベルのページ：肝のまとめと、テスト・稽古の入口 ---------- */
function levelPage(l) {
  const b = st(); if (!(l >= 1 && l <= MAXLV) || !isOpen(b, l)) return home();
  const L = K.LV[l], p = b.pass[l], pr = b.prac[l];
  V().innerHTML = `${back()}<h2>Lv.${l}　${esc(L.n)}</h2>
  <div class="bk-kimo"><b>このレベルの肝</b><ul>${L.k.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
  <div class="card"><div class="bk-stat"><span>最高 <b>${b.sc[l] != null ? b.sc[l] : '－'}</b>/${NQ}</span><span>合格 <b>${p ? p.n : 0}</b>回</span><span>挑戦 <b>${b.tries[l] || 0}</b>回</span></div>
  ${p && p.d ? `<p class="small muted">最後に合格した日：${esc(p.d)}</p>` : ''}
  <button class="btn pri block" id="bkTest">📝 ${NQ}問テスト（${PASS}問正解で合格）</button>
  <p class="small muted">${l === MAXLV ? '2つの事例に5問ずつ。1つの表を読みながら、計算・原因・次の一手を順に答えます。' : '毎回ちがう数値・ちがう組み合わせで出題します。'}</p>
  <button class="btn block" id="bkPrac">⛩ 道場モード（自由稽古）</button>
  <p class="small muted">合否のない一問一答。好きなだけ解いて、好きなときにやめられます。${pr ? `これまで ${pr.n}問中 ${pr.ok}問正解。` : ''}</p></div>`;
  $('bkTest').onclick = () => startLevel(l);
  $('bkPrac').onclick = () => startPrac(l);
}

/* ---------- 出題 ---------- */
/* 毎回同じ文面になる知識問題は MAXFIX 問まで。残りは数値が毎回変わる問題。同じ型が続かないように並べる */
function makeSet(pool, n, avoid) {
  avoid = avoid || new Set();
  const fixed = K.R.sh(pool.filter(g => g.fixed)).sort((a, c) => avoid.has(a) - avoid.has(c));
  const rand = pool.filter(g => !g.fixed);
  const nf = rand.length ? Math.min(MAXFIX, fixed.length, Math.max(1, n - rand.length)) : Math.min(n, fixed.length);
  const gens = fixed.slice(0, nf); let bag = [];
  while (gens.length < n && rand.length) { if (!bag.length) bag = K.R.sh(rand).sort((a, c) => avoid.has(a) - avoid.has(c)).reverse(); gens.push(bag.pop()); }
  const order = K.R.sh(gens);
  for (let t = 0; t < 30; t++) { let bad = -1; for (let i = 1; i < order.length; i++) if (order[i] === order[i - 1]) { bad = i; break; } if (bad < 0) break; const j = Math.floor(Math.random() * order.length); [order[bad], order[j]] = [order[j], order[bad]]; }
  return { qs: order.map(g => g.fn()), gens: new Set(order) };
}
function go() { if (location.hash !== `${BASE}/run`) location.hash = `${BASE}/run`; else ask(); }
function startLevel(l) {
  const b = st(); if (!isOpen(b, l)) return home();
  let qs;
  if (l === MAXLV) qs = K.caseQs().concat(K.caseQs());
  else { const set = makeSet(K.GEN.filter(g => g.lv === l), NQ, lastSet[l]); lastSet[l] = set.gens; qs = set.qs; }
  ctx = { mode: 'lv', lv: l, i: 0, ok: 0, n: 0, qs }; go();
}
function startPrac(l) { const b = st(); if (!isOpen(b, l)) return home(); ctx = { mode: 'prac', lv: l, ok: 0, n: 0, queue: [] }; nextPrac(); go(); }
function nextPrac() {
  if (!ctx.queue.length) {
    if (ctx.lv === MAXLV) ctx.queue = K.caseQs();
    else { const pool = K.GEN.filter(g => g.lv === ctx.lv && g !== ctx.last), rnd = pool.filter(x => !x.fixed);
      const g = rnd.length && Math.random() < .8 ? K.R.p(rnd) : K.R.p(pool); ctx.last = g; ctx.queue = [g.fn()]; }   // 知識問題は2割ほど
  }
  ctx.cur = ctx.queue.shift();
}
function startKeys(keys, title) {
  const qs = []; let guard = 0; const pool = K.GEN.filter(g => keys.includes(genKey(g)));
  if (!pool.length) return home();
  while (qs.length < Math.min(8, Math.max(4, keys.length * 2)) && guard++ < 200) { const q = K.R.p(pool).fn(); if (keys.includes(q.key)) qs.push(q); }
  ctx = { mode: 'key', title, i: 0, ok: 0, n: 0, qs }; go();
}
const keyCache = new Map();
function genKey(g) { if (!keyCache.has(g)) keyCache.set(g, g.fn().key); return keyCache.get(g); }
const curQ = () => ctx.mode === 'prac' ? ctx.cur : ctx.qs[ctx.i];

function kimo(key) { const x = K.KEYS[key]; if (!x) return ''; return `<div class="bk-kimo"><b>肝：${esc(x.t)}</b><div class="small">${esc(x.b)}</div></div>`; }
function ask() {
  const q = curQ(); const isN = q.type === 'n';
  const head = ctx.mode === 'prac' ? `⛩ 道場モード　Lv.${ctx.lv} ${LVN(ctx.lv)}　${ctx.ok}/${ctx.n}問正解`
    : ctx.mode === 'lv' ? `Lv.${ctx.lv}　${LVN(ctx.lv)}　${ctx.i + 1} / ${ctx.qs.length}問` : `${ctx.title}　${ctx.i + 1} / ${ctx.qs.length}問`;
  V().innerHTML = `<div class="row bk-top"><a class="back" href="${ctx.mode === 'lv' || ctx.mode === 'prac' ? `${BASE}/lv/${ctx.lv}` : BASE}">← やめる</a>${ctx.mode === 'prac' && ctx.n ? '<button class="btn" id="bkEnd">結果を見て終わる</button>' : ''}</div>
  <div class="progress">${esc(head)}</div>
  ${ctx.mode === 'lv' ? `<div class="bk-bar"><i style="width:${ctx.i / ctx.qs.length * 100}%"></i></div>` : ''}
  <div class="card bk-qc"><p class="q">${q.q}</p></div>
  ${q.sheet ? `<div class="bk-sheet">${q.sheet}</div>` : ''}
  ${isN ? `<div class="bk-num"><input id="bkIn" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="数字を入力" aria-label="答えの数値"><span class="bk-unit">${esc(q.unit || '')}</span></div>
    <button class="btn pri block" id="bkGo" disabled>答える</button><div class="small bk-err" id="bkErr" role="status"></div>`
    : '<div id="bkOpts" class="bk-opts"></div>'}
  <div id="bkFb"></div>`;
  ctx.done = false;
  const end = $('bkEnd'); if (end) end.onclick = result;
  if (isN) {
    const inp = $('bkIn'), btn = $('bkGo');
    inp.oninput = () => { btn.disabled = !inp.value.trim(); $('bkErr').textContent = ''; };
    const submit = () => { if (ctx.done || !inp.value.trim()) return; const v = K.parseNum(inp.value);
      if (v == null) { $('bkErr').textContent = '数字として読めませんでした（例：1,234 や 38.5）。もう一度入力してください。'; return; }
      inp.disabled = true; btn.disabled = true; answer(K.numOK(q, v), v); };
    btn.onclick = submit; inp.onkeydown = e => { if (e.key === 'Enter') submit(); };
  } else {
    const box = $('bkOpts');
    q.opts.forEach((o, i) => { const bt = document.createElement('button'); bt.className = 'btn opt'; bt.innerHTML = o;
      bt.onclick = () => { if (ctx.done) return; box.querySelectorAll('.opt').forEach((x, j) => { if (j === q.ans) x.classList.add('ok'); else if (j === i) x.classList.add('ng'); x.disabled = true; }); answer(i === q.ans); };
      box.append(bt); });
  }
  window.scrollTo(0, 0);
}
function answer(ok, typed) {
  const q = curQ(); const b = st(); ctx.done = true; ctx.n++; b.n++;
  const m = b.miss[q.key] = b.miss[q.key] || { n: 0, st: 0 };
  if (ok) { ctx.ok++; b.ok++; if (m.n > 0) m.st = Math.min(2, (m.st || 0) + 1); }
  else { m.n++; m.st = 0; }
  if (ctx.mode === 'prac') { const p = b.prac[ctx.lv] = b.prac[ctx.lv] || { n: 0, ok: 0 }; p.n++; if (ok) p.ok++; }
  if (!m.n) delete b.miss[q.key];                     // 一度も間違えていない肝はノートに残さない
  A.save();
  const last = ctx.mode !== 'prac' && ctx.i + 1 >= ctx.qs.length;
  const dpT = typed == null ? 0 : Math.max(q.dp || 0, (String(typed).split('.')[1] || '').length);
  const yours = q.type === 'n' ? `<div class="bk-your">あなたの答え：<b>${esc(K.fx(typed, dpT))}</b> ${esc(q.unit || '')}　正解：<b>${K.fx(q.ans, q.dp)}</b> ${esc(q.unit || '')}${q.tol ? `（±${K.fx(q.tol, q.dp)}まで正解）` : ''}</div>` : '';
  $('bkFb').innerHTML = `<div class="say bk-say ${ok ? 'bk-ok' : 'bk-ng'}">${ok ? '⭕ 正解' : '❌ 残念'}</div><div class="card">${yours}<div class="bk-work"><b>解き方</b><br>${q.ex}</div>${kimo(q.key)}</div>
  <div class="row bk-nx"><button class="btn pri" id="bkNx">${last ? '結果を見る' : '次の問題'}</button>${ctx.mode === 'prac' ? '<button class="btn" id="bkStop">終わる</button>' : ''}</div>`;
  $('bkNx').onclick = () => { if (last) return result(); if (ctx.mode === 'prac') nextPrac(); else ctx.i++; ask(); };
  const sp = $('bkStop'); if (sp) sp.onclick = result;
  $('bkNx').scrollIntoView({ block: 'nearest' });
}
function result() {
  const b = st(); const c = ctx; let head, body, extra = '';
  if (c.mode === 'lv') {
    const pass = c.ok >= PASS; b.tries[c.lv] = (b.tries[c.lv] || 0) + 1;
    const rec = b.sc[c.lv] == null || c.ok > b.sc[c.lv]; if (rec) b.sc[c.lv] = c.ok;
    head = pass ? `Lv.${c.lv} 合格！` : `Lv.${c.lv} もう一歩`; body = `${c.ok} / ${NQ}問 正解（${PASS}問で合格）`;
    if (pass) { const t = SH.today(); const p = b.pass[c.lv] = b.pass[c.lv] || { n: 0, d: '', f: t }; const first = !p.n; p.n++; p.d = t; if (!p.f) p.f = t;
      extra = first && c.lv < MAXLV ? `Lv.${c.lv + 1}「${LVN(c.lv + 1)}」が開きました。` : first ? '全レベル合格です。おつかれさまでした。' : `合格${p.n}回目。`; }
    else extra = `間違えた問題の「解き方」と「肝」を見直して、もう一度。次は別の数値で出題されます。${rec ? '（最高点を更新）' : ''}`;
  } else if (c.mode === 'prac') { head = `道場モード Lv.${c.lv}`; body = `${c.ok} / ${c.n}問 正解`; }
  else { head = c.title; body = `${c.ok} / ${c.qs.length}問 正解`; }
  A.save(); ctx = null; const w = weak().length;
  const nextOpen = c.mode === 'lv' && c.ok >= PASS && c.lv < MAXLV;
  V().innerHTML = back() + `<div class="card bk-res"><h2>${esc(head)}</h2><div class="big">${esc(body)}</div>${extra ? `<p>${esc(extra)}</p>` : ''}</div>
  <div class="row">${c.mode === 'lv' ? '<button class="btn pri" id="bkRe">もう一度（別の数値で）</button>' : c.mode === 'prac' ? '<button class="btn pri" id="bkRe">稽古を続ける</button>' : ''}
  ${nextOpen ? `<a class="btn ${c.mode === 'lv' ? '' : 'pri'}" href="${BASE}/lv/${c.lv + 1}">次のレベルへ</a>` : ''}<a class="btn" href="${BASE}">簿記道場へ</a>${w ? `<a class="btn" href="${BASE}/note">復習ノート</a>` : ''}</div>`;
  const re = $('bkRe'); if (re) re.onclick = () => c.mode === 'lv' ? startLevel(c.lv) : startPrac(c.lv);
  if (location.hash !== `${BASE}/done`) history.replaceState(null, '', `${BASE}/done`);
}

/* ---------- 復習ノート・用語集 ---------- */
const weak = () => { const b = st(); return Object.keys(b.miss).filter(x => K.KEYS[x] && b.miss[x].n > 0 && (b.miss[x].st || 0) < 2); };
function notebook() {
  const b = st(); const keys = Object.keys(b.miss).filter(x => K.KEYS[x] && b.miss[x].n > 0).sort((x, y) => (b.miss[x].st || 0) - (b.miss[y].st || 0) || b.miss[y].n - b.miss[x].n);
  V().innerHTML = back() + `<h2>📒 復習ノート</h2><p class="small">間違えた問題の肝です。同じ肝の問題に2回続けて正解すると「克服」になります。</p>
  ${keys.length ? keys.map(x => { const m = b.miss[x]; const done = (m.st || 0) >= 2; return `<div class="card ${done ? 'bk-ov' : ''}"><div class="small bk-mk ${done ? 'bk-ok' : 'bk-ng'}">${done ? '克服 ✔' : `間違い ${m.n}回`}</div>${kimo(x)}${done ? '' : `<button class="btn" data-key="${esc(x)}">この肝を練習</button>`}</div>`; }).join('') : '<div class="card muted">まだ記録はありません。</div>'}
  ${weak().length > 1 ? '<button class="btn pri block" id="bkWk">苦手な肝をまとめて練習</button>' : ''}`;
  V().querySelectorAll('[data-key]').forEach(bt => bt.onclick = () => startKeys([bt.dataset.key], '肝の練習'));
  const wk = $('bkWk'); if (wk) wk.onclick = () => startKeys(weak(), '苦手の復習');
}
function glossary() {
  V().innerHTML = back() + `<h2>📖 用語集</h2><p class="small">この道場で使うことばを、やさしく言いかえました。</p>
  <input type="search" id="bkQ" class="bk-q" placeholder="ことばで絞り込む（例：償却）" aria-label="用語の絞り込み">
  <dl class="bk-gl" id="bkGl">${K.GLOSS.map(([t, d]) => `<div class="bk-gi"><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
  const qi = $('bkQ'); qi.oninput = () => { const s = qi.value.trim(); V().querySelectorAll('.bk-gi').forEach(el => { el.hidden = !!s && !el.textContent.includes(s); }); };
}

/* ---------- 学習記録・集計コード用 ---------- */
function summary() {
  const b = A && A.S().boki; if (!b) return null;
  return { p: Object.keys(b.pass || {}).filter(l => b.pass[l].n >= 1).map(Number), sc: b.sc || {}, n: b.n || 0, ok: b.ok || 0, w: Object.entries(b.miss || {}).filter(([, m]) => m.n > 0).map(([x, m]) => [x, m.n]) };
}
/* 学習記録（#farm/rec）に差し込むカード。記録がなければ空文字 */
function recHtml() {
  const b = A && A.S().boki; if (!b || !(b.n > 0)) return '';
  const np = Object.keys(b.pass || {}).filter(l => b.pass[l].n >= 1).length;
  return `<h3>農業簿記道場</h3><div class="card small"><div>合格 <b>${np}</b>/${MAXLV}レベル・解いた問題 ${b.n}・正解 ${b.ok}</div>
  <div class="bk-rec">${Array.from({ length: MAXLV }, (_, i) => { const l = i + 1, s = (b.sc || {})[l], p = (b.pass || {})[l]; return `<span class="${p && p.n ? 'bk-ok' : ''}">Lv.${l} ${s != null ? s : '－'}</span>`; }).join('')}</div>
  <a class="btn" href="${BASE}" style="margin-top:6px">📒 簿記道場へ</a></div>`;
}
return { init, view, summary, recHtml, cur: () => (ctx ? curQ() : null), _ctx: () => ctx };
})();
