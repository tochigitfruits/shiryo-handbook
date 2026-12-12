"""雑草図鑑のデータ data/weeds.json を作る（作り直しても同じ結果になる）。
入力:
  tools/facts/famic_forage_herbicide_2026-12-04.json … FAMIC 農薬登録情報（登録適用部・登録基本部）から、
      用途＝除草剤・作物名＝飼料用とうもろこし／ソルガム／牧草 の行を取り出したもの（値は NFKC 正規化済み）
  tools/facts/weeds.json … 草種（手書き）
  data/sources.json, data/qa.json, tools/assets_list.py … 出典・カード・絵のキーの確認用
除草剤の行は1行も変えずに写す。値が抽出ファイルと1文字でも違う、行数が違う、
対応表にない「適用病害虫雑草名」がある、知らない区分を使った草種がある、などのときは止まる。
使い方: python3 tools/build_weeds.py"""
import json, os, sys, unicodedata, collections

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
EXTRACT = os.path.join(HERE, 'facts', 'famic_forage_herbicide_2026-12-04.json')
WEEDS = os.path.join(HERE, 'facts', 'weeds.json')
OUT = os.path.join(ROOT, 'data', 'weeds.json')
NFKC = lambda s: unicodedata.normalize('NFKC', s)

CROPS = [  # 図鑑の作物 → FAMIC の作物名（稲WCSは登録データから判断できないので除草剤の表を出さない）
    {"id": "corn", "label": "とうもろこし", "famic": "飼料用とうもろこし", "icon": "🌽"},
    {"id": "sorghum", "label": "ソルガム", "famic": "ソルガム", "icon": "🌾"},
    {"id": "grass", "label": "牧草・草地", "famic": "牧草", "icon": "🌱"},
    {"id": "wcs", "label": "稲WCS・飼料用米", "famic": None, "icon": "🌾"},
]
REG_FIELDS = ['登録番号', '用途', '農薬の種類', '農薬の名称', '登録を有する者の略称', '作物名', '適用場所', '適用病害虫雑草名', '使用目的',
              '希釈倍数使用量', '散布液量', '使用時期', '本剤の使用回数', '使用方法', 'くん蒸時間', 'くん蒸温度', '適用土壌', '適用地帯名',
              '適用農薬名', '混合数'] + [f'有効成分{c}を含む農薬の総使用回数' for c in '①②③④⑤']
BASIC_FIELDS = ['登録番号', '農薬の種類', '農薬の名称', '登録を有する者の名称', '有効成分', '総使用回数における有効成分', '濃度', '混合数', '用途', '剤型名', '登録年月日']

