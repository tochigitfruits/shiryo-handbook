// ちくさん ゲーム 共通の絵（牛・豚）。labs_common.js の あとに 読み込む。
// ART.cow({...}) / ART.pig({...}) で <svg> の文字列を返す。大きさは 親の width/height で決まる。
"use strict";
const ART = (() => {
  let uid = 0;
  const id = (p) => p + (++uid);

  /* ---- 牛（横向き、右が頭） ----
     o.kind: "holstein"（白黒）| "jersey"（茶）| "wagyu"（黒）| "f1"（黒っぽい茶）| "calf"
     o.slick: 毛が短い（つやつや）  o.hot: 口を開けてハアハア  o.udder: 乳房を描く（乳牛） o.fat: 0〜1 太り具合 */
  const COW = {
    holstein: { body: "#fbfbf8", spot: "#1f1f1f", head: "#fbfbf8", nose: "#f4b6b6", udder: true },
    jersey:   { body: "#b5793f", spot: null, head: "#a86c36", nose: "#3b2a20", udder: true, face: "#e9d3b0" },
    wagyu:    { body: "#2a2422", spot: null, head: "#2a2422", nose: "#4a3c38", udder: false },
    f1:       { body: "#3b2c25", spot: null, head: "#3b2c25", nose: "#5a463e", udder: false },
    calf:     { body: "#fbfbf8", spot: "#1f1f1f", head: "#fbfbf8", nose: "#f4b6b6", udder: false }
  };
  /* 牛の絵は「とちぎの牧場づくり」と同じ絵（img/cow/）を使う。右が頭になるよう、左向きの絵は反転する。
     o.hot は汗のしるし、o.fat は横幅で表す。絵が読めない環境では cowDraw（線画）を使える */
  const COW_IMG = { holstein: ["cow-milker-walk", false], hot: ["cow-milker-low", true], wagyu: ["wagyu-cow", true], f1: ["wagyu-cow", true], jersey: ["jersey", false], calf: ["calf-b", false] };
  function cow(o = {}) {
    const kind = o.kind || "holstein";
    const [file, flip] = (o.hot && kind === "holstein") ? COW_IMG.hot : (COW_IMG[kind] || COW_IMG.holstein);
    const sx = o.fat == null ? 1 : 0.88 + Math.max(0, Math.min(1, o.fat)) * 0.3;
    const tf = `translate(100 0) scale(${(flip ? -1 : 1) * sx} 1) translate(-100 0)`;
    const tint = kind === "f1" ? ` style="filter:sepia(.5) saturate(1.6) brightness(1.25)"` : "";
    const hot = o.hot ? `<text x="162" y="30" font-size="24">💦</text><text x="20" y="26" font-size="20">☀️</text>` : "";
    return `<svg viewBox="0 0 200 122" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><image href="../img/a/${file}.png" x="22" y="-18" width="156" height="156" transform="${tf}"${tint}/>${hot}</svg>`;
  }
  function cowDraw(o = {}) {
    const k = COW[o.kind || "holstein"], fat = o.fat == null ? 0.4 : o.fat, cid = id("cw");
    const bw = 62 + fat * 10, bh = 28 + fat * 9;       // 胴の 半径
    const cx = 92, cy = 70;
    const legY = cy + bh - 6, legH = 116 - legY;
    const leg = (x) => `<rect x="${x}" y="${legY}" width="11" height="${legH}" rx="4" fill="${k.body}" stroke="#3a2a20" stroke-width="2"/><rect x="${x}" y="${116 - 7}" width="11" height="7" rx="2" fill="#3a2a20"/>`;
    let spots = "";
    if (k.spot) {
      spots = `<g clip-path="url(#${cid})" fill="${k.spot}">
        <path d="M60 40q18-8 30 6q4 14-12 18q-20 2-22-10z"/><path d="M110 70q20-6 30 8q-2 18-22 16q-14-4-8-24z"/>
        <path d="M40 78q12 0 16 12q-4 14-18 10z"/><path d="M128 38q14-2 22 8l-6 14q-14 0-16-22z"/></g>`;
    }
    const sheen = o.slick ? `<path d="M${cx - 40} ${cy - bh + 8}q40 -10 80 0" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>` : "";
    const fuzz = (!o.slick && (o.kind === "holstein" || !o.kind)) ? `<path d="M${cx - 50} ${cy - bh + 4}l3-5 3 5 3-5 3 5 3-5 3 5" stroke="#bdbdbd" stroke-width="1.4" fill="none"/>` : "";
    const udder = (k.udder && o.udder !== false) ? `<path d="M100 ${cy + bh - 6}q-2 18 14 18q16 0 14-18z" fill="#f6c1c1" stroke="#c48b8b" stroke-width="2"/><path d="M106 ${cy + bh + 11}v5M114 ${cy + bh + 12}v5M122 ${cy + bh + 11}v5" stroke="#c48b8b" stroke-width="3" stroke-linecap="round"/>` : "";
    const mouth = o.hot ? `<ellipse cx="183" cy="66" rx="5" ry="4" fill="#7b1f1f"/><path d="M183 69q2 7-2 10" stroke="#ef5350" stroke-width="4" fill="none" stroke-linecap="round"/>` : `<path d="M178 66q5 3 9 0" stroke="#3a2a20" stroke-width="1.8" fill="none"/>`;
    const face = k.face ? `<ellipse cx="172" cy="52" rx="10" ry="12" fill="${k.face}" opacity=".8"/>` : "";
    const horn = (o.kind === "wagyu" || o.kind === "f1") ? `<path d="M158 28q-4-10 4-14" stroke="#e8dcc0" stroke-width="4" fill="none" stroke-linecap="round"/>` : "";
    const eyeC = (o.kind === "wagyu" || o.kind === "f1") ? "#fff" : "#2a1d14";
    return `<svg viewBox="0 0 200 122" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs><clipPath id="${cid}"><ellipse cx="${cx}" cy="${cy}" rx="${bw}" ry="${bh}"/></clipPath></defs>
      <path d="M${cx - bw + 4} ${cy - 10}q-16 6 -14 40" stroke="${k.body === "#fbfbf8" ? "#555" : k.body}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M${cx - bw - 14} ${cy + 26}l4 12 5-10z" fill="#3a2a20"/>
      ${leg(cx - bw + 10)}${leg(cx - bw + 30)}${leg(cx + bw - 44)}${leg(cx + bw - 24)}
      <ellipse cx="${cx}" cy="${cy}" rx="${bw}" ry="${bh}" fill="${k.body}" stroke="#3a2a20" stroke-width="2.5"/>
      ${spots}${fuzz}${sheen}${udder}
      <path d="M${cx + bw - 18} ${cy - 18}Q160 30 168 36" stroke="#3a2a20" stroke-width="2.5" fill="${k.head}"/>
      ${horn}
      <path d="M150 40q8-14 26-10q14 6 12 26q-1 18-18 20q-16 0-20-14z" fill="${k.head}" stroke="#3a2a20" stroke-width="2.5"/>
      ${face}
      <ellipse cx="150" cy="40" rx="10" ry="5" transform="rotate(-25 150 40)" fill="${k.head}" stroke="#3a2a20" stroke-width="2"/>
      <ellipse cx="180" cy="62" rx="11" ry="9" fill="${k.nose}" stroke="#3a2a20" stroke-width="2"/>
      <circle cx="177" cy="60" r="1.6" fill="#3a2a20"/><circle cx="184" cy="60" r="1.6" fill="#3a2a20"/>
      <circle cx="168" cy="46" r="3" fill="${eyeC}"/><circle cx="168" cy="46" r="1.3" fill="${eyeC === "#fff" ? "#111" : "#fff"}" />
      ${o.hot ? "" : mouth}${o.hot ? mouth : ""}
      ${(k.spot && !o.noTag) ? `<rect x="146" y="38" width="7" height="7" rx="1" fill="#fdd835" stroke="#9e7d00"/>` : ""}
    </svg>`;
  }

  /* ---- 豚（横向き、右が頭） ----
     o.kind: "lw"（白・耳が立つ／前にたれる）| "landrace"（白・耳が大きくたれる）| "yorkshire"（白・耳が立つ）
             | "duroc"（赤茶）| "berkshire"（黒・6か所が白）| "piglet"
     o.sick: "fever"|"cough"|"diarrhea"|"cold"|"hot"|"tail"  見た目の しるし */
  const PIG = {
    lw: { c: "#f7c9c5", d: "#d99a95", ear: "half" },
    landrace: { c: "#f9d6d2", d: "#d9a6a0", ear: "droop" },
    yorkshire: { c: "#f9d3cf", d: "#d9a29d", ear: "up" },
    duroc: { c: "#b3552e", d: "#7d3518", ear: "half" },
    berkshire: { c: "#262222", d: "#111", ear: "up", white: true },
    piglet: { c: "#fbd9d5", d: "#dca8a3", ear: "up", small: true }
  };
  /* 牛マス：豚の絵（mg-pig-<品種>）が届いていれば画像を使い、具合の悪いしるしだけ上から描く */
  function pigImg(o) {
    const kind = o.kind || "lw"; const key = "mg-pig-" + kind;
    if (!(window.LAB && LAB.has && LAB.has(key))) return null;
    const sc = kind === "piglet" ? 0.72 : 1; const w = 170 * sc, x = 100 - w / 2, y = 122 - w + 14 * sc;
    let m = "";
    if (o.sick === "tail") m += `<path d="M${x + 10} ${y + w * .45}q-10-2 -12 6" stroke="#c62828" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="${x}" cy="${y + w * .45 + 7}" r="3.5" fill="#c62828"/>`;
    if (o.sick === "diarrhea") m += `<path d="M${x + 22} ${y + w * .55}q6 18 -4 30q14-4 12-28z" fill="#8d6e3a" opacity=".85"/>`;
    if (o.sick === "cold") m += `<path d="M${80} ${y + 4}l-4-8M${100} ${y + 2}l0-9M${120} ${y + 4}l4-8" stroke="#1e88e5" stroke-width="3" stroke-linecap="round"/>`;
    if (o.sick === "fever") m += `<path d="M${x + w * .78} ${y + w * .22}q6-6 10 0" stroke="#e53935" stroke-width="2.5" fill="none"/>`;
    if (o.sick === "hot") m += `<text x="${x + w * .86}" y="${y + w * .3}" font-size="20">💦</text>`;
    return `<svg viewBox="0 0 200 122" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><image href="../img/a/${key}.png" x="${x}" y="${y}" width="${w}" height="${w}"/>${m}</svg>`;
  }
  function pig(o = {}) {
    const im = pigImg(o); if (im) return im;
    const k = PIG[o.kind || "lw"], fat = o.fat == null ? 0.5 : o.fat;
    const bw = 58 + fat * 8, bh = 30 + fat * 8, cx = 92, cy = 70;
    const legY = cy + bh - 10;
    const leg = (x) => `<rect x="${x}" y="${legY}" width="12" height="${112 - legY}" rx="4" fill="${k.c}" stroke="${k.d}" stroke-width="2"/>` +
      (k.white ? `<rect x="${x}" y="${104}" width="12" height="8" rx="3" fill="#f5f5f5"/>` : "");
    const ear = k.ear === "droop" ? `<path d="M146 42q18-6 22 16q-14 2-22-16z" fill="${k.c}" stroke="${k.d}" stroke-width="2"/>`
      : k.ear === "half" ? `<path d="M146 40q10-18 22-8q-6 12-22 8z" fill="${k.c}" stroke="${k.d}" stroke-width="2"/>`
      : `<path d="M148 38l6-22 12 18z" fill="${k.c}" stroke="${k.d}" stroke-width="2"/>`;
    const tail = o.sick === "tail" ? `<path d="M${cx - bw + 2} ${cy - 8}q-10-2 -12 6" stroke="#c62828" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="${cx - bw - 10}" cy="${cy - 1}" r="3" fill="#c62828"/>`
      : `<path d="M${cx - bw + 2} ${cy - 8}q-12-6 -10 4q2 8 -8 6" stroke="${k.d}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    const snout = `<ellipse cx="183" cy="66" rx="9" ry="11" fill="${k.white ? "#f5f5f5" : k.c}" stroke="${k.d}" stroke-width="2"/><ellipse cx="181" cy="62" rx="1.8" ry="3" fill="${k.d}"/><ellipse cx="181" cy="70" rx="1.8" ry="3" fill="${k.d}"/>`;
    const eye = `<circle cx="164" cy="50" r="2.6" fill="${k.white ? "#ddd" : "#2a1d14"}"/>`;
    let marks = "";
    if (o.sick === "fever") marks += `<g><path d="M158 38q6-6 10 0" stroke="#e53935" stroke-width="2" fill="none"/></g>`;
    if (o.sick === "diarrhea") marks += `<path d="M${cx - bw + 8} ${cy + 6}q6 18 -4 30q14-4 12-28z" fill="#8d6e3a" opacity=".85"/>`;
    if (o.sick === "cold") marks += `<path d="M${cx - 20} ${cy - bh - 4}l-4-8M${cx} ${cy - bh - 6}l0-9M${cx + 20} ${cy - bh - 4}l4-8" stroke="#1e88e5" stroke-width="3" stroke-linecap="round"/>`;
    const mouth = o.sick === "hot" ? `<ellipse cx="176" cy="80" rx="5" ry="3.4" fill="#7b1f1f"/>` : `<path d="M168 78q5 3 10 0" stroke="${k.d}" stroke-width="1.8" fill="none"/>`;
    const sc = k.small ? 0.7 : 1;
    return `<svg viewBox="0 0 200 122" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g transform="translate(${100 - 100 * sc} ${122 - 122 * sc}) scale(${sc})">
      ${tail}
      ${leg(cx - bw + 12)}${leg(cx - bw + 32)}${leg(cx + bw - 46)}${leg(cx + bw - 26)}
      <ellipse cx="${cx}" cy="${cy}" rx="${bw}" ry="${bh}" fill="${k.c}" stroke="${k.d}" stroke-width="2.5"/>
      <path d="M140 44q30-6 42 14q4 18 -10 26q-26 6 -36-10z" fill="${k.c}" stroke="${k.d}" stroke-width="2.5"/>
      ${ear}${snout}${eye}${mouth}${marks}
      ${k.white ? `<path d="M${cx - bw + 6} ${cy - 10}q-8 4 -6 10" stroke="#f5f5f5" stroke-width="4" fill="none"/>` : ""}
    </g></svg>`;
  }
  return { cow, pig };
})();
