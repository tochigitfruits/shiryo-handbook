/* 共通ユーティリティ（app / admin / review で共有） */
'use strict';
const SH = {
  esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
  // プレゼントコードの改ざん防止用の署名（サーバーなしなので、気軽な書き換えを防ぐ程度）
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