# 「適用病害虫雑草名」の読み方（抽出に出てくる値をすべて列挙する。ない値が出たら止まる）
#  kind=name … 雑草（属・科）の名前で登録 → weeds の草種と famgrp の科に「名前で登録がある剤」として出す
#  kind=kubun … 雑草の区分で登録 → 草種の 生活型(life)・型(type)・科グループ(famgrp) で当てはめる。clauses のどれかに合えば対象
#  kind=none … どの草種にも出さない
#  型(type)：区分が「〜イネ科」→イネ科、「〜広葉」→広葉、カヤツリグサ科→カヤツリ、シダ・木本→シダ木本（区分の登録には含めない）
ALL3 = ['イネ科', '広葉', 'カヤツリ']
CAT = {
    '一年生雑草': {"kind": "kubun", "clauses": [{"life": ["一年生"], "type": ALL3}]},
    '一年生及び多年生雑草': {"kind": "kubun", "clauses": [{"life": ["一年生", "多年生"], "type": ALL3}]},
    '多年生雑草': {"kind": "kubun", "clauses": [{"life": ["多年生"], "type": ALL3}]},
    '一年生雑草(イネ科を除く)': {"kind": "kubun", "clauses": [{"life": ["一年生"], "type": ALL3, "exclude": ["イネ科"]}]},
    '一年生イネ科雑草': {"kind": "kubun", "clauses": [{"life": ["一年生"], "type": ["イネ科"]}]},
    '一年生広葉雑草': {"kind": "kubun", "clauses": [{"life": ["一年生"], "type": ["広葉"]}]},
    '多年生イネ科雑草': {"kind": "kubun", "clauses": [{"life": ["多年生"], "type": ["イネ科"]}]},
    '一年生雑草(アカザ科・アブラナ科・タデ科を除く)': {"kind": "kubun", "clauses": [{"life": ["一年生"], "type": ALL3, "exclude": ["アカザ科", "アブラナ科", "タデ科"]}]},
    '畑地一年生雑草(アカザ科・アブラナ科・タデ科を除く)': {"kind": "kubun", "clauses": [{"life": ["一年生"], "type": ALL3, "exclude": ["アカザ科", "アブラナ科", "タデ科"]}]},
    '一年生雑草及び多年生イネ科雑草': {"kind": "kubun", "clauses": [{"life": ["一年生"], "type": ALL3}, {"life": ["多年生"], "type": ["イネ科"]}]},
    '一年生及び多年生広葉雑草': {"kind": "kubun", "clauses": [{"life": ["一年生", "多年生"], "type": ["広葉"]}]},
    'イチビ': {"kind": "name", "weeds": ["ichibi"]},
    'ギシギシ類': {"kind": "name", "weeds": ["ezonogishigishi"]},
    'ギシギシ': {"kind": "name", "weeds": ["ezonogishigishi"], "note": "登録上の雑草名は「ギシギシ」です。エゾノギシギシなどほかのギシギシ類に使えるかは、ラベルで確認してください。"},
    'ギシギシ類及びキク科の雑草': {"kind": "name", "weeds": ["ezonogishigishi"], "famgrp": ["キク科"]},
    'キクイモ': {"kind": "name", "weeds": ["kikuimo"]},
    'ワラビ': {"kind": "name", "weeds": ["warabi"]},
    'リードカナリーグラス': {"kind": "name", "weeds": ["reedcanary"]},
    '雑かん木': {"kind": "none", "note": "木本（かん木）が対象の登録です。この図鑑の草種には当てはめていません。"},
}
TYPE_OF = {'一年生イネ科': 'イネ科', '多年生イネ科': 'イネ科', '一年生広葉': '広葉', '多年生広葉': '広葉', 'カヤツリグサ科': 'カヤツリ', 'シダ・木本': 'シダ木本'}
SRC_GENERAL = '一般的な形態の記述'


def fail(msg):
    print('NG:', msg); sys.exit(1)


def load(p):
    with open(p, encoding='utf-8') as f: return json.load(f)


def covers(cat, w):
    """区分の登録（kind=kubun）が草種 w に当てはまるか"""
    t = TYPE_OF[w['kubun']]
    for c in cat['clauses']:
        if w['life'] in c['life'] and t in c['type'] and not (w.get('famgrp') and w['famgrp'] in c.get('exclude', [])):
            return True
    return False


def names(cat, w):
    """名前の登録（kind=name）が草種 w を名指ししているか"""
    return w['id'] in cat.get('weeds', []) or bool(w.get('famgrp') and w['famgrp'] in cat.get('famgrp', []))


