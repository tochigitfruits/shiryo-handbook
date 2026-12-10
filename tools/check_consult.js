// 計算型の相談を大量に作り、経営シミュレーション（app.js の simCalc）と同じ結果になるか、選択肢が重ならないかを検算する
// 使い方: node tools/check_consult.js [件数]
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const simSrc = app.slice(app.indexOf('const SIM_CROPS'), app.indexOf('const yen0'));
const ctx = { window: {}, console, S: { sim: null, myMuni: {} }, D: { muni: { cities: [] } } };
vm.createContext(ctx);
vm.runInContext(simSrc + '\nthis.SIM_RATES = SIM_RATES; this.simCalc = simCalc; this.simLine = simLine;', ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'consult_calc.js'), 'utf8'), ctx);
const C = ctx.window.CONSULT_CALC;
const N = Number(process.argv[2] || 5000);
const num = s => Number(String(s).replace(/[,円]/g, '').replace('−', '-'));
const firstYen = s => { const m = s.match(/([\d,]+)円/); return m ? num(m[1]) : null; };
let bad = 0; const seen = {}; const samples = {};
for (let i = 0; i < N; i++) {
  const o = C.gen('chk' + i); if (!o) { bad++; console.log('生成できない', i); continue; }
  seen[o.type] = (seen[o.type] || 0) + 1; if (!samples[o.type]) samples[o.type] = o;
  const all = [o.ans, ...o.wrong, o.q, ...o.why].join('\n');
  const err = [];
  if (/undefined|NaN|null|Infinity/.test(all)) err.push('不正な値');
  const k = t => t.replace(/（[^）]*）/g, '').trim(); if (new Set([o.ans, ...o.wrong].map(k)).size !== 3) err.push('選択肢が重複');
  if (o.sim) {   // シミュレーションと同じ計算になるか
    ctx.S.sim = { year: o.sim.year, city: '', rates: {}, lines: o.sim.lines.map(l => Object.assign(ctx.simLine(l.crop), l, { cost: l.cost || {}, qty: l.qty ?? '', price: l.price ?? '' })) };
    const res = ctx.S.sim.lines.map(l => ctx.simCalc(l));
    if (o.type === 'hikaku') {
      const [w, c] = res.map(x => x.total.net);
      const m = o.ans.match(/WCS (−?[\d,]+)円、とうもろこし (−?[\d,]+)円/);
      if (!m || num(m[1]) !== Math.round(w) || num(m[2]) !== Math.round(c)) err.push(`比較がシミュレーションと不一致 sim=${w},${c}`);
      const winner = w > c ? 'WCS' : 'とうもろこし'; if (!o.ans.startsWith(winner)) err.push('有利な作物が逆');
    } else if (o.type !== 'ura') {
      const v = res.reduce((a, x) => a + x.total.sub, 0);
      if (firstYen(o.ans) !== Math.round(v)) err.push(`交付金がシミュレーションと不一致 ans=${firstYen(o.ans)} sim=${v}`);
    } else if (res[0].total.sub !== 0) err.push('裏作なのにシミュレーションで交付金が出る');
  }
  if (err.length) { bad++; if (bad < 15) console.log(o.type, err.join(' / '), '\n ', o.q, '\n  正', o.ans, '\n  誤', o.wrong.join(' | ')); }
}
console.log('件数', N, '不備', bad); console.log('種類ごと', JSON.stringify(seen));
if (process.argv[3] === 'show') Object.values(samples).forEach(o => console.log(`\n[${o.type}] ${o.lead}${o.q}\n  ◎ ${o.ans}\n  × ${o.wrong.join('\n  × ')}\n  ${o.why.join('\n  ')}`));
process.exit(bad ? 1 : 0);
