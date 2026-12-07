"""data/varieties.json・fertilizer.json・games.json から自動生成問題を作り、data/quiz_gen.json に書き出す。

年度更新でこれらのデータを書き換えたら、リポジトリのルートで
    python3 tools/build_quiz.py
を実行すると問題も更新される。手書きの問題は data/quiz.json に置く（こちらは上書きしない）。
同じ論点の言い換えは fam を共有させ、1回の出題で1問までにする。
"""
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
rng = random.Random(20261207)          # 生成結果を毎回同じにする（idと誤答が安定）
items = []


def load(name):
    return json.loads((DATA / f'{name}.json').read_text(encoding='utf-8'))


def add(id, cat, lv, fam, q, correct, pool, qa, ex='', fy=None, n=4):
    """正解1つ＋プールから重複しない誤答を選んで4択にする（a=0、表示時にシャッフル）"""
    wrong = [w for w in dict.fromkeys(pool) if w != correct]
    rng.shuffle(wrong)
    c = [correct] + wrong[: n - 1]
    if len(c) < 2:
        return
    d = {'id': id, 'cat': cat, 'lv': lv, 'fam': fam, 'q': q, 'c': c, 'a': 0, 'ex': ex, 'qa': qa, 'gen': True}
    if fy:
        d['fy'] = fy
    items.append(d)


# ---------- 奨励品種 ----------
V = load('varieties')
fy = V['fy']
corn = V['corn']
for i, r in enumerate(corn):
    add(f'g-vc-{i}', 'hinshu', 2, f'v-corn-{r["name"]}', f'トウモロコシ奨励品種「{r["name"]}」の早晩性は？',
        r['class'], ['極早', '早', '中', '中晩', '晩'], 'h01', f'RM{r["rm"]}、{r["note"]}。', fy)
    add(f'g-vr-{i}', 'hinshu', 3, f'v-corn-{r["name"]}', f'トウモロコシ奨励品種「{r["name"]}」の相対熟度（RM）は？',
        str(r['rm']), [str(x['rm']) for x in corn] + ['100', '130'], 'h01', f'{r["class"]}生の品種です。', fy)
    add(f'g-vn-{i}', 'hinshu', 3, f'v-corn-{r["name"]}', f'「{r["note"]}」が特徴のトウモロコシ奨励品種は？',
        r['name'], [x['name'] for x in corn if x['note'] != r['note']], 'h01', '', fy)
for cls in ('極早', '中晩'):
    names = [r['name'] for r in corn if r['class'] == cls]
    for k, nm in enumerate(names):
        add(f'g-vcl-{cls}-{k}', 'hinshu', 2, f'v-corn-class-{cls}', f'次のうち、{cls}生のトウモロコシ奨励品種は？',
            nm, [r['name'] for r in corn if r['class'] != cls], 'h01', '', fy)
for key, label, opts, qa in (('italian', 'イタリアンライグラス', ['早', '中', '晩', '極早'], 'h03'),
                             ('wcsRice', 'WCS用稲', ['早', '中', '晩', '極晩'], 'h04'),
                             ('orchardgrass', 'オーチャードグラス', ['極早', '早', '中', '晩'], 'h05')):
    rows = V[key]
    for i, r in enumerate(rows):
        add(f'g-v{key}-{i}', 'hinshu', 2 if key != 'wcsRice' else 1, f'v-{key}-{r["name"]}',
            f'{label}の奨励品種「{r["name"]}」の早晩性は？', r['class'], opts, qa,
            r.get('note', '') or '', fy)
        if r.get('note'):
            add(f'g-v{key}n-{i}', 'hinshu', 3, f'v-{key}-{r["name"]}', f'{label}の奨励品種で「{r["note"]}」とされるのは？',
                r['name'], [x['name'] for x in rows if x['name'] != r['name']], qa, '', fy)
cert = [r['name'] for r in V['wcsRice'] if r.get('certified')]
for k, nm in enumerate(cert):
    add(f'g-vcert-{k}', 'hinshu', 3, 'v-wcs-cert', '次のWCS用稲のうち、認定品種（☆）は？', nm,
        [r['name'] for r in V['wcsRice'] if not r.get('certified')], 'h04', '', fy)
four = [r['name'] for r in V['italian'] if r.get('ploidy') == '4倍体']
for k, nm in enumerate(four):
    add(f'g-v4n-{k}', 'hinshu', 2, 'v-it-4n', '次のイタリアンライグラス奨励品種のうち、4倍体の晩生品種は？', nm,
        [r['name'] for r in V['italian'] if r.get('ploidy') != '4倍体'], 'h03', '令和8年度に認定品種に加わりました。', fy)

