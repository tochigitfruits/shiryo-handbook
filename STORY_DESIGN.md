# ニュース・暮らしのできごと・やる気（story）設計

大人用のみ（`KIDS` のときは story 全体を無効にする）。既存の `F.events`（data/farm.json）はそのまま残し、これは別系統として足す。

## 方針（利用者の指示）
- 選ぶ時点では、何が起きるか（プラスもマイナスも）を見せない。見せてよいのは選択肢の文と、その場で払う費用だけ。
- 結果はあとで届く。「あのとき『○○』を選んだので…」と、選択と結びつけて見せる。結果の画面では数値の増減を見せてよい。
- クイズと関係するできごとは、そのできごと専用のテストや選択を持つ（例：農作業の安全講習は本物の修了テストのように）。
- できごとが増えるので、出る頻度と季節を調整する。1日に出るカードは最大1枚。
- できごとでしか手に入らないアイテムを増やす。
- 実在の政党名・企業名・商品名・人名・価格は出さない（「与党」「野党」「地元の議員」「大型スーパー」）。献金は法律の範囲内の話として扱い、見返りを求める選択は後で発覚しうる。
- 文体：大人用。漢字を使う（「とちぎ」だけひらがな）。配偶者は「配偶者」「家族」と書き、妻・夫と決めない。1文は短く。

## ファイル
- `data/story/news.json`, `data/story/life_family.json`, `data/story/life_town.json`：内容（人が書く）。形は `{ "events": [...], "tests": {...}, "items": [...] }`。
- `tools/build_story.py`：3つを検査してまとめ、`data/story.json` を書く（`{cfg, events, tests, items}`）。検査に失敗したら非0で終わる。
- `story.js`：仕組み。`window.STORY`。farm.js からフックで呼ぶ。
- 保存先：`f.st = { mood:60, news:[], queue:[], flags:{}, done:[], seen:[], cool:{}, last:{news:0,life:0}, log:[], relax:{}, streak:0, mods:{}, sick:0, cur:null, stats:{} }`（`cur` は今出ているカード、`mods` は fuel 等の倍率と helperOff、`sick` は自分の体調不良が終わるお世話日、`stats` は年ごとのニュースの数と備えが効いた数）
- 読み込み：app.js が `data/story.json` を他のデータと同じ `SH.load` で読む。無い・壊れているときは story 全体を無効にする（エラーにしない）。
- `emoji` は無くてもよい（絵が未着の間は `cat` ごとの絵文字で出す。build は注意だけ出す）。
- 本文に `{prepHits}`（今年、備えが効いたニュースの数）と `{newsN}`（今年のニュースの数）を書くと置き換える（年末のふりかえり用）。

## 効果（eff）の語彙
既存 `applyEff` の語彙をそのまま使える：`lp`, `lpLv`（牧場レベル×値）, `fam`（家族のゆとり）, `gw`（地域の信頼）, `feedPrice:[倍率,日数]`, `milkPrice:倍率`, `milk:[倍率,日数]`, `rough`, `conc`, `roughQ`, `fieldQ`, `helperDays`。
story で足す語彙（story.js が処理）：
- `mood: ±n`（やる気）
- `item: "id"` または `items: ["id",...]`（アイテムをもらう）
- `flag: "name"` / `unflag: "name"`（旗を立てる・消す。後のできごとの条件に使う）
- `fuel:[倍率,日数]`（圃場作業の委託料・燃料にかかる費用の倍率）
- `shopPrice:[倍率,日数]`（設備・機械の購入費の倍率）
- `subsidy:[倍率,日数]`（補助金の額の倍率）
- `calfPrice:[倍率,日数]`（子牛の売値の倍率）
- `helperOff: 日数`（その間ヘルパーを頼めない）
- `ail: true`（牛が体調を崩す。既存の手当てへ）
- `selfSick: 日数`（自分が体調を崩す。その間お世話の効果が落ちる）
日数は「お世話した日数」。効き先：`fuel`＝圃場作業のコントラクター委託料、`shopPrice`＝設備・機械の価格（shopCost）、`subsidy`＝実績報告で受け取る補助金、`calfPrice`＝子牛（ホルスタイン雄）とF1の売値、`helperOff`＝牛舎を離れるときヘルパー・無料券を選べない、`selfSick`＝乳量×0.92（cfg.selfSickMilk）。`flag` は配列も可。金額の目安：小 `lpLv` ±3〜5、中 ±10、大 ±20〜30。`fam`/`gw`/`mood` は ±2〜15。

