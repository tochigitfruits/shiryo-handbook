"""Gemini API で画像を連続作成し、白背景を透過して img/a/<key>.png に保存、data/assets.json を ready にする。
使い方: GEMINI_API_KEY=... python3 tools/gen_images.py --from 1 --to 20 [--model gemini-2.5-flash-image] [--force]
GitHub Actions（.github/workflows/images.yml）から実行する想定。"""
import argparse, base64, io, json, os, sys, time, urllib.request, urllib.error
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from assets_list import L
from build_prompts import prompt   # noqa: E402  （import 時に prompts.html 等も再生成される）

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'img', 'a')
AP = os.path.join(ROOT, 'data', 'assets.json')

def reference_png():
    """今の牛の絵5枚を白背景に並べた参考画像（タッチをそろえるため毎回添付）"""
    cows = [Image.open(os.path.join(ROOT, 'img', f'cow-{i}.png')).convert('RGBA') for i in range(1, 6)]
    h = max(c.height for c in cows); w = sum(c.width for c in cows) + 20 * 6
    sheet = Image.new('RGBA', (w, h + 40), (255, 255, 255, 255)); x = 20
    for c in cows:
        sheet.alpha_composite(c, (x, 20 + h - c.height)); x += c.width + 20
    buf = io.BytesIO(); sheet.convert('RGB').save(buf, 'PNG'); return base64.b64encode(buf.getvalue()).decode()

def call(model, key, text, ref):
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
    body = {"contents": [{"parts": [{"text": text}, {"inline_data": {"mime_type": "image/png", "data": ref}}]}],
            "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "1:1"}}}
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    with urllib.request.urlopen(req, timeout=180) as r:
        res = json.load(r)
    for c in res.get('candidates', []):
        for p in c.get('content', {}).get('parts', []):
            d = p.get('inlineData') or p.get('inline_data')
            if d and d.get('data'):
                return base64.b64decode(d['data'])
    raise RuntimeError('画像が返りませんでした: ' + json.dumps(res)[:300])

def cutout(raw, size=256):
    im = Image.open(io.BytesIO(raw)).convert('RGB'); a = np.asarray(im).astype(int)
    white = (a.min(axis=2) > 232) & (a.max(axis=2) - a.min(axis=2) < 18)
    lab, n = ndimage.label(white)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    fg = ~bg
    lab2, n2 = ndimage.label(fg)
    if n2:
        sizes = ndimage.sum(fg, lab2, range(1, n2 + 1)); keep = [i + 1 for i, s in enumerate(sizes) if s >= sizes.max() * 0.01]
        fg = np.isin(lab2, keep)
    alpha = (ndimage.binary_dilation(fg, iterations=1) * 255).astype(np.uint8)
    rgba = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), 'RGBA')
    bbox = rgba.getbbox() or (0, 0, im.width, im.height)
    rgba = rgba.crop(bbox); m = max(rgba.size); pad = int(m * 0.04)
    canvas = Image.new('RGBA', (m + pad * 2, m + pad * 2), (0, 0, 0, 0))
    canvas.alpha_composite(rgba, ((m - rgba.width) // 2 + pad, (m - rgba.height) // 2 + pad))
    return canvas.resize((size, size), Image.LANCZOS)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--from', dest='a', type=int, default=1); ap.add_argument('--to', dest='b', type=int, default=20)
    ap.add_argument('--model', default='gemini-2.5-flash-image'); ap.add_argument('--force', action='store_true'); ap.add_argument('--wait', type=float, default=3)
    o = ap.parse_args(); key = os.environ.get('GEMINI_API_KEY')
    if not key: sys.exit('GEMINI_API_KEY がありません（リポジトリの Settings → Secrets に登録）')
    os.makedirs(OUT, exist_ok=True); assets = json.load(open(AP, encoding='utf-8')); ref = reference_png()
    made, fail = [], []
    for i, (k, ja, en) in enumerate(L, start=1):
        if i < o.a or i > o.b: continue
        if assets['items'][k]['ready'] and not o.force: continue
        for t in range(3):
            try:
                img = cutout(call(o.model, key, prompt(en), ref)); img.save(os.path.join(OUT, k + '.png'), optimize=True)
                assets['items'][k]['ready'] = True; made.append(f'{i:03d} {ja}'); print('OK', i, ja, flush=True); break
            except urllib.error.HTTPError as e:
                msg = e.read().decode()[:300]; print('HTTP', e.code, i, msg, flush=True)
                if e.code == 429 and t < 2: time.sleep(30 * (t + 1)); continue
                if e.code in (400, 401, 403, 429): fail.append(f'{i:03d} {ja}: {e.code}'); json.dump(assets, open(AP, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print('止めました:', msg); return report(made, fail)
                fail.append(f'{i:03d} {ja}: {e.code}'); break
            except Exception as e:
                print('ERR', i, e, flush=True)
                if t == 2: fail.append(f'{i:03d} {ja}: {e}')
        json.dump(assets, open(AP, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        time.sleep(o.wait)
    report(made, fail)

def report(made, fail):
    s = f'作成 {len(made)}枚 / 失敗 {len(fail)}件\n' + '\n'.join(made) + ('\n失敗:\n' + '\n'.join(fail) if fail else '')
    print(s)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(s.replace('\n', '  \n') + '\n')

if __name__ == '__main__':
    main()
