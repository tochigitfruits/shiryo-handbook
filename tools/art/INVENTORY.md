# 牛マスの絵の一覧（tools/art/inventory.py が作る）

表示の大きさの目安：全体図の建物 幅 30〜250px（全体図の幅は最大 560px）、牧場トップの設備 38px、カード 72〜140px、交流・あそぶ 48〜120px。描き直しは表示の2倍（512×512）。

| 担当 | 枚数 |
|---|---|
| Gemini（牛・家畜） | 492 |
| 描き直し対象 | 315 |
| Gemini（人物） | 202 |
| Gemini（プロンプト発行済み・未着） | 90 |
| Gemini（機械図鑑） | 44 |
| Gemini（雑草図鑑） | 40 |

## 描き直し対象：1 牧場トップ・全体図（28枚）

| キー | 絵 | 出る画面 |
|---|---|---|
| barn-s | 牛舎（小） | 農場 |
| barn-m | 牛舎（中） | 農場・農場（設備・贈り物・できごと） |
| barn-l | 牛舎（大） | 農場・農場（設備・贈り物・できごと） |
| freestall | フリーストール牛舎 | 農場・農場（設備・贈り物・できごと） |
| milk-truck | 集乳車 | data/story/news.json・できごとのカード・農場 |
| gate | 牧区のゲート | あそぶ・農場・農場（設備・贈り物・できごと） |
| tree | 木 | 農場 |
| machine-shed | 機械庫 | 農場 |
| corn-1 | トウモロコシ（幼苗） | 聞かれた・農場・農場（設備・贈り物・できごと） |
| corn-2 | トウモロコシ（生育中） | 聞かれた・農場・農場（設備・贈り物・できごと） |
| corn-3 | トウモロコシ（収穫期・黄熟） | 聞かれた・農場・農場（設備・贈り物・できごと） |
| grass-1 | 牧草地（まばら） | 農場・農場（設備・贈り物・できごと） |
| grass-2 | 牧草地（普通） | 農場・農場（設備・贈り物・できごと） |
| grass-3 | 牧草地（密） | 農場・農場（設備・贈り物・できごと） |
| italian | イタリアンライグラス | data/fertilizer.json・data/quiz_gen.json・data/varieties.json・聞かれた・聞かれた・学ぶ・農場・農場（設備・贈り物・できごと） |
| wcs-paddy | WCS用イネの田 | 農場 |
| tilled | 耕起した畑 | 農場・農場（設備・贈り物・できごと） |
| tractor | トラクタ | data/sources.json・data/story/news.json・できごとのカード・交流・聞かれた・農場・農場（設備・贈り物・できごと） |
| baler | ロールベーラ | 農場・農場（設備・贈り物・できごと） |
| harvester | コーンハーベスタ | 交流・農場・農場（設備・贈り物・できごと） |
| broadcaster | ブロードキャスタ | 機械図鑑・農場・農場（設備・贈り物・できごと） |
| drone | ドローン | あそぶ・交流・農場・農場（設備・贈り物・できごと） |
| robot-rake | 自動集草ロボット（圃場） | 農場・農場（設備・贈り物・できごと） |
| freestall-xl | 大型フリーストール牛舎 | data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| auto-tractor | 自動運転トラクタ | 交流・農場・農場（設備・贈り物・できごと） |
| corp-sign | 法人化（会社の看板） | 農場 |
| milk-truck-m | 集乳車（中型） | 農場 |
| milk-truck-l | 集乳車（大型） | 農場 |

## 描き直し対象：2 建物と設備（112枚）

