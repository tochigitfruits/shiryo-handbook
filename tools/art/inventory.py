"""牛マスの絵の一覧を作る（tools/art/INVENTORY.md と inventory.json）。
各キーについて、使われている画面、表示の大きさの目安、担当（Gemini／描き直し対象）を出す。
使い方: python3 tools/art/inventory.py"""
import json, os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from assets_list import L  # noqa: E402

A = json.load(open(os.path.join(ROOT, 'data', 'assets.json'), encoding='utf-8'))['items']
SRC = {
    'farm.js': '農場', 'kouryu.js': '交流', 'story.js': 'できごと', 'app.js': '聞かれた・学ぶ', 'asobu.js': 'あそぶ',
    'machine.js': '機械図鑑', 'weeds.js': '雑草図鑑', 'kentei.js': '牛群検定', 'echo.js': '肉質診断', 'boki.js': '簿記',
    'data/farm.json': '農場（設備・贈り物・できごと）', 'data/story.json': 'できごとのカード', 'data/games.json': 'あそぶ',
    'data/qa.json': '聞かれた', 'data/machines.json': '機械図鑑', 'data/weeds.json': '雑草図鑑', 'data/quiz.json': 'クイズ',
}
EXTRA = ['data/' + f for f in os.listdir(os.path.join(ROOT, 'data')) if f.endswith('.json') and f not in ('assets.json',)] + ['data/story/' + f for f in os.listdir(os.path.join(ROOT, 'data', 'story'))] if os.path.isdir(os.path.join(ROOT, 'data', 'story')) else []
GAMES = [os.path.join('games', f) for f in os.listdir(os.path.join(ROOT, 'games')) if f.endswith(('.html', '.js'))]
text = {}
for f in list(dict.fromkeys(list(SRC) + EXTRA + GAMES)):
    p = os.path.join(ROOT, f)
    if os.path.exists(p):
        text[f] = open(p, encoding='utf-8').read()

COW = re.compile(r"\b(cows?|calf|calves|heifers?|holstein|wagyu|bulls?|steers?|cattle|jersey|pigs?|piglets?|sow|udder|ox)\b", re.I)
PPL = re.compile(r"\b(farmer|veterinarian|vet|advisor|worker|person|people|man|woman|men|women|child|children|kid|kids|boy|girl|family|staff|helper|inspector|officer|grandpa|grandma|grandmother|grandfather|student|teacher|judge|chef|clerk|couple|crew|reporter|accountant|banker|baby|mother|father|son|daughter|hands?|someone|he|she)\b", re.I)

# 画面ごとの表示の大きさ（CSS の幅、目安）
SIZE = {'農場': '全体図 30〜250px・カード 72〜140px', '交流': '56〜96px', 'できごと': 'カード 96〜140px',
        'できごとのカード': 'カード 96〜140px', 'あそぶ': '48〜120px', '機械図鑑': '96〜260px', '雑草図鑑': '96〜260px'}

def where(key):
    hits = []
    pat = re.compile(r"['\"/`-]" + re.escape(key) + r"['\"`.]")
    for f, t in text.items():
        if pat.search(t):
            hits.append(SRC.get(f, 'あそぶ' if f.startswith('games') else f))
    if not hits:   # 組み立てて使うキー（hv03-calf、cat-xxx、fat-xxx など）
        pre = key.split('-')[0]
        rule = {'cat': '学ぶ（クイズの分野ボタン）', 'hv': '農場（群の牛）', 'fat': '農場（肥育）', 'ev': 'できごとのカード', 'st': 'できごとのカード',
                'st2': 'できごとのカード', 'st3': 'できごとのカード', 'it': '交流（品物）', 'mc': '機械図鑑', 'w': '雑草図鑑', 'wd': '雑草図鑑',
                'qa': '聞かれた', 'mg': 'あそぶ', 'news': 'できごとのカード', 'fam': 'できごとのカード', 'tr': 'できごとのカード', 'streak': '農場（連続記録）',
                'ros': '農場（共進会のリボン）', 'show': '農場（共進会）', 'cow': '農場（主役の牛）', 'title': '農場（称号）', 'item': '交流（贈り物）',
                'agm': '農場（群の牛の柄）', 'mood': '農場（気分転換）', 'season': '農場（季節）', 'sub': '補助金', 'kids': '子ども用', 'occ': '農場（行事）',
                'sire': '種雄牛', 'compos': '農場', 'calf': '農場', 'ail': '農場（病気）', 'genki': '農場', 'grass': '農場（圃場）', 'corn': '農場（圃場）',
                'wcs': '農場（圃場）', 'wagyu': '農場', 'staff': '農場（従業員）', 'robot': '農場（設備）', 'milk': '農場', 'pastur': '公共牧場'}
        hits = [rule.get(pre, rule.get(key[:6], '未使用（コードに見当たらない）'))]
    return sorted(set(hits))

BUILDING_OK = {'feedlot-s', 'feedlot-l', 'feedlot-1'}   # 建物だけで牛は描かれていない
# 絵を見て確かめた：人物が描かれている／牛以外の動物が主役の絵（Gemini の担当として扱う）
HAS_PERSON = set('phones seminar contractor staff grandparent-hospital wedding anonymous-report child-joins child-leaves pta smell-complaint ev-ai-talk ev-kentei-visit ev-bukai fam-reform land-broker st-boundary st-fire-corps st-lend st-reunion st-invest st2-plant-milk st2-fire-call st3-abroad st3-treat st3-super-open fam-reform-f st3-treat-f st-farm-inspect st-club st-rebel st-souvenir st-leave-home ev-patrol demo-field'.split())
HAS_ANIMAL = set('news-yen st-bear st-pets boar deer crow raccoon ev-mouse ev-flies st-megafarm ev-swallow ev-firefly st-milk-tv'.split())


