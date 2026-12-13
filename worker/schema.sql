-- 飼料作物 現場ハンドブック「農場ゲーム」オンライン交流 API（Cloudflare D1）
-- サーバーに置くのは、牧場ID・牧場名・Lv・称号・公開鍵・提携関係・移動中の牛データ・プレゼント・牧場の控え（鍵・メモを除く）と、
-- 牧場IDごとの利用状況（usage：1日1行の回数・数値だけ。牧場名は入れない）。
-- まちがえた問題・メモ・個人名は置かない（引き継ぎ用の暗号文を10分だけ預かる moves は中身を読めない）。時刻はすべて UNIX ミリ秒。
-- アプリのAPIは、最初のリクエストで下のテーブルが無ければ作る（src/index.js の SCHEMA。ここと同じ内容）。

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
-- to_id = '*' は全員あて（受け取りは gift_takes に牧場ごと1行。st は wait のまま、期限で終わる）。
CREATE TABLE IF NOT EXISTS gifts (
  id      TEXT PRIMARY KEY,
  to_id   TEXT NOT NULL,           -- 宛先の牧場ID、または '*'（全員あて）
  data    TEXT NOT NULL,           -- 署名つきのプレゼント（アプリ側でも署名を確かめる）
  st      TEXT NOT NULL,           -- wait / done
  exp     INTEGER NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS gifts_to ON gifts (to_id, st);

-- 全員あてのプレゼントを受け取った牧場（1牧場1回。主キーの重なりで2回目は入らない）
CREATE TABLE IF NOT EXISTS gift_takes (
  gift_id TEXT NOT NULL,
  farm_id TEXT NOT NULL,
  at      INTEGER NOT NULL,
  PRIMARY KEY (gift_id, farm_id)
);

-- 利用状況（運営者が発行用キーで署名して見るだけ）：牧場IDごとに1日1行、その日の最後の同期の値が残る。400日で消す。
-- 牧場名は入れない。まちがえた問題・問題のID・メモ・自由記述は受け取らない。
CREATE TABLE IF NOT EXISTS usage (
  id  TEXT NOT NULL,               -- 牧場ID
  d   TEXT NOT NULL,               -- 端末の日付 YYYY-MM-DD
  ld  INTEGER NOT NULL,            -- 開いた日数（累計）
  cd  INTEGER NOT NULL,            -- お世話の日数（累計）
  lv  INTEGER NOT NULL,            -- 牧場Lv
  lp  INTEGER NOT NULL,            -- 学習ポイント（その日の最後の同期の時点）
  db  INTEGER NOT NULL,            -- つけ
  qn  INTEGER NOT NULL,            -- 答えた問題の数（累計）
  qc  INTEGER NOT NULL,            -- 正解の数（累計）
  qd  INTEGER NOT NULL,            -- 出会った問題の種類の数
  ss  INTEGER NOT NULL,            -- クイズの回数
  kl  INTEGER NOT NULL,            -- 牛群検定 習得レベル数（Lv1〜10）
  ka  INTEGER NOT NULL,            -- 牛群検定 上級の合格レベル数（Lv11〜15）
  cat TEXT NOT NULL,               -- 分野ごとの [答えた数, 正解数]（JSON）
  g   TEXT NOT NULL,               -- ミニゲームの遊んだ回数（JSON）
  at  INTEGER NOT NULL,            -- 最後に書いた時刻
  PRIMARY KEY (id, d)
);
CREATE INDEX IF NOT EXISTS usage_d ON usage (d);

-- 牧場の控え（引き継ぎ失敗の救済用）：アプリが1日1回送る牧場と学習の記録（鍵・メモは除く）。牧場IDごとに最新の1つだけ。
CREATE TABLE IF NOT EXISTS backups (
  id   TEXT PRIMARY KEY,           -- 牧場ID
  data TEXT NOT NULL,              -- 記録（SH1 形式の圧縮文字列）
  lv   INTEGER NOT NULL,
  size INTEGER NOT NULL,
  at   INTEGER NOT NULL
);
-- 運営が用意した復元：to_id の端末が次の同期で受け取ると、fr の牧場IDがその端末の鍵に付け替わる
CREATE TABLE IF NOT EXISTS restores (
  to_id TEXT PRIMARY KEY,          -- 新しい端末の牧場ID
  fr    TEXT NOT NULL,             -- 元の牧場ID
  at    INTEGER NOT NULL
);
