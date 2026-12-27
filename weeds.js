/* 雑草図鑑：作物ごとに問題になる雑草の見分け方・対策と、FAMIC 農薬登録情報にある除草剤の登録を引く。
   データは data/weeds.json（tools/build_weeds.py が作る。除草剤の行は登録情報の抽出をそのまま写したもの）。
   除草剤の数値・文言はここに書かない。日付もデータの header から出す。絵は img/a/wd-<id>.png（assets.json の ready=true のものだけ）。
   画面：#learn/weeds（入口）／#learn/weeds/<作物>／#learn/weeds/w/<草種id>／#learn/weeds/h/<登録番号>／#learn/weeds/r/<登録の行番号> */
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

  /* ---------- ナビ（現場で聞かれた順に、プルダウンで選んで簡易一覧 → タップで詳細） ---------- */
  let NV = { mode: 'crop', crop: '', weed: '', wcrop: '', prod: '', pq: '', id: {} };
  try { const o = JSON.parse(sessionStorage.getItem('wd.nv') || 'null'); if (o) NV = Object.assign(NV, o); } catch (e) { /* 使えない環境では覚えない */ }
  const nvSave = () => { try { sessionStorage.setItem('wd.nv', JSON.stringify(NV)); } catch (e) { /* 同上 */ } };
  const MODES = [['crop', '🌽 作物から'], ['weed', '🌿 雑草から'], ['prod', '🧴 農薬名から'], ['id', '🔍 これ何の草？']];
  const famicCrops = () => WD.crops.filter(c => c.famic);

  function warnMini() {
    const h = H();
    return `<div class="wd-warn wd-warnMini" role="note"><p class="wd-warnT">⚠️ 農薬を使う前に、必ず原典で確認</p>
      <p class="small">必ず<b>製品ラベル</b>と<a href="${MAFF}" target="_blank" rel="noopener"><b>農薬登録情報提供システム ↗</b></a>で最新の登録を確認してください。ここに載っていない使い方はしない。総使用回数と、地域の防除指針も確認。<br>
      このデータは <b class="wd-date">${esc(h.dataDate)} 時点</b>（<span class="wd-date">${esc(h.downloadDate)} 取得</span>）。その後の変更・失効は入っていません。</p></div>`;
  }
  // 雑草×作物名で、登録の行を「名前で当たる／区分で当たる」に分ける（catmap の当てはめをそのまま使う）
  function hits(wid, famic) {
    const name = [], cat = [];
    WD.regs.forEach((r, i) => {
      if (r['作物名'] !== famic) return;
      const c = WD.catmap.find(x => x.name === r['適用病害虫雑草名']);
      if (!c || !(c.weedsHit || []).includes(wid)) return;
      (c.kind === 'name' ? name : cat).push(i);
    });
    return { name, cat };
  }
  // 簡易表示の1行。値は登録の行をそのまま出す。タップで詳細（全項目）
  const srow = i => { const r = WD.regs[i]; return `<a class="card tap wd-srow" href="#learn/weeds/r/${i}" data-srow="${i}"><b>${esc(r['農薬の名称'])}</b><span class="small">${esc(r['適用病害虫雑草名'])}｜${esc(r['使用時期'])}</span><span class="small muted">${esc(r['希釈倍数使用量'])}${r['使用方法'] ? '｜' + esc(r['使用方法']) : ''}</span></a>`; };
  function slist(idx, key) {
    const g = new Map();
    idx.forEach(i => { const m = WD.regs[i][key || '使用方法']; if (!g.has(m)) g.set(m, []); g.get(m).push(i); });
    return [...g.entries()].map(([m, is]) => `<h4 class="wd-meth">${key ? '作物名' : '使用方法'}：${esc(m)}<span class="small muted">（${is.length}件）</span></h4>${is.map(srow).join('')}`).join('');
  }
  const tapNote = '<p class="small muted">行をタップすると、その登録の全項目（散布液量・使用回数・総使用回数など）が開きます。</p>';
  function result(cid, wid) {
    const c = cropOf(cid), w = wid ? weedOf(wid) : null;
    if (!c) return '';
    const wl = w ? weedRow(w) : '';
    if (!c.famic) return `${wl}${wcsNote()}`;
    if (!w) {
      const idx = WD.regs.map((r, i) => r['作物名'] === c.famic ? i : -1).filter(i => i >= 0);
      return `<h3>${c.icon} ${esc(c.label)}に登録のある除草剤</h3><p class="small">作物名「${esc(c.famic)}」の登録 ${idx.length}件（${products(idx)}製品）。</p>${tapNote}<div data-res="crop">${slist(idx)}</div>${asof()}`;
    }
    const x = hits(w.id, c.famic);
    return `<h3>${c.icon} ${esc(c.label)} × ${esc(w.name)}</h3>${wl}
      <h4 class="wd-h4">この雑草の名前で登録がある剤<span class="small muted">（${x.name.length}件）</span></h4>
      <div data-res="name">${x.name.length ? slist(x.name) : '<p class="small muted">この作物では、この雑草の名前での登録はありません（この図鑑の登録データの範囲）。</p>'}</div>
      <h4 class="wd-h4">雑草の区分で登録がある剤<span class="small muted">（${x.cat.length}件・区分「${esc(w.kubun)}」）</span></h4>
      <p class="small wd-catWarn">※ 区分（「一年生雑草」など）での登録は、その区分のすべての草種に同じように効くという意味ではありません。この雑草への効き方は、ラベルと指導機関に確認してください。</p>
      <div data-res="cat">${x.cat.length ? slist(x.cat) : '<p class="small muted">この作物では、この雑草の区分に当てはまる登録はありません（この図鑑の登録データの範囲）。</p>'}</div>
      ${x.name.length + x.cat.length ? tapNote : ''}${asof()}`;
  }
  const sel = (id, label, opts, val) => `<label class="wd-nvL" for="${id}">${label}</label><select id="${id}" class="wd-sel">${opts}</select>`;
  const opt = (v, t, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
  function weedOpts(cur, cid) {
    if (cid) {
      const a = WD.weeds.filter(w => w.crops.includes(cid)), b = WD.weeds.filter(w => !w.crops.includes(cid));
      return `<optgroup label="この作物で問題になる雑草">${a.map(w => opt(w.id, w.name, cur)).join('')}</optgroup><optgroup label="ほかの雑草">${b.map(w => opt(w.id, w.name, cur)).join('')}</optgroup>`;
    }
    return WD.kubun.map(k => `<optgroup label="${esc(k)}">${WD.weeds.filter(w => w.kubun === k).map(w => opt(w.id, w.name, cur)).join('')}</optgroup>`).join('');
  }
  function panel() {
    if (NV.mode === 'crop') {
      return sel('nvCrop', '① 何を作っているほ場ですか', opt('', '作物を選ぶ', NV.crop) + WD.crops.map(c => opt(c.id, c.label, NV.crop)).join(''))
        + (NV.crop ? sel('nvWeed', '② 雑草（選ばなくても出ます）', opt('', 'すべて（雑草を選ばない）', NV.weed) + weedOpts(NV.weed, NV.crop)) + '<button type="button" class="btn wd-dunno" id="nvDunno">🔍 何の草かわからない（見た目から探す）</button>' : '')
        + `<div id="nvRes">${NV.crop ? result(NV.crop, NV.weed) : ''}</div>`;
    }
    if (NV.mode === 'weed') {
      const w = weedOf(NV.weed);
      let cid = NV.wcrop;
      if (w && cid !== 'all' && !cropOf(cid)) cid = (w.crops.find(c => cropOf(c).famic) || w.crops[0]);
      return sel('nvWeed', '① 雑草', opt('', '雑草を選ぶ', NV.weed) + weedOpts(NV.weed))
        + (w ? sel('nvWcrop', '② 何を作っているほ場ですか', opt('all', 'すべての作物', cid) + WD.crops.map(c => opt(c.id, c.label + (w.crops.includes(c.id) ? '（問題になる作物）' : ''), cid)).join('')) : '')
        + (w ? '' : '<button type="button" class="btn wd-dunno" id="nvDunno">🔍 何の草かわからない（見た目から探す）</button>')
        + `<div id="nvRes">${w ? (cid === 'all' ? WD.crops.map(c => result(c.id, w.id)).join('') : result(cid, w.id)) : ''}</div>`;
    }
    if (NV.mode === 'prod') {
      const all = Object.values(WD.products).sort((a, b) => a['農薬の名称'].localeCompare(b['農薬の名称'], 'ja'));
      const t = kata(NV.pq), ps = t ? all.filter(p => kata(p['農薬の名称'] + ' ' + p['農薬の種類'] + ' ' + p.ingr.map(g => g['有効成分']).join(' ')).includes(t)) : all;
      const p = prodOf(NV.prod);
      let res = '';
      if (NV.prod === 'all') res = `<h3>すべての農薬（${ps.length}製品）</h3><p class="small muted">タップすると、その剤が使える作物・雑草・時期が出ます。</p><div data-res="prodall">${ps.map(x => { const cs = [...new Set(WD.regs.filter(r => r['登録番号'] === x['登録番号']).map(r => r['作物名']))]; return `<a class="card tap wd-srow" href="#learn/weeds" data-pick="${esc(x['登録番号'])}"><b>${esc(x['農薬の名称'])}</b><span class="small">${esc(x['農薬の種類'])}</span><span class="small muted">${cs.map(esc).join('・')}</span></a>`; }).join('')}</div>${asof()}`;
      if (p) {
        const idx = WD.regs.map((r, i) => r['登録番号'] === p['登録番号'] ? i : -1).filter(i => i >= 0);
        res = `<h3>${esc(p['農薬の名称'])}</h3><div class="card wd-prodMini"><p class="small">${esc(p['農薬の種類'])}｜${esc(ingrText(p))}<br>登録番号 ${esc(p['登録番号'])}・${esc(p['登録を有する者の名称'])}</p>
          <a class="small" href="#learn/weeds/h/${esc(p['登録番号'])}">この剤の詳細（飼料作物での登録をすべて開いて見る）→</a></div>
          <p class="small">飼料作物での登録 ${idx.length}件。使える作物・雑草・時期：</p>${tapNote}<div data-res="prod">${slist(idx, '作物名')}</div>${asof()}`;
      }
      return `<label class="wd-nvL" for="nvPq">名前・種類・成分の一部で絞る（入れなくてもよい）</label><input id="nvPq" type="search" value="${esc(NV.pq)}" placeholder="例：ゲザ、アトラジン" autocomplete="off" enterkeyhint="search">`
        + sel('nvProd', `① 農薬名（${ps.length}製品）`, opt('', '農薬を選ぶ', NV.prod) + opt('all', 'すべて（一覧で見る）', NV.prod) + ps.map(x => opt(x['登録番号'], `${x['農薬の名称']}（${x['農薬の種類']}）`, NV.prod)).join(''))
        + `<div id="nvRes">${res}</div>`;
    }
    return idPanel();
  }

  /* ---------- これ何の草？（見た目から候補をしぼる） ----------
     手がかりは一般的な形態の整理（専門員の確認前）。決め手にはせず、候補を出して各草種の「見分け方」に送る。
     [葉, 姿, 高さ, 目立つ特徴, 花・穂の色] */
  const KEY = {
    ichibi: ['b', 'u', 'mt', ['ke'], 'y'], arechiuri: ['b', 'v', 'mt', ['ke', 'toge'], 'w'], warunasubi: ['b', 'u', 'lm', ['toge', 'chika'], 'wp'],
    obutakusa: ['b', 'u', 't', ['ke'], 'gy'], ezonogishigishi: ['b', 'ur', 'm', ['aka'], 'gr'], kihamasuge: ['n', 'u', 'l', ['san', 'chika'], 'g'],
    chikarashiba: ['n', 'ru', 'm', [], 'pg'], shibamugi: ['n', 'u', 'm', ['chika'], 'g'], tsuyukusa: ['b', 'c', 'l', [], 'p'],
    suzumenokatabira: ['n', 'r', 'l', [], 'g'], mehishiba: ['n', 'cu', 'lm', [], 'gp'], inubie: ['n', 'u', 'mt', [], 'gp'],
    enokorogusa: ['n', 'u', 'lm', [], 'g'], ohishiba: ['n', 'rc', 'lm', [], 'g'], shiroza: ['b', 'u', 'mt', ['kona'], 'g'],
    inubiyu: ['b', 'uc', 'lm', [], 'g'], oinutade: ['b', 'u', 'mt', ['aka'], 'wr'], suberihiyu: ['b', 'c', 'l', ['aka'], 'y'],
    chosenasagao: ['b', 'u', 'm', ['toge'], 'wp'], oonamomi: ['b', 'u', 'mt', ['toge', 'hittsuki', 'ke'], 'g'], inuhozuki: ['b', 'u', 'lm', [], 'w'],
    marubarukou: ['b', 'v', 'mt', [], 'r'], nazuna: ['b', 'ru', 'l', [], 'w'], kikuimo: ['b', 'u', 't', ['ke', 'chika'], 'y'],
    seibanmorokoshi: ['n', 'u', 't', ['chika'], 'rg'], warabi: ['f', 'u', 'm', ['chika'], ''], reedcanary: ['n', 'u', 't', ['chika'], 'gp'],
    seitakaawadachiso: ['b', 'u', 't', ['ke', 'chika'], 'y'], americaoniazami: ['b', 'ur', 'mt', ['toge'], 'p'], himejoon: ['b', 'ur', 'm', ['ke'], 'w'],
    nobie: ['n', 'u', 'mt', [], 'gp'], konagi: ['b', 'r', 'l', [], 'p'], hotarui: ['n', 'ur', 'lm', [], 'g'],
    omodaka: ['b', 'r', 'lm', ['chika'], 'w'], kusanemu: ['b', 'u', 'm', [], 'y'], zassoine: ['n', 'u', 'm', [], 'g']
  };
  const IDQ = [
    ['place', 'どこに生えていますか', [['field', '畑（とうもろこし・ソルガム）'], ['grass', '草地・牧草地'], ['paddy', '田んぼ']]],
    ['form', '葉の形', [['n', '細長い（イネ・スゲのなかま）'], ['b', '幅がある'], ['f', 'シダ']]],
    ['habit', '姿', [['u', 'まっすぐ立つ'], ['c', '地面をはう・広がる'], ['v', 'つるで絡みつく'], ['r', '根元に葉が集まる・株になる']]],
    ['height', '高さ（大きくなったとき）', [['l', 'ひざより下'], ['m', 'ひざ〜胸'], ['t', '胸より高い']]],
    ['feat', '目立つ特徴（いくつでも）', [['toge', 'とげがある'], ['ke', '毛が多い・ざらつく'], ['san', '茎の断面が三角'], ['kona', '若い葉に白い粉'], ['aka', '茎が赤っぽい'], ['chika', '地下茎・いもで増える'], ['hittsuki', '実が服にひっつく']]],
    ['color', '花・穂の色', [['y', '黄'], ['w', '白'], ['p', '紫・青'], ['r', '赤・朱・ピンク'], ['g', '緑・茶（目立たない）']]]
  ];
  function idScore(w) {
    const k = KEY[w.id]; if (!k) return null;
    let asked = 0, ok = 0; const a = NV.id || {};
    if (a.place) { asked++; if (a.place === 'field' ? w.crops.some(c => c === 'corn' || c === 'sorghum') : a.place === 'grass' ? w.crops.includes('grass') : w.crops.includes('wcs')) ok++; }
    if (a.form) { asked++; if (k[0] === a.form) ok++; }
    if (a.habit) { asked++; if (k[1].includes(a.habit)) ok++; }
    if (a.height) { asked++; if (k[2].includes(a.height)) ok++; }
    (a.feat || []).forEach(f => { asked++; if (k[3].includes(f)) ok++; });
    if (a.color) { asked++; if (k[4].includes(a.color)) ok++; }
    return { asked, miss: asked - ok };
  }
  function idPanel() {
    const a = NV.id || {};
    const qs = IDQ.map(([id, label, os]) => `<p class="wd-nvL">${label}</p><div class="wd-chips">${os.map(([v, t]) => `<button type="button" class="wd-chip${(id === 'feat' ? (a.feat || []).includes(v) : a[id] === v) ? ' on' : ''}" data-idq="${id}" data-v="${v}">${t}</button>`).join('')}<button type="button" class="wd-chip wd-chipQ${(id === 'feat' ? !(a.feat || []).length : !a[id]) ? ' on' : ''}" data-idq="${id}" data-v="">わからない</button></div>`).join('');
    const cand = w => `${weedRow(w)}<a class="small wd-use" href="#learn/weeds" data-use="${esc(w.id)}">この草に使える農薬を見る →</a>`;
    const sc = WD.weeds.map(w => ({ w, s: idScore(w) })).filter(x => x.s);
    const asked = sc.length ? sc[0].s.asked : 0;
    const full = sc.filter(x => x.s.miss === 0), near = sc.filter(x => x.s.miss === 1);
    const res = !asked ? '<p class="small muted">わかるところだけ選ぶと、候補が出ます。全部選ばなくてもかまいません。</p>'
      : `<h3>たぶんこれ（${full.length}種）</h3><div data-res="idfull">${full.length ? full.map(x => cand(x.w)).join('') : '<p class="small muted">全部に当てはまる草は、この図鑑の36種にはありません。選んだ項目を1つ外してみてください。</p>'}</div>
        ${near.length ? `<h4 class="wd-h4">1つだけ違うもの（${near.length}種）</h4><div data-res="idnear">${near.map(x => cand(x.w)).join('')}</div>` : ''}`;
    return `<p class="small">見た目からしぼって候補を出します。候補を開いて「見分け方」で確かめてください。</p>${qs}
      ${asked ? '<button type="button" class="btn" id="idClear">選び直す</button>' : ''}<div id="nvRes">${res}</div>
      <p class="small muted">※ この図鑑の36種の中からの候補です。載っていない草もあります。手がかりは一般的な形態の整理で、専門員の確認前です（確認中）。農薬を選ぶ前に、草種は実物で確かめてください。</p>`;
  }

  function top(keep) {
    const h = H(), y = window.scrollY;
    if (!MODES.some(m => m[0] === NV.mode)) NV.mode = 'crop';
    V().innerHTML = `<div class="wd">${back('#learn', '学ぶへ')}
    <h2>🌿 雑草図鑑</h2>
    ${warnMini()}
    <a class="btn block" href="#learn/g/weed" style="margin:8px 0">🌿 雑草あてクイズ（絵・特徴・区分を覚える）</a>
    <div class="wd-modes" role="tablist">${MODES.map(([k, t]) => `<button type="button" class="wd-mode${NV.mode === k ? ' on' : ''}" data-mode="${k}" role="tab" aria-selected="${NV.mode === k}">${t}</button>`).join('')}</div>
    <div class="wd-nav" data-nav="${NV.mode}">${panel()}</div>
    <details class="card wd-about" id="wdall"><summary>雑草の一覧（名前・別名で検索）</summary>
    <input id="wdq" type="search" placeholder="名前・別名で検索（例：イチビ、ねこじゃらし）" autocomplete="off" enterkeyhint="search">
    <div id="wdlist"></div></details>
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
    const re = () => { nvSave(); top(true); };
    const on = (id, fn) => { const e = document.getElementById(id); if (e) e.addEventListener('change', () => { fn(e.value); re(); }); };
    V().querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { NV.mode = b.dataset.mode; re(); });
    on('nvCrop', v => { NV.crop = v; });
    on('nvWeed', v => { NV.weed = v; if (NV.mode === 'weed') NV.wcrop = ''; });
    on('nvWcrop', v => { NV.wcrop = v; });
    on('nvProd', v => { NV.prod = v; });
    const pq = document.getElementById('nvPq');
    if (pq) pq.addEventListener('change', () => { NV.pq = pq.value.trim(); re(); });
    V().querySelectorAll('[data-idq]').forEach(b => b.onclick = () => {
      const a = NV.id = NV.id || {}, k = b.dataset.idq, v = b.dataset.v;
      if (!v) { if (k === 'feat') a.feat = []; else a[k] = ''; }
      else if (k === 'feat') { const f = a.feat = a.feat || []; const n = f.indexOf(v); if (n >= 0) f.splice(n, 1); else f.push(v); }
      else a[k] = a[k] === v ? '' : v;
      re();
    });
    const dn = document.getElementById('nvDunno');
    if (dn) dn.onclick = () => { const from = NV.mode; NV.id = { place: from === 'crop' ? (NV.crop === 'grass' ? 'grass' : NV.crop === 'wcs' ? 'paddy' : 'field') : '' }; NV.idFrom = from; NV.mode = 'id'; nvSave(); top(); window.scrollTo(0, 0); };
    V().querySelectorAll('[data-use]').forEach(b => b.onclick = e => { e.preventDefault(); NV.weed = b.dataset.use; if (NV.idFrom === 'crop' && NV.crop) NV.mode = 'crop'; else { NV.mode = 'weed'; NV.wcrop = ''; } nvSave(); top(); window.scrollTo(0, 0); });
    V().querySelectorAll('[data-pick]').forEach(b => b.onclick = e => { e.preventDefault(); NV.prod = b.dataset.pick; nvSave(); top(); window.scrollTo(0, 0); });
    const ic = document.getElementById('idClear'); if (ic) ic.onclick = () => { NV.id = {}; re(); };
    const q = document.getElementById('wdq');
    const draw = () => {
      const t = kata(q.value.trim());
      const ws = t ? WD.weeds.filter(w => [w.name, ...w.alt].some(n => kata(n).includes(t))) : WD.weeds;
      document.getElementById('wdlist').innerHTML = (t ? `<p class="small muted">${ws.length}種</p>` : '') + (ws.length ? ws.map(weedRow).join('') : '<p class="empty">見つかりません。名前の一部や別名で探してください。</p>');
    };
    q.addEventListener('input', draw);
    draw();
    if (keep) window.scrollTo(0, y);
  }

  // 登録の1行の詳細（ナビの簡易表示から来る）
  function row(n) {
    const i = +n, r = WD.regs[i];
    if (!r || String(i) !== String(n)) { V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑')}<p class="empty">この登録は、この図鑑のデータにありません</p></div>`; return; }
    V().innerHTML = `<div class="wd">${back('#learn/weeds', '雑草図鑑（ナビ）へ戻る')}
    <h2>${esc(r['農薬の名称'])}</h2><p class="small">${esc(r['作物名'])}｜${esc(r['適用病害虫雑草名'])}</p>${warn()}
    ${regCard(i, { open: true })}${asof()}</div>`;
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
    if (sub === 'r') return row(arg);
    if (cropOf(sub)) return crop(sub);
    return top();
  }
  function load() { if (!loading) loading = SH.load('weeds').then(d => { WD = d; }); loading.catch(() => { loading = null; }); return loading; }
  function view(h) {
    if (WD) return render(h);
    V().innerHTML = '<p class="loading">読み込み中…</p>';
    load().then(() => { if (location.hash.startsWith('#learn/weeds')) render((location.hash || '').slice(1).split('/')); })
      .catch(() => { loading = null; V().innerHTML = '<p class="empty">雑草図鑑のデータを読み込めませんでした。通信できる所でもう一度開いてください。</p><a class="btn" href="#learn">学ぶへ</a>'; });
  }

  /* ---------- 雑草あてクイズ（#learn/g/weed）：絵→名前／特徴→名前／登録の区分 ---------- */
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let QZ = null;
  function mkQuiz() {
    const ws = shuf(WD.weeds.filter(w => KEY[w.id])).slice(0, 10);
    const types = shuf(['pic', 'pic', 'pic', 'pic', 'look', 'look', 'look', 'kubun', 'kubun', 'kubun']);
    return { i: 0, ok: 0, wr: [], pick: null, qs: ws.map((w, n) => {
      let t = types[n]; if (t === 'pic' && !hasPic(w)) t = 'look';
      if (t === 'kubun') return { t, w, opts: WD.kubun.slice(), ans: w.kubun };
      const same = shuf(WD.weeds.filter(x => x.id !== w.id && KEY[x.id] && KEY[x.id][0] === KEY[w.id][0]));
      const others = same.concat(shuf(WD.weeds.filter(x => x.id !== w.id && !same.includes(x)))).slice(0, 3);
      return { t, w, opts: shuf([w, ...others].map(x => x.name)), ans: w.name, looks: shuf(w.look).slice(0, 2) };
    }) };
  }
  function quiz(api) {
    if (!WD) { V().innerHTML = '<p class="loading">読み込み中…</p>'; load().then(() => { if (location.hash.startsWith('#learn/g/weed')) quiz(api); }).catch(() => { V().innerHTML = '<p class="empty">雑草のデータを読み込めませんでした。</p><a class="btn" href="#learn">学ぶへ</a>'; }); return; }
    if (api.fresh || !QZ) QZ = mkQuiz();
    const q = QZ.qs[QZ.i], w = q.w, done = QZ.pick !== null;
    const head = q.t === 'pic' ? `<div class="wd-qfig">${pic(w, 'wd-figImg')}</div><p class="q">この草は、どれ？</p>`
      : q.t === 'look' ? `<ul class="wd-ul card">${q.looks.map(l => `<li>${esc(l)}</li>`).join('')}</ul><p class="q">この特徴の草は、どれ？</p>`
      : `<div class="wd-qfig">${pic(w, 'wd-figImg')}</div><p class="q">「${esc(w.name)}」は、除草剤の登録を引くとき、どの区分に当たる？</p>`;
    V().innerHTML = `<div class="wd"><a class="back" href="#learn">← 学ぶへ</a><div class="progress">🌿 雑草あてクイズ　${QZ.i + 1} / ${QZ.qs.length}　得点 ${QZ.ok}</div>${head}
      ${q.opts.map((o, i) => `<button class="btn opt mk ${done && o === q.ans ? 'ok' : ''} ${done && QZ.pick === i && o !== q.ans ? 'ng' : ''}" data-qi="${i}" ${done ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
      ${done ? `${SH.verdict(q.opts[QZ.pick] === q.ans, q.opts[QZ.pick] === q.ans ? '' : `正解は「${q.ans}」`)}<div class="card small"><b>${esc(w.name)}</b>（${esc(w.fam)}・区分：${esc(w.kubun)}）${q.t !== 'pic' && hasPic(w) && q.t !== 'kubun' ? `<div class="wd-qfig">${pic(w, 'wd-figImg')}</div>` : ''}
        <ul class="wd-ul">${w.look.slice(0, 3).map(l => `<li>${esc(l)}</li>`).join('')}</ul><span class="muted">見分け方は一般的な形態の記述（確認中）</span></div>
        <button class="btn pri block" id="qzNext">${QZ.i + 1 < QZ.qs.length ? '次へ' : '結果を見る'}</button>` : ''}</div>`;
    V().querySelectorAll('[data-qi]').forEach(b => b.onclick = () => {
      QZ.pick = +b.dataset.qi;
      if (q.opts[QZ.pick] === q.ans) QZ.ok++; else QZ.wr.push(`<b>${esc(w.name)}</b>（区分：${esc(w.kubun)}）<br>${esc(w.look[0])}<br><a href="#learn/weeds/w/${esc(w.id)}">図鑑で見る →</a>`);
      quiz(Object.assign({}, api, { fresh: false }));
      const vd = V().querySelector('.vd'); if (vd) vd.scrollIntoView({ block: 'center' });   // 絵が大きい問題でも、正誤がすぐ目に入るように
    });
    const nx = document.getElementById('qzNext');
    if (nx) nx.onclick = () => {
      if (QZ.i + 1 < QZ.qs.length) { QZ.i++; QZ.pick = null; window.scrollTo(0, 0); quiz(Object.assign({}, api, { fresh: false })); }
      else { const z = QZ; QZ = null; api.end(); api.gameResult('雑草あてクイズ', 'weed', z.ok, z.qs.length, z.ok, z.wr); }
    };
  }

  /* ---------- 農家からの相談（雑草と除草剤）：草の見た目から、使える剤の名前を入力して答える ---------- */
  const FORM_RE = /(フロアブル|顆粒水和剤|水和剤|乳剤|液剤|細粒剤|粒剤|ドライ|剤)/g;
  const nrm = t => kata(t).replace(/[\s　・･]/g, '');
  function consult(seed, hashFn) {
    if (!WD) return null;
    const cand = [];
    WD.weeds.forEach(w => w.crops.forEach(cid => { const c = cropOf(cid); if (!c.famic) return; const x = hits(w.id, c.famic); if (x.name.length + x.cat.length) cand.push({ w, c, idx: [...x.name, ...x.cat] }); }));
    if (!cand.length) return null;
    const o = cand[Math.floor(hashFn(seed + 'wd') * cand.length)];
    const looks = o.w.look.slice(0, 2).map(l => l.replace(/（[^）]*）/g, ''));
    return { kind: 'weed', wid: o.w.id, cid: o.c.id, idx: o.idx, label: '雑草と除草剤（調べて答えてよい）',
      q: `${o.c.id === 'grass' ? '草地' : o.c.label + 'のほ場'}に、こういう草が増えて困ってるんだ。${looks.join('。')}。何の除草剤が使えるかな？` };
  }
  function consultJudge(it, text) {
    const t = nrm(text), core = t.replace(FORM_RE, '');
    if (core.length < 2) return { ok: false, why: 'short' };
    const rows = it.idx.filter(i => nrm(WD.regs[i]['農薬の名称']).includes(t));
    if (rows.length) return { ok: true, rows };
    const known = Object.values(WD.products).filter(p => nrm(p['農薬の名称']).includes(t)).map(p => p['農薬の名称']);
    return { ok: false, why: known.length ? 'noreg' : 'unknown', known };
  }
  const consultPic = it => { const w = weedOf(it.wid); return hasPic(w) ? `<div class="wd-qfig">${pic(w, 'wd-figImg', true)}</div>` : ''; };
  function consultResult(it, text) {
    const w = weedOf(it.wid), c = cropOf(it.cid), j = text ? consultJudge(it, text) : { ok: false, why: 'none' };
    const prods = [...new Set(it.idx.map(i => WD.regs[i]['農薬の名称']))];
    return `<p class="small" style="margin:8px 0 0">この草は <a href="#learn/weeds/w/${esc(w.id)}"><b>${esc(w.name)}</b></a>（${esc(w.fam)}・区分：${esc(w.kubun)}）。作物名「${esc(c.famic)}」で、この草の名前か区分に当たる登録は ${it.idx.length}件（${prods.length}製品）。</p>
      ${text ? `<p class="small"><b>あなたの答え：</b>${esc(text)}　${j.ok ? '→ 当たる登録があります' : j.why === 'noreg' ? `→ ${esc(j.known.slice(0, 3).join('・'))} は図鑑にありますが、この作物×この草に当たる登録が、この図鑑のデータにはありません` : j.why === 'short' ? '→ 名前が短すぎて判定できません' : '→ その名前の剤は、この図鑑のデータにありません'}</p>` : ''}
      ${j.ok ? `<div data-res="consult">${j.rows.map(srow).join('')}</div>` : `<p class="small">当たる登録のある剤の例：</p><div data-res="consult">${it.idx.slice(0, 3).map(srow).join('')}</div>`}
      <button type="button" class="btn block" id="cwAll">雑草図鑑で、この作物×この草の一覧を見る</button>
      <p class="small wd-catWarn">※ 区分での登録は、その区分のすべての草種に同じように効くという意味ではありません。実際に勧める前に、ラベルと指導機関に確認してください。</p>${warnMini()}${asof()}`;
  }
  // 草の名前そのものを答える相談
  function consultName(seed, hashFn) {
    if (!WD) return null;
    const cand = WD.weeds.filter(w => KEY[w.id]);
    const w = cand[Math.floor(hashFn(seed + 'wn') * cand.length)], c = cropOf(w.crops[Math.floor(hashFn(seed + 'wc') * w.crops.length)]);
    const looks = w.look.slice(0, 2).map(l => l.replace(/（[^）]*）/g, ''));
    return { kind: 'weedname', wid: w.id, cid: c.id, label: '雑草の名前（調べて答えてよい）',
      q: `${c.id === 'wcs' ? '稲WCSの田んぼ' : c.id === 'grass' ? '草地' : c.label + 'のほ場'}に、こういう草が生えてるんだ。${looks.join('。')}。これ、何ていう草かな？` };
  }
  const nameKeys = w => [w.name, ...w.alt].flatMap(n => n.split(/[（）()・、]/)).map(n => nrm(n).replace(/類$/, '')).filter(n => n.length >= 2);
  function nameJudge(it, text) {
    const t = nrm(text).replace(/類$/, '');
    if (t.length < 2) return { ok: false, why: 'short' };
    const hit = w => nameKeys(w).some(k => k === t || (k.length >= 3 && t.includes(k)));
    if (hit(weedOf(it.wid))) return { ok: true };
    const other = WD.weeds.find(w => w.id !== it.wid && hit(w));
    return { ok: false, other: other ? other.id : '' };
  }
  function nameResult(it, text) {
    const w = weedOf(it.wid), j = text ? nameJudge(it, text) : { ok: false };
    const o = j.other ? weedOf(j.other) : null;
    return `<p style="margin:8px 0 0">この草は <a href="#learn/weeds/w/${esc(w.id)}"><b>${esc(w.name)}</b></a>${w.alt.length ? `（別名・仲間：${w.alt.map(esc).join('・')}）` : ''}<br><span class="small">${esc(w.fam)}・${esc(w.life)}・区分：${esc(w.kubun)}</span></p>
      ${text ? `<p class="small"><b>あなたの答え：</b>${esc(text)}${j.ok ? '' : o ? `　→ ${esc(o.name)} は別の草です（<a href="#learn/weeds/w/${esc(o.id)}">図鑑で比べる</a>）` : '　→ この図鑑の36種に、その名前の草はありません'}</p>` : ''}
      <ul class="wd-ul small">${w.look.map(l => `<li>${esc(l)}</li>`).join('')}</ul><p class="small muted">見分け方は一般的な形態の記述（確認中）。図鑑にない草のこともあります。実物で確かめてください。</p>
      <a class="btn block" href="#learn/weeds/w/${esc(w.id)}">雑草図鑑でこの草を見る</a>`;
  }
  function researchId(cid) { NV.mode = 'id'; NV.idFrom = ''; NV.id = { place: cid === 'grass' ? 'grass' : cid === 'wcs' ? 'paddy' : 'field' }; nvSave(); }
  function research(cid, wid) { NV.mode = 'crop'; NV.crop = cid; NV.weed = wid || ''; NV.idFrom = ''; nvSave(); }

  return { init(api) { A = api; }, view, load, get: () => WD, quiz, consult, consultJudge, consultPic, consultResult, research, consultName, nameJudge, nameResult, nameOf: it => weedOf(it.wid).name, researchId };
})();
