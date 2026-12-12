#!/usr/bin/env python3
"""ニュース・暮らしのできごと（story）の内容を検査して、data/story.json にまとめる。

使い方:  python3 tools/build_story.py [--src data/story] [--out data/story.json] [--check]
  --check  検査だけして書き出さない

読むもの: data/story/news.json, life_family.json, life_town.json（無いファイルは飛ばす）
          形は { "events": [...], "tests": {...}, "items": [...] }
書くもの: data/story.json = { cfg, events, tests, items }
cfg（出る頻度・やる気などの数値）はこのスクリプトの CFG から書く。調整はここで行う。
エラーは「ファイル・ID・理由」をすべて並べて、非0で終わる。仕様は STORY_DESIGN.md。
"""
import argparse
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ['news.json', 'life_family.json', 'life_town.json']

# ---- 出る頻度・やる気などの数値（STORY_DESIGN.md「出る頻度」「やる気」） ----
CFG = {
    # 365日回した目安（2026-12-11・見本データ）：30日あたりニュース2.3・暮らし1.8・既存のできごと6.5（story なしは9.3）
    'news': {'gap': 6, 'p': 0.2, 'max': 2, 'lv': 2, 'cool': 60, 'chainDelay': [3, 6]},
    'life': {'gap': 5, 'p': 0.16, 'start': 8, 'cool': 60},
    'unseen': 3,                     # まだ見ていないものの重み倍率
    'nextDelay': [3, 8],             # result.next が起きるまでのお世話日数
    'mood': {
        'start': 60, 'rest': 55, 'drift': 1,
        'streakN': 5, 'streakUp': 2, 'streakDay': 6,
        'calf': 4, 'death': -10, 'ail': -1, 'slowMachine': -1,   # slowMachine：規模に対して小さすぎる機械で作業した日（お世話1日に1回まで）
        'cut': [20, 40, 60, 80],
        'labels': ['とても低い', '低い', 'ふつう', '高い', 'とても高い'],
        'emoji': ['😫', '😟', '🙂', '😊', '😄'],
        'milk': [0.95, 0.98, 1, 1.01, 1.03],
        'acc': [2, 1.4, 1, 1, 1],
    },
    'relax': {
        'onsen': {'label': '近所の温泉', 'emoji': '♨️', 'costLv': 2, 'mood': 8, 'every': 7},
        'trip': {'label': '旅行', 'emoji': '🧳', 'costLv': 6, 'away': 2, 'mood': 25, 'every': 30},
        'izakaya': {'label': '飲み会', 'emoji': '🍶', 'costLv': 3, 'every': 10, 'ev': 'l-izakaya', 'mood': 5},
    },
    'selfSickMilk': 0.92,            # 自分が体調を崩している間の乳量（お世話の効果が落ちる）
    'accExisting': ['machine', 'escape', 'mini-calf-escape', 'mini-flat'],   # 既存のできごとのうち事故系（やる気で重みが変わる）
    'logMax': 80,
}

NEWS_CATS = {'world', 'industry', 'policy', 'weather', 'local', 'tech', 'disaster', 'money'}
LIFE_CATS = {'child', 'spouse', 'parents', 'neighbor', 'money', 'joy', 'trouble', 'politics', 'town', 'self'}
TAGS = {'scam', 'debt', 'accident', 'disaster', 'health', 'scandal', 'theft'}
FARM_EFF = {'contrib', 'lp', 'lpLv', 'fam', 'gw', 'feedPrice', 'milkPrice', 'milk', 'rough', 'conc', 'roughQ', 'fieldQ', 'helperDays', 'coat', 'hoof'}
STORY_EFF = {'takeItem', 'mood', 'item', 'items', 'flag', 'unflag', 'fuel', 'shopPrice', 'subsidy', 'calfPrice', 'helperOff', 'ail', 'selfSick'}
MULT_DAYS = {'feedPrice', 'milk', 'fuel', 'shopPrice', 'subsidy', 'calfPrice'}
COND_KEYS = {'m', 'needLv', 'need', 'needFlag', 'notFlag', 'once', 'cool', 'famMin', 'famMax', 'moodMin', 'moodMax', 'needChild', 'hidden', 'needItem', 'acc'}
# 結果を匂わせる表示：「+5」「−3」「＋10」「LP」
HINT = re.compile(r'[+＋\-−－]\s*[0-9０-９]|LP|ＬＰ', re.I)