def build():
    ex = load(EXTRACT); fw = load(WEEDS)
    sources = {s['id'] for s in load(os.path.join(ROOT, 'data', 'sources.json'))['sources']}
    cards = {c['id'] for c in load(os.path.join(ROOT, 'data', 'qa.json'))['cards']}
    sys.path.insert(0, HERE)
    from assets_list import L
    asset_keys = {k for k, _, _ in L}
    H = ex['header']; regs = ex['regs']; basic = ex['basic']

    # ---- 抽出ファイル自体の点検 ----
    if len(regs) != H['counts']['regs'] or len(basic) != H['counts']['basic']: fail('抽出ファイルの行数がヘッダーと違う')
    for r in regs:
        if list(r.keys()) != REG_FIELDS: fail(f'適用部の列が想定と違う: {r.get("登録番号")}')
        if any(NFKC(v) != v for v in r.values()): fail(f'NFKC 正規化されていない値: {r["登録番号"]}')
        if r['用途'] != '除草剤' or r['作物名'] not in {c['famic'] for c in CROPS if c['famic']}: fail(f'対象外の行: {r["登録番号"]}')
    for b in basic:
        if list(b.keys()) != BASIC_FIELDS: fail('基本部の列が想定と違う')

    # ---- 製品（登録番号ごと）：基本部の有効成分は、ファイルの並び順＝①②③… ----
    prod = collections.OrderedDict()
    for b in basic:
        p = prod.setdefault(b['登録番号'], {k: b[k] for k in ['登録番号', '農薬の種類', '農薬の名称', '登録を有する者の名称', '混合数', '用途', '剤型名', '登録年月日']} | {"ingr": []})
        for k in ['農薬の種類', '農薬の名称', '登録を有する者の名称', '混合数', '剤型名', '登録年月日']:
            if p[k] != b[k]: fail(f'基本部の同じ登録番号で値が違う: {b["登録番号"]} {k}')
        p['ingr'].append({k: b[k] for k in ['有効成分', '総使用回数における有効成分', '濃度']})
    for no, p in prod.items():
        if int(p['混合数']) != len(p['ingr']): fail(f'混合数と有効成分の数が違う: {no}')
    for r in regs:
        p = prod.get(r['登録番号'])
        if not p: fail(f'基本部にない登録番号: {r["登録番号"]}')
        if (r['農薬の名称'], r['農薬の種類'], r['混合数']) != (p['農薬の名称'], p['農薬の種類'], p['混合数']): fail(f'適用部と基本部で名称・種類・混合数が違う: {r["登録番号"]}')
        for i, c in enumerate('①②③④⑤'):
            v = r[f'有効成分{c}を含む農薬の総使用回数']
            if v and i >= len(p['ingr']): fail(f'有効成分{c}の総使用回数があるのに基本部に成分がない: {r["登録番号"]}')

    # ---- 適用病害虫雑草名の対応表 ----
    vals = sorted({r['適用病害虫雑草名'] for r in regs})
    miss = [v for v in vals if v not in CAT]
    if miss: fail(f'対応表にない適用病害虫雑草名: {miss}')
    unused = [k for k in CAT if k not in vals]
    if unused: print('（参考）抽出に出てこない対応表の値:', unused)

    # ---- 草種の点検 ----
    W = fw['weeds']; ids = [w['id'] for w in W]
    if len(ids) != len(set(ids)): fail('草種 id の重複')
    crop_ids = [c['id'] for c in CROPS]
    for w in W:
        for k in ['id', 'name', 'alt', 'sci', 'fam', 'famgrp', 'life', 'kubun', 'crops', 'look', 'grow', 'ctrl', 'cards']:
            if k not in w: fail(f'{w.get("id")}: {k} がない')
        if w['kubun'] not in fw['kubun'] or w['kubun'] not in TYPE_OF: fail(f'{w["id"]}: 知らない区分 {w["kubun"]}')
        if w['famgrp'] is not None and w['famgrp'] not in fw['famgrp']: fail(f'{w["id"]}: 知らない科グループ {w["famgrp"]}')
        if w['life'] not in ('一年生', '多年生'): fail(f'{w["id"]}: 生活型は一年生か多年生')
        if not w['crops'] or any(c not in crop_ids for c in w['crops']): fail(f'{w["id"]}: 知らない作物')
        if not 3 <= len(w['look']) <= 5: fail(f'{w["id"]}: 見分け方は3〜5点')
        if 'wd-' + w['id'] not in asset_keys: fail(f'{w["id"]}: 絵のキー wd-{w["id"]} が assets_list.py にない')
        for it in w['grow'] + w['ctrl']:
            if it['src'] == SRC_GENERAL: continue
            if not isinstance(it['src'], list) or not it['src']: fail(f'{w["id"]}: 出典がない記述 {it["t"]}')
            for s in it['src']:
                if s['id'] not in sources: fail(f'{w["id"]}: 知らない出典 {s["id"]}')
        for c in w['cards']:
            if c not in cards: fail(f'{w["id"]}: 知らないカード {c}')
    for k, c in CAT.items():
        for wid in c.get('weeds', []):
            if wid not in ids: fail(f'対応表 {k}: 知らない草種 {wid}')

    # ---- 当てはめ：草種ごと・作物ごとに、名前で登録がある行 → 区分で登録がある行 ----
    famic_of = {c['id']: c['famic'] for c in CROPS}
    match = {}
    reached = set()
    for w in W:
        m = {}
        for cid in w['crops']:
            if not famic_of[cid]: continue
            rows = [i for i, r in enumerate(regs) if r['作物名'] == famic_of[cid]]
            nm = [i for i in rows if CAT[regs[i]['適用病害虫雑草名']]['kind'] == 'name' and names(CAT[regs[i]['適用病害虫雑草名']], w)]
            kb = [i for i in rows if CAT[regs[i]['適用病害虫雑草名']]['kind'] == 'kubun' and covers(CAT[regs[i]['適用病害虫雑草名']], w)]
            m[cid] = {"name": nm, "cat": kb}
            reached.update(nm)
        match[w['id']] = m
    for i, r in enumerate(regs):   # 名前の登録は、どれかの草種のページに必ず出す
        if CAT[r['適用病害虫雑草名']]['kind'] == 'name' and i not in reached: fail(f'名前の登録がどの草種のページにも出ない: 行{i} {r["農薬の名称"]} {r["適用病害虫雑草名"]} {r["作物名"]}')

    catmap = [{"name": v, "n": sum(1 for r in regs if r['適用病害虫雑草名'] == v), **CAT[v],
               "weedsHit": sorted({w['id'] for w in W if (CAT[v]['kind'] == 'name' and names(CAT[v], w)) or (CAT[v]['kind'] == 'kubun' and covers(CAT[v], w))}, key=ids.index)} for v in vals]

    out = {"note": "tools/build_weeds.py が作る。手で直さない。除草剤の行（regs）は FAMIC 農薬登録情報の抽出をそのまま写したもの。",
           "header": H, "crops": CROPS, "kubun": fw['kubun'], "catmap": catmap,
           "regs": regs, "products": prod, "weeds": W, "match": match}
    with open(OUT, 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False, indent=1)
    validate(ex)
    by = collections.Counter(r['作物名'] for r in regs)
    print(f'OK data/weeds.json：草種 {len(W)}、除草剤の行 {len(regs)}（' + '・'.join(f'{k} {v}' for k, v in by.items()) + f'）、製品 {len(prod)}')