# ---------- 施肥基準 ----------
F = load('fertilizer')
crops = F['crops']
tot = lambda r, i: r['base'][i] + r['top'][i]
allN = [f'{tot(r, 0)}kg' for c in crops for r in c['rows']]
allK = [f'{tot(r, 2)}kg' for c in crops for r in c['rows']]
for c in crops:
    for j, r in enumerate(c['rows']):
        lab = c['name'] + ('' if len(c['rows']) == 1 else f'（{r["label"]}）')
        add(f'g-fn-{c["id"]}-{j}', 'sehi', 2, f'f-n-{c["id"]}', f'県の施肥基準で、{lab}の窒素施用量（合計、10aあたり）は？',
            f'{tot(r, 0)}kg', allN, 's01', f'リン酸{tot(r, 1)}・カリ{tot(r, 2)}kgと組み合わせます。')
        add(f'g-fk-{c["id"]}-{j}', 'sehi', 3, f'f-k-{c["id"]}', f'県の施肥基準で、{lab}のカリ施用量（合計、10aあたり）は？',
            f'{tot(r, 2)}kg', allK, 's01', '')
    add(f'g-fph-{c["id"]}', 'sehi', 2, f'f-ph-{c["id"]}', f'県の施肥基準で、{c["name"]}の適正pHは？', c['ph'],
        [x['ph'] for x in crops] + ['7.5〜8.0', '4.0〜4.5'], 's04', '')
    add(f'g-fy-{c["id"]}', 'sehi', 3, f'f-y-{c["id"]}', f'県の施肥基準で、{c["name"]}の目標収量（kg/10a）は？', c['yield'],
        [x['yield'] for x in crops], 's04', '')
    if c.get('compost'):
        kg = c['compost']['kg']
        add(f'g-fc-{c["id"]}', 'sehi', 2, f'f-c-{c["id"]}', f'県の施肥基準で、{c["name"]}の堆肥（オガクズ牛ふん堆肥）施用例は10aあたり？',
            f'{kg:,}kg', ['1,000kg', '2,000kg', '3,000kg', '4,000kg', '6,000kg'], 's11',
            f'基肥からN{c["compost"]["minus"][0]}・P₂O₅{c["compost"]["minus"][1]}・K₂O{c["compost"]["minus"][2]}kgを差し引きます。')
top = [c['name'] for c in crops if any(r['top'][0] > 0 and r['base'][0] > 0 for r in c['rows'])]
notop = [c['name'] for c in crops if c['name'] not in top and 'perennial' not in c['id']]
for k, nm in enumerate(top):
    add(f'g-ftop-{k}', 'sehi', 2, 'f-top', '県の施肥基準で、基肥に加えて窒素を追肥する作型があるのは？', nm, notop, 's02',
        '2回刈りの作型などで追肥します。')
for k, nm in enumerate([c['name'] for c in crops if all(r['top'] == [0, 0, 0] for r in c['rows'])]):
    add(f'g-fall-{k}', 'sehi', 1, 'f-allbase', '県の施肥基準で、全量を基肥で施す作物は？', nm, top, 's01', '')
seed = {'italian': '2〜3kg', 'rye': '6〜8kg', 'oats': '8〜10kg', 'hie': '3〜5kg'}
for cid, val in seed.items():
    nm = next(c['name'] for c in crops if c['id'] == cid)
    add(f'g-fs-{cid}', 'shukaku', 2, f'f-seed-{cid}', f'{nm}の散播の播種量（10aあたり）は？', val,
        list(seed.values()) + ['0.5kg', '20〜25kg'], 'k07', '')

# ---------- ミニゲームのデータ（仕分け・適期）を4択／2択にも ----------
G = load('games')
for s in G['sort']:
    add(f'g-so-{s["id"]}', 'seido', 2, f'so-{s["id"]}', f'対象になる？ ならない？\n{s["t"]}',
        '対象' if s['ok'] else '対象外', ['対象', '対象外'], s['qa'], s['ex'], n=2)
skip = {'t01', 't02', 't05', 't06', 't07'}       # 手書き問題と重複するもの
for t in G['timing']:
    if t['id'] in skip:
        continue
    add(f'g-ti-{t["id"]}', 'shukaku', 1 if t['id'] in ('t03', 't08') else 2, f'ti-{t["id"]}',
        f'{t["q"]}の収穫・刈取りの適期は？', t['c'][t['a']], t['c'], t['qa'], '')

out = {'_note': 'tools/build_quiz.py で自動生成。直接編集しない。手書き問題は data/quiz.json。', 'items': items}
(DATA / 'quiz_gen.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(items), 'items')
