/* 牛指導マスター 本体
   データの正本は data/*.json。数値・文言はここに書かず、データから描画する。 */
'use strict';
(() => {
const { esc } = SH;
const $view = document.getElementById('view');
const D = {};               // 読み込んだデータ
const KEY = 'shiryo.v1';
const INTERVALS = [0, 1, 3, 7, 21];      // ライトナー5段の出題間隔（日）
const SESSION = 10;
const CROPS = [['', 'すべて'], ['corn', 'トウモロコシ'], ['wcs', '稲WCS'], ['italian', 'イタリアン'], ['grass', '牧草・草地'], ['sorghum', 'ソルガム']];
const STAGES = [
  { name: '子牛', need: 0, cover: 0 },
  { name: '育成牛', need: 15, cover: 1 },
  { name: '初妊牛', need: 50, cover: 4 },
  { name: '搾乳牛', need: 120, cover: 10 },
  { name: '高能力牛', need: 250, cover: 20 }
];

/* ---------- 保存 ---------- */
const blank = () => ({ fav: [], take: [], unk: [], quiz: {}, sessions: [], feed: 0, stage: 0, lastMsg: '', profile: { org: '', y: '' }, agreed: '', sim: null, myMuni: {} });
let S = blank();
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 保存不可の端末は一時保存 */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('この端末では記録を保存できません'); } };

/* ---------- 小物 ---------- */
let toastT;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200);
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (arr, avoid) => { const c = arr.filter(x => x !== avoid); const p = c.length ? c : arr; return p[Math.floor(Math.random() * p.length)]; };
const srcById = id => D.sources.find(s => s.id === id);
const cardById = id => D.qa.cards.find(c => c.id === id);
const LEGAL_NOTE = '法令に関わる内容です。改正や個別の事情で扱いが変わります。原典（e-Gov法令検索・省令・通知）を確認し、迷うときは農業革新支援専門員や本庁の担当課に確認してください。';
const legalBox = () => `<div class="notice small legal">⚖ ${LEGAL_NOTE}</div>`;
const catLabel = id => (D.qa.categories.concat(D.qcats || []).find(c => c.id === id) || {}).label || id;
const online = () => navigator.onLine !== false;
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('コピーしました'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('コピーしました'); } catch (_) { toast('コピーできませんでした'); }
    ta.remove();
  }
}
function badgeStatus(st) {
  return st === 'proposed' ? '<span class="badge b-prop">予算案</span>'
    : st === 'unverified' ? '<span class="badge b-draft">未確認</span>'
    : '<span class="badge b-ok">公表資料で確認</span>';
}
function srcLine(list) {
  if (!list || !list.length) return '';
  return '<div class="src">出典：' + list.map(x => {
    const id = typeof x === 'string' ? x : x.id; const p = typeof x === 'string' ? '' : x.p;
    const s = srcById(id); if (!s) return esc(id);
    if (!s.url) return `${esc(s.org)}「${esc(s.title)}」${p ? ' p.' + esc(p) : ''}`;
    return `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.org)}「${esc(s.title)}」</a>${p ? ' p.' + esc(p) : ''}${online() ? '' : '（要通信）'}`;
  }).join('<br>') + '</div>';
}