def owner(key, en, ready):
    if key in BUILDING_OK and ready:
        return '描き直し対象'
    if key in HAS_PERSON and ready:
        return 'Gemini（人物）'
    if key in HAS_ANIMAL and ready:
        return 'Gemini（牛・家畜）' if key == 'st-megafarm' else 'Gemini（動物）'
    if key in ('logo', 'title-logo') or key.startswith('logo'):
        return 'ロゴ（変えない）'
    if not ready:
        return 'Gemini（プロンプト発行済み・未着）'
    if key.startswith(('w-', 'wd-')):
        return 'Gemini（雑草図鑑）'
    if key.startswith('mc-'):
        return 'Gemini（機械図鑑）'
    en2 = re.sub(r"(cow|cattle|calf|livestock|beef cattle|dairy)[ -](barn|fattening barn|feed|feed trough|drinking|weighing|logo|pattern|neck collar|hutch|milk|feeding bottle|bed|shed|pen)s?", "", en, flags=re.I)
    if COW.search(en2):
        return 'Gemini（牛・家畜）'
    if PPL.search(en):
        return 'Gemini（人物）'
    return '描き直し対象'

rows = []
for k, ja, en in L:
    it = A.get(k, {})
    rows.append({'key': k, 'no': it.get('no'), 'ja': ja, 'ready': bool(it.get('ready')), 'owner': owner(k, en, it.get('ready')),
                 'where': where(k), 'en': en})
mc_used = set(re.findall(r'"img"\s*:\s*"([^"]+)"', text.get('data/machines.json', '')))
for r in rows:   # 機械図鑑で使う絵（mc- 以外も）は Gemini 担当
    if r['key'] in mc_used and r['owner'] == '描き直し対象':
        r['owner'] = 'Gemini（機械図鑑）'
json.dump(rows, open(os.path.join(os.path.dirname(__file__), 'inventory.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
from collections import Counter
c = Counter(r['owner'] for r in rows)
print(c)

# ---- 一覧の文書（INVENTORY.md） ----
PRI = [('1 牧場トップ・全体図', lambda r: r['key'] in ('barn-s', 'barn-m', 'barn-l', 'freestall', 'freestall-xl', 'tree', 'gate', 'machine-shed', 'corp-sign', 'tilled', 'corn-1', 'corn-2', 'corn-3', 'grass-1', 'grass-2', 'grass-3', 'italian', 'wcs-paddy', 'milk-truck', 'milk-truck-m', 'milk-truck-l', 'tractor', 'auto-tractor', 'harvester', 'baler', 'broadcaster', 'drone', 'robot-rake')),
       ('2 建物と設備', lambda r: any('設備' in w or '農場' in w for w in r['where']) and not r['key'].startswith(('item-', 'it-', 'ev-', 'st', 'news-', 'fam-', 'tr-'))),
       ('3 交流の贈り物と道具', lambda r: r['key'].startswith(('item-', 'it-', 'tool-', 'gift')) or any('交流' in w for w in r['where'])),
       ('4 できごとのカード', lambda r: any('できごと' in w for w in r['where'])),
       ('5 ミニゲーム', lambda r: any('あそぶ' in w for w in r['where'])),
       ('6 その他', lambda r: True)]
def pri(r):
    if any(w.startswith('未使用') for w in r['where']): return '7 未使用（描き直さない）'
    for n, f in PRI:
        if f(r): return n
L2 = ['# 牛マスの絵の一覧（tools/art/inventory.py が作る）', '',
      '表示の大きさの目安：全体図の建物 幅 30〜250px（全体図の幅は最大 560px）、牧場トップの設備 38px、カード 72〜140px、交流・あそぶ 48〜120px。描き直しは表示の2倍（512×512）。', '',
      '| 担当 | 枚数 |', '|---|---|'] + [f'| {k} | {v} |' for k, v in c.most_common()] + ['']
tg = [r for r in rows if r['owner'] == '描き直し対象']
for r in tg: r['pri'] = pri(r)
for g in sorted(set(r['pri'] for r in tg)):
    xs = [r for r in tg if r['pri'] == g]
    L2 += [f'## 描き直し対象：{g}（{len(xs)}枚）', '', '| キー | 絵 | 出る画面 |', '|---|---|---|'] + [f"| {r['key']} | {r['ja']} | {'・'.join(r['where'])} |" for r in xs] + ['']
L2 += ['## Gemini の担当（触らない）', '']
for o in sorted(set(r['owner'] for r in rows if r['owner'] != '描き直し対象')):
    xs = [r['key'] for r in rows if r['owner'] == o]
    L2 += [f'- {o}：{len(xs)}枚（' + '、'.join(xs[:12]) + ('ほか' if len(xs) > 12 else '') + '）']
open(os.path.join(os.path.dirname(__file__), 'INVENTORY.md'), 'w', encoding='utf-8').write('\n'.join(L2) + '\n')
json.dump(rows, open(os.path.join(os.path.dirname(__file__), 'inventory.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
