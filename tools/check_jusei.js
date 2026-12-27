// 人工授精師道場の問題を大量に作り、選択肢の数・重なり・不正な値・正解の目立ち方と、修業試験の割り当てを検算する
// 使い方: node tools/check_jusei.js [1問あたりの回数]
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..'); const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const ctx = { window: {}, console, Math, Date }; vm.createContext(ctx); vm.runInContext(rd('jusei_q.js'), ctx);
const K = ctx.window.JUSEI; const N = Number(process.argv[2] || 300);
const items = ['quiz', 'quiz_gen', 'quiz_ext'].flatMap(n => JSON.parse(rd(`data/${n}.json`)).items); const ids = new Set(items.map(q => q.id));
let bad = 0; const ng = (g, m, q) => { bad++; if (bad < 30) console.log('NG', g, m, q ? JSON.stringify(q).slice(0, 400) : ''); };
Object.entries(K.POOL).forEach(([k, l]) => { if (!K.KEYS[k]) ng(k, '要点がない'); l.forEach(id => { if (!ids.has(id)) ng(id, 'クイズにない'); }); });
const srcs = new Set(JSON.parse(rd('data/sources.json')).sources ? JSON.parse(rd('data/sources.json')).sources.map(s => s.url) : JSON.parse(rd('data/sources.json')).map(s => s.url));
Object.entries(K.SRC).forEach(([k, [t, u]]) => { if (!t || !/^https:\/\//.test(u)) ng(k, '出典の形'); if (!srcs.has(u)) ng(k, 'data/sources.json にない ' + u); });
K.fromPool(items); const uid = new Set(), used = new Set(); let tot = 0, long = 0; const lead = [];
K.GEN.forEach(g => {
  if (uid.has(g.id)) ng(g.id, 'idが重複'); uid.add(g.id); used.add(g.key);
  if (!K.KEYS[g.key]) return ng(g.id, '要点がない'); if (K.KEYS[g.key].lv !== g.lv) ng(g.id, '要点とレベルが合わない');
  let L = 0;
  for (let i = 0; i < N; i++) { const q = g.fn(); tot++;
    if (/undefined|NaN|null|Infinity|\[object/.test([q.q, ...q.opts, ...q.ex].join('\n'))) ng(g.id, '不正な値', q);
    if (q.ans < 0 || q.opts[q.ans] == null || new Set(q.opts).size !== q.opts.length || q.opts.length !== 4) ng(g.id, '選択肢', q);
    if (!q.src || !q.url) ng(g.id, '出典がない'); if (/に当てはまるのは/.test(q.q)) ng(g.id, '答えから問う形');
    const o = q.opts.filter((x, j) => j !== q.ans).map(x => x.length); if (q.opts[q.ans].length > Math.max(...o) * 1.25 + 2) L++; }
  if (L / N > 0.5) lead.push(g.id); long += L;
});
Object.keys(K.KEYS).forEach(k => { if (!used.has(k)) ng(k, '問題のない要点'); });
[8, 13].forEach(l => { for (let i = 0; i < 300; i++) { const s = K.examSet(l, new Set()); if (s.length !== 20 || new Set(s).size !== 20) { ng('exam' + l, '20問ない'); break; } } });
const by = {}; K.GEN.forEach(g => { by[g.lv] = (by[g.lv] || 0) + 1; });
console.log('問題の種類', K.GEN.length, '（新しく作ったもの', K.GEN.filter(g => !g.base).length + '）', 'レベル別', JSON.stringify(by)); console.log('正解だけが目立って長い', (long / tot * 100).toFixed(1) + '%', lead.join(' '));
console.log(bad ? `NG ${bad}件` : 'OK'); process.exit(bad ? 1 : 0);