class Errs:
    def __init__(self):
        self.list = []
        self.warn = []

    def add(self, file, id_, why):
        self.list.append((file, id_ or '-', why))

    def w(self, file, id_, why):
        self.warn.append((file, id_ or '-', why))


def num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def check_delay(v):
    if v == 0 or (num(v) and v >= 0):
        return True
    return isinstance(v, list) and len(v) == 2 and all(num(a) and a >= 0 for a in v) and v[0] <= v[1]


def check_eff(E, file, id_, eff, where, refs):
    if eff is None:
        return
    if not isinstance(eff, dict):
        E.add(file, id_, f'{where}: eff はオブジェクトにしてください')
        return
    for k, v in eff.items():
        if k not in FARM_EFF and k not in STORY_EFF:
            E.add(file, id_, f'{where}: eff に知らない語「{k}」があります')
            continue
        if k in MULT_DAYS:
            if k == 'milkPrice':
                continue
            if not (isinstance(v, list) and len(v) == 2 and num(v[0]) and v[0] > 0 and num(v[1]) and v[1] > 0):
                E.add(file, id_, f'{where}: {k} は [倍率, 日数] にしてください')
        elif k == 'milkPrice':
            if not (num(v) and v > 0):
                E.add(file, id_, f'{where}: milkPrice は倍率（数）にしてください')
        elif k in ('item', 'takeItem'):
            if not isinstance(v, str):
                E.add(file, id_, f'{where}: item はIDの文字列にしてください')
            else:
                refs.append(('item', v, file, id_, where))
        elif k == 'items':
            if not (isinstance(v, list) and all(isinstance(x, str) for x in v)):
                E.add(file, id_, f'{where}: items はIDの配列にしてください')
            else:
                for x in v:
                    refs.append(('item', x, file, id_, where))
        elif k in ('flag', 'unflag'):
            if not (isinstance(v, str) or (isinstance(v, list) and all(isinstance(x, str) for x in v))):
                E.add(file, id_, f'{where}: {k} は文字列（または文字列の配列）にしてください')
        elif k == 'ail':
            if v is not True:
                E.add(file, id_, f'{where}: ail は true にしてください')
        elif k in ('helperOff', 'selfSick', 'helperDays'):
            if not (num(v) and v > 0):
                E.add(file, id_, f'{where}: {k} は正の日数にしてください')
        else:
            if not num(v):
                E.add(file, id_, f'{where}: {k} は数にしてください')


def check_cond(E, file, id_, obj, where, refs):
    if 'm' in obj and not (isinstance(obj['m'], list) and obj['m'] and all(isinstance(x, int) and 1 <= x <= 12 for x in obj['m'])):
        E.add(file, id_, f'{where}: m は 1〜12 の配列にしてください')
    for k in ('need', 'needFac', 'ifFac'):
        if k in obj:
            for x in (obj[k] if isinstance(obj[k], list) else [obj[k]]):
                refs.append(('fac', x, file, id_, where))
    if 'needItem' in obj:
        refs.append(('item', obj['needItem'], file, id_, where))
    for k in ('needLv', 'cool', 'famMin', 'famMax', 'moodMin', 'moodMax'):
        if k in obj and not num(obj[k]):
            E.add(file, id_, f'{where}: {k} は数にしてください')


def check_cost(E, file, id_, o, where):
    for k in ('cost', 'costLv'):
        if k in o and not (num(o[k]) and o[k] >= 0):
            E.add(file, id_, f'{where}: {k} は0以上の数にしてください')


def check_label(E, file, id_, label, where):
    if not isinstance(label, str) or not label.strip():
        E.add(file, id_, f'{where}: label がありません')
    elif HINT.search(label):
        E.add(file, id_, f'{where}: label「{label}」に結果を匂わせる表示（+/−の数値・LP）があります')


