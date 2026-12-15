/* ニュース・暮らしのできごと・やる気（STORY_DESIGN.md）
   farm.js が init で STORY.bind(フック) を呼ぶ。内容は data/story.json（tools/build_story.py が作る）。
   保存は f.st。子ども用（KIDS）と、data/story.json が無いときは何もしない。 */
'use strict';
window.STORY = (() => {
const esc = s => SH.esc(s);
const V = () => document.getElementById('view');
let H = null;          // farm.js からのフック
let S = null;          // data/story.json
let EV = {};           // id → できごと
let rng = null;        // テスト用に固定できる乱数
const rnd = () => (rng ? rng() : Math.random());
const ri = v => Array.isArray(v) ? v[0] + Math.floor(rnd() * (v[1] - v[0] + 1)) : (v || 0);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const CAT_EMO = { world: '🌏', industry: '🏭', policy: '🏛️', weather: '🌦️', local: '🏘️', tech: '🔬', disaster: '⚠️', money: '💴',
  child: '🧒', spouse: '👪', parents: '👴', neighbor: '🏡', joy: '🎉', trouble: '⚠️', politics: '🗳️', town: '🏘️', self: '🙂' };
const FARM_KEYS = ['contrib', 'lp', 'lpLv', 'fam', 'gw', 'feedPrice', 'milkPrice', 'milk', 'rough', 'conc', 'roughQ', 'fieldQ', 'helperDays', 'coat', 'hoof'];
const MOD_LABEL = { fuel: '圃場作業の委託料・燃料代', shopPrice: '設備・機械の購入費', subsidy: '補助金の額', calfPrice: '子牛の売値' };

function bind(h) {
  H = h; S = null; EV = {};
  const d = h.D && h.D.story;
  if (d && d.cfg && Array.isArray(d.events)) { S = d; S.tests = S.tests || {}; S.items = S.items || []; d.events.forEach(e => { EV[e.id] = e; }); }
}
const on = () => !!(H && !H.KIDS && S && H.f && !H.f.dead);
const C = () => S.cfg;
function st() {
  const f = H.f;
  if (!f.st) f.st = {};
  const s = f.st; const c = C();
  const def = { mood: c.mood.start, news: [], queue: [], flags: {}, done: [], seen: [], cool: {}, last: { news: 0, life: 0 }, log: [], relax: {}, streak: 0, mods: {}, sick: 0, cur: null, stats: {} };
  Object.keys(def).forEach(k => { if (s[k] === undefined) s[k] = def[k]; });
  return s;
}
const cd = () => H.f.careDays;
const costOf = o => Math.round((o.cost || 0) + (o.costLv || 0) * H.farmLv());
const emo = e => e.emoji || CAT_EMO[e.cat] || (e.kind === 'news' ? '📰' : '🏠');
const asArr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const fill = t => { const y = statY(); return String(t || '').replace(/\{prepHits\}/g, y.hit).replace(/\{newsN\}/g, y.news); };
function statY() { const s = st(); const y = H.fToday().slice(0, 4); return (s.stats[y] = s.stats[y] || { news: 0, hit: 0 }); }

/* ---------- やる気 ---------- */
function moodLv() { const m = st().mood; return C().mood.cut.filter(x => m >= x).length; }   // 0〜4
function addMood(n) { if (!n) return; const s = st(); s.mood = clamp(Math.round(s.mood + n), 0, 100); }
function moodPic(cls = 'tiny') { const lv = moodLv(); const fk = `mood-f-${lv + 1}`; const useF = st().av === 'f' && H.pic(fk, '', cls, '').startsWith('<img'); return H.pic(useF ? fk : `mood-${lv + 1}`, C().mood.emoji[lv], cls, 'やる気'); }
function milkMult() { if (!on()) return 1; const s = st(); return C().mood.milk[moodLv()] * (s.sick > cd() ? C().selfSickMilk : 1); }
const accFactor = () => C().mood.acc[moodLv()];
function accW(e) { if (!on()) return 1; return (C().accExisting || []).includes(e.id) ? accFactor() : 1; }
function isAcc(e) {
  if (e.acc) return true;
  const rs = [];
  (e.choices || []).forEach(c => (c.results || []).forEach(r => rs.push(r)));
  if (e.outcome) ['hit', 'miss'].forEach(k => { const o = e.outcome[k]; if (o) { rs.push(o); Object.values(o.byPrep || {}).forEach(x => rs.push(x)); } });
  return rs.some(r => r.tag === 'accident');
}
function onAnswer(ok) {
  if (!on()) return; const s = st(); const M = C().mood;
  if (!ok) { s.streak = 0; return; }
  s.streak++;
  if (s.streak % M.streakN) return;
  const t = H.today(); if (!s.qday || s.qday.d !== t) s.qday = { d: t, n: 0 };
  const up = Math.min(M.streakUp, M.streakDay - s.qday.n); if (up <= 0) return;
  s.qday.n += up; addMood(up);
}
function bump(kind) { if (!on()) return; const v = C().mood[kind]; if (v) addMood(v); }
/* やる気を1段階上げる（提携牧場からの栄養ドリンク）。次の段階の下限まで、少なくとも半段階ぶん */
function moodUp() { if (!on()) return false; const s = st(); const cut = C().mood.cut; const nx = cut[moodLv()]; const half = cut.length > 1 ? Math.round((cut[1] - cut[0]) / 2) : 10; addMood(nx != null ? Math.max(half, nx - s.mood) : half); return true; }
/* 実際の日が変わったとき（病気の手当て中は1日ごとにやる気が下がる） */
function tick() {
  if (!on()) return; const s = st(); const t = H.today();
  if (H.f.ail && s.ailD !== t) { s.ailD = t; addMood(C().mood.ail); H.A.save(); }
}
/* 毎日のお世話のたびに（55へ1ずつ戻る） */
function day() {
  if (!on()) return; const s = st(); const M = C().mood;
  if (s.mood > M.rest) s.mood = Math.max(M.rest, s.mood - M.drift); else if (s.mood < M.rest) s.mood = Math.min(M.rest, s.mood + M.drift);
}

/* ---------- 倍率（farm.js の計算に効かせる） ---------- */
function mult(k) { if (!on()) return 1; const m = st().mods[k]; return m && cd() < m.until ? m.mult : 1; }
function helperOff() { if (!on()) return false; const m = st().mods.helperOff; return !!(m && cd() < m.until); }

/* ---------- 条件と抽選 ---------- */
function flagOk(e) {
  const fl = st().flags;
  if (asArr(e.needFlag).some(x => !fl[x])) return false;
  if (asArr(e.notFlag).some(x => fl[x])) return false;
  return true;
}
function condOk(e) {
  const f = H.f; const s = st(); const m = H.mon(H.fToday());
  if (e.m && !e.m.includes(m)) return false;
  if (e.needLv && H.farmLv() < e.needLv) return false;
  if (e.need && asArr(e.need).some(k => !f.fac[k])) return false;
  if (e.needItem && !H.hasItem(e.needItem)) return false;
  if (!flagOk(e)) return false;
  if (e.once && s.done.includes(e.id)) return false;
  const cool = e.cool != null ? e.cool : C()[e.kind].cool;
  if (s.cool[e.id] != null && cd() - s.cool[e.id] < cool) return false;
  if (e.famMin != null && f.ev.fam < e.famMin) return false;
  if (e.famMax != null && f.ev.fam > e.famMax) return false;
  if (e.moodMin != null && s.mood < e.moodMin) return false;
  if (e.moodMax != null && s.mood > e.moodMax) return false;
  return true;
}
function weightOf(e) { const s = st(); return (e.w != null ? e.w : 1) * (s.seen.includes(e.id) ? 1 : C().unseen) * (isAcc(e) ? accFactor() : 1) * Object.entries(e.wFlag || {}).reduce((a, [k, v]) => (s.flags[k] ? a * v : a), 1); }   // wFlag：旗が立っていると重みが何倍か
function pickEv(kind) {
  const list = S.events.filter(e => e.kind === kind && !e.hidden && condOk(e)).map(e => [e, weightOf(e)]).filter(([, w]) => w > 0);
  const tot = list.reduce((a, [, w]) => a + w, 0); if (!tot) return null;
  let r = rnd() * tot; return (list.find(([, w]) => (r -= w) < 0) || list[list.length - 1])[0];
}
function openEv(e, log, extra) {
  const s = st();
  s.cur = Object.assign({ t: e.kind, id: e.id }, extra || {});
  s.cool[e.id] = cd(); if (!s.seen.includes(e.id)) s.seen.push(e.id);
  if (log) log.push(e.kind === 'news' ? '📰 ニュースが届きました。農場の画面で確認してください' : '🏠 暮らしのできごとがありました。農場の画面で確認してください');
}
const busy = () => on() && !!st().cur;
/* ① 期日が来たもの（ニュースの結果・選択の結果・続きのできごと） */
function due(log) {
  if (!on()) return false; const s = st(); const d = cd();
  s.news = s.news.filter(n => EV[n.id]); s.queue = s.queue.filter(q => EV[q.id]);
  const cand = s.news.filter(n => n.at <= d).map(n => ['n', n]).concat(s.queue.filter(q => q.at <= d).map(q => ['q', q]));
  if (!cand.length) return false;
  cand.sort((a, b) => a[1].at - b[1].at);
  const [k, x] = cand[0];
  if (k === 'n') {
    s.news = s.news.filter(n => n !== x);
    s.cur = { t: 'nres', id: x.id, prep: x.prep, label: x.label, ok: x.ok, hit: rnd() < EV[x.id].hit };
    log.push('📰 ニュースのその後が届きました。農場の画面で確認してください');
  } else {
    s.queue = s.queue.filter(q => q !== x);
    if (x.k === 'res') { s.cur = { t: 'res', id: x.id, ch: x.ch, label: x.label, ri: x.ri }; log.push('📮 あの選択の結果が届きました。農場の画面で確認してください'); }
    else openEv(EV[x.id], log, { forced: true });
  }
  return true;
}
/* ③ 新しいニュース ④ 暮らしのできごと */
function draw(log, last, minGap) {
  if (!on() || st().cur) return false;
  const s = st(); const d = cd(); const c = C();
  if (d - last < minGap) return false;
  if (H.farmLv() >= c.news.lv && d - s.last.news >= c.news.gap && s.news.length < c.news.max && rnd() < c.news.p) {
    const e = pickEv('news'); if (e) { openEv(e, log); s.last.news = d; return true; }
  }
  if (d >= c.life.start && d - s.last.life >= c.life.gap && rnd() < c.life.p) {
    const e = pickEv('life'); if (e) { openEv(e, log); s.last.life = d; return true; }
  }
  return false;
}

/* ---------- 効果 ---------- */
function guardUse(tag) {
  if (!tag) return null;
  const it = S.items.find(x => x.use === 'guard' && x.guard === tag && H.hasItem(x.id));
  if (!it) return null;
  H.useItem(it.id); return it;
}
function applyS(eff) {
  const out = []; if (!eff) return out;
  const s = st(); const d = cd();
  const fe = {}; FARM_KEYS.forEach(k => { if (eff[k] != null) fe[k] = eff[k]; });
  if (Object.keys(fe).length) out.push(...H.applyEff(fe));
  if (eff.mood) { addMood(eff.mood); out.push(`やる気 ${eff.mood > 0 ? '+' : '−'}${Math.abs(eff.mood)}`); }
  asArr(eff.item).concat(asArr(eff.items)).forEach(id => { out.push(`「${H.giveItems({ [id]: 1 })}」を手に入れた`); });
  asArr(eff.takeItem).forEach(id => { let n = 0; while (H.useItem(id)) n++; if (n) { const it = S.items.find(x => x.id === id); out.push(`「${it ? it.label : id}」を失った`); } });
  asArr(eff.flag).forEach(x => { s.flags[x] = d || 1; });
  asArr(eff.unflag).forEach(x => { delete s.flags[x]; });
  Object.keys(MOD_LABEL).forEach(k => { const v = eff[k]; if (!v) return;
    s.mods[k] = { mult: v[0], until: d + v[1] };
    const p = Math.round(Math.abs(v[0] - 1) * 100);
    out.push(p ? `${MOD_LABEL[k]}が${p}%${v[0] > 1 ? '上がる' : '下がる'}（お世話${v[1]}日）` : `${MOD_LABEL[k]}は変わらない`); });
  if (eff.helperOff) { const u = d + eff.helperOff; s.mods.helperOff = { until: Math.max(u, (s.mods.helperOff || {}).until || 0) }; out.push(`お世話${eff.helperOff}日の間、酪農ヘルパーを頼めない`); }
  if (eff.ail && !H.f.ail) { H.setAil(H.pickAil(), 1); out.push('牛が体調を崩した（手当てが必要）'); }
  if (eff.selfSick) { s.sick = Math.max(s.sick || 0, d + eff.selfSick); out.push(`自分の体調がすぐれない（お世話${eff.selfSick}日の間、乳量が少し落ちる）`); }
  return out;
}
/* 結果を1つ適用（guard アイテム・next） */
function applyResult(r) {
  const it = guardUse(r.tag);
  const res = { text: fill(r.text), out: [], guard: it ? it.label : null };
  if (!it) res.out = applyS(r.eff);
  if (r.next && EV[r.next]) st().queue.push({ k: 'ev', id: r.next, at: cd() + ri(C().nextDelay) });
  return res;
}
function addLog(o) { const s = st(); s.log.unshift(Object.assign({ d: H.today(), fd: H.fToday() }, o)); s.log = s.log.slice(0, C().logMax || 80); }

/* ---------- 処理（画面と開発用の自動進行で共通） ---------- */
function commitPrep(e, p, ok) {
  const s = st(); const cost = costOf(p);
  if (cost) H.spendF(cost, 'ニュースへの備え');
  const out = ok && p.eff ? applyS(p.eff) : [];
  s.news.push({ id: e.id, prep: p.id, label: p.label, ok, at: cd() + Math.max(1, ri(e.lead)), d: H.today() });
  s.cur = null; statY().news++;
  addLog({ k: 'news', id: e.id, title: e.title, label: p.label, text: ok ? '' : 'テストが不合格で、備えは間に合いませんでした', out });
  H.A.save();
  return { cost, out };
}
function resolveNews(cur) {
  const s = st(); const e = EV[cur.id]; const o = e.outcome[cur.hit ? 'hit' : 'miss'] || { text: '', eff: {} };
  const pid = cur.ok === false ? 'wait' : cur.prep;
  const facK = Object.keys(o.byFac || {}).find(k => H.f.fac[k]);
  const v = (o.byPrep && o.byPrep[pid]) || (facK && o.byFac[facK]) || o;
  const r = applyResult({ text: v.text, eff: v.eff, tag: v.tag });
  if (cur.hit && pid !== 'wait') statY().hit++;
  const ch = e.chain; const nx = typeof ch === 'string' ? ch : ch && ch[cur.hit ? 'hit' : 'miss'];
  if (nx && EV[nx]) s.queue.push({ k: 'ev', id: nx, at: cd() + ri(C().news.chainDelay) });
  s.cur = null;
  addLog({ k: 'nres', id: e.id, title: e.title, label: cur.label, text: r.text, out: r.out, guard: r.guard, hit: cur.hit });
  H.A.save();
  return Object.assign(r, { hit: cur.hit, label: cur.label, failed: cur.ok === false });
}
function pickResult(e, c, pass) {
  const f = H.f; const fl = st().flags;
  const rs = (c.results || []).map((r, i) => [r, i]).filter(([r]) => (r.if == null || (r.if === 'pass') === !!pass) && (!r.ifFlag || asArr(r.ifFlag).every(x => fl[x])) && (!r.ifNotFlag || !asArr(r.ifNotFlag).some(x => fl[x])) && (!r.ifFac || asArr(r.ifFac).some(k => f.fac[k])));
  const tot = rs.reduce((a, [r]) => a + r.p, 0); if (!tot) return null;
  let x = rnd() * tot; return (rs.find(([r]) => (x -= r.p) < 0) || rs[rs.length - 1]);
}
/* 暮らしの選択を確定（費用・選択の中身・テストの合否で結果を選ぶ。即時の結果はここで適用） */
function commitChoice(e, c, pass) {
  const s = st(); const cost = costOf(c);
  if (cost) H.spend(cost, '暮らし');
  const pre = c.eff ? applyS(c.eff) : [];
  const pk = pickResult(e, c, pass);
  let now = null, later = false;
  if (pk) {
    const [r, i] = pk; const dl = ri(r.delay || 0);
    if (dl <= 0) now = applyResult(r);
    else { s.queue.push({ k: 'res', id: e.id, ch: c.id, label: c.label, ri: i, at: cd() + dl }); later = true; }
  }
  if (e.once && !s.done.includes(e.id)) s.done.push(e.id);
  s.cur = null;
  if (c.then && EV[c.then]) { s.cur = { t: EV[c.then].kind, id: c.then, pass, forced: true }; s.cool[c.then] = cd(); if (!s.seen.includes(c.then)) s.seen.push(c.then); }
  addLog({ k: 'life', id: e.id, title: e.title, label: c.label, text: now ? now.text : '', out: pre.concat(now ? now.out : []), guard: now && now.guard });
  H.A.save();
  return { cost, pre, now, later, then: !!(c.then && EV[c.then]) };
}
function resolveRes(cur) {
  const e = EV[cur.id]; const c = (e.choices || []).find(x => x.id === cur.ch); const r = c && c.results && c.results[cur.ri];
  st().cur = null;
  const res = r ? applyResult(r) : { text: '', out: [] };
  addLog({ k: 'res', id: e.id, title: e.title, label: cur.label, text: res.text, out: res.out, guard: res.guard });
  H.A.save();
  return Object.assign(res, { label: cur.label });
}

/* ---------- 画面 ---------- */
const KIND = { news: ['📰 ニュース', 'news'], nres: ['📰 ニュースのその後', 'news'], life: ['🏠 暮らしのできごと', 'life'], res: ['📮 あの選択の結果', 'res'] };
function cardHtml() {
  if (!on()) return '';
  const cur = st().cur; if (!cur || !EV[cur.id]) { if (cur) st().cur = null; return ''; }
  const e = EV[cur.id]; const [lab, cls] = KIND[cur.t] || KIND.life;
  const sub = cur.t === 'nres' || cur.t === 'res' ? `あのとき『${cur.label}』を選びました` : e.text;
  return `<a class="card tap evcard evtop major st-${cls}" href="#farm/story" id="stcard">
    <div class="evhead">${lab}</div>
    <div class="evbody">${H.pic(e.img, emo(e), 'spr md', e.title)}<div><div class="evtitle">${esc(e.title)}</div><div class="small">${esc(fill(sub))}</div></div></div>
    <div class="evgo">タップして開く →</div></a>`;
}
/* お知らせカード（farm.js の全画面カード）用：今届いているカードの中身。key は同じ届き物のあいだ変わらない */
const ANN_HEAD = { news: 'ニュースが入りました：', nres: 'ニュースのその後が届きました：', life: '暮らしのできごとがありました：', res: 'あの選択の結果が届きました：' };
function ann() {
  if (!on()) return null;
  const cur = st().cur; if (!cur || !EV[cur.id]) return null;
  const e = EV[cur.id]; const t = ANN_HEAD[cur.t] ? cur.t : 'life';
  return { key: `st:${cur.t}:${cur.id}:${cur.label || ''}`, kick: (KIND[cur.t] || KIND.life)[0], img: e.img, emoji: emo(e), title: e.title,
    head: ANN_HEAD[t] + e.title, sub: cur.t === 'nres' || cur.t === 'res' ? `あのとき『${cur.label}』を選びました` : fill(e.text), sel: '#stcard' };
}
function moodLine() {
  if (!on()) return ''; const s = st(); const lv = moodLv();
  return `<div class="small" id="stmood">${moodPic()} やる気：${C().mood.labels[lv]}${s.sick > cd() ? '　<span style="color:var(--red)">🤒 体調がすぐれない</span>' : ''}${helperOff() ? '　<span class="muted">ヘルパー休止中</span>' : ''}</div>`;
}
function relaxState(k) {
  const R = C().relax[k]; const s = st(); const last = s.relax[k];
  const left = last == null ? 0 : Math.max(0, R.every - (cd() - last));
  return { R, left, cost: costOf(R) };
}
function homeHtml() {
  if (!on()) return '';
  const s = st();
  const prog = s.news.filter(n => EV[n.id]).map(n => { const e = EV[n.id]; return `<div class="strow">${H.pic(e.img, emo(e), 'tiny', '')} ${esc(e.title)}<span class="muted">：『${esc(n.label)}』</span></div>`; }).join('');
  const rl = Object.keys(C().relax).map(k => { const x = relaxState(k);
    return `<button class="btn" data-relax="${k}" ${x.left ? 'disabled' : ''} style="flex:1;min-width:0;font-size:13px;padding:6px 4px">${esc(x.R.emoji || '')} ${esc(x.R.label)}<br><span class="small">${x.left ? `あと${x.left}日` : x.cost ? `${x.cost}LP` : '費用なし'}</span></button>`; }).join('');
  return `${prog ? `<div class="card small stprog" id="stprog"><b>📰 進行中のニュース</b>${prog}</div>` : ''}
  <div class="card small" id="strelax"><div class="row" style="align-items:center;flex-wrap:nowrap;gap:8px">${moodPic('spr md')}<div><b>🌿 気分転換</b><div class="muted">やる気：${C().mood.labels[moodLv()]}。やる気が低いと乳量が落ち、事故も起きやすくなります。</div></div></div>
  <div class="row" style="flex-wrap:nowrap;margin-top:6px">${rl}</div></div>`;
}
function bindHome() {
  if (!on()) return;
  V().querySelectorAll('[data-relax]').forEach(b => b.onclick = () => relax(b.dataset.relax));
  V().querySelectorAll('[data-av]').forEach(b => b.onclick = () => { st().av = b.dataset.av; H.A.save(); H.home(); });
}
function relax(k) {
  const x = relaxState(k); if (x.left) return; const s = st();
  if (k === 'trip') { location.hash = '#farm/story/trip'; return; }
  if (k === 'izakaya' && x.R.ev && EV[x.R.ev]) {
    if (s.cur || H.f.ev.pending) { H.A.toast('先に、届いているできごとを確認してください'); return; }
    if (x.cost) H.spend(x.cost, '気分転換');
    s.relax[k] = cd(); openEv(EV[x.R.ev], null, { forced: true }); H.A.save(); location.hash = '#farm/story'; return;
  }
  if (x.cost) H.spend(x.cost, '気分転換');
  s.relax[k] = cd(); addMood(x.R.mood || 0);
  addLog({ k: 'relax', title: `気分転換：${x.R.label}`, out: x.R.mood ? [`やる気 +${x.R.mood}`] : [] });
  H.A.save(); H.A.toast(`${x.R.label}でゆっくりしました。やる気が上がりました`); H.home();
}
function viewTrip() {
  const x = relaxState('trip'); if (x.left) { location.hash = '#farm'; return; }
  const fakeE = { id: 'st-trip', type: 'family', title: x.R.label };
  const head = `<div class="card evtop evpage st-life"><div class="evhead">🌿 気分転換</div><div style="text-align:center;padding:10px 14px 12px">${H.pic('trip', x.R.emoji || '🧳', 'spr lg', '')}<div class="evtitle" style="font-size:22px;margin-top:6px">${esc(x.R.label)}</div><p style="margin:6px 0 0">家族と${x.R.away}日ほど出かけます。${x.cost ? `旅費 ${x.cost}LP。` : ''}</p></div></div>`;
  H.awayStep(fakeE, { away: x.R.away }, head, null, note => {
    if (note == null) { location.hash = '#farm'; return; }
    const s = st(); if (x.cost) H.spend(x.cost, '気分転換'); s.relax.trip = cd(); addMood(x.R.mood);
    addLog({ k: 'relax', title: `気分転換：${x.R.label}`, text: note, out: [`やる気 +${x.R.mood}`] }); H.A.save();
    V().innerHTML = H.back() + head + `<div class="card"><p>${esc(note)}</p><p>いい気分転換になりました。</p><p class="small">やる気 +${x.R.mood}</p></div><a class="btn pri block" href="#farm">農場へ</a>`;
  });
}
function headHtml(e, lab, cls, text) {
  return `<div class="card evtop evpage st-${cls}"><div class="evhead">${lab}</div>
  <div style="text-align:center;padding:10px 14px 12px">${H.pic(e.img, emo(e), 'spr lg', e.title)}<div class="evtitle" style="font-size:22px;margin-top:6px">${esc(e.title)}</div><p style="margin:6px 0 0">${esc(fill(text))}</p></div></div>`;
}
const outHtml = r => `${r.guard ? `<p class="say">🛡️ 「${esc(r.guard)}」のおかげで、この被害は防げました。</p>` : ''}${r.out && r.out.length ? `<ul class="stout">${r.out.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : r.guard ? '' : '<p class="small muted">牧場への影響はありませんでした。</p>'}`;
const costHtml = n => n ? `<br><span class="small muted">費用 ${n}LP${(H.f.lp + (H.f.pp || 0)) < n ? '（足りない分はつけになります）' : ''}</span>` : '';
const avail = o => (!o.needFac || asArr(o.needFac).every(k => H.f.fac[k])) && (!o.needItem || H.hasItem(o.needItem));
const toFarm = '<a class="btn pri block" href="#farm" id="stdone">農場へ</a>';

function view(h) {
  if (!on()) { location.hash = '#farm'; return; }
  const sub = h[2] || '';
  if (sub === 'trip') return viewTrip();
  if (sub === 'log') return viewLog();
  return viewCur();
}
function viewCur() {
  const s = st(); const cur = s.cur;
  if (!cur || !EV[cur.id]) { s.cur = null; location.hash = '#farm'; return; }
  const e = EV[cur.id];
  if (cur.t === 'news') return viewNews(e);
  if (cur.t === 'nres') { const r = resolveNews(cur); return viewNewsRes(e, r); }
  if (cur.t === 'res') { const r = resolveRes(cur); V().innerHTML = H.back() + headHtml(e, KIND.res[0], 'res', '') + `<div class="card" id="stres"><p class="small muted">あのとき『${esc(r.label)}』を選びました。</p><p>${esc(r.text)}</p>${outHtml(r)}</div>${toFarm}`; return; }
  return viewLife(e, cur);
}
function viewNews(e) {
  const ps = e.preps.filter(avail);
  V().innerHTML = H.back() + headHtml(e, KIND.news[0], 'news', e.text) + `<div class="card"><p class="small muted">どう備えますか？ どうなったかは、しばらくしてから届きます。</p>
    ${ps.map(p => `<button class="btn opt" data-prep="${esc(p.id)}">${esc(p.label)}${costHtml(costOf(p))}</button>`).join('')}</div>`;
  V().querySelectorAll('[data-prep]').forEach(b => b.onclick = () => {
    const p = e.preps.find(x => x.id === b.dataset.prep);
    const go = ok => { const r = commitPrep(e, p, ok);
      V().innerHTML = H.back() + headHtml(e, KIND.news[0], 'news', e.text) + `<div class="card" id="stprep"><p>『${esc(p.label)}』を選びました。</p>${ok ? '' : '<p class="small">テストに合格できず、備えは間に合いませんでした。</p>'}${r.cost ? `<p class="small">費用 ${r.cost}LP を払いました。</p>` : ''}${r.out.length ? `<p class="small">備えの中身：${r.out.map(esc).join('・')}</p>` : ''}<p class="small muted">どうなったかは、後日「ニュースのその後」で届きます。</p></div>${toFarm}`; };
    if (p.test && S.tests[p.test]) runTest(p.test, go); else go(true);
  });
}
function viewNewsRes(e, r) {
  V().innerHTML = H.back() + headHtml(e, KIND.nres[0], 'news', r.text) + `<div class="card" id="stres"><p class="small muted">あのとき『${esc(r.label)}』を選びました。${r.failed ? '（テストは不合格でした）' : ''}</p>
    <p class="small"><span class="badge ${r.hit ? 'b-prop' : 'b-ok'}">${r.hit ? '心配が現実になりました' : '心配は外れました'}</span></p>${outHtml(r)}</div>${toFarm}`;
}
function viewLife(e, cur) {
  const cs = e.choices.filter(avail);
  const head = headHtml(e, KIND.life[0], 'life', e.text);
  V().innerHTML = H.back() + head + `<div class="card"><p class="small muted">どうしますか？</p>
    ${cs.map(c => `<button class="btn opt" data-ch="${esc(c.id)}">${esc(c.label)}${costHtml(costOf(c))}</button>`).join('')}</div>`;
  V().querySelectorAll('[data-ch]').forEach(b => b.onclick = () => {
    const c = e.choices.find(x => x.id === b.dataset.ch);
    const go = (pass, note) => { const r = commitChoice(e, c, pass); lifeAfter(e, c, r, note); };
    const afterAway = note => { if (c.test && S.tests[c.test]) runTest(c.test, pass => go(pass, note)); else go(cur.pass, note); };
    if (c.away) return H.awayStep({ id: e.id, type: ['child', 'spouse', 'parents'].includes(e.cat) ? 'family' : 'x', title: e.title }, { away: c.away }, head, null, note => { if (note == null) return viewCur(); afterAway(note); });
    afterAway('');
  });
}
function lifeAfter(e, c, r, note) {
  V().innerHTML = H.back() + headHtml(e, KIND.life[0], 'life', e.text) + `<div class="card" id="stlife"><p>『${esc(c.label)}』を選びました。</p>${note ? `<p class="small">${esc(note)}</p>` : ''}${r.cost ? `<p class="small">費用 ${r.cost}LP を払いました。</p>` : ''}
    ${r.now ? `<p>${esc(r.now.text)}</p>${outHtml({ out: r.pre.concat(r.now.out), guard: r.now.guard })}` : r.pre.length ? outHtml({ out: r.pre }) : ''}
    ${r.later ? '<p class="small muted">どうなったかは、しばらくしてから分かります。</p>' : ''}</div>
    ${r.then ? '<button class="btn pri block" id="stnext">続きへ →</button>' : toFarm}`;
  const nx = document.getElementById('stnext'); if (nx) nx.onclick = () => viewCur();
}

/* ---------- テスト ---------- */
let ui = null;
function runTest(tid, cb) {
  const t = S.tests[tid]; let qs;
  if (t.cat) qs = H.A.shuffle(H.D.quiz.items.filter(q => q.cat === t.cat)).slice(0, t.pick).map(q => ({ q, rec: true }));
  else qs = H.A.shuffle(t.qs.slice()).slice(0, t.pick).map(q => ({ q, rec: false }));
  qs.forEach(x => { x.order = H.A.shuffle(x.q.c.map((_, i) => i)); x.pick = null; });
  if (!qs.length) { cb(true); return; }
  ui = { t, qs, i: 0, cb };
  viewTest();
}
function viewTest() {
  const { t, qs, i } = ui; const it = qs[i]; const q = it.q; const done = it.pick !== null;
  V().innerHTML = `<h2>📝 ${esc(t.title)}</h2>${i === 0 && t.intro ? `<div class="card small">${esc(t.intro)}</div>` : ''}<div class="progress">${i + 1} / ${qs.length}</div>
  <div class="card" id="sttest"><p class="q">${esc(q.q)}</p>${it.order.map((oi, k) => `<button class="btn opt ${done && oi === q.a ? 'ok' : ''} ${done && k === it.pick && oi !== q.a ? 'ng' : ''}" data-tk="${k}" ${done ? 'disabled' : ''}>${esc(q.c[oi])}</button>`).join('')}
  ${done ? `<div class="say" style="margin-top:8px">${it.order[it.pick] === q.a ? '⭕ 正解' : '❌ 正解は「' + esc(q.c[q.a]) + '」'}</div><p>${esc(q.ex || '')}</p>` : ''}</div>
  ${done ? `<button class="btn pri block" id="stnx">${i + 1 < qs.length ? '次へ' : '結果を見る'}</button>` : ''}`;
  V().querySelectorAll('[data-tk]').forEach(b => b.onclick = () => {
    if (it.pick !== null) return; it.pick = +b.dataset.tk;
    if (it.rec) { H.A.record(q, it.order[it.pick] === q.a); H.A.save(); }
    viewTest();
  });
  const nx = document.getElementById('stnx'); if (nx) nx.onclick = () => { if (ui.i + 1 < ui.qs.length) { ui.i++; viewTest(); } else testEnd(); };
  window.scrollTo(0, 0);
}
function testEnd() {
  const { t, qs, cb } = ui; const n = qs.filter(x => x.order[x.pick] === x.q.a).length; const pass = n >= Math.min(t.pass, qs.length);
  V().innerHTML = `<h2>📝 ${esc(t.title)}</h2><div class="card" id="stend"><div class="big" style="font-size:28px">${pass ? '🎉 合格' : '不合格'}</div><p class="small">${qs.length}問中${n}問正解（合格は${Math.min(t.pass, qs.length)}問以上）</p></div>
  ${qs.map((x, k) => `<div class="card small"><b>${x.order[x.pick] === x.q.a ? '⭕' : '❌'} ${k + 1}. ${esc(x.q.q)}</b><br>正解：${esc(x.q.c[x.q.a])}<br><span class="muted">${esc(x.q.ex || '')}</span></div>`).join('')}
  <button class="btn pri block" id="stgo">続ける</button>`;
  document.getElementById('stgo').onclick = () => { ui = null; cb(pass); };
  window.scrollTo(0, 0);
}

/* ---------- アイテム・記録 ---------- */
const items = () => (S && H && !H.KIDS ? S.items : []);
const isItem = id => !!(S && S.items.some(x => x.id === id));
function useItem(id) {
  const it = S.items.find(x => x.id === id);
  if (it && it.use === 'ask' && EV[it.ev]) {   // 使うと「何を頼みますか？」の出来事が開く（議員の名刺）
    if (st().cur) return 'いまは別のできごとの対応中です。先にそちらを済ませてください。';
    if (!H.useItem(id)) return '';
    openEv(EV[it.ev], null, { forced: true }); H.A.save(); location.hash = '#farm/story'; return '';
  }
  if (!it || it.use !== 'manual' || !H.useItem(id)) return '';
  const out = applyS(it.eff); addLog({ k: 'item', title: `「${it.label}」を使った`, out }); H.A.save();
  return `「${it.label}」を使いました。${out.join('・')}`;
}
const LOGK = { news: '📰', nres: '📰', life: '🏠', res: '📮', relax: '🌿', item: '🎒' };
function logRow(x) { return `<div class="strow"><span class="muted">${esc(x.d)}</span> ${LOGK[x.k] || ''} ${esc(x.title)}${x.label ? `：『${esc(x.label)}』` : ''}${x.text ? `<br><span class="small">${esc(x.text)}</span>` : ''}${x.guard ? `<br><span class="small">🛡️ 「${esc(x.guard)}」で防いだ</span>` : ''}${x.out && x.out.length ? `<br><span class="small muted">${x.out.map(esc).join('・')}</span>` : ''}</div>`; }
function logHtml() {
  if (!on()) return ''; const L = st().log;
  return `<h3>ニュース・暮らしの記録</h3><div class="card small" id="stlog">${L.slice(0, 8).map(logRow).join('') || '<span class="muted">まだありません</span>'}${L.length > 8 ? '<a href="#farm/story/log">すべて見る →</a>' : ''}</div>`;
}
function viewLog() { V().innerHTML = H.back('#farm/zukan', '図鑑へ') + `<h2>ニュース・暮らしの記録</h2><div class="card small">${st().log.map(logRow).join('') || '<span class="muted">まだありません</span>'}</div>`; }

/* ---------- 開発用：画面なしで今のカードを進める（devSimDay から） ---------- */
function devAuto(o = {}) {
  const got = []; let g = 0;
  while (on() && st().cur && g++ < 8) {
    const cur = st().cur; const e = EV[cur.id]; if (!e) { st().cur = null; break; }
    got.push({ t: cur.t, id: cur.id, forced: !!cur.forced });
    const pass = () => rnd() < (o.pass != null ? o.pass : 0.7);
    if (cur.t === 'news') { const ps = e.preps.filter(avail); const p = ps[Math.floor(rnd() * ps.length)]; commitPrep(e, p, p.test ? pass() : true); }
    else if (cur.t === 'nres') resolveNews(cur);
    else if (cur.t === 'res') resolveRes(cur);
    else { const cs = e.choices.filter(avail); const c = cs[Math.floor(rnd() * cs.length)]; if (c.away) H.spendF(H.helperCost(c.away), 'ヘルパー'); commitChoice(e, c, c.test ? pass() : cur.pass); }
  }
  return got;
}
function setRng(seed) { if (seed == null) { rng = null; return; } let a = seed >>> 0; rng = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

return { bind, on, st: () => (on() ? st() : null), items, isItem, useItem, mult, helperOff, milkMult, accW, onAnswer, bump, moodUp, moodAdd: n => { if (on()) addMood(n); }, tick, day, busy, due, draw,
  cardHtml, ann, moodLine, homeHtml, bindHome, view, logHtml, devAuto, setRng, cfg: () => (S ? S.cfg : null), moodLv: () => (on() ? moodLv() : null), ev: id => EV[id] };
})();
