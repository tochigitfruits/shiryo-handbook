/* 交付金マスター道場（「学ぶ」と「交付金」から入る学習コーナー）。問題は koufukin_q.js（window.KOFU）。
   画面の作りは農業簿記道場（boki.js）と同じで、見た目も boki.css の bk- を使う。どのレベルからでも始められる。
   記録は S.kofu に入れる：
     { v:1, sc:{ lv:最高点 }, pass:{ lv:合格回数 }, tries:{ lv:挑戦回数 }, g:{ 問題id:1=覚えた 0=まちがえた }, miss:{ 肝:{ n, st } }, n, ok, lpDay, lpN, sesDay, sesN }
   アプリのクイズと同じ問題（base）は、クイズの復習の記録（S.quiz）にも反映する。 */
'use strict';
window.KOFU_UI = (() => {
const esc = SH.esc; const K = window.KOFU;
const V = () => document.getElementById('view');
const $ = id => document.getElementById(id);
const BASE = '#learn/s', MAXLV = 10, NQ = 10, PASS = 8, DAILY_LP = 15;
let A, ctx = null; const lastSet = {};
function init(app) { A = app; K.fromPool(A.D.quiz.items); }
function st() {
  const s = A.S(); if (!s.kofu || typeof s.kofu !== 'object') s.kofu = {};
  const b = s.kofu; b.v = 1; ['sc', 'pass', 'tries', 'g', 'miss'].forEach(k => { if (!b[k] || typeof b[k] !== 'object') b[k] = {}; });
  ['n', 'ok', 'lpN', 'sesN'].forEach(k => { b[k] = b[k] || 0; }); return b;
}
const gens = l => (l === MAXLV ? K.GEN : K.GEN.filter(g => g.lv === l));
const got = (b, l) => gens(l).filter(g => b.g[g.id] === 1).length;
const back = (href = BASE, label = '交付金マスター道場へ') => `<a class="back" href="${href}">← ${label}</a>`;
const fyBadge = fy => (fy ? `<span class="badge ${fy === 'R9予算案' ? 'b-prop' : 'b-fy'}">${esc(fy)}</span>` : '');
const RANK = [[0, 'これから'], [10, '入門'], [30, '見習い'], [50, '相談に乗れる'], [70, '頼られる'], [90, '交付金マスター']];
const rankOf = p => RANK.filter(r => p >= r[0]).pop()[1];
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
function home() {
  const b = st(); const all = K.GEN.length, g = got(b, MAXLV), p = Math.round(g / all * 100), w = weak().length;
  V().innerHTML = `${back('#learn', '学ぶへ')}<h2>💴 交付金マスター道場</h2>
  <div class="card"><p>「どの制度か」「対象になるか」「いくらになるか」を、農家の相談に答えられるところまで練習します。ほとんどが4択で、場面や面積は毎回変わります。</p>
  <div class="bk-stat"><span>覚えた <b>${g}</b>/${all}問</span><span>段位 <b>${esc(rankOf(p))}</b></span><span>正解 <b>${b.ok}</b>/${b.n}</span></div>
  <div class="bar"><i style="width:${p}%"></i></div>
  <button class="btn pri block" id="kfMix" style="margin-top:10px">🎯 お任せ10問（まだ覚えていない問題から）</button></div>
  <div class="grid2"><a class="btn" href="${BASE}/note">📒 復習ノート${w ? `（${w}）` : ''}</a><a class="btn" href="${BASE}/sum">📖 要点と単価のまとめ</a></div>
  <h3>レベル</h3><p class="small muted">どこからでも始められます。${NQ}問中${PASS}問正解で合格です。</p>
  <div class="bk-lvs">${Array.from({ length: MAXLV }, (_, i) => tile(b, i + 1)).join('')}</div>
  <p class="muted small bk-foot">令和8年度の公表資料と、令和9年度の予算案（農林水産省 2026-12-25公表）などをもとにした問題です。「確認中」の問題は、まだ担当者の確認が済んでいません。予算案は国会の成立前で、内容が変わる可能性があります。</p>`;
  $('kfMix').onclick = startMix;
  V().querySelectorAll('[data-lv]').forEach(el => el.onclick = () => { location.hash = `${BASE}/lv/${el.dataset.lv}`; });
}
function tile(b, l) {
  const L = K.LV[l], sc = b.sc[l], ps = b.pass[l]; const n = gens(l).length;
  const s = ps ? `○ 合格・最高 ${sc}/${NQ}` : sc != null ? `最高 ${sc}/${NQ}（あと${PASS - sc}問で合格）` : '未挑戦';
  return `<button class="bk-lv ${ps ? 'bk-done' : ''}" data-lv="${l}"><span class="bk-no">${l}</span><span class="bk-lvt"><b>${esc(L.n)} ${fyBadge(L.fy)}</b><small>${esc(L.d)}</small><em>${s}${l < MAXLV ? `・覚えた ${got(b, l)}/${n}` : ''}</em></span></button>`;
}
const kimo = key => { const x = K.KEYS[key]; return x ? `<div class="bk-kimo"><b>要点：${esc(x.t)}</b><div class="small">${esc(x.b)}</div></div>` : ''; };
function levelPage(l) {
  if (!(l >= 1 && l <= MAXLV)) return home();
  const b = st(), L = K.LV[l]; const keys = Object.keys(K.KEYS).filter(k => K.KEYS[k].lv === l);
  V().innerHTML = `${back()}<h2>Lv.${l}　${esc(L.n)} ${fyBadge(L.fy)}</h2>
  <div class="card"><div class="bk-stat"><span>最高 <b>${b.sc[l] != null ? b.sc[l] : '－'}</b>/${NQ}</span><span>合格 <b>${b.pass[l] || 0}</b>回</span><span>覚えた <b>${got(b, l)}</b>/${gens(l).length}問</span></div>
  <button class="btn pri block" id="kfTest">📝 ${NQ}問テスト（${PASS}問正解で合格）</button>
  ${l < MAXLV ? '<button class="btn block" id="kfPrac" style="margin-top:8px">🔁 一問一答（好きなだけ練習）</button>' : ''}</div>
  ${l === 9 ? '<div class="notice small">予算案：農林水産省の2026-12-25公表の資料と、12-22・23時点の細かい要件の案によるものです。国会の成立前で、今後変わる可能性があります。</div>' : ''}
  ${keys.length ? `<h3>先に要点を見る</h3>${keys.map(k => `<div class="card">${kimo(k)}</div>`).join('')}` : ''}`;
  $('kfTest').onclick = () => startLevel(l);
  const p = $('kfPrac'); if (p) p.onclick = () => { ctx = { mode: 'prac', lv: l, ok: 0, n: 0, wr: [] }; nextPrac(); go(); };
}

/* ---------- 出題 ---------- */
const mk = g => Object.assign({ id: g.id, key: g.key, lv: g.lv }, g.fn());
/* まだ覚えていない問題を先に。同じ肝と、ほとんど同じ問いが続かないように選ぶ */
function pick(pool, n, avoid) {
  const b = st(); avoid = avoid || new Set(); const out = [], per = {}; const cs = {};
  const cap = Math.max(3, Math.ceil(n / new Set(pool.map(g => g.key)).size) + 1);
  const w = g => (b.g[g.id] === 1 ? 4 : b.g[g.id] === 0 ? 0 : 1) + (avoid.has(g) ? 2 : 0) + Math.random() * 3;
  const list = pool.map(g => [w(g), g]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const kind = g => (/^(sen|mizu|ken|kenm|clu)[on]\d+$/.test(g.id) ? g.id.replace(/\d+$/, '') : /^r9(corn|wcs|per|hata1)/.test(g.id) ? 'r9band' : '');
  for (const pass of [0, 1]) for (const g of list) { if (out.length >= n) break; if (out.includes(g)) continue;
    const k = kind(g); if (!pass && ((per[g.key] || 0) >= cap || (k && (cs[k] || 0) >= 2))) continue;
    out.push(g); per[g.key] = (per[g.key] || 0) + 1; if (k) cs[k] = (cs[k] || 0) + 1; }
  return K.sh(out);
}
/* 文面が同じ問題を1回の中で2度出さない */
function build(gs) { const seen = new Set(); return gs.map(g => { let q; for (let i = 0; i < 12; i++) { q = mk(g); if (!seen.has(q.q + (q.opts || []).slice().sort())) break; } seen.add(q.q + (q.opts || []).slice().sort()); return q; }); }
function go() { if (location.hash !== `${BASE}/run`) location.hash = `${BASE}/run`; else ask(); }
function startLevel(l) { const gs = l === MAXLV ? K.finalSet(lastSet[l] || new Set()) : pick(gens(l), NQ, lastSet[l]); lastSet[l] = new Set(gs); ctx = { mode: 'lv', lv: l, i: 0, ok: 0, n: 0, wr: [], qs: build(gs) }; go(); }
function startMix() { const gs = pick(K.GEN, NQ, lastSet.mix); lastSet.mix = new Set(gs); ctx = { mode: 'mix', title: 'お任せ10問', i: 0, ok: 0, n: 0, wr: [], qs: build(gs) }; go(); }
function startKeys(keys, title) { const pool = K.GEN.filter(g => keys.includes(g.key)); if (!pool.length) return home(); ctx = { mode: 'key', title, i: 0, ok: 0, n: 0, wr: [], qs: build(pick(pool, Math.min(NQ, Math.max(4, keys.length * 2), pool.length))) }; go(); }
function nextPrac() { const pool = gens(ctx.lv).filter(g => g !== ctx.last); const g = pick(pool, 1)[0]; ctx.last = g; ctx.cur = mk(g); }
const curQ = () => (ctx.mode === 'prac' ? ctx.cur : ctx.qs[ctx.i]);

function ask() {
  const q = curQ(); const L = ctx.lv ? K.LV[ctx.lv].n : '';
  const head = ctx.mode === 'prac' ? `一問一答　${L}　${ctx.ok}/${ctx.n}問正解` : `${ctx.mode === 'lv' ? `Lv.${ctx.lv}　${L}` : ctx.title}　${ctx.i + 1} / ${ctx.qs.length}`;
  const draft = !(q.base && !q.base.ext);
  V().innerHTML = `<div class="row bk-top"><a class="back" href="${ctx.lv ? `${BASE}/lv/${ctx.lv}` : BASE}">← やめる</a>${ctx.mode === 'prac' && ctx.n ? '<button class="btn" id="kfEnd">結果を見て終わる</button>' : ''}</div>
  <div class="progress">${esc(head)}　${fyBadge(q.fy)}${draft ? ' <span class="badge b-draft">確認中</span>' : ''}</div>
  ${ctx.mode === 'prac' ? '' : `<div class="bk-bar"><i style="width:${ctx.i / ctx.qs.length * 100}%"></i></div>`}
  <div class="card bk-qc"><p class="q" style="white-space:pre-line">${esc(q.q)}</p></div>
  ${q.type === 'n' ? `<div class="bk-num"><input id="kfIn" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="例：1200000 または 120万" aria-label="答えの金額"><span class="bk-unit">円</span></div>
    <button class="btn pri block" id="kfGo">答える</button><div class="small bk-err" id="kfErr" role="status"></div>`
    : `<div class="bk-opts" id="kfOpts">${q.opts.map((o, i) => `<button class="btn opt mk" data-k="${i}">${esc(o)}</button>`).join('')}</div>`}
  <div id="kfFb"></div>`;
  ctx.done = false;
  const end = $('kfEnd'); if (end) end.onclick = result;
  if (q.type === 'n') {
    const inp = $('kfIn');
    const submit = () => { if (ctx.done) return; const v = K.parseNum(inp.value); if (v == null) { $('kfErr').textContent = '金額として読めませんでした（例：1,200,000 や 120万）。'; return; }
      inp.disabled = true; $('kfGo').remove(); answer(v === q.ans, K.yen(v)); };
    $('kfGo').onclick = submit; inp.onkeydown = e => { if (e.key === 'Enter') submit(); };
  } else V().querySelectorAll('#kfOpts [data-k]').forEach(bt => bt.onclick = () => { if (ctx.done) return; const i = +bt.dataset.k;
    V().querySelectorAll('#kfOpts .opt').forEach((x, j) => { if (j === q.ans) x.classList.add('ok'); else if (j === i) x.classList.add('ng'); x.disabled = true; }); answer(i === q.ans, q.opts[i]); });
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
  const right = q.type === 'n' ? K.yen(q.ans) : q.opts[q.ans];
  const last = ctx.mode !== 'prac' && ctx.i + 1 >= ctx.qs.length;
  const go2 = K.KEYS[q.key];
  $('kfFb').innerHTML = `${SH.verdict(ok, ok ? lp : `正解は「${right}」`)}
  <div class="card">${q.ex.length > 1 ? `<ul class="bk-work" style="padding-left:1.6em">${q.ex.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="bk-work">${esc(q.ex[0])}</p>`}${kimo(q.key)}
  ${q.src ? `<p class="small muted">出典：${q.url ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.src)}</a>` : esc(q.src)}${q.chk ? `（${esc(q.chk)} 確認）` : ''}</p>` : ''}
  <p class="small muted" style="margin:6px 0 0">根拠と出典：<a href="${q.card ? `#ask/c/${q.card}` : go2.go}">${q.card ? 'Q&Aのカード' : '制度のページ'}</a>${q.card && /^#sub\/p/.test(go2.go) ? `・<a href="${go2.go}">制度のページ</a>` : ''}</p></div>
  <div class="row bk-nx"><button class="btn pri" id="kfNx">${last ? '結果を見る' : '次の問題'}</button>${ctx.mode === 'prac' ? '<button class="btn" id="kfStop">終わる</button>' : ''}</div>`;
  $('kfNx').onclick = () => { if (last) return result(); if (ctx.mode === 'prac') nextPrac(); else ctx.i++; ask(); };
  const sp = $('kfStop'); if (sp) sp.onclick = result;
  V().querySelector('.vd').scrollIntoView({ block: 'center' });
}
function result() {
  const b = st(), c = ctx; let head, extra = '';
  if (c.mode === 'lv') {
    const pass = c.ok >= PASS; b.tries[c.lv] = (b.tries[c.lv] || 0) + 1; if (b.sc[c.lv] == null || c.ok > b.sc[c.lv]) b.sc[c.lv] = c.ok; if (pass) b.pass[c.lv] = (b.pass[c.lv] || 0) + 1;
    head = `Lv.${c.lv} ${pass ? '合格！' : 'もう一歩'}`; extra = pass ? (c.lv === MAXLV ? '総仕上げに合格です。農家の相談にも落ち着いて答えられます。' : '') : `あと${PASS - c.ok}問で合格です。間違えた問題は、次のテストで先に出ます。`;
  } else head = c.mode === 'prac' ? '一問一答' : c.title;
  const s = A.S(); s.sessions.push({ date: SH.today(), n: c.n, ok: c.ok, cats: {}, k: 1 });
  const t = SH.today(); if (b.sesDay !== t) { b.sesDay = t; b.sesN = 0; }
  const bonus = c.n >= 5 && b.sesN < 3; if (c.n >= 5) b.sesN++;
  const msgs = window.FARM ? FARM.onSession(c.n, c.ok, bonus) : [];
  A.save(); ctx = null;
  V().innerHTML = back() + `<div class="card bk-res"><h2>${esc(head)}</h2><div class="big">${c.ok} / ${c.n}問 正解</div>${extra ? `<p>${esc(extra)}</p>` : ''}</div>
  ${msgs.map(m => `<div class="say" style="margin-top:8px">${esc(m)}</div>`).join('')}
  ${c.wr.length ? `<h3>間違えた問題</h3>${c.wr.map(({ q, mine }) => `<div class="card"><p class="q" style="white-space:pre-line">${esc(q.q)}</p><p style="margin:4px 0"><b style="color:var(--red)">✕</b> ${esc(mine)}</p><p style="margin:4px 0"><b style="color:var(--green)">○</b> <b>${esc(q.type === 'n' ? K.yen(q.ans) : q.opts[q.ans])}</b></p></div>`).join('')}` : ''}
  <div class="row">${c.mode === 'lv' || c.mode === 'mix' ? '<button class="btn pri" id="kfRe">もう一度（別の問題で）</button>' : ''}${c.mode === 'lv' && c.lv < MAXLV ? `<a class="btn" href="${BASE}/lv/${c.lv + 1}">次のレベルへ</a>` : ''}<a class="btn" href="${BASE}">道場へ</a>${weak().length ? `<a class="btn" href="${BASE}/note">復習ノート</a>` : ''}</div>`;
  const re = $('kfRe'); if (re) re.onclick = () => (c.mode === 'lv' ? startLevel(c.lv) : startMix());
  if (location.hash !== `${BASE}/done`) history.replaceState(null, '', `${BASE}/done`);
  window.scrollTo(0, 0);
}

/* ---------- 復習ノート・まとめ ---------- */
function notebook() {
  const b = st(); const keys = Object.keys(b.miss).filter(x => K.KEYS[x] && b.miss[x].n > 0).sort((x, y) => (b.miss[x].st || 0) - (b.miss[y].st || 0) || b.miss[y].n - b.miss[x].n);
  V().innerHTML = back() + `<h2>📒 復習ノート</h2><p class="small">間違えた問題の要点です。同じ要点の問題に2回続けて正解すると「克服」になります。</p>
  ${weak().length > 1 ? '<button class="btn pri block" id="kfWk">苦手をまとめて練習</button>' : ''}
  ${keys.length ? keys.map(x => { const m = b.miss[x], done = (m.st || 0) >= 2; return `<div class="card"><div class="small" style="text-align:right;font-weight:700;color:${done ? 'var(--green)' : 'var(--red)'}">${done ? '○ 克服' : `✕ 間違い ${m.n}回`}</div>${kimo(x)}${done ? '' : `<button class="btn" data-key="${esc(x)}" style="margin-top:6px">この要点を練習</button>`}</div>`; }).join('') : '<div class="card muted">まだ記録はありません。</div>'}`;
  V().querySelectorAll('[data-key]').forEach(bt => bt.onclick = () => startKeys([bt.dataset.key], '要点の練習'));
  const wk = $('kfWk'); if (wk) wk.onclick = () => startKeys(weak(), '苦手の復習');
}
function summaryPage() {
  const y = n => n.toLocaleString('ja-JP');
  const rows = [['WCS用稲', '80,000', 'kojo-shiryo', 1], ['青刈りとうもろこし・単年生牧草・ソルゴー', '35,000', 'kojo-shiryo', 0], ['多年生（永年生）牧草', '播種年 35,000<br>収穫のみ 10,000', 'kojo-shiryo', 2], ['畑の飼料作物', '－', 'hata-shiryo', 0]];
  const T = (p, i) => { const pr = A.D.sub.programs.find(x => x.id === p); return pr && pr.tiers && pr.tiers[i] ? pr.tiers[i].amounts : null; };
  V().innerHTML = back() + `<h2>📖 要点と単価のまとめ</h2>
  <div class="card tw"><b>国の単価（円/10a）</b><table class="small"><tr><th>作物</th><th class="num">令和8年度</th><th class="num">令和9年度（予算案）<br>標準の収量</th></tr>
  ${rows.map(([n, a, p, i]) => { const t = T(p, i); return `<tr><td>${n}</td><td class="num">${a}</td><td class="num">${t ? `<b>${y(t[1])}</b><div class="muted small">${y(t[0])}〜${y(t[2])}</div>` : '－'}</td></tr>`; }).join('')}</table>
  <p class="muted small">令和8年度は交付対象水田の基幹作。令和9年度は農林水産省の予算案（2026-12-25公表）で、今後変わる可能性があります。</p></div>
  ${K.LV.map((L, l) => (l >= 1 && l < MAXLV ? `<h3>Lv.${l}　${esc(L.n)} ${fyBadge(L.fy)}</h3>${Object.keys(K.KEYS).filter(k => K.KEYS[k].lv === l).map(k => `<div class="card">${kimo(k)}<a class="small" href="${K.KEYS[k].go}">根拠を見る</a></div>`).join('')}` : '')).join('')}`;
}
/* 学習記録（#farm/rec）に差し込むカード。記録がなければ空文字 */
function recHtml() {
  const b = A && A.S().kofu; if (!b || !(b.n > 0)) return '';
  const s = st(); return `<h3>交付金マスター道場</h3><div class="card small"><div>覚えた <b>${got(s, MAXLV)}</b>/${K.GEN.length}問・合格 <b>${Object.keys(s.pass).length}</b>/${MAXLV}レベル・正解 ${s.ok}/${s.n}</div><a class="btn" href="${BASE}" style="margin-top:6px">💴 道場へ</a></div>`;
}
return { init, view, recHtml, cur: () => (ctx ? curQ() : null) };
})();