def validate(ex):
    """書き出した data/weeds.json を読み直し、除草剤の行が抽出ファイルとバイト単位で同じかを確かめる"""
    d = load(OUT); H = ex['header']
    if d['header'] != H: fail('ヘッダーが抽出ファイルと違う')
    if len(d['regs']) != len(ex['regs']) or len(d['regs']) != H['counts']['regs']: fail('除草剤の行数が抽出ファイルと違う')
    for i, (a, b) in enumerate(zip(d['regs'], ex['regs'])):
        if list(a.keys()) != list(b.keys()): fail(f'行{i}: 列が違う')
        for k in a:
            if NFKC(a[k]).encode('utf-8') != NFKC(b[k]).encode('utf-8') or a[k] != b[k]: fail(f'行{i} {k}: 値が抽出ファイルと違う')
    if sorted(json.dumps(r, ensure_ascii=False, sort_keys=True) for r in d['regs']) != sorted(json.dumps(r, ensure_ascii=False, sort_keys=True) for r in ex['regs']): fail('行の集合が違う')
    by = collections.Counter(r['作物名'] for r in d['regs'])
    if dict(by) != H['counts']['regsByCrop']: fail('作物ごとの行数がヘッダーと違う')
    if len(d['products']) != H['counts']['products']: fail('製品数がヘッダーと違う')
    bas = [dict({'登録番号': no, '農薬の種類': p['農薬の種類'], '農薬の名称': p['農薬の名称'], '登録を有する者の名称': p['登録を有する者の名称']}, **g, 混合数=p['混合数'], 用途=p['用途'], 剤型名=p['剤型名'], 登録年月日=p['登録年月日']) for no, p in d['products'].items() for g in p['ingr']]
    key = lambda r: json.dumps({k: r[k] for k in BASIC_FIELDS}, ensure_ascii=False, sort_keys=True)
    if [key(r) for r in bas] != [key(r) for r in ex['basic']]: fail('基本部（有効成分・濃度）が抽出ファイルと違う')
    kub = set(d['kubun'])
    for w in d['weeds']:
        if w['kubun'] not in kub: fail(f'{w["id"]}: 知らない区分')
    for wid, m in d['match'].items():
        for cid, x in m.items():
            for i in x['name'] + x['cat']:
                if not 0 <= i < len(d['regs']): fail('当てはめの行番号が範囲外')


if __name__ == '__main__':
    build()