def check_news(E, file, e, refs):
    id_ = e['id']
    preps = e.get('preps')
    if not (isinstance(preps, list) and 2 <= len(preps) <= 4):
        E.add(file, id_, 'preps は2〜4個にしてください')
        preps = preps if isinstance(preps, list) else []
    elif preps[-1].get('id') != 'wait':
        E.add(file, id_, 'preps の最後は何もしない選択（id:"wait"）にしてください')
    pids = set()
    for i, p in enumerate(preps):
        w = f'preps[{i}]'
        if not isinstance(p, dict) or not p.get('id'):
            E.add(file, id_, f'{w}: id がありません')
            continue
        if p['id'] in pids:
            E.add(file, id_, f'{w}: id「{p["id"]}」が重複しています')
        pids.add(p['id'])
        check_label(E, file, id_, p.get('label'), w)
        check_cost(E, file, id_, p, w)
        check_eff(E, file, id_, p.get('eff'), w, refs)
        check_cond(E, file, id_, p, w, refs)
        if 'test' in p:
            refs.append(('test', p['test'], file, id_, w))
        if p.get('id') == 'wait' and (p.get('cost') or p.get('costLv') or p.get('needFac') or p.get('needItem') or p.get('test')):
            E.add(file, id_, f'{w}: wait には費用・条件・テストを付けないでください')
    h = e.get('hit')
    if not (num(h) and 0 < h < 1):
        E.add(file, id_, 'hit は 0〜1 の確率にしてください（目安0.6〜0.9）')
    if not check_delay(e.get('lead')) or e.get('lead') in (None, 0):
        E.add(file, id_, 'lead は [最短, 最長]（お世話日数）にしてください')
    oc = e.get('outcome')
    if not isinstance(oc, dict):
        E.add(file, id_, 'outcome がありません')
        return
    for k in ('hit', 'miss'):
        o = oc.get(k)
        if not isinstance(o, dict):
            E.add(file, id_, f'outcome.{k} がありません')
            continue
        if not o.get('text'):
            E.add(file, id_, f'outcome.{k}.text がありません')
        check_eff(E, file, id_, o.get('eff'), f'outcome.{k}', refs)
        if 'tag' in o and o['tag'] not in TAGS:
            E.add(file, id_, f'outcome.{k}: tag「{o["tag"]}」は使えません')
        for pk, v in (o.get('byPrep') or {}).items():
            if pk not in pids:
                E.add(file, id_, f'outcome.{k}.byPrep: 備え「{pk}」が preps にありません')
            if not isinstance(v, dict) or not v.get('text'):
                E.add(file, id_, f'outcome.{k}.byPrep.{pk}: text がありません')
            else:
                check_eff(E, file, id_, v.get('eff'), f'outcome.{k}.byPrep.{pk}', refs)
                if 'tag' in v and v['tag'] not in TAGS:
                    E.add(file, id_, f'outcome.{k}.byPrep.{pk}: tag「{v["tag"]}」は使えません')
        for fk, v in (o.get('byFac') or {}).items():
            refs.append(('fac', fk, file, id_, f'outcome.{k}.byFac'))
            if not isinstance(v, dict) or not v.get('text'):
                E.add(file, id_, f'outcome.{k}.byFac.{fk}: text がありません')
            else:
                check_eff(E, file, id_, v.get('eff'), f'outcome.{k}.byFac.{fk}', refs)
    ch = e.get('chain')
    if ch is not None:
        if isinstance(ch, str):
            refs.append(('event', ch, file, id_, 'chain'))
        elif isinstance(ch, dict):
            for k, v in ch.items():
                if k not in ('hit', 'miss'):
                    E.add(file, id_, f'chain のキー「{k}」は hit / miss にしてください')
                refs.append(('event', v, file, id_, f'chain.{k}'))
        else:
            E.add(file, id_, 'chain はIDか {hit,miss} にしてください')


