/* 牛群検定マスター道場の問題（tochigitfruits/gyugun-kentei の questions.js と同じ中身。直したら両方に反映する）。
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
    due: ["分娩<br>予定日", c => c.due ? (c.dueBold ? `<b>${c.due}</b>` : `<span class="thin">${c.due}</span>`) : ""],
    // 計算問題用（記号を付けない素の数値）
    milk0: ["乳量<br>kg", c => f1(c.milk)], pm0: ["前月乳量<br>kg", c => f1(c.prevM)], sccv: ["体細胞数<br>千個/ml", c => String(c.scc[2])],
    sccv3: ["体細胞数 千個/ml<br><small>前々月→前月→今月</small>", c => c.scc.join("→")],
    od: ["空胎<br>日数", c => c.od == null ? "" : String(c.od)], fa: ["初回授精<br>日数", c => c.fa == null ? "" : String(c.fa)], st: ["状態", c => c.st || "搾乳"] };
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
add(1, () => choice("order", "個体検定日成績（様式A）の牛は、どんな順番で並んでいる？", ["分娩後日数（搾乳日数）の順", "牛コード（耳標番号）の順", "検定日乳量の多い順", "産次（年齢）の若い順"], 0, "上ほど分娩直後、下ほど泌乳末期です。泌乳ステージごとにまとめて読めるようになっています。"));
add(1, () => { const h = sortH(herd(7, 8, 300)); const top = h[0], bot = h[h.length - 1];
  return pick("order", "この表で、<b>分娩していちばん日が浅い牛</b>をタッチ。", sheet(h, ["par", "dim", "milk"]), [top.code], `分娩後日数順なので、いちばん上の${top.code}号（${top.dim}日）です。いちばん下の${bot.code}号は泌乳末期。`); });
add(1, () => choice("lines", "成績表に入っている2本の太線は、分娩後何日の区切り？", ["45日と150日", "30日と100日", "60日と305日", "21日と280日"], 0, "45日まで＝泌乳初期、45〜150日＝泌乳ピーク・授精適期、150日以降＝妊娠が確定しているべき時期、と読み分けます。"));
add(1, () => { const h = sortH(herd(8, 10, 290)); const mid = h.filter(c => c.dim >= 45 && c.dim < 150);
  if (!mid.length) h.splice(2, 0, cow(90)), sortH(h);
  const m2 = h.filter(c => c.dim >= 45 && c.dim < 150);
  return pick("lines", "<b>授精適期（太線と太線の間）</b>にいる牛をすべてタッチ。", sheet(h, ["dim", "milk", "ai"]), m2.map(c => c.code), `太線の間＝分娩後45〜150日の牛です：${codes(m2)}。`); });
add(1, () => choice("order3", "牛群検定に慣れていない人が成績表を見るとき、すすめられている順番は？", ["①体細胞数 → ②乳量 → ③繁殖", "①乳量 → ②乳脂率 → ③体細胞数", "①繁殖 → ②乳量 → ③体細胞数", "①乳蛋白質率 → ②MUN → ③乳量"], 0, "緊急性の高い順です（乳房炎 ＞ 周産期病 ＞ 繁殖障害）。飼料のチェックはその次の段階。"));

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
add(3, () => choice("sccnew", "今月初めて▲がついた牛がいた。まず取るべき対応は？", ["搾乳の順番を最後にして、早めに検査・治療する", "乳量が多いので、次の検定日まで様子を見る", "すぐに淘汰して、牛群から外してしまう", "濃厚飼料を増やして、体力をつけさせる"], 0, "新規感染の疑い。ほかの牛にうつさないよう搾乳順を最後にし、早期に検査・治療します。"));
add(3, () => choice("sccchr", "何か月も▲が続いている牛がいる。考えるべきことは？", ["生乳ラインから外す・早めに乾乳して治療する、などの経営判断", "体細胞数は季節で変わるので、気にせずそのまま搾乳を続ける", "授精を早めて、次の分娩で体細胞数をリセットさせる", "粗飼料を減らして乳量を落とし、乳房の負担を軽くする"], 0, "慢性乳房炎の可能性。高体細胞影響率も見て、治療に専念させるかを判断します。"));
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
add(4, () => choice("renzoku", "泌乳末期の牛のほとんどに▽▼が連続してついている。何が考えられる？", ["牛群全体の飼養管理が合っておらず、過肥になりやすい", "乳房炎の牛がいない、乳量の落ち方として理想的な状態", "授精が早すぎて、泌乳末期の乳量が下がっている", "検定日の記録ミスで、乳量が少なく記録されている"], 0, "乳量が早く落ちるのに同じエサを与え続けると過肥になり、次の分娩で周産期病にかかりやすくなります。"));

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
add(5, () => choice("vwp", "分娩後すぐ授精せず、子宮の回復を待つ期間（VWP）。一般にすすめられる日数は？", ["60日（初産は80日とする場合も）", "21日（発情1周期ぶん）", "150日（2本目の太線まで）", "305日（泌乳期間の長さ）"], 0, "45日ラインより上の牛が未授精なのは正常です。"));
add(5, () => { const x = repHerd(); return pick("ailate", "<b>授精が遅れていて、トラブルが疑われる牛</b>をタッチ（授精月日が空欄の牛に注目）。", sheet(x.h, REP, { cap: "　※分娩予定日の太字＝確認済み" }), [x.late.code], `${x.late.code}号は分娩後${x.late.dim}日で未授精。${x.vwp.code}号（${x.vwp.dim}日）はまだVWP期間なので未授精で正常です。`); });
add(5, () => { const x = repHerd(); return pick("l150", "<b>150日ラインを越えているのに妊娠が確認できていない牛</b>をタッチ。", sheet(x.h, REP, { cap: "　※分娩予定日の太字＝確認済み" }), [x.open.code], `${x.open.code}号は分娩後${x.open.dim}日、授精${x.open.ain}回でも分娩予定日が空欄。繁殖障害を疑い、治療か断念かを判断します。`); });
add(5, () => { const x = repHerd(); return pick("preg", "<b>妊娠鑑定で確かめたほうがよい牛</b>をタッチ（分娩予定日が細字＝コンピュータの自動判定）。", sheet(x.h, REP, { cap: "　※分娩予定日の太字＝確認済み、細字＝自動判定" }), [x.thin.code], `${x.thin.code}号の予定日は細字（NR70法）。授精後70日間、次の授精報告がないだけなので、報告もれの未妊娠牛かもしれません。${x.bold.code}号は太字で確認済み。`); });
add(5, () => choice("preg", "NR70法とは？", ["授精報告から70日間、次の授精報告がなければ妊娠とみなす自動判定", "分娩後70日になったら必ず授精する、という授精開始の決まり", "70日ごとに体細胞数を測って、乳房炎の牛を見つける方法", "乾乳期間を70日とって、次の泌乳に備える乾乳のやり方"], 0, "便利ですが推定です。妊娠鑑定で確認して報告（繁殖コードP）すると、予定日が太字になります。"));
add(5, () => choice("ailate", "授精月日の欄が空欄の牛が、分娩後97日になっている。どう読む？", ["授精適期なのに未授精。発情が弱い・周産期病などを疑い獣医師に相談", "まだVWP（授精を休む期間）なので、未授精でも問題はない", "授精月日が空欄なのは、すでに妊娠が確定しているという意味", "乳量が落ちてきたので、授精よりも先に乾乳に入るべき時期"], 0, "45〜150日の間に初回授精を済ませるのが目標。100日近い未授精はトラブルのサインです。"));

// Lv6 乳脂率
function fatHerd() { const h = sortH([cow(R.i(8, 30)), cow(R.i(15, 40)), cow(R.i(55, 90)), cow(R.i(95, 140)), cow(R.i(100, 145)), cow(R.i(170, 220)), cow(R.i(240, 300))]);
  h[0].fat = R.n(5.2, 5.9); h[0].prot = R.n(2.55, 2.75); h[1].fat = R.n(4.1, 4.5); const low = R.p([h[2], h[3]]); low.fat = R.n(2.8, 3.25); h.filter(c => c !== h[0] && c !== low && c !== h[1]).forEach(c => c.fat = R.n(3.7, 4.2));
  return { h, early: h[0], low }; }
add(6, () => { const x = fatHerd(); return pick("fatearly", "<b>体脂肪を削って乳を出している疑い</b>のある牛をタッチ（泌乳初期で乳脂率5%超）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.early.code], `${x.early.code}号：分娩後${x.early.dim}日、乳脂率${f2(x.early.fat)}%・蛋白質率${f2(x.early.prot)}%。エネルギー不足で体脂肪を分解しています。`); });
add(6, () => { const x = fatHerd(); return pick("fatmid", "<b>粗飼料の食い込みが足りない疑い</b>のある牛をタッチ（泌乳ピーク期で乳脂率3.3%以下）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.low.code], `${x.low.code}号：分娩後${x.low.dim}日、乳脂率${f2(x.low.fat)}%。乳量に見合う粗飼料を食べられていません。`); });
add(6, () => choice("fatmid", "乳脂率は、飼養管理では主に何の指標として見る？", ["粗飼料の食い込み", "濃厚飼料（エネルギー）の充足", "蛋白飼料の過不足", "乳房炎の有無"], 0, "粗飼料がルーメンで乳脂肪の原料（VFA）を作ります。蛋白質率はエネルギー、MUNは蛋白飼料の指標。"));
add(6, () => choice("fatearly", "分娩直後の牛で乳脂率5.4%、蛋白質率2.6%。原因としてまず見直すのは？", ["乾乳期の過肥など、分娩前（クロースアップ期）の管理", "搾乳の順番と、ミルカーを付けるまでの前処理の手順", "授精のタイミングと、発情を見つけるための観察回数", "ミルカーの真空圧と、ライナーの交換時期などの点検"], 0, "過肥で分娩すると食い込みが落ち、体脂肪を一気に分解します。脂肪肝や繁殖成績の悪化につながります。"));
add(6, () => choice("fathigh", "泌乳ステージに関係なく、どの牛も乳脂率が高い（バルクで4%超）。チェックすべきは？", ["酪酸発酵したサイレージや、油脂飼料の過剰", "粗飼料の不足や、細かく切りすぎた粗飼料", "乳房炎の牛が多く、乳成分が変わっている", "授精の遅れで、泌乳末期の牛が増えている"], 0, "一部の牛ではなく全体に高いときは、飼料そのものを疑います。"));
add(6, () => choice("fatmid", "生乳出荷の乳脂率の基準は？", ["3.5%", "3.0%", "4.0%", "2.8%"], 0, "3.5%が出荷基準。泌乳ピーク期の個体で3.3%以下は要注意です。"));

// Lv7 乳蛋白質率
function protHerd() { const h = sortH([cow(R.i(20, 40)), cow(R.i(60, 90)), cow(R.i(95, 140)), cow(R.i(160, 200)), cow(R.i(230, 260)), cow(R.i(265, 310))]);
  h.forEach(c => c.prot = R.n(3.05, 3.35)); const low = R.p([h[1], h[2]]); low.prot = R.n(2.5, 2.75); const fatc = h[5]; fatc.prot = R.n(3.6, 4.0); h[4].prot = R.n(3.3, 3.45);
  return { h, low, fatc }; }
add(7, () => { const x = protHerd(); return pick("protlow", "<b>エネルギー不足の疑い</b>がある牛をタッチ（泌乳初期〜中期で蛋白質率2.8%未満）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.low.code], `${x.low.code}号：分娩後${x.low.dim}日で蛋白質率${f2(x.low.prot)}%。濃厚飼料を食い込めておらず、繁殖にも影響します。`); });
add(7, () => { const x = protHerd(); return pick("prothigh", "<b>太りすぎに注意する牛</b>をタッチ（泌乳末期で蛋白質率3.5%超）。", sheet(x.h, ["dim", "milk", "fat", "prot"]), [x.fatc.code], `${x.fatc.code}号：分娩後${x.fatc.dim}日で蛋白質率${f2(x.fatc.prot)}%。エネルギー過多。過肥のまま乾乳に入れないこと。`); });
add(7, () => choice("protlow", "乳蛋白質率は、飼養管理では主に何の指標？", ["濃厚飼料（エネルギー）の充足", "粗飼料（繊維）の食い込み", "乳房炎（体細胞）の有無", "発情（繁殖機能）の強さ"], 0, "エネルギーが足りないとルーメン微生物が蛋白を作れず、蛋白質率が下がります。"));
add(7, () => choice("prothigh", "泌乳末期に蛋白質率が高すぎる牛を、そのまま乾乳に入れると起こりやすいのは？", ["分娩後のケトーシス・繁殖障害・肝機能障害", "乳房炎が治りやすくなり、体細胞数が下がる", "次の泌乳で乳量が増え、乳成分も高くなる", "発情が強くなり、受胎率が大きく上がる"], 0, "過肥の牛は分娩後に食い込めず、体脂肪を急に分解します。乾乳期・泌乳末期のBCSは3.50以内が目安。"));
add(7, () => choice("protlow", "泌乳中期（45〜150日）の蛋白質率で、望ましい水準は？", ["2.8%以上、できれば3.0%以上", "2.0%以上、できれば2.4%以上", "3.8%以上、できれば4.0%以上", "4.5%以上、できれば5.0%以上"], 0, "授精適期なので、繁殖機能と乳量の両方に十分なエネルギーが必要です。"));

// Lv8 P/F比・MUN
add(8, () => { const p = R.p([[3.3, 3.2, 0], [3.1, 4.0, 1], [3.2, 3.8, 2]]); const v = p[0] / p[1];
  return choice("pf", `蛋白質率 ${f1(p[0])}%、乳脂率 ${f1(p[1])}% の牛群。P/F比は <b>${f2(v)}</b>。どう読む？`, ["1.0以上：濃厚飼料が多すぎる", "0.8未満：低栄養で乳量が減る", "適正範囲（0.8〜1.0未満）", "体細胞数が高い"], p[2], "P/F比＝蛋白質率÷乳脂率。1.0以上は濃厚飼料過多、0.8未満は低栄養。"); });
add(8, () => choice("pf", "P/F比が便利な理由は？", ["乳脂率も蛋白質率も季節で変わるが、比にすると季節の影響を除けるから", "体細胞数を測らなくても、比から乳房炎の牛を見つけられるから", "比を見れば、妊娠鑑定をしなくても妊娠しているかがわかるから", "乳量を測らなくても、比から1日の出荷乳量を計算できるから"], 0, "乳成分は冬に高く夏に低くなります。比にすれば夏と冬で同じ目安が使えます。"));
add(8, () => { const v = R.p([5.5, 9, 12, 15, 18.5, 21]); const a = v > 16 ? 2 : v < 8 ? 0 : 1;
  return choice("munrng", `個体乳のMUNが <b>${v} mg/dl</b>。適正範囲（8〜16）とくらべると？`, ["低い", "適正範囲内", "高い", "MUNでは判断できない"], a, "MUNの適正範囲は個体乳で8〜16、バルク乳で10〜14 mg/dl。"); });
function munHerd() { const h = sortH([cow(R.i(50, 80)), cow(R.i(85, 120)), cow(R.i(125, 160)), cow(R.i(170, 210)), cow(R.i(220, 250)), cow(R.i(260, 300))]);
  h.forEach(c => { c.mun = R.n(9.5, 14); c.prot = R.n(3.1, 3.35); });
  const hi = R.p([h[0], h[1]]); hi.mun = R.n(17.5, 21); hi.prot = R.n(2.85, 3.05); const both = R.p([h[4], h[5]]); both.mun = R.n(17, 20); both.prot = R.n(3.65, 3.95); return { h, hi, both }; }
add(8, () => { const x = munHerd(); return pick("munhigh", "<b>蛋白飼料が多すぎる（またはエネルギーが足りない）疑い</b>の牛をタッチ：MUNが高く、蛋白質率は高くない牛。", sheet(x.h, ["dim", "milk", "prot", "mun"]), [x.hi.code], `${x.hi.code}号：MUN ${f1(x.hi.mun)}・蛋白質率${f2(x.hi.prot)}%。${x.both.code}号は両方高いので「どちらも過給」です。`); });
add(8, () => { const x = munHerd(); return pick("munhigh", "<b>濃厚飼料も蛋白飼料も与えすぎ</b>の疑いがある牛をタッチ：蛋白質率もMUNも高い牛。", sheet(x.h, ["dim", "milk", "prot", "mun"]), [x.both.code], `${x.both.code}号：蛋白質率${f2(x.both.prot)}%・MUN ${f1(x.both.mun)}。泌乳中期〜後期に多く、過肥になりやすい。`); });
add(8, () => choice("munrng", "MUN（乳中尿素態窒素）は主に何の指標？", ["蛋白飼料の過不足と、エネルギーとのバランス", "乳房炎の有無と、乳房の中の炎症の強さ", "粗飼料の食い込みと、ルーメンの動きの強さ", "妊娠の有無と、妊娠してからの日数"], 0, "ルーメンで余ったアンモニアが尿素になって乳に出たもの。MUNが高いと蹄病や繁殖障害の原因にもなります。"));

// Lv9 牛群の繁殖成績
function herdStat(v) { return `<div class="sheetw"><table class="sheet"><caption>牛群の成績（${v.name}）</caption><tr><th>平均分娩間隔</th><th>平均空胎日数</th><th>分娩後初回授精</th><th>平均搾乳日数</th><th>搾乳牛率</th></tr>
  <tr><td>${v.ci}日</td><td>${v.od}日</td><td>${v.fa}日</td><td>${v.dim}日</td><td>${v.rate}%</td></tr></table></div>`; }
add(9, () => choice("ci", "牛群検定で目標とされる分娩間隔と空胎日数は？", ["分娩間隔380日・空胎日数100日", "分娩間隔450日・空胎日数170日", "分娩間隔305日・空胎日数21日", "分娩間隔500日・空胎日数200日"], 0, "分娩間隔＝空胎日数＋妊娠期間（約280日）。"));
add(9, () => { const good = { name: "A牧場", ci: R.i(378, 395), od: R.i(98, 112), fa: R.i(62, 78), dim: R.i(158, 172), rate: R.i(84, 87) }, bad = { name: "B牧場", ci: R.i(440, 480), od: R.i(160, 200), fa: R.i(98, 118), dim: R.i(205, 240), rate: R.i(80, 86) };
  const two = R.sh([good, bad]); two[0].name = "A牧場"; two[1].name = "B牧場";
  return choice("ci", "繁殖が遅れているのはどちらの牧場？", ["A牧場", "B牧場", "どちらも良好", "この表ではわからない"], two.indexOf(bad), `${bad.name}は分娩間隔${bad.ci}日・空胎${bad.od}日・平均搾乳日数${bad.dim}日。目標（380日・100日・160日）を大きく超えています。`, herdStat(two[0]) + herdStat(two[1])); });
add(9, () => { const v = { name: "C牧場", ci: R.i(400, 420), od: R.i(120, 140), fa: R.i(100, 115), dim: R.i(180, 195), rate: 85 };
  return choice("firstai", `この牧場は初回授精が平均<b>${v.fa}日</b>。何が考えられる？`, ["分娩後の子宮回復が良くない。乾乳期のBCSや栄養管理を見直す", "授精が早すぎる。VWPを長くして、初回授精を遅らせる", "乳房炎が多い。搾乳手順とミルカーの点検を優先する", "粗飼料が多すぎる。濃厚飼料を増やして乳量を上げる"], 0, "初回授精は60日ごろ（遅くとも99日まで）。100日程度になる牛群は、乾乳期の管理に原因があることが多い。", herdStat(v)); });
add(9, () => choice("dim", "平均搾乳日数が220日の牛群。どんな状態？", ["繁殖が遅れ、乳量の落ちた泌乳末期の牛が多い（目標は160日）", "分娩直後の牛が多く、泌乳ピークの牛がそろった理想的な状態", "乾乳牛が多すぎて、搾乳している牛の割合が低い状態", "初産牛ばかりで、乳量のピークが低く長く続いている状態"], 0, "平均搾乳日数は繁殖成績の結果です。長いほど、同じ頭数でも出荷乳量が少なくなります。"));
add(9, () => choice("dim", "搾乳牛率（搾乳牛÷経産牛）の目標は？", ["約85%", "約50%", "約100%", "約65%"], 0, "乾乳期間60日・分娩間隔380日ならおよそ85%。低いと乾乳牛が多すぎ（乾乳期間が長い）です。"));
add(9, () => choice("firstai", "分娩後初回授精の目安は？", ["2産以上は60日ごろ、初産は80日ごろ（遅くとも99日まで）", "全頭とも分娩後21日ごろ（最初の発情ですぐに授精する）", "全頭とも150日を過ぎてから（乳量が落ち着いてから）", "乳量が20kgを切ってから（泌乳末期に入ってから）"], 0, "空胎日数の分布では、分娩後78日目に受胎する牛が最も多いとされています。"));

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

/* ===================== 計算問題・ミニ成績表・上級（Lv.11〜15） =====================
   式の出所（区分のみ。URLは付けない）：
   [乳成分] 乳脂率・乳蛋白質率(%)＝成分量(kg)÷乳量(kg)×100 … 乳成分率の定義（一般的な乳質の用語）
   [P/F]   P/F比＝乳蛋白質率÷乳脂率 … 読み方の目安（1.0以上・0.8未満）は既存の肝 pf（SRC.a208）と同じ
   [FCM]   4%乳脂補正乳量 FCM(kg)＝0.4×乳量＋15×乳脂量 … 一般的な乳牛栄養学の式（Gainesの式）
   [LS]    リニアスコア LS＝log2(体細胞数[千個/ml]÷100)＋3 … 体細胞数の対数変換（一般的な定義）。
           283千個＝100×2^1.5 でLS 4.5（整数に丸めて5）＝△の境、1,132千個≒100×2^3.5 でLS 6.5（7）＝▲の境（SRC.a9）
   [バルク] 混ぜた乳の体細胞数＝Σ(乳量×体細胞数)÷Σ乳量 … 加重平均（算数）
   [繁殖]  分娩間隔＝空胎日数＋妊娠期間（約280日。問題文でも280日と与える）、妊娠率＝発情発見率×受胎率、
           受胎に要した授精回数＝授精延べ回数÷受胎頭数 … 一般的な繁殖指標の定義（目標値は既存の肝 ci・firstai、SRC.a19・a154）
   [牛群]  経産牛1頭当たり乳量＝出荷乳量÷平均経産牛頭数、更新率＝除籍頭数÷平均経産牛頭数×100、
           搾乳牛率＝搾乳牛÷経産牛×100（SRC.a19）、平均搾乳日数＝搾乳牛の分娩後日数の平均 … 算数としての定義
   [9マス] 乳蛋白質率（エネルギーの指標）×MUN（蛋白飼料の指標）の組み合わせで飼料バランスを読む、
           一般的な飼料設計の考え方（既存の肝 munhigh・protlow・prothigh、SRC.a25・mun）。区切りの値は問題文で与える。
   損失額などの単価・目標値は、問題文の中で「仮に」と与える（実際の価格は示さない）。 */