| キー | 絵 | 出る画面 |
|---|---|---|
| good-hay | 良質な乾草の束 | 農場（設備・贈り物・できごと） |
| memorial | 畜魂碑（花を供えた石碑） | 農場 |
| bucket-milker | バケットミルカー | 交流・農場・農場（設備・贈り物・できごと） |
| shovel | スコップと除糞 | 農場（設備・贈り物・できごと） |
| sawdust | 敷料（おがくず）の山 | 交流・農場（設備・贈り物・できごと） |
| bottle | 哺乳びん | data/story/news.json・できごとのカード・農場 |
| patrol | 見回りの懐中電灯とノート | data/story/life_town.json・data/story/news.json・できごとのカード・農場（設備・贈り物・できごと） |
| ros-gc | ロゼット 名誉賞 | 農場（設備・贈り物・できごと） |
| ros-rgc | ロゼット 準名誉賞 | 農場（設備・贈り物・できごと） |
| ros-hon | ロゼット 優等賞 | 農場（設備・贈り物・できごと） |
| ros-1 | ロゼット 1等賞 | 農場（設備・贈り物・できごと） |
| ros-2 | ロゼット 2等賞 | 農場（設備・贈り物・できごと） |
| ros-3 | ロゼット 3等賞 | 農場（設備・贈り物・できごと） |
| parlor | 搾乳パーラー | data/story/news.json・できごとのカード・機械図鑑・農場・農場（設備・贈り物・できごと） |
| robot | 搾乳ロボット | data/story/news.json・できごとのカード・機械図鑑・農場・農場（設備・贈り物・できごと） |
| autofeeder | 自動給餌機 | data/story/news.json・できごとのカード・機械図鑑・農場・農場（設備・贈り物・できごと） |
| fan | 送風機 | data/story/news.json・あそぶ・できごとのカード・機械図鑑・農場・農場（設備・贈り物・できごと） |
| mist | 細霧装置 | data/story/news.json・あそぶ・できごとのカード・農場・農場（設備・贈り物・できごと） |
| hutch | カーフハッチ | 農場・農場（設備・贈り物・できごと） |
| compost-shed | 堆肥舎 | data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| bunker | バンカーサイロ | data/story/news.json・できごとのカード・機械図鑑・農場・農場（設備・贈り物・できごと） |
| bulk-tank | バルククーラー | 農場 |
| milk-can | 牛乳缶 | 農場 |
| fence | 木の柵 | data/story/news.json・できごとのカード・農場（設備・贈り物・できごと） |
| efence | 電気牧柵 | data/story/news.json・できごとのカード・機械図鑑・農場・農場（設備・贈り物・できごと） |
| sign | 農場の看板（無地） | data/story/life_family.json・data/story/life_town.json・できごとのカード・農場 |
| trough-empty | 飼槽（空） | 農場・農場（設備・贈り物・できごと） |
| trough-full | 飼槽（満） | 農場・農場（設備・贈り物・できごと） |
| dairy-plant | 加工所（六次化） | data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| shop | 直売所 | data/story/life_town.json・data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| bale1 | ロールベール1個 | 農場（設備・贈り物・できごと） |
| bale-pile | ロールベールの山 | 農場（設備・贈り物・できごと） |
| wrap-row | ラップサイレージの列 | 農場（設備・贈り物・できごと） |
| corn-lodged | トウモロコシ（倒伏） | 農場（圃場） |
| grass-head | 牧草（出穂） | 農場（圃場） |
| wcs-roll | WCS用イネのロール | クイズ・農場（設備・贈り物・できごと） |
| weedy | 雑草だらけの草地 | 農場（設備・贈り物・できごと） |
| few-weeds | 雑草の少ない草地 | 農場（設備・贈り物・できごと） |
| clean-grass | きれいな草地 | 農場（設備・贈り物・できごと） |
| hay | 乾草 | data/story/news.json・できごとのカード・クイズ・交流・機械図鑑・農場・農場（設備・贈り物・できごと） |
| good-silage | 良質サイレージ | 農場（設備・贈り物・できごと） |
| tmr | TMR | 農場（設備・贈り物・できごと） |
| rice-straw | 稲わら | 交流・農場（設備・贈り物・できごと） |
| compost | 堆肥の山 | data/fertilizer.json・data/story/news.json・できごとのカード・農場（設備・贈り物・できごと） |
| mower | モーア | 機械図鑑・農場（設備・贈り物・できごと） |
| rake | レーキ | 機械図鑑・農場・農場（設備・贈り物・できごと） |
| wrapper | ラッピングマシン | 機械図鑑・農場（設備・贈り物・できごと） |
| wcs-harvester | WCS収穫機 | 農場（圃場） |
| plow | プラウ | 機械図鑑・農場（設備・贈り物・できごと） |
| mixer | TMRミキサー | 交流・機械図鑑・農場・農場（設備・贈り物・できごと） |
| truck | トラック | data/story/news.json・できごとのカード・農場 |
| contractor | コントラクターの作業班 | 農場（設備・贈り物・できごと） |
| report | 月次レポート | data/story/life_family.json・data/story/life_town.json・できごとのカード・聞かれた・農場・農場（設備・贈り物・できごと） |
| title-1 | 称号バッジ 見習い | 農場（称号） |
| levelup | レベルアップ（星と紙ふぶき） | 農場 |
| cheese | チーズ | data/story/news.json・あそぶ・できごとのカード・交流・農場（設備・贈り物・できごと） |
| seminar | 研修会（講師と受講者） | data/story/life_town.json・できごとのカード・農場 |
| hot-sun | 猛暑の太陽 | 農場（設備・贈り物・できごと） |
| rain | 長雨の雲 | data/story/news.json・できごとのカード・農場（設備・贈り物・できごと） |
| typhoon | 台風 | data/story/news.json・できごとのカード・農場（設備・贈り物・できごと） |
| snowman | 雪だるまと牛舎 | 農場（設備・贈り物・できごと） |
| rainbow | 虹 | 農場（設備・贈り物・できごと） |
| robot-pusher | ロボット集草機（畜舎の餌寄せ・寄付記念） | 農場・農場（設備・贈り物・できごと） |
| boar | イノシシ（獣害） | 農場（設備・贈り物・できごと） |
| deer | シカ（獣害） | 農場（設備・贈り物・できごと） |
| crow | カラス（ラップに穴） | 農場（設備・贈り物・できごと） |
| raccoon | アライグマ（飼料庫荒らし） | 農場（設備・贈り物・できごと） |
| bird-net | 防鳥ネット | 農場・農場（設備・贈り物・できごと） |
| wire-mesh | 侵入防止の金網 | 農場・農場（設備・贈り物・できごと） |
| shrine | 初詣（賽銭箱） | data/story/life_family.json・できごとのカード・農場 |
| blackout | 停電 | 農場（設備・贈り物・できごと） |
| snow-roof | 大雪で傷んだ牛舎 | 農場（設備・贈り物・できごと） |
| omikuji | おみくじ | 農場（設備・贈り物・できごと） |
| tunnel-vent | トンネル換気 | 農場（設備・贈り物・できごと） |
| compost-plant | 堆肥化施設 | data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| biogas | バイオガスプラント | data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| sensor-collar | 牛群管理センサー（首輪） | 農場（設備・贈り物・できごと） |
| solar | 太陽光発電 | data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| cafe | 牧場カフェ | data/story/news.json・できごとのカード・農場・農場（設備・贈り物・できごと） |
| machine-break | 機械の故障 | data/story/life_town.json・できごとのカード・農場（設備・贈り物・できごと） |
| earthquake | 地震 | 農場（設備・贈り物・できごと） |
| feed-price-up | 輸入飼料の値上がり | 農場（設備・贈り物・できごと） |
| milk-price-up | 乳価の引き上げ | 農場（設備・贈り物・できごと） |
| smell-complaint | 臭いの苦情 | 農場（設備・贈り物・できごと） |
| thunderstorm | 雷雨 | 農場（設備・贈り物・できごと） |
| furusato | ふるさと納税の返礼品 | 農場（設備・贈り物・できごと） |
| grandparent-hospital | 親の通院の付き添い | 農場（設備・贈り物・できごと） |
| wedding | 親戚の結婚式 | 農場（設備・贈り物・できごと） |
| anonymous-report | 近所から通報 | 農場（設備・贈り物・できごと） |
| child-joins | 子どもが就農 | 農場（設備・贈り物・できごと） |
| child-leaves | 子どもが離農 | 農場（設備・贈り物・できごと） |
| pta | PTA役員 | 農場（設備・贈り物・できごと） |
| demo-field | 展示ほ | 農場（設備・贈り物・できごと） |
| emperor-cup | 天皇杯（農林水産祭） | 農場（設備・贈り物・できごと） |
| sub-apply | 補助金の申請書 | 農場 |
| sub-penalty | 要望のペナルティ | 農場 |
| feedlot-s | 肥育牛舎（小） | 農場・農場（設備・贈り物・できごと） |
| feed-tank | 飼料タンク | 農場・農場（設備・贈り物・できごと） |
| water-cup | 給水設備（ウォーターカップ） | 農場・農場（設備・贈り物・できごと） |
| feedlot-l | 肥育牛舎（大） | 農場・農場（設備・贈り物・できごと） |
| show-nat | 枝肉共励会 全国大会の会場 | 農場（設備・贈り物・できごと） |
| fat-vaccine | 肥育 混合ワクチン | 農場 |
| fat-vita | 肥育 ビタミンA剤 | 農場 |
| fat-g-a5 | 肥育 格付け A5 のロース芯 | 農場（肥育） |
| fat-g-b5 | 肥育 格付け B5 のロース芯 | 農場（肥育） |
| fat-g-b4 | 肥育 格付け B4 のロース芯 | 農場（肥育） |
| fat-g-b3 | 肥育 格付け B3 のロース芯 | 農場（肥育） |
| fat-g-b2 | 肥育 格付け B2 のロース芯 | 農場（肥育） |
| fat-g-c2 | 肥育 格付け C2 のロース芯 | 農場（肥育） |
| feedlot-1 | 肥育牛舎（体験用・1頭） | 農場・農場（設備・贈り物・できごと） |
| tool-clipper | バリカン | 農場・農場（設備・贈り物・できごと） |
| season-typhoon | 台風シーズン | 農場（設備・贈り物・できごと） |