## ニュース（kind:"news"）
```json
{"id":"n-feed-drought","kind":"news","cat":"world","w":3,"m":[6,7,8,9],"needLv":2,
 "img":"news-ship","emoji":"🚢","title":"海外で干ばつ、穀物の作柄に不安",
 "text":"主な輸出国で雨が少なく、飼料用穀物の作柄が心配されています。",
 "lead":[5,12],"hit":0.75,
 "preps":[{"id":"stock","label":"配合飼料を多めに買っておく","costLv":8,"eff":{"conc":30}},
          {"id":"contract","label":"飼料の長期契約を結ぶ","costLv":5},
          {"id":"wait","label":"様子を見る"}],
 "outcome":{
  "hit":{"text":"輸入飼料が値上がりしました。","eff":{"feedPrice":[1.25,14]},
         "byPrep":{"stock":{"text":"買っておいた分で、値上がりの間をしのげました。","eff":{"feedPrice":[1.08,14]}},
                   "contract":{"text":"長期契約のおかげで、値上がり前の価格で買えています。","eff":{}}},
         "byFac":{"bunker":{"text":"自給飼料が多く、影響は小さく済みました。","eff":{"feedPrice":[1.12,14]}}}},
  "miss":{"text":"作柄は持ち直し、価格は変わりませんでした。","eff":{},
          "byPrep":{"stock":{"text":"買いだめした分は、そのまま使えます。","eff":{}},
                    "contract":{"text":"契約の手数料の分だけ、少し割高になりました。","eff":{"lpLv":-2}}}}},
 "chain":{"hit":"n-milk-price-talk"}}
```
- `cat`：world / industry / policy / weather / local / tech / disaster / money。
- `preps` は2〜4個。最後は必ず何もしない選択（`id:"wait"`）。`cost`/`costLv` は選んだ時に払う。`eff` は備えそのものの中身（飼料が増える等）で、選んだ時に適用。`needFac`（設備ID）, `needItem`（持っているときだけ選べる。消費はしない）, `test`（テストID。合格で「備えが効く」、不合格で wait 扱い。費用はテストのあとに払い、不合格のときは `eff` を適用しない）を付けられる。費用は経営費（農業所得に入る）として払う。
- `outcome.hit`/`miss`：`byPrep` → `byFac` → 既定、の順で最初に当てはまるものを使う。結果画面には「あのとき『ラベル』を選びました」を必ず添える。
- `hit` は予報が当たる確率（0.6〜0.9）。ニュースの本文に確率や結果の大きさは書かない。
- `chain`：結果のあとに続くニュースID（お世話3〜6日後に届く。`cfg.news.chainDelay`）。IDの文字列か `{hit, miss}`。
- 条件：`m`（月）, `needLv`, `need`（設備ID）, `needFlag`, `notFlag`, `once`, `cool`（同じものが再び出るまでの日数。既定60）。

## 暮らしのできごと（kind:"life"）
```json
{"id":"l-guarantor","kind":"life","cat":"money","w":2,"needLv":3,"cool":120,
 "img":"land-broker","emoji":"🤝","title":"親戚に保証人を頼まれた",
 "text":"事業を始める親戚が、借入の保証人になってほしいと頼みに来ました。",
 "choices":[
  {"id":"no","label":"断る","results":[{"p":1,"delay":0,"text":"親戚は残念そうに帰りました。","eff":{"fam":-2}}]},
  {"id":"lend","label":"保証人にはならず、少額を貸す","costLv":5,
   "results":[{"p":0.6,"delay":[20,40],"text":"貸したお金が、お礼と一緒に返ってきました。","eff":{"lpLv":6,"mood":3}},
              {"p":0.4,"delay":[20,40],"text":"貸したお金は、返ってきませんでした。","eff":{"mood":-3}}]},
  {"id":"ask","label":"事業計画を聞いてから決める","test":"t-guarantor","then":"l-guarantor-2"},
  {"id":"yes","label":"引き受ける",
   "results":[{"p":0.35,"delay":[30,60],"text":"事業は成功し、利子を付けて感謝の品が届きました。","eff":{"lpLv":15,"mood":8,"item":"thanks-letter"}},
              {"p":0.35,"delay":[30,60],"text":"何事もなく、保証は終わりました。","eff":{"mood":2}},
              {"p":0.30,"delay":[30,60],"text":"事業が行き詰まり、返済を肩代わりすることになりました。","eff":{"lpLv":-30,"fam":-10,"mood":-10},"tag":"debt"}]}]}
```
- `cat`：child / spouse / parents / neighbor / money / joy / trouble / politics / town / self。
- `choices` は2〜4個。`label` に結果を匂わせる数値や「（家族のゆとり+5）」のような表示を書かない。
- `results`：重み `p` で1つ選ぶ。`delay:0` はその場で見せる。`delay:[a,b]` はお世話a〜b日後に「あの選択の結果」として届く。`if:"pass"`/`"fail"` を付けると、その選択の `test` の合否で絞る。`ifFlag`/`ifNotFlag`/`ifFac` でも絞れる（当てはまるものの中から重みで選ぶ）。`tag` は悪い結果の種類（`scam`, `debt`, `accident`, `disaster`, `health`, `scandal`）。同じ tag を防ぐアイテムがあれば1回防ぐ。
- `then`：選んだ直後に続けて開くできごとID（`needFlag` の代わりに使える続き。続きの側は `hidden:true` を付け、抽選には出ない）。続きの側の `if:"pass"/"fail"` は、元の選択の test の合否を見る。
- `next`（result に付ける）：結果のあと数日して起きるできごとID（お世話3〜8日後。`cfg.nextDelay`）。
- choice にも `eff`（選んだ時に適用する選択の中身）、`needFac`/`needItem` を付けられる。暮らしの費用は家計の出費として払う（農業所得には入らない）。
- 事故系：`acc:true` か、結果に `tag:"accident"` を持つできごと。やる気で重みが変わる。既存のできごと（F.events）では `cfg.accExisting` のID（machine, escape, mini-calf-escape, mini-flat）。
- `away:n`：牛舎をn日離れる（既存の awayStep を使う）。
- 条件：ニュースと同じものに加えて `famMin`/`famMax`, `moodMin`/`moodMax`, `needChild`（子どもがいる設定は常に真でよい）。
- 段階のあるできごと（大型スーパー：計画→説明会→開店）は、`flag` と `needFlag`、または `next` でつなぐ。

