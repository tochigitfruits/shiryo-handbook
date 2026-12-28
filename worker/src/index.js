/* 飼料作物 現場ハンドブック「農場ゲーム」オンライン交流 API（Cloudflare Workers + D1）
   - すべての書き込み・自分のデータの読み取りは署名つき（ECDSA P-256 / SHA-256）。
     ヘッダー X-Farm-Id（牧場ID）・X-Farm-Time（UNIXミリ秒）・X-Farm-Sig（base64url の署名 r||s）。
     署名する文字列は `${メソッド}\n${パス}\n${時刻}\n${本文}`。時刻のずれは ±5分まで。
   - 牧場IDと公開鍵は初回登録で結び付け、以後は登録済みの公開鍵でしか通らない。
   - サーバーに置くのは、牧場ID・牧場名・Lv・称号・公開鍵・提携関係・移動中の牛データ・プレゼント、
     それに牧場IDごとの利用状況（1日1行の回数・数値だけ。名前・まちがえた問題・メモ・自由記述は受け取らない）。 */

const ORIGINS = ['https://tochigitfruits.github.io'];
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_BODY = 6000;              // 本文の上限（バイト）
const SKEW = 5 * 60 * 1000;         // 時刻のずれの許容
const DAY = 86400000;
const HOLD = 14 * DAY;              // 受け取り期限（送った14日後）
const MAX_PARTNERS = 30;            // 提携は1牧場30軒まで
const MAX_REQ_OUT = 30;             // 申し込み中の上限
const MAX_REQ_IN = 50;              // 届いている申し込みの上限
const MAX_WAIT_OUT = 10;            // 受け取り待ちで送れる牛の上限
const MAX_WAIT_PAIR = 5;            // 同じ相手への受け取り待ちの上限
const ID_RE = /^[A-Z0-9]{3,16}$/;
const TID_RE = /^[A-Za-z0-9]{8,24}$/;
const CID_RE = /^[A-Za-z0-9_-]{1,24}$/;
const KEY_RE = /^[A-Za-z0-9_-]{43}$/;
const BREEDS = ['hol', 'red', 'jer', 'bs', 'wag'];
const TRAITS = ['milk', 'comp', 'frame', 'feet', 'ds', 'udder', 'long'];

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS farms (id TEXT PRIMARY KEY, n TEXT NOT NULL, lv INTEGER NOT NULL DEFAULT 1, ti TEXT NOT NULL DEFAULT '', x TEXT NOT NULL, y TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS links (lo TEXT NOT NULL, hi TEXT NOT NULL, st TEXT NOT NULL, by TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (lo, hi))`,
  `CREATE INDEX IF NOT EXISTS links_hi ON links (hi)`,
  `CREATE TABLE IF NOT EXISTS transfers (id TEXT PRIMARY KEY, fr TEXT NOT NULL, to_id TEXT NOT NULL, m TEXT NOT NULL, cid TEXT NOT NULL, cow TEXT NOT NULL, st TEXT NOT NULL, how TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, exp INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS transfers_to ON transfers (to_id, st)`,
  `CREATE INDEX IF NOT EXISTS transfers_fr ON transfers (fr, st)`,
  `CREATE INDEX IF NOT EXISTS transfers_upd ON transfers (st, updated)`,
  `CREATE TABLE IF NOT EXISTS moves (id TEXT PRIMARY KEY, data TEXT NOT NULL, exp INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS gifts (id TEXT PRIMARY KEY, to_id TEXT NOT NULL, data TEXT NOT NULL, st TEXT NOT NULL, exp INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS gifts_to ON gifts (to_id, st)`,
  `CREATE TABLE IF NOT EXISTS gift_takes (gift_id TEXT NOT NULL, farm_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (gift_id, farm_id))`,
  `CREATE TABLE IF NOT EXISTS usage (id TEXT NOT NULL, d TEXT NOT NULL, ld INTEGER NOT NULL, cd INTEGER NOT NULL, lv INTEGER NOT NULL, lp INTEGER NOT NULL, db INTEGER NOT NULL, qn INTEGER NOT NULL, qc INTEGER NOT NULL, qd INTEGER NOT NULL, ss INTEGER NOT NULL, kl INTEGER NOT NULL, ka INTEGER NOT NULL, cat TEXT NOT NULL, g TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (id, d))`,
  `CREATE INDEX IF NOT EXISTS usage_d ON usage (d)`,
  `CREATE TABLE IF NOT EXISTS usage_dj (id TEXT NOT NULL, d TEXT NOT NULL, dj TEXT NOT NULL, PRIMARY KEY (id, d))`,
  `CREATE TABLE IF NOT EXISTS backups (id TEXT PRIMARY KEY, data TEXT NOT NULL, lv INTEGER NOT NULL, size INTEGER NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS restores (to_id TEXT PRIMARY KEY, fr TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS presents (id TEXT PRIMARY KEY, fr TEXT NOT NULL, to_id TEXT NOT NULL, g TEXT NOT NULL, a TEXT NOT NULL DEFAULT '', own INTEGER NOT NULL DEFAULT 0, pp INTEGER NOT NULL DEFAULT 0, msg INTEGER NOT NULL DEFAULT 0, tier INTEGER NOT NULL, day TEXT NOT NULL, st TEXT NOT NULL, created INTEGER NOT NULL, exp INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS presents_pair ON presents (fr, to_id, day)`,
  `CREATE INDEX IF NOT EXISTS presents_to ON presents (to_id, st)`,
  `CREATE INDEX IF NOT EXISTS presents_fr ON presents (fr, day)`,
  `CREATE TABLE IF NOT EXISTS helps (id TEXT PRIMARY KEY, fr TEXT NOT NULL, to_id TEXT NOT NULL, k TEXT NOT NULL, day TEXT NOT NULL, st TEXT NOT NULL, created INTEGER NOT NULL, exp INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS helps_pair ON helps (fr, to_id, k, day)`,
  `CREATE INDEX IF NOT EXISTS helps_to ON helps (to_id, st)`,
  `CREATE INDEX IF NOT EXISTS helps_fr ON helps (fr, st)`,
  `CREATE TABLE IF NOT EXISTS loans (id TEXT PRIMARY KEY, fr TEXT NOT NULL, to_id TEXT NOT NULL, mid TEXT NOT NULL, st TEXT NOT NULL, days INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, taken INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS loans_to ON loans (to_id, st)`,
  `CREATE INDEX IF NOT EXISTS loans_fr ON loans (fr, st)`,
  `CREATE TABLE IF NOT EXISTS fext (id TEXT PRIMARY KEY, dn TEXT NOT NULL, cp INTEGER NOT NULL, at INTEGER NOT NULL)`
];
let schemaReady = false;    // 同じ実行環境では1回だけ（テーブルが無ければ作る）

class Err extends Error { constructor(status, code, msg, extra) { super(msg); this.status = status; this.code = code; this.extra = extra; } }
const bad = (msg, code = 'bad') => new Err(400, code, msg);

/* ---------- 共通 ---------- */
function corsHeaders(origin) {
  const ok = origin && (ORIGINS.includes(origin) || DEV_ORIGIN.test(origin));
  return ok ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Farm-Id, X-Farm-Time, X-Farm-Sig',
    'Access-Control-Max-Age': '7200',
    'Vary': 'Origin'
  } : { 'Vary': 'Origin' };
}
function json(obj, status, origin) {
  return new Response(JSON.stringify(Object.assign({ now: Date.now() }, obj)), {
    status, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, corsHeaders(origin))
  });
}
const clean = s => String(s).replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
function str(v, max, name) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw bad(`${name}が正しくありません`);
  const s = clean(v);
  if ([...s].length > max) throw bad(`${name}は${max}文字までです`);
  return s;
}
function int(v, lo, hi, dflt) { const n = Number(v); if (!Number.isFinite(n)) return dflt; return Math.max(lo, Math.min(hi, Math.round(n))); }
function num(v, lo, hi, dflt) { const n = Number(v); if (!Number.isFinite(n)) return dflt; return Math.round(Math.max(lo, Math.min(hi, n)) * 100) / 100; }
function farmId(v) { const s = typeof v === 'string' ? v.trim().toUpperCase() : ''; if (!ID_RE.test(s)) throw bad('牧場IDが正しくありません', 'id'); return s; }
const pair = (a, b) => a < b ? [a, b] : [b, a];

function b64uToBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u;
}
async function verifySig(x, y, sig, text) {
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64uToBytes(sig), new TextEncoder().encode(text));
  } catch (e) { return false; }
}

/* 牛のデータは必要な項目だけ通す */
function cleanCow(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw bad('牛のデータがありません');
  const id = typeof c.id === 'string' ? c.id : '';
  if (!CID_RE.test(id)) throw bad('牛のIDが正しくありません');
  const b = BREEDS.includes(c.b) ? c.b : null; if (!b) throw bad('この品種の牛は送れません');
  const t = {}; TRAITS.forEach(k => { t[k] = num(c.t && c.t[k], -9, 9, 0); });
  const a = {};
  if (c.a && typeof c.a === 'object' && !Array.isArray(c.a)) {
    Object.entries(c.a).slice(0, 40).forEach(([k, g]) => { if (CID_RE.test(k)) a[k] = int(g, 1, 5, 1); });
  }
  const ref = v => (typeof v === 'string' && CID_RE.test(v)) ? v : '';
  return {
    id, n: str(c.n, 20, '牛の名前') || '名なし', b, t, a,
    st: int(c.st, 0, 4, 3), p: str(c.p, 30, '賞'), pa: int(c.pa, 0, 30, 0), lk: int(c.lk, 0, 99, 0),
    ag: int(c.ag, 0, 600, 60), f: num(c.f, 0, 1, 0), bc: num(c.bc, 1, 5, 3.25), sr: ref(c.sr), dm: ref(c.dm)
  };
}

/* ---------- 認証 ---------- */
async function auth(req, env, path, body, profile) {
  const id = farmId(req.headers.get('X-Farm-Id'));
  const t = req.headers.get('X-Farm-Time') || ''; const sig = req.headers.get('X-Farm-Sig') || '';
  const tn = Number(t);
  if (!/^\d{10,16}$/.test(t) || Math.abs(Date.now() - tn) > SKEW) throw new Err(401, 'time', '端末の時刻がずれています');
  if (!/^[A-Za-z0-9_-]{40,120}$/.test(sig)) throw new Err(401, 'sig', '署名がありません');
  const msg = `${req.method}\n${path}\n${t}\n${body}`;
  const row = await env.DB.prepare('SELECT id, n, lv, ti, x, y FROM farms WHERE id = ?').bind(id).first();
  if (row) {
    if (!(await verifySig(row.x, row.y, sig, msg))) {
      if (profile && (profile.x !== row.x || profile.y !== row.y)) throw new Err(409, 'taken', 'この牧場IDは別の端末で使われています');
      throw new Err(401, 'sig', '署名が正しくありません');
    }
    return { id, row };
  }
  if (!profile) throw new Err(401, 'unknown', 'この牧場はまだ登録されていません');
  if (!(await verifySig(profile.x, profile.y, sig, msg))) throw new Err(401, 'sig', '署名が正しくありません');
  return { id, row: null };
}
function readProfile(p) {
  if (!p || typeof p !== 'object') return null;
  const x = typeof p.x === 'string' ? p.x : ''; const y = typeof p.y === 'string' ? p.y : '';
  if (!KEY_RE.test(x) || !KEY_RE.test(y)) throw bad('公開鍵が正しくありません');
  return { n: str(p.n, 20, '牧場名') || 'わたしの牧場', lv: int(p.lv, 1, 99, 1), ti: str(p.ti, 20, '称号'), x, y };
}
async function upsertFarm(env, me, p) {
  const now = Date.now();
  if (!me.row) {
    const r = await env.DB.prepare('INSERT INTO farms (id, n, lv, ti, x, y, created, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING')
      .bind(me.id, p.n, p.lv, p.ti, p.x, p.y, now, now).run();
    if (!r.meta.changes) throw new Err(409, 'taken', 'この牧場IDは別の端末で使われています');
    return;
  }
  await env.DB.prepare('UPDATE farms SET n = ?, lv = ?, ti = ?, seen = ? WHERE id = ? AND x = ? AND y = ?').bind(p.n, p.lv, p.ti, now, me.id, me.row.x, me.row.y).run();
}

/* ---------- 同期（自分のデータ一式） ---------- */
async function syncData(env, me) {
  const now = Date.now(); const db = env.DB;
  const [lk, inbox, sent] = await db.batch([
    db.prepare(`SELECT l.st, l.by, l.created, l.updated, f.id AS pid, f.n, f.lv, f.ti
      FROM links l LEFT JOIN farms f ON f.id = CASE WHEN l.lo = ?1 THEN l.hi ELSE l.lo END
      WHERE l.lo = ?1 OR l.hi = ?1 ORDER BY l.created`).bind(me.id),
    db.prepare(`SELECT t.id, t.fr, t.m, t.cow, t.created, t.exp, f.n AS fn FROM transfers t LEFT JOIN farms f ON f.id = t.fr
      WHERE t.to_id = ? AND t.st = 'wait' AND t.exp > ? ORDER BY t.created LIMIT 20`).bind(me.id, now),
    db.prepare(`SELECT t.id, t.to_id, t.m, t.cid, t.st, t.how, t.created, t.exp, t.updated, json_extract(t.cow, '$.n') AS cn, f.n AS tn
      FROM transfers t LEFT JOIN farms f ON f.id = t.to_id
      WHERE t.fr = ? AND t.created > ? ORDER BY t.created DESC LIMIT 30`).bind(me.id, now - 60 * DAY)
  ]);
  // 自分あてのプレゼント＋全員あて（まだ受け取っていない・期限内）のプレゼント
  const gf = await db.prepare(`SELECT g.data FROM gifts g WHERE g.st = 'wait' AND g.exp > ?2 AND (g.to_id = ?1
      OR (g.to_id = '*' AND NOT EXISTS (SELECT 1 FROM gift_takes t WHERE t.gift_id = g.id AND t.farm_id = ?1)))
    ORDER BY g.created LIMIT 30`).bind(me.id, now).all();
  const gifts = gf.results.map(x => { try { return JSON.parse(x.data); } catch (e) { return null; } }).filter(Boolean);
  const partners = [], reqIn = [], reqOut = [];
  lk.results.forEach(r => {
    if (!r.pid) return;
    const o = { id: r.pid, n: r.n, lv: r.lv, ti: r.ti, d: r.created };
    if (r.st === 'ok') { o.d = r.updated; partners.push(o); } else if (r.by === me.id) reqOut.push(o); else reqIn.push(o);
  });
  // 運営が用意した牧場の復元（この端末あて）があれば知らせる。中身は受け取るときに渡す
  const rs = await db.prepare('SELECT r.fr, r.at, b.lv, b.at AS bat, f.n FROM restores r LEFT JOIN backups b ON b.id = r.fr LEFT JOIN farms f ON f.id = r.fr WHERE r.to_id = ?').bind(me.id).first();
  return {
    me: { id: me.id },
    restore: rs ? { id: rs.fr, n: rs.n || '', lv: rs.lv || 0, at: rs.bat || rs.at } : null,
    gifts, partners, reqIn, reqOut,
    inbox: inbox.results.map(r => ({ id: r.id, fr: r.fr, fn: r.fn || '', m: r.m, cow: JSON.parse(r.cow), d: r.created, exp: r.exp })),
    sent: sent.results.map(r => {
      const st = r.st === 'wait' && r.exp <= now ? 'exp' : r.st;
      return { id: r.id, to: r.to_id, tn: r.tn || '', m: r.m, cid: r.cid, cn: r.cn || '', st, how: r.how, d: r.created, exp: r.exp, u: r.updated,
        back: r.m === 'give' && (st === 'no' || st === 'exp') };
    })
  };
}

/* ---------- 提携 ---------- */
async function linkCounts(env, id) {
  const r = await env.DB.prepare(`SELECT
      SUM(CASE WHEN st = 'ok' THEN 1 ELSE 0 END) AS ok,
      SUM(CASE WHEN st = 'req' AND by = ?1 THEN 1 ELSE 0 END) AS rout,
      SUM(CASE WHEN st = 'req' AND by <> ?1 THEN 1 ELSE 0 END) AS rin
    FROM links WHERE lo = ?1 OR hi = ?1`).bind(id).first();
  return { ok: r.ok || 0, rout: r.rout || 0, rin: r.rin || 0 };
}
async function requestOne(env, me, to, mine) {
  if (to === me.id) return 'self';
  const db = env.DB; const now = Date.now(); const [lo, hi] = pair(me.id, to);
  const other = await db.prepare('SELECT id FROM farms WHERE id = ?').bind(to).first();
  if (!other) return 'nf';
  const ex = await db.prepare('SELECT st, by FROM links WHERE lo = ? AND hi = ?').bind(lo, hi).first();
  if (ex && ex.st === 'ok') return 'ok';
  if (ex && ex.by === me.id) return 'req';
  if (ex) {    // 相手からも申し込まれていた → 成立
    if (mine.ok >= MAX_PARTNERS) return 'full';
    const oc = await linkCounts(env, to); if (oc.ok >= MAX_PARTNERS) return 'full2';
    const r = await db.prepare("UPDATE links SET st = 'ok', updated = ? WHERE lo = ? AND hi = ? AND st = 'req' AND by = ?").bind(now, lo, hi, to).run();
    if (r.meta.changes) { mine.ok++; return 'ok'; }
    return 'retry';
  }
  if (mine.ok >= MAX_PARTNERS) return 'full';
  if (mine.rout >= MAX_REQ_OUT) return 'many';
  const oc = await linkCounts(env, to); if (oc.rin >= MAX_REQ_IN) return 'busy';
  const r = await db.prepare("INSERT INTO links (lo, hi, st, by, created, updated) VALUES (?, ?, 'req', ?, ?, ?) ON CONFLICT(lo, hi) DO NOTHING").bind(lo, hi, me.id, now, now).run();
  if (r.meta.changes) { mine.rout++; return 'req'; }
  return 'retry';
}
const LINK_MSG = {
  self: '自分の牧場IDです', nf: 'その牧場IDは見つかりません（相手がアプリの「農場」を一度開くと登録されます）',
  full: '提携牧場は30軒までです', full2: '相手の提携牧場が30軒に達しています', many: '申し込み中が多すぎます（30件まで）',
  busy: '相手に届いている申し込みが多すぎます', retry: 'もう一度お試しください'
};

/* ---------- 処理の振り分け ---------- */
async function handle(req, env, ctx, path) {
  if (!schemaReady) { await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))); schemaReady = true; }
  if (req.method === 'GET' && path === '/v1/health') return { ok: true };
  if (req.method !== 'POST') throw new Err(405, 'method', 'このメソッドは使えません');
  if (path === '/v1/move/put' || path === '/v1/move/get') return moveHandle(req, env, path);
  if (path === '/v1/gift/send' || path === '/v1/gift/list') return giftAdmin(req, env, path);
  if (path === '/v1/usage/list') return usageAdmin(req, env);
  if (path === '/v1/usage/stat') return usageStat(req, env);
  if (path === '/v1/backup/admin') return backupAdmin(req, env);
  if (path === '/v1/backup/put') return backupPut(req, env, path);
  const len = Number(req.headers.get('Content-Length') || 0);
  if (len > MAX_BODY) throw new Err(413, 'size', '送るデータが大きすぎます');
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) throw new Err(413, 'size', '送るデータが大きすぎます');
  let body; try { body = text ? JSON.parse(text) : {}; } catch (e) { throw bad('JSONが正しくありません'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('JSONが正しくありません');
  const db = env.DB; const now = Date.now();

  if (path === '/v1/sync' || path === '/v1/farm') {
    const p = readProfile(body.p);
    if (path === '/v1/farm' && !p) throw bad('牧場の情報がありません');
    const me = await auth(req, env, path, text, p);
    if (p) await upsertFarm(env, me, p); else if (!me.row) throw new Err(401, 'unknown', 'この牧場はまだ登録されていません');
    if (Math.random() < 0.02) ctx.waitUntil(cleanup(env).catch(() => {}));
    if (path === '/v1/farm') return { ok: true };
    let us;     // 利用状況：正しくなければ記録しないだけで、同期は続ける
    if (body.u !== undefined) { const u = readUsage(body.u, now); us = u ? 'ok' : 'bad'; if (u) await saveUsage(env, me.id, u, now); }
    if (body.x !== undefined) { const x = readExt(body.x); if (x) await saveExt(env, me.id, x, now); }
    const sd = await syncData(env, me);
    if (body.x !== undefined) sd.kr = await kouryuData(env, me, sd.partners);    // 交流（贈り物・手伝い・機械の貸し借り）：大人用のアプリだけが x を付けて送る
    return Object.assign({ ok: true }, us ? { us } : {}, sd);
  }

  const me = await auth(req, env, path, text, null);
  if (path.startsWith('/v1/pr/') || path.startsWith('/v1/help/') || path.startsWith('/v1/lend/')) return kouryuHandle(env, me, path, body, now);
  switch (path) {
    case '/v1/link/request': {
      const ids = Array.isArray(body.ids) ? body.ids.slice(0, 8) : [body.to];
      const mine = await linkCounts(env, me.id); const res = {};
      for (const v of ids) { let to; try { to = farmId(v); } catch (e) { continue; } res[to] = await requestOne(env, me, to, mine); }
      if (!Array.isArray(body.ids)) {
        const r = Object.values(res)[0];
        if (!r) throw bad('牧場IDが正しくありません', 'id');
        if (r !== 'ok' && r !== 'req') throw new Err(r === 'nf' ? 404 : 409, r, LINK_MSG[r]);
        return { ok: true, st: r };
      }
      return { ok: true, res };
    }
    case '/v1/backup/claim': {     // 復元の受け取り：元の牧場IDをこの端末の鍵に付け替え、控えを渡す（1回だけ）
      const r = await db.prepare('SELECT fr FROM restores WHERE to_id = ?').bind(me.id).first();
      if (!r) throw new Err(404, 'none', '復元の用意がありません');
      const b = await db.prepare('SELECT data FROM backups WHERE id = ?').bind(r.fr).first();
      if (!b) throw new Err(404, 'none', '牧場の控えが見つかりません');
      const row = me.row;
      await db.batch([
        db.prepare("INSERT INTO farms (id, n, lv, ti, x, y, created, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7) ON CONFLICT(id) DO UPDATE SET x = ?5, y = ?6, seen = ?7").bind(r.fr, row.n, row.lv, row.ti, row.x, row.y, now),
        db.prepare('DELETE FROM links WHERE lo = ?1 OR hi = ?1').bind(me.id),
        db.prepare('DELETE FROM farms WHERE id = ?').bind(me.id),
        db.prepare('DELETE FROM restores WHERE to_id = ?').bind(me.id)
      ]);
      return { ok: true, id: r.fr, data: b.data };
    }
    case '/v1/gift/take': {
      const id = String(body.id || '');
      const r = await db.prepare("UPDATE gifts SET st = 'done', updated = ? WHERE id = ? AND to_id = ? AND st = 'wait' AND exp > ?").bind(now, id, me.id, now).run();
      if (r.meta.changes) return { ok: true };
      // 全員あて：牧場ごとに1回だけ（条件付きの追加。2回目は主キーが重なって追加されない）
      const r2 = await db.prepare(`INSERT INTO gift_takes (gift_id, farm_id, at) SELECT ?1, ?2, ?3
        WHERE EXISTS (SELECT 1 FROM gifts WHERE id = ?1 AND to_id = '*' AND st = 'wait' AND exp > ?3) ON CONFLICT(gift_id, farm_id) DO NOTHING`).bind(id, me.id, now).run();
      if (!r2.meta.changes) throw new Err(409, 'gone', 'このプレゼントは受け取り済みか、期限が切れています');
      return { ok: true };
    }
    case '/v1/link/accept': {
      const other = farmId(body.id); const [lo, hi] = pair(me.id, other);
      const mine = await linkCounts(env, me.id); if (mine.ok >= MAX_PARTNERS) throw new Err(409, 'full', LINK_MSG.full);
      const oc = await linkCounts(env, other); if (oc.ok >= MAX_PARTNERS) throw new Err(409, 'full2', LINK_MSG.full2);
      const r = await db.prepare("UPDATE links SET st = 'ok', updated = ? WHERE lo = ? AND hi = ? AND st = 'req' AND by = ?").bind(now, lo, hi, other).run();
      if (!r.meta.changes) throw new Err(404, 'nf', 'この申し込みは見つかりません（取り消されたか、承認済みです）');
      return { ok: true };
    }
    case '/v1/link/decline': {
      const other = farmId(body.id); const [lo, hi] = pair(me.id, other);
      await db.prepare("DELETE FROM links WHERE lo = ? AND hi = ? AND st = 'req' AND by = ?").bind(lo, hi, other).run();
      return { ok: true };
    }
    case '/v1/link/remove': {     // 提携の解除、または自分の申し込みの取り消し
      const other = farmId(body.id); const [lo, hi] = pair(me.id, other);
      await db.prepare("DELETE FROM links WHERE lo = ? AND hi = ? AND (st = 'ok' OR by = ?)").bind(lo, hi, me.id).run();
      return { ok: true };
    }
    case '/v1/cow/send': {
      const tid = typeof body.id === 'string' && TID_RE.test(body.id) ? body.id : null; if (!tid) throw bad('送付IDが正しくありません');
      const to = farmId(body.to); if (to === me.id) throw bad('自分の牧場には送れません');
      const m = body.m === 'give' ? 'give' : body.m === 'lend' ? 'lend' : null; if (!m) throw bad('送り方が正しくありません');
      const cow = cleanCow(body.cow);
      const [lo, hi] = pair(me.id, to);
      const [lk, cnt, dup] = await db.batch([
        db.prepare("SELECT st FROM links WHERE lo = ? AND hi = ? AND st = 'ok'").bind(lo, hi),
        db.prepare("SELECT COUNT(*) AS n, SUM(CASE WHEN to_id = ? THEN 1 ELSE 0 END) AS np FROM transfers WHERE fr = ? AND st = 'wait' AND exp > ?").bind(to, me.id, now),
        db.prepare('SELECT id, to_id, st FROM transfers WHERE id = ? OR (fr = ? AND cid = ? AND st = \'wait\' AND exp > ?)').bind(tid, me.id, cow.id, now)
      ]);
      const d = dup.results.find(r => r.id === tid);
      if (d) { if (d.to_id === to) return { ok: true, id: tid, again: true }; throw bad('送付IDが重複しています'); }
      if (!lk.results.length) throw new Err(403, 'nolink', '提携している牧場にだけ送れます');
      if (dup.results.length) throw new Err(409, 'dup', 'この牛はすでに送っています');
      const c = cnt.results[0] || {};
      if ((c.n || 0) >= MAX_WAIT_OUT) throw new Err(409, 'many', '受け取り待ちの牛が多すぎます（10頭まで）');
      if ((c.np || 0) >= MAX_WAIT_PAIR) throw new Err(409, 'many', 'この牧場への受け取り待ちが多すぎます（5頭まで）');
      await db.prepare("INSERT INTO transfers (id, fr, to_id, m, cid, cow, st, how, created, exp, updated) VALUES (?, ?, ?, ?, ?, ?, 'wait', '', ?, ?, ?)")
        .bind(tid, me.id, to, m, cow.id, JSON.stringify(cow), now, now + HOLD, now).run();
      return { ok: true, id: tid, exp: now + HOLD };
    }
    case '/v1/cow/take': {      // 受け取り：1回だけ成立（条件付きUPDATE）
      const tid = typeof body.id === 'string' && TID_RE.test(body.id) ? body.id : null; if (!tid) throw bad('送付IDが正しくありません');
      const how = ['herd', 'guest', 'sire'].includes(body.how) ? body.how : null; if (!how) throw bad('受け取り方が正しくありません');
      const r = await db.prepare(`UPDATE transfers SET st = 'taken', how = ?1, updated = ?2
        WHERE id = ?3 AND to_id = ?4 AND st = 'wait' AND exp > ?2 AND (?1 = 'sire' OR (m = 'lend' AND ?1 = 'guest') OR (m = 'give' AND ?1 = 'herd'))
        RETURNING fr, m, cow`).bind(how, now, tid, me.id).first();
      if (!r) throw new Err(409, 'gone', 'この牛は受け取れません（受け取り済み・期限切れ・取り消しのいずれかです）');
      const f = await db.prepare('SELECT n FROM farms WHERE id = ?').bind(r.fr).first();
      return { ok: true, fr: r.fr, fn: f ? f.n : '', m: r.m, cow: JSON.parse(r.cow) };
    }
    case '/v1/cow/decline': {
      const tid = typeof body.id === 'string' && TID_RE.test(body.id) ? body.id : null; if (!tid) throw bad('送付IDが正しくありません');
      const r = await db.prepare("UPDATE transfers SET st = 'no', updated = ? WHERE id = ? AND to_id = ? AND st = 'wait'").bind(now, tid, me.id).run();
      if (!r.meta.changes) throw new Err(409, 'gone', 'この牛は、もう断れません');
      return { ok: true };
    }
    case '/v1/cow/back': {      // ゆずった牛が断られた・期限切れのとき、送り主に戻す（1回だけ）
      const tid = typeof body.id === 'string' && TID_RE.test(body.id) ? body.id : null; if (!tid) throw bad('送付IDが正しくありません');
      const r = await db.prepare(`UPDATE transfers SET st = 'back', updated = ?1
        WHERE id = ?2 AND fr = ?3 AND m = 'give' AND (st = 'no' OR (st = 'wait' AND exp <= ?1)) RETURNING cow`).bind(now, tid, me.id).first();
      if (!r) throw new Err(409, 'gone', 'この牛は戻せません（戻し済みか、受け取られています）');
      return { ok: true, cow: JSON.parse(r.cow) };
    }
  }
  throw new Err(404, 'path', 'ありません');
}

/* ---------- 交流：贈り物・手伝い・機械の貸し借り（大人用のアプリだけ） ----------
   - 相手は提携が成立している牧場だけ。贈り物は同じ相手へ1日1回（日付は日本時間）。
   - 送る側の学習ポイントはアプリの中で払う（サーバーは品目・回数・PPの上限だけを確かめる）。
   - 受け取りは cow/take と同じく、条件付きUPDATEで1回だけ成立する。 */
const PR_TIER = { onigiri: 1, card: 1, veg: 1, drink: 2, cheese: 2, straw: 2, grass: 2, conc: 2, month: 3, bed: 3, svc: 3, fix: 3, staff: 3, semen: 4, embryo: 4, mach: 4, pp: 0 };
const PR_OWN = ['straw', 'grass', 'cheese'];        // 自分の在庫から送れる品
const PR_MACH = ['tractor', 'rollbaler-s', 'mixer-s'];   // 中古の機械として贈れるもの
const PR_MSG = 12;                                  // ひとこと（定型文）の数
const PR_HOLD = 14 * DAY;                           // 受け取り期限
const PR_RCV_DAY = 5;                               // 1つの牧場に1日に届けられる贈り物の数
const PR_T4_MONTH = 2;                              // 特別な品（段階4）：送る側・受け取る側それぞれ1か月に2回まで
const PP_ONE = 70, PP_SEND_DAY = 140, PP_SEND_MONTH = 700, PP_RCV_DAY = 70, PP_RCV_MONTH = 350;   // LP→PP（LP100→PP70）の上限
const HELP_HOLD = 3 * DAY;                          // 手伝いの頼みの期限
const LEND_RECL = 14 * DAY;                         // 貸した機械を、相手の返事がなくても引き上げられるまで
/* 機械の系統（同じ系統の機械なら代わりに使える）。持ち運べる機械だけ貸せる */
const MACH_SYS = { fan: 'fan', mist: 'mist', tunnel: 'tunnel', mixer: 'feed', autofeeder: 'feed', 'calf-feeder': 'calf-feeder', 'cow-brush': 'cow-brush', 'robot-rake': 'robot-rake', parlor: 'milk', robot: 'milk', 'robot-gift': 'milk', 'bucket-milker': 'milk', pipeline: 'milk', 'mixer-s': 'feed', 'mixer-sp': 'feed', sensor: 'sensor', solar: 'solar', biogas: 'biogas', 'compost-plant': 'compost-plant', tractor: 'tractor', 'tractor-m': 'tractor', 'tractor-l': 'tractor', frontloader: 'frontloader', 'rollbaler-s': 'hay', 'harvest-set': 'hay', harvester: 'harvester', 'auto-tractor': 'tractor', 'field-rake': 'hay', drone: 'drone' };
const LENDABLE = ['tractor', 'tractor-m', 'tractor-l', 'auto-tractor', 'frontloader', 'rollbaler-s', 'harvest-set', 'harvester', 'drone', 'mixer', 'mixer-sp', 'bucket-milker'];
const KID_RE = /^[A-Za-z0-9]{8,24}$/;
const kid = v => { if (typeof v !== 'string' || !KID_RE.test(v)) throw bad('IDが正しくありません'); return v; };
const ymJst = ms => ymdJst(ms).slice(0, 7);
function readExt(x) {
  if (!isObj(x)) return null;
  const dn = Array.isArray(x.dn) ? [...new Set(x.dn.filter(k => typeof k === 'string' && MACH_SYS[k]).map(k => MACH_SYS[k]))].slice(0, 12).sort() : [];
  return { dn: JSON.stringify(dn), cp: x.cp ? 1 : 0 };
}
async function saveExt(env, id, x, now) {
  await env.DB.prepare(`INSERT INTO fext (id, dn, cp, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET dn = excluded.dn, cp = excluded.cp, at = excluded.at
    WHERE fext.dn <> excluded.dn OR fext.cp <> excluded.cp`).bind(id, x.dn, x.cp, now).run();
}
async function linked(db, a, b) { const [lo, hi] = pair(a, b); return !!(await db.prepare("SELECT 1 AS k FROM links WHERE lo = ? AND hi = ? AND st = 'ok'").bind(lo, hi).first()); }
async function kouryuData(env, me, partners) {
  const db = env.DB; const now = Date.now(); const id = me.id;
  const [pin, pout, hin, hmine, lin, lout, ext] = await db.batch([
    db.prepare(`SELECT p.id, p.fr, p.g, p.a, p.own, p.pp, p.msg, p.created, p.exp, f.n AS fn FROM presents p LEFT JOIN farms f ON f.id = p.fr
      WHERE p.to_id = ? AND p.st = 'wait' AND p.exp > ? ORDER BY p.created LIMIT 30`).bind(id, now),
    db.prepare(`SELECT p.id, p.to_id, p.g, p.pp, p.tier, p.day, p.st, p.created, f.n AS tn FROM presents p LEFT JOIN farms f ON f.id = p.to_id
      WHERE p.fr = ? AND p.created > ? ORDER BY p.created DESC LIMIT 60`).bind(id, now - 32 * DAY),
    db.prepare(`SELECT h.id, h.fr, h.k, h.created, h.exp, f.n AS fn FROM helps h LEFT JOIN farms f ON f.id = h.fr
      WHERE h.to_id = ? AND h.st = 'wait' AND h.exp > ? ORDER BY h.created LIMIT 30`).bind(id, now),
    db.prepare(`SELECT h.id, h.to_id, h.k, h.st, h.day, h.created, h.exp, f.n AS tn FROM helps h LEFT JOIN farms f ON f.id = h.to_id
      WHERE h.fr = ? AND h.created > ? ORDER BY h.created DESC LIMIT 30`).bind(id, now - 7 * DAY),
    db.prepare(`SELECT l.id, l.fr, l.mid, l.st, l.created, l.taken, f.n AS fn FROM loans l LEFT JOIN farms f ON f.id = l.fr
      WHERE l.to_id = ? AND l.st IN ('wait', 'use', 'recl') ORDER BY l.created LIMIT 20`).bind(id),
    db.prepare(`SELECT l.id, l.to_id, l.mid, l.st, l.days, l.created, l.taken, l.updated, f.n AS tn FROM loans l LEFT JOIN farms f ON f.id = l.to_id
      WHERE l.fr = ? AND (l.st <> 'fin' OR l.updated > ?) ORDER BY l.created DESC LIMIT 20`).bind(id, now - 7 * DAY),
    db.prepare(`SELECT e.id, e.dn, e.cp FROM fext e WHERE e.id IN (SELECT CASE WHEN l.lo = ?1 THEN l.hi ELSE l.lo END FROM links l WHERE (l.lo = ?1 OR l.hi = ?1) AND l.st = 'ok')`).bind(id)
  ]);
  const ex = {}; ext.results.forEach(r => { let dn = []; try { dn = JSON.parse(r.dn); } catch (e) { /* なし */ } ex[r.id] = { dn, cp: r.cp }; });
  (partners || []).forEach(p => { const e = ex[p.id]; p.dn = e ? e.dn : []; p.cp = e ? e.cp : 0; p.x = e ? 1 : 0; });
  return {
    day: ymdJst(now),
    pin: pin.results.map(r => ({ id: r.id, fr: r.fr, fn: r.fn || '', g: r.g, a: r.a, own: r.own, pp: r.pp, msg: r.msg, d: r.created, exp: r.exp })),
    pout: pout.results.map(r => ({ id: r.id, to: r.to_id, tn: r.tn || '', g: r.g, pp: r.pp, tier: r.tier, day: r.day, st: r.st === 'wait' && r.created + PR_HOLD <= now ? 'exp' : r.st, d: r.created })),
    hin: hin.results.map(r => ({ id: r.id, fr: r.fr, fn: r.fn || '', k: r.k, d: r.created, exp: r.exp })),
    hout: hmine.results.map(r => ({ id: r.id, to: r.to_id, tn: r.tn || '', k: r.k, st: r.st === 'wait' && r.exp <= now ? 'exp' : r.st, day: r.day, d: r.created })),
    lin: lin.results.map(r => ({ id: r.id, fr: r.fr, fn: r.fn || '', mid: r.mid, st: r.st, d: r.created, tk: r.taken })),
    lout: lout.results.map(r => ({ id: r.id, to: r.to_id, tn: r.tn || '', mid: r.mid, st: r.st, days: r.days, d: r.created, tk: r.taken, u: r.updated, recl: r.st === 'wait' || (r.st === 'use' && r.taken + LEND_RECL <= now) }))
  };
}
async function kouryuHandle(env, me, path, body, now) {
  const db = env.DB; const day = ymdJst(now); const month = ymJst(now);
  switch (path) {
    case '/v1/pr/send': {
      const id = kid(body.id); const to = farmId(body.to); if (to === me.id) throw bad('自分の牧場には送れません');
      const g = typeof body.g === 'string' && Object.prototype.hasOwnProperty.call(PR_TIER, body.g) ? body.g : null; if (!g) throw bad('この品は送れません', 'item');
      const tier = PR_TIER[g]; const own = body.own ? 1 : 0; if (own && !PR_OWN.includes(g)) throw bad('この品は在庫からは送れません', 'item');
      const msg = Number.isInteger(body.msg) && body.msg >= 0 && body.msg < PR_MSG ? body.msg : null; if (msg === null) throw bad('ひとことを選んでください');
      let a = ''; if (g === 'mach') { a = PR_MACH.includes(body.a) ? body.a : ''; if (!a) throw bad('この機械は贈れません', 'item'); }
      let pp = 0; if (g === 'pp') { pp = Number.isInteger(body.pp) && body.pp >= 1 && body.pp <= PP_ONE ? body.pp : 0; if (!pp) throw bad(`プレゼントポイントは1回${PP_ONE}PPまでです`, 'pp'); }
      const dup = await db.prepare('SELECT id, to_id FROM presents WHERE id = ?').bind(id).first();
      if (dup) { if (dup.to_id === to) return { ok: true, id, again: true }; throw bad('IDが重複しています'); }
      if (!(await linked(db, me.id, to))) throw new Err(403, 'nolink', '提携している牧場にだけ送れます');
      const [mine, theirs, ext] = await db.batch([
        db.prepare(`SELECT SUM(CASE WHEN day = ?2 THEN pp ELSE 0 END) AS ppd, SUM(pp) AS ppm, SUM(CASE WHEN tier = 4 THEN 1 ELSE 0 END) AS t4,
          SUM(CASE WHEN day = ?2 AND to_id = ?3 THEN 1 ELSE 0 END) AS pairn FROM presents WHERE fr = ?1 AND substr(day, 1, 7) = ?4`).bind(me.id, day, to, month),
        db.prepare(`SELECT SUM(CASE WHEN day = ?2 THEN 1 ELSE 0 END) AS n, SUM(CASE WHEN day = ?2 THEN pp ELSE 0 END) AS ppd, SUM(pp) AS ppm, SUM(CASE WHEN tier = 4 THEN 1 ELSE 0 END) AS t4
          FROM presents WHERE to_id = ?1 AND substr(day, 1, 7) = ?3`).bind(to, day, month),
        db.prepare('SELECT cp FROM fext WHERE id = ?').bind(to)
      ]);
      const m = mine.results[0] || {}, t = theirs.results[0] || {};
      if ((m.pairn || 0) >= 1) throw new Err(409, 'day', '同じ牧場への贈り物は1日1回です');
      if ((t.n || 0) >= PR_RCV_DAY) throw new Err(409, 'full', '相手の牧場には、今日はもう贈り物が届けられません');
      if (tier === 4 && ((m.t4 || 0) >= PR_T4_MONTH || (t.t4 || 0) >= PR_T4_MONTH)) throw new Err(409, 't4', '特別な品は1か月に2回までです');
      if (pp && ((m.ppd || 0) + pp > PP_SEND_DAY || (m.ppm || 0) + pp > PP_SEND_MONTH)) throw new Err(409, 'pp', 'プレゼントポイントを送れる上限を超えます');
      if (pp && ((t.ppd || 0) + pp > PP_RCV_DAY || (t.ppm || 0) + pp > PP_RCV_MONTH)) throw new Err(409, 'pp2', '相手が受け取れるプレゼントポイントの上限を超えます');
      if (g === 'staff') { const e = ext.results[0]; if (!e || !e.cp) throw new Err(409, 'corp', '従業員への差し入れは、法人の牧場にだけ送れます'); }
      const r = await db.prepare(`INSERT INTO presents (id, fr, to_id, g, a, own, pp, msg, tier, day, st, created, exp, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'wait', ?, ?, ?) ON CONFLICT DO NOTHING`)
        .bind(id, me.id, to, g, a, own, pp, msg, tier, day, now, now + PR_HOLD, now).run();
      if (!r.meta.changes) throw new Err(409, 'day', '同じ牧場への贈り物は1日1回です');
      return { ok: true, id, exp: now + PR_HOLD, day };
    }
    case '/v1/pr/take': {      // 受け取り：1回だけ成立（条件付きUPDATE）
      const id = kid(body.id);
      const r = await db.prepare(`UPDATE presents SET st = 'taken', updated = ?1 WHERE id = ?2 AND to_id = ?3 AND st = 'wait' AND exp > ?1 RETURNING fr, g, a, own, pp, msg`).bind(now, id, me.id).first();
      if (!r) throw new Err(409, 'gone', 'この贈り物は受け取れません（受け取り済みか、期限が切れています）');
      const f = await db.prepare('SELECT n FROM farms WHERE id = ?').bind(r.fr).first();
      return { ok: true, fr: r.fr, fn: f ? f.n : '', g: r.g, a: r.a, own: r.own, pp: r.pp, msg: r.msg };
    }
    case '/v1/help/send': {
      const id = kid(body.id); const to = farmId(body.to); if (to === me.id) throw bad('自分の牧場には送れません');
      const k = body.k === 'go' ? 'go' : body.k === 'ask' ? 'ask' : null; if (!k) throw bad('手伝いの種類が正しくありません');
      const dup = await db.prepare('SELECT id, to_id FROM helps WHERE id = ?').bind(id).first();
      if (dup) { if (dup.to_id === to) return { ok: true, id, again: true }; throw bad('IDが重複しています'); }
      if (!(await linked(db, me.id, to))) throw new Err(403, 'nolink', '提携している牧場にだけ送れます');
      const c = await db.prepare("SELECT COUNT(*) AS n FROM helps WHERE fr = ? AND day = ? AND k = ?").bind(me.id, day, k).first();
      if (c && c.n >= 2) throw new Err(409, 'many', k === 'go' ? '手伝いに行けるのは1日2軒までです' : '手伝いを頼めるのは1日2軒までです');
      const r = await db.prepare(`INSERT INTO helps (id, fr, to_id, k, day, st, created, exp, updated) VALUES (?, ?, ?, ?, ?, 'wait', ?, ?, ?) ON CONFLICT DO NOTHING`)
        .bind(id, me.id, to, k, day, now, now + (k === 'go' ? PR_HOLD : HELP_HOLD), now).run();
      if (!r.meta.changes) throw new Err(409, 'day', '同じ牧場には1日1回です');
      return { ok: true, id };
    }
    case '/v1/help/take':        // 手伝いに来てもらう（承認不要。届いた側が同期で受け取る）
    case '/v1/help/accept':      // 頼まれた手伝いを引き受ける
    case '/v1/help/decline': {
      const id = kid(body.id); const k = path === '/v1/help/take' ? 'go' : 'ask'; const st = path === '/v1/help/decline' ? 'no' : path === '/v1/help/take' ? 'done' : 'ok';
      const r = await db.prepare(`UPDATE helps SET st = ?1, updated = ?2 WHERE id = ?3 AND to_id = ?4 AND k = ?5 AND st = 'wait' AND exp > ?2 RETURNING fr`).bind(st, now, id, me.id, k).first();
      if (!r) throw new Err(409, 'gone', 'この手伝いは、もう受けられません');
      return { ok: true, fr: r.fr };
    }
    case '/v1/help/fin': {       // 頼んだ手伝いを引き受けてもらえた：頼んだ側が1回だけ受け取る
      const id = kid(body.id);
      const r = await db.prepare(`UPDATE helps SET st = 'done', updated = ?1 WHERE id = ?2 AND fr = ?3 AND k = 'ask' AND st = 'ok' RETURNING to_id`).bind(now, id, me.id).first();
      if (!r) throw new Err(409, 'gone', '受け取り済みです');
      return { ok: true, to: r.to_id };
    }
    case '/v1/lend/send': {
      const id = kid(body.id); const to = farmId(body.to); if (to === me.id) throw bad('自分の牧場には貸せません');
      const mid = LENDABLE.includes(body.mid) ? body.mid : null; if (!mid) throw bad('この機械は貸せません', 'item');
      const dup = await db.prepare('SELECT id, to_id FROM loans WHERE id = ?').bind(id).first();
      if (dup) { if (dup.to_id === to) return { ok: true, id, again: true }; throw bad('IDが重複しています'); }
      if (!(await linked(db, me.id, to))) throw new Err(403, 'nolink', '提携している牧場にだけ貸せます');
      const [busy, ext, inn] = await db.batch([
        db.prepare("SELECT COUNT(*) AS n FROM loans WHERE fr = ? AND mid = ? AND st IN ('wait', 'use', 'back', 'recl')").bind(me.id, mid),
        db.prepare('SELECT dn FROM fext WHERE id = ?').bind(to),
        db.prepare("SELECT COUNT(*) AS n FROM loans WHERE to_id = ? AND st IN ('wait', 'use')").bind(to)
      ]);
      if ((busy.results[0] || {}).n) throw new Err(409, 'dup', 'この機械は、いま貸し出し中です');
      let dn = []; try { dn = JSON.parse((ext.results[0] || {}).dn || '[]'); } catch (e) { /* なし */ }
      if (!dn.includes(MACH_SYS[mid])) throw new Err(409, 'nodown', '相手の牧場で、この系統の機械は故障していません');
      if (((inn.results[0] || {}).n || 0) >= 3) throw new Err(409, 'many', '相手はもう機械を3台借りています');
      await db.prepare("INSERT INTO loans (id, fr, to_id, mid, st, days, created, taken, updated) VALUES (?, ?, ?, ?, 'wait', 0, ?, 0, ?)").bind(id, me.id, to, mid, now, now).run();
      return { ok: true, id };
    }
    case '/v1/lend/take': {
      const id = kid(body.id);
      const r = await db.prepare(`UPDATE loans SET st = 'use', taken = ?1, updated = ?1 WHERE id = ?2 AND to_id = ?3 AND st = 'wait' RETURNING fr, mid`).bind(now, id, me.id).first();
      if (!r) throw new Err(409, 'gone', 'この機械は受け取れません');
      return { ok: true, fr: r.fr, mid: r.mid };
    }
    case '/v1/lend/back': {      // 借りた側が返す（使った日数を添えて）
      const id = kid(body.id); const days = int(body.days, 0, 60, 0);
      const r = await db.prepare(`UPDATE loans SET st = 'back', days = ?1, updated = ?2 WHERE id = ?3 AND to_id = ?4 AND st = 'use' RETURNING fr`).bind(days, now, id, me.id).first();
      if (!r) throw new Err(409, 'gone', 'この機械は、もう返してあります');
      return { ok: true, fr: r.fr };
    }
    case '/v1/lend/recl': {      // 貸した側が引き上げる（受け取られる前はいつでも、使われていれば14日たってから）
      const id = kid(body.id);
      const r = await db.prepare(`UPDATE loans SET st = 'recl', days = CASE WHEN st = 'use' THEN MIN(60, (?1 - taken) / 86400000) ELSE 0 END, updated = ?1
        WHERE id = ?2 AND fr = ?3 AND (st = 'wait' OR (st = 'use' AND taken + ?4 <= ?1)) RETURNING mid, days`).bind(now, id, me.id, LEND_RECL).first();
      if (!r) throw new Err(409, 'gone', 'まだ引き上げられません');
      return { ok: true, mid: r.mid, days: r.days };
    }
    case '/v1/lend/fin': {       // 返ってきた機械を、貸した側が1回だけ受け取る
      const id = kid(body.id);
      const r = await db.prepare(`UPDATE loans SET st = 'fin', updated = ?1 WHERE id = ?2 AND fr = ?3 AND st IN ('back', 'recl') RETURNING mid, days`).bind(now, id, me.id).first();
      if (!r) throw new Err(409, 'gone', '受け取り済みです');
      return { ok: true, mid: r.mid, days: r.days };
    }
  }
  throw new Err(404, 'path', 'ありません');
}

/* プレゼントを直接届ける
   届けられるのは、発行用キー（秘密鍵は発行者の手元だけ）で署名されたプレゼントだけ。サーバーは公開鍵で署名を確かめる。
   受け取りは宛先の牧場が1回だけ。アプリ側でも同じ署名をもう一度確かめる。 */
const GIFT_PUB = { kty: 'EC', crv: 'P-256', x: 'gEiiodlfa-PMgerykAnjboc8mS-hjzBgYpctb_XSNRY', y: '6Dd0LIIjes4azSJ3i9zutVojiny08NUU32CCma6JtSs' };
const GIFT_LIVE = 500;
// c：受け取りの条件（全員あてのプレゼントだけ。条件を満たしたかはアプリ側で判定する）。あるときだけ署名の対象に入る
// fr：受け取り開始日、pp：プレゼントポイント、oc：記念日。あるときだけ署名の対象に入る（common.js の SH.giftText と同じ）
const giftText = o => ['shiryo-gift-v2', o.g || '', o.m || '', o.exp || '', o.to || '', o.id || ''].concat(o.c ? [String(o.c)] : [], o.fr ? ['fr:' + o.fr] : [], o.pp ? ['pp:' + o.pp] : [], o.oc ? ['oc:' + o.oc] : []).join('|');
const GIFT_COND = /^(ld|cd|lv|qn|fs):[1-9]\d{0,5}$/;
async function giftSigOk(o) { return !!o && typeof o.s2 === 'string' && o.s2.length < 200 && await verifySig(GIFT_PUB.x, GIFT_PUB.y, o.s2, giftText(o)); }
/* 発行用キーで署名された管理用リクエスト（本文 { o }）。署名が正しくなければ 403 */
async function issuerBody(req) {
  const text = await req.text(); if (text.length > 3000) throw new Err(413, 'size', '送るデータが大きすぎます');
  let body; try { body = JSON.parse(text); } catch (e) { throw bad('JSONが正しくありません'); }
  const o = body && body.o;
  if (!o || typeof o !== 'object' || !(await giftSigOk(o))) throw new Err(403, 'sig', '発行用キーの署名が正しくありません');
  return o;
}
const timeOk = (o, g, now) => o.g === g && Math.abs(now - Number(String(o.m || '').split('|')[0])) <= 5 * 60 * 1000;
async function giftAdmin(req, env, path) {
  const o = await issuerBody(req); const db = env.DB; const now = Date.now();
  if (path === '/v1/gift/list') {
    if (!timeOk(o, '__list', now)) throw new Err(403, 'time', '時刻がずれています。もう一度お試しください');
    const [r, fc] = await db.batch([
      db.prepare(`SELECT g.id, g.to_id, g.st, g.exp, g.created, g.updated, json_extract(g.data, '$.g') AS g, json_extract(g.data, '$.c') AS c, json_extract(g.data, '$.fr') AS fr, json_extract(g.data, '$.pp') AS pp, json_extract(g.data, '$.oc') AS oc, f.n,
        CASE WHEN g.to_id = '*' THEN (SELECT COUNT(*) FROM gift_takes t WHERE t.gift_id = g.id) ELSE 0 END AS tk
        FROM gifts g LEFT JOIN farms f ON f.id = g.to_id ORDER BY g.created DESC LIMIT 400`),
      db.prepare('SELECT COUNT(*) AS n FROM farms')
    ]);
    return { ok: true, now, farms: (fc.results[0] || {}).n || 0, list: r.results.map(x => ({ id: x.id, to: x.to_id, n: x.to_id === '*' ? '' : x.n || '', g: x.g, c: x.c || '', fr: x.fr || '', pp: x.pp || 0, oc: x.oc || '', st: x.st === 'wait' && x.exp <= now ? 'exp' : x.st, exp: x.exp, at: x.created, done: x.st === 'done' ? x.updated : 0, tk: x.tk || 0 })) };
  }
  const all = o.to === '*';      // 全員あて（署名の対象に to が入っているので、宛先を書き換えると署名が合わない）
  const to = all ? '*' : farmId(o.to); const id = String(o.id || ''); if (!/^[a-z0-9]{6,12}$/.test(id) || typeof o.g !== 'string' || !/^[a-z0-9-]{2,40}$/.test(o.g) || String(o.m || '').length > 200) throw bad('プレゼントの内容が正しくありません');
  let exp = now + 30 * DAY;
  if (o.exp) { if (!/^\d{4}-\d{2}-\d{2}$/.test(o.exp)) throw bad('期限の形式が正しくありません'); exp = Date.parse(o.exp + 'T23:59:59+09:00'); if (!(exp > now)) throw bad('期限が過ぎています'); }
  await db.prepare("DELETE FROM gifts WHERE (st = 'wait' AND exp < ?) OR (st = 'done' AND updated < ?)").bind(now - 30 * DAY, now - 1100 * DAY).run();
  const c = await db.prepare("SELECT COUNT(*) AS n FROM gifts WHERE st = 'wait'").first(); if (c && c.n >= GIFT_LIVE) throw new Err(503, 'busy', '受け取り待ちのプレゼントが多すぎます');
  if (all && !o.exp) throw bad('全員あてのプレゼントには受け取り期限を付けてください');
  if (o.c != null && o.c !== '' && (!all || typeof o.c !== 'string' || !GIFT_COND.test(o.c))) throw bad('受け取りの条件が正しくありません');
  if (o.fr != null && o.fr !== '') { if (typeof o.fr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.fr)) throw bad('受け取り開始日の形式が正しくありません'); if (o.exp && o.fr > o.exp) throw bad('受け取り開始日が期限より後です'); if (!o.exp && Date.parse(o.fr + 'T00:00:00+09:00') > now + 30 * DAY) throw bad('開始日が30日より先のときは、期限を付けてください'); }
  if (o.pp != null && o.pp !== '' && !(Number.isInteger(o.pp) && o.pp >= 1 && o.pp <= 100000)) throw bad('プレゼントポイントは1〜100000で指定してください');
  if (o.oc != null && o.oc !== '' && (typeof o.oc !== 'string' || !/^[a-z]{2,12}$/.test(o.oc))) throw bad('記念日の指定が正しくありません');
  if (o.g === 'pt' && !o.pp) throw bad('ポイントだけのプレゼントには、ポイントの数を入れてください');
  const farm = all ? null : await db.prepare('SELECT n FROM farms WHERE id = ?').bind(to).first();
  const data = JSON.stringify({ t: 'train', n: 'プレゼント', g: o.g, m: String(o.m || ''), id, to, exp: o.exp || undefined, c: o.c || undefined, fr: o.fr || undefined, pp: o.pp || undefined, oc: o.oc || undefined, s2: o.s2 });
  const r = await db.prepare("INSERT OR IGNORE INTO gifts (id, to_id, data, st, exp, created, updated) VALUES (?, ?, ?, 'wait', ?, ?, ?)").bind(id, to, data, exp, now, now).run();
  if (!r.meta.changes) throw new Err(409, 'dup', 'このプレゼントはすでに届けてあります');
  if (all) { const fc = await db.prepare('SELECT COUNT(*) AS n FROM farms').first(); return { ok: true, all: true, farms: fc ? fc.n : 0 }; }
  return { ok: true, known: !!farm, n: farm ? farm.n : '' };
}

/* 利用状況（運営者だけが見る）
   アプリは同期のときに u を付けて送る。牧場IDごとに1日1行（その日の最後の同期が残る）。
   受け取るのは決まった項目の整数だけ。名前・まちがえた問題・問題のID・メモ・自由記述は受け取らない。 */
const U_INT = { ld: 100000, cd: 100000, lv: 99, lp: 1e9, db: 1e9, qn: 1e7, qc: 1e7, qd: 1e6, ss: 1e6, kl: 10, ka: 5 };
const U_KEYS = new Set(['d', 'cat', 'g', 'dj', ...Object.keys(U_INT)]);
const U_CAT_MAX = 24, U_G_MAX = 8, U_DJ_MAX = 12, U_KEEP = 400;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const cl = (v, hi) => Math.max(0, Math.min(hi, v));
const ymdUtc = ms => new Date(ms).toISOString().slice(0, 10);
const ymdJst = ms => ymdUtc(ms + 9 * 3600000);
function readUsage(u, now) {
  if (!isObj(u)) return null;
  const ks = Object.keys(u); if (ks.some(k => !U_KEYS.has(k))) return null;
  if (typeof u.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(u.d)) return null;
  const dm = Date.parse(u.d + 'T00:00:00Z'); if (!Number.isFinite(dm) || ymdUtc(dm) !== u.d || Math.abs(dm - now) > 2 * DAY) return null;
  const o = { d: u.d };
  for (const [k, hi] of Object.entries(U_INT)) { const v = u[k] === undefined ? 0 : u[k]; if (!Number.isInteger(v)) return null; o[k] = cl(v, hi); }
  o.qc = Math.min(o.qc, o.qn);
  const cat = {};
  if (u.cat !== undefined) {
    if (!isObj(u.cat)) return null; const e = Object.entries(u.cat); if (e.length > U_CAT_MAX) return null;
    for (const [k, v] of e) { if (!/^[a-z]{2,16}$/.test(k) || !Array.isArray(v) || v.length !== 2 || !v.every(Number.isInteger)) return null; const n = cl(v[0], 1e7); cat[k] = [n, Math.min(n, cl(v[1], 1e7))]; }
  }
  const g = {};
  if (u.g !== undefined) {
    if (!isObj(u.g)) return null; const e = Object.entries(u.g); if (e.length > U_G_MAX) return null;
    for (const [k, v] of e) { if (!/^[a-z]{2,12}$/.test(k) || !Number.isInteger(v)) return null; g[k] = cl(v, 1e6); }
  }
  // 道場ごとの [回答数, 正解数, 合格したレベル数, 全レベル数]（どれも累計）
  const dj = {};
  if (u.dj !== undefined) {
    if (!isObj(u.dj)) return null; const e = Object.entries(u.dj); if (e.length > U_DJ_MAX) return null;
    for (const [k, v] of e) { if (!/^[a-z]{2,12}$/.test(k) || !Array.isArray(v) || v.length !== 4 || !v.every(Number.isInteger)) return null; const n = cl(v[0], 1e7), mx = cl(v[3], 99); dj[k] = [n, Math.min(n, cl(v[1], 1e7)), Math.min(mx, cl(v[2], 99)), mx]; }
  }
  o.dj = u.dj === undefined ? '' : JSON.stringify(dj);
  o.cat = JSON.stringify(cat); o.g = JSON.stringify(g);
  return o;
}
async function saveUsage(env, id, u, now) {
  await env.DB.prepare(`INSERT INTO usage (id, d, ld, cd, lv, lp, db, qn, qc, qd, ss, kl, ka, cat, g, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
    ON CONFLICT(id, d) DO UPDATE SET ld = excluded.ld, cd = excluded.cd, lv = excluded.lv, lp = excluded.lp, db = excluded.db, qn = excluded.qn, qc = excluded.qc,
      qd = excluded.qd, ss = excluded.ss, kl = excluded.kl, ka = excluded.ka, cat = excluded.cat, g = excluded.g, at = excluded.at`)
    .bind(id, u.d, u.ld, u.cd, u.lv, u.lp, u.db, u.qn, u.qc, u.qd, u.ss, u.kl, u.ka, u.cat, u.g, now).run();
  if (u.dj) await env.DB.prepare('INSERT INTO usage_dj (id, d, dj) VALUES (?1, ?2, ?3) ON CONFLICT(id, d) DO UPDATE SET dj = excluded.dj').bind(id, u.d, u.dj).run();
}
const USAGE_PAGE = 3000;
/* 発行用キーで署名した一覧の取得。o.m = "時刻|開始日|終了日|何件目から"（すべて署名の対象）。
   返すのは牧場IDと数値・日付だけ（牧場名は返さない。farms とは日付のためだけに突き合わせる） */
async function usageAdmin(req, env) {
  const o = await issuerBody(req); const db = env.DB; const now = Date.now();
  if (!timeOk(o, '__usage', now)) throw new Err(403, 'time', '時刻がずれています。もう一度お試しください');
  const [, a, b, off] = String(o.m).split('|');
  const to = /^\d{4}-\d{2}-\d{2}$/.test(b || '') ? b : ymdJst(now);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(a || '') ? a : ymdUtc(Date.parse(to + 'T00:00:00Z') - 29 * DAY);
  if (from > to || Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z') > U_KEEP * DAY) throw bad('期間が正しくありません（400日まで）');
  const skip = Math.max(0, Math.min(1e6, parseInt(off || '0', 10) || 0));
  const [r, fs, fc] = await db.batch([
    db.prepare(`SELECT u.id, u.d, u.ld, u.cd, u.lv, u.lp, u.db, u.qn, u.qc, u.qd, u.ss, u.kl, u.ka, u.cat, u.g, j.dj FROM usage u LEFT JOIN usage_dj j ON j.id = u.id AND j.d = u.d WHERE u.d >= ? AND u.d <= ? ORDER BY u.id, u.d LIMIT ? OFFSET ?`).bind(from, to, USAGE_PAGE + 1, skip),
    db.prepare(`SELECT id, created, seen FROM farms WHERE id IN (SELECT DISTINCT id FROM usage WHERE d >= ? AND d <= ?)`).bind(from, to),
    db.prepare('SELECT COUNT(*) AS n FROM farms')
  ]);
  const more = r.results.length > USAGE_PAGE;
  const rows = r.results.slice(0, USAGE_PAGE).map(x => { let cat = {}, g = {}, dj = null; try { cat = JSON.parse(x.cat); g = JSON.parse(x.g); dj = x.dj ? JSON.parse(x.dj) : null; } catch (e) { /* なし */ }
    return { id: x.id, d: x.d, ld: x.ld, cd: x.cd, lv: x.lv, lp: x.lp, db: x.db, qn: x.qn, qc: x.qc, qd: x.qd, ss: x.ss, kl: x.kl, ka: x.ka, cat, g, dj }; });
  // at：最後に同期した時刻（ミリ秒）。管理用の画面で時刻まで出す
  const farms = {}; fs.results.forEach(x => { farms[x.id] = { first: ymdJst(x.created), last: ymdJst(x.seen), at: x.seen }; });
  return { ok: true, from, to, rows, farms, total: (fc.results[0] || {}).n || 0, more, next: more ? skip + USAGE_PAGE : 0 };
}

/* 分析用：登録数（日ごと・日本時間）と、期間の前日までの最後の記録（日ごとの増え方を出す基準）。
   o.g = '__ustat'、o.m = "時刻|開始日|終了日"（すべて署名の対象）。牧場名は返さない。
   reg.before = 開始日より前に登録した牧場の数、reg.days = 期間の日ごとの新規登録数、
   base = 期間に記録のある牧場ごとの、開始日より前の最後の記録（d, cd, qn, qc） */
async function usageStat(req, env) {
  const o = await issuerBody(req); const db = env.DB; const now = Date.now();
  if (!timeOk(o, '__ustat', now)) throw new Err(403, 'time', '時刻がずれています。もう一度お試しください');
  const [, a, b] = String(o.m).split('|');
  const to = /^\d{4}-\d{2}-\d{2}$/.test(b || '') ? b : ymdJst(now);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(a || '') ? a : ymdUtc(Date.parse(to + 'T00:00:00Z') - 29 * DAY);
  if (from > to || Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z') > U_KEEP * DAY) throw bad('期間が正しくありません（400日まで）');
  const lo = Date.parse(from + 'T00:00:00Z') - 9 * 3600000, hi = Date.parse(to + 'T00:00:00Z') + 15 * 3600000;   // 日本時間の日の境目（ミリ秒）
  const [rg, bf, bs, fc] = await db.batch([
    db.prepare(`SELECT strftime('%Y-%m-%d', (created + 32400000) / 1000, 'unixepoch') AS d, COUNT(*) AS n FROM farms WHERE created >= ?1 AND created < ?2 GROUP BY d`).bind(lo, hi),
    db.prepare('SELECT COUNT(*) AS n FROM farms WHERE created < ?').bind(lo),
    db.prepare(`SELECT u.id, u.d, u.cd, u.qn, u.qc FROM usage u WHERE u.d < ?1 AND u.id IN (SELECT DISTINCT id FROM usage WHERE d >= ?1 AND d <= ?2)
      AND u.d = (SELECT MAX(d) FROM usage WHERE id = u.id AND d < ?1)`).bind(from, to),
    db.prepare('SELECT COUNT(*) AS n FROM farms')
  ]);
  const days = {}; rg.results.forEach(x => { days[x.d] = x.n; });
  const base = {}; bs.results.forEach(x => { base[x.id] = { d: x.d, cd: x.cd, qn: x.qn, qc: x.qc }; });
  return { ok: true, from, to, reg: { before: (bf.results[0] || {}).n || 0, days }, base, total: (fc.results[0] || {}).n || 0 };
}

/* 牧場の控え（引き継ぎ失敗の救済用）
   アプリが1日1回、牧場と学習の記録（鍵・メモを除いたもの）を送る。牧場IDごとに最新の1つだけ。
   運営が発行用キーで「元の牧場ID → 新しい牧場ID」を指定すると、新しい端末が次の同期で受け取れる。 */
const BK_MAX = 900000;                 // 控えの上限（文字数）
const BK_DATA = /^SH1[zj]\.[A-Za-z0-9_-]+$/;
const BK_GAP = 6 * 60 * 60 * 1000;     // 6時間以内の送り直しは保存しない（書き込み回数を抑える）
async function backupPut(req, env, path) {
  const text = await req.text();
  if (text.length > BK_MAX + 200) throw new Err(413, 'size', '控えが大きすぎます');
  const me = await auth(req, env, path, text, null);
  if (!me.row) throw new Err(401, 'unknown', 'この牧場はまだ登録されていません');
  let body; try { body = JSON.parse(text); } catch (e) { throw bad('JSONが正しくありません'); }
  const d = body && body.d;
  if (typeof d !== 'string' || d.length > BK_MAX || !BK_DATA.test(d)) throw bad('控えのデータが正しくありません');
  const now = Date.now(); const db = env.DB;
  const ex = await db.prepare('SELECT at FROM backups WHERE id = ?').bind(me.id).first();
  if (ex && now - ex.at < BK_GAP) return { ok: true, skip: 1 };
  await db.prepare('INSERT INTO backups (id, data, lv, size, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET data = ?2, lv = ?3, size = ?4, at = ?5')
    .bind(me.id, d, me.row.lv || 1, d.length, now).run();
  return { ok: true };
}
/* 管理：o.g = '__backup'、o.m = "時刻|操作|元の牧場ID|新しい牧場ID"（すべて署名の対象）。操作は info / restore / cancel */
async function backupAdmin(req, env) {
  const o = await issuerBody(req); const db = env.DB; const now = Date.now();
  if (!timeOk(o, '__backup', now)) throw new Err(403, 'time', '時刻がずれています。もう一度お試しください');
  const [, op, a, b] = String(o.m).split('|');
  const fr = farmId(a); const to = b ? farmId(b) : '';
  const farm = async id => id ? db.prepare('SELECT id, n, lv, created, seen FROM farms WHERE id = ?').bind(id).first() : null;
  const bk = await db.prepare('SELECT lv, size, at FROM backups WHERE id = ?').bind(fr).first();
  if (op === 'info') {
    const rq = to ? await db.prepare('SELECT fr, at FROM restores WHERE to_id = ?').bind(to).first() : null;
    return { ok: true, from: { farm: await farm(fr), backup: bk }, to: to ? { farm: await farm(to), pending: rq } : null };
  }
  if (!to || to === fr) throw bad('新しい牧場IDを正しく入れてください');
  if (op === 'cancel') { await db.prepare('DELETE FROM restores WHERE to_id = ?').bind(to).run(); return { ok: true }; }
  if (op !== 'restore') throw bad('操作が正しくありません');
  if (!bk) throw new Err(404, 'none', '元の牧場の控えがありません');
  if (!(await farm(to))) throw new Err(404, 'none', '新しい牧場IDが見つかりません（新しい端末でアプリの「農場」を一度開いてもらってください）');
  await db.prepare('INSERT INTO restores (to_id, fr, at) VALUES (?1, ?2, ?3) ON CONFLICT(to_id) DO UPDATE SET fr = ?2, at = ?3').bind(to, fr, now).run();
  return { ok: true };
}

/* 記録の引き継ぎ（合言葉方式）
   端末側で暗号化したセーブを10分だけ預かり、受け取られたら消す。合言葉はサーバーに届かない
   （届くのは合言葉から計算した置き場所の番号と、暗号文だけ）ので、サーバー側では中身を読めない。 */
const MOVE_TTL = 10 * 60 * 1000;
const MOVE_MAX = 600000;            // 暗号文の上限（文字数）
const MOVE_LIVE = 300;              // 同時に預かれる件数
const MOVE_ID = /^[a-f0-9]{32}$/;
const MOVE_DATA = /^[A-Za-z0-9_-]+$/;
async function moveHandle(req, env, path) {
  const text = await req.text();
  if (text.length > MOVE_MAX + 200) throw new Err(413, 'size', '記録が大きすぎて、合言葉では送れません。ファイルで送ってください');
  let body; try { body = JSON.parse(text); } catch (e) { throw bad('JSONが正しくありません'); }
  if (!body || typeof body.id !== 'string' || !MOVE_ID.test(body.id)) throw bad('合言葉が正しくありません');
  const db = env.DB; const now = Date.now();
  await db.prepare('DELETE FROM moves WHERE exp < ?').bind(now).run();
  if (path === '/v1/move/put') {
    if (typeof body.data !== 'string' || !body.data || body.data.length > MOVE_MAX || !MOVE_DATA.test(body.data)) throw bad('記録のデータが正しくありません');
    const c = await db.prepare('SELECT COUNT(*) AS n FROM moves').first();
    if (c && c.n >= MOVE_LIVE) throw new Err(503, 'busy', 'いま混み合っています。少し待つか、ファイルで送ってください');
    await db.prepare('INSERT OR REPLACE INTO moves (id, data, exp) VALUES (?, ?, ?)').bind(body.id, body.data, now + MOVE_TTL).run();
    return { ok: true, exp: now + MOVE_TTL };
  }
  const row = await db.prepare('SELECT data FROM moves WHERE id = ? AND exp >= ?').bind(body.id, now).first();
  if (!row) throw new Err(404, 'none', '合言葉が違うか、期限（10分）が切れています');
  await db.prepare('DELETE FROM moves WHERE id = ?').bind(body.id).run();     // 受け取りは1回だけ
  return { ok: true, data: row.data };
}

/* 古い完了済みレコードの掃除（アクセス時にときどき） */
async function cleanup(env) {
  const now = Date.now(); const db = env.DB;
  await db.batch([
    db.prepare("DELETE FROM transfers WHERE st IN ('taken', 'back') AND updated < ?").bind(now - 30 * DAY),
    db.prepare("DELETE FROM transfers WHERE m = 'lend' AND (st = 'no' OR st = 'wait') AND exp < ?").bind(now - 30 * DAY),
    db.prepare("DELETE FROM transfers WHERE m = 'give' AND st IN ('no', 'wait') AND updated < ?").bind(now - 365 * DAY),
    db.prepare("DELETE FROM links WHERE st = 'req' AND updated < ?").bind(now - 90 * DAY),
    db.prepare("DELETE FROM links WHERE lo IN (SELECT id FROM farms WHERE seen < ?1) OR hi IN (SELECT id FROM farms WHERE seen < ?1)").bind(now - 400 * DAY),
    db.prepare('DELETE FROM farms WHERE seen < ?').bind(now - 400 * DAY),
    db.prepare('DELETE FROM usage WHERE d < ?').bind(ymdUtc(now - U_KEEP * DAY)),
    db.prepare('DELETE FROM usage_dj WHERE d < ?').bind(ymdUtc(now - U_KEEP * DAY)),
    db.prepare('DELETE FROM gift_takes WHERE gift_id NOT IN (SELECT id FROM gifts)'),
    db.prepare('DELETE FROM backups WHERE at < ?').bind(now - 400 * DAY),
    db.prepare('DELETE FROM restores WHERE at < ?').bind(now - 30 * DAY),
    db.prepare("DELETE FROM presents WHERE (st <> 'wait' AND updated < ?1) OR exp < ?1").bind(now - 40 * DAY),
    db.prepare("DELETE FROM helps WHERE updated < ? OR exp < ?").bind(now - 30 * DAY, now - 30 * DAY),
    db.prepare("DELETE FROM loans WHERE (st IN ('fin', 'no') AND updated < ?1) OR updated < ?2").bind(now - 30 * DAY, now - 400 * DAY),
    db.prepare('DELETE FROM fext WHERE id NOT IN (SELECT id FROM farms)')
  ]);
}

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '';
    const url = new URL(req.url);
    if (origin && !ORIGINS.includes(origin) && !DEV_ORIGIN.test(origin)) return json({ ok: false, error: 'origin', msg: '許可されていない呼び出し元です' }, 403, '');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    try {
      const out = await handle(req, env, ctx, url.pathname);
      return json(out, 200, origin);
    } catch (e) {
      if (e instanceof Err) return json(Object.assign({ ok: false, error: e.code, msg: e.message }, e.extra || {}), e.status, origin);
      console.error(e && e.stack || e);
      return json({ ok: false, error: 'server', msg: 'サーバーでエラーが起きました' }, 500, origin);
    }
  }
};
