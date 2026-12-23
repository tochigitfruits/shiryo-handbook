// ミニゲームの絵（コードで描く SVG・canvas）を画像に書き出して、目で確かめるための道具。
//   cd /tmp/x && npm install @napi-rs/canvas && node <repo>/tools/art/game_art_check.js <出力フォルダ>
// SVG は <出力>/*.svg に書く（cairosvg などで PNG にして見る）。牧場ゲームの canvas は <出力>/makiba.png。
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..', 'games') + '/', OUT = process.argv[2] || '/tmp/game_art';
fs.mkdirSync(OUT, { recursive: true });
function grab(s, name) { const i = s.indexOf('function ' + name + '('); let d = 0; for (let k = s.indexOf('{', i); k < s.length; k++) { if (s[k] == '{') d++; else if (s[k] == '}') { d--; if (!d) return s.slice(i, k + 1); } } }
global.WET = [55, 70]; global.G = { kj: true };
const rd = f => fs.readFileSync(R + f, 'utf8');
eval(grab(rd('game_cheese.html'), 'potSVG') + ';global.potSVG=potSVG');
eval(grab(rd('game_taihi.html'), '_sh') + ';' + grab(rd('game_taihi.html'), 'pileSVG') + ';global.pileSVG=pileSVG');
eval(grab(rd('game_wagyu.html'), 'beefSVG') + ';global.beefSVG=beefSVG');
const rec = { st: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
const cases = { pot0: () => potSVG(0, rec), pot4: () => potSVG(4, rec), pot6: () => potSVG(6, rec), pot9: () => potSVG(9, rec),
  'pile-dry': () => pileSVG({ mat: 20, wet: 60, temp: 30, smell: 10 }), 'pile-hot': () => pileSVG({ mat: 70, wet: 62, temp: 60, smell: 10 }),
  'pile-wet': () => pileSVG({ mat: 30, wet: 80, temp: 20, smell: 70 }), 'pile-cover': () => pileSVG({ mat: 50, wet: 64, temp: 50, smell: 10, cover: true }),
  beef2: () => beefSVG(.2), beef6: () => beefSVG(.6), beef10: () => beefSVG(1) };
for (const [n, f] of Object.entries(cases)) fs.writeFileSync(`${OUT}/${n}.svg`, f());
let Canvas; try { Canvas = require(require.resolve('@napi-rs/canvas', { paths: [process.cwd()] })); } catch (e) { console.log('canvas なし：牧場ゲームは省く'); process.exit(0); }
const src = rd('game_makiba.html'), tools = src.slice(src.indexOf('const TOOLS = {'), src.indexOf('};', src.indexOf('const TOOLS = {')) + 2);
const cv = Canvas.createCanvas(900, 520), ctx = cv.getContext('2d'), C = 10, RW = 7, GC = 20, GR = 14, n = GC * GR;
const g = { ctx, cv, C, RW, GC, GR, W: C + 2.6, tr: { x: 5, y: 3.5, a: .5 }, tool: 'bale', stun: 0, swapT: 0, gauge: .5, lv: {}, kj: true, nb: 3, rain: 0, t: 0,
  sw: Array(n).fill(0), dry: Array(n).fill(0), alive: Array(n).fill(true), h: Array(n).fill(0), corn: Array(n).fill(false), fert: Array(n).fill(false),
  rocks: [{ x: 2.8, y: 1.5 }, { x: 8, y: 5.5 }], bales: [{ x: 3, y: 5, sz: 1, q: 1 }, { x: 7, y: 2, sz: .8, q: .7 }, { x: 6.5, y: 5.8, sz: 1, q: 1, peck: true }], crows: [], load: [{ sz: 1, q: 1 }], started: true, L: { cs: 68, ox: 20, oy: 20 } };
for (let i = 0; i < n; i++) { const x = i % GC; g.h[i] = x < 6 ? .9 : x < 12 ? .5 : 1; if (x >= 12 && x < 16) { g.sw[i] = 1; g.dry[i] = (x - 12) / 3; } g.corn[i] = x >= 16; }
g.crows.push({ b: g.bales[1], t: 2.5 });
try { new Function('G', 'TOOLS', grab(src, 'draw') + ';draw()')(g, eval('(()=>{' + tools + ';return TOOLS})()')); } catch (e) { /* 描いたあとの文字表示で止まるのは問題ない */ }
fs.writeFileSync(`${OUT}/makiba.png`, cv.toBuffer('image/png'));
