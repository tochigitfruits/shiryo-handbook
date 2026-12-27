// 交付金マスター道場の問題を大量に作り、選択肢の数・重なり・不正な値と、出題の割り当て、画面の採点の流れを検算する
// 使い方: node tools/check_koufukin.js [1問あたりの回数]
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..'); const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const ctx = { window: {}, console, Math }; vm.createContext(ctx);
vm.runInContext(rd('consult_calc.js'), ctx); vm.runInContext(rd('koufukin_q.js'), ctx);
const K = ctx.window.KOFU; const N = Number(process.argv[2] || 300);
const items = ['quiz', 'quiz_gen', 'quiz_ext'].flatMap(n => JSON.parse(rd(`data/${n}.json`)).items); const cards = new Set(JSON.parse(rd('data/qa.json')).cards.map(c => c.id));
const ids = new Set(items.map(q => q.id)); let bad = 0; const ng = (g, m, q) => { bad++; if (bad < 30) console.log('NG', g, m, q ? JSON.stringify(q).slice(0, 400) : ''); };
Object.entries(K.POOL).forEach(([k, l]) => { if (!K.KEYS[k]) ng(k, '肝がない'); l.forEach(id => { if (!ids.has(id)) ng(id, 'クイズにない'); }); });
K.fromPool(items); const uid = new Set(); const n4 = {}; let tot = 0, four = 0;
const sub = JSON.parse(rd('data/subsidies.json')); const tiers = id => sub.programs.find(p => p.id === id).tiers.map(t => t.amounts.join());
const want = ['30000,35000,40000', '70000,80000,90000', '8500,10000,11500']; if (tiers('kojo-shiryo').join('|') !== want.join('|') || tiers('hata-shiryo')[0] !== '1000,1500,2000') ng('R9', '令和9年度の単価が data/subsidies.json とちがう');
K.GEN.forEach(g => {
  if (uid.has(g.id)) ng(g.id, 'idが重複'); uid.add(g.id); if (!K.KEYS[g.key]) ng(g.id, '肝がない');
  let n = 0;
  for (let i = 0; i < N; i++) { const q = g.fn(); tot++;
    const all = [q.q, ...(q.opts || []), ...q.ex].join('\n'); if (/undefined|NaN|null|Infinity|\[object/.test(all)) ng(g.id, '不正な値', q);
    if (q.card && !cards.has(q.card)) ng(g.id, 'カードがない ' + q.card);
    if (q.type === 'n') { if (!(q.ans > 0)) ng(g.id, '答えの数'); four++; continue; }
    if (q.ans < 0 || q.opts[q.ans] == null || new Set(q.opts).size !== q.opts.length || q.opts.length < 3) ng(g.id, '選択肢', q);
    if (q.opts.length === 4) { n++; four++; } }
  n4[g.id] = n / N;
});
for (let i = 0; i < 500; i++) if (K.finalSet(new Set()).length !== 10) ng('final', '10問ない');
const by = {}; K.GEN.forEach(g => { by[g.lv] = (by[g.lv] || 0) + 1; });
console.log('問題の種類', K.GEN.length, 'レベル別', JSON.stringify(by), '4択の割合', (four / tot * 100).toFixed(1) + '%', '4択にならないことがある', Object.entries(n4).filter(([, v]) => v < 1).map(([k, v]) => `${k}:${Math.round(v * 100)}%`).join(' '));
console.log(bad ? `NG ${bad}件` : 'OK'); process.exit(bad ? 1 : 0);