## テスト（tests）
```json
"t-safety": {"title":"農作業安全講習 修了テスト","intro":"講習の内容から5問出ます。4問以上で合格です。","pick":5,"pass":4,
  "qs":[{"q":"トラクタで公道を走るとき、左右のブレーキペダルは？","c":["連結する","外しておく","右だけ踏めるようにする","どちらでもよい"],"a":0,"ex":"片ブレーキによる横転を防ぐため、連結します。"}, ...]}
```
- `qs` は `pick` の2倍以上を用意。`c` は4つ、`a` は正解の番号、`ex` は1〜2文の解説。正答だけが長くならないようにする。
- 既存クイズの分野から引く形も可：`{"title":"…","pick":3,"pass":2,"cat":"boki"}`（分野ID：boki, keiei, eisei, rakuno, niku, eiyo, kankyo, hourei, tokei, shukaku など data/quiz_ext.json にあるもの）。
- 内容は一般に確かな知識だけ。数値基準はあいまいなら出さない。

## アイテム（items）
```json
{"id":"safety-cert","label":"農作業安全講習の修了証","emoji":"📜","img":"","desc":"農作業の事故を1回防ぐ","use":"guard","guard":"accident"}
{"id":"onsen-ticket","label":"温泉の回数券","emoji":"♨️","desc":"使うと、やる気が上がる","use":"manual","eff":{"mood":10}}
{"id":"thanks-letter","label":"感謝の手紙","emoji":"✉️","desc":"記念の品。持っているとうれしい","use":"keep"}
```
- `use`：`guard`（`guard` に tag を書く。該当する悪い結果を1回防いで消える）, `manual`（アイテム画面から使う。`eff` を適用）, `keep`（記念品。集めるだけ）。
- すべて非売品。IDは既存（data/farm.json の `items`）と重ねない。

## やる気（mood）
- 0〜100。5段階：0-19 とても低い / 20-39 低い / 40-59 ふつう / 60-79 高い / 80-100 とても高い。絵は `mood-1`〜`mood-5`。
- 毎日のお世話で 55 に向けて1ずつ戻る。上下の原因：できごとの `mood`、クイズの連続正解（5問続くごとに+2、1日+6まで）、子牛の誕生+4、牛の死-10、病気の手当て中-1/日。
- 効き方：とても低い＝乳量×0.95・事故系のできごとの重み×2、低い＝乳量×0.98・事故×1.4、高い＝×1.01、とても高い＝×1.03。
- 気分転換（農場画面のカードから自分で選ぶ）：近所の温泉（牧場Lv×2LP・+8・7日に1回）、旅行（牧場Lv×6LP・牛舎を2日離れる・+25・30日に1回）、飲み会（牧場Lv×3LP・結果は暮らしのできごと `l-izakaya` で決まる・10日に1回。`l-izakaya` が無い間は+5だけ。ほかのカードが出ている間は選べない）。数値は `cfg.relax`。

## 出る頻度
- 既存のできごとの抽選（eventTick）はそのまま。story は同じ1日1枚の枠を使う。優先順：①期日が来た結果（ニュースの結果・選択の結果）②既存の待ち行列 ③新しいニュース ④暮らしのできごと ⑤既存の抽選。
- ニュース：前のニュースからお世話6日以上あけ、1日あたり20%。同時に進行中は2本まで。牧場レベル2から。
- 暮らしのできごと：前からお世話5日以上あけ、1日あたり16%。お世話8日目から。
- 上の数値は、見本データでお世話365日を回して決めた（30日あたり：ニュース2.3本・暮らし1.8本・既存のできごと6.5回。story なしでは既存9.3回）。
- story が1枚出した日は、既存の抽選は行わない。既存の `minGap` は story の新しいカード（③④）にも効かせる（どちらかが出たら翌日は出さない）。①の結果は待ち行列と同じく `minGap` を見ない。カード（既存・story とも）が開かれずに残っている間は、次のカードは出ない。
- まだ見ていないものは重み3倍。`m`（月）で季節を絞る。`cool` で繰り返しを抑える。
- 数値は `data/story.json` の `cfg` に置き、あとで調整できるようにする（`tools/build_story.py` の `CFG` から書き出す）。
