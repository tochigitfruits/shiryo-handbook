/* 人工授精師道場（「学ぶ」から入る学習コーナー）。問題は jusei_q.js（window.JUSEI）。
   画面の作りは交付金マスター道場（koufukin.js）と同じで、見た目も boki.css の bk- を使う。
   人工授精の課程（Lv.1〜7と修業試験 Lv.8）と、受精卵移植の課程（Lv.9〜12と修業試験 Lv.13）の2段。
   修業試験を2つとも合格すると、農場で受精卵移植が使える（farm.js の etOK。大人版だけ）。Lv.13 は Lv.8 に合格してから受けられる。
   記録は S.jusei に入れる：
     { v:1, sc:{ lv:最高点 }, pass:{ lv:合格回数 }, tries:{ lv:挑戦回数 }, g:{ 問題id:1=覚えた 0=まちがえた }, miss:{ 要点:{ n, st } }, n, ok, lpDay, lpN, sesDay, sesN, et:解禁した日 }
   アプリのクイズと同じ問題（base）は、クイズの復習の記録（S.quiz）にも反映する。 */
'use strict';
window.JUSEI_UI = (() => {
const esc = SH.esc; const K = window.JUSEI;
const V = () => document.getElementById('view');
const $ = id => document.getElementById(id);
const BASE = '#learn/a', AI = 8, ET = 13, NQ = 10, PASS = 8, ENQ = 20, EPASS = 16, DAILY_LP = 15;
const isEx = l => !!(K.LV[l] && K.LV[l].exam), nOf = l => (isEx(l) ? ENQ : NQ), pOf = l => (isEx(l) ? EPASS : PASS);
let A, ctx = null; const lastSet = {};
function init(app) { A = app; K.fromPool(A.D.quiz.items); }
function st() {
  const s = A.S(); if (!s.jusei || typeof s.jusei !== 'object') s.jusei = {};
  const b = s.jusei; b.v = 1; ['sc', 'pass', 'tries', 'g', 'miss'].forEach(k => { if (!b[k] || typeof b[k] !== 'object') b[k] = {}; });
  ['n', 'ok', 'lpN', 'sesN'].forEach(k => { b[k] = b[k] || 0; }); return b;
}
const gens = l => (!l ? K.GEN : K.GEN.filter(g => (isEx(l) ? K.EXAM[l].some(x => x[0] === g.lv) : g.lv === l)));
const got = (b, l) => gens(l).filter(g => b.g[g.id] === 1).length;
const back = (href = BASE, label = '人工授精師道場へ') => `<a class="back" href="${href}">← ${label}</a>`;
const RANK = [[0, 'これから'], [10, '受講生'], [30, '実習生'], [50, '見習い'], [70, '頼られる授精師'], [90, '繁殖の名人']];
const rankOf = p => RANK.filter(r => p >= r[0]).pop()[1];
const passed = l => !!st().pass[l];
const licensed = () => !!A && passed(AI) && passed(ET);
const weak = () => { const b = st(); return Object.keys(b.miss).filter(x => K.KEYS[x] && b.miss[x].n > 0 && (b.miss[x].st || 0) < 2); };

function view(h) {
  const sub = h[2] || '';
  if (sub === 'run' && ctx) return ask();
  ctx = null;
  if (sub === 'lv') return levelPage(+h[3]);
  if (sub === 'note') return notebook();
  if (sub === 'sum') return summaryPage();
  home();
}

/* ---------- ホーム ---------- */
function etCard() {
  if (window.FARM_KIDS) return '';
  const a = passed(AI), e = passed(ET);
  return `<div class="card" id="jsEt"><b>🧫 農場の受精卵移植：${licensed() ? '使えます' : 'まだ使えません'}</b>
  <div class="small">${licensed() ? '母牛と品種のちがう乳用種の受精卵を移植して、純粋な子牛を産ませられます。' : '2つの修業試験に合格すると使えます。'}</div>
  <div class="small">${a ? '○' : '・'} 人工授精の修業試験${a ? '：合格' : ''}　${e ? '○' : '・'} 受精卵移植の修業試験${e ? '：合格' : ''}</div>
  ${licensed() ? '<a class="btn" href="#farm/breed/herd" style="margin-top:6px">🧬 種雄牛と血統を見る</a>' : ''}</div>`;
}
function home() {
  const b = st(); const all = K.GEN.length, g = got(b, 0), p = Math.round(g / all * 100), w = weak().length;
  const lvs = c => `<div class="bk-lvs">${K.LV.map((L, l) => (L && L.c === c ? tile(b, l) : '')).join('')}</div>`;
  V().innerHTML = `${back('#learn', '学ぶへ')}<h2>🎓 人工授精師道場</h2>
  <div class="card"><p>家畜人工授精師の講習会の科目にそって、牛の繁殖を学びます。ほとんどが4択で、日付や頭数、場面は毎回変わります。</p>
  <div class="bk-stat"><span>覚えた <b>${g}</b>/${all}問</span><span>段位 <b>${esc(rankOf(p))}</b></span><span>正解 <b>${b.ok}</b>/${b.n}</span></div>
  <div class="bar"><i style="width:${p}%"></i></div>
  <button class="btn pri block" id="jsMix" style="margin-top:10px">🎯 お任せ10問（まだ覚えていない問題から）</button></div>
  ${etCard()}
  <div class="grid2"><a class="btn" href="${BASE}/note">📒 復習ノート${w ? `（${w}）` : ''}</a><a class="btn" href="${BASE}/sum">📖 要点のまとめ</a></div>
  <h3>人工授精の課程</h3><p class="small muted">どこからでも始められます。${NQ}問中${PASS}問、修業試験は${ENQ}問中${EPASS}問の正解で合格です。</p>${lvs(1)}
  <h3>受精卵移植の課程</h3><p class="small muted">実際の免許でも、受精卵移植を行うには、受精卵移植まで含む講習会の修了がいります。</p>${lvs(2)}
  <p class="muted small bk-foot">このコーナーは学習用で、合格しても家畜人工授精師の免許にはなりません。法律と講習会の内容は2026-12-27時点の資料によります。「確認中」の問題は、まだ担当者の確認が済んでいません。薬や治療は獣医師の指示に従ってください。</p>`;
  $('jsMix').onclick = startMix;
  V().querySelectorAll('[data-lv]').forEach(el => el.onclick = () => { location.hash = `${BASE}/lv/${el.dataset.lv}`; });
}
function tile(b, l) {
  const L = K.LV[l], sc = b.sc[l], ps = b.pass[l], n = gens(l).length;
  const s = ps ? `○ 合格・最高 ${sc}/${nOf(l)}` : sc != null ? `最高 ${sc}/${nOf(l)}（あと${pOf(l) - sc}問で合格）` : l === ET && !passed(AI) ? '人工授精の修業試験に合格すると受けられます' : '未挑戦';
  return `<button class="bk-lv ${ps ? 'bk-done' : ''}" data-lv="${l}"><span class="bk-no">${L.exam ? '📝' : l}</span><span class="bk-lvt"><b>${esc(L.n)}</b><small>${esc(L.d)}</small><em>${s}${L.exam ? '' : `・覚えた ${got(b, l)}/${n}`}</em></span></button>`;
}
const kimo = key => { const x = K.KEYS[key]; return x ? `<div class="bk-kimo"><b>要点：${esc(x.t)}</b><div class="small">${esc(x.b)}</div></div>` : ''; };
const lvName = l => `${isEx(l) ? '📝' : `Lv.${l}`}　${K.LV[l].n}`;
function levelPage(l) {
  if (!K.LV[l]) return home();
  const b = st(), L = K.LV[l], ex = isEx(l), lock = l === ET && !passed(AI); const keys = Object.keys(K.KEYS).filter(k => K.KEYS[k].lv === l);
  V().innerHTML = `${back()}<h2>${esc(lvName(l))}</h2>
  <div class="card"><div class="bk-stat"><span>最高 <b>${b.sc[l] != null ? b.sc[l] : '－'}</b>/${nOf(l)}</span><span>合格 <b>${b.pass[l] || 0}</b>回</span>${ex ? `<span>挑戦 <b>${b.tries[l] || 0}</b>回</span>` : `<span>覚えた <b>${got(b, l)}</b>/${gens(l).length}問</span>`}</div>
  ${ex ? `<p class="small">${K.EXAM[l].map(([x, n]) => `${esc(K.LV[x].n)} ${n}問`).join('・')}</p>` : ''}
  ${lock ? `<div class="notice small" id="jsLock">先に「人工授精の修業試験」に合格すると受けられます。</div><a class="btn pri block" href="${BASE}/lv/${AI}" style="margin-top:8px">人工授精の修業試験へ</a>`
    : `<button class="btn pri block" id="jsTest">📝 ${ex ? '修業試験を受ける' : `${NQ}問テスト`}（${nOf(l)}問中${pOf(l)}問正解で合格）</button>`}
  ${ex ? '' : '<button class="btn block" id="jsPrac" style="margin-top:8px">🔁 一問一答（好きなだけ練習）</button>'}</div>
  ${keys.length ? `<h3>先に要点を見る</h3>${keys.map(k => `<div class="card">${kimo(k)}</div>`).join('')}` : ''}`;
  const t = $('jsTest'); if (t) t.onclick = () => startLevel(l);
  const p = $('jsPrac'); if (p) p.onclick = () => { ctx = { mode: 'prac', lv: l, ok: 0, n: 0, wr: [] }; nextPrac(); go(); };
}

/* ---------- 出題 ---------- */
const mk = g => Object.assign({ id: g.id, key: g.key, lv: g.lv }, g.fn());
/* まだ覚えていない問題を先に。同じ要点が続かないように選ぶ */
function pick(pool, n, avoid) {
  const b = st(); avoid = avoid || new Set(); const out = [], per = {};
  const cap = Math.max(3, Math.ceil(n / new Set(pool.map(g => g.key)).size) + 1);
  const w = g => (b.g[g.id] === 1 ? 4 : b.g[g.id] === 0 ? 0 : 1) + (avoid.has(g) ? 2 : 0) + Math.random() * 3;
  const list = pool.map(g => [w(g), g]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  for (const pass of [0, 1]) for (const g of list) { if (out.length >= n) break; if (out.includes(g)) continue;
    if (!pass && (per[g.key] || 0) >= cap) continue;
    out.push(g); per[g.key] = (per[g.key] || 0) + 1; }
  return K.sh(out);
}
/* 文面が同じ問題を1回の中で2度出さない */
function build(gs) { const seen = new Set(); return gs.map(g => { let q; for (let i = 0; i < 12; i++) { q = mk(g); if (!seen.has(q.q + (q.opts || []).slice().sort())) break; } seen.add(q.q + (q.opts || []).slice().sort()); return q; }); }
function go() { if (location.hash !== `${BASE}/run`) location.hash = `${BASE}/run`; else ask(); }
function startLevel(l) { if (l === ET && !passed(AI)) return levelPage(l); const gs = isEx(l) ? K.examSet(l, lastSet[l]) : pick(gens(l), NQ, lastSet[l]); lastSet[l] = new Set(gs); ctx = { mode: 'lv', lv: l, i: 0, ok: 0, n: 0, wr: [], qs: build(gs) }; go(); }
function startMix() { const gs = pick(K.GEN, NQ, lastSet.mix); lastSet.mix = new Set(gs); ctx = { mode: 'mix', title: 'お任せ10問', i: 0, ok: 0, n: 0, wr: [], qs: build(gs) }; go(); }
function startKeys(keys, title) { const pool = K.GEN.filter(g => keys.includes(g.key)); if (!pool.length) return home(); ctx = { mode: 'key', title, i: 0, ok: 0, n: 0, wr: [], qs: build(pick(pool, Math.min(NQ, Math.max(4, keys.length * 2), pool.length))) }; go(); }
function nextPrac() { const pool = gens(ctx.lv).filter(g => g !== ctx.last); const g = pick(pool, 1)[0]; ctx.last = g; ctx.cur = mk(g); }
const curQ = () => (ctx.mode === 'prac' ? ctx.cur : ctx.qs[ctx.i]);

function ask() {
  const q = curQ();
  const head = ctx.mode === 'prac' ? `一問一答　${K.LV[ctx.lv].n}　${ctx.ok}/${ctx.n}問正解` : `${ctx.mode === 'lv' ? lvName(ctx.lv) : ctx.title}　${ctx.i + 1} / ${ctx.qs.length}`;
  const draft = !(q.base && !q.base.ext);
  V().innerHTML = `<div class="row bk-top"><a class="back" href="${ctx.lv ? `${BASE}/lv/${ctx.lv}` : BASE}">← やめる</a>${ctx.mode === 'prac' && ctx.n ? '<button class="btn" id="jsEnd">結果を見て終わる</button>' : ''}</div>
  <div class="progress">${esc(head)}${draft ? ' <span class="badge b-draft">確認中</span>' : ''}</div>
  ${ctx.mode === 'prac' ? '' : `<div class="bk-bar"><i style="width:${ctx.i / ctx.qs.length * 100}%"></i></div>`}
  <div class="card bk-qc"><p class="q" style="white-space:pre-line">${esc(q.q)}</p></div>
  <div class="bk-opts" id="jsOpts">${q.opts.map((o, i) => `<button class="btn opt mk" data-k="${i}">${esc(o)}</button>`).join('')}</div>
  <div id="jsFb"></div>`;
  ctx.done = false;
  const end = $('jsEnd'); if (end) end.onclick = result;
  V().querySelectorAll('#jsOpts [data-k]').forEach(bt => bt.onclick = () => { if (ctx.done) return; const i = +bt.dataset.k;
    V().querySelectorAll('#jsOpts .opt').forEach((x, j) => { if (j === q.ans) x.classList.add('ok'); else if (j === i) x.classList.add('ng'); x.disabled = true; }); answer(i === q.ans, q.opts[i]); });
  window.scrollTo(0, 0);
}
function answer(ok, mine) {
  const q = curQ(), b = st(); ctx.done = true; ctx.n++; b.n++; b.g[q.id] = ok ? 1 : 0;
  const m = b.miss[q.key] = b.miss[q.key] || { n: 0, st: 0 }; let lp = '';
  if (ok) {
    ctx.ok++; b.ok++; if (m.n > 0) m.st = Math.min(2, (m.st || 0) + 1);
    const t = SH.today(); if (b.lpDay !== t) { b.lpDay = t; b.lpN = 0; }
    if (b.lpN < DAILY_LP && window.FARM) { b.lpN++; FARM.onAnswer(true, false); lp = '学習ポイント +1LP'; }
  } else { m.n++; m.st = 0; ctx.wr.push({ q, mine }); }
  if (!m.n) delete b.miss[q.key];
  if (q.base) A.record(q.base, ok, true);           // クイズの復習の時期にも反映（ポイントは上で数えた分だけ）
  A.save();
  const right = q.opts[q.ans];
  const last = ctx.mode !== 'prac' && ctx.i + 1 >= ctx.qs.length;
  $('jsFb').innerHTML = `${SH.verdict(ok, ok ? lp : `正解は「${right}」`)}
  <div class="card">${q.ex.length > 1 ? `<ul class="bk-work" style="padding-left:1.6em">${q.ex.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="bk-work">${esc(q.ex[0])}</p>`}${kimo(q.key)}
  ${q.src ? `<p class="small muted">出典：${q.url ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.src)}</a>` : esc(q.src)}${q.chk ? `（${esc(q.chk)} 確認）` : ''}</p>` : ''}
${q.card ? `<p class="small muted" style="margin:6px 0 0"><a href="#ask/c/${q.card}">Q&Aのカード</a></p>` : ''}</div>
  <div class="row bk-nx"><button class="btn pri" id="jsNx">${last ? '結果を見る' : '次の問題'}</button>${ctx.mode === 'prac' ? '<button class="btn" id="jsStop">終わる</button>' : ''}</div>`;
  $('jsNx').onclick = () => { if (last) return result(); if (ctx.mode === 'prac') nextPrac(); else ctx.i++; ask(); };
  const sp = $('jsStop'); if (sp) sp.onclick = result;
  V().querySelector('.vd').scrollIntoView({ block: 'center' });
}
function result() {
  const b = st(), c = ctx; let head, extra = '';
  let unlock = false;
  if (c.mode === 'lv') {
    const need = pOf(c.lv), pass = c.ok >= need, had = licensed(); b.tries[c.lv] = (b.tries[c.lv] || 0) + 1; if (b.sc[c.lv] == null || c.ok > b.sc[c.lv]) b.sc[c.lv] = c.ok; if (pass) b.pass[c.lv] = (b.pass[c.lv] || 0) + 1;
    unlock = !had && licensed(); if (unlock) { b.et = SH.today(); if (window.FARM && FARM.etOpen) FARM.etOpen(); }
    head = `${isEx(c.lv) ? K.LV[c.lv].n : `Lv.${c.lv}`} ${pass ? '合格！' : 'もう一歩'}`;
    extra = !pass ? `あと${need - c.ok}問で合格です。間違えた問題は、復習ノートで練習できます。` : c.lv === AI ? '人工授精の課程を修了しました。次は受精卵移植の課程です。' : c.lv === ET ? '受精卵移植の課程を修了しました。' : '';
  } else head = c.mode === 'prac' ? '一問一答' : c.title;
  const s = A.S(); s.sessions.push({ date: SH.today(), n: c.n, ok: c.ok, cats: {}, k: 1 });
  const t = SH.today(); if (b.sesDay !== t) { b.sesDay = t; b.sesN = 0; }
  const bonus = c.n >= 5 && b.sesN < 3; if (c.n >= 5) b.sesN++;
  const msgs = window.FARM ? FARM.onSession(c.n, c.ok, bonus) : [];
  A.save(); ctx = null;
  V().innerHTML = back() + `<div class="card bk-res"><h2>${esc(head)}</h2><div class="big">${c.ok} / ${c.n}問 正解</div>${extra ? `<p>${esc(extra)}</p>` : ''}${unlock && !window.FARM_KIDS ? '<p id="jsOpen"><b>🧫 農場で受精卵移植が使えるようになりました。</b></p>' : ''}</div>
  ${msgs.map(m => `<div class="say" style="margin-top:8px">${esc(m)}</div>`).join('')}
  ${c.wr.length ? `<h3>間違えた問題</h3>${c.wr.map(({ q, mine }) => `<div class="card"><p class="q" style="white-space:pre-line">${esc(q.q)}</p><p style="margin:4px 0"><b style="color:var(--red)">✕</b> ${esc(mine)}</p><p style="margin:4px 0"><b style="color:var(--green)">○</b> <b>${esc(q.opts[q.ans])}</b></p></div>`).join('')}` : ''}
  <div class="row">${c.mode === 'lv' || c.mode === 'mix' ? '<button class="btn pri" id="jsRe">もう一度（別の問題で）</button>' : ''}${c.mode === 'lv' && K.LV[c.lv + 1] ? `<a class="btn" href="${BASE}/lv/${c.lv + 1}">次へ：${esc(K.LV[c.lv + 1].n)}</a>` : ''}<a class="btn" href="${BASE}">道場へ</a>${weak().length ? `<a class="btn" href="${BASE}/note">復習ノート</a>` : ''}</div>`;
  const re = $('jsRe'); if (re) re.onclick = () => (c.mode === 'lv' ? startLevel(c.lv) : startMix());
  if (location.hash !== `${BASE}/done`) history.replaceState(null, '', `${BASE}/done`);
  window.scrollTo(0, 0);
}

/* ---------- 復習ノート・まとめ ---------- */
function notebook() {
  const b = st(); const keys = Object.keys(b.miss).filter(x => K.KEYS[x] && b.miss[x].n > 0).sort((x, y) => (b.miss[x].st || 0) - (b.miss[y].st || 0) || b.miss[y].n - b.miss[x].n);
  V().innerHTML = back() + `<h2>📒 復習ノート</h2><p class="small">間違えた問題の要点です。同じ要点の問題に2回続けて正解すると「克服」になります。</p>
  ${weak().length > 1 ? '<button class="btn pri block" id="jsWk">苦手をまとめて練習</button>' : ''}
  ${keys.length ? keys.map(x => { const m = b.miss[x], done = (m.st || 0) >= 2; return `<div class="card"><div class="small" style="text-align:right;font-weight:700;color:${done ? 'var(--green)' : 'var(--red)'}">${done ? '○ 克服' : `✕ 間違い ${m.n}回`}</div>${kimo(x)}${done ? '' : `<button class="btn" data-key="${esc(x)}" style="margin-top:6px">この要点を練習</button>`}</div>`; }).join('') : '<div class="card muted">まだ記録はありません。</div>'}`;
  V().querySelectorAll('[data-key]').forEach(bt => bt.onclick = () => startKeys([bt.dataset.key], '要点の練習'));
  const wk = $('jsWk'); if (wk) wk.onclick = () => startKeys(weak(), '苦手の復習');
}
function summaryPage() {
  V().innerHTML = back() + `<h2>📖 要点のまとめ</h2>
  ${K.LV.map((L, l) => (L && !L.exam ? `<h3>Lv.${l}　${esc(L.n)}</h3>${Object.keys(K.KEYS).filter(k => K.KEYS[k].lv === l).map(k => `<div class="card">${kimo(k)}</div>`).join('')}` : '')).join('')}
  <h3>出典</h3><div class="card small"><p class="muted">問題と要点のもとにした資料です（2026-12-27 確認）。</p><ul style="padding-left:1.4em;margin:0">${Object.values(K.SRC).map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul></div>`;
}
/* 学習記録（#farm/rec）に差し込むカード。記録がなければ空文字 */
function recHtml() {
  const b = A && A.S().jusei; if (!b || !(b.n > 0)) return '';
  const s = st(), n = K.LV.length - 1; return `<h3>人工授精師道場</h3><div class="card small"><div>覚えた <b>${got(s, 0)}</b>/${K.GEN.length}問・合格 <b>${Object.keys(s.pass).length}</b>/${n}レベル・正解 ${s.ok}/${s.n}</div><a class="btn" href="${BASE}" style="margin-top:6px">🎓 道場へ</a></div>`;
}
return { init, view, recHtml, licensed, cur: () => (ctx ? curQ() : null) };
})();