## 描き直し対象：3 交流の贈り物と道具（37枚）

| キー | 絵 | 出る画面 |
|---|---|---|
| straw | 凍結精液ストローと液体窒素ボンベ | data/story/news.json・できごとのカード・交流・農場（設備・贈り物・できごと） |
| staff | 従業員 | data/story/news.json・できごとのカード・交流・農場・農場（設備・贈り物・できごと） |
| item-family-ticket | 家族旅行の招待券 | 農場（設備・贈り物・できごと） |
| item-golden-brush | 金のブラシ | 農場（設備・贈り物・できごと） |
| item-golden-set | 黄金の牧場セット | 農場（設備・贈り物・できごと） |
| it-generator | アイテム 非常用発電機 | data/story/news.json・できごとのカード |
| it-water-tank | アイテム 非常用の給水タンク | data/story/news.json・できごとのカード |
| it-extinguisher | アイテム 牛舎用の消火器 | data/story/news.json・できごとのカード |
| it-safety-cert | アイテム 農作業安全講習の修了証 | data/story/news.json・できごとのカード |
| it-bear-spray | アイテム クマ対策の用品 | data/story/news.json・できごとのカード |
| it-feed-cert | アイテム 飼料の検査成績書 | data/story/news.json・できごとのカード |
| it-ledger-file | アイテム 整理した帳簿の綴り | data/story/news.json・できごとのカード |
| it-subsidy-memo | アイテム 補助事業の申請控え | data/story/news.json・できごとのカード |
| it-child-letter | アイテム 子どもの手紙 | 農場（設備・贈り物・できごと） |
| it-award-cert | アイテム 表彰の賞状 | data/story/life_family.json・できごとのカード |
| it-family-photo | アイテム 家族旅行の思い出の写真 | data/story/life_family.json・できごとのカード |
| it-omiyage | アイテム おみやげのお菓子 | data/story/life_family.json・できごとのカード |
| it-bunshu | アイテム 作文の文集 | data/story/life_family.json・できごとのカード |
| it-science-report | アイテム 自由研究のレポート | data/story/life_family.json・できごとのカード |
| it-anniv-card | アイテム 記念日のカード | data/story/life_family.json・できごとのカード |
| it-veg-basket | アイテム 親戚の野菜かご | data/story/life_family.json・できごとのカード |
| it-omamori | アイテム 家内安全のお守り | data/story/life_family.json・できごとのカード |
| it-4h-ribbon | アイテム 発表会のリボン | data/story/life_family.json・できごとのカード |
| it-thanks-letter | アイテム 親戚からの感謝の手紙 | data/story/life_family.json・できごとのカード |
| it-happi | アイテム 消防団のはっぴ | data/story/life_town.json・できごとのカード |
| it-camera | アイテム 防犯カメラ | data/story/life_town.json・できごとのカード |
| it-thanks-board | アイテム 自治会の感謝状 | data/story/life_town.json・できごとのカード |
| it-roster | アイテム 同窓会の名簿 | data/story/life_town.json・できごとのカード |
| it-lucky-gift | アイテム 福引の景品 | data/story/life_town.json・できごとのカード |
| it-veg-box | アイテム 近所からの野菜 | data/story/life_town.json・できごとのカード |
| it-meishi | 持ち物 議員の名刺 | data/story/life_town.json・できごとのカード |
| item-pp | プレゼントポイント（PP） | 交流・農場 |
| item-beast-guard | 獣害撃退セット | 農場（設備・贈り物・できごと） |
| item-welfare-pack | 福利厚生パック | 農場（設備・贈り物・できごと） |
| item-pp-big | プレゼントポイント（たくさん） | 農場 |
| item-hay-gift | 応援の良質乾草セット | 農場（設備・贈り物・できごと） |
| item-sexed-free | 性選別精液（記念品） | 農場（設備・贈り物・できごと） |

