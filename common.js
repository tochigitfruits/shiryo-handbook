/* 共通ユーティリティ（app / admin / review で共有） */
'use strict';
const SH = {
  esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  /* 正誤をはっきり見せる帯：大きな ○／✕ と「正解」「不正解」。note は正解の中身など */
  verdict(ok, note) {
    return `<div class="vd ${ok ? 'o' : 'x'}" role="status"><i aria-hidden="true">${ok ? '○' : '✕'}</i><div><b>${ok ? '正解' : '不正解'}</b>${note ? `<span>${SH.esc(note)}</span>` : ''}</div></div>`;
  },
  async load(name) {
    const r = await fetch('data/' + name + '.json', { cache: 'no-cache' }).catch(() => fetch('data/' + name + '.json'));
    if (!r.ok) throw new Error(name + ' の読み込みに失敗');
    return r.json();
  },
  today(d = new Date()) {
    const z = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  },
  addDays(ymd, n) {
    const [y, m, d] = ymd.split('-').map(Number);
    return SH.today(new Date(y, m - 1, d + n));
  },
  daysBetween(a, b) {
    const p = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
    return Math.round((p(b) - p(a)) / 86400000);
  },
  yen(n) { return Number(n).toLocaleString('ja-JP') + '円'; },
  man(n) { return (n / 10000).toLocaleString('ja-JP', { maximumFractionDigits: 1 }) + '万円'; },

  /* 集計コード: JSON → (deflate-raw) → base64url。接頭辞 SH1z.（圧縮）/ SH1j.（非圧縮） */
  b64u(bytes) {
    let s = '';
    bytes.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  unb64u(str) {
    const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, c => c.charCodeAt(0));
  },
  async encode(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === 'function') {
      try {
        const buf = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
        return 'SH1z.' + SH.b64u(new Uint8Array(buf));
      } catch (e) { /* 非対応端末は非圧縮で */ }
    }
    return 'SH1j.' + SH.b64u(raw);
  },
  // プレゼントコード：発行用キー（秘密鍵）で署名し、アプリは公開鍵で確かめる
  giftMsg(o) { return new TextEncoder().encode(SH.giftText(o)); },
  // fr：受け取り開始日、pp：プレゼントポイント、oc：記念日。あるときだけ「fr:…」の形で署名の対象に入る（無いプレゼントは前と同じ文になる）
  giftText(o) { return ['shiryo-gift-v2', o.g || '', o.m || '', o.exp || '', o.to || '', o.id || ''].concat(o.c ? [String(o.c)] : [], o.fr ? ['fr:' + o.fr] : [], o.pp ? ['pp:' + o.pp] : [], o.oc ? ['oc:' + o.oc] : []).join('|'); },   // c：受け取りの条件（全員あてのプレゼントに付けられる。例 ld:3）
  async giftVerify(o, jwk) {
    try {
      if (!o.s2 || !crypto.subtle) return false;
      const key = await crypto.subtle.importKey('jwk', Object.assign({ ext: true }, jwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, SH.unb64u(o.s2), SH.giftMsg(o));
    } catch (e) { return false; }
  },
  async giftSign(o, keyText) {
    const m = /^SHKEY1\.([A-Za-z0-9_-]+)$/.exec((keyText || '').trim()); if (!m) throw new Error('発行用キーの形式が違います');
    const key = await crypto.subtle.importKey('pkcs8', SH.unb64u(m[1]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, SH.giftMsg(o)));
    let s = ''; sig.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  sign(o) {
    const s = ['shiryo-gift-v1', o.g || '', o.m || '', o.exp || '', o.to || '', o.id || ''].join('|');
    let h = 2166136261, h2 = 5381;
    for (const ch of s) { const c = ch.charCodeAt(0); h ^= c; h = Math.imul(h, 16777619); h2 = (Math.imul(h2, 33) + c) | 0; }
    return (h >>> 0).toString(36) + (h2 >>> 0).toString(36);
  },
  async decode(code) {
    const m = /^SH1([zj])\.([A-Za-z0-9_-]+)$/.exec(code.trim());
    if (!m) throw new Error('形式が違います');
    let bytes = SH.unb64u(m[2]);
    if (m[1] === 'z') {
      if (typeof DecompressionStream !== 'function') throw new Error('このブラウザは圧縮コードを読めません');
      bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  },
  download(name, text, type = 'text/csv') {
    const bom = type.startsWith('text/csv') ? '﻿' : '';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bom + text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  csv(rows) {
    return rows.map(r => r.map(v => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\r\n');
  },
  YEARS: [['', '回答しない'], ['1', '1年目'], ['2-3', '2〜3年目'], ['4-9', '4〜9年目'], ['10+', '10年以上']]
};

/* 長い画面を、見出しごとに折りたたむ。最初はすべて閉じ、開いた項目は端末に覚えておく（key ごと）。
   「すべて開く」「すべて閉じる」のボタンを先頭に付ける。opt.tag：見出しのタグ（既定 H3）、opt.count(d)：見出しの横に出す件数の文 */
SH.fold = function (root, key, opt) {
  opt = opt || {}; const TAG = opt.tag || 'H3';
  const hs = [...root.children].filter(e => e.tagName === TAG); if (hs.length < 2) return;
  let open; try { open = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { open = []; }
  let testOpen = false; try { testOpen = localStorage.getItem('shiryo.foldopen') === '1'; } catch (e) { /* なし */ }   // 自動テスト用：すべて開いた状態で始める
  const all = () => [...root.children].filter(e => e.tagName === 'DETAILS' && e.classList.contains('fold'));
  const keep = () => { try { localStorage.setItem(key, JSON.stringify(all().filter(d => d.open).map(d => d.dataset.k))); } catch (e) { /* 保存できなくても動く */ } };
  hs.forEach(h => {
    const d = document.createElement('details'); d.className = 'fold'; d.dataset.k = h.textContent.trim(); const sm = document.createElement('summary');
    root.insertBefore(d, h); const items = []; let n = h.nextSibling;
    while (n && !(n.nodeType === 1 && (n.tagName === TAG || (TAG === 'H3' && n.tagName === 'H2') || n.classList.contains('foldend')))) { items.push(n); n = n.nextSibling; }
    sm.appendChild(h); d.appendChild(sm); items.forEach(x => d.appendChild(x));
    const c = opt.count ? opt.count(d) : ''; if (c) { const sp = document.createElement('span'); sp.className = 'small muted'; sp.textContent = c; sm.appendChild(sp); }
    d.open = testOpen || open.includes(d.dataset.k); d.addEventListener('toggle', keep);
  });
  const bar = document.createElement('div'); bar.className = 'row foldbar';
  bar.innerHTML = '<button class="btn" data-fold="1">すべて開く</button><button class="btn" data-fold="0">すべて閉じる</button>';
  root.insertBefore(bar, all()[0]);
  bar.querySelectorAll('[data-fold]').forEach(b => b.onclick = () => { all().forEach(d => { d.open = b.dataset.fold === '1'; }); keep(); });
};
/* 折りたたみの中にある要素を見せたいとき、外側をすべて開く */
SH.unfold = function (el) { for (let p = el && el.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; };
