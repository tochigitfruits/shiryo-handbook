/* ミニゲーム「機械あてクイズ」：飼料生産・畜産の機械を、名前→はたらき→作業の順番→見分け方→使い方の注意まで覚える。
   データは data/machines.json（注意の出典は data/sources.json）。絵は img/a/mc-*.png で、assets.json の ready=true のものだけ使う。
   絵がない機械では絵の問題を出さず、絵が4枚以上そろうと「名前→絵」の問題も出る（コードの変更は不要）。 */
'use strict';
window.MACHINE_GAME = (() => {
  const TITLE = '機械あてクイズ';
  const N = 10, PT = 10;
  const MODES = {
    name: { name: '名前をおぼえる', id: 'mch_name', types: [1, 2, 4], desc: '絵や説明から、機械の名前を当てる' },
    work: { name: 'はたらきと順番', id: 'mch_work', types: [3, 5, 6], desc: '何をする機械か・作業の順番・似た機械の見分け方' },
    care: { name: '使い方の注意', id: 'mch_care', types: [7], desc: '資料にもとづく、使うときの注意' },
    mix: { name: 'まとめて', id: 'mch_mix', types: [1, 2, 3, 4, 5, 6, 7], desc: '全部の問題をまぜて' }
  };
  const TLABEL = { 1: '絵→名前', 2: '名前→絵', 3: 'はたらき', 4: '名前あて', 5: '作業の順番', 6: '見分け', 7: '使い方の注意' };
  const LET = ['A', 'B', 'C', 'D'];
  const esc0 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let A = { esc: esc0 };
  let MD = null, loading = null, st = null, pendingMode = null;

  /* ---------- 出題（DOMを使わない部分。テストから直接呼べる） ---------- */
  function shuffle(a, rnd) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

  // data: machines.json、ready: 絵のある機械id の Set
  function core(data, ready, rnd) {
    rnd = rnd || Math.random;
    const M = data.items, by = {};
    M.forEach(m => { by[m.id] = m; });
    const rel = m => {                       // 見まちがえやすい機械（双方向）
      const s = new Set(m.confuse.map(c => c.id));
      M.forEach(x => { if (x.confuse.some(c => c.id === m.id)) s.add(x.id); });
      s.delete(m.id); return [...s].map(id => by[id]).filter(Boolean);
    };
    const hasPic = m => ready.has(m.id);
    // 誤答の候補：見まちがえやすい機械 → 同じ分類 → そのほか の順
    function others(m, ok) {
      const r = shuffle(rel(m), rnd), c = shuffle(M.filter(x => x.cat === m.cat && x.id !== m.id), rnd), o = shuffle(M.filter(x => x.cat !== m.cat && x.id !== m.id), rnd);
      const seen = new Set(), out = [];
      [...r, ...c, ...o].forEach(x => { if (!seen.has(x.id) && (!ok || ok(x))) { seen.add(x.id); out.push(x); } });
      return out;
    }
    function opts4(m, label, ok) {           // 正解1つ＋誤答3つ（表示の文字が重ならないもの）
      const right = label(m), used = new Set([right]), list = [{ label: right, ok: true, id: m.id }];
      for (const x of others(m, ok)) { const l = label(x); if (!l || used.has(l)) continue; used.add(l); list.push({ label: l, ok: false, id: x.id }); if (list.length === 4) break; }
      return list.length === 4 ? shuffle(list, rnd) : null;
    }
    const lookText = m => m.look.join('／');
    const seqs = data.seqs.filter(s => s.steps.length >= 3);
    const pairs = [];
    M.forEach(m => m.confuse.forEach(c => { if (by[c.id] && !pairs.some(p => (p[0].id === c.id && p[1].id === m.id))) pairs.push([m, by[c.id], c.diff]); }));
    const avail = {
      1: () => M.some(hasPic),
      2: () => M.filter(hasPic).length >= 4,
      3: () => true, 4: () => true,
      5: () => seqs.length > 0,
      6: () => pairs.length > 0,
      7: () => M.some(m => m.cautions.length)
    };
    const elig = {
      1: m => hasPic(m), 2: m => hasPic(m), 3: () => true, 4: () => true,
      7: m => m.cautions.length > 0
    };
    const G = {
      1(m) { const o = opts4(m, x => x.name); return o && { type: 1, mid: m.id, opts: o }; },
      2(m) { const o = opts4(m, x => x.img, hasPic); return o && { type: 2, mid: m.id, opts: o.map((x, i) => Object.assign(x, { letter: LET[i] })) }; },
      3(m) { const o = opts4(m, x => x.does); return o && { type: 3, mid: m.id, pic: hasPic(m), opts: o }; },
      4(m) {
        const how = rnd() < 0.5 ? 'does' : 'look';
        const o = opts4(m, x => x.name);
        return o && { type: 4, mid: m.id, how, clue: how === 'does' ? m.does : lookText(m), opts: o };
      },
      5() {
        const s = pick(seqs, rnd), n = Math.min(s.steps.length, 3 + Math.floor(rnd() * 3));
        const idx = shuffle(s.steps.map((_, i) => i), rnd).slice(0, n).sort((a, b) => a - b);
        const answer = idx.map(i => s.steps[i]);
        let items = shuffle(answer, rnd), k = 0;
        while (items.join() === answer.join() && k++ < 10) items = shuffle(answer, rnd);
        return { type: 5, seq: s.id, label: s.label, answer, items, words: idx.map(i => s.words[i]), mid: answer[0] };
      },
      6(m0) {
        const cand = m0 ? pairs.filter(p => p[0].id === m0.id || p[1].id === m0.id) : pairs;
        const [a, b, diff] = pick(cand.length ? cand : pairs, rnd);
        const n = Math.min(a.look.length, b.look.length);
        const k = rnd() < 0.4 || !n ? -1 : Math.floor(rnd() * n);
        const sa = k < 0 ? a.does : a.look[k], sb = k < 0 ? b.does : b.look[k];
        const ask = rnd() < 0.5 ? a : b;
        const opts = shuffle([{ label: sa, ok: ask === a, id: a.id }, { label: sb, ok: ask === b, id: b.id }], rnd);
        return { type: 6, mid: ask.id, a: a.id, b: b.id, aspect: k < 0 ? 'does' : 'look', diff, opts };
      },
      7(m) {
        const own = m.cautions;
        if (own.length >= 3 && rnd() < 0.4) {   // まちがった使い方を見つける（選択肢はすべてこの機械の話）
          const i = Math.floor(rnd() * own.length);
          const ts = shuffle(own.map(c => c.t), rnd).slice(0, 3);
          return { type: 7, mid: m.id, kind: 'wrong', cau: i, opts: shuffle([{ label: own[i].ng, ok: true }].concat(ts.map(t => ({ label: t, ok: false }))), rnd) };
        }
        const i = Math.floor(rnd() * own.length), used = new Set([own[i].t]), list = [{ label: own[i].t, ok: true }];
        const ngs = shuffle(own.map(c => c.ng), rnd).concat(...others(m).map(x => shuffle(x.cautions.map(c => c.ng), rnd)));
        for (const g of ngs) { if (used.has(g)) continue; used.add(g); list.push({ label: g, ok: false }); if (list.length === 4) break; }
        return { type: 7, mid: m.id, kind: 'right', cau: i, opts: shuffle(list, rnd) };
      }
    };
    function gen(type, m) {
      if (type === 5) return G[5]();
      if (type === 6) return G[6](m);
      const pool = M.filter(elig[type]);
      for (let k = 0; k < 20; k++) { const q = G[type](m && elig[type](m) ? m : pick(pool, rnd)); if (q) return q; m = null; }
      return null;
    }
    // 1回分：選んだ形式をまんべんなく混ぜ、同じ機械が続かないようにする
    function session(types, n) {
      const ok = types.filter(t => avail[t]());
      if (!ok.length) return [];
      let seqT = [];
      while (seqT.length < n) seqT = seqT.concat(shuffle(ok, rnd));
      seqT = seqT.slice(0, n);
      const usedM = new Set(), usedS = new Set(), out = [];
      for (const t of seqT) {
        let q = null;
        for (let k = 0; k < 12; k++) {
          const pool = t === 5 || t === 6 ? null : M.filter(m => elig[t](m) && !usedM.has(m.id));
          const c = gen(t, pool && pool.length ? pick(pool, rnd) : undefined);
          if (!c) continue;
          q = c;
          if (t === 5 ? !usedS.has(c.seq) : !usedM.has(c.mid)) break;
        }
        if (!q) continue;
        if (t === 5) usedS.add(q.seq); else usedM.add(q.mid);
        out.push(q);
      }
      return out;
    }
    return { by, rel, avail, gen, session, seqs, pairs };
  }

  /* ---------- 画面 ---------- */
  const $ = id => document.getElementById(id);
  const view = () => document.getElementById('view');
  const E = s => A.esc(s);
  const D = () => (A.data ? A.data() : {}) || {};
  function readySet() {
    const as = D().assets, s = new Set();
    if (MD && as && as.items) MD.items.forEach(m => { const it = as.items[m.img]; if (it && it.ready) s.add(m.id); });
    return s;
  }
  const imgSrc = m => `img/a/${m.img}.png`;
  const pic = (m, cls, noZoom) => `<img class="${cls}" src="${imgSrc(m)}" alt="${E(m.name)}の絵" loading="lazy" decoding="async"${noZoom ? '' : ' data-zoom="1"'}>`;
  let zkKeep = { q: '', sort: '', y: 0 };   // ずかんの一覧の検索語・並べ方・スクロール位置（カードから戻ったときに戻す）
  // 絵をタップすると大きく表示（回答にはならない）。もう一度タップで閉じる
  document.addEventListener('click', e => {
    const im = e.target.closest && e.target.closest('img[data-zoom]');
    if (!im || im.closest('summary')) return;
    e.preventDefault(); e.stopPropagation();
    const ov = document.createElement('div');
    ov.className = 'mch-zoom'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '拡大表示');
    ov.innerHTML = `<img src="${im.getAttribute('src')}" alt="${im.getAttribute('alt') || ''}"><p>タップで閉じる</p>`;
    ov.onclick = () => ov.remove();
    document.body.appendChild(ov);
  }, true);
  const wrap = h => `<div class="mch-game">${h}</div>`;
  const catOf = id => (MD.cats.find(c => c.id === id) || { label: '', icon: '' });
  function srcLink(c) {
    const s = (D().sources || []).find(x => x.id === c.src);
    if (!s) return '';
    const t = `${s.org}「${s.title}」`;
    return `<p class="small muted mch-src">出典：${s.url ? `<a href="${E(s.url)}" target="_blank" rel="noopener">${E(t)}</a>` : E(t)}${c.p ? `（${E(c.p)}）` : ''}${c.review ? ' <span class="badge b-draft">確認中</span>' : ''}</p>`;
  }
  const nameLine = m => `<b>${E(m.name)}</b>${m.kana ? `<span class="small muted">（${E(m.kana)}）</span>` : ''}${m.alt && m.alt.length ? `<span class="small muted"> 別名：${m.alt.map(E).join('・')}</span>` : ''}`;
  function explain(m, opt) {
    opt = opt || {};
    const R = readySet(), C = core(MD, R);
    const rel = m.confuse.map(c => ({ x: C.by[c.id], d: c.diff })).filter(o => o.x);
    return `<div class="mch-ex">
      ${R.has(m.id) ? pic(m, 'mch-exImg') : ''}
      <p class="mch-exName">${nameLine(m)} <span class="badge">${catOf(m.cat).icon} ${E(catOf(m.cat).label)}</span>${m.review ? ' <span class="badge b-draft">確認中</span>' : ''}</p>
      <p><b>はたらき</b>：${E(m.does)}</p>
      <p><b>作業の流れ</b>：${E(m.when)}</p>
      ${opt.diff ? `<p><b>見分け方</b>：${E(opt.diff)}</p>` : rel.length ? `<p><b>見分け方</b></p><ul class="small mch-ul">${rel.map(o => `<li><b>${E(o.x.name)}</b>：${E(o.d)}</li>`).join('')}</ul>` : ''}
      ${opt.cau ? `<p><b>使い方の注意</b>：${E(opt.cau.t)}</p>${srcLink(opt.cau)}` : ''}
    </div>`;
  }
  const score = () => st.qs.reduce((s, q) => s + (q.res === true ? PT : 0), 0);
  const head = () => `<div class="progress mch-prog">${MODES[st.mode].name}　${st.i + 1} / ${st.qs.length}　<span class="badge">${TLABEL[st.qs[st.i].type]}</span> 得点 ${score()}</div>
    <div class="bar"><i style="width:${(st.i + (st.qs[st.i].res !== undefined ? 1 : 0)) / st.qs.length * 100}%"></i></div>`;

  function intro() {
    const G = A.games ? A.games() : {}, R = readySet(), C = core(MD, R);
    const best = id => G[id] && G[id].best != null ? `自己ベスト ${G[id].best}点（${G[id].plays}回）` : '未挑戦';
    const nPic = R.size;
    view().innerHTML = wrap(`<h2>🚜 ${TITLE}</h2>
    <div class="card"><p style="margin-top:0">飼料づくりと畜産で使う<b>${MD.items.length}種類</b>の機械を、<b>名前</b>から<b>はたらき・作業の順番・見分け方</b>、<b>使い方の注意</b>まで覚えます。1回${N}問。</p>
    <div class="mch-modes">${Object.entries(MODES).map(([k, m]) => {
      const ok = m.types.some(t => C.avail[t]());
      return `<button type="button" class="btn ${k === 'mix' ? 'pri' : ''} mch-mode" data-mode="${k}" ${ok ? '' : 'disabled'}><b>${m.name}</b><span>${m.desc}</span><span class="mch-best">${best(m.id)}</span></button>`;
    }).join('')}</div>
    <p class="small muted">${nPic ? `絵のある機械 ${nPic}種類は、絵の問題も出ます${nPic < 4 ? '（「名前→絵」は4種類そろってから）' : ''}。` : '機械の絵は準備中です。いまは文章の問題だけが出ます（絵がそろうと、絵の問題が自動で加わります）。'}</p></div>
    <button type="button" class="btn block mch-zkBtn" id="mzk">📖 機械ずかん（${MD.items.length}種類を分類ごとに見る${(n => n ? `・牧場で持っている機械 ${n}種類` : '')(MD.items.filter(m => ownedSet().has(m.id)).length)}）</button>
    ${footer()}`);
    view().querySelectorAll('[data-mode]').forEach(b => b.onclick = () => start(b.dataset.mode));
    $('mzk').onclick = () => { zkKeep = { q: '', sort: '', y: 0 }; window.scrollTo(0, 0); location.hash = '#learn/g/machine/zukan'; };
  }
  const footer = () => `<details class="mch-foot small"><summary>出典・このゲームについて</summary><p>使い方の注意は、国・県・公的機関の資料の記述を要約したものです（各問題の解説に出典を表示）。商品名・会社名は使っていません。実際の作業では、機械の取扱説明書と最新の資料を確認してください。「確認中」の印は、専門員の確認が済んでいない内容です。</p></details>`;

  /* 牧場で持っている機械（農場の設備の mc。持っていない・牧場がないときは空） */
  function ownedSet() { try { return new Set(A.owned ? A.owned() : []); } catch (e) { return new Set(); } }
  function zukan() {
    const R = readySet(), C = core(MD, R), OWN = ownedSet();
    const catOf = m => MD.cats.find(c => c.id === m.cat) || { icon: '🚜' };
    const row = m => { const c = catOf(m); return `<a class="card tap mch-zrow" href="#learn/g/machine/zukan/${E(m.id)}" data-id="${m.id}">${R.has(m.id) ? pic(m, 'mch-thumb', true) : `<span class="mch-thumb mch-noimg" aria-hidden="true">${c.icon}</span>`}<span>${nameLine(m)}${OWN.has(m.id) ? ' <span class="badge b-ok mch-own">🏠 持っている</span>' : ''}${st.q || st.sort === 'kana' ? `<br><span class="small muted">${c.icon} ${E(c.label || '')}</span>` : ''}</span></a>`; };
    const card = row;
    const detail = m => { const c = catOf(m); return `<div class="card mch-zcard">
        <div class="mch-fig">${R.has(m.id) ? pic(m, 'mch-figImg') : `<div class="mch-figImg mch-noimg mch-ph">${c.icon}<br><span class="small">絵は準備中</span></div>`}</div>
        ${R.has(m.id) ? '<p class="small muted" style="text-align:center;margin:2px 0 6px">絵をタップすると大きく表示</p>' : ''}
        <h2 class="mch-zname">${nameLine(m)}</h2>
        <p><span class="badge">${c.icon} ${E(c.label || '')}</span>${OWN.has(m.id) ? ' <span class="badge b-ok mch-own">🏠 持っている</span>' : ''}</p>
        <p><b>はたらき</b>：${E(m.does)}</p>
        <p><b>作業の流れ</b>：${E(m.when)}</p>
        <p><b>見た目の目印</b></p><ul class="small mch-ul">${m.look.map(l => `<li>${E(l)}</li>`).join('')}</ul>
        ${m.confuse.length ? `<p><b>まちがえやすい機械</b></p><ul class="small mch-ul">${m.confuse.filter(x => C.by[x.id]).map(x => `<li><b>${E(C.by[x.id].name)}</b>：${E(x.diff)}</li>`).join('')}</ul>` : ''}
        <p><b>使い方の注意</b>${m.review ? ' <span class="badge b-draft">確認中</span>' : ''}</p>
        ${m.cautions.length ? m.cautions.map(cu => `<div class="mch-cau"><p>・${E(cu.t)}</p>${srcLink(cu)}</div>`).join('') : '<p class="small muted">出典のある注意をまだ入れていません（専門員の確認待ち）。</p>'}
      </div>`; };
    const hira = t => String(t || '').normalize('NFKC').replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)).toLowerCase();
    const YOMI = { forageharvester: 'じそうしきふぉれーじはーべすた', chopbaler: 'さいだんがたろーるべーら', feedpusher: 'えさよせろぼっと' };
    const yomi = m => hira(YOMI[m.id] || m.kana || m.name);
    const q = hira((st.q || '').trim()), kanaSort = st.sort === 'kana';
    const hitQ = m => !q || [m.name, m.kana, ...(m.alt || [])].some(n => hira(n).includes(q));
    const flat = MD.items.filter(hitQ).sort((x, y) => yomi(x).localeCompare(yomi(y), 'ja'));
    const listHtml = (q || kanaSort)
      ? (flat.length ? `<p class="small muted">${q ? `${flat.length}種類・` : ''}50音順</p>${flat.map(card).join('')}` : '<p class="empty">見つかりません。名前の一部や別名で探してください。</p>')
      : MD.cats.map(c => { const ms = MD.items.filter(m => m.cat === c.id); return ms.length ? `<h3 class="mch-cat">${c.icon} ${E(c.label)}（${ms.length}）</h3>${ms.map(card).join('')}` : ''; }).join('');
    const it = st.item && C.by[st.item];
    if (st.item) {
      view().innerHTML = wrap(`<button type="button" class="btn mch-back" id="mzb">← ずかんの一覧へ</button>
      ${it ? detail(it) : '<p class="empty">この機械は、ずかんにありません。</p>'}
      <button type="button" class="btn block" id="mzb2" style="margin-top:12px">← ずかんの一覧へ</button>${footer()}`);
      const toList = () => { location.hash = '#learn/g/machine/zukan'; };
      $('mzb').onclick = toList; $('mzb2').onclick = toList;
      window.scrollTo(0, 0);
      return;
    }
    view().innerHTML = wrap(`<button type="button" class="btn mch-back" id="mzb">← もどる</button>
    <h2>📖 機械ずかん</h2><p class="small muted">分類ごとに${MD.items.length}種類。タップするとカードで開きます。${OWN.size ? `<span class="badge b-ok">🏠 持っている</span>は、あなたの牧場にある機械（${MD.items.filter(m => OWN.has(m.id)).length}種類）。` : ''}</p>
    <input id="mzq" type="search" value="${E(st.q || '')}" placeholder="機械の名前・別名で探す（例：モアコン、ラッパ）" autocomplete="off" enterkeyhint="search" style="width:100%;font-size:16px;padding:10px;margin:6px 0">
    <div class="row" style="gap:6px;margin-bottom:6px"><button type="button" class="btn ${kanaSort ? '' : 'pri'}" data-zs="cat">分類順</button><button type="button" class="btn ${kanaSort ? 'pri' : ''}" data-zs="kana">50音順</button></div>
    <div id="mzlist">${listHtml}</div>
    <button type="button" class="btn block" id="mzb2" style="margin-top:12px">← もどる</button>${footer()}`);
    const back = () => { st = null; window.scrollTo(0, 0); if (location.hash.indexOf('/zukan') >= 0) { location.hash = '#learn'; return; } render(); };
    $('mzb').onclick = back; $('mzb2').onclick = back;
    view().querySelectorAll('.mch-zrow').forEach(r => r.addEventListener('click', () => { zkKeep = { q: st.q || '', sort: st.sort || '', y: window.scrollY }; }));
    if (zkKeep.back) { const y = zkKeep.y; zkKeep.back = false; requestAnimationFrame(() => window.scrollTo(0, y)); }
    const qi = $('mzq');
    qi.oninput = () => { st.q = qi.value; const pos = qi.selectionStart; zukan(); const n = $('mzq'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* 対応していない入力欄 */ } };
    view().querySelectorAll('[data-zs]').forEach(b => b.onclick = () => { st.sort = b.dataset.zs; zukan(); });
  }

  function start(mode) {
    const C = core(MD, readySet());
    const qs = C.session(MODES[mode].types, N);
    if (!qs.length) return intro();
    st = { mode, qs, i: 0 };
    window.scrollTo(0, 0); render();
  }

  function qBody(q, C, R) {
    const m = C.by[q.mid], done = q.res !== undefined;
    const optBtn = (o, k, inner) => `<button type="button" class="btn opt mch-opt ${done && o.ok ? 'ok' : ''} ${done && k === q.chosen && !o.ok ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${inner}</button>`;
    if (q.type === 1) return `<p class="q">この機械の名前は？</p><div class="mch-fig">${pic(m, 'mch-figImg')}</div>${q.opts.map((o, k) => optBtn(o, k, E(o.label))).join('')}`;
    if (q.type === 2) return `<p class="q">「${E(m.name)}」はどれ？</p><p class="small mch-hint">絵をタップすると大きく見られます</p><div class="mch-grid">${q.opts.map((o, k) => { const x = C.by[o.id]; return `<div class="mch-pic ${done && o.ok ? 'ok' : ''} ${done && k === q.chosen && !o.ok ? 'ng' : ''}">${pic(x, 'mch-picImg')}<button type="button" class="btn mch-choose" data-k="${k}" ${done ? 'disabled' : ''}>${o.letter}${done ? `：${E(x.name)}` : ' を選ぶ'}</button></div>`; }).join('')}</div>`;
    if (q.type === 3) return `<p class="q">「${E(m.name)}」は、何をする機械？</p>${q.pic ? `<div class="mch-fig">${pic(m, 'mch-figImg')}</div>` : ''}${q.opts.map((o, k) => optBtn(o, k, E(o.label))).join('')}`;
    if (q.type === 4) return `<p class="q">${q.how === 'does' ? 'こんなはたらきをする機械は？' : 'こんな見た目の機械は？'}</p><div class="mch-clue">${E(q.clue)}</div>${q.opts.map((o, k) => optBtn(o, k, E(o.label))).join('')}`;
    if (q.type === 6) {
      const a = C.by[q.a], b = C.by[q.b];
      return `<p class="q">見分け：<b>${E(a.name)}</b> と <b>${E(b.name)}</b></p><p>「${E(m.name)}」の${q.aspect === 'does' ? 'はたらき' : '見た目'}はどっち？</p>${q.opts.map((o, k) => optBtn(o, k, E(o.label))).join('')}`;
    }
    if (q.type === 7) return `<p class="q">${E(m.name)}：${q.kind === 'right' ? '正しい使い方はどれ？' : 'まちがった使い方はどれ？'}</p>${R.has(m.id) ? `<div class="mch-fig sm">${pic(m, 'mch-figImg')}</div>` : ''}${q.opts.map((o, k) => optBtn(o, k, E(o.label))).join('')}`;
    if (q.type === 5) {
      const sel = q.sel || [];
      const item = id => { const x = C.by[id], n = sel.indexOf(id); return `<button type="button" class="btn mch-ordItem ${n >= 0 ? 'on' : ''}" data-o="${id}" ${done ? 'disabled' : ''}>${R.has(id) ? pic(x, 'mch-ordImg') : ''}<span>${E(x.name)}</span>${n >= 0 ? `<b class="mch-num">${n + 1}</b>` : ''}</button>`; };
      return `<p class="q">「${E(q.label)}」の作業の順番に、タップして並べよう</p>
        <div class="mch-ord">${q.items.map(item).join('')}</div>
        <div class="mch-seqLine small">${sel.length ? sel.map((id, i) => `${i + 1}. ${E(C.by[id].name)}`).join(' → ') : 'まだ選んでいません（1番目からタップ）'}</div>
        ${done ? '' : `<div class="row mch-ordBtns"><button type="button" class="btn" id="mundo" ${sel.length ? '' : 'disabled'}>ひとつ戻す</button><button type="button" class="btn pri" id="mok" ${sel.length === q.items.length ? '' : 'disabled'}>これで決定</button></div>`}`;
    }
    return '';
  }
  function feedback(q, C) {
    const m = C.by[q.mid];
    let h = `<div class="say mch-res">${q.res ? '⭕ 正解' : '❌ ざんねん'}</div>`;
    if (q.type === 5) {
      h += `<p><b>正しい順番</b>：${q.answer.map((id, i) => `${E(C.by[id].name)}（${E(q.words[i])}）`).join(' → ')}</p>`;
      h += `<ul class="small mch-ul">${q.answer.map(id => `<li><b>${E(C.by[id].name)}</b>：${E(C.by[id].does)}</li>`).join('')}</ul>`;
      return h;
    }
    if (q.type === 6) {
      const a = C.by[q.a], b = C.by[q.b];
      h += `<p><b>${E(a.name)}</b>：${E(a.does)}</p><p><b>${E(b.name)}</b>：${E(b.does)}</p>`;
      return h + explain(m, { diff: q.diff });
    }
    if (q.type === 7) {
      const c = m.cautions[q.cau];
      if (q.kind === 'wrong') h += `<p>まちがいは「${E(c.ng)}」。</p>`;
      return h + explain(m, { cau: c });
    }
    if (!q.res && (q.type === 1 || q.type === 2 || q.type === 4)) {
      const o = q.opts[q.chosen], x = o && C.by[o.id];
      if (x && x.id !== m.id) h += `<p class="small">選んだのは <b>${E(x.name)}</b>：${E(x.does)}</p>`;
    }
    return h + explain(m);
  }
  function step() {
    const R = readySet(), C = core(MD, R), q = st.qs[st.i], done = q.res !== undefined;
    view().innerHTML = wrap(`${head()}<div class="card mch-q">${qBody(q, C, R)}${done ? feedback(q, C) : ''}</div>
      ${done ? `<button type="button" class="btn pri block" id="mnext">${st.i + 1 < st.qs.length ? '次へ' : '結果を見る'}</button>` : `<button type="button" class="btn block" id="mquit">やめる</button>`}`);
    view().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { if (q.res !== undefined) return; q.chosen = +b.dataset.k; q.res = !!q.opts[q.chosen].ok; step(); });
    if (q.type === 5 && !done) {
      q.sel = q.sel || [];
      view().querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const id = b.dataset.o, n = q.sel.indexOf(id); if (n >= 0) q.sel = q.sel.slice(0, n); else q.sel.push(id); step(); });
      $('mundo').onclick = () => { q.sel.pop(); step(); };
      $('mok').onclick = () => { if (q.sel.length !== q.items.length) return; q.res = q.sel.join() === q.answer.join(); step(); };
    }
    const nx = $('mnext');
    if (nx) nx.onclick = () => { if (st.i + 1 < st.qs.length) { st.i++; window.scrollTo(0, 0); step(); } else finish(); };
    const qt = $('mquit');
    if (qt) qt.onclick = () => { if (st.qs.some(x => x.res !== undefined)) { st.qs = st.qs.filter(x => x.res !== undefined); finish(); } else { st = null; render(); } };
  }

  function finish() {
    const mode = st.mode, M = MODES[mode], C = core(MD, readySet());
    const qs = st.qs, sc = score(), max = qs.length * PT, ok = qs.filter(q => q.res === true).length;
    const wrongs = qs.filter(q => q.res === false).map(q => {
      const m = C.by[q.mid];
      if (q.type === 5) return `［${TLABEL[5]}］${E(q.label)}：${q.answer.map(id => E(C.by[id].name)).join(' → ')}`;
      if (q.type === 7) { const c = m.cautions[q.cau]; return `［${TLABEL[7]}］<b>${E(m.name)}</b>：${E(c.t)}`; }
      if (q.type === 6) return `［${TLABEL[6]}］${E(q.diff)}`;
      return `［${TLABEL[q.type]}］<b>${E(m.name)}</b>：${E(m.does)}`;
    });
    st = null;
    if (A.end) A.end();
    A.gameResult(`${TITLE}（${M.name}）`, M.id, sc, max, ok, wrongs);
    const v = view();
    v.insertAdjacentHTML('beforeend', footer());
    v.querySelectorAll('.btn').forEach(b => b.classList.add('mch-tap'));
    const ag = $('again');   // 「もう1回」は同じモードで（ハッシュは #learn/g/machine）
    if (ag) { const orig = ag.onclick; ag.setAttribute('href', '#learn/g/machine'); ag.onclick = e => { pendingMode = mode; if (orig) orig.call(ag, e); else { e.preventDefault(); pendingMode = null; start(mode); } }; }
  }

  function render() {
    if (!MD) return;
    if (!st) return intro();
    if (st.view === 'zukan') return zukan();
    return step();
  }

  /* app.js の viewGame から呼ぶ。fresh=true で最初の画面（モード選択）から */
  function viewGame(api) {
    A = Object.assign({ esc: esc0 }, api || {});
    if (api && api.fresh) st = null;
    if (api && api.zukan) { const wasCard = st && st.view === 'zukan' && st.item; st = { view: 'zukan', route: true, item: api.item || null, q: zkKeep.q, sort: zkKeep.sort }; if (wasCard && !api.item) zkKeep.back = true; } else if (st && st.view === 'zukan' && st.route) st = null;
    if (!MD) {
      view().innerHTML = '<p class="loading">読み込み中…</p>';
      if (!loading) loading = (window.SH ? SH.load('machines') : fetch('data/machines.json').then(r => r.json())).then(d => { MD = d; });
      loading.then(() => { if (!location.hash.startsWith('#learn/g/machine')) return; if (pendingMode) { const m = pendingMode; pendingMode = null; return start(m); } render(); })
        .catch(() => { loading = null; view().innerHTML = '<p>機械のデータを読み込めませんでした。通信できる所でもう一度開いてください。</p><a class="btn" href="#learn">まなぶへ</a>'; });
      return;
    }
    if (pendingMode) { const m = pendingMode; pendingMode = null; return start(m); }
    render();
  }
  return { view: viewGame, core, MODES, _t: { st: () => st, setData: d => { MD = d; }, start } };
})();
