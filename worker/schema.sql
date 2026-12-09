-- 飼料作物 現場ハンドブック「農場ゲーム」オンライン交流 API（Cloudflare D1）
-- サーバーに置くのは、牧場ID・牧場名・Lv・称号・公開鍵・提携関係・移動中の牛データだけ。
-- 学習成績や個人名は読める形では置かない（引き継ぎ用の暗号文を10分だけ預かる moves を除く）。時刻はすべて UNIX ミリ秒。

-- 牧場（初回登録で 牧場ID と 公開鍵 を結び付ける。以後は同じ鍵でしか更新できない）
CREATE TABLE IF NOT EXISTS farms (
  id      TEXT PRIMARY KEY,        -- 牧場ID（英大文字・数字）
  n       TEXT NOT NULL,           -- 牧場名（20文字まで）
  lv      INTEGER NOT NULL DEFAULT 1,
  ti      TEXT NOT NULL DEFAULT '',-- 称号
  x       TEXT NOT NULL,           -- 公開鍵（ECDSA P-256 JWK の x）
  y       TEXT NOT NULL,           -- 公開鍵（同 y）
  created INTEGER NOT NULL,
  seen    INTEGER NOT NULL         -- 最後に同期した時刻
);

-- 提携（2牧場で1行。lo < hi。st='req' は by からの申し込み中、st='ok' は提携成立）
CREATE TABLE IF NOT EXISTS links (
  lo      TEXT NOT NULL,
  hi      TEXT NOT NULL,
  st      TEXT NOT NULL,
  by      TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (lo, hi)
);
CREATE INDEX IF NOT EXISTS links_hi ON links (hi);

-- 移動中の牛（預ける lend／ゆずる give）
-- st: wait=受け取り待ち taken=受け取られた no=断られた back=送り主に戻した
CREATE TABLE IF NOT EXISTS transfers (
  id      TEXT PRIMARY KEY,        -- 送り主の端末が作る送付ID（二重送信を防ぐ）
  fr      TEXT NOT NULL,           -- 送り主の牧場ID
  to_id   TEXT NOT NULL,           -- 送り先の牧場ID
  m       TEXT NOT NULL,           -- lend / give
  cid     TEXT NOT NULL,           -- 牛のID
  cow     TEXT NOT NULL,           -- 牛のデータ（JSON。必要な項目だけ）
  st      TEXT NOT NULL,
  how     TEXT NOT NULL DEFAULT '',-- 受け取り方：herd（群に迎える）/ guest（預かる）/ sire（血統を使う）
  created INTEGER NOT NULL,
  exp     INTEGER NOT NULL,        -- 受け取り期限（送った14日後）
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS transfers_to ON transfers (to_id, st);
CREATE INDEX IF NOT EXISTS transfers_fr ON transfers (fr, st);
CREATE INDEX IF NOT EXISTS transfers_upd ON transfers (st, updated);

-- 記録の引き継ぎ（合言葉方式）：端末側で暗号化したセーブを10分だけ預かる。受け取られたら消す。
-- 合言葉そのものは届かず、サーバー側では中身を読めない。
CREATE TABLE IF NOT EXISTS moves (
  id   TEXT PRIMARY KEY,           -- 合言葉から計算した置き場所の番号
  data TEXT NOT NULL,              -- 暗号文（AES-GCM）
  exp  INTEGER NOT NULL            -- 期限（預けた10分後）
);

-- 直接届けるプレゼント：発行用キーで署名されたものだけ受け付ける。宛先の牧場が1回だけ受け取れる。
CREATE TABLE IF NOT EXISTS gifts (
  id      TEXT PRIMARY KEY,
  to_id   TEXT NOT NULL,
  data    TEXT NOT NULL,           -- 署名つきのプレゼント（アプリ側でも署名を確かめる）
  st      TEXT NOT NULL,           -- wait / done
  exp     INTEGER NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS gifts_to ON gifts (to_id, st);