## 描き直し対象：4 できごとのカード（82枚）

| キー | 絵 | 出る画面 |
|---|---|---|
| moldy-bale | カビの生えたロール | data/story/news.json・できごとのカード |
| fert-bag | 肥料袋 | data/story/news.json・できごとのカード |
| bill | つけ払いの請求書 | data/story/life_family.json・できごとのカード |
| milk-bottle | 牛乳びん | data/story/news.json・できごとのカード |
| phones | スマホを見せ合う2人 | data/story/life_family.json・できごとのカード |
| bank-loan | 融資（銀行） | data/story/news.json・できごとのカード |
| staff-quit | 従業員が突然辞めた | 農場（設備・贈り物・できごと） |
| ev-veg | 近所からのおすそ分け | 農場（設備・贈り物・できごと） |
| ev-flat | パンクしたトラクター | 農場（設備・贈り物・できごと） |
| ev-ai-talk | 授精師さん | 農場（設備・贈り物・できごと） |
| ev-milk-good | 乳質検査の優良 | 農場（設備・贈り物・できごと） |
| ev-hay-gift | 乾草のおすそ分け | 農場（設備・贈り物・できごと） |
| ev-sunny-hay | 晴天の乾草づくり | 農場（設備・贈り物・できごと） |
| ev-rain | 長雨 | 農場（設備・贈り物・できごと） |
| ev-flicker | 瞬停 | 農場（設備・贈り物・できごと） |
| ev-snow-shovel | 雪かき | 農場（設備・贈り物・できごと） |
| ev-frozen-pipe | 凍った水道管 | 農場（設備・贈り物・できごと） |
| ev-firefly | ホタル | 農場（設備・贈り物・できごと） |
| ev-leaves | 落ち葉と排水溝 | 農場（設備・贈り物・できごと） |
| ev-nenga | 年賀状 | 農場（設備・贈り物・できごと） |
| ev-good-silage | よく発酵したサイレージ | 農場（設備・贈り物・できごと） |
| ev-mouse | 飼料庫のネズミ | 農場（設備・贈り物・できごと） |
| ev-flies | ハエ | 農場（設備・贈り物・できごと） |
| ev-kentei-visit | 牛群検定の検定員 | 農場（設備・贈り物・できごと） |
| ev-rainbow | 牧場の虹 | 農場（設備・贈り物・できごと） |
| ev-feed-notice | 飼料価格の改定 | 農場（設備・贈り物・できごと） |
| ev-sawdust | おがくずのトラック | 農場（設備・贈り物・できごと） |
| ev-cosmos | コスモス | 農場（設備・贈り物・できごと） |
| ev-straw | 稲わらと堆肥の交換 | 農場（設備・贈り物・できごと） |
| ev-spring-grass | 芽吹いた牧草 | 農場（設備・贈り物・できごと） |
| ev-bale | ラップ作業 | 農場（設備・贈り物・できごと） |
| ev-morning-mist | 朝もやの牛舎 | 農場（設備・贈り物・できごと） |
| ev-feed-sample | 飼料会社の試供品 | 農場（設備・贈り物・できごと） |
| ev-bukai | 酪農部会の会合 | 農場（設備・贈り物・できごと） |
| ev-typhoon-info | 台風の進路予想 | 農場（設備・贈り物・できごと） |
| cat-kankyo | 分野バッジ 堆肥・環境 | data/story/news.json・できごとのカード |
| news-ship | ニュース 輸入飼料の高騰 | data/story/news.json・できごとのカード |
| news-yen | ニュース 円安 | data/story/news.json・できごとのカード |
| news-oil | ニュース 燃油の値上がり | data/story/news.json・できごとのカード |
| news-parts | ニュース 部品が入らない | data/story/news.json・できごとのカード |
| news-rain | ニュース 長雨 | data/story/news.json・できごとのカード |
| news-dry | ニュース 日照り | data/story/news.json・できごとのカード |
| fam-reform | 家族がリフォームしたい | data/story/life_family.json・できごとのカード |
| land-broker | 土地を譲ってほしい不動産屋 | data/story/life_town.json・できごとのカード |
| fam-xmas | クリスマスプレゼント | data/story/life_family.json・できごとのカード |
| fam-otoshidama | お年玉 | data/story/life_family.json・できごとのカード |
| tr-breakdown | トラブル 機械の故障 | data/story/life_town.json・できごとのカード |
| tr-fuel-theft | トラブル 燃料の盗難 | data/story/life_town.json・できごとのカード |
| st-frost | ニュース 遅霜 | data/story/news.json・できごとのカード |
| st-volcano | ニュース 噴火・降灰 | data/story/news.json・できごとのカード |
| st-barn-fire | 牛舎の火災・小火 | data/story/news.json・できごとのカード |
| st-bear | ニュース クマの出没 | data/story/news.json・できごとのカード |
| st-road | 道路の計画 | data/story/news.json・できごとのカード |
| st-water-cut | 断水 | data/story/news.json・できごとのカード |
| st-megafarm | 大規模牧場の進出 | data/story/news.json・できごとのカード |
| st-milk-tv | テレビで牛乳が紹介される | data/story/news.json・できごとのカード |
| st-pets | 犬や猫を飼いたい | data/story/life_family.json・できごとのカード |
| st-super | 大型スーパー | data/story/life_town.json・できごとのカード |
| st-boundary | 土地の境界 | data/story/life_town.json・できごとのカード |
| st-fire-corps | 消防団 | data/story/life_town.json・できごとのカード |
| st-lend | 近所の貸し借り | data/story/life_town.json・できごとのカード |
| st-reunion | 同窓会 | data/story/life_town.json・できごとのカード |
| st-invest | 投資の勧誘 | data/story/life_town.json・できごとのカード |
| st-appliance | 家電が壊れる・雨漏り | data/story/life_town.json・できごとのカード |
| st2-plant-milk | ニュース 植物性ミルクが流行 | data/story/news.json・できごとのカード |
| st2-fire-call | 近所で火事、団員として出動 | data/story/life_town.json・できごとのカード |
| st3-abroad | 留学したい | data/story/life_family.json・できごとのカード |
| st3-treat | 自分へのごほうび | data/story/life_family.json・できごとのカード |
| st3-super-open | 大型スーパーが開店 | data/story/life_town.json・できごとのカード |
| fam-reform-f | 家族がリフォームしたい（女性） | できごとのカード |
| st3-treat-f | 自分へのごほうび（女性） | できごとのカード |
| tr-fat-gold | 共励会 最優秀賞のトロフィー | 農場（設備・贈り物・できごと） |
| tr-fat-bronze | 共励会 優良賞のリボン | 農場（設備・贈り物・できごと） |
| tr-fat-econ | 共励会 経済肥育賞のメダル | 農場（設備・贈り物・できごと） |
| st-farm-inspect | ニュース 飼養衛生管理の一斉点検 | data/story/news.json・できごとのカード |
| st-club | くらし 部活の遠征費・道具代 | data/story/life_family.json・できごとのカード |
| st-rebel | くらし 反抗期 | data/story/life_family.json・できごとのカード |
| st-souvenir | くらし 修学旅行のおみやげ | data/story/life_family.json・できごとのカード |
| st-leave-home | くらし 進学で家を出る | data/story/life_family.json・できごとのカード |
| st-onsen-ticket | アイテム 温泉の回数券 | data/story/life_town.json・できごとのカード |
| ev-patrol | できごと 獣害の一斉見回り | 農場（設備・贈り物・できごと） |
| ev-openday-rice | 公開デー記念 お米の袋 | 農場（設備・贈り物・できごと） |

