# 飼料作物 現場ハンドブック（shiryo-handbook）

栃木県の畜産担当の普及指導員向け、飼料作物のQ&Aハンドブック。スマホで圏外でも使えるPWA。

- **きかれた**：生産者の言葉で検索 → 一言の結論 → 根拠と出典ページ。持ち帰り・お気に入り・コピー
- **交付金**：令和8年度の早見表、かんたん診断、経営シミュレーション（仮置き単価・市町単価の入力）、制度カード、令和9年度の変更点
- **資料**：出典一覧、奨励品種表、県施肥基準と堆肥の差引計算
- **まなぶ**：1回10問・約5分のクイズ（間隔反復）、ミニゲーム3種（単価あて・仕分け・適期あて60秒）
- **きろく**：学習で牛が育つ記録、苦手分析、匿名の集計コード

専門員向けページ：`admin.html`（集計コードの集計）、`review.html`（Q&A・クイズの校閲一覧）

## 内容の更新

内容はすべて `data/*.json` にあります。年度更新や修正はJSONの書き換えだけで反映されます。奨励品種・施肥基準・ミニゲームのデータを変えたら `python3 tools/build_quiz.py` で自動生成問題も作り直してください。手順は `DESIGN.md` の5章。更新したら `sw.js` の `CACHE` の版（`shiryo-v1`）を上げると、各端末のキャッシュが確実に入れ替わります。

## 市町の単価を登録する

`data/municipal.json` の該当市町の `items` に、確認した使途・単価を追加し、`status` を `"confirmed"`、`checked` に確認日、`src` に根拠資料のURLを入れます。記入例はファイル末尾の `example`。

## 注意

- 全カードは校閲前（確認中）です。校閲者：革新支援専門員、本庁畜産振興課担当
- 交付金の可否は地域農業再生協議会・所管窓口の判断によります
- 農薬の銘柄・使用量は載せていません。最新の登録内容を確認してください
- 検索エンジンには載らない設定（noindex）にしています

## 農場ギミックと画像
- 仕様：FARM_DESIGN.md。設定値は data/farm.json、手当て問題は data/care.json（すべて確認中）。
- 画像のプロンプト：prompts.html（tools/assets_list.py が正本。`python3 tools/build_prompts.py` で prompts.html と data/assets.json を再生成）。
- 画像は img/a/<キー>.png。data/assets.json の ready が true の画像だけ表示し、無い画像は今の牛の絵・絵文字で代替する。
- 自動作成：GitHub の Actions →「画像を作る（Gemini API）」→ Run workflow（番号の範囲を指定）。事前に Settings → Secrets and variables → Actions に `GEMINI_API_KEY` を登録する（有料）。

## プレゼントの発行
- 開発者用のプレゼント発行ページ（URLは開発者だけが控える。アプリ・専門員向けページからはリンクしない）。発行には発行用キー（秘密鍵、リポジトリには置かない）が必要。アプリは data/farm.json の giftPub（公開鍵）で確かめる。

## 牛群検定マスター道場（統合）
- tochigitfruits/gyugun-kentei の問題を「まなぶ → 牛群検定マスター道場」（#learn/k）として統合。
- kentei_q.js：元リポジトリの questions.js をそのまま包んだもの（肝 KEYS・出典 SRC・問題ジェネレーター GEN）。問題の追加・基準値の修正はここで行う。元リポジトリを直したら、このファイルを作り直す。
- kentei.js：画面と進行（レベル別けいこ・道場モード・復習ノート・肝の一覧・出典）。記録は S.kentei に入る。
- 正解は学習ポイントになる（1日15LPまで、完了ボーナスは1日3回まで）。5問以上で「今日のクイズ」「お世話」に数える。

## オンライン交流サーバー（worker/）
- 農場ゲームの提携・預託放牧・牛をゆずるを行う API（Cloudflare Workers + D1、無料枠）。コードは `worker/`（`src/index.js`・`schema.sql`・`wrangler.toml`）。Cloudflareダッシュボードの「Workers & Pages → 作成 → リポジトリをインポート」でこのリポジトリを選び、ルートディレクトリを `worker` にしてデプロイする（手順は `worker/README.md`）。サーバーに置くのは牧場ID・牧場名・Lv・称号・公開鍵・提携関係・移動中の牛データだけで、学習成績は置かない。表示されたURLを `data/farm.json` の `api` に入れると、アプリの交流がオンラインになる（空のあいだは「準備中」）。

## 同梱ライブラリ

`vendor/qrcode.js`：qrcode-generator 1.4.4（Kazuhiko Arase、MIT License）。集計コードのQR表示に使用。

- vendor/jsQR.js：jsQR 1.4.0（Apache-2.0）。交流画面のカメラ読み取りで使う。

## 公開

GitHub Pages（main ブランチ / ルート）。ビルド工程はありません。

## ライセンス
- 公開ライセンスはありません（All rights reserved）。許可なく複製・改変・再配布・転載はできません（LICENSE）。
- 県・国などの資料の著作権は、それぞれの発行者にあります。出典は各問題・カードに記載しています。