def check_life(E, file, e, refs):
    id_ = e['id']
    chs = e.get('choices')
    if not (isinstance(chs, list) and (1 if e.get('hidden') else 2) <= len(chs) <= (5 if e.get('hidden') else 4)):
        E.add(file, id_, 'choices は2〜4個にしてください')
        chs = chs if isinstance(chs, list) else []
    cids = set()
    for i, c in enumerate(chs):
        w = f'choices[{i}]'
        if not isinstance(c, dict) or not c.get('id'):
            E.add(file, id_, f'{w}: id がありません')
            continue
        w = f'choices.{c["id"]}'
        if c['id'] in cids:
            E.add(file, id_, f'{w}: id が重複しています')
        cids.add(c['id'])
        check_label(E, file, id_, c.get('label'), w)
        check_cost(E, file, id_, c, w)
        check_eff(E, file, id_, c.get('eff'), w, refs)
        check_cond(E, file, id_, c, w, refs)
        if 'away' in c and not (isinstance(c['away'], int) and c['away'] > 0):
            E.add(file, id_, f'{w}: away は正の整数（日数）にしてください')
        if 'test' in c:
            refs.append(('test', c['test'], file, id_, w))
        if 'then' in c:
            refs.append(('then', c['then'], file, id_, w))
        rs = c.get('results')
        if rs is None and 'then' not in c:
            E.add(file, id_, f'{w}: results か then が必要です')
        if rs is not None:
            if not (isinstance(rs, list) and rs):
                E.add(file, id_, f'{w}: results は1つ以上の配列にしてください')
                continue
            for j, r in enumerate(rs):
                rw = f'{w}.results[{j}]'
                if not isinstance(r, dict):
                    E.add(file, id_, f'{rw}: オブジェクトにしてください')
                    continue
                if not (num(r.get('p')) and r['p'] > 0):
                    E.add(file, id_, f'{rw}: p は0より大きい数にしてください')
                if not check_delay(r.get('delay', 0)):
                    E.add(file, id_, f'{rw}: delay は 0 か [最短, 最長] にしてください')
                if not r.get('text'):
                    E.add(file, id_, f'{rw}: text がありません')
                check_eff(E, file, id_, r.get('eff'), rw, refs)
                if 'if' in r:
                    if r['if'] not in ('pass', 'fail'):
                        E.add(file, id_, f'{rw}: if は "pass" か "fail" にしてください')
                    elif 'test' not in c and not e.get('hidden'):
                        E.add(file, id_, f'{rw}: if を使うには、その選択に test が必要です')
                if 'tag' in r and r['tag'] not in TAGS:
                    E.add(file, id_, f'{rw}: tag「{r["tag"]}」は使えません')
                if 'ifFac' in r:
                    refs.append(('fac', r['ifFac'], file, id_, rw))
                if 'next' in r:
                    refs.append(('event', r['next'], file, id_, f'{rw}.next'))


def check_test(E, file, tid, t, qcats):
    if not isinstance(t, dict):
        E.add(file, tid, 'テストはオブジェクトにしてください')
        return
    if not t.get('title'):
        E.add(file, tid, 'title がありません')
    pick, pas = t.get('pick'), t.get('pass')
    if not (isinstance(pick, int) and pick > 0):
        E.add(file, tid, 'pick は正の整数にしてください')
        pick = None
    if not (isinstance(pas, int) and pas > 0 and (pick is None or pas <= pick)):
        E.add(file, tid, 'pass は 1〜pick の整数にしてください')
    if 'cat' in t:
        if t['cat'] not in qcats:
            E.add(file, tid, f'cat「{t["cat"]}」は既存クイズの分野にありません')
        return
    qs = t.get('qs')
    if not isinstance(qs, list) or not qs:
        E.add(file, tid, 'qs（問題）か cat（既存クイズの分野）が必要です')
        return
    if pick and len(qs) < pick:
        E.add(file, tid, f'qs が {len(qs)} 問で、pick（{pick}）より少ないです')
    elif pick and len(qs) < pick * 2:
        E.w(file, tid, f'qs は pick の2倍以上が目安です（{len(qs)}問 / pick {pick}）')
    for i, q in enumerate(qs):
        w = f'qs[{i}]'
        if not isinstance(q, dict) or not q.get('q'):
            E.add(file, tid, f'{w}: q（問題文）がありません')
            continue
        c = q.get('c')
        if not (isinstance(c, list) and len(c) == 4 and all(isinstance(x, str) and x for x in c)):
            E.add(file, tid, f'{w}: c は4つの選択肢にしてください')
            continue
        if not (isinstance(q.get('a'), int) and 0 <= q['a'] < 4):
            E.add(file, tid, f'{w}: a は 0〜3 にしてください')
        if not q.get('ex'):
            E.add(file, tid, f'{w}: ex（解説）がありません')
        if len(set(c)) != 4:
            E.add(file, tid, f'{w}: 選択肢が重複しています')


