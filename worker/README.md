# 農場ゲーム オンライン交流 API（shiryo-farm-api）

「飼料作物 現場ハンドブック」の農場ゲームで、牧場どうしの **提携・預託放牧・牛をゆずる** をオンラインで行うためのサーバーです。Cloudflare Workers（無料プラン）と D1（データベース）で動きます。

- サーバーに置くのは、牧場ID・牧場名・Lv・称号・公開鍵・提携関係・移動中の牛データだけです。学習成績や個人名は置きません。
- 書き込みと自分のデータの読み取りは、各端末が持つ鍵（ECDSA P-256）で署名したリクエストだけが通ります。牧場IDと公開鍵は最初の登録で結び付き、別の鍵では上書きできません。
- 受け付けるのは `https://tochigitfruits.github.io` と、開発用の localhost からの呼び出しだけです。

## デプロイ（Cloudflareダッシュボードだけで。スマホのブラウザでもできます）

APIトークンなどの秘密の情報は使いません。Cloudflare にログインした状態で操作します。

1. https://dash.cloudflare.com を開いてログインします。
2. 左のメニュー（スマホは左上の ☰）から **「Workers & Pages」** を開きます。
3. **「作成」**（Create）を押し、**「リポジトリをインポート」**（Import a repository / Git に接続）を選びます。
4. GitHub との接続を求められたら、`tochigitfruits` を選んで **shiryo-handbook** へのアクセスを許可します。
5. リポジトリ一覧から **shiryo-handbook** を選びます。
6. 設定画面で次のとおりにします。
   - プロジェクト名：`shiryo-farm-api`（`wrangler.toml` の name と同じ）
   - **ルートディレクトリ（Root directory / パス）：`worker`** ← ここが大事です
   - ビルドコマンド：空欄のまま
   - デプロイコマンド：`npx wrangler deploy`（最初から入っていればそのまま）
   - ブランチ：`main`
7. **「デプロイ」** を押します。1〜2分で終わります。
8. 終わると `https://shiryo-farm-api.<あなたのサブドメイン>.workers.dev` というURLが表示されます。これが API のURLです。
   ブラウザで `…workers.dev/v1/health` を開いて `"ok":true` と出れば動いています。

D1 データベース `shiryo-farm`（`wrangler.toml` の database_id）はすでに作成済みで、Worker から自動で使われます。テーブルが無い場合は、Worker が最初の呼び出しで自動的に作ります（`schema.sql` と同じ内容）。

以後は、main ブランチの `worker/` が更新されるたびに自動で再デプロイされます。

## デプロイ後にアプリ側でやること

1. `data/farm.json` の `"api"` に、上の URL（末尾の `/` なし）を入れます。例：`"api": "https://shiryo-farm-api.xxxx.workers.dev"`
2. `online-exchange` ブランチ（アプリ側のオンライン交流）を main にマージします。`api` が空のあいだ、アプリは「オンライン交流は準備中です」と表示します。

## API（すべて JSON・POST。`/v1/health` だけ GET）

署名ヘッダー：`X-Farm-Id`（牧場ID）、`X-Farm-Time`（UNIXミリ秒）、`X-Farm-Sig`（`POST\n<パス>\n<時刻>\n<本文>` への ECDSA P-256/SHA-256 署名、base64url）。時刻のずれは ±5分まで（ずれていると 401 `time` と、サーバーの時刻 `now` が返ります）。

| パス | 本文 | 内容 |
|---|---|---|
| `/v1/health` | – | 動作確認 |
| `/v1/sync` | `{p:{n,lv,ti,x,y}}`（p は省略可） | 牧場の登録・更新と、自分のデータ一式（提携牧場・届いた申し込み・申し込み中・届いている牛・送った牛の状況） |
| `/v1/farm` | `{p:{n,lv,ti,x,y}}` | 牧場の登録・更新だけ（名前変更時） |
| `/v1/link/request` | `{to}` または `{ids:[…]}`（8件まで） | 提携の申し込み。相手からも申し込まれていれば成立 |
| `/v1/link/accept` | `{id}` | 届いた申し込みを承認 |
| `/v1/link/decline` | `{id}` | 届いた申し込みを断る |
| `/v1/link/remove` | `{id}` | 提携の解除・自分の申し込みの取り消し |
| `/v1/cow/send` | `{id,to,m:'lend'\|'give',cow}` | 提携先に牛を送る（id は端末が作る送付ID。同じIDの再送は二重にならない） |
| `/v1/cow/take` | `{id,how:'guest'\|'herd'\|'sire'}` | 届いた牛を受け取る（条件付きUPDATEで1回だけ成立） |
| `/v1/cow/decline` | `{id}` | 届いた牛を断る |
| `/v1/cow/back` | `{id}` | ゆずった牛が断られた・14日受け取られなかったときに送り主へ戻す（1回だけ） |

制限：提携30軒、申し込み中30件、届く申し込み50件、受け取り待ちで送れる牛10頭（同じ相手へ5頭）、本文6KB。古い完了済みレコードは、アクセス時にときどき（約2%）消します。

## ローカルで試す

```
cd worker
npm install
npx wrangler d1 execute shiryo-farm --local --file=schema.sql
npx wrangler dev --local            # http://localhost:8787
```

アプリは localhost で開いたときだけ、`?api=http://localhost:8787` または localStorage の `shiryo.api` で API の URL を上書きできます（公開サイトでは無視されます）。
