/* 雑草図鑑：作物ごとに問題になる雑草の見分け方・対策と、FAMIC 農薬登録情報にある除草剤の登録を引く。
   データは data/weeds.json（tools/build_weeds.py が作る。除草剤の行は登録情報の抽出をそのまま写したもの）。
   除草剤の数値・文言はここに書かない。日付もデータの header から出す。絵は img/a/wd-<id>.png（assets.json の ready=true のものだけ）。
   画面：#learn/weeds（入口）／#learn/weeds/<作物>／#learn/weeds/w/<草種id>／#learn/weeds/h/<登録番号> */
'use strict';
window.WEEDS_UI = (() => {
  const esc = SH.esc;
  const V = () => document.getElementById('view');
  let A = null, WD = null, loading = null;
  const D = () => (A && A.D) || {};
  const CIRC = '①②③④⑤';
  const MAFF = 'https://pesticide.maff.go.jp/';
  // カードに出す列（空の列は出さない）。ラベルは登録情報の列名どおり（「適用病害虫雑草名」だけ雑草の図鑑なので「適用雑草名」と表示）
  const FIELDS = [['農薬の名称', '農薬の名称'], ['農薬の種類', '農薬の種類'], ['@ingr', '有効成分と濃度'], ['登録番号', '登録番号'], ['登録を有する者の略称', '登録を有する者の略称'],
    ['作物名', '作物名'], ['適用病害虫雑草名', '適用雑草名'], ['適用場所', '適用場所'], ['使用目的', '使用目的'], ['使用時期', '使用時期'], ['希釈倍数使用量', '希釈倍数使用量'],
    ['散布液量', '散布液量'], ['本剤の使用回数', '本剤の使用回数'], ['使用方法', '使用方法'], ['くん蒸時間', 'くん蒸時間'], ['くん蒸温度', 'くん蒸温度'], ['適用土壌', '適用土壌'],
    ['適用地帯名', '適用地帯名'], ['適用農薬名', '適用農薬名'], ['@total', '']];

  /* ---------- 小物 ---------- */
  const H = () => WD.header;
  const cropOf = id => WD.crops.find(c => c.id === id);
  const weedOf = id => WD.weeds.find(w => w.id === id);
  const prodOf = no => WD.products[no];
  const srcById = id => (D().sources || []).find(s => s.id === id);
  const cardById = id => ((D().qa || {}).cards || []).find(c => c.id === id);
  const kata = s => String(s || '').normalize('NFKC').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)).toLowerCase();
  function hasPic(w) { const it = D().assets && D().assets.items && D().assets.items['wd-' + w.id]; return !!(it && it.ready); }
  const pic = (w, cls, zoom) => hasPic(w)
    ? `<img class="${cls}" src="img/a/wd-${esc(w.id)}.png" alt="${esc(w.name)}の絵" loading="lazy" decoding="async"${zoom ? ' data-zoom="1"' : ''}>`
    : `<span class="${cls} wd-noimg" aria-hidden="true">🌿</span>`;
  const asof = () => `<p class="small wd-asof">登録内容：${esc(H().dataDate)} 時点（${esc(H().source)}、${esc(H().downloadDate)} 取得）</p>`;
  const back = (href, label) => `<a class="back" href="${href}">← ${esc(label)}</a>`;

  function warn() {
    const h = H();
    return `<div class="wd-warn" role="note"><p class="wd-warnT">⚠️ 農薬を使う前に、必ず原典で確認してください</p><ul>
      <li>農薬は、必ず<b>製品ラベル</b>と<b>「農薬登録情報提供システム」</b>で最新の登録内容を確認してから使ってください。</li>
      <li>この図鑑の除草剤の情報は、FAMIC 農薬登録情報の <b class="wd-date">${esc(h.dataDate)} 時点</b>のデータ（<span class="wd-date">${esc(h.downloadDate)} 取得</span>）です。その後の登録の変更・失効は反映していません。</li>
      <li>ここに載っていない使い方（作物・時期・量・回数・方法）はしないでください。</li>
      <li>同じ有効成分を含む農薬は、合計の使用回数（総使用回数）にも制限があります。</li>
      <li>地域の指導機関の防除指針も確認してください。</li></ul>
      <a class="btn block wd-warnLink" href="${MAFF}" target="_blank" rel="noopener">農薬登録情報提供システム（農林水産省）を開く ↗</a></div>`;
  }
  function srcLine(list) {
    if (list === '一般的な形態の記述') return '<span class="small muted wd-src">（一般的な形態の記述）</span>';
    return '<span class="small muted wd-src">出典：' + list.map(x => {
      const s = srcById(x.id); if (!s) return esc(x.id);
      const t = `${s.org}「${s.title}」${x.p ? ' p.' + x.p : ''}`;
      return s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
    }).join('／') + '</span>';
  }

  /* ---------- 除草剤の1行（登録の1行＝1枚のカード） ---------- */
  function ingrText(p) { return p.ingr.map(g => `${g['有効成分']} ${g['濃度']}`).join('、'); }
  function regCard(i, opt) {
    opt = opt || {};
    const r = WD.regs[i], p = prodOf(r['登録番号']);
    const cat = WD.catmap.find(c => c.name === r['適用病害虫雑草名']) || {};
    const rows = [];
    FIELDS.forEach(([k, label]) => {
      if (k === '@ingr') { rows.push(`<div><dt>${label}</dt><dd data-f="有効成分と濃度">${p.ingr.map(g => `<span class="wd-ingr">${esc(g['有効成分'])} ${esc(g['濃度'])}</span>`).join('')}</dd></div>`); return; }
      if (k === '@total') {
        p.ingr.forEach((g, n) => {
          const key = `有効成分${CIRC[n]}を含む農薬の総使用回数`, v = r[key];
          if (v) rows.push(`<div><dt>有効成分${CIRC[n]}（${esc(g['総使用回数における有効成分'])}）を含む農薬の総使用回数</dt><dd data-f="${key}">${esc(v)}</dd></div>`);
        });
        return;
      }
      const v = r[k];
      if (v === '' || v == null) return;
      rows.push(`<div><dt>${label}</dt><dd data-f="${k}">${esc(v)}</dd></div>`);
    });
    return `<details class="card wd-reg" data-row="${i}"${opt.open ? ' open' : ''}><summary><span class="wd-sum"><b class="wd-sumName">${esc(r['農薬の名称'])}</b>
      <span class="wd-sumSub">${esc(r['適用病害虫雑草名'])}｜${esc(r['使用時期'])}</span>
      <span class="small muted">${esc(r['使用方法'])}・${esc(r['登録を有する者の略称'])}・登録番号 ${esc(r['登録番号'])}</span></span></summary>
      ${cat.note ? `<p class="small wd-catNote">※ ${esc(cat.note)}</p>` : ''}
      <dl class="wd-dl">${rows.join('')}</dl>
      <p class="small wd-asof">登録内容：${esc(H().dataDate)} 時点</p>
      ${opt.noProd ? '' : `<a class="small" href="#learn/weeds/h/${esc(r['登録番号'])}">この剤の飼料作物での登録をすべて見る →</a>`}</details>`;
  }
  // 同じ農薬の種類（＝同じ有効成分の組み合わせ・剤型）をまとめる。会社ちがいの同じ剤（バサグラン液剤など）が並ぶ
  function byType(idx, open) {
    const g = new Map();
    idx.forEach(i => { const t = WD.regs[i]['農薬の種類']; if (!g.has(t)) g.set(t, []); g.get(t).push(i); });
    return [...g.entries()].map(([t, is]) => {
      const nP = new Set(is.map(i => WD.regs[i]['登録番号'])).size;
      return `<details class="wd-grp"${open ? ' open' : ''}><summary><span>${esc(t)}<span class="small muted wd-grpN">　${nP}製品・${is.length}件</span></span></summary>
        <p class="small muted wd-grpIngr">有効成分：${esc(ingrText(prodOf(WD.regs[is[0]]['登録番号'])))}</p>${is.map(i => regCard(i)).join('')}</details>`;
    }).join('');
  }
  function byMethod(idx) {
    const g = new Map();
    idx.forEach(i => { const m = WD.regs[i]['使用方法']; if (!g.has(m)) g.set(m, []); g.get(m).push(i); });
    return [...g.entries()].sort((a, b) => b[1].length - a[1].length)
      .map(([m, is]) => `<h4 class="wd-meth">使用方法：${esc(m)}<span class="small muted">（${is.length}件）</span></h4>${byType(is)}`).join('');
  }
  const products = idx => new Set(idx.map(i => WD.regs[i]['登録番号'])).size;

  /* ---------- 稲WCS・飼料用米 ---------- */
  function wcsNote() {
    const cs = ['z06', 'z07', 'z08'].map(cardById).filter(Boolean);
    const srcIds = [...new Set(cs.flatMap(c => (c.src || []).map(s => s.id)))];
    return `<div class="notice wd-wcsNote"><b>稲WCS・飼料用米の除草剤について</b><br>農薬の登録データの「稲」の行からは、その農薬を稲WCS（稲発酵粗飼料）や飼料用米に使えるかを判断できません。そのため、この図鑑では稲の除草剤の一覧は載せていません。
      稲WCS・飼料用米に使う農薬は、<b>製品ラベル</b>と、下のカードに示した資料（農林水産省が毎年公表する「稲発酵粗飼料用稲に係る農薬使用について」など）に従ってください。
      <p class="small" style="margin:6px 0 0">資料：${srcIds.map(id => { const s = srcById(id); return s ? (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.org)}「${esc(s.title)}」</a>` : esc(s.title)) : ''; }).join('／')}</p></div>
      ${cs.map(c => `<div class="card"><p class="q">${esc(c.q)}</p>${c.review !== 'checked' ? '<span class="badge b-draft">確認中</span>' : ''}<p>${esc(c.answer)}</p>
        ${c.detail && c.detail.length ? `<ul class="dots small">${c.detail.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
        ${c.caution ? `<p class="small">⚠ ${esc(c.caution)}</p>` : ''}
        <p class="small muted">出典：${(c.src || []).map(x => { const s = srcById(x.id); return s ? (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.org)}「${esc(s.title)}」</a>` : esc(s.title)) + (x.p ? ' p.' + esc(x.p) : '') : ''; }).join('／')}</p>
        <a class="small" href="#ask/c/${c.id}">カードを開く →</a></div>`).join('')}`;
  }

  /* ---------- 画面 ---------- */
  const weedRow = w => `<a class="card tap wd-wrow" href="#learn/weeds/w/${esc(w.id)}" data-w="${esc(w.id)}">${pic(w, 'wd-thumb')}<span class="wd-wtext"><b>${esc(w.name)}</b>${w.alt.length ? `<span class="small muted"> 別名・仲間：${w.alt.map(esc).join('・')}</span>` : ''}<br><span class="small muted">${esc(w.fam)}・${esc(w.kubun)}</span></span></a>`;

  function top() {
    const h = H();
    V().innerHTML = `<div class="wd">${back('#learn', '学ぶへ')}
    <h2>🌿 雑草図鑑</h2>
    <p class="small">作物ごとに問題になる雑草の見分け方・対策と、除草剤の登録（商品名・使用量・散布液量・使用時期・使用回数）を引けます。</p>
    ${warn()}
    <h3>作物から探す</h3>
    <div class="grid2 wd-crops">${WD.crops.map(c => `<a class="tile" href="#learn/weeds/${c.id}" data-crop="${c.id}"><b>${c.icon} ${esc(c.label)}</b><span>${c.famic ? `雑草 ${WD.weeds.filter(w => w.crops.includes(c.id)).length}種・登録 ${WD.regs.filter(r => r['作物名'] === c.famic).length}件` : `雑草 ${WD.weeds.filter(w => w.crops.includes(c.id)).length}種・除草剤の表はなし`}</span></a>`).join('')}</div>
    <h3>雑草から探す</h3>
    <input id="wdq" type="search" placeholder="名前・別名で検索（例：イチビ、ねこじゃらし）" autocomplete="off" enterkeyhint="search">
    <div id="wdlist"></div>
    <details class="card wd-about"><summary>区分の読み方（登録の「適用雑草名」と、この図鑑での当てはめ）</summary>
      <p class="small">登録の「適用雑草名」にこの雑草（または属・科）の名前があるものを「名前で登録がある剤」、「一年生雑草」などの区分にこの雑草が入るものを「区分で登録がある剤」として出しています。「〇〇科を除く」とある登録は、その科の雑草には出しません。区分での登録は、その区分のすべての草種に同じように効くという意味ではありません。</p>
      ${WD.catmap.map(c => `<div class="wd-cm"><b>${esc(c.name)}</b><span class="small muted">（${c.n}件）</span><br><span class="small">${c.kind === 'name' ? `名前で登録：${c.weedsHit.map(id => esc(weedOf(id).name)).join('・')}` : c.kind === 'kubun' ? `区分で登録：${c.clauses.map(k => `${k.life.join('・')}の${k.type.map(t => t === 'カヤツリ' ? 'カヤツリグサ科' : t === '広葉' ? '広葉雑草' : 'イネ科雑草').join('・')}${k.exclude ? `（${k.exclude.join('・')}を除く）` : ''}`).join('＋')}` : 'この図鑑の草種には当てはめていません'}${c.note ? `<br>※ ${esc(c.note)}` : ''}</span></div>`).join('')}
      <p class="small muted">シダ植物（ワラビ）は、区分（一年生雑草・多年生雑草など）の登録には当てはめず、名前の登録だけを出しています。</p></details>
    <details class="card wd-about"><summary>この図鑑のデータについて</summary>
      <p class="small">除草剤：${esc(h.source)}（${esc(h.publisher)}）<br>データの時点：<b>${esc(h.dataDate)}</b>（${esc(h.downloadDate)} 取得）<br>ファイル：${Object.entries(h.files).map(([k, v]) => `${esc(k)} ${v.map(esc).join('・')}`).join('／')}<br>
      載せている範囲：${esc(h.filter)}。作物名「とうもろこし」「とうもろこし(子実)」など、ほかの作物名の登録は含みません。<br>
      件数：登録 ${h.counts.regs}件（${Object.entries(h.counts.regsByCrop).map(([k, v]) => `${esc(k)} ${v}件`).join('・')}）、製品 ${h.counts.products}<br>
      雑草の見分け方は一般的な形態の記述です。増え方・対策は、出典のある記述だけを載せています（出典を各項目に表示）。内容は専門員の確認前です（確認中）。</p></details>
    </div>`;
    const q = document.getElementById('wdq');
    const draw = () => {
      const t = kata(q.value.trim());
      const ws = t ? WD.weeds.filter(w => [w.name, ...w.alt].some(n => kata(n).includes(t))) : WD.weeds;
      document.getElementById('wdlist').innerHTML = (t ? `<p class="small muted">${ws.length}種</p>` : '') + (ws.length ? ws.map(weedRow).join('') : '<p class="empty">見つかりません。名前の一部や別名で探してください。</p>');
    };
    q.addEventListener('input', draw);
    draw();
  }

  function crop(id) {
    const c = cropOf(id);
    const ws = WD.weeds.filter(w => w.crops.includes(id));
    if (!c.famic) {
      V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑')}<h2>${c.icon} ${esc(c.label)}の雑草</h2>${warn()}
      <h3>問題になる雑草（${ws.length}種）</h3>${ws.map(weedRow).join('')}
      <h3>除草剤について</h3>${wcsNote()}</div>`;
      return;
    }
    const idx = WD.regs.map((r, i) => r['作物名'] === c.famic ? i : -1).filter(i => i >= 0);
    V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑')}<h2>${c.icon} ${esc(c.label)}の雑草</h2>${warn()}
    <h3>問題になる雑草（${ws.length}種）</h3>${ws.map(weedRow).join('')}
    <h3>この作物に登録のある除草剤</h3>
    <p class="small">作物名「${esc(c.famic)}」の登録 ${idx.length}件（${products(idx)}製品）。使用方法ごとに、同じ種類の剤をまとめています。タップで開くと、登録の全項目が見られます。</p>
    ${byMethod(idx)}${asof()}</div>`;
  }

  // この雑草が、登録の「適用雑草名」のどれに当たるか（名前／区分／「〇〇科を除く」で外れるもの）
  function kubunBox(w) {
    const hit = WD.catmap.filter(c => c.weedsHit && c.weedsHit.includes(w.id));
    const nm = hit.filter(c => c.kind === 'name'), kb = hit.filter(c => c.kind === 'kubun');
    const ft = [w.fam, w.famgrp, w.famNote].filter(Boolean).join(' ');
    const out = WD.catmap.filter(c => c.kind === 'kubun' && !hit.includes(c) && (c.clauses || []).some(k => (k.life || []).some(l => w.life.includes(l)) && (k.exclude || []).some(e => ft.includes(e))));
    const li = c => `<li>${esc(c.name)}<span class="muted">（${c.n}件）</span></li>`;
    return `<div class="wd-kb" data-kb="${esc(w.id)}"><b class="small">登録の「適用雑草名」でいうと</b>
      ${nm.length ? `<p class="small wd-kbh">名前で当たるもの</p><ul class="wd-ul small" data-kb-name>${nm.map(li).join('')}</ul>` : ''}
      ${kb.length ? `<p class="small wd-kbh">区分で当たるもの</p><ul class="wd-ul small" data-kb-cat>${kb.map(li).join('')}</ul>` : nm.length ? '' : '<p class="small muted">この図鑑の登録データには、当てはまる適用雑草名がありません。</p>'}
      ${out.length ? `<p class="small wd-kbh">当たらないもの（科が除かれている）</p><ul class="wd-ul small" data-kb-out>${out.map(li).join('')}</ul>` : ''}
      <p class="small muted">件数は3作物（飼料用とうもろこし・ソルガム・牧草）の登録の合計。${esc(H().dataDate)} 時点。当てはめはこの図鑑での整理です。ラベルで確認してください。</p></div>`;
  }

  function weed(id) {
    const w = weedOf(id);
    if (!w) { V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑')}<p class="empty">雑草が見つかりません</p></div>`; return; }
    const m = WD.match[w.id] || {};
    const items = (list, empty) => list.length ? `<ul class="wd-ul">${list.map(it => `<li>${esc(it.t)} ${srcLine(it.src)}</li>`).join('')}</ul>` : `<p class="small muted">${empty}</p>`;
    const cards = w.cards.map(cardById).filter(Boolean);
    const herb = w.crops.filter(c => cropOf(c).famic).map(cid => {
      const c = cropOf(cid), x = m[cid] || { name: [], cat: [] };
      return `<section class="wd-cropSec" data-crop="${cid}"><h3>${c.icon} ${esc(c.label)}（作物名「${esc(c.famic)}」）</h3>
        <h4 class="wd-h4">この雑草の名前で登録がある剤<span class="small muted">（${x.name.length}件）</span></h4>
        <div class="wd-name">${x.name.length ? byType(x.name, true) : '<p class="small muted">この作物では、この雑草の名前での登録はありません（この図鑑の登録データの範囲）。</p>'}</div>
        <h4 class="wd-h4">雑草の区分で登録がある剤<span class="small muted">（${x.cat.length}件・区分「${esc(w.kubun)}」）</span></h4>
        <p class="small wd-catWarn">※ 区分（「一年生雑草」など）での登録は、その区分のすべての草種に同じように効くという意味ではありません。この雑草への効き方は、ラベルと指導機関に確認してください。</p>
        <div class="wd-cat">${x.cat.length ? byType(x.cat) : '<p class="small muted">この作物では、この雑草の区分に当てはまる登録はありません（この図鑑の登録データの範囲）。</p>'}</div>
        ${asof()}</section>`;
    }).join('');
    V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑')}
    <div class="card wd-head">
      <div class="wd-fig">${hasPic(w) ? pic(w, 'wd-figImg', true) : '<div class="wd-figImg wd-noimg wd-ph">絵は準備中</div>'}</div>
      <h2 class="wd-name1">${esc(w.name)}</h2>
      ${w.alt.length ? `<p class="small">別名・仲間：${w.alt.map(esc).join('・')}</p>` : ''}
      <p class="small"><i>${esc(w.sci)}</i>　${esc(w.fam)}</p>
      <p><span class="badge">${esc(w.life)}${w.lifeNote ? `（${esc(w.lifeNote)}）` : ''}</span> <span class="badge">区分：${esc(w.kubun)}</span> <span class="badge b-draft">確認中</span></p>
      ${w.kubunNote ? `<p class="small muted">※ ${esc(w.kubunNote)}</p>` : ''}${w.famNote ? `<p class="small muted">※ ${esc(w.famNote)}</p>` : ''}
      ${kubunBox(w)}
      <p class="small">問題になる作物：${w.crops.map(c => `<a href="#learn/weeds/${c}">${esc(cropOf(c).label)}</a>`).join('・')}</p>
    </div>
    <h3>見分け方</h3><ul class="wd-ul">${w.look.map(l => `<li>${esc(l)}</li>`).join('')}</ul><p class="small muted">（一般的な形態の記述）</p>
    <h3>増え方・なぜ困るか</h3>${items(w.grow, '出典のある説明は、まだ入れていません。')}
    <h3>薬剤以外の対策</h3>${items(w.ctrl, 'この草種だけの対策で出典のあるものは、まだ入れていません。作物ごとの基本は「聞かれた」の雑草対策のカードを見てください。')}
    ${cards.length ? `<p class="small">関連するカード：${cards.map(c => `<a href="#ask/c/${c.id}">${esc(c.q)}</a>`).join('／')}</p>` : ''}
    <h3>${herb ? '除草剤の登録' : '除草剤について'}</h3>
    ${herb ? `${warn()}<p class="small wd-rule">並べ方：登録の「適用雑草名」にこの雑草（または属・科）の名前があるものを先に、「一年生雑草」などの区分にこの雑草が入るもの（「〇〇科を除く」に当たる科は除く）をその後に出しています。</p>${herb}` : warn() + wcsNote()}
    </div>`;
  }

  function product(no) {
    const p = prodOf(no);
    if (!p) { V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑')}<p class="empty">登録番号 ${esc(no)} の剤は、この図鑑のデータにありません</p></div>`; return; }
    const idx = WD.regs.map((r, i) => r['登録番号'] === no ? i : -1).filter(i => i >= 0);
    const same = Object.values(WD.products).filter(x => x['農薬の種類'] === p['農薬の種類'] && x['登録番号'] !== no);
    const crops = [...new Set(idx.map(i => WD.regs[i]['作物名']))];
    V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑')}
    <h2>${esc(p['農薬の名称'])}</h2>${warn()}
    <div class="card wd-prod"><dl class="wd-dl">
      <div><dt>農薬の種類</dt><dd>${esc(p['農薬の種類'])}</dd></div>
      <div><dt>有効成分と濃度</dt><dd>${p.ingr.map(g => `<span class="wd-ingr">${esc(g['有効成分'])} ${esc(g['濃度'])}</span>`).join('')}</dd></div>
      <div><dt>登録番号</dt><dd>${esc(p['登録番号'])}</dd></div>
      <div><dt>登録を有する者の名称</dt><dd>${esc(p['登録を有する者の名称'])}</dd></div>
      <div><dt>剤型名</dt><dd>${esc(p['剤型名'])}</dd></div>
      <div><dt>登録年月日</dt><dd>${esc(p['登録年月日'])}</dd></div></dl>
      <p class="small wd-asof">登録内容：${esc(H().dataDate)} 時点</p></div>
    <h3>飼料作物での登録（${idx.length}件）</h3>
    <p class="small">この図鑑に載せている作物名（${WD.crops.filter(c => c.famic).map(c => esc(c.famic)).join('・')}）の登録だけです。ほかの作物での登録は、農薬登録情報提供システムで確認してください。</p>
    ${crops.map(cn => `<h4 class="wd-meth">作物名：${esc(cn)}</h4>${idx.filter(i => WD.regs[i]['作物名'] === cn).map(i => regCard(i, { open: true, noProd: true })).join('')}`).join('')}
    ${asof()}
    ${same.length ? `<h3>同じ種類（${esc(p['農薬の種類'])}）のほかの製品</h3><ul class="wd-ul">${same.map(x => `<li><a href="#learn/weeds/h/${esc(x['登録番号'])}">${esc(x['農薬の名称'])}</a><span class="small muted">（${esc(x['登録を有する者の名称'])}・登録番号 ${esc(x['登録番号'])}）</span></li>`).join('')}</ul>` : ''}
    </div>`;
  }

  function render(h) {
    const sub = h[2], arg = h[3] ? decodeURIComponent(h[3]) : '';
    if (!sub) return top();
    if (sub === 'w') return weed(arg);
    if (sub === 'h') return product(arg);
    if (cropOf(sub)) return crop(sub);
    return top();
  }
  function view(h) {
    if (WD) return render(h);
    V().innerHTML = '<p class="loading">読み込み中…</p>';
    if (!loading) loading = SH.load('weeds').then(d => { WD = d; });
    loading.then(() => { if (location.hash.startsWith('#learn/weeds')) render((location.hash || '').slice(1).split('/')); })
      .catch(() => { loading = null; V().innerHTML = '<p class="empty">雑草図鑑のデータを読み込めませんでした。通信できる所でもう一度開いてください。</p><a class="btn" href="#learn">学ぶへ</a>'; });
  }
  return { init(api) { A = api; }, view };
})();