def check_item(E, file, it):
    id_ = it.get('id')
    if not it.get('label'):
        E.add(file, id_, 'label がありません')
    if not it.get('emoji'):
        E.add(file, id_, 'emoji がありません（絵が未着のときに使います）')
    u = it.get('use')
    if u not in ('guard', 'manual', 'keep', 'ask'):
        E.add(file, id_, 'use は guard / manual / keep / ask にしてください')
    if u == 'ask' and not it.get('ev'):
        E.add(file, id_, 'ask のアイテムには ev（開く出来事の id）が必要です')
    if u == 'guard' and it.get('guard') not in TAGS:
        E.add(file, id_, f'guard には tag（{"/".join(sorted(TAGS))}）を書いてください')
    if u == 'manual' and not isinstance(it.get('eff'), dict):
        E.add(file, id_, 'manual のアイテムには eff が必要です')


def load_json(path):
    try:
        with open(path, encoding='utf-8') as fp:
            return json.load(fp)
    except FileNotFoundError:
        return None


def build(src, out_path, check_only=False):
    E = Errs()
    farm = load_json(os.path.join(ROOT, 'data', 'farm.json')) or {}
    farm_items = {x['id'] for x in farm.get('items', [])}
    fac_ids = {x['id'] for x in farm.get('shop', [])}
    qcats = set()
    for nm in ('quiz.json', 'quiz_gen.json', 'quiz_ext.json'):
        d = load_json(os.path.join(ROOT, 'data', nm)) or {}
        qcats |= {q.get('cat') for q in d.get('items', [])}
        qcats |= {c.get('id') for c in d.get('cats', [])}
    qcats.discard(None)

    events, tests, items = [], {}, []
    where = {}
    refs = []
    for nm in FILES:
        p = os.path.join(src, nm)
        if not os.path.exists(p):
            continue
        try:
            with open(p, encoding='utf-8') as fp:
                d = json.load(fp)
        except json.JSONDecodeError as ex:
            E.add(nm, '-', f'JSONとして読めません（{ex.msg}・{ex.lineno}行目）')
            continue
        if not isinstance(d, dict):
            E.add(nm, '-', '{ "events": [...], "tests": {...}, "items": [...] } の形にしてください')
            continue
        for e in d.get('events', []) or []:
            if not isinstance(e, dict) or not isinstance(e.get('id'), str) or not e['id']:
                E.add(nm, '-', 'id のないできごとがあります')
                continue
            if e['id'] in where:
                E.add(nm, e['id'], f'IDが重複しています（{where[e["id"]]} にもあります）')
                continue
            where[e['id']] = nm
            events.append((nm, e))
        for tid, t in (d.get('tests') or {}).items():
            if tid in tests:
                E.add(nm, tid, f'テストIDが重複しています（{tests[tid][0]} にもあります）')
                continue
            tests[tid] = (nm, t)
        for it in d.get('items', []) or []:
            if not isinstance(it, dict) or not it.get('id'):
                E.add(nm, '-', 'id のないアイテムがあります')
                continue
            if any(x[1]['id'] == it['id'] for x in items):
                E.add(nm, it['id'], 'アイテムIDが重複しています')
                continue
            if it['id'] in farm_items:
                E.add(nm, it['id'], 'アイテムIDが data/farm.json の items と重なっています')
            items.append((nm, it))

    ev_ids = {e['id']: e for _, e in events}
    item_ids = {it['id'] for _, it in items} | farm_items
    flags_set = set()

    def collect_flags(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == 'flag':
                    flags_set.update(v if isinstance(v, list) else [v])
                collect_flags(v)
        elif isinstance(o, list):
            for v in o:
                collect_flags(v)

    for nm, e in events:
        id_ = e['id']
        collect_flags(e)
        k = e.get('kind')
        if k not in ('news', 'life'):
            E.add(nm, id_, 'kind は "news" か "life" にしてください')
            continue
        for f_ in ('title', 'text', 'cat'):
            if not e.get(f_):
                E.add(nm, id_, f'{f_} がありません')
        if not e.get('emoji'):
            E.w(nm, id_, 'emoji がありません（絵が未着の間は分野ごとの絵文字で出します）')
        cats = NEWS_CATS if k == 'news' else LIFE_CATS
        if e.get('cat') and e['cat'] not in cats:
            E.add(nm, id_, f'cat「{e["cat"]}」は {k} で使えません（{"/".join(sorted(cats))}）')
        if 'w' in e and not (num(e['w']) and e['w'] >= 0):
            E.add(nm, id_, 'w は0以上の数にしてください')
        if 'wFlag' in e and not (isinstance(e['wFlag'], dict) and all(isinstance(k, str) and num(v) and v >= 0 for k, v in e['wFlag'].items())):
            E.add(nm, id_, 'wFlag は {旗: 倍率（0以上の数）} にしてください')
        check_cond(E, nm, id_, e, 'できごと', refs)
        if k == 'news':
            check_news(E, nm, e, refs)
        else:
            check_life(E, nm, e, refs)
    for tid, (nm, t) in tests.items():
        check_test(E, nm, tid, t, qcats)
    for nm, it in items:
        check_item(E, nm, it)
        check_eff(E, nm, it['id'], it.get('eff'), 'アイテム', refs)

    for kind, rid, nm, id_, w in refs:
        if kind in ('event', 'then'):
            if rid not in ev_ids:
                E.add(nm, id_, f'{w}: できごと「{rid}」がありません')
            elif kind == 'then' and not ev_ids[rid].get('hidden'):
                E.w(nm, id_, f'{w}: 続き「{rid}」に hidden:true がありません（抽選にも出ます）')
        elif kind == 'test':
            if rid not in tests:
                E.add(nm, id_, f'{w}: テスト「{rid}」がありません')
        elif kind == 'item':
            if rid not in item_ids:
                E.add(nm, id_, f'{w}: アイテム「{rid}」がありません')
        elif kind == 'fac':
            if rid not in fac_ids:
                E.add(nm, id_, f'{w}: 設備「{rid}」が data/farm.json の shop にありません')
    for nm, e in events:
        for k in ('needFlag', 'notFlag'):
            for fl in (e.get(k) if isinstance(e.get(k), list) else [e.get(k)] if e.get(k) else []):
                if fl not in flags_set:
                    E.w(nm, e['id'], f'{k}「{fl}」を立てるできごとがありません')
    iz = CFG['relax']['izakaya'].get('ev')
    if events and iz and iz not in ev_ids:
        E.w('-', iz, '気分転換の飲み会で開くできごとがありません（無い間は、やる気が少し上がるだけ）')

    for f_, i_, why in E.warn:
        print(f'注意: {f_}  {i_}  {why}', file=sys.stderr)
    if E.list:
        for f_, i_, why in E.list:
            print(f'エラー: {f_}  {i_}  {why}', file=sys.stderr)
        print(f'{len(E.list)}件のエラーがあります。data/story.json は書き出していません。', file=sys.stderr)
        return 1
    out = {'cfg': CFG, 'events': [e for _, e in events], 'tests': {k: v[1] for k, v in tests.items()}, 'items': [it for _, it in items]}
    n_news = sum(1 for _, e in events if e.get('kind') == 'news')
    print(f'ニュース {n_news}・暮らし {len(events) - n_news}・テスト {len(tests)}・アイテム {len(items)}'
          + (f'・注意 {len(E.warn)}件' if E.warn else ''))
    if check_only:
        return 0
    with open(out_path, 'w', encoding='utf-8') as fp:
        json.dump(out, fp, ensure_ascii=False, separators=(',', ':'))
        fp.write('\n')
    print(f'書き出しました: {os.path.relpath(out_path, ROOT)}')
    return 0


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.join(ROOT, 'data', 'story'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'data', 'story.json'))
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    sys.exit(build(a.src, a.out, a.check))
