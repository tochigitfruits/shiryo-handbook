/* ミニゲーム「肉質の超音波診断」：模式図からBMS No.を推定し、その精度を確かめる。
   モード：基本（BMS推定＋知識＋画像トラブル）／画像トラブル（測定の失敗の原因と直し方）／上級（手がかりを組み合わせて読む）。
   画像はすべてこのファイルで描く模式図（実際の超音波画像ではない）。
   特徴の対応は 家畜改良センター 技術マニュアル12「超音波診断装置による牛の肉質診断法」の記述による。 */
'use strict';
window.ECHO_GAME = (() => {
  const TITLE = '肉質の超音波診断';
  const W = 220, H = 330, X0 = 14, Y0 = 14, IW = W - X0 - 4, IH = H - Y0 - 4, K = IW / 164;
  const RKEY = 'shiryo.echo.v1';         // 最近出した画像の記録（同じ配置×BMSのくり返しを避ける）
  const RECENT_MAX = 60;
  const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let A = { esc: esc0 };
  let st = null, pendingMode = null;

  /* ---------- BMS No. と等級 ---------- */
  const grade = b => b >= 8 ? 5 : b >= 5 ? 4 : b >= 3 ? 3 : b === 2 ? 2 : 1;
  const RANGE = { 1: 'BMS1', 2: 'BMS2', 3: 'BMS3〜4', 4: 'BMS5〜7', 5: 'BMS8〜12' };
  const REP = { 1: [1], 2: [2], 3: [3, 4], 4: [5, 6, 7], 5: [8, 9, 10] };

  /* ---------- 乱数（種つき。同じ種なら同じ絵になる） ---------- */
  function prng(seed) {
    let a = seed >>> 0;
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const newSeed = () => (Math.random() * 4294967296) >>> 0;
  const pickM = arr => arr[Math.floor(Math.random() * arr.length)];
  function shuffleA(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------- BMS No. → 画像の特徴（1〜12の表） ---------- */
  const T = {
    loin: [0.07, 0.16, 0.20, 0.23, 0.29, 0.32, 0.35, 0.38, 0.40, 0.42, 0.43, 0.44],   // 胸最長筋の明るさ（低いほど黒い）
    surr: [0.40, 0.40, 0.41, 0.41, 0.42, 0.42, 0.43, 0.43, 0.44, 0.44, 0.44, 0.45],   // まわりの筋肉
    ring: [0.62, 0.48, 0.30, 0.24, 0.12, 0.10, 0.08, 0.06, 0.05, 0.04, 0.04, 0.03],   // 胸最長筋の輪郭線の強さ
    ringW: [1.2, 1.5, 2.3, 2.7, 4.2, 4.8, 5.2, 5.8, 6.2, 6.6, 6.8, 7.0],              // 輪郭線のぼけ（px）
    edgeW: [1.2, 1.8, 3.5, 4.5, 7, 8, 9, 10, 11, 11, 12, 12],                          // 内外の境目のぼけ
    dots: [3, 22, 40, 55, 75, 95, 115, 130, 150, 170, 185, 200],                       // 胸最長筋の中の灰色の点
    refl: [1.0, 0.62, 0.30, 0.20, 0, 0, 0, 0, 0, 0, 0, 0],                             // 右下の白い反射
    below: [0.68, 0.58, 0.50, 0.47, 0.43, 0.41, 0.40, 0.39, 0.39, 0.39, 0.39, 0.39],  // 胸最長筋より下の明るさ
    att: [0.15, 0.2, 0.3, 0.4, 0.6, 0.7, 0.8, 1.0, 1.1, 1.2, 1.25, 1.3],              // 深部の減衰
    semi: [0, 0, 0.02, 0.03, 0.08, 0.09, 0.10, 0.11, 0.12, 0.12, 0.12, 0.12],         // 背半棘筋の白っぽさ
    semiLn: [0.45, 0.40, 0.30, 0.26, 0.10, 0.09, 0.08, 0.06, 0.05, 0.05, 0.05, 0.05], // 背半棘筋の輪郭
    trap: [0.50, 0.48, 0.45, 0.42, 0.40, 0.38, 0.36, 0.20, 0.18, 0.17, 0.16, 0.15],   // 僧帽筋の境界線
    iMus: [0.15, 0.17, 0.20, 0.23, 0.26, 0.28, 0.30, 0.37, 0.39, 0.41, 0.42, 0.43],   // 腸肋筋部の筋肉の明るさ
    iLine: [0.82, 0.80, 0.76, 0.72, 0.68, 0.65, 0.62, 0.30, 0.27, 0.25, 0.23, 0.21],  // 筋間脂肪の線
    iBlur: [1.1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 4.6, 5.2, 5.8, 6.2, 6.5],              // 筋間脂肪の線のぼけ
    iDots: [0, 4, 8, 14, 20, 26, 32, 60, 70, 80, 90, 100]                              // 筋肉の中の白い点
  };
  const P = (b, ov) => { const i = Math.max(1, Math.min(12, b)) - 1; const o = {}; for (const k in T) o[k] = T[k][i]; return ov ? Object.assign(o, ov) : o; };

  const g = (d, w) => Math.exp(-(d * d) / (2 * w * w));
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* ---------- 個体・撮影ごとのちがい（種から決める） ----------
     胸最長筋の位置・深さ・大きさ・縦横比、皮下脂肪と僧帽筋の厚さ、肋骨の深さ、背半棘筋の大きさ、スペックルの粒の長さ */
  function geom(seed) {
    const r = prng(seed ^ 0x51ED);
    const q = [r(), r(), r(), r(), r(), r(), r(), r()];
    return {
      q,
      cx: (0.34 + q[0] * 0.14) * IW, cy: (0.41 + q[1] * 0.13) * IH,
      sc: 0.86 + q[2] * 0.28, asp: 0.8 + q[3] * 0.4,
      fat: (0.05 + q[4] * 0.05) * IH, rib: (q[5] - 0.5) * 0.08 * IH, trapT: (0.07 + q[6] * 0.06) * IH,
      grain: 1 + Math.floor(q[7] * 3), semiS: 0.8 + r() * 0.4,
      ph: [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28]
    };
  }
  // 見た目で区別できる配置の「型」：6つの量をそれぞれ3段階に分けたもの＋粒の長さ3種＝3^7=2187通り
  const layoutKey = seed => { const G = geom(seed); return G.q.slice(0, 6).map(v => Math.min(2, Math.floor(v * 3))).join('') + G.grain; };

  /* スペックル（超音波画像特有の粒状のむら）：横に伸びた粒。粒の長さは個体ごとに変える */
  function speckle(r, grain) {
    const n = new Float32Array(IW * IH), m = new Float32Array(IW * IH), o = new Float32Array(IW * IH);
    for (let i = 0; i < n.length; i++) n[i] = Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) / 1.2533;
    const kx = []; for (let k = -grain - 1; k <= grain + 1; k++) kx.push(grain + 2 - Math.abs(k));
    const hk = grain + 1;
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { let s = 0, w = 0; for (let k = -hk; k <= hk; k++) { const xx = x + k; if (xx < 0 || xx >= IW) continue; s += n[y * IW + xx] * kx[k + hk]; w += kx[k + hk]; } m[y * IW + x] = s / w; }
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { let s = m[y * IW + x] * 2, w = 2; if (y > 0) { s += m[(y - 1) * IW + x]; w++; } if (y < IH - 1) { s += m[(y + 1) * IW + x]; w++; } o[y * IW + x] = s / w; }
    const amp = 1.3 + grain * 0.2;     // 平滑化で弱まった分散を戻す（平均1）
    for (let i = 0; i < o.length; i++) o[i] = Math.max(0, 1 + (o[i] - 1) * amp);
    return o;
  }
  function splat(base, x0, y0, sx, sy, amp) {
    const rx = Math.ceil(sx * 2.5), ry = Math.ceil(sy * 2.5);
    for (let y = Math.max(0, Math.floor(y0 - ry)); y <= Math.min(IH - 1, y0 + ry); y++)
      for (let x = Math.max(0, Math.floor(x0 - rx)); x <= Math.min(IW - 1, x0 + rx); x++) {
        const dx = (x - x0) / sx, dy = (y - y0) / sy; base[y * IW + x] += amp * Math.exp(-(dx * dx + dy * dy) / 2);
      }
  }

  /* ---------- ロース部（第6〜7肋骨付近の横断）の模式図 ---------- */
  function loinMap(o) {
    const p = P(o.bms, o.ov), G = geom(o.seed), r = prng(o.seed ^ 0x9E37), base = new Float32Array(IW * IH);
    const back = o.def === 'posBack';  // 測定位置が後ろ（臀部側）にずれた：胸最長筋が横に長く平たく、僧帽筋が薄い
    let cx = G.cx, cy = G.cy;
    let rx = Math.min(0.36 * IW * G.sc * Math.sqrt(G.asp), cx + 0.02 * IW), ry = 0.095 * IH * G.sc / Math.sqrt(G.asp);
    let trapT = G.trapT, sRx = 0.21 * IW * G.semiS, sRy = 0.07 * IH * G.semiS, rot = -0.35;
    if (back) { cx = 0.5 * IW; rx = 0.49 * IW; ry = 0.064 * IH; cy += 0.03 * IH; trapT *= 0.45; sRx *= 1.45; sRy *= 0.45; rot = -0.12; }
    const sCx = Math.min(0.8 * IW, cx + rx * 0.9), sCy = Math.max(cy - ry - 0.07 * IH, G.fat + trapT + sRy * 0.7);
    const ca = Math.cos(rot), sa = Math.sin(rot);
    const ribY = x => cy + ry + 0.10 * IH + G.rib + 0.06 * IH * (x / IW);
    const refl = { x: Math.min(cx + rx * 0.72, 0.88 * IW), y: cy + ry + 0.035 * IH };
    const rrf = (x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry, an = Math.atan2(dy, dx); return Math.sqrt(dx * dx + dy * dy) / (1 + 0.07 * Math.sin(2 * an + G.ph[2]) + 0.05 * Math.sin(3 * an + G.ph[3]) - 0.08 * Math.max(0, -Math.sin(an)) * Math.max(0, -Math.cos(an))); };
    const brk = a => 0.55 + 0.45 * (0.5 + 0.25 * Math.sin(a * 3 + G.ph[0]) + 0.25 * Math.sin(a * 5 + G.ph[1]));
    for (let y = 0; y < IH; y++) {
      for (let x = 0; x < IW; x++) {
        const u = x / IW;
        let v = p.surr;
        // 体表・皮下脂肪
        if (y < G.fat) v = 0.30;
        v += 0.75 * g(y - 1.5 * K, 1 * K) + 0.5 * g(y - 4 * K, 1.2 * K) + 0.5 * g(y - G.fat, 1.3 * K);
        // 僧帽筋（上の帯）と下側の境界
        const tb = G.fat + trapT + 0.02 * IH * Math.sin(u * 3 + G.ph[3]);
        if (y > G.fat && y < tb) v -= 0.05;
        v += p.trap * g(y - tb, (p.trap < 0.25 ? 2.6 : 1.3) * K);
        // 3部位の境（僧帽筋・背半棘筋の下、胸最長筋の上を横切る筋膜）
        const sepY = cy - ry - 0.035 * IH + 0.03 * IH * (0.5 - u);
        v += p.ring * 0.8 * g(y - sepY, p.ringW * K) * (u < 0.62 ? 1 : 0.4);
        // 背半棘筋（右上のくさび）
        const ex = ((x - sCx) * ca - (y - sCy) * sa) / sRx, ey = ((x - sCx) * sa + (y - sCy) * ca) / sRy;
        const sr = Math.sqrt(ex * ex + ey * ey), sd = (sr - 1) * sRy;
        v += p.semi / (1 + Math.exp(sd / (2 * K)));
        v += p.semiLn * (0.5 + 0.5 * Math.sin(Math.atan2(ey, ex) * 2 + G.ph[1])) * g(sd, (p.semiLn < 0.15 ? 3.5 : 1.4) * K);
        // 胸最長筋より下：明るい（脂肪交雑が少ないほど差が大きい）
        const dx = (x - cx) / rx, dy = (y - cy) / ry, an = Math.atan2(dy, dx), rr = rrf(x, y), d = (rr - 1) * ry * 1.1;
        const m = 1 / (1 + Math.exp(d / (p.edgeW * 0.5 * K)));
        const mb = smooth(cy + ry * 0.6, cy + ry * 1.4, y) * (1 - m);
        v = v * (1 - mb) + (p.below + (v - p.surr) * 0.3) * mb;
        // 肋骨（深部の斜めの線）と、その下の音響陰影
        { const ryv = ribY(x), e = smooth(0, 0.1, u) * (1 - smooth(0.4, 0.56, u)); v += 0.45 * (1 - 0.6 * (o.bms - 1) / 11) * g(y - ryv, 1.6 * K) * e; v *= 1 - 0.35 * e * smooth(ryv + 2 * K, ryv + 14 * K, y); }
        // 胸最長筋の中
        v = v * (1 - m) + p.loin * m;
        // 胸最長筋の輪郭（ところどころ途切れる）
        v += p.ring * brk(an) * g(d, p.ringW * K);
        // 深部の減衰
        v *= Math.exp(-p.att * Math.max(0, (y / IH) - 0.3));
        base[y * IW + x] = v;
      }
    }
    // 胸最長筋の中の灰色の点（脂肪交雑が多いほど増える。種が同じなら少ない方の点は多い方にも含まれる）
    for (let i = 0; i < p.dots; i++) {
      const a = r() * 6.283, rad = Math.sqrt(r()) * 0.88, sx = (0.9 + r() * 0.7) * K, sy = (0.7 + r() * 0.4) * K, am = 0.16 + r() * 0.16;
      splat(base, cx + Math.cos(a) * rad * rx, cy + Math.sin(a) * rad * ry, sx, sy, am);
    }
    // 右下の白い反射（等級1で大きく、2で見え、3で弱く、4以上はない）
    if (p.refl > 0) {
      const rr2 = prng(o.seed ^ 0x4F1);
      const n = 3 + Math.round(p.refl * 3);
      for (let i = 0; i < n; i++) splat(base, refl.x + (rr2() - 0.5) * 22 * K * (0.5 + p.refl), refl.y + (rr2() - 0.5) * 8 * K, (6 + rr2() * 6) * K * (0.6 + 0.5 * p.refl), (2.2 + rr2() * 1.6) * K, 0.55 * p.refl + 0.1 * rr2() * p.refl);
    }
    return { base, grain: G.grain, geo: { view: 'loin', cx, cy, rx, ry, rrf, sCx, sCy, sRx, sRy, refl, fat: G.fat, trap: G.fat + trapT } };
  }

  /* ---------- 腸肋筋部の模式図 ---------- */
  function ilioMap(o) {
    const p = P(o.bms, o.ov), G = geom(o.seed ^ 0x2BAD), q = G.q, r = prng(o.seed ^ 0x7A11), base = new Float32Array(IW * IH);
    const tilt = o.def === 'tilt';   // プローブを肋骨に沿って傾けていない：肋骨・筋間脂肪が途切れ途切れの短い線になる
    const fat = G.fat + 0.01 * IH;
    const b1 = (0.24 + q[0] * 0.07) * IH, s1 = 0.06 + q[1] * 0.08, b2 = b1 + (0.16 + q[2] * 0.06) * IH, rb = (0.62 + q[3] * 0.08) * IH;
    const l1 = x => b1 + s1 * IH * (x / IW) + 4 * K * Math.sin(x / (30 * K) + G.ph[0]);
    const l2 = x => b2 + (s1 + 0.04) * IH * (x / IW) + 3 * K * Math.sin(x / (26 * K) + G.ph[1]);
    const rib = x => rb + 0.05 * IH * (x / IW) - 0.04 * IH * Math.sin(x / IW * 3.1);
    const lx = (0.66 + q[4] * 0.12) * IW;
    const iCx = lx, iCy = l2(lx) + 0.05 * IH, iRx = 0.26 * IW, iRy = 0.04 * IH;
    const ribA = 0.7 * (1 - 0.45 * (o.bms - 1) / 11);
    const seg = x => tilt ? smooth(-0.1, 0.35, Math.sin(x / (9 * K) + G.ph[2]) * 0.75 + Math.sin(x / (4.1 * K) + G.ph[3]) * 0.25) : 1;
    const tj = x => tilt ? 5 * K * Math.sin(x / (9 * K) + G.ph[2] + 1.2) : 0;   // 斜めに切った肋骨・筋膜は段ちがいの短い線になる
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const u = x / IW, sg = seg(x);
      let v = p.iMus;
      if (y < fat) v = 0.30;
      v += 0.75 * g(y - 1.5 * K, 1 * K) + 0.5 * g(y - 4 * K, 1.2 * K) + 0.5 * g(y - fat, 1.3 * K);
      // 筋間脂肪：脂肪交雑が等級4までは線がくっきり、等級5でぼやけて筋肉との差が小さい
      const w = p.iBlur * K * (tilt ? 1.6 : 1);
      v += sg * p.iLine * (g(y - l1(x) - tj(x), w) * 0.8 + 0.35 * g(y - l1(x) - tj(x) - 3 * K, w * 1.6));
      const t2 = 1 - smooth(0.62, 0.8, u);
      v += sg * p.iLine * t2 * (g(y - l2(x) - tj(x), w) * 0.75 + 0.3 * g(y - l2(x) - tj(x) - 3 * K, w * 1.6));
      // 腸肋筋（右寄りのレンズ形）の輪郭
      const dx = (x - iCx) / iRx, dy = (y - iCy) / iRy, d = (Math.sqrt(dx * dx + dy * dy) - 1) * iRy;
      v += sg * p.iLine * 0.35 * Math.max(0, Math.sin(Math.atan2(dy, dx) + 0.6)) * g(d, w);
      // 肋骨と音響陰影
      { const ry = rib(x) + tj(x), e = smooth(0.03, 0.12, u) * (1 - smooth(0.5, 0.66, u)); v += ribA * g(y - ry, (0.8 + p.iBlur * 0.35) * K) * e * sg; v *= 1 - (tilt ? 0.25 : 0.4) * e * smooth(rib(x) + 2 * K, rib(x) + 14 * K, y); }
      v *= Math.exp(-p.att * 0.8 * Math.max(0, (y / IH) - 0.3));
      base[y * IW + x] = v;
    }
    for (let i = 0; i < p.iDots; i++) {
      const x = r() * IW, y = fat + r() * (0.62 * IH - fat);
      splat(base, x, y, (0.9 + r() * 0.8) * K, (0.7 + r() * 0.5) * K, 0.18 + r() * 0.18);
    }
    return { base, grain: G.grain, geo: { view: 'ilio', l1, l2, rib, iCx, iCy, iRx, iRy, fat, skin: 5.5 * K } };
  }

  /* ---------- 描画 ----------
     o = { view, bms, seed, nseed, gain, gamma, tgc（浅い所↔深い所の感度の傾き）, far（深い所の感度不足）,
           def（測定の失敗）, ov（特徴の上書き）, guide, caliper } */
  function draw(cv, o) {
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const mp = o.view === 'ilio' ? ilioMap(o) : loinMap(o);
    const n = speckle(prng((o.nseed != null ? o.nseed : o.seed) ^ (o.view === 'ilio' ? 0x77 : 0x33)), mp.grain);
    const gain = o.gain || 1, tgc = o.tgc || 0, gam = o.gamma || 1.1, far = o.far || 0;
    const vals = new Float32Array(IW * IH);
    // 測定の失敗：密着不良の黒い縦筋、片側の浮き
    const dr = prng((o.seed ^ 0xBADC0DE) >>> 0);
    const bands = o.def === 'contact' ? Array.from({ length: 4 + Math.floor(dr() * 2) }, () => ({ x: (0.08 + dr() * 0.84) * IW, w: (2 + dr() * 5) * K })) : [];
    const side = dr() < 0.5 ? 'l' : 'r', pw = (0.26 + dr() * 0.1) * IW;
    for (let y = 0; y < IH; y++) {
      const tg = Math.max(0.05, 1 + tgc * ((y / IH) - 0.5) * 2) * Math.exp(-far * 3 * Math.max(0, (y / IH) - 0.4));
      for (let x = 0; x < IW; x++) {
        const i = y * IW + x;
        let v = mp.base[i] * n[i] * gain * tg;
        if (o.def === 'contact') { v *= 0.5; for (const b of bands) v *= 1 - 0.92 * g(x - b.x, b.w); }
        if (o.def === 'partial') { const dd = side === 'l' ? x : IW - 1 - x; v *= 0.05 + 0.95 * smooth(pw - 10 * K, pw + 6 * K, dd + 0.12 * IW * (y / IH)); }
        vals[i] = v;
      }
    }
    // フォーカスが合っていない：深い所ほどぼやける
    if (o.def === 'focus') {
      const tmp = new Float32Array(vals.length), rh = Math.round(4 * K), rv = Math.round(2 * K);
      for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { let s = 0, m = 0; for (let k = -rh; k <= rh; k++) { const xx = x + k; if (xx >= 0 && xx < IW) { s += vals[y * IW + xx]; m++; } } tmp[y * IW + x] = s / m; }
      for (let y = 0; y < IH; y++) { const wgt = smooth(0.25, 0.6, y / IH); for (let x = 0; x < IW; x++) { let s = 0, m = 0; for (let k = -rv; k <= rv; k++) { const yy = y + k; if (yy >= 0 && yy < IH) { s += tmp[yy * IW + x]; m++; } } const i = y * IW + x; vals[i] = vals[i] * (1 - wgt) + (s / m) * wgt; } }
    }
    const img = c.createImageData(IW, IH);
    for (let i = 0; i < vals.length; i++) {
      const v = Math.pow(Math.max(0, Math.min(1.2, vals[i])), gam);
      const b = Math.max(0, Math.min(255, Math.round(v * 235)));
      img.data[i * 4] = b; img.data[i * 4 + 1] = b; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
    }
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    c.putImageData(img, X0, Y0);
    // 枠の目盛り（深さ方向・幅方向）
    c.strokeStyle = '#bbb'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(X0, Y0 - 5.5); c.lineTo(X0 + IW, Y0 - 5.5);
    for (let i = 0; i <= 10; i++) { const x = X0 + IW * i / 10 + 0.5; c.moveTo(x, Y0 - 5.5); c.lineTo(x, Y0 - (i % 5 ? 8 : 11)); }
    for (let i = 0; i <= 12; i++) { const y = Y0 + IH * i / 12 + 0.5; c.moveTo(X0 - 4, y); c.lineTo(X0 - (i % 2 ? 7 : 10), y); }
    c.stroke();
    if (o.guide) guide(c, o, mp.geo);
    if (o.caliper) caliper(c, o.caliper, mp.geo);
    return mp.geo;
  }
  const label = (c, t, x, y, col) => { c.font = `bold ${Math.round(11 * K)}px system-ui,sans-serif`; const w = c.measureText(t).width; x = Math.max(1, Math.min(IW - w - 3, x)); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x - 2, y - 11 * K, w + 4, 14 * K); c.fillStyle = col; c.fillText(t, x, y); };
  // 答え合わせ後の部位ガイド
  function guide(c, o, G) {
    const p = P(o.bms, o.ov);
    c.save(); c.translate(X0, Y0); c.lineWidth = 1.5;
    if (G.view === 'ilio') {
      c.strokeStyle = '#ffd34d'; c.setLineDash([4, 3]);
      c.beginPath(); for (let x = 0; x <= IW * 0.7; x += 4) { const y = G.l1(x) - 7 * K; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      c.setLineDash([]);
      label(c, p.iBlur > 3 ? '筋間脂肪（ぼやける）' : '筋間脂肪（くっきり）', 4, G.l1(0) - 10 * K, '#ffd34d');
      label(c, '肋骨', IW * 0.12, G.rib(IW * 0.12) - 6 * K, '#9fd3ff');
      label(c, '腸肋筋', G.iCx - G.iRx * 0.6, G.iCy + G.iRy + 14 * K, '#c8f7c5');
    } else {
      c.strokeStyle = '#ffd34d'; c.setLineDash([5, 3]);
      c.beginPath(); c.ellipse(G.cx, G.cy, G.rx, G.ry, 0, 0, 6.283); c.stroke();
      c.setLineDash([]);
      label(c, '胸最長筋', G.cx - 26 * K, G.cy + 4 * K, '#ffd34d');
      label(c, '僧帽筋', 4, G.fat + 16 * K, '#c8f7c5');
      label(c, '背半棘筋', G.sCx - 34 * K, G.sCy - G.sRy - 2 * K, '#c8f7c5');
      c.strokeStyle = p.refl > 0 ? '#ff8a8a' : '#9fd3ff'; c.beginPath(); c.arc(G.refl.x, G.refl.y, 16 * K, 0, 6.283); c.stroke();
      const t = p.refl >= 0.8 ? '白い反射：大' : p.refl > 0.25 ? '白い反射：あり' : p.refl > 0 ? '白い反射：弱い' : '白い反射：なし';
      label(c, t, G.refl.x - 40 * K, G.refl.y + 32 * K, p.refl > 0 ? '#ff8a8a' : '#9fd3ff');
    }
    c.restore();
  }
  // 皮下脂肪厚の測り方（top：画面の一番上から＝誤り、skin：表皮の下から＝正しい）
  function caliper(c, kind, G) {
    c.save(); c.translate(X0, Y0);
    const x = 0.16 * IW, y0 = kind === 'top' ? 0 : G.skin, y1 = G.fat;
    c.strokeStyle = kind === 'top' ? '#ff5a5a' : '#5ad17a'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(x, y0 + 1); c.lineTo(x, y1); c.moveTo(x - 7 * K, y0 + 1); c.lineTo(x + 7 * K, y0 + 1); c.moveTo(x - 7 * K, y1); c.lineTo(x + 7 * K, y1); c.stroke();
    label(c, kind === 'top' ? '測った範囲' : '表皮の下〜広背筋の上', x + 10 * K, y1 + 16 * K, kind === 'top' ? '#ff8a8a' : '#a6f0b8');
    if (kind === 'skin') label(c, 'シール・油・表皮', IW * 0.5, 14 * K, '#ffd34d');
    c.restore();
  }

  /* ---------- 画素から特徴を測る（上級問題の自己点検用） ---------- */
  function metrics(o) {
    const cv = document.createElement('canvas');
    const G = draw(cv, Object.assign({}, o, { guide: false, caliper: null }));
    const d = cv.getContext('2d').getImageData(X0, Y0, IW, IH).data;
    const px = (x, y) => d[((Math.round(y) * IW) + Math.round(x)) * 4];
    const mean = f => { let s = 0, n = 0; for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) if (f(x, y)) { s += d[(y * IW + x) * 4]; n++; } return n ? s / n : 0; };
    const out = { deepTop: mean((x, y) => y > 0.75 * IH && y < 0.95 * IH) / Math.max(1, mean((x, y) => y > 0.15 * IH && y < 0.35 * IH)) };
    if (G.view === 'loin') {
      const inL = (x, y) => G.rrf(x, y) < 0.7;
      out.loin = mean(inL);
      let s2 = 0, n2 = 0; for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) if (inL(x, y)) { const v = d[(y * IW + x) * 4] - out.loin; s2 += v * v; n2++; }
      out.loinSd = Math.sqrt(s2 / Math.max(1, n2));
      out.upper = mean((x, y) => x > G.cx - 0.4 * G.rx && x < G.cx + 0.2 * G.rx && y > G.trap + 3 * K && y < G.cy - G.ry * 1.45);
      out.ratio = out.loin / Math.max(1, out.upper);
      const circ = (cx, cy, rad) => (x, y) => (x - cx) * (x - cx) + (y - cy) * (y - cy) < rad * rad;
      out.refl = mean(circ(G.refl.x, G.refl.y, 9 * K));
      out.reflNbr = mean(circ(G.cx - G.rx * 0.15, G.refl.y, 9 * K));
      out.reflC = out.refl / Math.max(1, out.reflNbr);
      const ring = mean((x, y) => Math.abs(G.rrf(x, y) - 1) * G.ry < 2.5 * K && y < G.cy);
      const inn = mean((x, y) => { const r = G.rrf(x, y); return r > 0.6 && r < 0.8 && y < G.cy; });
      const outr = mean((x, y) => { const r = G.rrf(x, y); return r > 1.25 && r < 1.5 && y < G.cy; });
      out.ringC = ring / Math.max(1, (inn + outr) / 2);
    } else {
      // 筋間脂肪の線を横切る縦の断面を平均し、線の山の高さ（くっきり度）を測る
      const prof = []; for (let k = -14; k <= 14; k++) { let s = 0, n = 0; for (let x = Math.round(0.1 * IW); x < 0.55 * IW; x += 2) { const y = G.l1(x) + k; if (y >= 0 && y < IH) { s += px(x, y); n++; } } prof.push(s / Math.max(1, n)); }
      const basel = (prof.slice(0, 5).reduce((a, b) => a + b, 0) + prof.slice(-5).reduce((a, b) => a + b, 0)) / 10;
      out.iPeak = Math.max(...prof.slice(10, 19)) / Math.max(1, basel);
      let gmax = 0; for (let k = 1; k < prof.length; k++) gmax = Math.max(gmax, Math.abs(prof[k] - prof[k - 1]));
      out.iGrad = gmax / Math.max(1, basel);
    }
    return out;
  }

  /* ---------- 知識問題（マニュアルの内容を要約） ---------- */
  const KQ = [
    { q: '超音波で肉質を診断するとき、プローブを当てる位置の目安は？', c: ['肩甲骨のすぐ後ろ（肩後）から、指1〜2本分うしろ', '腰角のすぐ前', '最後の肋骨のうしろ', '首の付け根'], ex: '枝肉格付をする第6〜7肋骨の間に当たる場所です。生体では肋骨を直接見られないので、肩後を目印にします。' },
    { q: '測定する部分の毛を刈り、食用油を塗るのはなぜ？', c: ['プローブと体表を密着させ、超音波を体の中に届けるため', '牛を落ち着かせるため', '皮膚の傷を防ぐため', '画像を明るくしすぎないため'], ex: '密着が悪いと画像全体が暗くなったり黒い筋が出たりして、読めない画像になります。' },
    { q: '超音波による肉質診断は、何人で行うのが望ましい？', c: ['2人（プローブを当てる人と、画面を見ながら操作・指示する人）', '1人（プローブを当てながら画面を見る）', '3人以上（保定係を必ず2人つける）', '人数は問わない'], ex: '1人だとプローブが体表から浮きやすく、牛の動きにもとっさに対応できません。' },
    { q: '超音波画像からの推定は、12段階のBMS No.より5段階の肉質等級で行うことが勧められている。その理由は？', c: ['画像の評価は主観的で、BMS No.を細かく当てるのは非常に難しいから', '装置が5段階しか表示できないから', '枝肉格付で12段階を使わなくなったから', '法令で決まっているから'], ex: '技術者によって評価に差が出ます。等級で確実に当てる方が、現場の信頼と技術者の自信につながるとされています。' },
    { q: 'マニュアルの肥育試験の事例で、BMS No.の伸びについて示されたことは？', c: ['肥育開始から4か月ごろまでは伸びが小さく、7か月前後が評価の目安になりうる', '肥育開始直後の伸びが最も大きい', '肥育期間を通じてほとんど変わらない', '出荷前の1か月でほぼ決まる'], ex: '種雄牛によってBMS No.の伸び方が違う可能性も示されています。早い時期の画像ほど推定は難しくなります。' },
    { q: '超音波診断の練習を始めるときに勧められる牛は？', c: ['繁殖雌牛など、脂肪交雑の少ない牛', '脂肪交雑の多い肥育牛', '生まれたばかりの子牛', 'どの牛でも同じ'], ex: '脂肪交雑が多いほど画像の評価は難しくなります。と畜前の画像と枝肉の切り口を見比べる訓練を重ねます。' }
  ];

  /* ---------- 画像トラブル（測定の失敗）。p はマニュアルの該当ページ（印刷ページ） ---------- */
  const DEF = [
    { id: 'contact', view: 'loin', q: 'この画像がこうなった原因として、いちばん考えられるのは？',
      c: ['毛刈り・食用油の塗布が不十分で、プローブが体表に密着していない', 'ゲインを上げすぎた', 'フォーカスを深くしすぎた', '脂肪交雑が多い牛だから'],
      cause: '密着が悪いと超音波が体の中に届かず、画像全体が暗くなったり、黒い縦の筋が出たりします。', fix: 'バリカンで毛刈りし、食用油を塗ってから測ります。刈れないときは、金ブラシで毛をとかして汚れを落とし、油をなじませ、プローブの端で体表をこすって毛の間の空気を抜きます。', p: 'p.9「プローブと牛体との密着」' },
    { id: 'partial', view: 'loin', q: '画像の片側が深い所まで黒く抜けています。原因と、防ぐ体制として正しいのは？',
      c: ['プローブの片端が浮いている。当てる人と、画面を見て指示する人の2人で測る', '遠距離ゲインが低い。1人で設定を変えながら測る', '測定位置が前すぎる。もっと後ろを1人で探す', '皮下脂肪が厚い。脂肪の少ない牛だけを測る'],
      cause: 'プローブを当てながら自分で画面を見ると、プローブが体表から浮きやすく、浮いた所は超音波が入らず黒く抜けます。', fix: '測定は2人で。1人がプローブを当て、もう1人が画面を見ながら装置を操作し、当てる人に指示します。牛の動きにもすぐ対応でき、安全面でも有利です。', p: 'p.9〜10「測定人員」', note: 'マニュアルは「1人だとプローブが正しく接着できないことがある」と述べています。片側が黒く抜ける見え方は、密着不良の説明から描いた模式図です。' },
    { id: 'gainHi', view: 'loin', q: '画像全体が白っぽく、部位の境が見えにくくなっています。まず確認する設定は？',
      c: ['ゲイン（全体の明るさ）が高すぎないか', 'フォーカスの位置', '測定する肋骨の位置', '牛の月齢'],
      cause: 'ゲインが高すぎると全体が白くなり、胸最長筋とまわりの明るさの差がつぶれます。このまま読むとBMSを高く見誤ります。', fix: 'ゲインを標準的な範囲（目安は50前後）に戻します。毛刈りできないときはやや高め、小さい牛はやや低めにします。', p: 'p.13「装置の設定（ゲイン）」' },
    { id: 'gainLo', view: 'loin', hint: '毛刈りと食用油の塗布は済んでいて、プローブも密着しています。', q: '画像全体が暗くて読めません。いちばん考えられる原因は？',
      c: ['ゲイン（全体の明るさ）が低すぎる', '近距離ゲインが高すぎる', '脂肪交雑が多すぎる', '測定位置が後ろにずれた'],
      cause: '密着に問題がないのに全体が均一に暗い場合は、ゲインが低すぎると考えられます。', fix: 'ゲインを標準的な範囲（目安は50前後）に上げます。密着不良のときは黒い縦の筋や部分的な欠けが出やすいので、そこで見分けます。', p: 'p.9・p.13' },
    { id: 'stc', view: 'loin', q: '浅い所は白っぽいのに、深い所ほど暗くなっています。原因は？',
      c: ['近距離ゲインと遠距離ゲインのバランスが合っていない', '全体のゲインが低すぎる', '毛刈りをしていない', '測定位置が前にずれた'],
      cause: '近距離ゲイン（体表側）と遠距離ゲイン（深部側）のバランスが崩れると、僧帽筋・背半棘筋と胸最長筋の濃淡の差が実際と変わり、BMSの評価を誤ります。', fix: '近距離・遠距離のゲインを目安の範囲に置き、両者を大きく違う設定にしないようにします。', p: 'p.13「近距離ゲイン・遠距離ゲイン」' },
    { id: 'focus', view: 'loin', hint: '体の大きい肥育後期の牛です。', q: '胸最長筋のあたりから下だけがぼやけています。見直す設定は？',
      c: ['フォーカス。大きい牛はロース芯が画面の下になるので深め（3・4）にする', 'ゲイン。全体を明るくする', '近距離ゲイン。体表側を強くする', 'コントラスト。白黒の差を最大にする'],
      cause: 'フォーカス（超音波の焦点）が浅い所に合っていて、深い所にあるロース芯がぼけています。', fix: '小さい牛は2・3、大きい牛は3・4を使います。2・4や1・3のように離れた組み合わせにすると画像がかなり悪くなります。', p: 'p.13「フォーカス」', note: 'マニュアルは設定の目安を述べていますが、合っていない画像の例は載っていません。ぼけ方は模式図です。' },
    { id: 'posBack', view: 'loin', hint: 'いつもの測定部位の画像にくらべ、胸最長筋が横に長く平たく、僧帽筋が薄く写っています。', q: 'いちばん考えられる原因は？',
      c: ['測定位置が後ろ（尻側）にずれた', '測定位置が前（首側）にずれた', 'ゲインが高すぎる', 'プローブの密着が悪い'],
      cause: '胸最長筋は尻側へ移るほど横に大きくなり、広背筋や僧帽筋は薄く、背半棘筋の形も変わります。位置がずれると面積などの測定値が大きく変わります。', fix: '肩後を確認し、指1〜2本後ろ（第6〜7肋骨間の目安）を撮ります。肥育末期で肩後が分かりにくいときは、左前肢を少し持ち上げて確かめるか、脇から拳1つ後ろを目安にします。', p: 'p.5〜6「測定部位」', note: 'マニュアルの説明は枝肉の切り口の比較によるもので、ずれた位置の超音波画像の例はありません。' },
    { id: 'tilt', view: 'ilio', q: '腸肋筋部（バラ部）の画像で、肋骨や筋間脂肪が途切れ途切れの短い線しか見えません。直し方は？',
      c: ['肋骨に沿うように、プローブの下側を少し傾けて当てる', 'プローブを背線と平行に当て直す', 'ゲインを上げる', 'フォーカスを浅くする'],
      cause: '肋骨は背線に対して垂直ではなく、後ろの肋骨ほど胸側が尻側へ傾いています。プローブを真っすぐ当てると肋骨を斜めに切り、短い線しか写りません。', fix: '肋骨の形を考え、プローブの下側を肋骨に沿うように少し傾けて撮ります。', p: 'p.5〜6、p.18「バラ厚」', note: 'マニュアルには失敗例の画像はなく、この図は説明から描いた模式図です。' },
    { id: 'subfat', view: 'ilio', cal: true, q: '赤い線の範囲で皮下脂肪厚を測りました。この測り方の問題点は？',
      c: ['画面のいちばん上から測っていて、プローブの保護シール・食用油・表皮まで含んでいる', '腸肋筋の上を測っている', '肋骨まで含めて測っている', '問題はない'],
      cause: 'プローブと皮下脂肪の間には、保護シール・食用油・表皮が薄く写ります。画面の上端から測るとその分だけ厚く出ます。', fix: '画面の上端からは測りません。腸肋筋の腹側（画面左側）で、上がってきた広背筋と表皮の間の厚さを測ります。', p: 'p.18「皮下脂肪の測定」' }
  ];
  const defOpts = (s, fixed) => {
    const d = s.d;
    const o = { view: d.view, bms: s.bms, seed: s.seed, def: fixed ? null : d.id };
    if (!fixed && d.id === 'gainHi') { o.gain = 1.85; o.gamma = 0.8; }
    if (!fixed && d.id === 'gainLo') { o.gain = 0.42; }
    if (!fixed && d.id === 'stc') { o.tgc = -0.85; }
    if (d.cal) o.caliper = fixed ? 'skin' : 'top';
    return o;
  };

  /* ---------- 上級：1つの目安だけでは決まらず、手がかりを組み合わせて読む問題 ---------- */
  const HARD = {
    gain: () => { const b = pickM([3, 4]); return { kind: 'gain', bms: b, ilio: false, gain: 1.7, gamma: 0.9,
      hint: '装置の感度（ゲイン）がかなり高めの画像です。',
      why: ['全体が白っぽいのはゲインが高いため。胸最長筋の明るさそのものは等級4〜5の画像並みだが、それでは判断しない。', '胸最長筋は、すぐ上の僧帽筋・背半棘筋より明らかに暗い（まわりと比べて読む）→ 脂肪交雑は多くない。', `右下に弱い白い反射が残る → BMS5を超えにくい。中の灰色の点は中程度 → 等級3（BMS${b}前後）。`] }; },
    far: () => { const b = pickM([5, 6, 7, 8, 9, 10]); return { kind: 'far', bms: b, ilio: true, far: 0.95,
      hint: '深い所の感度が足りない画像です。腸肋筋部の画像も参考に。',
      why: ['画面の下半分が全体に暗い → 遠距離側の感度不足。右下の白い反射の有無はこの画像では使えない。', '胸最長筋の輪郭は不明瞭で、まわりとの差も小さい → 等級4以上を疑う。', b >= 8 ? '腸肋筋部の筋間脂肪がぼやけ、組織の差が小さい → 等級5（BMS8以上）。' : '腸肋筋部の筋間脂肪の線がくっきり分かれる → 等級4（BMS5〜7）にとどまる。'] }; },
    faint: () => ({ kind: 'faint', bms: 4, ilio: false, ov: { ring: 0.10, ringW: 4.8, edgeW: 7.5, semiLn: 0.12, refl: 0.34 },
      hint: '胸最長筋の輪郭がぼやけて見える画像です。',
      why: ['輪郭が不明瞭なので、それだけなら等級4以上に見える。', 'しかし右下に弱い白い反射がある。この反射が見える画像はBMS5を超えることが少ない。', '胸最長筋はまわりよりまだ暗く、中の点は中程度 → BMS4前後（等級3）。'] }),
    pair: () => { const b1 = pickM([2, 3]), m1 = 6 + Math.floor(Math.random() * 3), dm = 6 + Math.floor(Math.random() * 4), b2 = Math.min(9, b1 + Math.max(2, Math.round(dm * (0.3 + Math.random() * 0.15)))); return { kind: 'pair', bms: b2, ilio: false, months: m1 + dm, ref: { bms: b1, months: m1, nseed: newSeed() },
      hint: `同じ牛を同じ位置で撮った画像です。左は肥育開始${m1}か月（BMS No.${b1}）、右はその${dm}か月後。`,
      why: ['同じ牛・同じ位置なので、変わった所だけを比べる。', `右では胸最長筋とまわりの差が縮み、右下の白い反射が${grade(b2) >= 4 ? '消えている → BMS5以上' : '弱まっている → まだBMS5未満'}。`, `肥育中盤以降の伸びは1か月に0.2〜0.4程度が目安（種雄牛で差がある）。${b1}＋${dm}か月分 → BMS${b2}前後。`] }; },
    near: () => { const gr = pickM([4, 5]), arr = REP[gr], i = Math.floor(Math.random() * (arr.length - 1)), up = Math.random() < 0.5, b1 = up ? arr[i] : arr[i + 1], b2 = up ? arr[i + 1] : arr[i]; return { kind: 'near', bms: b2, ilio: false, ref: { bms: b1, same: true },
      hint: `同じ牛の、近い時期の2枚です。左の見本はBMS No.${b1}。`,
      why: [`右下の白い反射なし・輪郭不明瞭はどちらも同じ → どちらも等級${gr}。`, 'ちがいは胸最長筋の中の灰色の点の多さと、まわりとの明るさの差だけ。', `右は見本より点が${b2 > b1 ? '多く、明るい → BMS' + b2 : '少なく、やや暗い → BMS' + b2}。`] }; }
  };
  const HARD_KINDS = Object.keys(HARD);
  const hardLabel = { gain: '高いゲイン', far: '深部の感度不足', faint: '輪郭と反射の矛盾', pair: '同じ牛の経過', near: '同じ等級のとなり' };

  /* ---------- 最近出した画像の記録 ---------- */
  const loadR = () => { try { const o = JSON.parse(localStorage.getItem(RKEY) || '{}'); return Array.isArray(o.recent) ? o : { recent: [] }; } catch (e) { return { recent: [] }; } };
  const saveR = o => { try { localStorage.setItem(RKEY, JSON.stringify(o)); } catch (e) { /* 保存できない端末では記録しない */ } };
  // 最近の数回と今回の中で、同じ「配置の型×BMS」にならない種を選ぶ
  function freshSeed(b, used) {
    let s = newSeed();
    for (let t = 0; t < 40; t++) { const k = b + '|' + layoutKey(s); if (!used.has(k)) { used.add(k); return s; } s = newSeed(); }
    used.add(b + '|' + layoutKey(s)); return s;
  }

  /* ---------- 出題の組み立て ---------- */
  const MODES = {
    basic: { name: '基本', id: 'echo', desc: 'BMS推定8問＋知識2問＋画像トラブル2問', n: 12 },
    trouble: { name: '画像トラブル', id: 'echo_t', desc: '撮り方・設定の失敗の原因と直し方を8問', n: 8 },
    hard: { name: '上級', id: 'echo_h', desc: '手がかりを組み合わせて読む8問（上級6問を含む）', n: 8 }
  };
  function build(mode) {
    const R = loadR(), used = new Set(R.recent), keys = [];
    const mk = (b, stage, extra) => {
      const seed = freshSeed(b, used); keys.push(b + '|' + layoutKey(seed));
      const rr = prng(seed ^ 0xA11);
      const gj = stage === 1 ? 0.03 : stage === 2 ? 0.08 : 0.16;
      const rate = 0.25 + rr() * 0.25;
      let mo = Math.round(3 + (b - 1) / rate + (rr() - 0.5) * 2);
      if (b <= 1) mo = 3 + Math.floor(rr() * 3);
      if (b >= 8) mo = Math.max(mo, 15);
      mo = Math.max(3, Math.min(20, mo));
      return Object.assign({ type: 'img', bms: b, seed, stage, ilio: stage >= 2, months: mo,
        gain: 1 + (rr() - 0.5) * 2 * gj, tgc: stage === 3 ? (rr() - 0.5) * 0.36 : 0, est: null }, extra || {});
    };
    const hard = kind => { const h = HARD[kind](); const s = mk(h.bms, 4, h); s.gain = h.gain || 1; s.tgc = 0; if (h.ref && h.ref.same) s.ref.nseed = s.seed; return s; };
    const defq = d => { const b = 2 + Math.floor(Math.random() * 5); return { type: 'def', d, bms: b, seed: freshSeed(b, used), order: shuffleA([0, 1, 2, 3]), chosen: null }; };
    const kq = q => ({ type: 'k', q, order: shuffleA([0, 1, 2, 3]), chosen: null });
    const s3 = () => { const b0 = 2 + Math.floor(Math.random() * 7); return [b0, Math.max(1, Math.min(10, b0 + (Math.random() < 0.5 ? -1 : 1))), 1 + Math.floor(Math.random() * 10)]; };
    let steps;
    if (mode === 'trouble') steps = shuffleA(DEF).slice(0, 8).map(defq);
    else if (mode === 'hard') {
      const ks = shuffleA(HARD_KINDS).concat([pickM(['gain', 'far', 'faint', 'near'])]);
      const ns = s3().slice(0, 2).map(b => mk(b, 3));
      steps = [ns[0], hard(ks[0]), hard(ks[1]), hard(ks[2]), ns[1], hard(ks[3]), hard(ks[4]), hard(ks[5])];
    } else {
      const imgs = [];
      shuffleA([1, 2, 3, 4, 5]).slice(0, 3).forEach(gr => imgs.push(mk(pickM(REP[gr]), 1)));
      shuffleA([4, 5]).forEach(gr => imgs.push(mk(pickM(REP[gr]), 2)));
      shuffleA(s3()).forEach(b => imgs.push(mk(b, 3)));
      const ks = shuffleA(KQ).slice(0, 2).map(kq), ds = shuffleA(DEF).slice(0, 2).map(defq);
      steps = [imgs[0], imgs[1], ks[0], imgs[2], ds[0], imgs[3], imgs[4], ks[1], imgs[5], imgs[6], ds[1], imgs[7]];
    }
    R.recent = R.recent.concat(keys, steps.filter(s => s.type === 'def').map(s => s.bms + '|' + layoutKey(s.seed))).slice(-RECENT_MAX);
    saveR(R);
    return { mode, steps, i: 0, phase: 'play', v: 6, guide: true };
  }

  /* ---------- 判定 ---------- */
  function pts(est, b) { const d = Math.abs(est - b); return d === 0 ? 100 : d === 1 ? 70 : grade(est) === grade(b) ? 40 : 0; }
  function judge(est, b) { const d = Math.abs(est - b); return d === 0 ? 'ぴったり' : d === 1 ? '±1以内' : grade(est) === grade(b) ? '等級は一致' : 'はずれ'; }
  function tips(s) {
    const p = P(s.bms, s.ov), out = [];
    if (p.refl >= 0.8) out.push('胸最長筋の右下に大きな白い反射があります。脂肪交雑が少ない（等級1）目印です。');
    else if (p.refl >= 0.5) out.push('胸最長筋の右下に白い反射がはっきり見えます。等級2までの目安です。');
    else if (p.refl > 0) out.push('右下の白い反射は弱いものの見えます。この反射が残る画像は、BMS5を超えることが少ない（等級3まで）とされます。');
    else out.push('右下の白い反射が見えません。等級4以上を疑う手がかりです。');
    if (s.bms <= 2) out.push('胸最長筋が黒く抜け、輪郭と上下の3部位の境がはっきりしています。');
    else if (s.bms <= 4) out.push('胸最長筋の中に灰色の点が増え、まわりとの明るさの差が小さくなっています。');
    else if (!s.ilio) out.push('胸最長筋の輪郭が不明瞭で、背半棘筋がやや白っぽく見えます。');
    if (s.ilio && s.bms >= 5) out.push(s.bms >= 8 ? '腸肋筋部で筋間脂肪の線がぼやけ、組織どうしの明るさの差が小さい → 等級5の目安です。' : '腸肋筋部で筋間脂肪の線がくっきり分かれる → 等級4どまりの目安です。');
    if (Math.abs(s.gain - 1) > 0.08 || Math.abs(s.tgc) > 0.1) out.push(`この画像は${s.gain > 1.08 ? 'ゲインが高め' : s.gain < 0.92 ? 'ゲインが低め' : '浅い所と深い所の感度のバランスがずれ気味'}です。全体の明るさではなく、部位どうしの明るさの差で読みます。`);
    return out.slice(0, 3);
  }

  /* ---------- 画面 ---------- */
  const $ = id => document.getElementById(id);
  const view = () => document.getElementById('view');
  const footer = () => `<details class="echo-foot small"><summary>出典等</summary><p>家畜改良センター 技術マニュアル12「超音波診断装置による牛の肉質診断法」の、測定・装置の設定・画像の評価方法と事例の記述をもとに作成しました（文章は要約、ページは印刷ページ）。</p><p>画像はすべて、マニュアルに書かれた特徴を再現した模式図です。実際の診断の見え方は、装置の設定（ゲイン・フォーカス等）や技術者の訓練によって変わります。</p></details>`;
  const NOTE = '特徴を再現した模式図（実際の超音波画像ではありません）';
  const wrap = h => `<div class="echo-game">${h}</div>`;
  const fig = (key, v, cap) => `<figure class="echo-fig"><canvas data-c="${key}" data-v="${v}" width="${W}" height="${H}" role="img" aria-label="${cap}の模式図"></canvas><figcaption>${cap}</figcaption></figure>`;
  const cur = () => { const s = st.steps[st.i]; return s.type === 'img' ? s.est !== null : s.chosen !== null; };
  const head = () => `<div class="progress">${TITLE}・${MODES[st.mode].name} ${st.i + 1} / ${st.steps.length}　得点 ${score()}</div>
    <div class="bar"><i style="width:${(st.i + (cur() ? 1 : 0)) / st.steps.length * 100}%"></i></div>`;

  function optsImg(s, v, which, guide) {
    if (which === 'ref') return { view: v, bms: s.ref.bms, seed: s.seed, nseed: s.ref.nseed, gain: s.gain, guide };
    return { view: v, bms: s.bms, seed: s.seed, gain: s.gain, gamma: s.gamma, tgc: s.tgc, far: s.far, ov: s.ov, guide };
  }
  function paint(map, guide) {
    view().querySelectorAll('canvas[data-c]').forEach(cv => { const f = map[cv.dataset.c]; if (f) draw(cv, f(cv.dataset.v, guide)); });
  }

  function intro() {
    const G = A.games ? A.games() : {};
    const pv = G.echo || null, R = loadR();
    const best = id => G[id] && G[id].best != null ? `自己ベスト ${G[id].best}点` : '未挑戦';
    view().innerHTML = wrap(`<h2>🥩 ${TITLE}</h2>
    <div class="card"><img src="img/a/echo-scan.png" alt="" style="float:right;max-width:120px;width:34%;margin:0 0 4px 8px" onerror="this.style.display='none'"><p style="margin-top:0">ロース部の超音波画像（の特徴を再現した模式図）を見て、脂肪交雑の<b>BMS No.</b>を推定します。最後に<b>推定の精度</b>（平均のずれ・±1以内の割合・等級の一致率・高め／低めの偏り）を表示します。</p>
    ${pv && pv.mae != null ? `<p class="small muted">前回（基本）の平均のずれ：BMS ${Number(pv.mae).toFixed(1)}</p>` : ''}
    <div class="echo-modes">${Object.entries(MODES).map(([k, m]) => `<button type="button" class="btn ${k === 'basic' ? 'pri' : ''} echo-mode" data-mode="${k}"><b>${k === 'hard' ? '<span class="badge b-draft">上級</span>' : ''}${m.name}</b><span>${m.desc}</span><span class="echo-best">${best(m.id)}</span></button>`).join('')}</div>
    <p class="small muted">画像は毎回あたらしい種から作り、最近出した「配置×BMS」の組み合わせは避けます（直近${R.recent.length}件を記録）。</p></div>
    <details class="card echo-det"><summary><b>読み方のポイント（等級の目安）</b></summary>
    <ul class="dots small">
      <li><b>等級1（BMS1）</b>：胸最長筋が黒く、輪郭がはっきり。「僧帽筋・背半棘筋」「胸最長筋」「その下」の3つがくっきり分かれ、胸最長筋の右下に大きな白い反射。</li>
      <li><b>等級2（BMS2）</b>：輪郭は追える。胸最長筋は暗いが、中に灰色の点が増える。3つの明るさの差は等級1より小さい。右下の白い反射は見える。</li>
      <li><b>等級3（BMS3〜4）</b>：3つの明るさの差がさらに縮み、見分けにくい。右下の白い反射は弱い。この反射が見える画像は、BMS5を超えることが少ない。</li>
      <li><b>等級4（BMS5〜7）</b>：僧帽筋は分かる。背半棘筋はやや白っぽく輪郭がぼやけ、胸最長筋の輪郭も不明瞭。右下の白い反射はない。腸肋筋部では筋間脂肪の線がくっきり。</li>
      <li><b>等級5（BMS8〜12）</b>：僧帽筋も等級4よりぼやける。右下の白い反射はない。腸肋筋部では筋間脂肪がぼやけ、組織どうしの明るさの差が小さい。</li>
    </ul>
    <p class="small">等級4と5はロース部だけでは見分けにくく、腸肋筋部の画像も合わせて見ます。超音波画像からのBMS推定は主観的な評価で、技術者によって差が出ます。マニュアルでも、12段階を細かく当てるより5段階の等級で確実に予測することを勧めています。</p></details>
    <details class="card echo-det" id="egal"><summary><b>等級ごとの見本（模式図）</b></summary><div id="egalb"></div></details>
    ${footer()}`);
    view().querySelectorAll('[data-mode]').forEach(b => b.onclick = () => start(b.dataset.mode));
    $('egal').addEventListener('toggle', () => {
      const b = $('egalb'); if (!$('egal').open || b.dataset.ok) return; b.dataset.ok = '1';
      b.innerHTML = [1, 2, 3, 4, 5].map(gr => `<div class="echo-gal"><div class="small"><b>等級${gr}</b>（${RANGE[gr]}）</div><div class="echo-figs two"><figure class="echo-fig"><canvas data-g="${gr}" data-v="ilio" role="img" aria-label="等級${gr}の腸肋筋部の模式図"></canvas><figcaption>腸肋筋部</figcaption></figure><figure class="echo-fig"><canvas data-g="${gr}" data-v="loin" role="img" aria-label="等級${gr}のロース部の模式図"></canvas><figcaption>ロース部</figcaption></figure></div></div>`).join('') + `<p class="echo-note">${NOTE}</p>`;
      b.querySelectorAll('canvas').forEach(cv => draw(cv, { view: cv.dataset.v, bms: [0, 1, 2, 4, 6, 9][+cv.dataset.g], seed: 1000 + +cv.dataset.g, guide: true }));
    });
  }
  function start(mode) { st = build(mode); window.scrollTo(0, 0); render(); }

  // −／＋：タップで1つ、押し続けると連続で動く。ダブルタップ拡大は CSS の touch-action で止める
  function hold(btn, d, set) {
    let t1 = 0, t2 = 0;
    const stop = () => { clearTimeout(t1); clearInterval(t2); };
    btn.addEventListener('pointerdown', e => {
      if (e.button > 0 || btn.disabled) return;
      e.preventDefault(); set(st.v + d); stop();
      t1 = setTimeout(() => { t2 = setInterval(() => { if (!document.body.contains(btn)) return stop(); set(st.v + d); }, 110); }, 420);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, stop));
    btn.addEventListener('click', e => { if (e.detail === 0) set(st.v + d); });   // キーボード操作
    btn.addEventListener('contextmenu', e => e.preventDefault());
  }

  function imgStep(s) {
    const done = s.est !== null, hard = s.stage === 4;
    const ni = st.steps.slice(0, st.i + 1).filter(x => x.type === 'img').length;
    const v = done ? s.est : st.v;
    const p = done ? pts(s.est, s.bms) : 0, d = done ? s.est - s.bms : 0;
    const map = {};
    let figsH;
    if (s.ref) {
      figsH = `<div class="echo-figs two">${fig('ref', 'loin', s.kind === 'pair' ? `見本：${s.ref.months}か月・BMS${s.ref.bms}` : `見本：BMS${s.ref.bms}`)}${fig('tgt', 'loin', s.kind === 'pair' ? `${s.months}か月・この画像` : 'この画像')}</div>`;
      map.ref = (vv, gd) => optsImg(s, vv, 'ref', gd); map.tgt = (vv, gd) => optsImg(s, vv, 'tgt', gd);
    } else {
      figsH = `<div class="echo-figs${s.ilio ? ' two' : ''}">${s.ilio ? fig('i', 'ilio', '腸肋筋部') : ''}${fig('l', 'loin', 'ロース部')}</div>`;
      map.i = map.l = (vv, gd) => optsImg(s, vv, 'tgt', gd);
    }
    const sub = hard ? s.hint : `肥育開始から約${s.months}か月の去勢牛${s.ilio ? '。腸肋筋部の画像も参考に' : ''}${s.stage === 3 ? '。装置の感度が少し違う画像です' : ''}`;
    view().innerHTML = wrap(`${head()}
    <div class="card"><p class="q">${hard ? '<span class="badge b-draft">上級</span>' : ''}画像${ni}：${s.ref ? '右の画像' : 'この画像'}のBMS No.は？</p>
    <p class="small muted" style="margin:0 0 6px">${A.esc(sub)}</p>
    ${figsH}<p class="echo-note">${NOTE}</p>${done ? `<label class="small echo-gd"><input type="checkbox" id="egd" ${st.guide ? 'checked' : ''}> 部位ガイドを表示</label>` : ''}
    <div class="echo-val" aria-live="polite"><span>推定 BMS No.</span><b id="ebv">${v}</b><span id="egv">等級${grade(v)}（${RANGE[grade(v)]}）</span></div>
    <div class="echo-step"><button type="button" class="btn" id="emi" aria-label="1つ下げる" ${done ? 'disabled' : ''}>−</button><input type="range" id="ebs" min="1" max="12" step="1" value="${v}" aria-label="BMS No." ${done ? 'disabled' : ''}><button type="button" class="btn" id="epl" aria-label="1つ上げる" ${done ? 'disabled' : ''}>＋</button></div>
    <div class="echo-scale small" aria-hidden="true">${[1, 2, 3, 4, 5].map(gr => `<span class="${grade(v) === gr ? 'on' : ''}" style="flex:${REP[gr].length + (gr === 5 ? 2 : 0)}">${gr}</span>`).join('')}</div>
    ${done ? `<div class="echo-res" id="eres"><div class="say">${judge(s.est, s.bms)}（+${p}点）　正解は <b>BMS No.${s.bms}</b>（等級${grade(s.bms)}）<br><span class="small">あなた：${s.est}（等級${grade(s.est)}）・ずれ ${d > 0 ? '+' : ''}${d}・等級${grade(s.est) === grade(s.bms) ? 'は一致' : 'はちがう'}</span></div>
      ${hard ? `<p class="small" style="margin:8px 0 2px"><b>なぜそう読めるか</b></p><ol class="echo-tips small">${s.why.map(t => `<li>${A.esc(t)}</li>`).join('')}</ol>` : `<ul class="echo-tips small">${tips(s).map(t => `<li>${A.esc(t)}</li>`).join('')}</ul>`}</div>` : ''}
    </div>
    <button type="button" class="btn pri block" id="ego">${done ? (st.i + 1 < st.steps.length ? '次へ' : '結果を見る') : 'これで決定'}</button>
    ${footer()}`);
    paint(map, done && st.guide);
    const r = $('ebs');
    const set = x => { st.v = Math.max(1, Math.min(12, x)); r.value = st.v; $('ebv').textContent = st.v; $('egv').textContent = `等級${grade(st.v)}（${RANGE[grade(st.v)]}）`; view().querySelectorAll('.echo-scale span').forEach((e, i) => e.classList.toggle('on', i + 1 === grade(st.v))); };
    if (!done) { r.oninput = () => set(+r.value); hold($('emi'), -1, set); hold($('epl'), 1, set); }
    const gd = $('egd'); if (gd) gd.onchange = () => { st.guide = gd.checked; paint(map, st.guide); };
    $('ego').onclick = () => {
      if (!done) { s.est = st.v; render(); const e = $('eres'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
      else next();
    };
  }

  function choiceStep(s) {
    const done = s.chosen !== null, isDef = s.type === 'def';
    const q = isDef ? s.d : s.q;
    const map = {};
    let figsH = '';
    if (isDef) {
      map.bad = () => defOpts(s, false); map.fix = () => defOpts(s, true);
      figsH = done ? `<div class="echo-figs two">${fig('bad', s.d.view, '直す前')}${fig('fix', s.d.view, '直した後')}</div>` : `<div class="echo-figs">${fig('bad', s.d.view, s.d.view === 'ilio' ? '腸肋筋部' : 'ロース部')}</div>`;
      figsH += `<p class="echo-note">${NOTE}</p>`;
    }
    const pt = isDef && st.mode === 'trouble' ? 100 : 50;
    view().innerHTML = wrap(`${head()}
    <div class="card"><div class="muted small">${isDef ? '画像トラブル' : '知識問題'}</div>
    ${isDef && q.hint ? `<p class="small muted" style="margin:2px 0 6px">${A.esc(q.hint)}</p>` : ''}
    ${figsH}
    <p class="q" style="font-size:17px">${A.esc(q.q)}</p>
    ${s.order.map(k => `<button type="button" class="btn opt ${done && k === 0 ? 'ok' : ''} ${done && k === s.chosen && k !== 0 ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${A.esc(q.c[k])}</button>`).join('')}
    ${done ? `<div class="say" style="margin-top:8px">${s.chosen === 0 ? `⭕ 正解（+${pt}点）` : '❌ 正解は「' + A.esc(q.c[0]) + '」'}</div>
      ${isDef ? `<dl class="echo-dl small"><dt>原因</dt><dd>${A.esc(q.cause)}</dd><dt>直し方</dt><dd>${A.esc(q.fix)}</dd><dt>根拠</dt><dd>マニュアル ${A.esc(q.p)}${q.note ? '。' + A.esc(q.note) : ''}</dd></dl>` : `<p class="small">${A.esc(q.ex)}</p>`}` : ''}</div>
    ${done ? `<button type="button" class="btn pri block" id="ego">${st.i + 1 < st.steps.length ? '次へ' : '結果を見る'}</button>` : ''}
    ${footer()}`);
    paint(map, false);
    view().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { if (s.chosen !== null) return; s.chosen = +b.dataset.k; render(); });
    const n = $('ego'); if (n) n.onclick = next;
  }

  const stepPts = s => s.type === 'img' ? (s.est !== null ? pts(s.est, s.bms) : 0) : (s.chosen === 0 ? (s.type === 'def' && st.mode === 'trouble' ? 100 : 50) : 0);
  function score() { return st.steps.reduce((a, s) => a + stepPts(s), 0); }
  const maxScore = steps => steps.reduce((a, s) => a + (s.type === 'img' ? 100 : s.type === 'def' && st.mode === 'trouble' ? 100 : 50), 0);
  function next() { st.i++; st.v = 6; window.scrollTo(0, 0); if (st.i >= st.steps.length) finish(); else render(); }

  // 精度のまとめ（平均のずれ・±1以内・等級一致・偏り）
  function accuracy(imgs) {
    const n = imgs.length || 1;
    const ds = imgs.map(s => s.est - s.bms);
    const mae = ds.reduce((a, d) => a + Math.abs(d), 0) / n;
    const bias = ds.reduce((a, d) => a + d, 0) / n;
    const w1 = imgs.filter(s => Math.abs(s.est - s.bms) <= 1).length;
    const gm = imgs.filter(s => grade(s.est) === grade(s.bms)).length;
    return { n: imgs.length, mae, bias, w1, gm };
  }
  const kpi = (ac, cls) => { const pc = x => Math.round(x / (ac.n || 1) * 100); return `<div class="echo-kpi ${cls || ''}"><div><span>平均のずれ</span><b>${ac.mae.toFixed(1)}</b><small>BMS No.</small></div><div><span>±1以内</span><b>${pc(ac.w1)}%</b><small>${ac.w1}/${ac.n}問</small></div><div><span>等級の一致</span><b>${pc(ac.gm)}%</b><small>${ac.gm}/${ac.n}問</small></div><div><span>偏り</span><b>${ac.bias > 0 ? '+' : ''}${ac.bias.toFixed(1)}</b><small>推定−正解</small></div></div>`; };
  function finish() {
    const mode = st.mode, M = MODES[mode];
    const imgs = st.steps.filter(s => s.type === 'img' && s.est !== null), ks = st.steps.filter(s => s.type === 'k'), ds = st.steps.filter(s => s.type === 'def');
    const hard = imgs.filter(s => s.stage === 4), norm = imgs.filter(s => s.stage !== 4);
    const sc = score(), max = maxScore(st.steps);
    const correct = imgs.filter(s => Math.abs(s.est - s.bms) <= 1).length + ks.filter(s => s.chosen === 0).length + ds.filter(s => s.chosen === 0).length;
    const wrongs = imgs.filter(s => Math.abs(s.est - s.bms) > 1).map(s => `${s.stage === 4 ? '［上級］' : ''}BMS No.<b>${s.bms}</b>（等級${grade(s.bms)}）の画像を <b>${s.est}</b>（等級${grade(s.est)}）と推定。${A.esc(s.stage === 4 ? s.why[s.why.length - 1] : ((grade(s.bms) >= 4 && grade(s.est) >= 4 && tips(s).find(t => t.includes('腸肋筋部'))) || tips(s)[0]))}`)
      .concat(ds.filter(s => s.chosen !== 0).map(s => `［画像トラブル］${A.esc(s.d.q)}<br>正解：<b>${A.esc(s.d.c[0])}</b><br>${A.esc(s.d.fix)}`))
      .concat(ks.filter(s => s.chosen !== 0).map(s => `${A.esc(s.q.q)}<br>正解：<b>${A.esc(s.q.c[0])}</b>`));
    const prev = (A.games ? A.games().echo : null) || {};
    const prevMae = prev.mae;
    st = null;
    if (A.end) A.end();
    A.gameResult(`${TITLE}（${M.name}）`, M.id, sc, max, correct, wrongs);
    if (mode === 'basic' && A.stat && imgs.length) { const m = Math.round(accuracy(imgs).mae * 100) / 100; A.stat({ mae: m, bestMae: Math.min(prev.bestMae != null ? prev.bestMae : 99, m) }); }
    let sum = '';
    if (imgs.length) {
      const ac = accuracy(imgs);
      const bTxt = Math.abs(ac.bias) < 0.5 ? '高め・低めの偏りは小さい' : ac.bias > 0 ? '実際より高めに推定する傾向' : '実際より低めに推定する傾向';
      sum += `<h3>推定の精度</h3><div class="card echo-sum">
      ${hard.length && norm.length ? '<p class="small" style="margin:0 0 4px"><b>全体</b></p>' : ''}${kpi(ac, 'echo-all')}
      ${hard.length ? `<p class="small" style="margin:8px 0 4px"><b><span class="badge b-draft">上級</span>上級問題だけ（${hard.length}問）</b></p>${kpi(accuracy(hard), 'echo-hardk')}` : ''}
      <div class="say">${bTxt}です。${ac.gm >= ac.n * 0.75 ? '等級はよく当たっています。' : '等級の目安（右下の白い反射・輪郭・腸肋筋部の筋間脂肪）を見直すと、等級の一致率が上がります。'}</div>
      ${mode === 'basic' && prevMae != null ? `<p class="small muted">前回の平均のずれ：${Number(prevMae).toFixed(1)}</p>` : ''}
      <div class="tw"><table class="small"><tr><th>画像</th><th>正解</th><th>推定</th><th>ずれ</th><th>等級</th></tr>${imgs.map((s, i) => `<tr><td>${i + 1}${s.stage === 4 ? `<br><span class="muted">${hardLabel[s.kind]}</span>` : ''}</td><td>${s.bms}</td><td>${s.est}</td><td>${s.est - s.bms > 0 ? '+' : ''}${s.est - s.bms}</td><td>${grade(s.est) === grade(s.bms) ? '一致' : '×'}</td></tr>`).join('')}</table></div>
      <p class="small muted">実際の診断でもずれは出ます。マニュアルの双子の事例では、肥育開始17か月の推定BMS 8に対して枝肉格付が7、推定5に対して格付3でした。BMS No.は、ロース芯内の粗脂肪含量とも中程度の相関しかありません。</p></div>`;
    }
    if (ds.length) {
      const okN = ds.filter(s => s.chosen === 0).length;
      sum += `<h3>画像トラブル</h3><div class="card echo-sum"><div class="echo-kpi echo-defk"><div><span>正解</span><b>${okN}/${ds.length}</b><small>問</small></div><div><span>正答率</span><b>${Math.round(okN / ds.length * 100)}%</b><small>原因と直し方</small></div></div>
      <ul class="small echo-tips">${ds.map(s => `<li>${s.chosen === 0 ? '⭕' : '❌'} ${A.esc(s.d.c[0])}</li>`).join('')}</ul></div>`;
    }
    const v = view(), c1 = v.querySelector('.card');
    if (c1) c1.insertAdjacentHTML('afterend', sum); else v.insertAdjacentHTML('beforeend', sum);
    v.insertAdjacentHTML('beforeend', footer());
    v.querySelectorAll('.btn').forEach(b => b.classList.add('echo-tap'));
    // 「もう1回」は同じモードで始める（ハッシュは #learn/g/echo のまま）
    const ag = $('again');
    if (ag) { const orig = ag.onclick; ag.setAttribute('href', '#learn/g/echo'); ag.onclick = e => { pendingMode = mode; if (orig) orig.call(ag, e); else { e.preventDefault(); pendingMode = null; start(mode); } }; }
  }

  function render() {
    if (!st) return intro();
    const s = st.steps[st.i];
    return s.type === 'img' ? imgStep(s) : choiceStep(s);
  }

  /* app.js の viewGame から呼ぶ。fresh=true で最初の画面（モード選択）から */
  function viewGame(api) {
    A = Object.assign({ esc: esc0 }, api || {});
    if (pendingMode) { const m = pendingMode; pendingMode = null; return start(m); }
    if (api && api.fresh) st = null;
    render();
  }
  return { view: viewGame, draw, grade, _t: { st: () => st, render, accuracy, pts, metrics, layoutKey, geom, HARD, DEF, build, start, loadR } };
})();