## 描き直し対象：6 その他（25枚）

| キー | 絵 | 出る画面 |
|---|---|---|
| ail-nitrate | 症状：硝酸塩中毒 | data/care.json |
| sorghum | ソルガム | data/fertilizer.json・data/quiz_gen.json・聞かれた・聞かれた・学ぶ・雑草図鑑 |
| seed-bag | 種子袋 | 聞かれた |
| moisture | 水分計 | 聞かれた |
| tedder | テッダ | 機械図鑑 |
| seeder | 播種機 | 聞かれた |
| cat-shukaku | 分野バッジ 収穫・調製 | 学ぶ（クイズの分野ボタン） |
| cat-hinshu | 分野バッジ 品種 | 学ぶ（クイズの分野ボタン） |
| cat-sehi | 分野バッジ 施肥 | 学ぶ（クイズの分野ボタン） |
| cat-zasso | 分野バッジ 雑草・病害虫 | 学ぶ（クイズの分野ボタン） |
| cat-eiyo | 分野バッジ 栄養・給与 | 学ぶ（クイズの分野ボタン） |
| cat-seido | 分野バッジ 制度 | 学ぶ（クイズの分野ボタン） |
| streak-7 | 連続メダル 7日 | 農場（連続記録） |
| streak-30 | 連続メダル 30日 | 農場（連続記録） |
| streak-100 | 連続メダル 100日 | 農場（連続記録） |
| streak-365 | 連続メダル 365日 | 農場（連続記録） |
| cat-smart | 分野バッジ スマート畜産・繁殖 | 学ぶ（クイズの分野ボタン） |
| cat-hourei | 分野バッジ 法令 | 学ぶ（クイズの分野ボタン） |
| cat-chiiki | 分野バッジ 農地・道路・近所 | 学ぶ（クイズの分野ボタン） |
| cat-boki | 分野バッジ 農業簿記・経営分析 | 学ぶ（クイズの分野ボタン） |
| cat-keiei | 分野バッジ 経営計画・法人化 | 学ぶ（クイズの分野ボタン） |
| cat-eisei | 分野バッジ 飼養衛生管理 | 学ぶ（クイズの分野ボタン） |
| kentei-adv | 牛群検定 上級バッジ | 牛群検定 |
| qa-z06 | 聞かれた 稲WCSで雑草が多いとどうなる？ | 聞かれた |
| qa-s03 | 聞かれた 堆肥を入れたら化学肥料を減らせる？ | 聞かれた |