/* ---------- 検索の正規化 ---------- */
const SYN = [
  [/デントコーン|青刈りトウモロコシ|コーン|トーモロコシ/g, 'トウモロコシ'],
  [/ホールクロップ(サイレージ)?|イネwcs|稲wcs|稲発酵粗飼料|飼料イネ|飼料用イネ/g, 'wcs'],
  [/ソルゴー/g, 'ソルガム'],
  [/イタリアンライグラス|イタリアン/g, 'イタリアン'],
  [/補助金|助成金|助成|交付金/g, '交付金'],
  [/肥料|追肥|基肥|施肥/g, '施肥'],
  [/除草剤|雑草|草とり|くさ/g, '雑草'],
  [/刈りどき|刈り時|刈取り|刈り取り|収穫/g, '収穫'],
  [/キロ/g, 'kg']
];
function norm(s) {
  s = String(s || '').normalize('NFKC').toLowerCase();
  s = s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  SYN.forEach(([re, to]) => { s = s.replace(re, to); });
  return s.replace(/[\s、。？！?!・「」（）()]/g, '');
}
let INDEX = [];
function buildIndex() {
  INDEX = D.qa.cards.map(c => ({
    c,
    hi: norm([c.q, ...(c.ask || [])].join(' ')),
    lo: norm([c.answer, ...(c.detail || []), c.caution || ''].join(' '))
  }));
}
function search(q) {
  const toks = String(q).normalize('NFKC').split(/\s+/).map(norm).filter(Boolean);
  if (!toks.length) return [];
  let out = []; const loose = [];
  INDEX.forEach(x => {
    let score = 0, miss = 0;
    for (const t of toks) {
      if (x.hi.includes(t)) score += 3; else if (x.lo.includes(t)) score += 1; else miss++;
    }
    if (!miss) out.push([score, x.c]);
    else if (score && miss <= toks.length / 2) loose.push([score, x.c]);
  });
  if (!out.length) out = loose;   // 全語一致がなければ、半分以上一致したものを出す
  if (!out.length && toks.length === 1 && toks[0].length >= 4) {
    // 長い1語は2文字ずつの一致でゆるく拾う
    const t = toks[0]; const grams = []; for (let i = 0; i < t.length - 1; i++) grams.push(t.slice(i, i + 2));
    INDEX.forEach(x => {
      const hit = grams.filter(g => x.hi.includes(g) || x.lo.includes(g)).length;
      if (hit / grams.length >= 0.5) out.push([hit / grams.length, x.c]);
    });
  }
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

/* ================= きかれた ================= */
const askState = { q: '', cat: '', crop: '' };
function cardMini(c) {
  return `<a class="card tap" style="display:block;text-decoration:none;color:inherit" href="#ask/c/${c.id}">
    <p class="q">${S.fav.includes(c.id) ? '★ ' : ''}${esc(c.q)}</p>
    <div class="muted">${esc(c.answer.length > 70 ? c.answer.slice(0, 70) + '…' : c.answer)}</div></a>`;
}
function viewAsk() {
  $view.innerHTML = `
  <div class="search"><input id="q" type="search" placeholder="生産者の言葉で検索（例：WCS 刈り遅れ）" value="${esc(askState.q)}" autocomplete="off" enterkeyhint="search">
  <div class="frow"><span class="flab">分野</span><div class="chips" id="cats">${[{ id: '', label: 'すべて', icon: '' }, ...D.qa.categories, ...(D.qcats || []).filter(c => D.qa.cards.some(x => x.cat === c.id))].map(c => `<button class="chip ${askState.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${c.icon || ''}${esc(c.label)}</button>`).join('')}</div></div>
  <div class="frow"><span class="flab">作物</span><div class="chips" id="crops">${CROPS.map(([id, l]) => `<button class="chip ${askState.crop === id ? 'on' : ''}" data-crop="${id}">${esc(l)}</button>`).join('')}</div></div></div>
  <div id="list"></div>`;
  const q = document.getElementById('q');
  q.addEventListener('input', () => { askState.q = q.value; renderList(); });
  $view.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { askState.cat = b.dataset.cat; viewAsk(); });
  $view.querySelectorAll('[data-crop]').forEach(b => b.onclick = () => { askState.crop = b.dataset.crop; viewAsk(); });
  // 絞り込みの段：横に続きがあるときは右端を薄くして知らせる。選んでいるものは見える位置へ
  $view.querySelectorAll('.frow .chips').forEach(el => {
    const on = el.querySelector('.chip.on'); if (on && on.offsetLeft + on.offsetWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - 24;
    const mark = () => el.classList.toggle('more', el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    el.addEventListener('scroll', mark, { passive: true }); mark();
  });
  renderList();
}
const askKey = () => [askState.q.trim(), askState.cat, askState.crop].join('|');
function renderList() {
  const el = document.getElementById('list');
  let cards = askState.q.trim() ? search(askState.q) : D.qa.cards.slice();
  if (askState.cat) cards = cards.filter(c => c.cat === askState.cat);
  if (askState.crop) cards = cards.filter(c => c.crop === askState.crop || (askState.crop === 'grass' && c.crop === 'italian') || (c.crop === 'all' && askState.crop));
  if (!askState.q.trim()) cards.sort((a, b) => (S.fav.includes(b.id) ? 1 : 0) - (S.fav.includes(a.id) ? 1 : 0));
  let html = '';
  if (askState.cat === 'zasso') html += `<a class="tile" href="#learn/weeds" style="margin:8px 0"><b>🌿 雑草図鑑</b><span>作物ごとの雑草の見分け方と、除草剤の登録（使用量・時期・回数）</span></a>`;
  if (askState.q.trim()) html += `<p class="muted">${cards.length}件</p>`;
  // 長い一覧は最初の30件だけ出し、「もっと見る」で続きを出す（検索や分野で絞ったときも同じ）
  const LIM = 30; const showN = askState.more && askState.moreKey === askKey() ? askState.more : LIM;
  html += cards.slice(0, showN).map(cardMini).join('');
  if (cards.length > showN) html += `<button class="btn block" id="askMore" style="margin:10px 0">もっと見る（残り${cards.length - showN}件）</button>`;
  if (askState.q.trim() && !cards.length) {
    html += `<div class="empty">該当するカードがありません。<br><button class="btn" id="addUnk" style="margin-top:10px">この質問を記録する</button><p class="small">記録した質問は集計コードに含まれ、次の更新の材料になります。</p></div>`;
  }
  el.innerHTML = html;
  const mb = document.getElementById('askMore'); if (mb) mb.onclick = () => { askState.more = showN + 50; askState.moreKey = askKey(); renderList(); };
  const b = document.getElementById('addUnk');
  if (b) b.onclick = () => {
    const t = askState.q.trim().slice(0, 120);
    if (!S.unk.some(u => u.t === t)) { S.unk.push({ t, d: SH.today() }); save(); }
    toast('質問を記録しました（きろく タブで確認できます）');
  };
}
function viewCard(id) {
  const c = cardById(id);
  if (!c) { $view.innerHTML = '<p class="empty">カードが見つかりません</p>'; return; }
  const related = D.qa.cards.filter(x => x.id !== c.id && x.cat === c.cat && (x.crop === c.crop || !c.crop)).slice(0, 3);
  let link = '';
  if (c.link === 'varieties') link = `<a class="btn block" href="#lib/var">品種の一覧を見る</a>`;
  else if (c.link && c.link.startsWith('subsidy:')) {
    const k = c.link.slice(8);
    link = `<a class="btn block" href="${k === 'transition' ? '#sub/next' : '#sub/p/' + k}">制度の説明を見る</a>`;
  }
  if (c.cat === 'sehi') link += `<a class="btn block" style="margin-top:8px" href="#lib/sehi">施肥基準の表と計算</a>`;
  $view.innerHTML = `<a class="back" href="#ask">← 一覧へ</a>
  <div class="card">
    ${(x => x && x.ready ? `<img class="spr lg" style="float:right;margin:0 0 6px 8px" src="img/a/${c.img}.${x.webp ? 'webp' : 'png'}" alt="">` : '')(c.img && D.assets && D.assets.items[c.img])}
    <p class="q">${esc(c.q)}</p>
    ${c.review !== 'checked' ? '<span class="badge b-draft">確認中</span>' : '<span class="badge b-ok">確認済</span>'}
    <p class="ans">${esc(c.answer)}</p>
    ${c.detail && c.detail.length ? `<details><summary>詳しく（根拠・数値）</summary><ul class="dots">${c.detail.map(d => `<li>${esc(d)}</li>`).join('')}</ul></details>` : ''}
    ${c.legal || c.cat === 'hourei' ? legalBox() : ''}
    ${c.caution ? `<div class="notice small">⚠ ${esc(c.caution)}</div>` : ''}
    ${srcLine(c.src)}
  </div>
  ${link}
  <div class="row no-print" style="margin-top:10px">
    <button class="btn" id="fav">${S.fav.includes(c.id) ? '★ お気に入り' : '☆ お気に入り'}</button>
    <button class="btn" id="take">持ち帰り</button>
    <button class="btn" id="cp">コピー</button>
  </div>
  ${related.length ? '<h3>関連</h3>' + related.map(cardMini).join('') : ''}`;
  document.getElementById('fav').onclick = () => {
    S.fav = S.fav.includes(c.id) ? S.fav.filter(x => x !== c.id) : [...S.fav, c.id]; save(); viewCard(id);
  };
  document.getElementById('take').onclick = () => {
    S.take.push({ id: c.id, q: c.q, d: SH.today(), memo: '', done: false }); save();
    toast('持ち帰りリストに入れました');
  };
  document.getElementById('cp').onclick = () => {
    const s = (c.src || []).map(x => { const so = srcById(x.id); return so ? `${so.org}「${so.title}」${x.p ? ' p.' + x.p : ''}` : x.id; }).join('／');
    copy(`Q. ${c.q}\nA. ${c.answer}\n（出典：${s}）`);
  };
}

/* ================= 交付金 ================= */
// 収量で3段階に分かれる単価の表（令和9年度の予算案）
function tierTable(p) {
  const y = n => n.toLocaleString('ja-JP');
  return `<div class="tw"><table class="small"><tr><th>作物</th><th class="num">1/2以上<br>2/3未満</th><th class="num">標準<br>2/3以上<br>3/2未満</th><th class="num">多収<br>3/2以上</th></tr>
  ${p.tiers.map(r => `<tr><td>${esc(r.crop)}${r.note ? `<div class="muted small">${esc(r.note)}</div>` : ''}</td>${r.amounts.map((a, i) => `<td class="num">${i === 1 ? `<b>${y(a)}</b>` : y(a)}</td>`).join('')}</tr>`).join('')}</table></div>
  <p class="muted small">円/10a。区分は基準単収に対する収量。1/2未満は原則として支援なし。</p>`;
}
const draftNote = p => p.status === 'proposed' ? `<div class="notice small">予算案：${p.docDate ? `農林水産省の${esc(p.docDate)}公表の資料によるもので、` : ''}国会の成立前です。今後変わる可能性があります。</div>` : '';
function viewSub() {
  const sb = D.sub; const sen = sb.programs.find(p => p.id === 'senryaku');
  $view.innerHTML = `
  <a class="notice tap" style="display:block;text-decoration:none;color:inherit" href="#sub/next"><b>⚠ ${esc(sb.transition.title)}</b><br><span class="small">何が変わるか見る →</span></a>
  <div class="grid2"><a class="btn pri" href="#sub/diag">🧭 簡単診断</a><a class="btn pri" href="#sub/sim">📊 経営シミュレーション</a></div>
  <a class="btn block" href="#learn/s" style="margin-top:10px">💴 交付金マスター道場（クイズで覚える）</a>
  <h2>早見表 <span class="badge b-fy">${esc(sen.fy)}年度</span></h2>
  <div class="card tw"><table><tr><th>作物（交付対象水田・基幹作）</th><th class="num">10a当たり</th></tr>
  ${sen.rates.map(r => `<tr><td>${esc(r.crop)}${r.note ? `<div class="muted small">${esc(r.note)}</div>` : ''}</td><td class="num"><b>${r.amount ? SH.man(r.amount) : SH.man(r.amountMin) + '〜' + SH.man(r.amountMax)}</b>${r.standard ? `<div class="muted small">標準${SH.man(r.standard)}</div>` : ''}</td></tr>`).join('')}
  </table><p class="muted small">戦略作物助成（水田活用の直接支払交付金）。地域の産地交付金が上乗せされる場合があります。</p></div>
  <h2>早見表 <span class="badge b-fy">令和9年度</span>${badgeStatus('proposed')}</h2>
  ${sb.programs.filter(p => p.tiers).map(p => `<div class="card"><a class="q" style="display:block;padding:8px 0" href="#sub/p/${p.id}">${esc(p.name)} ›</a>${tierTable(p)}<p class="muted small">${esc(p.docDate)}公表の予算案。今後変わる可能性があります。</p></div>`).join('')}
  <h2>制度の一覧</h2>
  ${sb.programs.map(p => `<a class="card tap" style="display:block;text-decoration:none;color:inherit" href="#sub/p/${p.id}">
    <p class="q">${esc(p.name)} <span class="badge b-fy">${esc(p.fy)}</span>${p.status !== 'confirmed' ? badgeStatus(p.status) : ''}</p>
    <div class="muted">${esc(p.oneLine)}</div></a>`).join('')}
  <h2>問い合わせ先</h2>
  <div class="card">${sb.contacts.map(c => `<p style="margin:6px 0"><b>${esc(c.name)}</b>${c.tel ? ` <a href="tel:${esc(c.tel)}">${esc(c.tel)}</a>` : ''}<br><span class="muted small">${esc(c.for)}</span></p>`).join('')}</div>
  <p class="muted small">${esc(sb.disclaimer)}（令和8年度は${esc(sb.asOf)}、令和9年度の予算案は${esc(sb.asOfNext)} 公表）</p>`;
}
function viewProgram(id) {
  const p = D.sub.programs.find(x => x.id === id);
  if (!p) { $view.innerHTML = '<p class="empty">見つかりません</p>'; return; }
  const list = (t, a) => a && a.length ? `<h3>${t}</h3><ul class="dots">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  let html = `<a class="back" href="#sub">← 交付金へ</a><div class="card">
    <p class="q" style="font-size:18px">${esc(p.name)}</p>
    <span class="badge b-fy">${esc(p.fy)}</span>${badgeStatus(p.status)}<span class="muted small">${esc(p.parent || '')}・${esc(p.type || '')}</span>
    <p class="ans">${esc(p.oneLine)}</p>`;
  html += draftNote(p);
  if (p.tiers) html += `<h3>単価（10a当たり・予算案）</h3>${tierTable(p)}`;
  if (p.rates) html += `<h3>単価（10a当たり）</h3><div class="tw"><table>${p.rates.map(r => `<tr><td>${esc(r.crop)}${r.note ? `<div class="muted small">${esc(r.note)}</div>` : ''}</td><td class="num"><b>${r.amount ? SH.man(r.amount) : r.amountMin ? SH.man(r.amountMin) + '〜' + SH.man(r.amountMax) : '上限' + SH.man(r.amountMax)}</b></td></tr>`).join('')}</table></div>`;
  html += list('要件', p.requirements) + list('メニュー', p.menus) + list('仕組み', p.mechanism) + list('落とし穴', p.pitfalls);
  if (p.window) html += `<h3>窓口</h3><p>${esc(p.window)}</p>`;
  const t = p.tochigiPrefecture;
  if (t) {
    html += `<h3>栃木県の設定 <span class="badge b-fy">${esc(t.fy)}</span></h3><p class="muted small">${esc(t.note)}</p>
    <div class="tw"><table><tr><th>使途</th><th class="num">円/10a</th></tr>${t.items.map(i => `<tr><td>${esc(i.use)}<div class="muted small">${esc(i.req)}</div></td><td class="num"><b>${Number(i.amount).toLocaleString()}</b></td></tr>`).join('')}</table></div>
    ${t.gap ? `<div class="notice small">${esc(t.gap)}</div>` : ''}
    ${t.wcsEfforts ? `<details><summary>WCS用稲で認められる「生産性向上の取組」</summary><ul class="dots">${t.wcsEfforts.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${t.policy ? `<h3>県の方針</h3><p>${esc(t.policy)}</p>` : ''}
    ${t.area ? `<h3>作付面積（ha）</h3><div class="tw"><table><tr><th>作物</th><th class="num">R7実績</th><th class="num">R8予定</th></tr>${t.area.rows.map(r => `<tr><td>${esc(r.crop)}${r.r7second ? `<div class="muted small">うち二毛作 ${r.r7second.toLocaleString()}</div>` : ''}</td><td class="num">${r.r7.toLocaleString()}</td><td class="num">${r.r8.toLocaleString()}</td></tr>`).join('')}</table></div>` : ''}`;
  }
  if (p.municipalities) html += `<h3>市町別</h3><div class="notice small">市町（地域農業再生協議会）ごとの設定は収集中です。各市町・JAの窓口で確認してください。</div>`;
  html += srcLine(p.sources) + '</div>';
  const qs = D.qa.cards.filter(c => c.link === 'subsidy:' + p.id);
  if (qs.length) html += '<h3>よく聞かれること</h3>' + qs.map(cardMini).join('');
  $view.innerHTML = html;
}
function viewNext() {
  const t = D.sub.transition;
  $view.innerHTML = `<a class="back" href="#sub">← 交付金へ</a><div class="card">
  <p class="q" style="font-size:18px">${esc(t.title)}</p>${badgeStatus(t.status)}
  <ul class="dots">${t.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  ${D.sub.programs.filter(p => p.status === 'proposed').map(p => `<a class="btn block" style="margin:6px 0" href="#sub/p/${p.id}">${esc(p.name)}（予算案）</a>`).join('')}
  <div class="notice small">農林水産省の${esc(D.sub.asOfNext)}公表の予算案です。細かい要件は、12-22・23時点の案によります。今後変わる可能性があり、要綱の公表後に更新します。</div>${srcLine(t.sources)}</div>`;
}
let diag = {};
function diagResult() {
  for (const r of D.sub.diagnosis.rules) {
    const keys = Object.keys(r.if);
    if (keys.some(k => diag[k] !== undefined && diag[k] !== r.if[k])) continue;
    if (keys.some(k => diag[k] === undefined)) return null;
    return r.result;
  }
  return { headline: '該当なし', programs: [], advice: '条件の組み合わせを協議会に確認してください。' };
}
function viewDiag() {
  const qs = D.sub.diagnosis.questions;
  const res = diagResult();
  const answered = qs.filter(q => diag[q.id] !== undefined);
  let html = `<a class="back" href="#sub">← 交付金へ</a><h2>簡単診断 <span class="badge b-fy">${esc(D.sub.currentFiscalYear)}</span></h2>`;
  html += answered.map(q => `<div class="muted small">${esc(q.text)} → <b>${esc(q.options.find(o => o.v === diag[q.id]).label)}</b></div>`).join('');
  if (!res) {
    const next = qs.find(q => diag[q.id] === undefined && (!q.showIf || Object.entries(q.showIf).every(([k, v]) => diag[k] === v)));
    html += `<div class="card"><p class="q" style="font-size:18px">${esc(next.text)}</p>${next.options.map(o => `<button class="btn opt" data-k="${next.id}" data-v="${o.v}">${esc(o.label)}</button>`).join('')}</div>`;
  } else {
    html += `<div class="card"><div class="muted small">結果</div><div class="big">${esc(res.headline)}</div><p>${esc(res.advice)}</p>
      ${res.programs.map(id => { const p = D.sub.programs.find(x => x.id === id); return p ? `<a class="btn block" style="margin:6px 0" href="#sub/p/${id}">${esc(p.name)}</a>` : ''; }).join('')}
      <p class="muted small">${esc(D.sub.disclaimer)}</p></div>`;
  }
  html += `<button class="btn block" id="reset" style="margin-top:8px">最初から</button>`;
  $view.innerHTML = html;
  $view.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { diag[b.dataset.k] = b.dataset.v; viewDiag(); });
  document.getElementById('reset').onclick = () => { diag = {}; viewDiag(); };
}

/* ================= 資料 ================= */
function viewLib() {
  const groups = [[1, '栃木県'], [2, '国・再生協議会'], [3, '協会・報道']];
  $view.innerHTML = `<div class="grid2">
    <a class="tile" href="#lib/var"><b>🌽 奨励品種</b><span>令和8年度 県特性表</span></a>
    <a class="tile" href="#lib/sehi"><b>🧪 施肥基準</b><span>県基準の表と堆肥の差引計算</span></a></div>
  ${groups.map(([pr, lab]) => `<h2>${lab}</h2>` + D.sources.filter(s => s.priority === pr).map(s => {
    const n = D.qa.cards.filter(c => (c.src || []).some(x => x.id === s.id)).length;
    return `<div class="card">${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener"><b>${esc(s.title)}</b></a>${online() ? '' : ' <span class="muted small">（要通信）</span>'}` : `<b>${esc(s.title)}</b> <span class="muted small">（提供資料）</span>`}
      <div class="muted small">${esc(s.org)}${s.checked ? '・確認 ' + esc(s.checked) : ''}${s.readable ? '・' + esc(s.readable) : ''}</div>
      ${n ? `<a class="small" href="#lib/s/${s.id}">この資料に基づくカード ${n}件 →</a>` : ''}</div>`;
  }).join('')).join('')}`;
  SH.fold($view, 'shiryo.fold.lib', { tag: 'H2', count: d => `${d.querySelectorAll('.card').length}件` });
}
function viewLibSrc(id) {
  const s = srcById(id);
  const cs = D.qa.cards.filter(c => (c.src || []).some(x => x.id === id));
  $view.innerHTML = `<a class="back" href="#lib">← 資料へ</a><h2>${esc(s ? s.title : id)}</h2>${cs.map(cardMini).join('')}`;
}
let varTab = 'corn';
function viewVar() {
  const V = D.var; const isNew = a => /令[6-9]/.test(a || '');
  const tabs = [['corn', 'トウモロコシ'], ['italian', 'イタリアン'], ['wcsRice', '稲WCS'], ['orchardgrass', 'オーチャード']];
  const rows = V[varTab] || [];
  let tbl = '';
  if (varTab === 'corn') {
    tbl = `<table><tr><th>品種</th><th>早晩</th><th class="num">RM</th><th class="num">乾物kg</th><th>地帯</th></tr>${rows.map(r => `<tr><td><b>${esc(r.name)}</b>${isNew(r.adopted) ? '<span class="badge b-new">新</span>' : ''}<div class="muted small">${esc(r.brand)}・${esc(r.adopted)}<br>${esc(r.note)}<br>栽植 ${esc(r.density)}本/10a</div></td><td>${esc(r.class)}</td><td class="num">${r.rm}</td><td class="num">${r.dm.toLocaleString()}</td><td>${esc(r.zone)}</td></tr>`).join('')}</table><p class="muted small">地帯は 平坦・中間・高冷 の順（◎適 ○可 △やや不適）。</p>`;
  } else {
    tbl = `<table><tr><th>品種</th><th>早晩</th><th>特性</th></tr>${rows.map(r => `<tr><td><b>${esc(r.name)}</b>${r.certified ? '☆' : ''}${isNew(r.adopted) ? '<span class="badge b-new">新</span>' : ''}<div class="muted small">${esc(r.adopted)}</div></td><td>${esc(r.class)}</td><td class="small">${esc([r.ploidy, r.lodging ? '耐倒伏' + r.lodging : '', r.use, r.note].filter(Boolean).join('・'))}</td></tr>`).join('')}</table><p class="muted small">☆は認定品種。</p>`;
  }
  $view.innerHTML = `<a class="back" href="#lib">← 資料へ</a><h2>奨励品種 <span class="badge b-fy">${esc(V.fy)}</span></h2>
  <div class="chips">${tabs.map(([k, l]) => `<button class="chip ${varTab === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="card tw">${tbl}${srcLine([V.src])}</div>
  <p class="muted small">ソルガム・エンバク・ライムギ・クローバー類は原本の照合後に追加します。</p>`;
  $view.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { varTab = b.dataset.v; viewVar(); });
}
let sehiCrop = 'corn', sehiT = '';
function viewSehi() {
  const F = D.fert; const c = F.crops.find(x => x.id === sehiCrop);
  const per = c.compost ? c.compost.minus.map(v => v / (c.compost.kg / 1000)) : [0, 0, 0];
  const t = parseFloat(sehiT);
  let calc = '';
  if (!isNaN(t) && t >= 0) {
    calc = c.rows.map(r => {
      const red = per.map(v => v * t);
      const capN = r.base[0] * 0.3; const nCut = Math.min(red[0], capN);
      const out = [Math.max(0, r.base[0] - nCut), Math.max(0, r.base[1] - red[1]), Math.max(0, r.base[2] - red[2])];
      return `<tr><td>${esc(r.label)}</td>${out.map(v => `<td class="num"><b>${v.toFixed(1)}</b></td>`).join('')}</tr>`;
    }).join('');
    calc = `<table><tr><th>基肥（化学肥料）</th><th class="num">N</th><th class="num">P₂O₅</th><th class="num">K₂O</th></tr>${calc}</table>
    <p class="muted small">堆肥1t当たり N${per[0].toFixed(1)}・P₂O₅ ${per[1].toFixed(1)}・K₂O ${per[2].toFixed(1)}kg を差し引き（県基準の施用例から割り戻し）。窒素の代替は基肥窒素の30%までで頭打ち。追肥は変えない。土壌診断の結果で補正してください。</p>`;
  }
  $view.innerHTML = `<a class="back" href="#lib">← 資料へ</a><h2>施肥基準（kg/10a）</h2>
  <select id="crop">${F.crops.map(x => `<option value="${x.id}" ${x.id === sehiCrop ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
  <div class="card tw">
    <div class="muted small">目標収量 ${esc(c.yield)} kg/10a・適正pH ${esc(c.ph)}${c.zone ? '・' + esc(c.zone) : ''}</div>
    <table><tr><th></th><th></th><th class="num">N</th><th class="num">P₂O₅</th><th class="num">K₂O</th></tr>
    ${c.rows.map(r => `<tr><td rowspan="3">${esc(r.label)}</td><td>基肥</td>${r.base.map(v => `<td class="num">${v || '－'}</td>`).join('')}</tr>
      <tr><td>追肥</td>${r.top.map(v => `<td class="num">${v || '－'}</td>`).join('')}</tr>
      <tr><td><b>合計</b></td>${r.base.map((v, i) => `<td class="num"><b>${v + r.top[i]}</b></td>`).join('')}</tr>`).join('')}
    </table>
    <p class="small">播種・栽植：${esc(c.density)}</p>
    ${c.compost ? `<p class="small">堆肥施用例：オガクズ牛ふん堆肥 ${c.compost.kg.toLocaleString()}kg → 基肥から N${c.compost.minus[0]}・P₂O₅ ${c.compost.minus[1]}・K₂O ${c.compost.minus[2]}kg を差し引く</p>` : ''}
    ${c.lime ? `<p class="small">苦土炭カル ${esc(c.lime)}</p>` : ''}
    ${c.notes.length ? `<ul class="dots small">${c.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    ${srcLine([{ id: F.src, p: F.p }])}
  </div>
  <h3>堆肥を入れたときの基肥計算</h3>
  <div class="card"><label class="small" for="t">オガクズ牛ふん堆肥（t/10a）</label>
  <input id="t" type="text" inputmode="decimal" placeholder="例：3" value="${esc(sehiT)}"><div id="calc" class="tw" style="margin-top:8px">${calc}</div></div>`;
  document.getElementById('crop').onchange = e => { sehiCrop = e.target.value; viewSehi(); };
  const ti = document.getElementById('t');
  ti.onchange = () => { sehiT = ti.value; viewSehi(); };
  ti.addEventListener('keyup', e => { if (e.key === 'Enter') ti.blur(); });
}

/* ================= まなぶ ================= */
let run = null;
function qStat(id) { return S.quiz[id] || null; }
function catAcc() {
  const m = {};
  D.qa.categories.forEach(c => { m[c.id] = { n: 0, c: 0 }; });
  D.quiz.items.forEach(q => { const s = qStat(q.id); if (s && m[q.cat]) { m[q.cat].n += s.n; m[q.cat].c += s.c; } });
  return m;
}
function buildSession(mode, cat) {
  // 方針：①復習の時期が来た問題 ②まだ解いていない問題 を優先し、正解して復習待ちの問題は出さない。
  // 同じ論点（fam）の言い換えは1回に1問まで。おまかせ・新任は1分類3問までにして偏りを防ぐ。
  const today = SH.today();
  let pool = D.quiz.items;
  if (mode === 'cat') pool = pool.filter(q => q.cat === cat);
  if (mode === 'seido') pool = pool.filter(q => q.cat === 'seido');
  if (mode === 'new') pool = pool.filter(q => q.lv === 1);
  const cand = pool.map(q => ({ q, s: qStat(q.id) }));
  // 今日すでに出た論点（言い換え・同じ問い方の別解答を含む）は、今日はもう出さない
  const famsToday = new Set(D.quiz.items.filter(q => { const st = qStat(q.id); return st && st.l === today; }).map(q => q.fam || q.id));
  const notToday = x => (!x.s || x.s.l !== today) && !famsToday.has(x.q.fam || x.q.id);
  const due = cand.filter(x => x.s && x.s.d <= today && notToday(x));
  const fresh = cand.filter(x => !x.s && notToday(x));
  const capCat = (mode === 'auto' || mode === 'new') ? 3 : 99;
  const chosen = []; const fams = new Set(); const perCat = {};
  const add = x => {
    const f = x.q.fam || x.q.id;
    if (fams.has(f) || chosen.includes(x) || (perCat[x.q.cat] || 0) >= capCat) return false;
    chosen.push(x); fams.add(f); perCat[x.q.cat] = (perCat[x.q.cat] || 0) + 1; return true;
  };
  const take = (list, n) => { for (const x of list) { if (chosen.length >= SESSION || n <= 0) break; if (add(x)) n--; } };
  take(shuffle(due).sort((a, b) => a.s.b - b.s.b), 4);                     // 苦手（箱の低いもの）から復習
  const acc = catAcc();
  const weak = Object.entries(acc).filter(([, v]) => v.n >= 3).sort((a, b) => a[1].c / a[1].n - b[1].c / b[1].n)[0];
  if (weak && mode !== 'cat' && mode !== 'seido') take(shuffle(fresh.filter(x => x.q.cat === weak[0])), 2);
  take(shuffle(fresh), SESSION);                                             // 新しい問題
  take(shuffle(due), SESSION);                                               // 残りの復習
  if (chosen.length < SESSION) {                                             // 足りないときだけ前倒し（今日まだ出ていない、復習日の近い順）
    take(cand.filter(x => x.s && x.s.d > today && notToday(x)).sort((a, b) => (a.s.d < b.s.d ? -1 : 1)), SESSION);
  }
  if (chosen.length < 5) take(shuffle(cand.filter(x => x.s && x.s.b === 0)), SESSION);   // 今日まちがえた問題のやり直し
  return shuffle(chosen).map(({ q }) => {
    const order = shuffle(q.c.map((_, i) => i));
    return { q, order, answer: order.indexOf(q.a), chosen: null };
  });
}
function viewLearn() {
  const today = SH.today();
  const due = D.quiz.items.filter(q => { const s = qStat(q.id); return s && s.d <= today; }).length;
  const fresh = D.quiz.items.filter(q => !qStat(q.id)).length;
  $view.innerHTML = `<h2>5分クイズ</h2>
  <div class="card"><p>1回10問・約5分。間違えた問題は間隔をあけて繰り返し出ます。</p>
  <p class="muted small">今日の復習 ${due}問・まだ解いていない問題 ${fresh}問・全${D.quiz.items.length}問（正解した問題は、1日後→3日後→7日後→21日後に復習で出ます）</p>
  <button class="btn pri block" data-m="auto">お任せで始める</button></div>
  <div class="grid2">
    <button class="btn" data-m="seido">💴 交付金だけ</button>
    <button class="btn" data-m="new">🔰 新任コース</button>
  </div>
  <h3>交付金</h3>
  <a class="tile" href="#learn/s" style="display:block"><b>💴 交付金マスター道場</b><span>どの制度か・対象か・いくらかを4択中心でLv.1〜10。令和9年度の予算案も</span></a>
  <h3>図鑑</h3>
  <div class="grid2">
    <a class="tile" href="#learn/g/machine/zukan"><b>🚜 機械図鑑</b><span>機械の名前・はたらき・注意</span></a>
    <a class="tile" href="#learn/weeds"><b>🌿 雑草図鑑</b><span>作物・雑草・農薬名から引く</span></a>
  </div>
  <h3>牛群検定</h3>
  <a class="tile" href="#learn/k" style="display:block"><b>🐄 牛群検定マスター道場</b><span>成績表の読み方をLv.1〜10で。毎回違う数値で出題（正解で学習ポイント）</span></a>
  <h3>農業簿記</h3>
  <a class="tile" href="#learn/b" style="display:block"><b>📒 農業簿記道場</b><span>言葉の基本からB/S・P/Lを読んで判断するまでLv.1〜12。毎回違う数値で出題</span></a>
  <h3>牛の繁殖</h3>
  <a class="tile" href="#learn/a" style="display:block"><b>🎓 人工授精師道場</b><span>発情の発見から人工授精・受精卵移植・法律まで、講習会の科目にそって。修業試験つき</span></a>
  <h3>ミニゲーム</h3>
  <div class="grid2">
    <a class="tile" href="#learn/g/price" data-g><b>💴 単価あて</b><span>スライダーで交付単価を当てる</span></a>
    <a class="tile" href="#learn/g/sort" data-g><b>👉 仕分け</b><span>対象？対象外？スワイプで</span></a>
    <a class="tile" href="#learn/g/time" data-g><b>⏱ 適期あて60秒</b><span>収穫適期を早押し</span></a>
    <a class="tile" href="#learn/g/echo" data-g><b>🥩 肉質の超音波診断</b><span>画像からBMSを推定</span></a>
    <a class="tile" href="#learn/g/machine" data-g><b>🚜 機械あてクイズ</b><span>名前・はたらき・使い方の注意</span></a>
    <a class="tile" href="#learn/g/weed" data-g><b>🌿 雑草あてクイズ</b><span>絵・特徴・登録の区分</span></a>
  </div>
  <h3>分類を選ぶ</h3>
  <div class="grid2">${D.qa.categories.concat(D.qcats || []).filter(c => D.quiz.items.some(q => q.cat === c.id)).map(c => `<button class="btn" data-m="cat" data-c="${c.id}">${D.assets && (D.assets.items['cat-' + c.id] || {}).ready ? `<img src="img/a/cat-${c.id}.${D.assets.items['cat-' + c.id].webp ? 'webp' : 'png'}" alt="" style="width:28px;height:28px;vertical-align:middle;object-fit:contain">` : c.icon} ${esc(c.label)}</button>`).join('')}</div>
  <p class="muted small" style="margin-top:12px">年度で変わる問題（交付金の単価など）は令和${esc(D.sub.currentFiscalYear.replace('R', ''))}年度の内容です。</p>`;
  $view.querySelectorAll('[data-g]').forEach(a => a.addEventListener('click', () => { G = null; }));
  $view.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const qs = buildSession(b.dataset.m, b.dataset.c);
    if (!qs.length) { toast('今日の分はすべて解きました。また明日'); return; }
    run = { qs, i: 0, ok: 0, start: Date.now(), mode: b.dataset.m };
    location.hash = '#learn/run';
  });
}
function viewRun() {
  if (!run) { location.hash = '#learn'; return; }
  const it = run.qs[run.i];
  const q = it.q;
  const done = it.chosen !== null;
  $view.innerHTML = `<div class="progress">${run.i + 1} / ${run.qs.length}　${catLabel(q.cat)}${q.fy ? ` <span class="badge b-fy">${esc(q.fy)}</span>` : ''}${q.ext ? ' <span class="badge b-draft">確認中</span>' : ''}</div>
  <div class="bar"><i style="width:${(run.i + (done ? 1 : 0)) / run.qs.length * 100}%"></i></div>
  <div class="card"><p class="q" style="font-size:17px">${esc(q.q)}</p>
  ${it.order.map((oi, k) => `<button class="btn opt ${done && k === it.answer ? 'ok' : ''} ${done && k === it.chosen && k !== it.answer ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${esc(q.c[oi])}</button>`).join('')}
  ${done ? `<div class="say" style="margin-top:8px">${it.chosen === it.answer ? '⭕ 正解' : '❌ 正解は「' + esc(q.c[q.a]) + '」'}</div><p>${esc(q.ex)}</p>${q.cat === 'hourei' ? legalBox() : ''}${q.src ? `<p class="small muted">出典：${q.url ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.src)}</a>` : esc(q.src)}${q.chk ? `（${esc(q.chk)} 確認）` : ''}</p>` : ''}${q.qa ? `<a class="small" href="#ask/c/${q.qa}" target="_self">詳しく（カードを開く）</a>` : ''}` : ''}
  </div>
  ${done ? `<button class="btn pri block" id="next">${run.i + 1 < run.qs.length ? '次へ' : '結果を見る'}</button>` : `<button class="btn block" id="quit">やめる</button>`}`;
  $view.querySelectorAll('[data-k]').forEach(b => b.onclick = () => answer(Number(b.dataset.k)));
  const n = document.getElementById('next'); if (n) n.onclick = () => { run.i++; if (run.i >= run.qs.length) finish(); else viewRun(); };
  const qq = document.getElementById('quit'); if (qq) qq.onclick = () => { if (run.i > 0) finish(); else { run = null; location.hash = '#learn'; } };
}
// 1問の結果を記録（クイズ・手当て・圃場作業で共通）。ライトナーの箱を進め、農場に学習ポイントを渡す
function record(q, ok, noPoint) {
  const today = SH.today();
  const s = S.quiz[q.id] || { b: 0, d: today, n: 0, c: 0 };
  s.n++; if (ok) { s.c++; s.b = Math.min(s.b + 1, 4); } else s.b = 0;
  s.d = SH.addDays(today, ok ? INTERVALS[s.b] : 1);
  s.l = today;
  S.quiz[q.id] = s;
  if (window.FARM && !noPoint) FARM.onAnswer(ok, ok && s.c === 1);
}
function answer(k) {
  const it = run.qs[run.i]; if (it.chosen !== null) return;
  it.chosen = k;
  const ok = k === it.answer;
  record(it.q, ok);
  if (ok) run.ok++;
  save(); viewRun();
}

/* ---------- 牛と声かけ ---------- */
const MSG = {
  first: ['初めての給与です。これから一緒に育てましょう。'],
  done: ['今日も給与ありがとう。いい乳が出そうです。', 'おつかれさまでした。粗飼料、しっかり食べました。', '5分の積み重ねが、現場での一言になります。', '反すうしながら、今日の内容をかみしめています。'],
  perfect: ['全問正解。牛も満足そうです。', '満点です。これなら現場で聞かれても落ち着いて答えられます。'],
  back: ['{n}日ぶりですね。牛も顔を上げました。待ってたよ。', 'おかえりなさい。また一緒に育てましょう。'],
  streak: ['{n}日連続の給与です。毛ヅヤが良くなってきました。'],
  improve: ['{c}、前回より正解が増えています。確実に身についています。'],
  stage: ['{s}に成長しました。ここまでの積み重ねの成果です。'],
  weak: ['{c}は少し苦手のようです。次回は多めに出しますね。']
};
const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);
function streak() {
  const days = [...new Set(S.sessions.map(s => s.date))].sort().reverse();
  if (!days.length) return 0;
  let n = 0, cur = SH.today();
  if (days[0] !== cur) { if (SH.daysBetween(days[0], cur) > 1) return 0; cur = days[0]; }
  for (const d of days) { if (d === cur) { n++; cur = SH.addDays(cur, -1); } else break; }
  return n;
}
function catCorrect() {
  const m = {}; D.qa.categories.filter(c => !c.extra).forEach(c => { m[c.id] = 0; });
  D.quiz.items.forEach(q => { const s = qStat(q.id); if (s) m[q.cat] = (m[q.cat] || 0) + s.c; });
  return m;
}
function stageNow() {
  const total = Object.values(catCorrect()).reduce((a, b) => a + b, 0);
  const cc = catCorrect(); let st = 0;
  STAGES.forEach((s, i) => {
    const covered = Object.values(cc).filter(v => v >= s.cover).length;
    const needCover = i === 0 ? 0 : i === 1 ? 4 : D.qa.categories.filter(c => !c.extra).length;
    if (total >= s.need && covered >= needCover) st = i;
  });
  return st;
}
function finish() {
  const answered = run.qs.filter(x => x.chosen !== null);
  const today = SH.today();
  const prev = S.sessions[S.sessions.length - 1];
  const cats = {};
  answered.forEach(x => { const c = x.q.cat; cats[c] = cats[c] || [0, 0]; cats[c][0]++; if (x.chosen === x.answer) cats[c][1]++; });
  S.sessions.push({ date: today, n: answered.length, ok: run.ok, cats });
  S.feed += run.ok;
  const before = S.stage || 0; const now = stageNow(); S.stage = Math.max(before, now);
  // 声かけの選択
  const msgs = [];
  if (!prev) msgs.push(pick(MSG.first));
  else if (SH.daysBetween(prev.date, today) >= 7) msgs.push(fill(pick(MSG.back, S.lastMsg), { n: SH.daysBetween(prev.date, today) }));
  if (now > before) msgs.push(fill(pick(MSG.stage), { s: STAGES[now].name }));
  const sk = streak();
  if ([3, 7, 14, 30, 60, 100].includes(sk) && prev && prev.date !== today) msgs.push(fill(pick(MSG.streak), { n: sk }));
  if (answered.length && run.ok === answered.length && answered.length >= 5) msgs.push(pick(MSG.perfect, S.lastMsg));
  if (prev && prev.cats) {
    const up = Object.keys(cats).find(c => prev.cats[c] && cats[c][1] > prev.cats[c][1]);
    if (up && msgs.length < 2) msgs.push(fill(pick(MSG.improve), { c: catLabel(up) }));
  }
  const weak = Object.entries(cats).find(([, v]) => v[0] >= 2 && v[1] / v[0] < 0.5);
  if (weak && msgs.length < 2) msgs.push(fill(pick(MSG.weak), { c: catLabel(weak[0]) }));
  if (!msgs.length) msgs.push(pick(MSG.done, S.lastMsg));
  S.lastMsg = msgs[msgs.length - 1];
  if (window.FARM) msgs.push(...FARM.onSession(answered.length, run.ok));
  save();
  const r = run; run = null;
  $view.innerHTML = `<h2>おつかれさまでした</h2>
  <div class="card"><div class="cow">${cowSVG(S.stage)}<div><div class="big">${r.ok} / ${answered.length}</div><div class="muted small">学習ポイント +${r.ok}LP 以上</div></div></div>
  ${msgs.map(m => `<div class="say" style="margin-top:8px">${esc(m)}</div>`).join('')}</div>
  ${answered.filter(x => x.chosen !== x.answer).length ? '<h3>間違えた問題</h3>' + answered.filter(x => x.chosen !== x.answer).map(x => `<div class="card"><p class="q">${esc(x.q.q)}</p><div>正解：<b>${esc(x.q.c[x.q.a])}</b></div>${x.q.qa ? `<a class="small" href="#ask/c/${x.q.qa}">カードを開く</a>` : ''}</div>`).join('') : ''}
  <div class="row"><a class="btn pri" href="#learn">もう1回</a><a class="btn" href="#farm">農場へ</a></div>`;
}
function cowSVG(stage) {
  const st = Math.max(0, Math.min(4, stage || 0));
  return `<img class="cowimg" src="img/cow-${st + 1}.png" width="232" height="219" alt="${STAGES[st].name}">`;
}

/* ================= きろく ================= */
function viewRec() {
  const st = S.stage || 0; const cc = catCorrect();
  const total = Object.values(cc).reduce((a, b) => a + b, 0);
  const next = STAGES[st + 1];
  const acc = catAcc(); const sk = streak();
  const worst = D.quiz.items.map(q => ({ q, s: qStat(q.id) })).filter(x => x.s && x.s.n >= 1 && x.s.c < x.s.n).sort((a, b) => a.s.c / a.s.n - b.s.c / b.s.n).slice(0, 5);
  let hint = '';
  if (next) {
    const lack = D.qa.categories.filter(c => !c.extra && (cc[c.id] || 0) < next.cover);
    hint = total < next.need ? `${next.name}まで あと正解${next.need - total}問` : '';
    if (lack.length && st >= 1) hint += `${hint ? '。' : ''}${lack.map(c => c.label).join('・')}の飼料が足りません（バランスよく）`;
  }
  $view.innerHTML = `<a class="back" href="#farm">← 農場へ</a><h2>学習記録</h2><p class="small"><a href="#farm/move">📲 記録をPC・スマホ間で引き継ぐ</a></p>
  <div class="card"><div class="cow">${cowSVG(st)}<div><div class="muted small">今の段階</div><div class="big">${STAGES[st].name}</div>
  <div class="small">累計正解 ${total}・連続給与 ${sk}日・学習 ${S.sessions.length}回</div></div></div>
  ${hint ? `<p class="muted small">${esc(hint)}</p>` : ''}
  ${S.lastMsg ? `<div class="say">${esc(S.lastMsg)}</div>` : '<div class="say">学ぶ タブで5分クイズをすると、牛が育ちます。</div>'}</div>
  <h3>分類ごとの正答率（飼料設計表）</h3><div class="card">
  ${D.qa.categories.filter(c => !c.extra).map(c => { const a = acc[c.id]; const p = a.n ? Math.round(a.c / a.n * 100) : 0; return `<div class="meter"><span>${c.icon}${esc(c.label)}</span><div class="bar"><i style="width:${p}%"></i></div><span class="small">${a.n ? p + '%' : '－'}</span></div>`; }).join('')}</div>
  ${worst.length ? `<h3>苦手な問題</h3><div class="card">${worst.map(x => `<p class="small" style="margin:6px 0">${esc(x.q.q)}<br><span class="muted">${x.s.c}/${x.s.n}回正解</span></p>`).join('')}</div>` : ''}
  ${S.games && Object.keys(S.games).length ? `<h3>ミニゲームの自己ベスト</h3><div class="card small">${[['price', '単価あて', '点'], ['sort', '仕分け', '問'], ['time', '適期あて60秒', '問'], ['echo', '肉質の超音波診断', '点'], ['mch_name', '機械あて（名前）', '点'], ['mch_work', '機械あて（はたらき）', '点'], ['mch_care', '機械あて（注意）', '点'], ['mch_mix', '機械あて（まとめて）', '点']].filter(([k]) => S.games[k]).map(([k, l, u]) => `<div>${l}：<b>${S.games[k].best}${u}</b>（${S.games[k].plays}回）</div>`).join('')}</div>` : ''}
  ${window.BOKI_UI ? BOKI_UI.recHtml() : ''}${window.KOFU_UI ? KOFU_UI.recHtml() : ''}${window.JUSEI_UI ? JUSEI_UI.recHtml() : ''}
  <h3>持ち帰り（宿題）</h3>
  ${S.take.length ? S.take.map((t, i) => `<div class="card"><p class="q">${t.done ? '✅ ' : ''}${esc(t.q)}</p><div class="muted small">${esc(t.d)}</div>
    <input type="text" data-memo="${i}" placeholder="メモ（誰に・何を調べる）" value="${esc(t.memo)}">
    <div class="row" style="margin-top:6px"><a class="btn" href="#ask/c/${t.id}">カード</a><button class="btn" data-done="${i}">${t.done ? '未了に戻す' : '回答した'}</button><button class="btn" data-del="${i}">削除</button></div></div>`).join('') : '<p class="muted small">カードの「持ち帰り」で追加できます。</p>'}
  <h3>カードがなかった質問</h3>
  ${S.unk.length ? `<div class="card">${S.unk.map((u, i) => `<div class="row" style="align-items:center"><span style="flex:1">${esc(u.t)} <span class="muted small">${esc(u.d)}</span></span><button class="btn" data-udel="${i}">削除</button></div>`).join('')}</div>` : '<p class="muted small">検索で見つからなかった質問を記録できます。</p>'}
  <h3>集計コード（専門員へ提出）</h3>
  <div class="card"><p class="small">学習の記録を匿名のコードにします。氏名は入りません。専門員がまとめて集計し、みんなが苦手な所を研修に生かします。</p>
  <label class="small">所属（任意）</label><input id="org" type="text" value="${esc(S.profile.org)}" placeholder="例：〇〇農業振興事務所">
  <label class="small">経験年数（任意）</label><select id="yrs">${SH.YEARS.map(([v, l]) => `<option value="${v}" ${S.profile.y === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <button class="btn pri block" id="mk" style="margin-top:8px">コードを作る</button><div id="codeOut"></div></div>
  <div class="card"><b>専門員の方へ</b><p class="small" style="margin:4px 0 8px">集まったコードはこちらで集計します。校閲用の一覧もここから開けます。</p>
  <div class="row"><a class="btn" href="admin.html">📊 集計ページ</a><a class="btn" href="review.html">📝 校閲用一覧</a></div></div>
  <details class="no-print" style="margin-top:16px"><summary>記録を消す</summary><button class="btn block" id="wipe">この端末の学習記録をすべて消す</button></details>`;
  $view.querySelectorAll('[data-memo]').forEach(el => el.onchange = () => { S.take[+el.dataset.memo].memo = el.value; save(); });
  $view.querySelectorAll('[data-done]').forEach(b => b.onclick = () => { const t = S.take[+b.dataset.done]; t.done = !t.done; save(); viewRec(); });
  $view.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { S.take.splice(+b.dataset.del, 1); save(); viewRec(); });
  $view.querySelectorAll('[data-udel]').forEach(b => b.onclick = () => { S.unk.splice(+b.dataset.udel, 1); save(); viewRec(); });
  document.getElementById('org').onchange = e => { S.profile.org = e.target.value.slice(0, 40); save(); };
  document.getElementById('yrs').onchange = e => { S.profile.y = e.target.value; save(); };
  document.getElementById('mk').onclick = makeCode;
  document.getElementById('wipe').onclick = () => {
    const b = document.getElementById('wipe'); if (b.dataset.arm !== '1') { b.dataset.t = b.textContent; b.dataset.arm = '1'; b.textContent = 'もう一度押すと、すべて消します'; setTimeout(() => { b.dataset.arm = ''; b.textContent = b.dataset.t || b.textContent; }, 4000); return; }
    { S = blank(); save(); viewRec(); toast('消しました'); }
  };
}
async function makeCode() {
  const q = {};
  Object.entries(S.quiz).forEach(([id, s]) => { q[id] = [s.n, s.c]; });
  const payload = { v: 1, d: SH.today(), o: S.profile.org || '', y: S.profile.y || '', q, u: S.unk.map(u => u.t).slice(-50), t: S.take.length, s: S.sessions.length, st: S.stage || 0, g: S.games || {}, f: window.FARM ? FARM.summary() : null, k: window.KENTEI_UI ? KENTEI_UI.summary() : null };
  const code = await SH.encode(payload);
  const out = document.getElementById('codeOut');
  let qr = '';
  try { if (typeof qrcode === 'function') { const qq = qrcode(0, 'L'); qq.addData(code); qq.make(); qr = `<div style="background:#fff;padding:8px;border-radius:8px;margin-top:8px;text-align:center">${qq.createSvgTag({ cellSize: 3, margin: 2, scalable: true })}</div><p class="muted small">専門員の端末で読み取るか、下のコードをコピーして送ってください。</p>`; } } catch (e) { qr = ''; }
  out.innerHTML = qr + `<div class="code" style="margin-top:8px">${esc(code)}</div><div class="row" style="margin-top:6px"><button class="btn" id="cpc">コピー</button>${navigator.share ? '<button class="btn" id="shc">送る</button>' : ''}</div>`;
  document.getElementById('cpc').onclick = () => copy(code);
  const sh = document.getElementById('shc');
  if (sh) sh.onclick = () => navigator.share({ title: '牛指導マスター集計コード', text: code }).catch(() => {});
}

/* ================= ミニゲーム ================= */
let G = null;
function gameDone(id, score, max, correct) {
  S.games = S.games || {};
  const g = S.games[id] || { best: 0, plays: 0 };
  const isBest = score > g.best;
  g.plays++; g.best = Math.max(g.best, score); S.games[id] = g;
  S.feed += correct;
  if (window.FARM) FARM.onGame(correct);
  save();
  return isBest && g.plays > 1;
}
function gameResult(title, id, score, max, correct, wrongs) {
  const best = gameDone(id, score, max, correct);
  const msg = best ? '自己ベスト更新です。牛もうれしそうです。' : score >= max * 0.8 ? 'お見事です。現場でもすぐ答えられそうです。' : 'おつかれさまでした。もう一回で確実に覚えられます。';
  $view.innerHTML = `<h2>${esc(title)}</h2><div class="card"><div class="cow">${cowSVG(S.stage || 0)}<div><div class="big">${score}${max ? ' / ' + max : ''}</div><div class="muted small">自己ベスト ${S.games[id].best}・良質粗飼料 ${correct}個を給与</div></div></div><div class="say" style="margin-top:8px">${esc(msg)}</div></div>
  ${wrongs.length ? '<h3>おさらい</h3>' + wrongs.map(w => `<div class="card small">${w}</div>`).join('') : ''}
  <div class="row"><a class="btn pri" href="#learn/g/${id}" id="again">もう1回</a><a class="btn" href="#learn">学ぶへ</a></div>`;
  document.getElementById('again').onclick = e => { e.preventDefault(); G = null; route(); };
}
function viewGame(id, sub, sub2) {
  const GD = D.games;
  if (id === 'price') return gamePrice(GD.price);
  if (id === 'sort') return gameSort(GD.sort);
  if (id === 'time') return gameTime(GD.timing);
  if (id === 'echo' && window.ECHO_GAME) { const fresh = !G || G.id !== 'echo'; G = { id: 'echo' }; return ECHO_GAME.view({ fresh, esc, gameResult, games: () => S.games || {}, stat: o => { S.games.echo = Object.assign(S.games.echo || {}, o); save(); }, end: () => { G = null; } }); }
  if (id === 'weed' && window.WEEDS_UI) { const fresh = !G || G.id !== 'weed'; G = { id: 'weed' }; return WEEDS_UI.quiz({ fresh, gameResult, end: () => { G = null; } }); }
  if (id === 'machine' && window.MACHINE_GAME) { const fresh = !G || G.id !== 'machine'; G = { id: 'machine' }; return MACHINE_GAME.view({ fresh, zukan: sub === 'zukan', item: sub === 'zukan' ? sub2 || null : null, esc, gameResult, games: () => S.games || {}, data: () => D, owned: () => (window.FARM && FARM.ownedMachines ? FARM.ownedMachines() : []), end: () => { G = null; } }); }
  location.hash = '#learn';
}
function gamePrice(items) {
  if (!G || G.id !== 'price') G = { id: 'price', qs: shuffle(items).slice(0, 5), i: 0, score: 0, ok: 0, wr: [], shown: false, v: null };
  const it = G.qs[G.i];
  if (G.v === null) G.v = Math.round(it.max / 2 / it.step) * it.step;
  const diff = Math.abs(G.v - it.a) / it.step;
  const pts = diff === 0 ? 100 : diff <= 1 ? 70 : diff <= 3 ? 30 : 0;
  $view.innerHTML = `<div class="progress">単価あて ${G.i + 1} / ${G.qs.length}　<span class="badge b-fy">${esc(it.fy)}</span>　得点 ${G.score}</div>
  <div class="card"><p class="q" style="font-size:17px">${esc(it.q)}</p>
  <div class="big" style="text-align:center" id="pv">${G.v.toLocaleString()}円</div>
  <input type="range" id="pr" min="0" max="${it.max}" step="${it.step}" value="${G.v}" style="width:100%;height:44px" ${G.shown ? 'disabled' : ''}>
  <div class="row small muted"><span style="flex:1">0</span><span>${it.max.toLocaleString()}円</span></div>
  ${G.shown ? `<div class="say">${pts === 100 ? 'ぴったり！' : pts ? '惜しい！' : '正解は…'} <b>${it.a.toLocaleString()}円</b>（+${pts}点）</div><a class="small" href="#ask/c/${it.qa}">カードを開く</a>` : ''}</div>
  <button class="btn pri block" id="go">${G.shown ? (G.i + 1 < G.qs.length ? '次へ' : '結果を見る') : 'これで決定'}</button>`;
  const r = document.getElementById('pr');
  r.oninput = () => { G.v = Number(r.value); document.getElementById('pv').textContent = G.v.toLocaleString() + '円'; };
  document.getElementById('go').onclick = () => {
    if (!G.shown) {
      const d2 = Math.abs(G.v - it.a) / it.step; const p = d2 === 0 ? 100 : d2 <= 1 ? 70 : d2 <= 3 ? 30 : 0;
      G.score += p; if (p === 100) G.ok++; else G.wr.push(`${esc(it.q)}<br>正解：<b>${it.a.toLocaleString()}円</b>（あなた：${G.v.toLocaleString()}円）`);
      G.shown = true; viewGame('price');
    } else if (G.i + 1 < G.qs.length) { G.i++; G.shown = false; G.v = null; viewGame('price'); }
    else { const g = G; G = null; gameResult('単価あて', 'price', g.score, g.qs.length * 100, g.ok, g.wr); }
  };
}
function gameSort(items) {
  if (!G || G.id !== 'sort') G = { id: 'sort', qs: shuffle(items).slice(0, 10), i: 0, ok: 0, wr: [], shown: null };
  const it = G.qs[G.i];
  $view.innerHTML = `<div class="progress">仕分け ${G.i + 1} / ${G.qs.length}　正解 ${G.ok}</div>
  <p class="muted small">対象になる？ ならない？ 左右にスワイプ、またはボタンで。</p>
  <div class="card" id="sw" style="min-height:150px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:18px;font-weight:700;touch-action:pan-y;transition:transform .15s">${esc(it.t)}</div>
  ${G.shown !== null ? `<div class="say">${G.shown === it.ok ? '⭕ 正解' : '❌ 不正解'}：${it.ok ? '対象' : '対象外'}。${esc(it.ex)}</div><a class="small" href="#ask/c/${it.qa}">カードを開く</a>
  <button class="btn pri block" id="nx" style="margin-top:8px">${G.i + 1 < G.qs.length ? '次へ' : '結果を見る'}</button>`
  : `<div class="grid2"><button class="btn" id="ng" style="min-height:60px">← 対象外</button><button class="btn pri" id="ok" style="min-height:60px">対象 →</button></div>`}`;
  const judge = v => { if (G.shown !== null) return; G.shown = v; if (v === it.ok) G.ok++; else G.wr.push(`${esc(it.t)}<br>正解：<b>${it.ok ? '対象' : '対象外'}</b>。${esc(it.ex)}`); viewGame('sort'); };
  const ok = document.getElementById('ok'); if (ok) { ok.onclick = () => judge(true); document.getElementById('ng').onclick = () => judge(false); }
  const nx = document.getElementById('nx');
  if (nx) nx.onclick = () => { if (G.i + 1 < G.qs.length) { G.i++; G.shown = null; viewGame('sort'); } else { const g = G; G = null; gameResult('仕分け', 'sort', g.ok, g.qs.length, g.ok, g.wr); } };
  const sw = document.getElementById('sw'); let x0 = null;
  sw.onpointerdown = e => { x0 = e.clientX; };
  sw.onpointermove = e => { if (x0 !== null && G.shown === null) sw.style.transform = `translateX(${e.clientX - x0}px) rotate(${(e.clientX - x0) / 30}deg)`; };
  sw.onpointerup = sw.onpointercancel = e => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; sw.style.transform = ''; if (Math.abs(dx) > 70) judge(dx > 0); };
}
function gameTime(items) {
  if (!G || G.id !== 'time') {
    G = { id: 'time', pool: shuffle(items), i: 0, ok: 0, n: 0, wr: [], end: Date.now() + 60000, lock: false };
    clearInterval(gameTime.t);
    gameTime.t = setInterval(() => {
      if (!G || G.id !== 'time' || !location.hash.startsWith('#learn/g/time')) { clearInterval(gameTime.t); return; }
      const left = Math.max(0, Math.ceil((G.end - Date.now()) / 1000));
      const el = document.getElementById('left'); if (el) el.textContent = left;
      if (left <= 0) { clearInterval(gameTime.t); const g = G; G = null; gameResult('適期あて60秒', 'time', g.ok, 0, g.ok, g.wr.slice(0, 8)); }
    }, 250);
  }
  const it = G.pool[G.i % G.pool.length];
  if (!it.order || G.lastI !== G.i) { it.order = shuffle(it.c.map((_, k) => k)); G.lastI = G.i; }
  $view.innerHTML = `<div class="progress">適期あて　残り <b id="left">${Math.max(0, Math.ceil((G.end - Date.now()) / 1000))}</b> 秒　正解 ${G.ok}</div>
  <div class="card"><div class="muted small">収穫・刈取りの適期は？</div><p class="q" style="font-size:19px">${esc(it.q)}</p>
  ${it.order.map(k => `<button class="btn opt" data-k="${k}">${esc(it.c[k])}</button>`).join('')}</div>`;
  $view.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    if (G.lock) return; const k = +b.dataset.k; G.n++;
    if (k === it.a) { G.ok++; b.classList.add('ok'); }
    else { b.classList.add('ng'); $view.querySelector(`[data-k="${it.a}"]`).classList.add('ok'); if (!G.wr.some(w => w.includes(it.q))) G.wr.push(`${esc(it.q)}：<b>${esc(it.c[it.a])}</b> <a href="#ask/c/${it.qa}">カード</a>`); }
    G.lock = true;
    setTimeout(() => { if (!G) return; G.lock = false; G.i++; viewGame('time'); }, k === it.a ? 350 : 900);
  });
}

/* ================= このアプリについて（免責・基準日） ================= */
function viewAbout(gate) {
  const M = D.meta;
  document.querySelectorAll('.tabs a').forEach(a => a.classList.remove('on'));
  $view.innerHTML = `${gate ? '' : '<a class="back" href="#farm">← 戻る</a>'}
  <h2>${gate ? 'ご利用の前に' : 'このアプリについて'}</h2>
  <div class="card"><h3 style="margin-top:0">免責事項</h3><ul class="dots">${M.disclaimer.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
  <div class="card"><h3 style="margin-top:0">情報の基準日：${esc(M.asOf)}</h3>
  <div class="tw"><table>${M.basis.map(b => { const so = b.src && srcById(b.src); return `<tr><th style="width:38%">${esc(b.label)}</th><td>${esc(b.asOf)}${so ? `<br><a class="small" href="${esc(so.url)}" target="_blank" rel="noopener">原典</a>` : ''}</td></tr>`; }).join('')}</table></div>
  <p class="muted small">版 ${esc(M.version)}。出典ごとの確認日は「資料」タブに表示しています。</p></div>
  <div class="card"><h3 style="margin-top:0">サーバーに送る情報</h3><ul class="dots">
    <li>農場の交流（提携・牛の預け合い・プレゼント）のため、牧場ID・牧場名・牧場Lv・称号を送ります。牧場名に本名や所属は入れないでください。</li>
    <li>「お隣さん（いちマス）」を使うとき、お隣さんの表示のため、牧場ID・牧場名・牧場Lv・称号と公開鍵を、いちご指導マスター（いちマス）のサーバーに送ります。牛や学習の記録は送りません。</li>
    <li>引き継ぎに失敗したときに戻せるよう、牧場と学習の記録の控えを送ります。</li>
    <li>サービスの向上とアプリの改善のため、利用状況の統計的なデータを、個人が特定できない形で送ります。</li></ul></div>
  ${gate ? '<button class="btn pri block" id="agree">内容を確認しました。使い始める</button>' : `<p class="muted small">同意日：${esc(S.agreed)}</p><p class="small"><a href="review.html">校閲用一覧</a>・<a href="admin.html">集計（専門員向け）</a></p>`}`;
  const a = document.getElementById('agree');
  if (a) a.onclick = () => { S.agreed = SH.today(); save(); if (!location.hash || location.hash === '#about') location.hash = '#farm'; else route(); };
}

/* ================= 経営シミュレーション ================= */
const SIM_CROPS = [
  { id: 'wcs', key: 'wcs', label: 'WCS用稲', unit: 'ロール' },
  { id: 'corn', key: 'corn', label: '青刈りとうもろこし', unit: 'kg' },
  { id: 'annual', key: 'annual', label: 'イタリアン・ソルガム等（毎年播種）', unit: 'kg' },
  { id: 'perSown', key: 'perennial', label: '多年生牧草（播種する年）', unit: 'kg' },
  { id: 'perHarv', key: 'perennial', label: '多年生牧草（収穫のみの年）', unit: 'kg' },
  { id: 'feedrice', key: 'feedrice', label: '飼料用米（多収品種・標準単価）', unit: 'kg' }
];
// 仮置き単価（円/10a）。R8は公表単価、R9は予算案（農水省 2026-12-25公表。標準の収量の単価、High は多収など）。県の分は未公表のためR8を据え置き
const HIGH_KEY = { wcs: 'wcsHigh', corn: 'cornHigh', annual: 'annualHigh', perSown: 'perHigh', perHarv: 'perHigh', feedrice: 'feedriceHigh' };
const SIM_RATES = {
  R8: { wcs: 80000, corn: 35000, annual: 35000, perSown: 35000, perHarv: 10000, feedrice: 80000, prefWcs: 1000, prefRice: 3000, prefLocal: 2000 },
  R9: { wcs: 80000, wcsHigh: 90000, corn: 35000, cornHigh: 40000, annual: 35000, annualHigh: 40000, perSown: 10000, perHarv: 10000, perHigh: 11500, feedrice: 80000, feedriceHigh: 90000, prefWcs: 1000, prefRice: 3000, prefLocal: 2000 }
};
const RATE_LABEL = { wcs: 'WCS用稲', wcsHigh: 'WCS用稲（基準単収1.5倍以上）', corn: '青刈りとうもろこし', cornHigh: '青刈りとうもろこし（1.5倍以上）', annual: 'イタリアン・ソルガム等', annualHigh: 'イタリアン・ソルガム等（1.5倍以上）', perSown: '多年生牧草（播種年）', perHarv: '多年生牧草（収穫のみ）', perHigh: '多年生牧草（1.5倍以上）', feedrice: '飼料用米（多収）', feedriceHigh: '飼料用米（多収・チャレンジ支援あり）', prefWcs: '県産地交付金：WCS用稲', prefRice: '県産地交付金：飼料用米', prefLocal: '県産地交付金：地域内流通' };
const RATE_NOTE = { R8: '令和8年度の公表単価', R9: '令和9年度の予算案（農水省 2026-12-25公表）。標準の収量の単価で、基準単収の2/3未満なら下がり、1/2未満は原則なし。県の分は未公表のためR8を仮置き' };
const COSTS = [['seed', '種苗'], ['fert', '肥料・堆肥'], ['chem', '農薬'], ['work', '作業委託・機械'], ['other', 'その他']];
function simInit() {
  if (!S.sim) S.sim = { year: 'R8', city: '', rates: {}, lines: [simLine('wcs')] };
  return S.sim;
}
function simLine(crop) { return { crop, area: 100, pos: 'main', qty: '', price: '', eff: true, local: false, high: false, muni: [], cost: {} }; }
/* 試算に使う数：数でないもの・負の数・けた外れに大きい数（Infinityになる入力など）は 0〜10億に収める（結果が NaN にならないように） */
const simNum = v => { const n = Number(v); return Number.isFinite(n) ? Math.min(Math.max(n, 0), 1e9) : (n === Infinity ? 1e9 : 0); };
function rate(k) { const sm = S.sim; const o = sm.rates[sm.year] || {}; return simNum(o[k] !== undefined ? o[k] : SIM_RATES[sm.year][k]); }
function muniItems(city) {
  const c = D.muni.cities.find(x => x.name === city);
  const central = c ? c.items.map((it, i) => ({ ...it, uid: 'c' + i, mine: false })) : [];
  const mine = (S.myMuni[city] || []).map((it, i) => ({ ...it, uid: 'm' + i, mine: true }));
  return central.concat(mine);
}
function simCalc(l) {
  const ct = SIM_CROPS.find(c => c.id === l.crop);
  const per10 = {};
  // 戦略作物助成は基幹作のみ
  per10.national = l.pos === 'main' ? (S.sim.year === 'R9' && l.high && HIGH_KEY[l.crop] ? rate(HIGH_KEY[l.crop]) : rate(l.crop)) : 0;
  let pref = 0;
  if (l.pos === 'main' && l.eff && l.crop === 'wcs') pref += rate('prefWcs');
  if (l.pos === 'main' && l.eff && l.crop === 'feedrice') pref += rate('prefRice');
  if (l.pos === 'main' && l.local && l.crop === 'feedrice') pref += rate('prefLocal');
  per10.pref = pref;
  per10.muni = muniItems(S.sim.city).filter(it => l.muni.includes(it.uid) && (it.crop === 'any' || it.crop === ct.key) && (it.position === 'both' || it.position === l.pos)).reduce((a, it) => a + simNum(it.amount), 0);
  per10.sale = simNum(l.qty) * simNum(l.price);
  per10.cost = COSTS.reduce((a, [k]) => a + simNum(l.cost[k]), 0);
  const f = simNum(l.area) / 10;
  const sub = per10.national + per10.pref + per10.muni;
  return { per10, sub, f, total: { sub: sub * f, sale: per10.sale * f, cost: per10.cost * f, net: (sub + per10.sale - per10.cost) * f } };
}
const yen0 = n => Math.round(n).toLocaleString('ja-JP');
function viewSim() {
  const sm = simInit();
  const city = sm.city; const cityRec = D.muni.cities.find(c => c.name === city);
  const items = muniItems(city);
  const res = sm.lines.map(simCalc);
  const T = res.reduce((a, r) => ({ sub: a.sub + r.total.sub, sale: a.sale + r.total.sale, cost: a.cost + r.total.cost, net: a.net + r.total.net }), { sub: 0, sale: 0, cost: 0, net: 0 });
  const area = sm.lines.reduce((a, l) => a + simNum(l.area), 0);
  const inp = (path, v, ph = '', w = '') => `<input type="text" inputmode="decimal" data-p="${path}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" ${w ? `style="width:${w}"` : ''}>`;
  $view.innerHTML = `<a class="back" href="#sub">← 交付金へ</a><h2>経営シミュレーション</h2>
  ${S.simFrom ? `<div class="card small" style="border:2px solid var(--amber)"><b>📞 相談の条件を読み込みました</b><br>「${esc(S.simFrom.q)}」${S.simFrom.note ? `<br>${esc(S.simFrom.note)}` : ''}<div class="row" style="margin-top:6px"><button class="btn" id="simBack">元の入力に戻す</button><button class="btn" id="simKeep">このまま使う</button></div></div>` : ''}
  <div class="notice small">交付対象水田での作付を前提にした試算です。単価は<b>仮置き</b>（${esc(RATE_NOTE[sm.year])}）で、下の「単価の設定」で変えられます。結果は収支を保証するものではありません。</div>
  <div class="card">
    <label class="small">単価の基準</label>
    <div class="chips">${['R8', 'R9'].map(y => `<button class="chip ${sm.year === y ? 'on' : ''}" data-year="${y}">${y === 'R8' ? '令和8年度' : '令和9年度（予算案）'}</button>`).join('')}</div>
    <label class="small" for="city">市町（産地交付金の上乗せ）</label>
    <select id="city"><option value="">市町の上乗せを入れない</option>${D.muni.cities.map(c => `<option ${c.name === city ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    ${city ? `<p class="small">${cityRec && cityRec.status === 'confirmed' ? `<span class="badge b-ok">確認済 ${esc(cityRec.checked)}</span>${cityRec.src ? `<a href="${esc(cityRec.src)}" target="_blank" rel="noopener">根拠</a>` : ''}` : '<span class="badge b-draft">未確認</span>この市町の単価はまだ登録されていません。確認した単価を下で入力できます（この端末のみ）。'}</p>
    <details ${items.length ? '' : 'open'}><summary>${esc(city)}の単価を入力する</summary>
      ${(S.myMuni[city] || []).map((it, i) => `<div class="row small" style="align-items:center;margin:4px 0"><span style="flex:1">${esc(it.use)}（${esc(SIM_KEYLABEL[it.crop])}・${it.position === 'main' ? '基幹作' : it.position === 'second' ? '二毛作' : '両方'}）${yen0(it.amount)}円/10a</span><button class="btn" data-mdel="${i}">削除</button></div>`).join('')}
      <input type="text" id="mu-use" placeholder="使途名（例：耕畜連携助成・堆肥散布）">
      <div class="grid2" style="margin-top:6px"><select id="mu-crop">${Object.entries(SIM_KEYLABEL).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
      <select id="mu-pos"><option value="both">基幹作・二毛作とも</option><option value="main">基幹作</option><option value="second">二毛作</option></select></div>
      <div class="grid2" style="margin-top:6px"><input type="text" id="mu-amt" inputmode="numeric" placeholder="単価 円/10a"><button class="btn" id="mu-add">追加</button></div>
      <p class="muted small">確認した資料名と年度をメモしておくと、後で専門員がデータに登録できます。共通データへの登録は data/municipal.json に行います。</p>
    </details>` : ''}
  </div>
  ${sm.lines.map((l, i) => { const r = res[i]; const ct = SIM_CROPS.find(c => c.id === l.crop); const ok = items.filter(it => (it.crop === 'any' || it.crop === ct.key) && (it.position === 'both' || it.position === l.pos));
    return `<div class="card"><div class="row" style="align-items:center"><b style="flex:1">作付 ${i + 1}</b>${sm.lines.length > 1 ? `<button class="btn" data-ldel="${i}">削除</button>` : ''}</div>
    <select data-p="lines.${i}.crop">${SIM_CROPS.map(c => `<option value="${c.id}" ${c.id === l.crop ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select>
    <div class="grid2" style="margin-top:6px"><div><label class="small">面積（a）</label>${inp(`lines.${i}.area`, l.area)}</div>
    <div><label class="small">作期</label><select data-p="lines.${i}.pos"><option value="main" ${l.pos === 'main' ? 'selected' : ''}>基幹作</option><option value="second" ${l.pos === 'second' ? 'selected' : ''}>二毛作（裏作）</option></select></div></div>
    ${l.crop === 'wcs' || l.crop === 'feedrice' ? `<label class="small" style="display:block;margin-top:6px"><input type="checkbox" data-c="lines.${i}.eff" ${l.eff ? 'checked' : ''}> 生産性向上の取組を1つ以上行う（県産地交付金の要件）</label>` : ''}
    ${l.crop === 'feedrice' ? `<label class="small" style="display:block"><input type="checkbox" data-c="lines.${i}.local" ${l.local ? 'checked' : ''}> 県内の実需者へ供給（地域内流通）</label>` : ''}
    ${sm.year === 'R9' ? `<label class="small" style="display:block"><input type="checkbox" data-c="lines.${i}.high" ${l.high ? 'checked' : ''}> ${l.crop === 'feedrice' ? 'チャレンジ支援の取組も行う（予算案）' : '基準単収の1.5倍以上（予算案）'}</label>` : ''}
    ${ok.length ? `<div class="small" style="margin-top:6px">市町の上乗せ：${ok.map(it => `<label style="display:block"><input type="checkbox" data-m="${i}" value="${it.uid}" ${l.muni.includes(it.uid) ? 'checked' : ''}> ${esc(it.use)} ${yen0(it.amount)}円${it.mine ? '（端末入力）' : ''}</label>`).join('')}</div>` : ''}
    <details><summary>販売額と経費（10a当たり・任意）</summary>
      <div class="grid2"><div><label class="small">数量（${esc(ct.unit)}/10a）</label>${inp(`lines.${i}.qty`, l.qty, '例：20')}</div><div><label class="small">販売単価（円/${esc(ct.unit)}）</label>${inp(`lines.${i}.price`, l.price, '例：0')}</div></div>
      <div class="grid2" style="margin-top:6px">${COSTS.map(([k, lab]) => `<div><label class="small">${lab}（円/10a）</label>${inp(`lines.${i}.cost.${k}`, l.cost[k])}</div>`).join('')}</div>
    </details>
    <div class="tw" style="margin-top:6px"><table class="small"><tr><th></th><th class="num">10a当たり</th><th class="num">この作付</th></tr>
      <tr><td>${sm.year === 'R9' ? '国の助成（向上支払・予算案）' : '戦略作物助成'}</td><td class="num">${yen0(r.per10.national)}</td><td class="num">${yen0(r.per10.national * r.f)}</td></tr>
      <tr><td>県の産地交付金</td><td class="num">${yen0(r.per10.pref)}</td><td class="num">${yen0(r.per10.pref * r.f)}</td></tr>
      <tr><td>市町の上乗せ</td><td class="num">${yen0(r.per10.muni)}</td><td class="num">${yen0(r.per10.muni * r.f)}</td></tr>
      <tr><td>販売額</td><td class="num">${yen0(r.per10.sale)}</td><td class="num">${yen0(r.total.sale)}</td></tr>
      <tr><td>経費</td><td class="num">−${yen0(r.per10.cost)}</td><td class="num">−${yen0(r.total.cost)}</td></tr>
      <tr><td><b>差引</b></td><td class="num"><b>${yen0(r.sub + r.per10.sale - r.per10.cost)}</b></td><td class="num"><b>${yen0(r.total.net)}</b></td></tr></table></div>
    ${l.pos === 'second' ? `<p class="muted small">${sm.year === 'R9' ? '飼料作物の裏作の扱いは、令和9年度の予算案の資料に書かれていないため、国の助成は0円で計算しています。' : '二毛作の裏作は戦略作物助成の対象外です。'}</p>` : ''}</div>`; }).join('')}
  <button class="btn block" id="addLine">＋ 作付を追加</button>
  <h3>合計（${(area / 100).toLocaleString('ja-JP', { maximumFractionDigits: 2 })} ha）</h3>
  <div class="card tw"><table><tr><td>交付金</td><td class="num"><b>${yen0(T.sub)}円</b></td></tr><tr><td>販売額</td><td class="num">${yen0(T.sale)}円</td></tr><tr><td>経費</td><td class="num">−${yen0(T.cost)}円</td></tr>
  <tr><td><b>差引（所得の目安）</b></td><td class="num"><span class="big" style="font-size:22px">${yen0(T.net)}円</span></td></tr></table>
  <p class="muted small">基準：${esc(RATE_NOTE[sm.year])}。情報は${esc(D.meta.asOf)}時点。</p></div>
  <details class="card"><summary>単価の設定（仮置き・円/10a）</summary>
    <p class="muted small">${esc(RATE_NOTE[sm.year])}。確認した単価に書き換えると、この端末に保存されます。</p>
    ${Object.keys(SIM_RATES[sm.year]).map(k => `<div class="meter" style="grid-template-columns:1fr 7em"><span class="small">${esc(RATE_LABEL[k])}</span><input type="text" inputmode="numeric" data-rate="${k}" value="${rate(k)}"></div>`).join('')}
    <button class="btn block" id="rreset">初期値に戻す</button></details>
  <button class="btn block" id="cpSim" style="margin-top:8px">結果をコピー</button>
  <p class="muted small">${esc(D.sub.disclaimer)}</p>`;
  const set = (path, v) => { const ks = path.split('.'); let o = sm; ks.slice(0, -1).forEach(k => { o = o[k]; }); o[ks.at(-1)] = v; };
  $view.querySelectorAll('[data-p]').forEach(el => el.onchange = () => { set(el.dataset.p, el.value); save(); keepScroll(viewSim); });
  $view.querySelectorAll('[data-c]').forEach(el => el.onchange = () => { set(el.dataset.c, el.checked); save(); keepScroll(viewSim); });
  $view.querySelectorAll('[data-m]').forEach(el => el.onchange = () => { const l = sm.lines[+el.dataset.m]; l.muni = el.checked ? [...l.muni, el.value] : l.muni.filter(x => x !== el.value); save(); keepScroll(viewSim); });
  $view.querySelectorAll('[data-year]').forEach(b => b.onclick = () => { sm.year = b.dataset.year; save(); keepScroll(viewSim); });
  $view.querySelectorAll('[data-ldel]').forEach(b => b.onclick = () => { sm.lines.splice(+b.dataset.ldel, 1); save(); keepScroll(viewSim); });
  $view.querySelectorAll('[data-rate]').forEach(el => el.onchange = () => { const v = Number(el.value.replace(/[^\d.]/g, '')); sm.rates[sm.year] = sm.rates[sm.year] || {}; if (!isNaN(v)) sm.rates[sm.year][el.dataset.rate] = v; save(); keepScroll(viewSim); });
  $view.querySelectorAll('[data-mdel]').forEach(b => b.onclick = () => { S.myMuni[city].splice(+b.dataset.mdel, 1); sm.lines.forEach(l => { l.muni = []; }); save(); keepScroll(viewSim); });
  document.getElementById('city').onchange = e => { sm.city = e.target.value; sm.lines.forEach(l => { l.muni = []; }); save(); keepScroll(viewSim); };
  const sb = document.getElementById('simBack'); if (sb) sb.onclick = () => { S.sim = S.simPrev || null; delete S.simPrev; delete S.simFrom; save(); viewSim(); };
  const sk = document.getElementById('simKeep'); if (sk) sk.onclick = () => { delete S.simPrev; delete S.simFrom; save(); viewSim(); };
  document.getElementById('addLine').onclick = () => { sm.lines.push(simLine('corn')); save(); keepScroll(viewSim); };
  document.getElementById('rreset').onclick = () => { sm.rates[sm.year] = {}; save(); keepScroll(viewSim); };
  const add = document.getElementById('mu-add');
  if (add) add.onclick = () => {
    const use = document.getElementById('mu-use').value.trim(); const amt = Number(document.getElementById('mu-amt').value.replace(/[^\d]/g, ''));
    if (!use || !amt) { toast('使途名と単価を入れてください'); return; }
    (S.myMuni[city] = S.myMuni[city] || []).push({ use, crop: document.getElementById('mu-crop').value, position: document.getElementById('mu-pos').value, amount: amt, d: SH.today() });
    save(); keepScroll(viewSim); toast('この端末に保存しました');
  };
  document.getElementById('cpSim').onclick = () => {
    const lines = sm.lines.map((l, i) => { const r = res[i]; return `${SIM_CROPS.find(c => c.id === l.crop).label} ${l.area}a（${l.pos === 'main' ? '基幹作' : '二毛作'}）：交付金${yen0(r.total.sub)}円・販売${yen0(r.total.sale)}円・経費${yen0(r.total.cost)}円・差引${yen0(r.total.net)}円`; });
    copy(`【経営シミュレーション（試算）】${city ? city + '・' : ''}${RATE_NOTE[sm.year]}\n${lines.join('\n')}\n合計 差引${yen0(T.net)}円（交付金${yen0(T.sub)}円）\n※仮置き単価による試算。${D.meta.asOf}時点の情報。交付の可否は地域農業再生協議会が判断します。`);
  };
}
/* 農家からの相談（計算型）の条件を、シミュレーションに読み込む。元の入力は控えておき、戻せるようにする */
window.APP_SIM = (sim, q) => {
  if (!S.simFrom) S.simPrev = S.sim ? JSON.parse(JSON.stringify(S.sim)) : null;
  S.sim = { year: sim.year || 'R8', city: '', rates: {}, lines: sim.lines.map(l => Object.assign(simLine(l.crop), l, { cost: Object.assign({}, l.cost || {}), muni: [], qty: l.qty ?? '', price: l.price ?? '' })) };
  S.simFrom = { q: String(q || '').slice(0, 120), note: sim.note || '', d: SH.today() }; save(); location.hash = '#sub/sim';
};
const SIM_KEYLABEL = { any: '飼料作物すべて', wcs: 'WCS用稲', corn: '青刈りとうもろこし', annual: 'イタリアン・ソルガム等', perennial: '多年生牧草', feedrice: '飼料用米' };
function keepScroll(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }

/* ================= ルーター ================= */
function route() {
  const h = (location.hash || '#farm').slice(1).split('/');
  let tab = h[0] || 'farm';
  if (tab === 'rec') { location.replace('#farm/rec'); return; }
  if (!S.agreed && tab !== 'about') { viewAbout(true); return; }
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  window.scrollTo(0, 0);
  researchBar();
  if (tab === 'ask') h[1] === 'c' ? viewCard(h[2]) : viewAsk();
  else if (tab === 'sub') h[1] === 'sim' ? viewSim() : h[1] === 'p' ? viewProgram(h[2]) : h[1] === 'diag' ? viewDiag() : h[1] === 'next' ? viewNext() : viewSub();
  else if (tab === 'lib') h[1] === 'var' ? viewVar() : h[1] === 'sehi' ? viewSehi() : h[1] === 's' ? viewLibSrc(h[2]) : viewLib();
  else if (tab === 'learn') h[1] === 'run' ? viewRun() : h[1] === 'g' ? viewGame(h[2], h[3], h[4]) : h[1] === 'k' ? KENTEI_UI.view(h) : h[1] === 'b' ? BOKI_UI.view(h) : h[1] === 's' ? KOFU_UI.view(h) : h[1] === 'a' ? JUSEI_UI.view(h) : h[1] === 'weeds' ? WEEDS_UI.view(h) : viewLearn();
  else if (tab === 'farm') FARM.view(h);
  else if (tab === 'about') viewAbout(false);
  else viewAsk();
}
function netState() { document.getElementById('net').hidden = online(); }

/* 農場（farm.js）に渡す窓口 */
/* 「調べてから回答する」：相談から調べものに出ている間だけ、上に「回答に戻る」帯を出す。
   関係ない画面（scope の外）に出たら、帯は消して状態も捨てる。 */
let RS = null;
try { RS = JSON.parse(sessionStorage.getItem('shiryo.research') || 'null'); } catch (e) { RS = null; }
const rsKeep = () => { try { RS ? sessionStorage.setItem('shiryo.research', JSON.stringify(RS)) : sessionStorage.removeItem('shiryo.research'); } catch (e) { /* 覚えられない環境 */ } };
function researchBar() {
  const hsh = location.hash || '#farm'; let bar = document.getElementById('rbar');
  if (RS && (hsh === RS.back || !RS.scope.some(s => hsh === s || hsh.startsWith(s + '/')))) { RS = null; rsKeep(); }
  if (!RS) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'rbar'; $view.parentNode.insertBefore(bar, $view); }
  bar.style.top = document.querySelector('.top').offsetHeight + 'px';
  bar.innerHTML = `<a class="btn pri block" href="${esc(RS.back)}">${esc(RS.label)}</a>`;
}
const APP = {
  research(o) { RS = o; rsKeep(); },
  D, S: () => S, save, toast, copy, shuffle, catLabel, legalBox, catCorrect, record, viewRec,
  setAsk(q) { askState.q = q; askState.cat = ''; askState.crop = ''; },
  startCat(cat) { const qs = buildSession('cat', cat); if (!qs.length) { toast('今日の分はすべて解きました'); location.hash = '#learn'; return; } run = { qs, i: 0, ok: 0, start: Date.now(), mode: 'cat' }; location.hash = '#learn/run'; }
};

async function init() {
  try {
    const [qa, sub, src, vr, qz, fe, meta, muni, games, qg, farmCfg, care, assets] = await Promise.all(['qa', 'subsidies', 'sources', 'varieties', 'quiz', 'fertilizer', 'meta', 'municipal', 'games', 'quiz_gen', 'farm', 'care', 'assets'].map(SH.load));
    const qx = await SH.load('quiz_ext').catch(() => ({ cats: [], items: [] }));
    const story = await SH.load('story').catch(() => null);   // ニュース・暮らしのできごと（無い・壊れているときは使わない）
    Object.assign(D, { qa, sub, sources: src.sources, var: vr, quiz: qz, fert: fe, meta, muni, games, farmCfg, care, assets, story });
    D.quiz.items = D.quiz.items.concat(qg.items, qx.items); D.qcats = qx.cats;
  } catch (e) {
    $view.innerHTML = `<p class="empty">データを読み込めませんでした。通信できる場所で一度開いてください。<br><span class="small">${esc(e.message)}</span></p>`;
    return;
  }
  buildIndex();
  FARM.init(APP); KENTEI_UI.init(APP); BOKI_UI.init(APP); KOFU_UI.init(APP); JUSEI_UI.init(APP); WEEDS_UI.init(APP);
  window.addEventListener('hashchange', route);
  window.addEventListener('online', () => { netState(); route(); });
  window.addEventListener('offline', () => { netState(); route(); });
  netState(); document.getElementById('asof').textContent = D.meta.asOf; route();
  /* 読み直しボタン：ホーム画面に追加したアプリには更新の操作がないため。記録（端末の保存領域）には触れず、保存してから最新の内容を読み直す。
     つながらないときは何もしない（読み直すと古い内容も開けなくなるおそれがあるため、保存済みの内容は消さない）。 */
  /* 上へ戻るボタン：画面2つ分以上スクロールする長いページで、少し下へ進んだら右下に出す */
  const tb = document.createElement('button'); tb.id = 'topBtn'; tb.type = 'button'; tb.hidden = true; tb.setAttribute('aria-label', 'ページのいちばん上へ'); tb.textContent = '↑'; document.body.appendChild(tb);
  tb.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  let tbT = 0; const tbCheck = () => { tbT = 0; const vh = window.innerHeight, sh = document.documentElement.scrollHeight; tb.hidden = !((sh - vh) >= vh * 2 && window.scrollY > vh * 0.6); };
  window.addEventListener('scroll', () => { if (!tbT) tbT = requestAnimationFrame(tbCheck); }, { passive: true });
  window.addEventListener('hashchange', () => setTimeout(tbCheck, 300));
  const rb = document.getElementById('reloadBtn');
  if (rb) rb.onclick = async () => {
    if (rb.classList.contains('busy')) return;
    if (!navigator.onLine) { toast('圏外です。電波のある所でもう一度押してください'); return; }
    if (!confirm('最新の内容に読み直します。\n記録は消えません（入力の途中の画面は最初に戻ります）。')) return;
    rb.classList.add('busy'); save();
    try {
      const r = await fetch('sw.js?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0;
      if ('serviceWorker' in navigator) { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update().catch(() => {}); }
    } catch (e) { rb.classList.remove('busy'); toast('つながりませんでした。あとでもう一度押してください'); return; }
    location.reload();
  };
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
    // 新しい版に入れ替わったら一度だけ読み直す
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && navigator.serviceWorker.controller) { reloaded = true; location.reload(); } });
  }
}
init();
})();
