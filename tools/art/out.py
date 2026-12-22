"""描いた絵の書き出しと記録。
save(key, im, note) … img/a/<key>.webp（正方形なら 512×512）を書き、data/assets.json に "webp": true を付け、progress.json に記録する。
skip(key, reason)  … 置き換えを見送った絵を記録する（元の PNG のまま）。"""
import json, os, datetime
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PJ = os.path.join(os.path.dirname(__file__), 'progress.json')
AJ = os.path.join(ROOT, 'data', 'assets.json')


def _load():
    return json.load(open(PJ, encoding='utf-8')) if os.path.exists(PJ) else {'note': '描き直しの記録（tools/art/out.py が書く）。art-compare.html が読む。', 'items': []}


def _put(rec):
    P = _load(); P['items'] = [x for x in P['items'] if x['key'] != rec['key']] + [rec]
    json.dump(P, open(PJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def save(key, im, note='', method='3d', group='', size=None, publish=True):
    size = size or im.size
    if im.size != size:
        im = im.resize(size, Image.LANCZOS)
    p = os.path.join(ROOT, 'img', 'a', key + '.webp')
    im.save(p, 'WEBP', quality=88, method=6)
    if publish:
        A = json.load(open(AJ, encoding='utf-8'))
        if key in A['items']:
            A['items'][key]['webp'] = True
            json.dump(A, open(AJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    _put({'key': key, 'status': 'replaced', 'method': method, 'group': group, 'note': note, 'date': datetime.date.today().isoformat(), 'size': list(size), 'batch': int(os.environ.get('ART_BATCH', '0'))})
    return p


def skip(key, reason, group=''):
    A = json.load(open(AJ, encoding='utf-8'))
    if key in A['items'] and A['items'][key].pop('webp', None):
        json.dump(A, open(AJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    _put({'key': key, 'status': 'kept', 'group': group, 'note': reason, 'date': datetime.date.today().isoformat()})
