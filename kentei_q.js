/* 牛群検定マスター道場の問題（tochigitfruits/gyugun-kentei の questions.js をそのまま収録）。
   ほかのスクリプトと名前がぶつからないよう関数で包み、window.KENTEI として公開する。
   問題の追加・基準値の修正は、この中の KEYS / SRC / GEN で行う。 */
'use strict';
window.KENTEI = (() => {
// 牛群検定マスター道場 — 肝（ポイント）と問題ジェネレーター
// 数値基準は 家畜改良事業団「牛群検定成績表の見方」連載ほか公開資料による（出典は SRC）。成績表は架空のデータを自動生成。
const SRC = {
  a24: ["LIAJ News No.138 検定成績表を見る順番①（基礎編）", "https://liaj.lin.gr.jp/wp-content/uploads/2024/01/liaj13803.pdf"],
  a25: ["LIAJ News No.139 検定成績表を見る順番②（応用編）", "https://liaj.lin.gr.jp/wp-content/uploads/2024/01/liaj13908.pdf"],
  a9:  ["LIAJ News No.123 体細胞情報について②", "https://liaj.lin.gr.jp/wp-content/uploads/2024/01/liaj12307.pdf"],
  a19: ["LIAJ News No.133 優良事例（繁殖目標）", "https://liaj.lin.gr.jp/wp-content/uploads/2024/01/liaj13310.pdf"],
  a49: ["LIAJ News No.163 繁殖ステージの見方", "https://liaj.lin.gr.jp/wp-content/uploads/2024/01/liaj163_09.pdf"],
  a208:["LIAJ News No.208 栄養バランス・体細胞数", "https://liaj.lin.gr.jp/wp-content/uploads/2025/02/liaj208_07.pdf"],
  a154:["LIAJ News No.154 生産乳量を向上させるポイント", "https://liaj.lin.gr.jp/wp-content/uploads/2024/01/liaj154_09.pdf"],
  syu: ["家畜改良事業団 周産期の健康管理資料（BCS・乳脂率）", "https://liaj.lin.gr.jp/wp-content/uploads/2024/01/syusanki2.pdf"],
  mun: ["日本政策金融公庫 技術情報（MUNの適正範囲：千葉県畜産総合研究センター）", "https://www.jfc.go.jp/n/finance/keiei/pdf/1631.pdf"]
};
/* 肝（復習ノートに出るポイント） */
const KEYS = {
  order:  { t: "牛の並びは「分娩後日数」順", b: "個体検定日成績（様式A）は分娩後日数の順。上ほど分娩直後、下ほど泌乳末期。その後に未経産牛、乾乳牛が続く。泌乳ステージごとにまとめて読める。", s: "a49" },
  lines:  { t: "太線は45日と150日", b: "分娩後45日と150日に太線が入る。45日まで＝泌乳初期（授精を休む時期）、45〜150日＝泌乳ピーク・授精適期、150日以降＝妊娠が確定しているべき時期。", s: "a49" },
  order3: { t: "見る順番は ①体細胞数 → ②乳量 → ③繁殖", b: "緊急性の高い順（乳房炎 ＞ 周産期病 ＞ 繁殖障害）。飼料給与のチェック（乳脂率・蛋白質率・MUN）はその後の応用編。", s: "a24" },
  sccmark:{ t: "△は283千〜、▲は1,132千〜", b: "体細胞数 283〜1,131千個/ml に△、1,132千個/ml以上に▲。283千個（リニアスコア5）以上が高体細胞の基準。", s: "a9" },
  sccnew: { t: "今月初めての△▲＝新規感染の疑い", b: "前月・前々月は問題なく今月初めて△▲ → 新しい乳房炎の疑い。搾乳順を最後にして感染を広げず、早期に検査・治療。", s: "a24" },
  sccchr: { t: "△▲が続く牛＝慢性の疑い", b: "継続して△▲ → 慢性乳房炎の可能性。生乳ラインから外す、早めに乾乳して治療に専念する、などの経営判断が必要。", s: "a24" },
  sccpat: { t: "高い牛の「かたまり方」で原因を推理", b: "分娩後日数が進むほど高い（表の下に集中）→ 搾乳手順。分娩直後から高い2産以上 → 乾乳期の治療・管理。分娩直後から高い初産 → 育成牛の管理・衛生。", s: "a24" },
  sccrate:{ t: "高体細胞影響率＝その牛を外すとバルクが何%下がるか", b: "影響率30%の牛を生乳ラインから外すと、バルク乳の体細胞数は約30%減る。概算は「現在のバルク体細胞数 ×（1 − 影響率）」。", s: "a9" },
  milkmk: { t: "▽は10〜20%減、▼は20〜40%減、大きな▼は40%以上減", b: "検定日乳量の前月比。乳量は健康のバロメーター。大きな▼は決定的なトラブルのサインで、すぐ牛舎で観察する。", s: "a9" },
  byou:   { t: "「病」マークのない▼は、農家が気づいていない", b: "欄外の「病」は検定時に農家が申告した病牛。▼なのに「病」がない牛は、病気を把握できていない可能性が高い。", s: "a24" },
  renzoku:{ t: "軽い▽でも連続したら慢性疾患を疑う", b: "前々月・前月・今月と▽▼が続く牛は要観察。泌乳末期のほとんどの牛で続くなら、牛群全体の飼養管理が不適切で過肥になりやすい。", s: "a24" },
  vwp:    { t: "分娩後すぐは授精しない（VWP：推奨60日）", b: "VWPは子宮の回復を待って授精を休む期間。推奨は60日（初産は80日とする場合も）。45日ラインより上の牛が未授精なのは正常。", s: "a49" },
  ailate: { t: "97日たっても未授精はトラブルを疑う", b: "45〜150日の間に初回授精を済ませる。分娩後100日近くで授精月日が空欄なら、鈍性発情や周産期病が隠れていることがあり、獣医師に相談。", s: "a49" },
  preg:   { t: "分娩予定日の細字＝自動判定、太字＝確認済み", b: "細字はNR70法（授精報告から70日間、次の授精報告がない）でコンピュータが妊娠と自動判定したもの。報告もれの未妊娠牛が含まれうるので妊娠鑑定が必要。太字は妊娠を確認して報告（繁殖コードP）したもの。", s: "a49" },
  l150:   { t: "150日ラインより下で分娩予定日が空欄＝妊娠の遅れ", b: "150日の太線を越えるころまでに妊娠が確定しているのが目標。授精済みなのに予定日が空欄なら、早急に妊娠鑑定。何回も授精している牛は治療か断念かを判断。", s: "a49" },
  fatearly:{ t: "泌乳初期の乳脂率5%超は体脂肪を削っているサイン", b: "分娩直後に乳脂率が5%を超える牛は体脂肪の分解が進んでいる。蛋白質率2.8%未満が重なればエネルギー不足。乾乳期の過肥など、分娩前の管理を見直す。", s: "a25" },
  fatmid: { t: "泌乳ピーク期の乳脂率3.3%以下は粗飼料の食い込み不足", b: "45〜150日の牛で3.3%以下なら、乳量に見合う粗飼料を食い込めていない。粗飼料の品質、暑熱ストレス、掃き寄せ不足や盗食を確認。出荷基準は3.5%。", s: "a25" },
  fathigh:{ t: "全体に乳脂率が高すぎるときはサイレージを疑う", b: "泌乳全期間・全牛で乳脂率が高い（バルクで4%超）ときは、酪酸発酵したサイレージの給与や油脂飼料の過剰をチェック。", s: "syu" },
  protlow:{ t: "乳蛋白質率2.8%未満はエネルギー不足", b: "乳蛋白質率は濃厚飼料（エネルギー）の充足を表す。泌乳初期〜中期で2.8%を下回るとエネルギー不足で、繁殖にも響く（中期は3.0%以上が望ましい）。", s: "a25" },
  prothigh:{ t: "泌乳末期の乳蛋白質率3.5%超は太りすぎ注意", b: "末期に3.5%を超える牛はエネルギー過多で過肥になりやすい。過肥で乾乳に入ると、次の分娩後にケトーシスや繁殖障害を起こしやすい（BCSは3.50以内）。", s: "a25" },
  pf:     { t: "P/F比：1.0以上は濃厚飼料過多、0.8未満は低栄養", b: "P/F比＝蛋白質率÷乳脂率。両方とも季節で変わるが、比にすると季節の影響を除いて見られる。0.8台前半が通年で続くならエネルギー系の濃厚飼料不足の傾向。", s: "a208" },
  munrng: { t: "MUNの適正範囲：個体乳8〜16、バルク乳10〜14 mg/dl", b: "MUN（乳中尿素態窒素）は、ルーメンで余ったアンモニアが尿素になって乳に出たもの。蛋白飼料の過不足とエネルギーとのバランスを表す。", s: "mun" },
  munhigh:{ t: "MUNが高い＝蛋白飼料が多すぎ（またはエネルギー不足）", b: "MUNが高めで蛋白質率は普通〜低め → 蛋白飼料（大豆粕・マメ科牧草など）が過給気味か、蛋白を使いきるエネルギーが不足。蛋白質率もMUNも高い → 濃厚飼料も蛋白飼料も過給で過肥に。MUNが高いと蹄病や繁殖障害の原因にも。", s: "a25" },
  ci:     { t: "繁殖の目標：分娩間隔380日、空胎日数100日", b: "分娩間隔が長い（425日以上の牛が多い）、空胎日数145日以上の牛が増える → 繁殖の遅れ。乳量の落ちた泌乳末期の牛が増え、生産量が下がる。", s: "a19" },
  dim:    { t: "平均搾乳日数160日、搾乳牛率85%が目安", b: "平均搾乳日数が長い＝繁殖が遅れて泌乳末期の牛が多い牛群。搾乳牛率（搾乳牛÷経産牛）は約85%が目標で、低いと乾乳牛が多すぎる。", s: "a19" },
  firstai:{ t: "初回授精は分娩後60日ごろ（遅くとも99日まで）", b: "2産以上は60日ごろ、初産は80日ごろ。牛群の平均が100日程度なら、分娩後の子宮回復が良くないサイン。乾乳期のボディコンディションや栄養管理を見直す。", s: "a154" }
};
/* ---------- 乱数・小道具 ---------- */
const R = { n: (a, b) => a + Math.random() * (b - a), i: (a, b) => Math.floor(a + Math.random() * (b - a + 1)), p: a => a[Math.floor(Math.random() * a.length)],
  sh: a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; } };
const f1 = v => v.toFixed(1), f2 = v => v.toFixed(2);
const sccMark = v => v >= 1132 ? "▲" : v >= 283 ? "△" : "";
const milkMark = (now, prev) => { const d = (prev - now) / prev; return d >= .4 ? "▼▼" : d >= .2 ? "▼" : d >= .1 ? "▽" : ""; };
const TEST = { m: 11, d: 14 };       // 検定日（表示用）
function dateBack(days) { const dt = new Date(2026, TEST.m - 1, TEST.d - days); return (dt.getMonth() + 1) + "/" + dt.getDate(); }
function dateFwd(days) { const dt = new Date(2026, TEST.m - 1, TEST.d + days); return (dt.getMonth() + 1) + "/" + dt.getDate(); }
let codeSeq = 0;
/* ふつうの（問題のない）牛を1頭つくる */
function cow(dim, o) {
  const par = R.i(1, 5), peak = par === 1 ? 31 : 40;
  const curve = d => peak * (d < 50 ? .8 + .2 * d / 50 : Math.max(.45, 1 - (d - 50) / 520));
  const milk = curve(dim) * R.n(.94, 1.06), prevM = dim > 30 ? curve(dim - 30) * R.n(.97, 1.03) : null;
  const c = { code: 100 + (codeSeq = (codeSeq + R.i(3, 17)) % 880), par, dim, milk, prevM, prev2M: dim > 60 ? curve(dim - 60) * R.n(.97, 1.03) : null,
    fat: R.n(3.6, 4.2) + (dim < 40 ? .3 : dim > 250 ? .2 : 0), prot: R.n(3.05, 3.35) + (dim > 250 ? .12 : 0), mun: R.n(9.5, 14),
    scc: [R.i(20, 190), R.i(20, 190), R.i(20, 190)], byou: false, ai: null, ain: 0, due: null, dueBold: false };
  // 繁殖：ふつうの進み方
  if (dim >= 62) { const first = R.i(58, 85); c.ain = dim > 150 ? R.i(1, 2) : 1; const last = Math.min(dim - 3, first + (c.ain - 1) * 21);
    c.ai = dateBack(dim - last); if (dim - last >= 70) { c.due = dateFwd(280 - (dim - last)); c.dueBold = Math.random() < .6; } }
  if (milk >= prevM * .9) { /* ok */ } else c.milk = prevM * .93;
  return Object.assign(c, o || {});
}
function herd(n, lo, hi) { const ds = []; for (let i = 0; i < n; i++) ds.push(Math.round(lo + (hi - lo) * (i + R.n(.15, .85)) / n)); return ds.map(d => cow(d)); }
const sortH = h => h.sort((a, b) => a.dim - b.dim);
/* 成績表（自作の簡易版）。cols で 出す列を えらぶ */
function sheet(h, cols, opt) {
  opt = opt || {};
  const C = { par: ["産次", c => c.par], dim: ["分娩後<br>日数", c => c.dim],
    milk: ["乳量<br>kg", c => `${f1(c.milk)}<b class="mk">${c.prevM ? milkMark(c.milk, c.prevM) : ""}</b>${c.byou ? '<b class="by">病</b>' : ""}`],
    milk3: ["乳量 kg<br><small>前々月→前月→今月</small>", c => `${c.prev2M ? f1(c.prev2M) : "–"}→${c.prevM ? f1(c.prevM) + `<b class="mk">${c.prev2M ? milkMark(c.prevM, c.prev2M) : ""}</b>` : "–"}→${f1(c.milk)}<b class="mk">${c.prevM ? milkMark(c.milk, c.prevM) : ""}</b>${c.byou ? '<b class="by">病</b>' : ""}`],
    fat: ["乳脂率<br>%", c => f2(c.fat)], prot: ["蛋白質率<br>%", c => f2(c.prot)], pf: ["P/F比", c => f2(c.prot / c.fat)], mun: ["MUN<br>mg/dl", c => f1(c.mun)],
    scc: ["体細胞数<br>千個/ml", c => `${c.scc[2]}<b class="mk">${sccMark(c.scc[2])}</b>`],
    scc3: ["体細胞数 千個/ml<br><small>前々月→前月→今月</small>", c => c.scc.map(v => `${v}<b class="mk">${sccMark(v)}</b>`).join("→")],
    rate: ["高体細胞<br>影響率%", c => c.rate || ""], ai: ["授精月日<br>(回数)", c => c.ai ? `${c.ai} (${c.ain})` : ""],
    due: ["分娩<br>予定日", c => c.due ? (c.dueBold ? `<b>${c.due}</b>` : `<span class="thin">${c.due}</span>`) : ""] };
  let html = `<div class="sheetw"><table class="sheet"><caption>個体検定日成績（検定日 ${TEST.m}/${TEST.d}）${opt.cap || ""}</caption><tr><th>牛コード</th>${cols.map(k => `<th>${C[k][0]}</th>`).join("")}</tr>`;
  let prev = 0;
  for (const c of h) {
    const line = (prev < 45 && c.dim >= 45 && prev > 0) || (prev < 150 && c.dim >= 150 && prev > 0) ? " line" : "";
    html += `<tr class="row${line}" data-code="${c.code}"><td class="cd">${c.code}</td>${cols.map(k => `<td>${C[k][1](c)}</td>`).join("")}</tr>`; prev = c.dim;
  }
  return html + `</table></div>` + (opt.noLine ? "" : `<div class="legend">太線：分娩後45日・150日の区切り</div>`);
}
const choice = (key, q, opts, ans, ex, sh) => { const order = R.sh(opts.map((o, i) => i)); return { key, type: "c", q, sheet: sh || "", opts: order.map(i => opts[i]), ans: order.indexOf(ans), ex }; };
const pick = (key, q, sh, codes, ex) => ({ key, type: "p", q, sheet: sh, rows: codes.map(String), ex });
const codes = a => a.map(c => c.code + "号").join("、");

/* ---------- 問題ジェネレーター（lv＝レベル1〜10） ---------- */
const GEN = [];
const add = (lv, fn) => GEN.push({ lv, fn });

// Lv1 成績表の基本
add(1, () => choice("order", "個体検定日成績（様式A）の牛は、どんな順番で並んでいる？", ["分娩後日数（搾乳日数）の順", "牛コードの小さい順", "乳量の多い順", "年齢（産次）の順"], 0, "上ほど分娩直後、下ほど泌乳末期です。泌乳ステージごとにまとめて読めるようになっています。"));
add(1, () => { const h = sortH(herd(7, 8, 300)); const top = h[0], bot = h[h.length - 1];
  return pick("order", "この表で、<b>分娩していちばん日が浅い牛</b>をタッチ。", sheet(h, ["par", "dim", "milk"]), [top.code], `分娩後日数順なので、いちばん上の${top.code}号（${top.dim}日）です。いちばん下の${bot.code}号は泌乳末期。`); });
add(1, () => choice("lines", "成績表に入っている2本の太線は、分娩後何日の区切り？", ["45日と150日", "30日と100日", "60日と305日", "21日と280日"], 0, "45日まで＝泌乳初期、45〜150日＝泌乳ピーク・授精適期、150日以降＝妊娠が確定しているべき時期、と読み分けます。"));
add(1, () => { const h = sortH(herd(8, 10, 290)); const mid = h.filter(c => c.dim >= 45 && c.dim < 150);
  if (!mid.length) h.splice(2, 0, cow(90)), sortH(h);
  const m2 = h.filter(c => c.dim >= 45 && c.dim < 150);
  return pick("lines", "<b>授精適期（太線と太線の間）</b>にいる牛をすべてタッチ。", sheet(h, ["dim", "milk", "ai"]), m2.map(c => c.code), `太線の間＝分娩後45〜150日の牛です：${codes(m2)}。`); });
add(1, () => choice("order3", "牛群検定に慣れていない人が成績表を見るとき、すすめられている順番は？", ["①体細胞数 → ②検定日乳量 → ③繁殖", "①乳量 → ②乳脂率 → ③体細胞数", "①繁殖 → ②乳量 → ③体細胞数", "①乳蛋白質率 → ②MUN → ③乳量"], 0, "緊急性の高い順です（乳房炎 ＞ 周産期病 ＞ 繁殖障害）。飼料のチェックはその次の段階。"));

// Lv2 体細胞数の記号
add(2, () => { const v = R.p([150, 250, 300, 600, 1000, 1200, 2500]); const a = v >= 1132 ? 2 : v >= 283 ? 1 : 0;
  return choice("sccmark", `体細胞数が <b>${v}千個/ml</b> の牛。成績表につく記号は？`, ["記号なし", "△", "▲", "※"], a, "△は283〜1,131千個、▲は1,132千個以上。"); });
add(2, () => choice("sccmark", "体細胞数で「高体細胞」の基準とされるのは？", ["283千個/ml（リニアスコア5）以上", "100千個/ml（リニアスコア3）以上", "1,000千個/ml以上", "50千個/ml以上"], 0, "283千個/ml＝リニアスコア5。ここから△がつきます。"));
add(2, () => { const h = sortH(herd(8, 10, 300)); const bad = R.sh(h).slice(0, R.i(2, 3)); bad.forEach((c, i) => c.scc[2] = i === 0 ? R.i(1200, 3000) : R.i(300, 900));
  return pick("sccmark", "今月、<b>体細胞数が高い（△か▲の）牛</b>をすべてタッチ。", sheet(h, ["dim", "milk", "scc"]), bad.map(c => c.code), `283千個/ml以上の牛：${codes(sortH(bad))}。`); });
add(2, () => { const h = sortH(herd(7, 10, 300)); const b = R.sh(h).slice(0, 3); b[0].scc[2] = R.i(1300, 2800); b[1].scc[2] = R.i(300, 600); b[2].scc[2] = R.i(700, 1100);
  return pick("sccmark", "<b>▲（1,132千個/ml以上）</b>の牛だけをタッチ。", sheet(h, ["dim", "scc"]), [b[0].code], `▲は${b[0].code}号（${b[0].scc[2]}千個）。ほかの2頭は△です。`); });

// Lv3 体細胞数の推移
function sccHerd() { const h = sortH(herd(8, 12, 300)); const s = R.sh(h);
  s[0].scc = [R.i(40, 150), R.i(40, 150), R.i(400, 1500)]; s[1].scc = [R.i(350, 900), R.i(400, 1300), R.i(450, 1600)]; s[2].scc = [R.i(500, 1400), R.i(300, 500), R.i(60, 200)];
  return { h, nw: s[0], chr: s[1], imp: s[2] }; }
add(3, () => { const x = sccHerd(); return pick("sccnew", "<b>今月、新しく乳房炎にかかった疑い</b>のある牛をタッチ。", sheet(x.h, ["dim", "scc3"]), [x.nw.code], `${x.nw.code}号は前々月・前月は問題なく、今月初めて記号がつきました。${x.chr.code}号は続いているので慢性の疑いです。`); });
add(3, () => { const x = sccHerd(); return pick("sccchr", "<b>慢性乳房炎の疑い</b>がある牛をタッチ。", sheet(x.h, ["dim", "scc3"]), [x.chr.code], `${x.chr.code}号は3か月続けて△▲。${x.imp.code}号は下がってきており改善傾向です。`); });
add(3, () => choice("sccnew", "今月初めて▲がついた牛がいた。まず取るべき対応は？", ["搾乳の順番を最後にして、早めに検査・治療する", "乳量が多いので、そのまま様子を見る", "すぐに淘汰する", "濃厚飼料を増やす"], 0, "新規感染の疑い。ほかの牛にうつさないよう搾乳順を最後にし、早期に検査・治療します。"));
add(3, () => choice("sccchr", "何か月も▲が続いている牛がいる。考えるべきことは？", ["生乳ラインから外す・早めに乾乳して治療する、などの経営判断", "検定をやめる", "粗飼料を減らす", "授精を早める"], 0, "慢性乳房炎の可能性。高体細胞影響率も見て、治療に専念させるかを判断します。"));
add(3, () => { const x = sccHerd(); return pick("sccchr", "体細胞数が<b>改善してきている</b>牛をタッチ。", sheet(x.h, ["dim", "scc3"]), [x.imp.code], `${x.imp.code}号は前々月から順に下がり、今月は記号なし。対策が効いています。`); });

// Lv4 乳量
add(4, () => { const p = R.p([[35, 30.8, 1], [36, 27, 2], [34, 19, 3], [33, 31.5, 0]]);
  return choice("milkmk", `前月の乳量 ${p[0]}kg、今月 ${p[1]}kg の牛。つく記号は？`, ["記号なし（減少10%未満）", "▽（10〜20%減）", "▼（20〜40%減）", "大きな▼（40%以上減）"], p[2], `減少率は ${Math.round((p[0] - p[1]) / p[0] * 100)}%。▽10〜20%、▼20〜40%、大きな▼40%以上。`); });
function milkHerd() { const h = sortH(herd(8, 70, 290)); const s = R.sh(h);
  s[0].milk = s[0].prevM * R.n(.5, .58); s[0].byou = false; s[1].milk = s[1].prevM * R.n(.68, .76); s[1].byou = true;
  s[2].prevM = s[2].prev2M * .87; s[2].milk = s[2].prevM * .87; return { h, big: s[0], sick: s[1], ren: s[2] }; }
add(4, () => { const x = milkHerd(); return pick("milkmk", "<b>乳量が前月より40%以上減った牛</b>（大きな▼）をタッチ。", sheet(x.h, ["dim", "milk3"], { cap: "　※▼▼＝大きな▼" }), [x.big.code], `${x.big.code}号：${f1(x.big.prevM)}→${f1(x.big.milk)}kg。決定的なトラブルのサイン。すぐ牛舎で観察を。`); });
add(4, () => { const x = milkHerd(); return pick("byou", "<b>農家が病気に気づいていない可能性が高い牛</b>をタッチ（▼なのに「病」マークがない牛）。", sheet(x.h, ["dim", "milk3"], { cap: "　※▼▼＝大きな▼" }), [x.big.code], `${x.sick.code}号は「病」マークあり＝農家が申告済み。${x.big.code}号はマークなしで大きく減っており、把握できていないおそれ。`); });
add(4, () => { const x = milkHerd(); return pick("renzoku", "<b>2か月続けて乳量が下がっている</b>（▽が連続）牛をタッチ。", sheet(x.h, ["dim", "milk3"], { cap: "　※▼▼＝大きな▼" }), [x.ren.code], `${x.ren.code}号は前月も今月も▽。軽い減少でも連続なら慢性疾患の可能性があり、観察が必要。`); });
add(4, () => choice("renzoku", "泌乳末期の牛のほとんどに▽▼が連続してついている。何が考えられる？", ["牛群全体の飼養管理が合っておらず、過肥になりやすい", "乳房炎の牛がいない良い状態", "授精が早すぎる", "検定日の記録ミス"], 0, "乳量が早く落ちるのに同じエサを与え続けると過肥になり、次の分娩で周産期病にかかりやすくなります。"));

// Lv5 繁殖ステージ
function repHerd() {
  const vwp = cow(R.i(15, 38), { ai: null, ain: 0, due: null }), fresh = cow(R.i(46, 58), { ai: null, ain: 0, due: null }), late = cow(R.i(96, 125), { ai: null, ain: 0, due: null }),
    done = cow(R.i(70, 94)), open = cow(R.i(160, 200)), thin = cow(R.i(205, 240)), bold = cow(R.i(250, 300));
  done.ai = dateBack(R.i(5, 12)); done.ain = 1; done.due = null;
  open.ain = R.i(4, 6); open.ai = dateBack(R.i(8, 30)); open.due = null;
  thin.ai = dateBack(110); thin.ain = 1; thin.due = dateFwd(170); thin.dueBold = false;
  bold.ai = dateBack(180); bold.ain = R.i(1, 2); bold.due = dateFwd(100); bold.dueBold = true;
  return { h: sortH([vwp, fresh, late, done, open, thin, bold]), late, vwp, open, thin, bold }; }
const REP = ["par", "dim", "ai", "due"];
add(5, () => choice("vwp", "分娩後すぐ授精せず、子宮の回復を待つ期間（VWP）。一般にすすめられる日数は？", ["60日（初産は80日とする場合も）", "21日", "150日", "305日"], 0, "45日ラインより上の牛が未授精なのは正常です。"));
add(5, () => { const x = repHerd(); return pick("ailate", "<b>授精が遅れていて、トラブルが疑われる牛</b>をタッチ（授精月日が空欄の牛に注目）。", sheet(x.h, REP, { cap: "　※分娩予定日の太字＝確認済み" }), [x.late.code], `${x.late.code}号は分娩後${x.late.dim}日で未授精。${x.vwp.code}号（${x.vwp.dim}日）はまだVWP期間なので未授精で正常です。`); });
add(5, () => { const x = repHerd(); return pick("l150", "<b>150日ラインを越えているのに妊娠が確認できていない牛</b>をタッチ。", sheet(x.h, REP, { cap: "　※分娩予定日の太字＝確認済み" }), [x.open.code], `${x.open.code}号は分娩後${x.open.dim}日、授精${x.open.ain}回でも分娩予定日が空欄。繁殖障害を疑い、治療か断念かを判断します。`); });
add(5, () => { const x = repHerd(); return pick("preg", "<b>妊娠鑑定で確かめたほうがよい牛</b>をタッチ（分娩予定日が細字＝コンピュータの自動判定）。", sheet(x.h, REP, { cap: "　※分娩予定日の太字＝確認済み、細字＝自動判定" }), [x.thin.code], `${x.thin.code}号の予定日は細字（NR70法）。授精後70日間、次の授精報告がないだけなので、報告もれの未妊娠牛かもしれません。${x.bold.code}号は太字で確認済み。`); });
add(5, () => choice("preg", "NR70法とは？", ["授精報告から70日間、次の授精報告がなければ妊娠とみなす自動判定", "分娩後70日で授精する決まり", "70日ごとに体細胞数を測る方法", "乾乳を70日とる方法"], 0, "便利ですが推定です。妊娠鑑定で確認して報告（繁殖コードP）すると、予定日が太字になります。"));
add(5, () => choice("ailate", "授精月日の欄が空欄の牛が、分娩後97日になっている。どう読む？", ["授精適期なのに未授精。発情が弱い・周産期病などを疑い獣医師に相談", "VWP期間なので問題ない", "妊娠している", "乾乳に入るべき"], 0, "45〜150日の間に初回授精を済ませるのが目標。100日近い未授精はトラブルのサインです。"));

// Lv6 乳脂率
function fatHerd() { const h = sortH([cow(R.i(8, 30)), cow(R.i(15, 40)), cow(R.i(55, 90)), cow(R.i(95, 140)), cow(R.i(100, 145)), cow(R.i(170, 220)), cow(R.i(240, 300))]);
  h[0].fat = R.n(5.2, 5.9); h[0].prot = R.n(2.55, 2.75); h[1].fat = R.n(4.1, 4.5); const low = R.p([h[2], h[3]]); low.fat = R.n(2.8, 3.25); h.filter(c => c !== h[0] && c !== low && c !== h[1]).forEach(c => c.fat = R.n(3.7, 4.2));
  return { h, early: h[0], low }; }
add(6, () => { const x = fatHerd(); return pick("fatearly", "<b>体脂肪を削って乳を出している疑い</b>のある牛をタッチ（泌乳初期で乳脂率5%超）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.early.code], `${x.early.code}号：分娩後${x.early.dim}日、乳脂率${f2(x.early.fat)}%・蛋白質率${f2(x.early.prot)}%。エネルギー不足で体脂肪を分解しています。`); });
add(6, () => { const x = fatHerd(); return pick("fatmid", "<b>粗飼料の食い込みが足りない疑い</b>のある牛をタッチ（泌乳ピーク期で乳脂率3.3%以下）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.low.code], `${x.low.code}号：分娩後${x.low.dim}日、乳脂率${f2(x.low.fat)}%。乳量に見合う粗飼料を食べられていません。`); });
add(6, () => choice("fatmid", "乳脂率は、飼養管理では主に何の指標として見る？", ["粗飼料の食い込み", "濃厚飼料（エネルギー）の充足", "蛋白飼料の過不足", "乳房炎の有無"], 0, "粗飼料がルーメンで乳脂肪の原料（VFA）を作ります。蛋白質率はエネルギー、MUNは蛋白飼料の指標。"));
add(6, () => choice("fatearly", "分娩直後の牛で乳脂率5.4%、蛋白質率2.6%。原因としてまず見直すのは？", ["乾乳期の過肥など、分娩前（クロースアップ期）の管理", "搾乳の順番", "授精のタイミング", "ミルカーの真空圧"], 0, "過肥で分娩すると食い込みが落ち、体脂肪を一気に分解します。脂肪肝や繁殖成績の悪化につながります。"));
add(6, () => choice("fathigh", "泌乳ステージに関係なく、どの牛も乳脂率が高い（バルクで4%超）。チェックすべきは？", ["酪酸発酵したサイレージや、油脂飼料の過剰", "粗飼料の不足", "乳房炎", "授精の遅れ"], 0, "一部の牛ではなく全体に高いときは、飼料そのものを疑います。"));
add(6, () => choice("fatmid", "生乳出荷の乳脂率の基準は？", ["3.5%", "3.0%", "4.0%", "2.8%"], 0, "3.5%が出荷基準。泌乳ピーク期の個体で3.3%以下は要注意です。"));

// Lv7 乳蛋白質率
function protHerd() { const h = sortH([cow(R.i(20, 40)), cow(R.i(60, 90)), cow(R.i(95, 140)), cow(R.i(160, 200)), cow(R.i(230, 260)), cow(R.i(265, 310))]);
  h.forEach(c => c.prot = R.n(3.05, 3.35)); const low = R.p([h[1], h[2]]); low.prot = R.n(2.5, 2.75); const fatc = h[5]; fatc.prot = R.n(3.6, 4.0); h[4].prot = R.n(3.3, 3.45);
  return { h, low, fatc }; }
add(7, () => { const x = protHerd(); return pick("protlow", "<b>エネルギー不足の疑い</b>がある牛をタッチ（泌乳初期〜中期で蛋白質率2.8%未満）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.low.code], `${x.low.code}号：分娩後${x.low.dim}日で蛋白質率${f2(x.low.prot)}%。濃厚飼料を食い込めておらず、繁殖にも影響します。`); });
add(7, () => { const x = protHerd(); return pick("prothigh", "<b>太りすぎに注意する牛</b>をタッチ（泌乳末期で蛋白質率3.5%超）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.fatc.code], `${x.fatc.code}号：分娩後${x.fatc.dim}日で蛋白質率${f2(x.fatc.prot)}%。エネルギー過多。過肥のまま乾乳に入れないこと。`); });
add(7, () => choice("protlow", "乳蛋白質率は、飼養管理では主に何の指標？", ["濃厚飼料（エネルギー）の充足", "粗飼料の食い込み", "乳房炎の有無", "発情の強さ"], 0, "エネルギーが足りないとルーメン微生物が蛋白を作れず、蛋白質率が下がります。"));
add(7, () => choice("prothigh", "泌乳末期に蛋白質率が高すぎる牛を、そのまま乾乳に入れると起こりやすいのは？", ["分娩後のケトーシス・繁殖障害・肝機能障害", "乳房炎が治る", "乳量が増える", "発情が強くなる"], 0, "過肥の牛は分娩後に食い込めず、体脂肪を急に分解します。乾乳期・泌乳末期のBCSは3.50以内が目安。"));
add(7, () => choice("protlow", "泌乳中期（45〜150日）の蛋白質率で、望ましい水準は？", ["2.8%以上、できれば3.0%以上", "2.0%以上", "4.0%以上", "5.0%以上"], 0, "授精適期なので、繁殖機能と乳量の両方に十分なエネルギーが必要です。"));

// Lv8 P/F比・MUN
add(8, () => { const p = R.p([[3.3, 3.2, 0], [3.1, 4.0, 1], [3.2, 3.8, 2]]); const v = p[0] / p[1];
  return choice("pf", `蛋白質率 ${f1(p[0])}%、乳脂率 ${f1(p[1])}% の牛群。P/F比は <b>${f2(v)}</b>。どう読む？`, ["1.0以上：濃厚飼料が多すぎる", "0.8未満：低栄養で乳量が減る", "適正範囲（0.8〜1.0未満）", "体細胞数が高い"], p[2], "P/F比＝蛋白質率÷乳脂率。1.0以上は濃厚飼料過多、0.8未満は低栄養。"); });
add(8, () => choice("pf", "P/F比が便利な理由は？", ["乳脂率も蛋白質率も季節で変わるが、比にすると季節の影響を除けるから", "体細胞数がわかるから", "妊娠がわかるから", "乳量を測らなくてよいから"], 0, "乳成分は冬に高く夏に低くなります。比にすれば夏と冬で同じ目安が使えます。"));
add(8, () => { const v = R.p([5.5, 9, 12, 15, 18.5, 21]); const a = v > 16 ? 2 : v < 8 ? 0 : 1;
  return choice("munrng", `個体乳のMUNが <b>${v} mg/dl</b>。適正範囲（8〜16）とくらべると？`, ["低い", "適正範囲内", "高い", "MUNでは判断できない"], a, "MUNの適正範囲は個体乳で8〜16、バルク乳で10〜14 mg/dl。"); });
function munHerd() { const h = sortH([cow(R.i(50, 80)), cow(R.i(85, 120)), cow(R.i(125, 160)), cow(R.i(170, 210)), cow(R.i(220, 250)), cow(R.i(260, 300))]);
  h.forEach(c => { c.mun = R.n(9.5, 14); c.prot = R.n(3.1, 3.35); });
  const hi = R.p([h[0], h[1]]); hi.mun = R.n(17.5, 21); hi.prot = R.n(2.85, 3.05); const both = R.p([h[4], h[5]]); both.mun = R.n(17, 20); both.prot = R.n(3.65, 3.95); return { h, hi, both }; }
add(8, () => { const x = munHerd(); return pick("munhigh", "<b>蛋白飼料が多すぎる（またはエネルギーが足りない）疑い</b>の牛をタッチ：MUNが高く、蛋白質率は高くない牛。", sheet(x.h, ["dim", "milk", "prot", "mun"]), [x.hi.code], `${x.hi.code}号：MUN ${f1(x.hi.mun)}・蛋白質率${f2(x.hi.prot)}%。${x.both.code}号は両方高いので「どちらも過給」です。`); });
add(8, () => { const x = munHerd(); return pick("munhigh", "<b>濃厚飼料も蛋白飼料も与えすぎ</b>の疑いがある牛をタッチ：蛋白質率もMUNも高い牛。", sheet(x.h, ["dim", "milk", "prot", "mun"]), [x.both.code], `${x.both.code}号：蛋白質率${f2(x.both.prot)}%・MUN ${f1(x.both.mun)}。泌乳中期〜後期に多く、過肥になりやすい。`); });
add(8, () => choice("munrng", "MUN（乳中尿素態窒素）は主に何の指標？", ["蛋白飼料の過不足と、エネルギーとのバランス", "乳房炎の有無", "粗飼料の食い込み", "妊娠の有無"], 0, "ルーメンで余ったアンモニアが尿素になって乳に出たもの。MUNが高いと蹄病や繁殖障害の原因にもなります。"));

// Lv9 牛群の繁殖成績
function herdStat(v) { return `<div class="sheetw"><table class="sheet"><caption>牛群の成績（${v.name}）</caption><tr><th>平均分娩間隔</th><th>平均空胎日数</th><th>分娩後初回授精</th><th>平均搾乳日数</th><th>搾乳牛率</th></tr>
  <tr><td>${v.ci}日</td><td>${v.od}日</td><td>${v.fa}日</td><td>${v.dim}日</td><td>${v.rate}%</td></tr></table></div>`; }
add(9, () => choice("ci", "牛群検定で目標とされる分娩間隔と空胎日数は？", ["分娩間隔380日・空胎日数100日", "分娩間隔450日・空胎日数170日", "分娩間隔305日・空胎日数21日", "分娩間隔500日・空胎日数200日"], 0, "分娩間隔＝空胎日数＋妊娠期間（約280日）。"));
add(9, () => { const good = { name: "A牧場", ci: R.i(378, 395), od: R.i(98, 112), fa: R.i(62, 78), dim: R.i(158, 172), rate: R.i(84, 87) }, bad = { name: "B牧場", ci: R.i(440, 480), od: R.i(160, 200), fa: R.i(98, 118), dim: R.i(205, 240), rate: R.i(80, 86) };
  const two = R.sh([good, bad]); two[0].name = "A牧場"; two[1].name = "B牧場";
  return choice("ci", "繁殖が遅れているのはどちらの牧場？", ["A牧場", "B牧場", "どちらも良好", "この表ではわからない"], two.indexOf(bad), `${bad.name}は分娩間隔${bad.ci}日・空胎${bad.od}日・平均搾乳日数${bad.dim}日。目標（380日・100日・160日）を大きく超えています。`, herdStat(two[0]) + herdStat(two[1])); });
add(9, () => { const v = { name: "C牧場", ci: R.i(400, 420), od: R.i(120, 140), fa: R.i(100, 115), dim: R.i(180, 195), rate: 85 };
  return choice("firstai", `この牧場は初回授精が平均<b>${v.fa}日</b>。何が考えられる？`, ["分娩後の子宮回復が良くない。乾乳期のBCSや栄養管理を見直す", "授精が早すぎる", "乳房炎が多い", "粗飼料が多すぎる"], 0, "初回授精は60日ごろ（遅くとも99日まで）。100日程度になる牛群は、乾乳期の管理に原因があることが多い。", herdStat(v)); });
add(9, () => choice("dim", "平均搾乳日数が220日の牛群。どんな状態？", ["繁殖が遅れ、乳量の落ちた泌乳末期の牛が多い（目標は160日）", "分娩直後の牛が多く理想的", "乾乳牛が多すぎる", "初産牛ばかり"], 0, "平均搾乳日数は繁殖成績の結果です。長いほど、同じ頭数でも出荷乳量が少なくなります。"));
add(9, () => choice("dim", "搾乳牛率（搾乳牛÷経産牛）の目標は？", ["約85%", "約50%", "約100%", "約65%"], 0, "乾乳期間60日・分娩間隔380日ならおよそ85%。低いと乾乳牛が多すぎ（乾乳期間が長い）です。"));
add(9, () => choice("firstai", "分娩後初回授精の目安は？", ["2産以上は60日ごろ、初産は80日ごろ（遅くとも99日まで）", "全頭21日", "150日を過ぎてから", "乳量が20kgを切ってから"], 0, "空胎日数の分布では、分娩後78日目に受胎する牛が最も多いとされています。"));

// Lv10 総合診断
add(10, () => { const bulk = R.p([280, 320, 360, 410]), rate = R.p([20, 25, 30, 40]), ans = Math.round(bulk * (1 - rate / 100));
  const o = [ans, Math.round(bulk * rate / 100), Math.round(bulk * (1 + rate / 100)), bulk - rate].map(v => `約${v}千個/ml`);
  return choice("sccrate", `バルク乳の体細胞数 ${bulk}千個/ml。高体細胞影響率 <b>${rate}%</b> の牛を生乳ラインから外すと？`, o, 0, `現在のバルク体細胞数 ×（1 − 影響率）＝ ${bulk} × ${f2(1 - rate / 100)} ≒ ${ans}千個/ml。`); });
add(10, () => { const h = sortH(herd(8, 15, 300)); const s = R.sh(h); s[0].scc[2] = R.i(1500, 3000); s[0].rate = R.i(28, 40); s[1].scc[2] = R.i(350, 600); s[1].rate = R.i(4, 9);
  return pick("sccrate", "<b>生乳ラインから外したとき、バルク乳の体細胞数がいちばん下がる牛</b>をタッチ。", sheet(h, ["dim", "milk", "scc", "rate"]), [s[0].code], `${s[0].code}号の高体細胞影響率は${s[0].rate}%。この牛を外すとバルクが約${s[0].rate}%下がります。`); });
function bigHerd() { const h = sortH([cow(R.i(10, 30)), cow(R.i(35, 44)), cow(R.i(64, 80)), cow(R.i(96, 122), { ai: null, ain: 0, due: null }), cow(R.i(125, 148)), cow(R.i(160, 200)), cow(R.i(210, 250)), cow(R.i(260, 300))]);
  h.forEach(c => { c.scc = [R.i(30, 180), R.i(30, 180), R.i(30, 180)]; });
  const mast = R.p([h[4], h[5], h[6]]); mast.scc = [R.i(50, 150), R.i(50, 150), R.i(1200, 2500)];
  const drop = h[2]; drop.milk = drop.prevM * R.n(.5, .58);
  const keto = h[0]; keto.fat = R.n(5.2, 5.8); keto.prot = R.n(2.55, 2.75);
  const late = h[3]; const fatc = h[7]; fatc.prot = R.n(3.6, 3.9);
  return { h, mast, drop, keto, late, fatc }; }
const ALL = ["par", "dim", "milk3", "fat", "prot", "scc3", "ai", "due"];
add(10, () => { const x = bigHerd(); return pick("order3", "見る順番①：<b>まず最初に対応する牛</b>（今月新しく体細胞数が跳ね上がった牛）をタッチ。", sheet(x.h, ALL, { cap: "　※▼▼＝大きな▼" }), [x.mast.code], `最初は体細胞数。${x.mast.code}号が今月初めて▲。次に乳量の大きな▼（${x.drop.code}号）、その次に繁殖（${x.late.code}号が未授精）の順です。`); });
add(10, () => { const x = bigHerd(); return pick("milkmk", "見る順番②：<b>乳量が急に落ちた牛</b>（大きな▼）をタッチ。", sheet(x.h, ALL, { cap: "　※▼▼＝大きな▼" }), [x.drop.code], `${x.drop.code}号：${f1(x.drop.prevM)}→${f1(x.drop.milk)}kg。「病」マークもなく、すぐ観察が必要。`); });
add(10, () => { const x = bigHerd(); return pick("ailate", "見る順番③：<b>授精が遅れている牛</b>をタッチ。", sheet(x.h, ALL, { cap: "　※▼▼＝大きな▼" }), [x.late.code], `${x.late.code}号は分娩後${x.late.dim}日で授精月日が空欄。授精適期の後半なのに未授精です。`); });
add(10, () => { const x = bigHerd(); return pick("fatearly", "応用：<b>エネルギー不足で体脂肪を分解している牛</b>をタッチ。", sheet(x.h, ALL, { cap: "　※▼▼＝大きな▼" }), [x.keto.code], `${x.keto.code}号：分娩後${x.keto.dim}日、乳脂率${f2(x.keto.fat)}%・蛋白質率${f2(x.keto.prot)}%。`); });
add(10, () => { const x = bigHerd(); return pick("prothigh", "応用：<b>過肥に注意して乾乳に入れる牛</b>をタッチ。", sheet(x.h, ALL, { cap: "　※▼▼＝大きな▼" }), [x.fatc.code], `${x.fatc.code}号：泌乳末期（${x.fatc.dim}日）で蛋白質率${f2(x.fatc.prot)}%。エネルギー過多です。`); });
add(10, () => { const pat = R.p([["分娩後日数が進むほど体細胞数が高い（表の下のほうに△▲が集中）", 0], ["2産以上の牛が、分娩直後から体細胞数が高い", 1], ["初産牛が、分娩直後から体細胞数が高い", 2]]);
  return choice("sccpat", `牛群のパターン：<b>${pat[0]}</b>。まず疑うのは？`, ["搾乳手順（過搾乳、前処理、ディッピング、真空圧）", "乾乳期の治療不足・管理の不備", "育成牛の管理や衛生（乳房炎乳を子牛に与えていないか）", "濃厚飼料の与えすぎ"], pat[1], "高い牛が成績表のどこに集まるかで、原因の見当がつきます。"); });

return { SRC, KEYS, GEN, R };
})();