## 描き直し対象：7 未使用（描き直さない）（31枚）

| キー | 絵 | 出る画面 |
|---|---|---|
| mineral | 鉱塩 | 未使用（コードに見当たらない） |
| medicine | 注射器と薬びん | 未使用（コードに見当たらない） |
| forestrip | 前搾りカップ | 未使用（コードに見当たらない） |
| towel | 乳頭清拭のタオル | 未使用（コードに見当たらない） |
| dipcup | ディッピングカップ | 未使用（コードに見当たらない） |
| milker-unit | ミルカーユニット | 未使用（コードに見当たらない） |
| hay-fork | 乾草とフォーク | 未使用（コードに見当たらない） |
| wheelbarrow | 一輪車 | 未使用（コードに見当たらない） |
| thermometer | 体温計 | 未使用（コードに見当たらない） |
| ai-tech | 人工授精師 | 未使用（コードに見当たらない） |
| pennant | 優勝旗 | 未使用（コードに見当たらない） |
| banner | 横断幕（無地） | 未使用（コードに見当たらない） |
| transporter | 家畜運搬車 | 未使用（コードに見当たらない） |
| photo-frame | 記念写真の枠 | 未使用（コードに見当たらない） |
| calving-pen | 分娩房 | 未使用（コードに見当たらない） |
| tower | タワーサイロ | 未使用（コードに見当たらない） |
| feed-store | 飼料庫 | 未使用（コードに見当たらない） |
| office | 事務所 | 未使用（コードに見当たらない） |
| paddock | パドック | 未使用（コードに見当たらない） |
| bad-silage | 変敗サイレージ | 未使用（コードに見当たらない） |
| soil-test | 土壌採取と分析票 | 未使用（コードに見当たらない） |
| spreader | マニュアスプレッダ | 未使用（コードに見当たらない） |
| grab | ベールグラブ | 未使用（コードに見当たらない） |
| loader | ホイールローダ | 未使用（コードに見当たらない） |
| money-bag | 資金袋 | 未使用（コードに見当たらない） |
| stock-box | 飼料在庫の箱 | 未使用（コードに見当たらない） |
| mission | ミッション達成の印 | 未使用（コードに見当たらない） |
| chest | 宝箱（支援物資） | 未使用（コードに見当たらない） |
| yogurt | ヨーグルト | 未使用（コードに見当たらない） |
| icecream | アイスクリーム | 未使用（コードに見当たらない） |
| butter | バター | 未使用（コードに見当たらない） |

