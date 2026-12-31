/* 農家からの相談（計算型）：交付金・補給金・マルキンなどを、条件を変えて出題する。
   単価は「交付金 → 経営シミュレーション」と同じ表（SIM_RATES）を使う。答えと誤答はここで計算し、
   tools/check_consult.js で全パターンを検算する。DOM には触れない。 */
window.CONSULT_CALC = (() => {
  // 経営シミュレーションの単価が読めないとき（子ども版など）の控え。app.js の SIM_RATES と同じ値
  const FB = {
    R8: { wcs: 80000, corn: 35000, annual: 35000, perSown: 35000, perHarv: 10000, feedrice: 80000, prefWcs: 1000, prefRice: 3000, prefLocal: 2000 },
    R9: { wcs: 80000, wcsHigh: 90000, corn: 35000, cornHigh: 40000, annual: 35000, annualHigh: 40000, perSown: 10000, perHarv: 10000, perHigh: 11500, feedrice: 80000, feedriceHigh: 90000, prefWcs: 1000, prefRice: 3000, prefLocal: 2000 }
  };
  // 令和8年度の公表値（農林水産省）
  const KOUSHI = { kuroge: ['黒毛和種', 600000, 457000], kassho: ['褐毛和種', 547000, 417000], kousa: ['交雑種', 274000, 216000], nyuyo: ['乳用種', 174000, 119000] };
  const MILK = { hokyu: 9.11, chosei: 2.83 };   // 円/kg
  const rate = (y, k) => { const R = (typeof SIM_RATES !== 'undefined' && SIM_RATES[y]) || FB[y]; return R[k] != null ? R[k] : FB[y][k]; };
  const rng = seed => { let h = 2166136261; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const yen = n => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('ja-JP')}円`;
  const man = n => (n % 10000 === 0 ? `${(n / 10000).toLocaleString('ja-JP')}万円` : yen(n));
  const ha = a => `${a}a${a >= 100 ? `（${(a / 100).toLocaleString('ja-JP')}ha）` : ''}`;
  const CROP = { wcs: 'WCS用稲', corn: '青刈りとうもろこし', annual: 'イタリアンライグラス', perSown: '多年生牧草', feedrice: '飼料用米（多収品種）' };
  const LEAD = ['ちょっと計算してほしいんだけど。', 'お金のことで相談なんだけど。', 'このあいだ説明を聞いたけど、よく分からなくてね。', '前から気になっててね。', '息子に説明しなきゃならなくてね。', '書類を出す前に確かめたくてね。'];

  // 選択肢：正答＋重ならない誤答2つ（候補が足りなければ null を返し、作り直す）
  const key = t => String(t).replace(/（[^）]*）/g, '').trim();   // かっこ書きの理由を除いた中身で、重なりを判定
  const pick2 = (r, ans, cands) => { const u = []; const ks = [key(ans)]; cands.forEach(c => { if (c && !ks.includes(key(c))) { u.push(c); ks.push(key(c)); } }); if (u.length < 2) return null;
    for (let i = u.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [u[i], u[j]] = [u[j], u[i]]; } const o = u.slice(0, 2); o.all = u; return o; };   // all：4択（交付金マスター道場）で使う、重ならない誤答の全部

  const T = {
    /* 戦略作物助成＋県の産地交付金（基幹作） */
    senryaku(r) {
      const crop = ['wcs', 'wcs', 'corn', 'annual', 'perSown'][Math.floor(r() * 5)]; const area = [30, 50, 80, 100, 120, 150, 200, 250][Math.floor(r() * 8)];
      const eff = crop === 'wcs' ? r() < 0.6 : false;
      const nat = rate('R8', crop); const pref = eff ? rate('R8', 'prefWcs') : 0; const f = area / 10; const tot = (nat + pref) * f;
      const cond = crop === 'wcs' ? (eff ? '品種は専用品種のつきすずかにする。' : '品種は家にあったコシヒカリで、ほかに特別な取組はしない。') : crop === 'perSown' ? '今年、新しく播種する。' : '';
      const ans = `${yen(tot)}です`;
      const cands = [`${yen(nat + pref)}です`, `${yen(tot * 10)}です`,
        `${yen((crop === 'wcs' ? rate('R8', 'corn') : rate('R8', 'wcs')) * f + pref * f)}です`,
        crop === 'wcs' ? `${yen((nat + (eff ? 0 : rate('R8', 'prefWcs'))) * f)}です` : `${yen((nat + rate('R8', 'prefWcs')) * f)}です`,
        `${yen(rate('R8', 'perHarv') * f)}です`];
      const wrong = pick2(r, ans, cands); if (!wrong) return null;
      return { card: crop === 'wcs' ? 'c10' : 'c01',
        q: `田んぼ${ha(area)}で、${CROP[crop]}を基幹作で作る（交付対象水田）。${cond}令和8年度の国と県の交付金は、合わせていくらになる？`,
        ans, wrong,
        why: [`戦略作物助成（国）：${CROP[crop]}は10aあたり${man(nat)}`, crop === 'wcs' ? (eff ? `県の産地交付金：専用品種の導入は生産性向上の取組に当たるので、10aあたり${yen(pref)}` : '県の産地交付金：生産性向上の取組（専用品種・排水対策・堆肥施用など）がないので0円') : `県の産地交付金：${CROP[crop]}は令和8年度の県設定にないので0円（市町の上乗せは別に確認）`,
          `${ha(area)}は10aの${f}倍。（${yen(nat)}＋${yen(pref)}）×${f}＝${yen(tot)}`],
        sim: { year: 'R8', lines: [{ crop, area, pos: 'main', eff }] } };
    },
    /* 二毛作の裏作 */
    ura(r) {
      const crop = ['corn', 'annual'][Math.floor(r() * 2)]; const area = [50, 80, 100, 150, 200][Math.floor(r() * 5)]; const f = area / 10; const full = rate('R8', crop) * f;
      const pre = crop === 'corn' ? '麦を刈ったあとに青刈りとうもろこしを' : '稲刈りのあとに、冬作でイタリアンライグラスを';
      const ans = '国は0円です（裏作の助成は産地交付金を確認）';
      const wrong = pick2(r, ans, [`${yen(full)}です（基幹作と同じ10aあたり${man(rate('R8', crop))}）`, `${yen(full / 2)}です（裏作は基幹作の半額の単価）`, `${yen(15000 * f)}です（国の二毛作助成1.5万円/10a）`]);
      return { card: 'c05', q: `${pre}${ha(area)}作る。その田んぼの基幹作は${crop === 'corn' ? '麦' : '主食用米'}。この${CROP[crop]}の交付金はいくら？`, ans, wrong,
        why: ['戦略作物助成は、その年の基幹作（主な作）だけが対象', '二毛作の裏作への助成は、国の一律の単価ではなく、地域の産地交付金で設定されることがある', '栃木県の県設定には、二毛作・耕畜連携の助成はない（令和8年度）'],
        sim: { year: 'R8', lines: [{ crop, area, pos: 'second' }] } };
    },
    /* 多年生牧草：播種年と収穫のみの年 */
    tanen(r) {
      const sown = r() < 0.4; const area = [50, 80, 100, 150, 200, 300][Math.floor(r() * 6)]; const f = area / 10;
      const k = sown ? 'perSown' : 'perHarv'; const tot = rate('R8', k) * f;
      const ans = `${yen(tot)}です`;
      const wrong = pick2(r, ans, [`${yen(rate('R8', sown ? 'perHarv' : 'perSown') * f)}です`, sown ? `${yen(rate('R8', 'perSown') * f / 2)}です` : '0円です（播種しない年は対象外）', `${yen(rate('R8', k))}です`, sown ? null : `${yen(17500 * f)}です`]);
      return { card: 'c02', q: `田んぼ${ha(area)}でオーチャードグラスを作っている（交付対象水田・基幹作）。${sown ? '古くなったので、今年は耕して播き直す。' : '3年前に播いたものを、今年も刈るだけ。'}今年の戦略作物助成はいくら？`, ans, wrong,
        why: [`多年生牧草は、播種した年は10aあたり${man(rate('R8', 'perSown'))}、播種せず収穫だけの年は${man(rate('R8', 'perHarv'))}`, `${sown ? '播き直す年' : '収穫だけの年'}なので${man(rate('R8', k))}×${f}＝${yen(tot)}`],
        sim: { year: 'R8', lines: [{ crop: sown ? 'perSown' : 'perHarv', area, pos: 'main' }] } };
    },
    /* 収量要件：基準単収の半分 */
    shushu(r) {
      const crop = r() < 0.6 ? 'wcs' : 'corn'; const area = [50, 100, 150, 200][Math.floor(r() * 4)]; const f = area / 10;
      const p = [30, 40, 45, 55, 60, 70, 80][Math.floor(r() * 7)]; const full = rate('R8', crop) * f; const ok = p >= 50;
      const ans = ok ? `${yen(full)}です（半分以上なので満額）` : '0円です（半分未満なので交付なし）';
      const wrong = pick2(r, ans, [ok ? '0円です（基準単収を下回ったので交付なし）' : `${yen(full)}です（面積払いなので収量に関係なく満額）`, `${yen(full * p / 100)}です（収量の割合${p}％に応じて減額）`, `${yen(full / 2)}です（基準単収を下回ると半額）`]);
      return { card: 'c04', q: `今年は天候が悪くて、${CROP[crop]}${ha(area)}の収量が基準単収の${p}％しかなかった。基幹作で、記録（${crop === 'wcs' ? 'ロール数と重量' : '収穫量'}）は残してある。戦略作物助成はどうなる？`, ans, wrong,
        why: ['飼料作物とWCS用稲は、基準単収の2分の1に満たないと交付されない（減額ではなく、出るか出ないか）', `今回は${p}％なので${ok ? '半分以上。満額の' + man(rate('R8', crop)) + '×' + f + '＝' + yen(full) : '半分未満。交付なし'}`, '自家利用でも、収量の記録を残しておく'] };
    },
    /* 収益の比較：WCSか青刈りとうもろこしか（経営シミュレーションと同じ計算） */
    hikaku(r) {
      for (let k = 0; k < 20; k++) {
        const area = [50, 80, 100, 150, 200][Math.floor(r() * 5)]; const f = area / 10;
        const rolls = 10 + Math.floor(r() * 6); const rp = 3000 + 500 * Math.floor(r() * 7); const cw = 30000 + 5000 * Math.floor(r() * 6);
        const kg = 4000 + 500 * Math.floor(r() * 5); const kp = 8 + Math.floor(r() * 5); const cc = 40000 + 5000 * Math.floor(r() * 7);
        const eff = r() < 0.7;
        const subW = rate('R8', 'wcs') + (eff ? rate('R8', 'prefWcs') : 0); const subC = rate('R8', 'corn');
        const saleW = rolls * rp, saleC = kg * kp;
        const netW = subW + saleW - cw, netC = subC + saleC - cc; if (netW === netC) continue;
        const say = (a, b) => a === b ? null : `${a > b ? 'WCS' : 'とうもろこし'}のほうが${yen(Math.abs(a - b))}多くなります`;
        const ans = `${say(netW * f, netC * f)}（差引：WCS ${yen(netW * f)}、とうもろこし ${yen(netC * f)}）`;
        // 誤答も正答と同じ形にする（どの計算をまちがえたかは、解説で示す）
        const alt = (a, b, g = f) => { const s = say(a * g, b * g); return s && `${s}（差引：WCS ${yen(a * g)}、とうもろこし ${yen(b * g)}）`; };
        const cands = [alt(saleW - cw, saleC - cc), alt(subW + saleW, subC + saleC), alt(netW, netC, 1),
          eff ? alt(netW - rate('R8', 'prefWcs'), netC) : alt(netW + rate('R8', 'prefWcs'), netC), alt(netC, netW)];
        const wrong = pick2(r, ans, cands); if (!wrong) continue;
        return { card: 'c01', q: `田んぼ${ha(area)}（交付対象水田・基幹作）にWCSか青刈りとうもろこしか迷ってる。WCSは${eff ? '専用品種で、' : '主食用品種で取組は特にせず、'}10aで${rolls}ロール、1ロール${yen(rp)}で畜産農家に売れて、作業委託に10aで${yen(cw)}かかる。とうもろこしは10aで${kg.toLocaleString('ja-JP')}kg、1kg${kp}円で売れて、種・肥料・委託で10aに${yen(cc)}。令和8年度の交付金で考えると、どっちがいくら得？`,
          ans, wrong,
          why: [`WCS（10aあたり）：交付金${yen(subW)}${eff ? '（国8万円＋県1,000円）' : '（国8万円のみ。取組なしで県の上乗せなし）'}＋販売${rolls}×${yen(rp)}＝${yen(saleW)}−経費${yen(cw)}＝${yen(netW)}`,
            `とうもろこし（10aあたり）：交付金${yen(subC)}＋販売${kg.toLocaleString('ja-JP')}×${kp}円＝${yen(saleC)}−経費${yen(cc)}＝${yen(netC)}`,
            `${ha(area)}（×${f}）で、WCS ${yen(netW * f)}、とうもろこし ${yen(netC * f)}。差は${yen(Math.abs(netW - netC) * f)}`,
            '交付金だけ、販売額だけで決めず、交付金＋販売額−経費の「差引」で、面積をかけて比べるのが助言のポイント'],
          sim: { year: 'R8', note: '作付1（WCS）と作付2（とうもろこし）の「差引」を見くらべてください。合計欄は両方を足した値です。',
            lines: [{ crop: 'wcs', area, pos: 'main', eff, qty: rolls, price: rp, cost: { work: cw } }, { crop: 'corn', area, pos: 'main', qty: kg, price: kp, cost: { work: cc } }] } };
      }
      return null;
    },
    /* 畑地化した農地 */
    hatachi(r) {
      const area = [50, 100, 150, 200][Math.floor(r() * 4)]; const f = area / 10; const crop = r() < 0.5 ? 'wcs' : 'corn';
      const ans = '0円です（交付対象水田から外れるため）';
      const wrong = pick2(r, ans, [`${yen(rate('R8', crop) * f)}です（畑地化しても戦略作物助成は続く）`, `${yen(rate('R8', crop) * f / 2)}です（畑地化後は単価が半額になる）`, `${yen(70000 * f)}です（畑地化支援の7万円が毎年出る）`]);
      return { card: 'c08', q: `去年、畑地化促進事業の支援を受けた田んぼ${ha(area)}がある。今年そこで${CROP[crop]}を作ったら、戦略作物助成はいくら？`, ans, wrong,
        why: ['畑地化支援を受けた農地は、交付対象水田から外れ、元には戻せない', '戦略作物助成・産地交付金の対象外になる（定着促進支援は別に5年間など）', '令和9年度からの新しい制度での扱いは、要件が決まってから確認する'] };
    },
    /* 令和9年度（案）のWCS多収単価 */
    r9(r) {
      const area = [50, 100, 150, 200][Math.floor(r() * 4)]; const f = area / 10; const m = [1.2, 1.3, 1.4, 1.5, 1.6, 1.8][Math.floor(r() * 6)]; const hi = m >= 1.5;
      const tot = rate('R9', hi ? 'wcsHigh' : 'wcs') * f;
      const ans = `${yen(tot)}です（予算案の単価で）`;
      const wrong = pick2(r, ans, [`${yen(rate('R9', hi ? 'wcs' : 'wcsHigh') * f)}です（予算案の単価で）`, `${yen(Math.round(rate('R9', 'wcs') * m) * f)}です（収量の倍率をかける）`, `${yen(rate('R9', hi ? 'wcsHigh' : 'wcs'))}です（予算案の単価で）`]);
      return { card: 'c06', q: `来年度（令和9年度）もWCSを${ha(area)}作る予定。多収をねらって、収量は基準単収の${m}倍くらいになりそう。国の予算案だと、国の交付金はいくら？`, ans, wrong,
        why: ['令和9年度のWCS用稲は、標準の収量（基準単収の2/3以上3/2未満）で8万円、1.5倍以上なら9万円の予定（農水省の予算案 2026-12-25公表）', `今回は${m}倍なので${hi ? '9万円' : '8万円'}×${f}＝${yen(tot)}`, '実需者との利用供給協定など、新しい要件の細部は確定を待って確認する'],
        sim: { year: 'R9', lines: [{ crop: 'wcs', area, pos: 'main', eff: false, high: hi }] } };
    },
    /* 飼料用米（多収品種・標準単収） */
    kome(r) {
      const area = [50, 100, 150, 200, 300][Math.floor(r() * 5)]; const f = area / 10; const eff = r() < 0.7; const local = r() < 0.6;
      const per = rate('R8', 'feedrice') + (eff ? rate('R8', 'prefRice') : 0) + (local ? rate('R8', 'prefLocal') : 0); const tot = per * f;
      const ans = `${yen(tot)}です`;
      const wrong = pick2(r, ans, [`${yen(rate('R8', 'feedrice') * f)}です`, `${yen((rate('R8', 'feedrice') + rate('R8', 'prefRice') + rate('R8', 'prefLocal')) * f)}です`, `${yen((65000 + (eff ? rate('R8', 'prefRice') : 0) + (local ? rate('R8', 'prefLocal') : 0)) * f)}です`, `${yen(per)}です`]);
      return { card: 'c10', q: `飼料用米を多収品種で${ha(area)}（交付対象水田・基幹作）。収量は標準単収くらい。${eff ? '堆肥を入れて土づくりもする。' : '特別な取組はしない。'}${local ? '県内の畜産農家に直接供給する。' : '出荷先は県外の飼料会社。'}令和8年度の国と県の交付金は、合わせていくら？`, ans, wrong,
        why: [`国：飼料用米（多収品種）は収量に応じて5.5〜10.5万円。標準単収なら${man(rate('R8', 'feedrice'))}/10a`, `県の産地交付金：生産性向上の取組があれば${yen(rate('R8', 'prefRice'))}${eff ? '（堆肥施用が該当）' : '（今回はなし）'}、県内実需者への地域内流通で${yen(rate('R8', 'prefLocal'))}${local ? '' : '（今回はなし）'}`, `${yen(per)}×${f}＝${yen(tot)}`],
        sim: { year: 'R8', lines: [{ crop: 'feedrice', area, pos: 'main', eff, local }] } };
    },
    /* 牛マルキン */
    marukin(r) {
      const kuro = r() < 0.65; const n = [5, 8, 10, 12, 15, 20, 30][Math.floor(r() * 7)];
      const S = kuro ? 1100000 + 10000 * Math.floor(r() * 31) : 600000 + 10000 * Math.floor(r() * 21);
      const C = S + 10000 * (Math.floor(r() * 13) - 3);
      const d = C - S; const per = d > 0 ? d * 0.9 : 0; const tot = per * n;
      const ans = d > 0 ? `1頭あたり${yen(per)}、${n}頭で${yen(tot)}です（差額の9割）` : '交付はありません（販売価格が生産費以上のため）';
      const wrong = pick2(r, ans, d > 0 ? [`1頭あたり${yen(d)}、${n}頭で${yen(d * n)}です（差額の全額）`, `1頭あたり${yen(d * 0.75)}、${n}頭で${yen(d * 0.75 * n)}です（差額の4分の3）`, `1頭あたり${yen(Math.round(d * 0.5))}、${n}頭で${yen(Math.round(d * 0.5) * n)}です（差額の半分）`] :
        [`1頭あたり${yen(Math.abs(d) * 0.9 || 90000)}、${n}頭で${yen((Math.abs(d) * 0.9 || 90000) * n)}です（差額の9割）`, '交付はありません（牛マルキンは繁殖経営だけが対象）', `1頭あたり${yen(S * 0.1)}、${n}頭で${yen(S * 0.1 * n)}です（販売価格の1割）`]);
      if (!wrong) return null;
      return { card: 'ka02', q: `${kuro ? '黒毛和種' : '交雑種'}の肥育をしていて、牛マルキンに加入（積立）している。この期は${n}頭出荷した。標準的販売価格が1頭${yen(S)}、標準的生産費が1頭${yen(C)}と出た。交付金はいくらになる？`, ans, wrong,
        why: ['牛マルキン：標準的販売価格が標準的生産費を下回ったとき、その差額の9割を交付', `差額は${yen(C)}−${yen(S)}＝${yen(d)}${d > 0 ? `。9割で1頭${yen(per)}、×${n}頭＝${yen(tot)}` : '（下回っていない）'}`, '財源は国3：生産者1（生産者は積立金を納める）。肉専用種の販売価格はブロック別、生産費は都道府県別に算出'] };
    },
    /* 肉用子牛生産者補給金 */
    koushi(r) {
      const bk = ['kuroge', 'kuroge', 'kassho', 'kousa', 'nyuyo'][Math.floor(r() * 5)]; const [lab, G, Tg] = KOUSHI[bk];
      const zone = Math.floor(r() * 3); const step = bk === 'nyuyo' || bk === 'kousa' ? 1000 : 1000;
      const P = zone === 0 ? G + step * (5 + Math.floor(r() * 60)) : zone === 1 ? Tg + step * (3 + Math.floor(r() * Math.floor((G - Tg) / step - 6))) : Tg - step * (3 + Math.floor(r() * 40));
      const pay = P >= G ? 0 : P >= Tg ? G - P : (G - Tg) + Math.round((Tg - P) * 0.9);
      const ans = pay ? `1頭あたり${yen(pay)}です` : '補給金は出ません（保証基準価格以上のため）';
      const cands = pay ? [`1頭あたり${yen(G - P)}です`, `1頭あたり${yen(Math.round((G - P) * 0.9))}です`, `1頭あたり${yen(G - Tg)}です`, `1頭あたり${yen(Math.round((G - P) / 2))}です`, P < Tg ? `1頭あたり${yen(Math.round((Tg - P) * 0.9))}です` : null]
        : [`1頭あたり${yen(P - G)}です（上回った分の全額）`, `1頭あたり${yen(G - Tg)}です（保証と合理化の価格差）`, `1頭あたり${yen(Math.round((P - Tg) * 0.9))}です（合理化目標価格との差の9割）`];
      const wrong = pick2(r, ans, cands); if (!wrong) return null;
      return { card: 'ka01', q: `${lab}の子牛を出している。この四半期の${lab}の平均売買価格が1頭${yen(P)}と発表された。肉用子牛生産者補給金は、1頭あたりいくらになる？（令和8年度の基準価格で）`, ans, wrong,
        why: [`令和8年度の${lab}：保証基準価格${yen(G)}、合理化目標価格${yen(Tg)}`, '保証基準価格を下回った分は10分の10（国）、さらに合理化目標価格を下回った分は10分の9（生産者積立金。国1/2・県1/4・生産者1/4で積立）',
          pay ? (P >= Tg ? `${yen(G)}−${yen(P)}＝${yen(pay)}` : `（${yen(G)}−${yen(Tg)}）＋（${yen(Tg)}−${yen(P)}）×0.9＝${yen(pay)}`) : `平均売買価格${yen(P)}は保証基準価格${yen(G)}以上なので交付なし`, 'このほかのALIC事業（和子牛の産地基盤強化の奨励金など）は含めていません'] };
    },
    /* 配合飼料価格安定制度 */
    haigo(r) {
      const p = [95, 103, 108, 112, 118, 125][Math.floor(r() * 6)];
      const A0 = '補塡はありません（直前1年の平均以下のため）';
      const A1 = '通常補塡だけが発動します（民間の積立金から）';
      const A2 = '通常補塡と異常補塡の両方が発動します（115％超の分）';
      const ans = p <= 100 ? A0 : p <= 115 ? A1 : A2;
      const wrong = pick2(r, ans, [A0, A1, A2, '値上がり分の全額を、国が直接補塡します（緊急の特例）', '異常補塡だけが発動します（国とメーカーの基金から）']);
      return { card: 'ka04', q: `配合飼料が高くて困ってる。この四半期の輸入原料価格は、直前1年の平均の${p}％だって。配合飼料価格安定制度の補塡はどうなる？`, ans, wrong,
        why: ['通常補塡：当該四半期の輸入原料価格が直前1年（4四半期）の平均を上回ったとき。基金は生産者（800円/t）とメーカー（1,600円/t）が積立', '異常補塡：直前1年の平均の115％を超えたとき、その超えた部分。基金は国とメーカーが2分の1ずつ', `今回は${p}％なので、${p <= 100 ? 'どちらも発動しない' : p <= 115 ? '通常補塡だけ' : '両方'}。実際の補塡単価は四半期ごとに公表される`] };
    },
    /* 加工原料乳生産者補給金 */
    milk(r) {
      const t = [20, 30, 50, 80, 100, 120][Math.floor(r() * 6)]; const kg = t * 1000; const tot = kg * MILK.hokyu;
      const ans = `${yen(tot)}です（9.11円/kgで）`;
      const wrong = pick2(r, ans, [`${yen(kg * (MILK.hokyu + MILK.chosei))}です（調整金と合わせ11.94円/kgで）`, `${yen(kg * MILK.chosei)}です（集送乳調整金の2.83円/kgで）`, `${yen(t * MILK.hokyu)}です（トン数×9.11円で）`]);
      return { card: 'ka03', q: `うちの生乳のうち、今年度に加工原料乳として補給金の対象になった分が${t}トンだった。令和8年度の補給金単価で計算すると、いくらになる？`, ans, wrong,
        why: ['令和8年度：加工原料乳生産者補給金9.11円/kg、集送乳調整金2.83円/kg、総交付対象数量325万トン', '集送乳調整金は、集乳を行う指定事業者に交付される（農家個人の補給金とは別）', `${kg.toLocaleString('ja-JP')}kg×9.11円＝${yen(tot)}。実際の受取額は、指定事業者を通じた配分で変わる`] };
    },
    /* 畜産クラスター事業（機械） */
    cluster(r) {
      const M = 600 + 100 * Math.floor(r() * 15); const kind = r() < 0.65 ? 'new' : 'renew';
      const what = ['自走式ハーベスタ', 'ロールベーラとラッピングマシン', 'TMRミキサー', '大型トラクタと作業機'][Math.floor(r() * 4)];
      const ans = kind === 'new' ? `最大${M / 2}万円（2分の1以内）です` : '対象外です（単純な更新は不可）';
      const wrong = pick2(r, ans, kind === 'new' ? [`最大${Math.round(M * 2 / 3)}万円（3分の2以内）です`, `${M}万円の全額（10分の10）です`, '対象外です（機械は畜舎と一緒でないと不可）'] : [`最大${M / 2}万円（2分の1以内）です`, `最大${Math.round(M / 3)}万円（3分の1以内）です`, '全額補助されます（更新の特例）']);
      return { card: 'c07', q: kind === 'new' ? `コントラクターを始めるので、${what}を新しく入れたい。本体は${M}万円（税抜）。畜産クラスター事業を使うと、補助はいくらまで？` : `${what}が古くなったので、同じ型の新品（${M}万円・税抜）に買い替えたい。作業面積も変わらない。畜産クラスター事業は使える？`, ans, wrong,
        why: ['畜産クラスター事業（機械導入）：補助率は2分の1以内', '地域の畜産クラスター計画に位置づけられた中心的な経営体（コントラクター・TMRセンター等も可）が対象で、成果目標の設定と達成が必要', '機械の単純な更新は対象外。公募要領と予算年度で内容が変わる'] };
    },
    /* 優良繁殖雌牛更新加速化事業 */
    koushin(r) {
      const n = 2 + Math.floor(r() * 7); const m = Math.floor(r() * 3); const tot = 100000 * n + 150000 * m;
      const ans = `${man(tot)}です`;
      const wrong = pick2(r, ans, [`${man(100000 * (n + m))}です`, `${man(150000 * (n + m))}です`, `${man(50000 * (n + m))}です`, m ? `${man(100000 * n)}です` : null]);
      return { card: 'ka06', q: `高齢の繁殖雌牛を出して、若い牛に${n + m}頭更新する（畜産クラスター計画に基づく）。${m ? `そのうち${m}頭は、希少な父牛の娘。` : ''}更新の奨励金は全部でいくら？`, ans, wrong,
        why: ['優良繁殖雌牛更新加速化事業（令和7年度補正）：更新実績に応じて1頭10万円', '希少な父牛に由来する繁殖雌牛は1頭15万円', `10万円×${n}頭${m ? `＋15万円×${m}頭` : ''}＝${man(tot)}`] };
    },
    /* 広域預託 */
    yotaku(r) {
      const n = 2 + Math.floor(r() * 9); const tot = 31000 * n;
      const ans = `最大${yen(tot)}です（3.1万円×${n}頭）`;
      const wrong = pick2(r, ans, [`最大${yen(310000 * n)}です（31万円×${n}頭）`, '最大31,000円です（1件あたり上限3.1万円）', `最大${yen(15500 * n)}です（1.55万円×${n}頭）`]);
      return { card: 'ka07', q: `育成牛を${n}頭、県外の育成牧場に預ける（広域預託）。酪農経営支援総合対策事業の支援は、最大いくら？`, ans, wrong,
        why: ['酪農経営支援総合対策事業（令和8年度ALIC事業）：広域預託は1頭あたり上限3.1万円', `3.1万円×${n}頭＝${yen(tot)}（上限額。実際は要件と実績による）`] };
    }
  };
  const TYPES = Object.keys(T);
  function gen(seed) {
    const r = rng(seed);
    for (let k = 0; k < 30; k++) {
      const t = TYPES[Math.floor(r() * TYPES.length)]; const o = T[t](r);
      if (o && o.wrong && o.wrong.length === 2) { o.type = t; o.lead = LEAD[Math.floor(r() * LEAD.length)]; o.id = 'calc:' + seed; return o; }
    }
    return null;
  }
  return { gen, TYPES, T, rng, rate, KOUSHI, MILK };
})();
