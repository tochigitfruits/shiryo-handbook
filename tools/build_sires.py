"""種雄牛（実名）を data/farm.json の sires に書き込む。
元データ: tools/facts/liaj_gebv_2026-08.json（家畜改良事業団 2026年8月 ゲノミック育種価一覧、供用中53頭）。
- g: 元の値そのまま（cw, rea, rib, sf, yld, bms）
- c: 標準化値 =（値 − 53頭の平均）÷ 53頭の標準偏差（母標準偏差）、小数1桁。sf は符号そのまま
- type: BMS順位18位以内（53頭の上位3分の1）=肉質型、枝肉重量順位18位以内=増体型、両方=総合型、それ以外=標準型
- price（3〜8LP）・lv（1〜5）はゲーム設定：総合指数の順位が高いほど高い
- 架空の肉用種雄牛（beef:true かつ real なし）は retired:true（既存セーブの参照のため残す）
使い方: python3 tools/build_sires.py
"""
import json, os, statistics

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FACTS = os.path.join(ROOT, 'tools', 'facts', 'liaj_gebv_2026-08.json')
FARM = os.path.join(ROOT, 'data', 'farm.json')
USE = ['P黒1231', 'P黒948', 'E黒047', 'P黒1258', 'P黒1061', 'P黒876', 'P黒1045', 'P黒1025', 'P黒982']
KEYS = ['cw', 'rea', 'rib', 'sf', 'yld', 'bms']


def main():
    facts = json.load(open(FACTS, encoding='utf-8'))
    allS = facts['sires']
    assert len(allS) == 53, len(allS)
    mu = {k: statistics.mean(s[k] for s in allS) for k in KEYS}
    sd = {k: statistics.pstdev(s[k] for s in allS) for k in KEYS}
    by = {s['code']: s for s in allS}
    pick = sorted((by[c] for c in USE), key=lambda s: s['rank'])
    n = len(pick)
    out = []
    for i, s in enumerate(pick):
        num = ''.join(ch for ch in s['code'] if ch.isdigit())
        meat = s['bms_r'] <= 18; grow = s['cw_r'] <= 18
        typ = '総合型' if meat and grow else '肉質型' if meat else '増体型' if grow else '標準型'
        price = int(8 - 5 * i / (n - 1) + 0.5)
        lv = int(5 - 4 * i / (n - 1) + 0.5)
        out.append({
            'id': 'W' + num, 'name': s['name'], 'code': s['code'], 'breed': 'wag', 'type': typ, 'price': price, 'lv': lv,
            'beef': True, 'real': True, 'src': 'liaj-2026-08',
            'g': {k: s[k] for k in KEYS},
            'c': {k: round((s[k] - mu[k]) / sd[k], 1) for k in KEYS},
            'rank': s['rank'], 'r': {k: s[k + '_r'] for k in KEYS},
            't': {k: 0 for k in ['milk', 'comp', 'frame', 'feet', 'ds', 'udder', 'long']},
        })
    farm = json.load(open(FARM, encoding='utf-8'))
    keep = [s for s in farm['sires'] if not s.get('real')]
    for s in keep:
        if s.get('beef'):
            s['retired'] = True
    farm['sires'] = keep + out
    farm['gebvPop'] = {'src': 'liaj-2026-08', 'n': len(allS), 'note': '家畜改良事業団 2026年8月の評価（供用中53頭）の平均と標準偏差',
                       'mu': {k: round(mu[k], 4) for k in KEYS}, 'sd': {k: round(sd[k], 4) for k in KEYS},
                       'cwAll': sorted(s['cw'] for s in allS), 'bmsAll': sorted(s['bms'] for s in allS)}
    with open(FARM, 'w', encoding='utf-8') as fp:
        json.dump(farm, fp, ensure_ascii=False, indent=1)
    for s in out:
        print(s['id'], s['name'], s['type'], s['price'], s['lv'], s['c'])


if __name__ == '__main__':
    main()
