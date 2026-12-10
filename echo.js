/* ミニゲーム「肉質の超音波診断」：模式図からBMS No.を推定し、その精度を確かめる。
   画像はすべてこのファイルで描く模式図（実際の超音波画像ではない）。
   特徴の対応は 家畜改良センター 技術マニュアル12「超音波診断装置による牛の肉質診断法」の等級の目安による。 */
'use strict';
window.ECHO_GAME = (() => {
  const TITLE = '肉質の超音波診断';
  const N_IMG = 8;                       // 画像の問題数
  const KPOS = [2, 6];                   // 知識問題を差し込む位置
  const W = 220, H = 330, X0 = 14, Y0 = 14, IW = W - X0 - 4, IH = H - Y0 - 4, K = IW / 164;
  const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let A = { esc: esc0 };
  let st = null;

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
  const pickR = (r, arr) => arr[Math.floor(r() * arr.length)];

  /* ---------- BMS No. → 画像の特徴（1〜12の表。ロース部・腸肋筋部） ---------- */
  const T = {
    loin: [0.07, 0.16, 0.20, 0.23, 0.29, 0.32, 0.35, 0.38, 0.40, 0.41, 0.42, 0.43],   // 胸最長筋の明るさ（低いほど黒い）
    surr: [0.40, 0.40, 0.41, 0.41, 0.42, 0.42, 0.43, 0.43, 0.44, 0.44, 0.44, 0.45],   // まわりの筋肉
    ring: [0.62, 0.48, 0.30, 0.24, 0.12, 0.10, 0.08, 0.06, 0.05, 0.04, 0.04, 0.03],   // 胸最長筋の輪郭線の強さ
    ringW: [1.2, 1.5, 2.3, 2.7, 4.2, 4.8, 5.2, 5.8, 6.2, 6.6, 6.8, 7.0],              // 輪郭線のぼけ（px）
    edgeW: [1.2, 1.8, 3.5, 4.5, 7, 8, 9, 10, 11, 11, 12, 12],                          // 内外の境目のぼけ
    dots: [3, 22, 40, 55, 75, 90, 105, 120, 130, 140, 150, 160],                       // 胸最長筋の中の灰色の点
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
  const P = b => { const i = Math.max(1, Math.min(12, b)) - 1; const o = {}; for (const k in T) o[k] = T[k][i]; return o; };

  const g = (d, w) => Math.exp(-(d * d) / (2 * w * w));
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* 画像のゆらぎ（位置・大きさ・ゲイン）を種から決める */
  function geom(o) {
    const r = prng(o.seed ^ 0x51ED);
    const j = o.jit || 0;
    return {
      r,
      cx: (0.40 + (r() - 0.5) * 0.10 * j) * IW, cy: (0.47 + (r() - 0.5) * 0.08 * j) * IH,
      sc: 1 + (r() - 0.5) * 0.18 * j,
      fat: (0.065 + r() * 0.02) * IH,
      ph: [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28],
      ws: r() * 0.03 * IH
    };
  }

  /* スペックル（超音波画像特有の粒状のむら）：横に伸びた粒 */
  function speckle(r) {
    const n = new Float32Array(IW * IH), m = new Float32Array(IW * IH), o = new Float32Array(IW * IH);
    for (let i = 0; i < n.length; i++) n[i] = Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) / 1.2533;
    const kx = [1, 2, 3, 2, 1];
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { let s = 0, w = 0; for (let k = -2; k <= 2; k++) { const xx = x + k; if (xx < 0 || xx >= IW) continue; s += n[y * IW + xx] * kx[k + 2]; w += kx[k + 2]; } m[y * IW + x] = s / w; }
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { let s = m[y * IW + x] * 2, w = 2; if (y > 0) { s += m[(y - 1) * IW + x]; w++; } if (y < IH - 1) { s += m[(y + 1) * IW + x]; w++; } o[y * IW + x] = s / w; }
    // 平滑化で弱まった分散を戻す（平均1）
    for (let i = 0; i < o.length; i++) o[i] = Math.max(0, 1 + (o[i] - 1) * 1.6);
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
    const p = P(o.bms), G = geom(o), r = G.r, base = new Float32Array(IW * IH);
    const rx = 0.36 * IW * G.sc, ry = 0.095 * IH * G.sc, cx = G.cx, cy = G.cy;
    const brk = a => 0.55 + 0.45 * (0.5 + 0.25 * Math.sin(a * 3 + G.ph[0]) + 0.25 * Math.sin(a * 5 + G.ph[1]));
    const sCx = 0.80 * IW, sCy = cy - ry - 0.07 * IH, sRx = 0.21 * IW, sRy = 0.07 * IH, ca = Math.cos(-0.35), sa = Math.sin(-0.35);
    const ribY = x => cy + ry + 0.10 * IH + 0.06 * IH * (x / IW);
    const refl = { x: cx + rx * 0.72, y: cy + ry + 0.035 * IH };
    for (let y = 0; y < IH; y++) {
      const trapBot = G.fat + 0.11 * IH + 0.03 * IH * Math.sin(G.ph[2]) - 0.02 * IH;
      for (let x = 0; x < IW; x++) {
        const u = x / IW;
        let v = p.surr;
        // 体表・皮下脂肪
        if (y < G.fat) v = 0.30;
        v += 0.75 * g(y - 1.5 * K, 1 * K) + 0.5 * g(y - 4 * K, 1.2 * K) + 0.5 * g(y - G.fat, 1.3 * K);
        // 僧帽筋（上の帯）と下側の境界
        const tb = trapBot + 0.02 * IH * Math.sin(u * 3 + G.ph[3]);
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
        const dx = (x - cx) / rx, dy = (y - cy) / ry, an = Math.atan2(dy, dx), rr = Math.sqrt(dx * dx + dy * dy) / (1 + 0.07 * Math.sin(2 * an + G.ph[2]) + 0.05 * Math.sin(3 * an + G.ph[3]) - 0.08 * Math.max(0, -Math.sin(an)) * Math.max(0, -Math.cos(an))), d = (rr - 1) * ry * 1.1;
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
    // 胸最長筋の中の灰色の点（脂肪交雑が多いほど増える）
    for (let i = 0; i < p.dots; i++) {
      const a = r() * 6.283, rad = Math.sqrt(r()) * 0.88;
      splat(base, cx + Math.cos(a) * rad * rx, cy + Math.sin(a) * rad * ry, (0.9 + r() * 0.7) * K, (0.7 + r() * 0.4) * K, 0.16 + r() * 0.16);
    }
    // 右下の白い反射（等級1で大きく、2で見え、3で弱く、4以上はない）
    if (p.refl > 0) {
      const n = 3 + Math.round(p.refl * 3);
      for (let i = 0; i < n; i++) splat(base, refl.x + (r() - 0.5) * 22 * K * (0.5 + p.refl), refl.y + (r() - 0.5) * 8 * K, (6 + r() * 6) * K * (0.6 + 0.5 * p.refl), (2.2 + r() * 1.6) * K, 0.55 * p.refl + 0.1 * r() * p.refl);
    }
    return { base, geo: { cx, cy, rx, ry, sCx, sCy, sRx, sRy, refl, fat: G.fat, trap: G.fat + 0.08 * IH } };
  }

  /* ---------- 腸肋筋部の模式図 ---------- */
  function ilioMap(o) {
    const p = P(o.bms), G = geom(Object.assign({}, o, { seed: o.seed ^ 0x2BAD })), r = G.r, base = new Float32Array(IW * IH);
    const fat = G.fat + 0.01 * IH;
    const l1 = x => 0.27 * IH + 0.10 * IH * (x / IW) + 4 * K * Math.sin(x / (30 * K) + G.ph[0]);
    const l2 = x => 0.45 * IH + 0.13 * IH * (x / IW) + 3 * K * Math.sin(x / (26 * K) + G.ph[1]);
    const rib = x => 0.68 * IH + 0.05 * IH * (x / IW) - 0.04 * IH * Math.sin(x / IW * 3.1);
    const iCx = 0.74 * IW, iCy = l2(0.74 * IW) + 0.05 * IH, iRx = 0.26 * IW, iRy = 0.04 * IH;
    const ribA = 0.7 * (1 - 0.45 * (o.bms - 1) / 11);
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const u = x / IW;
      let v = p.iMus;
      if (y < fat) v = 0.30;
      v += 0.75 * g(y - 1.5 * K, 1 * K) + 0.5 * g(y - 4 * K, 1.2 * K) + 0.5 * g(y - fat, 1.3 * K);
      // 筋間脂肪：脂肪交雑が等級4までは線がくっきり、等級5でぼやけて筋肉との差が小さい
      const w = p.iBlur * K;
      v += p.iLine * (g(y - l1(x), w) * 0.8 + 0.35 * g(y - l1(x) - 3 * K, w * 1.6));
      const t2 = 1 - smooth(0.62, 0.8, u);
      v += p.iLine * t2 * (g(y - l2(x), w) * 0.75 + 0.3 * g(y - l2(x) - 3 * K, w * 1.6));
      // 腸肋筋（右寄りのレンズ形）の輪郭
      const dx = (x - iCx) / iRx, dy = (y - iCy) / iRy, d = (Math.sqrt(dx * dx + dy * dy) - 1) * iRy;
      v += p.iLine * 0.35 * Math.max(0, Math.sin(Math.atan2(dy, dx) + 0.6)) * g(d, w);
      // 肋骨と音響陰影
      { const ry = rib(x), e = smooth(0.03, 0.12, u) * (1 - smooth(0.5, 0.66, u)); v += ribA * g(y - ry, (0.8 + p.iBlur * 0.35) * K) * e; v *= 1 - 0.4 * e * smooth(ry + 2 * K, ry + 14 * K, y); }
      v *= Math.exp(-p.att * 0.8 * Math.max(0, (y / IH) - 0.3));
      base[y * IW + x] = v;
    }
    for (let i = 0; i < p.iDots; i++) {
      const x = r() * IW, y = fat + r() * (0.62 * IH - fat);
      splat(base, x, y, (0.9 + r() * 0.8) * K, (0.7 + r() * 0.5) * K, 0.18 + r() * 0.18);
    }
    return { base, geo: { l1, l2, rib, iCx, iCy, iRx, iRy } };
  }

  /* ---------- 描画 ---------- */
  function draw(cv, o) {
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const mp = o.view === 'ilio' ? ilioMap(o) : loinMap(o);
    const n = speckle(prng(o.seed ^ (o.view === 'ilio' ? 0x77 : 0x33)));
    const img = c.createImageData(IW, IH), gain = o.gain || 1, tgc = o.tgc || 0, gam = o.gamma || 1.1;
    for (let y = 0; y < IH; y++) {
      const tg = 1 + tgc * ((y / IH) - 0.5) * 2;
      for (let x = 0; x < IW; x++) {
        const i = y * IW + x;
        let v = mp.base[i] * n[i] * gain * tg;
        v = Math.pow(Math.max(0, Math.min(1.2, v)), gam);
        const b = Math.max(0, Math.min(255, Math.round(v * 235)));
        img.data[i * 4] = b; img.data[i * 4 + 1] = b; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
      }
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
    return mp.geo;
  }
  // 答え合わせ後の部位ガイド
  function guide(c, o, G) {
    const p = P(o.bms);
    c.save(); c.translate(X0, Y0);
    c.lineWidth = 1.5; c.font = `bold ${Math.round(11 * K)}px system-ui,sans-serif`;
    const lab = (t, x, y, col) => { c.fillStyle = 'rgba(0,0,0,.6)'; const w = c.measureText(t).width; c.fillRect(x - 2, y - 11 * K, w + 4, 14 * K); c.fillStyle = col; c.fillText(t, x, y); };
    if (o.view === 'ilio') {
      c.strokeStyle = '#ffd34d'; c.setLineDash([4, 3]);
      c.beginPath(); for (let x = 0; x <= IW * 0.7; x += 4) { const y = G.l1(x) - 7 * K; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      c.setLineDash([]);
      lab(p.iBlur > 3 ? '筋間脂肪（ぼやける）' : '筋間脂肪（くっきり）', 4, G.l1(0) - 10 * K, '#ffd34d');
      lab('肋骨', IW * 0.12, G.rib(IW * 0.12) - 6 * K, '#9fd3ff');
      lab('腸肋筋', G.iCx - G.iRx * 0.6, G.iCy + G.iRy + 14 * K, '#c8f7c5');
    } else {
      c.strokeStyle = '#ffd34d'; c.setLineDash([5, 3]);
      c.beginPath(); c.ellipse(G.cx, G.cy, G.rx, G.ry, 0, 0, 6.283); c.stroke();
      c.setLineDash([]);
      lab('胸最長筋', G.cx - 26 * K, G.cy + 4 * K, '#ffd34d');
      lab('僧帽筋', 4, G.fat + 16 * K, '#c8f7c5');
      lab('背半棘筋', G.sCx - 34 * K, G.sCy - G.sRy - 2 * K, '#c8f7c5');
      c.strokeStyle = p.refl > 0 ? '#ff8a8a' : '#9fd3ff'; c.beginPath(); c.arc(G.refl.x, G.refl.y, 16 * K, 0, 6.283); c.stroke();
      const t = p.refl >= 0.8 ? '白い反射：大' : p.refl > 0.25 ? '白い反射：あり' : p.refl > 0 ? '白い反射：弱い' : '白い反射：なし';
      lab(t, Math.min(IW - 92 * K, G.refl.x - 40 * K), G.refl.y + 32 * K, p.refl > 0 ? '#ff8a8a' : '#9fd3ff');
    }
    c.restore();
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

  /* ---------- 出題の組み立て ---------- */
  function build() {
    const r = Math.random;
    const imgs = [];
    const mk = (b, stage) => {
      const seed = newSeed(), rr = prng(seed ^ 0xA11);
      const gj = stage === 1 ? 0.03 : stage === 2 ? 0.08 : 0.16;
      const rate = 0.25 + rr() * 0.25;
      let mo = Math.round(3 + (b - 1) / rate + (rr() - 0.5) * 2);
      if (b <= 1) mo = 3 + Math.floor(rr() * 3);
      if (b >= 8) mo = Math.max(mo, 15);
      mo = Math.max(3, Math.min(20, mo));
      return { type: 'img', bms: b, seed, stage, ilio: stage >= 2, months: mo,
        gain: 1 + (rr() - 0.5) * 2 * gj, tgc: stage === 3 ? (rr() - 0.5) * 0.36 : 0, jit: stage === 1 ? 0.4 : stage === 2 ? 0.8 : 1.2, est: null };
    };
    // 前半：はっきり違う等級（ロース部のみ）
    const gs = shuffleA([1, 2, 3, 4, 5]).slice(0, 3);
    gs.forEach(gr => imgs.push(mk(pickR(r, REP[gr]), 1)));
    // 中盤：等級4と5（腸肋筋部も見る）
    shuffleA([4, 5]).forEach(gr => imgs.push(mk(pickR(r, REP[gr]), 2)));
    // 後半：ゲインのゆらぎと、となり合うBMS No.
    const b0 = 2 + Math.floor(r() * 7);
    shuffleA([b0, Math.max(1, Math.min(10, b0 + (r() < 0.5 ? -1 : 1))), 1 + Math.floor(r() * 10)]).forEach(b => imgs.push(mk(b, 3)));
    const ks = shuffleA(KQ).slice(0, KPOS.length).map(q => ({ type: 'k', q, order: shuffleA([0, 1, 2, 3]), chosen: null }));
    const steps = imgs.slice(0, N_IMG);
    KPOS.forEach((p, i) => steps.splice(p, 0, ks[i]));
    return { steps, i: 0, phase: 'intro', v: 6, guide: true };
  }
  function shuffleA(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------- 判定 ---------- */
  function pts(est, b) { const d = Math.abs(est - b); return d === 0 ? 100 : d === 1 ? 70 : grade(est) === grade(b) ? 40 : 0; }
  function label(est, b) { const d = Math.abs(est - b); return d === 0 ? 'ぴったり' : d === 1 ? '±1以内' : grade(est) === grade(b) ? '等級は一致' : 'はずれ'; }
  function tips(s) {
    const p = P(s.bms), out = [];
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
  const footer = () => `<details class="echo-foot small"><summary>出典等</summary><p>家畜改良センター 技術マニュアル12「超音波診断装置による牛の肉質診断法」の、画像の評価方法と事例の記述をもとに作成しました（文章は要約）。</p><p>画像はすべて、等級の目安に書かれた特徴を再現した模式図です。実際の診断の見え方は、装置の設定（ゲイン・フォーカス等）や技術者の訓練によって変わります。</p></details>`;
  const NOTE = '特徴を再現した模式図（実際の超音波画像ではありません）';

  function figs(s, done) {
    return `<div class="echo-figs${s.ilio ? ' two' : ''}">${s.ilio ? `<figure class="echo-fig"><canvas data-v="ilio" width="${W}" height="${H}" role="img" aria-label="腸肋筋部の模式図"></canvas><figcaption>腸肋筋部</figcaption></figure>` : ''}<figure class="echo-fig"><canvas data-v="loin" width="${W}" height="${H}" role="img" aria-label="ロース部の模式図"></canvas><figcaption>ロース部</figcaption></figure></div>
    <p class="echo-note">${NOTE}</p>${done ? `<label class="small echo-gd"><input type="checkbox" id="egd" ${st.guide ? 'checked' : ''}> 部位ガイドを表示</label>` : ''}`;
  }
  function paint(s, guide) {
    view().querySelectorAll('canvas[data-v]').forEach(cv => draw(cv, { view: cv.dataset.v, bms: s.bms, seed: s.seed, gain: s.gain, tgc: s.tgc, jit: s.jit, guide }));
  }

  function intro() {
    const pv = (A.games ? A.games().echo : null) || null;
    view().innerHTML = `<h2>🥩 ${TITLE}</h2>
    <div class="card"><p style="margin-top:0">ロース部の超音波画像（の特徴を再現した模式図）を見て、脂肪交雑の<b>BMS No.</b>を推定します。全${N_IMG + KPOS.length}問（画像${N_IMG}問＋知識${KPOS.length}問）。後半ほど、ゲインのちがいや、となり合うBMS No.で難しくなります。</p>
    <p class="small">最後に<b>推定の精度</b>（平均のずれ・±1以内の割合・等級の一致率・高め／低めの偏り）を表示します。</p>
    ${pv && pv.mae != null ? `<p class="small muted">前回の平均のずれ：BMS ${Number(pv.mae).toFixed(1)}（自己ベスト ${pv.best}点）</p>` : ''}
    <button class="btn pri block" id="estart">はじめる</button></div>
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
    ${footer()}`;
    $('estart').onclick = () => { st.phase = 'play'; window.scrollTo(0, 0); render(); };
    $('egal').addEventListener('toggle', () => {
      const b = $('egalb'); if (!$('egal').open || b.dataset.ok) return; b.dataset.ok = '1';
      b.innerHTML = [1, 2, 3, 4, 5].map(gr => `<div class="echo-gal"><div class="small"><b>等級${gr}</b>（${RANGE[gr]}）</div><div class="echo-figs two"><figure class="echo-fig"><canvas data-g="${gr}" data-v="ilio" role="img" aria-label="等級${gr}の腸肋筋部の模式図"></canvas><figcaption>腸肋筋部</figcaption></figure><figure class="echo-fig"><canvas data-g="${gr}" data-v="loin" role="img" aria-label="等級${gr}のロース部の模式図"></canvas><figcaption>ロース部</figcaption></figure></div></div>`).join('') + `<p class="echo-note">${NOTE}</p>`;
      b.querySelectorAll('canvas').forEach(cv => draw(cv, { view: cv.dataset.v, bms: [0, 1, 2, 4, 6, 9][+cv.dataset.g], seed: 1000 + +cv.dataset.g, guide: true }));
    });
  }

  function imgStep(s) {
    const done = s.est !== null;
    const ni = st.steps.slice(0, st.i + 1).filter(x => x.type === 'img').length;
    const v = done ? s.est : st.v;
    const p = done ? pts(s.est, s.bms) : 0, d = done ? s.est - s.bms : 0;
    view().innerHTML = `<div class="progress">${TITLE} ${st.i + 1} / ${st.steps.length}　得点 ${score()}</div>
    <div class="bar"><i style="width:${(st.i + (done ? 1 : 0)) / st.steps.length * 100}%"></i></div>
    <div class="card"><p class="q">画像${ni}：このBMS No.は？</p>
    <p class="small muted" style="margin:0 0 6px">肥育開始から約${s.months}か月の去勢牛${s.ilio ? '。腸肋筋部の画像も参考に' : ''}${s.stage === 3 ? '。装置の感度が少し違う画像です' : ''}</p>
    ${figs(s, done)}
    <div class="echo-val" aria-live="polite"><span>推定 BMS No.</span><b id="ebv">${v}</b><span id="egv">等級${grade(v)}（${RANGE[grade(v)]}）</span></div>
    <div class="echo-step"><button class="btn" id="emi" aria-label="1つ下げる" ${done ? 'disabled' : ''}>−</button><input type="range" id="ebs" min="1" max="12" step="1" value="${v}" aria-label="BMS No." ${done ? 'disabled' : ''}><button class="btn" id="epl" aria-label="1つ上げる" ${done ? 'disabled' : ''}>＋</button></div>
    <div class="echo-scale small" aria-hidden="true">${[1, 2, 3, 4, 5].map(gr => `<span class="${grade(v) === gr ? 'on' : ''}" style="flex:${REP[gr].length + (gr === 5 ? 2 : 0)}">${gr}</span>`).join('')}</div>
    ${done ? `<div class="echo-res" id="eres"><div class="say">${label(s.est, s.bms)}（+${p}点）　正解は <b>BMS No.${s.bms}</b>（等級${grade(s.bms)}）<br><span class="small">あなた：${s.est}（等級${grade(s.est)}）・ずれ ${d > 0 ? '+' : ''}${d}・等級${grade(s.est) === grade(s.bms) ? 'は一致' : 'はちがう'}</span></div>
      <ul class="echo-tips small">${tips(s).map(t => `<li>${A.esc(t)}</li>`).join('')}</ul></div>` : ''}
    </div>
    <button class="btn pri block" id="ego">${done ? (st.i + 1 < st.steps.length ? '次へ' : '結果を見る') : 'これで決定'}</button>
    ${footer()}`;
    paint(s, done && st.guide);
    const r = $('ebs');
    const set = x => { st.v = Math.max(1, Math.min(12, x)); r.value = st.v; $('ebv').textContent = st.v; $('egv').textContent = `等級${grade(st.v)}（${RANGE[grade(st.v)]}）`; view().querySelectorAll('.echo-scale span').forEach((e, i) => e.classList.toggle('on', i + 1 === grade(st.v))); };
    if (!done) { r.oninput = () => set(+r.value); $('emi').onclick = () => set(st.v - 1); $('epl').onclick = () => set(st.v + 1); }
    const gd = $('egd'); if (gd) gd.onchange = () => { st.guide = gd.checked; paint(s, st.guide); };
    $('ego').onclick = () => {
      if (!done) { s.est = st.v; render(); const e = $('eres'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
      else next();
    };
  }

  function kStep(s) {
    const done = s.chosen !== null, q = s.q;
    view().innerHTML = `<div class="progress">${TITLE} ${st.i + 1} / ${st.steps.length}　得点 ${score()}</div>
    <div class="bar"><i style="width:${(st.i + (done ? 1 : 0)) / st.steps.length * 100}%"></i></div>
    <div class="card"><div class="muted small">知識問題</div><p class="q" style="font-size:17px">${A.esc(q.q)}</p>
    ${s.order.map(k => `<button class="btn opt ${done && k === 0 ? 'ok' : ''} ${done && k === s.chosen && k !== 0 ? 'ng' : ''}" data-k="${k}" ${done ? 'disabled' : ''}>${A.esc(q.c[k])}</button>`).join('')}
    ${done ? `<div class="say" style="margin-top:8px">${s.chosen === 0 ? '⭕ 正解（+50点）' : '❌ 正解は「' + A.esc(q.c[0]) + '」'}</div><p class="small">${A.esc(q.ex)}</p>` : ''}</div>
    ${done ? `<button class="btn pri block" id="ego">${st.i + 1 < st.steps.length ? '次へ' : '結果を見る'}</button>` : ''}
    ${footer()}`;
    view().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { if (s.chosen !== null) return; s.chosen = +b.dataset.k; render(); });
    const n = $('ego'); if (n) n.onclick = next;
  }

  function score() { return st.steps.reduce((a, s) => a + (s.type === 'img' ? (s.est !== null ? pts(s.est, s.bms) : 0) : (s.chosen === 0 ? 50 : 0)), 0); }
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
  function finish() {
    const imgs = st.steps.filter(s => s.type === 'img' && s.est !== null), ks = st.steps.filter(s => s.type === 'k');
    const ac = accuracy(imgs), sc = score(), max = N_IMG * 100 + KPOS.length * 50;
    const correct = imgs.filter(s => Math.abs(s.est - s.bms) <= 1).length + ks.filter(s => s.chosen === 0).length;
    const wrongs = imgs.filter(s => Math.abs(s.est - s.bms) > 1).map(s => `BMS No.<b>${s.bms}</b>（等級${grade(s.bms)}）の画像を <b>${s.est}</b>（等級${grade(s.est)}）と推定。${A.esc((grade(s.bms) >= 4 && grade(s.est) >= 4 && tips(s).find(t => t.includes('腸肋筋部'))) || tips(s)[0])}`)
      .concat(ks.filter(s => s.chosen !== 0).map(s => `${A.esc(s.q.q)}<br>正解：<b>${A.esc(s.q.c[0])}</b>`));
    const prev = (A.games ? A.games().echo : null) || {};
    const prevMae = prev.mae;
    const data = st.steps.filter(s => s.type === 'img');
    st = null;
    if (A.end) A.end();
    A.gameResult(TITLE, 'echo', sc, max, correct, wrongs);
    if (A.stat) A.stat({ mae: Math.round(ac.mae * 100) / 100, bestMae: Math.min(prev.bestMae != null ? prev.bestMae : 99, Math.round(ac.mae * 100) / 100) });
    const pc = x => Math.round(x / (ac.n || 1) * 100);
    const bTxt = Math.abs(ac.bias) < 0.5 ? '高め・低めの偏りは小さい' : ac.bias > 0 ? '実際より高めに推定する傾向' : '実際より低めに推定する傾向';
    const sum = `<h3>推定の精度</h3><div class="card echo-sum">
      <div class="echo-kpi"><div><span>平均のずれ</span><b>${ac.mae.toFixed(1)}</b><small>BMS No.</small></div><div><span>±1以内</span><b>${pc(ac.w1)}%</b><small>${ac.w1}/${ac.n}問</small></div><div><span>等級の一致</span><b>${pc(ac.gm)}%</b><small>${ac.gm}/${ac.n}問</small></div><div><span>偏り</span><b>${ac.bias > 0 ? '+' : ''}${ac.bias.toFixed(1)}</b><small>推定−正解</small></div></div>
      <div class="say">${bTxt}です。${ac.gm >= ac.n * 0.75 ? '等級はよく当たっています。' : '等級の目安（右下の白い反射・輪郭・腸肋筋部の筋間脂肪）を見直すと、等級の一致率が上がります。'}</div>
      ${prevMae != null ? `<p class="small muted">前回の平均のずれ：${Number(prevMae).toFixed(1)}</p>` : ''}
      <div class="tw"><table class="small"><tr><th>画像</th><th>正解</th><th>推定</th><th>ずれ</th><th>等級</th></tr>${data.map((s, i) => `<tr><td>${i + 1}</td><td>${s.bms}</td><td>${s.est}</td><td>${s.est - s.bms > 0 ? '+' : ''}${s.est - s.bms}</td><td>${grade(s.est) === grade(s.bms) ? '一致' : '×'}</td></tr>`).join('')}</table></div>
      <p class="small muted">実際の診断でもずれは出ます。マニュアルの双子の事例では、肥育開始17か月の推定BMS 8に対して枝肉格付が7、推定5に対して格付3でした。BMS No.は、ロース芯内の粗脂肪含量とも中程度の相関しかありません。</p></div>`;
    const v = view(), c1 = v.querySelector('.card');
    if (c1) c1.insertAdjacentHTML('afterend', sum); else v.insertAdjacentHTML('beforeend', sum);
    v.insertAdjacentHTML('beforeend', footer());
  }

  function render() {
    if (!st) return;
    if (st.phase === 'intro') return intro();
    const s = st.steps[st.i];
    return s.type === 'k' ? kStep(s) : imgStep(s);
  }

  /* app.js の viewGame から呼ぶ。fresh=true で新しいゲームを始める */
  function viewGame(api) {
    A = Object.assign({ esc: esc0 }, api || {});
    if (api && api.fresh || !st) st = build();
    render();
  }
  return { view: viewGame, draw, grade, _t: { st: () => st, render, accuracy, pts } };
})();