Object.assign(KEYS, {
  pct:    { t: "乳成分率(%)＝成分量(kg)÷乳量(kg)×100", b: "乳脂率も乳蛋白質率も、1日の乳量に対する成分の重さの割合。乳脂量1.20kg・乳量30.0kgなら 1.20÷30.0×100＝4.00%。逆に 成分量＝乳量×成分率÷100。", s: "" },
  fcm:    { t: "4%乳脂補正乳量（FCM）＝0.4×乳量＋15×乳脂量", b: "乳脂率のちがう牛どうしの乳量を、乳脂率4%の乳に直してくらべる式。乳量が多くても乳脂率が低いと、FCMでは逆転することがある。", s: "" },
  persist:{ t: "泌乳持続性は「今月÷前月」で見る", b: "検定日乳量の前月比（今月÷前月×100）。100%に近いほど減り方がゆるやか＝持続性が高い。急に下がった牛は▽▼の記号と合わせて原因を探す。", s: "a9" },
  ls:     { t: "リニアスコア：100千個で3、2倍ごとに＋1", b: "LS＝log2(体細胞数÷100千個)＋3。50千個で2、200千個で4、400千個で5、800千個で6。整数に丸めると、283千個以上がLS5以上（△）、1,132千個以上がLS7以上（▲）。", s: "a9" },
  bulk:   { t: "バルク乳の体細胞数は「乳量の重みつき平均」", b: "Σ(乳量×体細胞数)÷Σ乳量。体細胞数が高くても乳量の少ない牛の影響は小さく、乳量の多い牛の影響は大きい。", s: "" },
  share:  { t: "外す牛は「体細胞数」より「乳量×体細胞数」で考える", b: "体細胞数が高くても乳量の少ない牛を外す効果は小さい。牛群の体細胞の総数（乳量×体細胞数の合計）に占める割合が大きい牛ほど効果が大きいが、外すと乳量も減るので、正確には「外した後の重みつき平均」でくらべる。", s: "a9" },
  cicalc: { t: "分娩間隔＝空胎日数＋妊娠期間（約280日）", b: "空胎日数（分娩から受胎まで）を1日のばすと、分娩間隔も1日のびる。空胎日数100日なら分娩間隔は約380日。", s: "a19" },
  prate:  { t: "妊娠率＝発情発見率×受胎率", b: "発情発見率50%・受胎率40%なら、その期間に妊娠するのは 0.5×0.4＝20%。発情を見つけられないと、受胎率が良くても妊娠率は上がらない。", s: "" },
  aipc:   { t: "受胎に要した授精回数＝授精延べ回数÷受胎頭数", b: "1頭が受胎するまでに何回授精したか。数字が大きいほど受胎率が低い（精液代・日数がかさむ）。", s: "" },
  dryoff: { t: "乾乳の時期は「分娩予定日から逆算」", b: "授精日から妊娠期間（約280日）で分娩予定日、そこから乾乳期間（よく使われるのは約60日）をさかのぼって乾乳日を決める。", s: "" },
  loss:   { t: "空胎がのびた日数×1日の損失＝損失の見積もり", b: "目標をこえた空胎日数を合計し、1日あたりの損失（単価）をかけると概算できる。単価は経営ごとにちがうので、自分の数字で計算する。", s: "a19" },
  percow: { t: "経産牛1頭当たり乳量＝出荷乳量÷平均経産牛頭数", b: "搾乳牛でなく経産牛（乾乳牛を含む）で割るので、乾乳期間や分娩間隔が長いと下がる。牛群の生産力をくらべる基本の数字。", s: "" },
  cull:   { t: "更新率（除籍率）＝除籍頭数÷平均経産牛頭数×100", b: "1年間に牛群から出ていった経産牛の割合。高すぎると後継牛が足りなくなり、低すぎると能力の低い牛が残りやすい。", s: "" },
  avgdim: { t: "平均搾乳日数は搾乳牛だけで平均する", b: "乾乳牛は入れない。平均が長い（目安の160日を大きくこえる）牛群は、繁殖が遅れて泌乳末期の牛が多い。", s: "a19" },
  m305:   { t: "305日乳量は「検定日乳量×代表する日数」の合計で近似できる", b: "各検定日の乳量が前後の一定日数を代表すると考えて足し合わせる。実際の成績表は決められた方法で計算されるが、考え方は同じ。", s: "" },
  grid:   { t: "蛋白質率×MUNの9マスで飼料バランスを読む", b: "蛋白質率はエネルギー（濃厚飼料）の充足、MUNは蛋白飼料の過不足の目安。両方の高低を組み合わせると、何が多すぎ・足りないかの見当がつく。区切りの値は地域・時期で変わるので、指導機関の目安を使う。", s: "a25" }
});
const rnd = (v, dp) => { const p = Math.pow(10, dp); return Math.round(v * p + (v >= 0 ? 1e-7 : -1e-7)) / p; };
const comma = v => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const fx = (v, dp) => dp === 0 ? comma(Math.round(v)) : v.toFixed(dp);
const RNDTXT = ["整数で（小数第1位を四捨五入）", "小数第1位まで（第2位を四捨五入）", "小数第2位まで（第3位を四捨五入）"];
/* 数値入力の問題。ans は表示した数値から計算した正解、tol は許容誤差（問題文に明記する） */
function num(key, q, sh, ans, dp, unit, ex, tol) {
  tol = tol == null ? Math.pow(10, -dp) : tol;
  const a = rnd(ans, dp);
  return { key, type: "n", q: q + `<span class="knote">答えは${unit ? ` <b>${unit}</b> の単位` : "単位なしの数"}で、${RNDTXT[dp]}。${tol ? `±${fx(tol, dp)}まで正解。` : "ぴったりで正解。"}</span>`,
    sheet: sh || "", ans: a, dp, unit, tol, ex: ex + `<br><b>答え：${fx(a, dp)} ${unit}</b>` };
}
/* 入力の読みとり：全角数字・全角ピリオド・カンマ・単位つきでもよい。読めなければ null */
function parseNum(s) {
  s = String(s == null ? "" : s).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[．。]/g, ".").replace(/[－−ー‐]/g, "-").replace(/[,，、\s]/g, "").replace(/^[^\d.\-]+/, "").replace(/[^\d.]+$/, "");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return parseFloat(s);
}
const numOK = (q, v) => v != null && Math.abs(v - q.ans) <= q.tol + 1e-9;
const tbl = (cap, heads, rows) => `<div class="sheetw"><table class="sheet"><caption>${cap}</caption><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map((v, i) => `<td${i ? "" : ' class="cd"'}>${v}</td>`).join("")}</tr>`).join("")}</table></div>`;
/* 小さな表をつくる：牛の数値は表示する桁に丸めてから使う（正解は表示値から計算） */
function miniHerd(n, lo, hi) { const h = sortH(herd(n, lo, hi)); h.forEach(c => { c.milk = rnd(c.milk, 1); c.fat = rnd(c.fat, 2); c.prot = rnd(c.prot, 2); c.mun = rnd(c.mun, 1); }); return h; }
const pickN = (arr, n) => R.sh(arr).slice(0, n);

/* --- 個別の問題をつくる関数（レベルに組み込んで使う） --- */
// [乳成分] 乳脂率・乳蛋白質率を成分量から
function qPct(kind) {
  const isF = kind === "fat", milk = rnd(R.n(16, 44), 1), pct = isF ? R.n(2.9, 5.4) : R.n(2.55, 3.8), kg = rnd(milk * pct / 100, 2);
  const ans = kg / milk * 100, nm = isF ? "乳脂" : "乳蛋白質", dim = R.i(10, 300);
  let read = "";
  if (isF) { const a = rnd(ans, 2); read = dim < 45 && a > 5 ? "泌乳初期で5%超：体脂肪を分解しているサイン。" : dim >= 45 && dim < 150 && a <= 3.3 ? "泌乳ピーク期で3.3%以下：粗飼料の食い込み不足を疑う。" : ""; }
  else { const a = rnd(ans, 2); read = dim < 150 && a < 2.8 ? "泌乳初期〜中期で2.8%未満：エネルギー不足を疑う。" : dim >= 250 && a > 3.5 ? "泌乳末期で3.5%超：太りすぎに注意。" : ""; }
  return num("pct", `分娩後${dim}日の牛。検定日の乳量 <b>${f1(milk)} kg</b>、${nm}量 <b>${f2(kg)} kg</b>。この牛の<b>${nm}率</b>は何%？`, "", ans, 2, "%",
    `${nm}率＝${nm}量÷乳量×100＝${f2(kg)}÷${f1(milk)}×100＝${(kg / milk * 100).toFixed(4)}…%。${read}`);
}
// [乳成分] 成分量を成分率から
function qKg() {
  const milk = rnd(R.n(18, 42), 1), fat = rnd(R.n(3.0, 4.8), 2), ans = milk * fat / 100;
  return num("pct", `乳量 <b>${f1(milk)} kg</b>、乳脂率 <b>${f2(fat)} %</b> の牛。1日の<b>乳脂量</b>は何kg？`, "", ans, 2, "kg", `乳脂量＝乳量×乳脂率÷100＝${f1(milk)}×${f2(fat)}÷100＝${(milk * fat / 100).toFixed(4)}…kg。`);
}
// [P/F] 率から
function qPF() {
  const fat = rnd(R.n(3.0, 4.6), 2), prot = rnd(R.n(2.7, 3.7), 2), v = prot / fat, a = rnd(v, 2);
  const read = a >= 1.0 ? "1.0以上：濃厚飼料が多すぎる傾向。" : a < 0.8 ? "0.8未満：低栄養（エネルギー不足）の傾向。" : "0.8〜1.0未満：目安の範囲内。";
  return num("pf", `乳脂率 <b>${f2(fat)} %</b>、乳蛋白質率 <b>${f2(prot)} %</b>。<b>P/F比</b>は？`, "", v, 2, "", `P/F比＝蛋白質率÷乳脂率＝${f2(prot)}÷${f2(fat)}＝${v.toFixed(4)}…。${read}`);
}
// [P/F] 成分量から（率にしなくても比は同じ）
function qPFkg() {
  const milk = rnd(R.n(20, 40), 1), fk = rnd(milk * R.n(3.1, 4.6) / 100, 2), pk = rnd(milk * R.n(2.7, 3.6) / 100, 2), v = pk / fk;
  return num("pf", `乳量 ${f1(milk)} kg、乳脂量 <b>${f2(fk)} kg</b>、乳蛋白質量 <b>${f2(pk)} kg</b> の牛。<b>P/F比</b>は？`, "", v, 2, "",
    `どちらも同じ乳量で割るので、P/F比＝蛋白質率÷乳脂率＝蛋白質量÷乳脂量＝${f2(pk)}÷${f2(fk)}＝${v.toFixed(4)}…（率を出してから割っても同じ：${(pk / milk * 100).toFixed(2)}÷${(fk / milk * 100).toFixed(2)}）。`);
}
// [FCM]
function qFCM() {
  const milk = rnd(R.n(18, 45), 1), fat = rnd(R.n(3.0, 5.0), 2), fk = milk * fat / 100, v = 0.4 * milk + 15 * fk;
  return num("fcm", `乳量 <b>${f1(milk)} kg</b>、乳脂率 <b>${f2(fat)} %</b> の牛の<b>4%乳脂補正乳量（FCM）</b>は何kg？<br><span class="small">式：FCM＝0.4×乳量＋15×乳脂量（乳脂量＝乳量×乳脂率÷100）</span>`, "", v, 1, "kg",
    `乳脂量＝${f1(milk)}×${f2(fat)}÷100＝${fk.toFixed(3)}kg。FCM＝0.4×${f1(milk)}＋15×${fk.toFixed(3)}＝${(0.4 * milk).toFixed(2)}＋${(15 * fk).toFixed(2)}＝${v.toFixed(2)}kg。乳脂率が4%より${fat > 4 ? "高いので、FCMは実際の乳量より多く" : fat < 4 ? "低いので、FCMは実際の乳量より少なく" : "ちょうどなので同じに"}なります。`, 0.1);
}
// [FCM] 表からFCMのいちばん多い牛（乳量1位とFCM1位がちがう表）
function qFCMpick() {
  let h, fc, ok = false, g = 0;
  while (!ok && g++ < 200) {
    h = miniHerd(5, 30, 260); h.forEach(c => { c.fat = rnd(R.n(3.0, 4.9), 2); });
    fc = h.map(c => 0.4 * c.milk + 15 * c.milk * c.fat / 100);
    const iF = fc.indexOf(Math.max(...fc)), iM = h.map(c => c.milk).indexOf(Math.max(...h.map(c => c.milk)));
    const s = fc.slice().sort((a, b) => b - a); ok = iF !== iM && s[0] - s[1] >= 0.4;
  }
  const i = fc.indexOf(Math.max(...fc)), top = h[i];
  return pick("fcm", "乳脂率4%に直してくらべると（<b>4%FCM＝0.4×乳量＋15×乳脂量</b>）、いちばん多く出している牛はどれ？ タッチして選ぶ。", sheet(h, ["dim", "milk0", "fat"], { noLine: true }), [top.code],
    "各牛のFCM：" + h.map((c, j) => `${c.code}号 ${fc[j].toFixed(1)}kg`).join("、") + `。乳量がいちばん多い牛とはちがい、乳脂率の高い${top.code}号が1位です。`);
}
// [持続性] 今月÷前月
function qPersist() {
  let prev, now, v, mk, g = 0;
  do { prev = rnd(R.n(24, 42), 1); now = rnd(prev * R.n(0.55, 1.02), 1); v = now / prev * 100; mk = milkMark(now, prev); } while ([90, 80, 60].some(b => Math.abs(v - b) < 0.15) && g++ < 100);
  const d = (prev - now) / prev * 100;
  return num("persist", `前月の検定日乳量 <b>${f1(prev)} kg</b>、今月 <b>${f1(now)} kg</b>。前月比（<b>今月÷前月×100</b>）は何%？`, "", v, 1, "%",
    `${f1(now)}÷${f1(prev)}×100＝${v.toFixed(3)}…%。${mk ? `前月より約${d.toFixed(1)}%減。成績表では${mk === "▼▼" ? "大きな▼（40%以上減）" : mk === "▼" ? "▼（20〜40%減）" : "▽（10〜20%減）"}がつく減り方です。` : "減少は10%未満で記号はつきません。"}`);
}
// [乳量] 減少率
function qDrop() {
  let prev, now, v, g = 0;
  do { prev = rnd(R.n(25, 42), 1); now = rnd(prev * (1 - R.p([R.n(.03, .09), R.n(.11, .19), R.n(.21, .38), R.n(.41, .55)])), 1); v = (prev - now) / prev * 100; } while ([10, 20, 40].some(b => Math.abs(v - b) < 0.15) && g++ < 100);
  const mk = milkMark(now, prev);
  return num("milkmk", `前月の乳量 <b>${f1(prev)} kg</b>、今月 <b>${f1(now)} kg</b> の牛。前月からの<b>減少率</b>は何%？`, "", v, 1, "%",
    `減少率＝(前月−今月)÷前月×100＝(${f1(prev)}−${f1(now)})÷${f1(prev)}×100＝${v.toFixed(3)}…%。記号は${mk === "▼▼" ? "大きな▼（40%以上減）" : mk === "▼" ? "▼（20〜40%減）" : mk === "▽" ? "▽（10〜20%減）" : "なし（10%未満）"}。`);
}
// [LS] 2のべき乗（暗算できる値）
function qLS2() {
  const k = R.i(-2, 5), s = 100 * Math.pow(2, k), v = k + 3;
  return num("ls", `体細胞数 <b>${comma(s)}千個/ml</b> の牛の<b>リニアスコア（LS）</b>は？<br><span class="small">LS＝log2(体細胞数÷100千個)＋3（100千個でLS3、2倍になるごとに＋1）</span>`, "", v, 0, "",
    `${comma(s)}÷100＝${s / 100}＝2の${k}乗。LS＝${k}＋3＝${v}。${v >= 5 ? "LS5以上（283千個以上）なので△以上がつく高体細胞です。" : "LS5未満なので記号はつきません。"}`, 0);
}
// [LS] 任意の値を整数に丸める（境目の近くは出さない）
function qLSr() {
  let s, ls, g = 0; do { s = R.i(30, 3000); ls = Math.log2(s / 100) + 3; } while (Math.abs(ls - Math.floor(ls) - 0.5) < 0.12 && g++ < 100);
  const v = Math.round(ls), lo = Math.round(100 * Math.pow(2, v - 3.5)), hi = Math.round(100 * Math.pow(2, v - 2.5));
  return num("ls", `体細胞数 <b>${comma(s)}千個/ml</b>。リニアスコア（LS＝log2(体細胞数÷100)＋3）を<b>整数に丸める</b>と？<br><span class="small">ヒント：100千個で3、200千個で4、400千個で5…と2倍ごとに＋1</span>`, "", ls, 0, "",
    `LS＝log2(${s}÷100)＋3＝${ls.toFixed(2)}。整数に丸めると${v}（LS${v}は約${comma(lo)}〜${comma(hi)}千個/ml）。△の境の283千個はLS4.5（丸めて5）、▲の境の1,132千個はLS6.5（丸めて7）にあたります。`, 0);
}
// [バルク] 加重平均・外したとき・占める割合
function bulkSet() {
  const n = R.i(4, 5), cows = [];
  for (let i = 0; i < n; i++) cows.push({ code: 100 + (codeSeq = (codeSeq + R.i(3, 17)) % 880), m: rnd(R.n(18, 40), 1), s: R.i(40, 260) });
  const hiC = R.p(cows); hiC.s = R.i(900, 2400);
  const T = cows.reduce((a, c) => a + c.m * c.s, 0), M = cows.reduce((a, c) => a + c.m, 0);
  return { cows, hiC, T, M, sh: tbl("個体の乳量と体細胞数（同じ日の乳をすべて出荷すると考える）", ["牛コード", "乳量<br>kg", "体細胞数<br>千個/ml"], cows.map(c => [c.code, f1(c.m), comma(c.s)])) };
}
const bulkSteps = x => `乳量×体細胞数＝${x.cows.map(c => `${f1(c.m)}×${c.s}`).join("＋")}＝${comma(Math.round(x.T))}、乳量の合計＝${f1(x.M)}kg`;
function qBulk() { const x = bulkSet(), v = x.T / x.M;
  return num("bulk", "この牛たちの乳をすべて混ぜた<b>バルク乳の体細胞数</b>は何千個/ml？", x.sh, v, 0, "千個/ml", `${bulkSteps(x)}。バルク＝${comma(Math.round(x.T))}÷${f1(x.M)}＝${v.toFixed(1)}千個/ml。単純平均（${(x.cows.reduce((a, c) => a + c.s, 0) / x.cows.length).toFixed(1)}）とはちがい、乳量の重みがつきます。`, 1); }
function qBulkOut() { const x = bulkSet(), c = x.hiC, v = (x.T - c.m * c.s) / (x.M - c.m), b0 = x.T / x.M;
  return num("share", `<b>${c.code}号</b>の乳を出荷しないと、バルク乳の体細胞数は何千個/mlになる？`, x.sh, v, 0, "千個/ml",
    `${bulkSteps(x)}（いまのバルク ${b0.toFixed(1)}千個/ml）。${c.code}号を除くと（${comma(Math.round(x.T))}−${f1(c.m)}×${c.s}）÷（${f1(x.M)}−${f1(c.m)}）＝${comma(Math.round(x.T - c.m * c.s))}÷${f1(x.M - c.m)}＝${v.toFixed(1)}千個/ml。${(100 * (1 - v / b0)).toFixed(0)}%下がります。`, 1); }
function qShare() { const x = bulkSet(), c = x.hiC, v = c.m * c.s / x.T * 100, b0 = x.T / x.M, b1 = (x.T - c.m * c.s) / (x.M - c.m);
  return num("share", `牛群の体細胞の総数（乳量×体細胞数の合計）のうち、<b>${c.code}号</b>が占める割合は何%？`, x.sh, v, 1, "%",
    `${c.code}号：${f1(c.m)}×${c.s}＝${comma(Math.round(c.m * c.s))}。合計 ${comma(Math.round(x.T))} に占める割合＝${v.toFixed(2)}%。参考：外すとバルクは ${b0.toFixed(0)}→${b1.toFixed(0)}千個/ml（${(100 * (1 - b1 / b0)).toFixed(1)}%減）。乳量も減るので、下がる率は占める割合より少し小さくなります。`); }
function qBulkPick() {
  // 体細胞数がいちばん高い牛（乳量少）と、外したときにバルクがいちばん下がる牛をわける（判定は外した後の重みつき平均で）
  let x, g = 0, best, after;
  do { x = bulkSet(); const sec = R.p(x.cows.filter(c => c !== x.hiC)); x.hiC.m = rnd(R.n(6, 11), 1); x.hiC.s = R.i(1500, 2600); sec.m = rnd(R.n(36, 44), 1); sec.s = R.i(560, 900);
    x.T = x.cows.reduce((a, c) => a + c.m * c.s, 0); x.M = x.cows.reduce((a, c) => a + c.m, 0);
    after = x.cows.map(c => (x.T - c.m * c.s) / (x.M - c.m)); const s2 = after.slice().sort((a, b) => a - b); best = x.cows[after.indexOf(s2[0])];
    if (best !== x.hiC && s2[1] - s2[0] >= 8) break; } while (g++ < 300);
  x.sh = tbl("個体の乳量と体細胞数", ["牛コード", "乳量<br>kg", "体細胞数<br>千個/ml"], x.cows.map(c => [c.code, f1(c.m), comma(c.s)])).replace(/<tr><td class="cd">(\d+)<\/td>/g, '<tr class="row" data-code="$1"><td class="cd">$1</td>');
  return pick("share", "1頭だけ出荷を止めるなら、<b>バルク乳の体細胞数がいちばん下がる牛</b>はどれ？ タッチして選ぶ。", x.sh, [best.code],
    `いまのバルク ${(x.T / x.M).toFixed(0)}千個/ml。1頭ずつ外したときのバルク：` + x.cows.map((c, i) => `${c.code}号を外す→${after[i].toFixed(0)}`).join("、") + `（千個/ml）。体細胞数がいちばん高い${x.hiC.code}号は乳量が少ないので、外しても${best.code}号ほどは下がりません。`);
}
// [繁殖]
function qCI() { const od = R.i(70, 190), v = od + 280;
  return num("cicalc", `平均空胎日数 <b>${od}日</b> の牛群。妊娠期間を<b>280日</b>とすると、平均分娩間隔は何日になる？`, "", v, 0, "日", `分娩間隔＝空胎日数＋妊娠期間＝${od}＋280＝${v}日。${v > 400 ? `目標の380日より${v - 380}日長い。` : v <= 385 ? "目標（380日前後）に近い。" : ""}`, 0); }
function qOD() { const ci = R.i(365, 470), v = ci - 280;
  return num("cicalc", `平均分娩間隔 <b>${ci}日</b>。妊娠期間を<b>280日</b>とすると、平均空胎日数は何日？`, "", v, 0, "日", `空胎日数＝分娩間隔−妊娠期間＝${ci}−280＝${v}日。目標の100日と比べて${v > 100 ? `${v - 100}日長い` : v < 100 ? `${100 - v}日短い` : "同じ"}。`, 0); }
function qPR() { const hd = R.i(30, 75), cr = R.i(25, 55), v = hd * cr / 100;
  return num("prate", `発情発見率 <b>${hd}%</b>、受胎率 <b>${cr}%</b>。<b>妊娠率</b>（妊娠率＝発情発見率×受胎率）は何%？`, "", v, 1, "%", `${hd}%×${cr}%＝${hd / 100}×${cr / 100}＝${(v / 100).toFixed(4)} → ${v.toFixed(2)}%。`); }
function qHDneed() { const cr = R.i(30, 55), pr = R.i(12, 24), v = pr / cr * 100;
  return num("prate", `受胎率 <b>${cr}%</b> の牛群で、妊娠率 <b>${pr}%</b> にしたい。必要な<b>発情発見率</b>は何%？（妊娠率＝発情発見率×受胎率）`, "", v, 1, "%", `発情発見率＝妊娠率÷受胎率＝${pr}÷${cr}×100＝${v.toFixed(3)}…%。`); }
function qAIPC() { const c = R.i(18, 60), a = c + R.i(Math.round(c * .3), Math.round(c * 1.8)), v = a / c;
  return num("aipc", `1年間の授精延べ回数 <b>${a}回</b>、そのうち受胎した牛 <b>${c}頭</b>。<b>受胎に要した授精回数</b>は？`, "", v, 2, "回", `授精延べ回数÷受胎頭数＝${a}÷${c}＝${v.toFixed(4)}…回。受胎率にすると約${(c / a * 100).toFixed(0)}%。`); }
function qDry() { const dp = R.p([50, 55, 60, 60, 60, 65]), d = R.i(120, 215), v = 280 - dp - d;
  return num("dryoff", `授精から <b>${d}日</b> たった妊娠牛。妊娠期間を<b>280日</b>、乾乳期間を<b>${dp}日</b>とるとすると、乾乳まであと何日？`, "", v, 0, "日", `分娩予定まであと 280−${d}＝${280 - d}日。乾乳はその${dp}日前なので ${280 - d}−${dp}＝${v}日後。`, 0); }
function qDue() { const d = R.i(30, 250), v = 280 - d;
  return num("preg", `検定日の時点で、最終授精から <b>${d}日</b> たっている妊娠牛。妊娠期間を<b>280日</b>とすると、分娩予定日まであと何日？`, "", v, 0, "日", `280−${d}＝${v}日。`, 0); }
function qLoss() {
  const n = R.i(5, 7), ods = []; for (let i = 0; i < n; i++) ods.push(R.p([R.i(70, 99), R.i(101, 140), R.i(141, 220)]));
  if (!ods.some(o => o > 100)) ods[0] = R.i(120, 180);
  const tgt = 100, cost = R.p([500, 800, 1000, 1200, 1500]), over = ods.map(o => Math.max(0, o - tgt)), sum = over.reduce((a, b) => a + b, 0), v = sum * cost;
  const codesL = ods.map(() => 100 + (codeSeq = (codeSeq + R.i(3, 17)) % 880));
  const sh = tbl("受胎した牛の空胎日数", ["牛コード", "空胎日数"], ods.map((o, i) => [codesL[i], o + "日"]));
  return num("loss", `目標の空胎日数を<b>${tgt}日</b>とし、それをこえた1日あたりの損失を<b>仮に${comma(cost)}円</b>とする。表の牛の損失の合計は何円？（${tgt}日以下の牛は0円）`, sh, v, 0, "円",
    `こえた日数：${over.map((o, i) => `${ods[i]}→${o}`).join("、")}。合計${sum}日 × ${comma(cost)}円＝${comma(v)}円。（単価は仮の値。実際は乳価・飼料費などで経営ごとに変わります）`, 0);
}
function qFA() { const n = R.i(5, 6), fa = []; for (let i = 0; i < n; i++) fa.push(R.i(48, 125)); const v = fa.reduce((a, b) => a + b, 0) / n;
  const sh = tbl("分娩後初回授精日数", ["牛コード", "初回授精日数"], fa.map(f => [100 + (codeSeq = (codeSeq + R.i(3, 17)) % 880), f + "日"]));
  return num("firstai", "表の牛の<b>分娩後初回授精日数の平均</b>は何日？", sh, v, 1, "日", `(${fa.join("＋")})÷${n}＝${fa.reduce((a, b) => a + b, 0)}÷${n}＝${v.toFixed(2)}日。${rnd(v, 1) >= 100 ? "目安（60日ごろ、遅くとも99日まで）を大きくこえています。" : v > 85 ? "やや遅め（目安は60日ごろ）。" : ""}`); }
// [牛群]
function qPerCow() { const cows = rnd(R.n(25, 120), 1), per = R.n(7000, 11500), tot = Math.round(cows * per / 10) * 10, v = tot / cows;
  return num("percow", `1年間の出荷乳量 <b>${comma(tot)} kg</b>、平均経産牛頭数 <b>${f1(cows)}頭</b>。<b>経産牛1頭当たり乳量</b>は何kg？`, "", v, 0, "kg", `${comma(tot)}÷${f1(cows)}＝${v.toFixed(1)}kg。`, 1); }
function qCull() { const cows = R.i(30, 150), c = R.i(Math.round(cows * .15), Math.round(cows * .45)), v = c / cows * 100;
  return num("cull", `平均経産牛頭数 <b>${cows}頭</b> の牛群で、1年間に除籍（売却・死亡・廃用）した経産牛が <b>${c}頭</b>。<b>更新率（除籍率）</b>は何%？`, "", v, 1, "%", `${c}÷${cows}×100＝${v.toFixed(3)}…%。`); }
function qMilkRate() { const all = R.i(30, 140), dry = R.i(Math.round(all * .08), Math.round(all * .25)), v = (all - dry) / all * 100;
  return num("dim", `経産牛 <b>${all}頭</b>（うち乾乳牛 <b>${dry}頭</b>）。<b>搾乳牛率</b>（搾乳牛÷経産牛×100）は何%？`, "", v, 1, "%", `搾乳牛＝${all}−${dry}＝${all - dry}頭。${all - dry}÷${all}×100＝${v.toFixed(3)}…%。目安は約85%${rnd(v, 1) < 82 ? "で、乾乳牛が多め。" : "。"}`); }
function qAvgDim() {
  const n = R.i(6, 8), h = sortH(herd(n, 8, 330)); const dry = pickN(h.filter(c => c.dim > 200), R.i(1, 2));
  dry.forEach(c => { c.st = "乾乳"; c.dim = R.i(320, 400); }); sortH(h);
  const mk = h.filter(c => c.st !== "乾乳"), v = mk.reduce((a, c) => a + c.dim, 0) / mk.length, all = h.reduce((a, c) => a + c.dim, 0) / h.length;
  const sh = tbl("経産牛の一覧", ["牛コード", "状態", "分娩後日数"], h.map(c => [c.code, c.st || "搾乳", c.dim + "日"]));
  return num("avgdim", "表から<b>平均搾乳日数</b>（搾乳牛の分娩後日数の平均）を求めると何日？", sh, v, 0, "日", `搾乳牛だけ：(${mk.map(c => c.dim).join("＋")})÷${mk.length}＝${v.toFixed(2)}日。乾乳牛まで入れると${all.toFixed(1)}日になってしまうので注意。`, 1);
}
function q305() { const peak = R.n(30, 42), ys = [0, 1, 2, 3, 4].map(i => rnd(peak * [0.92, 1, 0.9, 0.8, 0.68][i] * R.n(.97, 1.03), 1)), v = ys.reduce((a, b) => a + b, 0) * 61;
  const sh = tbl("検定日乳量（分娩後の順）", ["回", "乳量 kg"], ys.map((y, i) => [`${i + 1}回目`, f1(y)]));
  return num("m305", "5回の検定日乳量がそれぞれ<b>61日分</b>（5×61＝305日）を代表すると考えて、<b>305日乳量</b>を概算すると何kg？", sh, v, 0, "kg", `(${ys.map(f1).join("＋")})×61＝${ys.reduce((a, b) => a + b, 0).toFixed(1)}×61＝${v.toFixed(1)}kg。`, 1); }
function qDimRead() { const v = R.p([R.i(150, 170), R.i(195, 240)]), a = v > 180 ? 0 : 1;
  return choice("avgdim", `平均搾乳日数が <b>${v}日</b> の牛群（目安は160日）。どう読む？`, ["繁殖が遅れ、泌乳末期の牛が多い", "目安に近く、ステージの分布はふつう", "分娩直後の牛が多く、乳量ピークの状態", "乾乳牛が多く、搾乳牛の割合が低い"], a,
    `${v}日は目安の160日${a ? "に近い" : "を大きくこえている"}。平均搾乳日数は繁殖成績の結果です。`); }
// [9マス] 蛋白質率×MUN
const GRID = [["エネルギーも蛋白飼料も過剰（過肥に注意）", "エネルギーがやや過剰", "エネルギー過剰で、蛋白飼料が不足"],
  ["蛋白飼料が過剰", "バランスはおおむね良好", "蛋白飼料が不足"],
  ["エネルギー不足（蛋白飼料は余っている）", "エネルギーが不足", "エネルギーも蛋白飼料も不足"]];
const GRIDRULE = "<span class=\"small\">この問題の区切り：蛋白質率 3.0%未満＝低い、3.0〜3.4%＝普通、3.4%超＝高い／MUN 8 mg/dl未満＝低い、8〜16＝適正、16超＝高い</span>";
const pBand = b => rnd([R.n(3.5, 3.85), R.n(3.05, 3.35), R.n(2.6, 2.92)][b], 2), mBand = b => rnd([R.n(17, 21.5), R.n(9, 15), R.n(4.5, 7.2)][b], 1);
const BN = [["高い", "普通", "低い"], ["高い", "適正", "低い"]];
function qGrid() { const pb = R.i(0, 2), mb = R.i(0, 2), p = pBand(pb), m = mBand(mb), right = GRID[pb][mb];
  const wrong = pickN(GRID.flat().filter(t => t !== right), 3);
  return choice("grid", `個体乳の蛋白質率 <b>${f2(p)}%</b>、MUN <b>${f1(m)} mg/dl</b>。飼料バランスの読みとして当てはまるのは？<br>${GRIDRULE}`, [right, ...wrong], 0,
    `蛋白質率は${BN[0][pb]}（エネルギーの指標）、MUNは${BN[1][mb]}（蛋白飼料の指標）→「${right}」。`); }
function qGridPick() {
  const h = miniHerd(7, 40, 280); const want = R.p([[2, 0], [0, 0], [1, 2], [1, 0]]);
  const nAns = R.i(1, 3); const ans = pickN(h, nAns);
  const others = [[1, 1], [2, 1], [0, 1], [2, 2], [0, 2], [1, 2], [1, 0], [2, 0], [0, 0]].filter(b => b[0] !== want[0] || b[1] !== want[1]);
  h.forEach(c => { const b = ans.includes(c) ? want : (Math.random() < .5 ? [1, 1] : R.p(others)); c.prot = pBand(b[0]); c.mun = mBand(b[1]); c.gb = b; });
  const right = h.filter(c => c.gb[0] === want[0] && c.gb[1] === want[1]);
  return pick("grid", `「<b>${GRID[want[0]][want[1]]}</b>」と読める牛を<b>すべて</b>タッチ（1頭とはかぎらない）。<br>${GRIDRULE}`, sheet(h, ["dim", "milk0", "prot", "mun"]), right.map(c => c.code),
    `当てはまるのは蛋白質率が${BN[0][want[0]]}・MUNが${BN[1][want[1]]}の牛：${codes(right)}。` + h.filter(c => !right.includes(c)).map(c => `${c.code}号は蛋白質率${BN[0][c.gb[0]]}・MUN${BN[1][c.gb[1]]}`).join("、") + "。");
}
// [P/F] 表から0.8未満の牛をすべて（P/F比の列は出さない）
function qPFpick() {
  const h = miniHerd(7, 20, 290), nAns = R.i(1, 3), ans = pickN(h, nAns);
  h.forEach(c => { c.fat = rnd(R.n(3.5, 4.6), 2); const r = ans.includes(c) ? R.n(0.66, 0.77) : R.n(0.83, 0.98); c.prot = rnd(c.fat * r, 2); });
  const right = h.filter(c => c.prot / c.fat < 0.8);
  return pick("pf", "<b>P/F比（蛋白質率÷乳脂率）が0.8未満</b>の牛を<b>すべて</b>タッチ（P/F比は自分で計算。1頭とはかぎらない）。", sheet(h, ["dim", "milk0", "fat", "prot"]), right.map(c => c.code),
    "各牛のP/F比：" + h.map(c => `${c.code}号 ${(c.prot / c.fat).toFixed(2)}`).join("、") + `。0.8未満は ${codes(right)}。`);
}
// [総合] 体細胞の新規＋「病」なしの▼を合わせて選ぶ（答えの頭数は毎回ちがう）
function qActPick() {
  const h = sortH(herd(8, 60, 300)); h.forEach(c => { c.scc = [R.i(30, 180), R.i(30, 180), R.i(30, 180)]; c.byou = false; });
  const s = R.sh(h), nNew = R.i(0, 2), nDrop = R.i(nNew ? 0 : 1, 2); let i = 0; const ans = [];
  for (let j = 0; j < nNew; j++, i++) { s[i].scc[2] = R.p([R.i(300, 900), R.i(1200, 2600)]); ans.push(s[i]); }
  for (let j = 0; j < nDrop; j++, i++) { s[i].milk = s[i].prevM * R.n(.55, .78); ans.push(s[i]); }
  const chr = s[i++]; chr.scc = [R.i(350, 900), R.i(400, 1200), R.i(400, 1300)];          // 慢性（今月初めてではない）＝ひっかけ
  const sick = s[i++]; sick.milk = sick.prevM * R.n(.6, .76); sick.byou = true;             // 「病」マークあり＝申告済み
  const right = sortH(ans.slice());
  return pick("order3", "今月すぐ対応したい牛を<b>すべて</b>タッチ：<b>今月初めて△▲がついた牛</b>と、<b>「病」マークなしで▼（20%以上減）の牛</b>。", sheet(h, ["dim", "milk3", "scc3"], { cap: "　※▼▼＝大きな▼" }), right.map(c => c.code),
    `答え：${codes(right)}。${chr.code}号は前から続く△▲（慢性）なので「今月初めて」ではない。${sick.code}号は▼でも「病」マークあり＝農家が把握済み。`);
}
// [総合] 表から：分娩後150日以上で分娩予定日が空欄の牛は何頭
function qOpenCount() {
  const h = sortH(herd(8, 20, 300)); const late = h.filter(c => c.dim >= 150); const k = R.i(0, Math.min(3, late.length));
  pickN(late, k).forEach(c => { c.due = null; c.ain = R.i(2, 5); c.ai = dateBack(R.i(5, 40)); });
  const v = h.filter(c => c.dim >= 150 && !c.due).length;
  return num("l150", "この表で、<b>150日ラインを越えているのに分娩予定日が空欄</b>の牛は何頭？", sheet(h, ["par", "dim", "ai", "due"]), v, 0, "頭", `150日以上で予定日が空欄：${v ? codes(h.filter(c => c.dim >= 150 && !c.due)) : "なし"}。早めに妊娠鑑定・治療の判断を。`, 0);
}
// [Lv1] 授精適期の頭数
function qMidCount() { const h = sortH(herd(R.i(7, 9), 8, 300)); const v = h.filter(c => c.dim >= 45 && c.dim < 150).length;
  return num("lines", "この表で、<b>授精適期（分娩後45〜149日、太線と太線の間）</b>の牛は何頭？", sheet(h, ["par", "dim", "milk"]), v, 0, "頭", `45日以上150日未満の牛：${codes(h.filter(c => c.dim >= 45 && c.dim < 150))}（${v}頭）。`, 0); }
// [Lv3] 3か月続けて△▲の牛は何頭
function qChrCount() { const h = sortH(herd(8, 12, 300)); const s = R.sh(h), k = R.i(0, 3);
  for (let i = 0; i < k; i++) s[i].scc = [R.i(300, 1500), R.i(300, 1500), R.i(300, 1500)];
  s[k].scc = [R.i(40, 150), R.i(300, 900), R.i(300, 1200)]; s[k + 1].scc = [R.i(400, 1200), R.i(300, 600), R.i(60, 200)];
  const right = h.filter(c => c.scc.every(v => v >= 283));
  return num("sccchr", "<b>3か月続けて△か▲がついている牛</b>（慢性の疑い）は何頭？", sheet(h, ["dim", "scc3"]), right.length, 0, "頭", `3か月とも283千個以上：${right.length ? codes(right) : "なし"}。${s[k].code}号は前々月が低い（2か月連続）、${s[k + 1].code}号は改善中。`, 0); }
// [Lv10] 見る順番の診断（MC、数値は毎回ちがう）
function qPriority() { const scc = R.i(1200, 2600), drop = R.i(42, 55), dim = R.i(100, 125);
  return choice("order3", `今月の成績表で気になった3頭：A＝体細胞数が今月初めて ${comma(scc)}千個/ml（▲）、B＝「病」マークなしで乳量${drop}%減、C＝分娩後${dim}日で未授精。成績表を読む順番どおりに対応すると？`,
    ["A → B → C", "B → A → C", "C → B → A", "A → C → B"], 0, "①体細胞数（乳房炎）→②乳量（周産期病・見逃している病気）→③繁殖、の順。緊急性の高い順です。"); }

// [Lv1] 分娩後日数から区分を読む（日数は毎回ちがう）
function qStage() { const b = R.i(0, 2), d = [R.i(5, 42), R.i(47, 147), R.i(152, 330)][b];
  return choice("lines", `分娩後 <b>${d}日</b> の牛。成績表の太線で区切られた3つの区分のうち、どこに入る？`, ["泌乳初期（45日の線より上）", "授精適期（45〜150日の線の間）", "妊娠確定期（150日の線より下）", "乾乳牛の欄（表のいちばん下）"], b,
    `45日まで＝泌乳初期、45〜150日＝泌乳ピーク・授精適期、150日以降＝妊娠が確定しているべき時期。${d}日は「${["泌乳初期", "授精適期", "妊娠確定期"][b]}」。`); }
/* レベルへの組み込み：Lv1〜10 は計算・読みとりを追加、Lv11〜15 は上級 */
add(1, qMidCount); add(1, qStage); add(1, qStage);
add(2, qLS2); add(2, qLS2);
add(3, qChrCount);
add(4, qDrop); add(4, qPersist);
add(5, qDue); add(5, qDue);
add(6, () => qPct("fat")); add(6, qKg);
add(7, () => qPct("prot")); add(7, () => qPct("prot"));
add(8, qPF); add(8, qGrid);
add(9, qCI); add(9, qOD); add(9, qMilkRate);
add(10, qActPick); add(10, qPriority); add(10, qOpenCount);
// Lv11 乳成分の計算
[() => qPct("fat"), () => qPct("prot"), qKg, qPF, qPFkg, qFCM, qFCM, qFCMpick, qPersist].forEach(f => add(11, f));
// Lv12 体細胞数の計算
[qLS2, qLSr, qLSr, qBulk, qBulk, qBulkOut, qShare, qBulkPick].forEach(f => add(12, f));
// Lv13 繁殖の計算
[qCI, qOD, qPR, qHDneed, qAIPC, qDry, qDry, qLoss, qFA].forEach(f => add(13, f));
// Lv14 牛群の数字
[qPerCow, qCull, qMilkRate, qAvgDim, qAvgDim, q305, qDimRead, qPerCow].forEach(f => add(14, f));
// Lv15 成績表まるごと診断
[qGrid, qGrid, qGridPick, qPFpick, qActPick, qOpenCount, qBulk, qFCMpick, qBulkPick].forEach(f => add(15, f));
/* 毎回同じ文面になる知識問題（4回作って文面と選択肢が同じもの）に印をつける。出題側で回数をしぼる */
GEN.forEach(g => { const a = [0, 1, 2, 3].map(() => { const q = g.fn(); return q.q + "|" + q.sheet + "|" + (q.opts || []).slice().sort().join("|"); }); g.fixed = a.every(x => x === a[0]); });

return { SRC, KEYS, GEN, R, parseNum, numOK, fx };
})();