## Gemini の担当（触らない）

- Gemini（プロンプト発行済み・未着）：90枚（qa-s05、qa-s06、qa-h01、qa-h02、qa-h03、qa-h04、qa-h05、qa-k01、qa-k02、qa-k03、it-gf-onigiri、it-gf-cardほか）
- Gemini（人物）：202枚（vet、advisor、vetbag、helper、farmer-m、farmer-f、farmer-old、feeding、push-feed、handshake、tv-crew、festivalほか）
- Gemini（機械図鑑）：44枚（mc-plow、mc-rotary、mc-diskharrow、mc-powerharrow、mc-subsoiler、mc-roller、mc-manurespreader、mc-slurry、mc-limesower、mc-broadcaster、mc-sprayer、mc-cornplanterほか）
- Gemini（牛・家畜）：492枚（cow-calf-sick、cow-heifer-sick、cow-milker-sick、cow-preg-sick、cow-elite-sick、cow-calf-low、cow-heifer-low、cow-milker-low、cow-preg-low、cow-elite-low、cow-calf-happy、cow-heifer-happyほか）
- Gemini（雑草図鑑）：40枚（w-gishigishi、w-warunasubi、w-ichibi、w-arechiuri、wd-ichibi、wd-arechiuri、wd-warunasubi、wd-obutakusa、wd-ezonogishigishi、wd-kihamasuge、wd-chikarashiba、wd-shibamugiほか）
